import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { OceanAudio } from "../src/audio.js";
import {
  PLAYER_ACTION_AUDIO_URLS,
  PlayerActionAudioBank,
} from "../src/player_action_audio_assets.js";

test("All nine player sprint and ability PCM cues are distinct 48kHz mono WAVs with headroom and silent boundaries", async () => {
  const keys = Object.keys(PLAYER_ACTION_AUDIO_URLS);
  assert.deepEqual(keys, [
    "sprint_swim",
    "sprint_jet",
    "sprint_mech",
    "torpedo_launch",
    "torpedo_explosion",
    "orca_sonar",
    "squid_ink",
    "breach",
    "splash",
  ]);
  const hashes = new Set();
  for (const [key, url] of Object.entries(PLAYER_ACTION_AUDIO_URLS)) {
    const bytes = await readFile(new URL(url));
    hashes.add(createHash("sha256").update(bytes).digest("hex"));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", `${key} header`);
    assert.equal(bytes.readUInt16LE(22), 1, `${key} mono`);
    assert.equal(bytes.readUInt32LE(24), 48000, `${key} 48kHz`);
    let peak = 0;
    let sum = 0;
    for (let i = 44; i < bytes.length; i += 2) {
      const sample = bytes.readInt16LE(i) / 32768;
      assert.ok(Number.isFinite(sample), `${key} finite`);
      peak = Math.max(peak, Math.abs(sample));
      sum += sample * sample;
    }
    assert.ok(peak <= 0.69 && peak > 0.15, `${key} peak ${peak}`);
    assert.ok(sum > 5, `${key} energy ${sum}`);
    assert.equal(bytes.readInt16LE(44), 0, `${key} zero start`);
    assert.equal(bytes.readInt16LE(bytes.length - 2), 0, `${key} zero end`);
  }
  assert.equal(hashes.size, 9);
});

test("Player action audio routes per-character sprint and all ability cues with fallback, bounded voices and lifecycle cleanup", async () => {
  const sources = [];
  const notes = [];
  const noises = [];
  const context = {
    currentTime: 0,
    state: "running",
    decodeAudioData: async (buf) => ({
      duration: 0.8,
      byteLength: buf.byteLength,
    }),
    createBufferSource: () => {
      const s = {
        playbackRate: { value: 1 },
        connect() {},
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stoppedAt = t;
          this.stopped = true;
        },
      };
      sources.push(s);
      return s;
    },
  };
  let fetchCount = 0;
  const bank = new PlayerActionAudioBank({
    fetcher: async (url) => {
      fetchCount++;
      const tag = Object.keys(PLAYER_ACTION_AUDIO_URLS).findIndex(
        (k) => PLAYER_ACTION_AUDIO_URLS[k] === url,
      );
      return {
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16 + Math.max(0, tag)),
      };
    },
  });
  const audio = new OceanAudio({ context, playerActionAudioBank: bank });
  audio.ready = true;
  audio.effects = { id: "effects" };
  audio.combatEffects = { id: "combatEffects" };
  audio.makeBus = () => ({ gain: { setTargetAtTime() {} } });
  audio.connectVoice = () => {};
  audio.releaseWhenEnded = () => {};
  audio.duckMusic = () => {};
  audio.bubbles = () => {};
  audio.note = (...a) => notes.push(a);
  audio.noise = (...a) => noises.push(a);

  // Before decode finishes: sprint and squidInk fall back immediately to synth, never queue samples
  assert.equal(audio.sprint("orca"), true);
  assert.equal(sources.length, 0);
  assert.ok(notes.length > 0 && noises.length > 0);
  assert.equal(audio.squidInk(), true);
  assert.equal(sources.length, 0);

  // Prepare decodes all 9 cues once without replaying past events
  assert.equal(await audio.preparePlayerActionSounds(), true);
  assert.equal(fetchCount, 9);
  assert.equal(sources.length, 0);
  assert.equal(audio.playerActionBuffers.size, 9);

  // Character-specific sprint routing after rate-limit expires
  context.currentTime = 2;
  assert.equal(audio.sprint("orca"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_swim"),
  );
  context.currentTime = 4;
  assert.equal(audio.sprint("zombie_shark"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_swim"),
  );
  context.currentTime = 6;
  assert.equal(audio.sprint("squid"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_jet"),
  );
  context.currentTime = 8;
  assert.equal(audio.sprint("mechanical_shark"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_mech"),
  );
  assert.equal(audio.playerActionVoices.size, 4);

  // 5th concurrent player action voice evicts oldest cleanly
  context.currentTime = 10;
  audio.mechanicalLaunch();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("torpedo_launch"),
  );
  assert.equal(audio.playerActionVoices.size, 4);
  assert.equal(sources[0].stopped, true);

  // Remaining ability cues route to their dedicated decoded buffers
  context.currentTime = 12;
  audio.mechanicalExplosion();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("torpedo_explosion"),
  );
  audio.sonar();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("orca_sonar"),
  );
  audio.squidInk();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("squid_ink"),
  );
  audio.breach();
  assert.equal(sources.at(-1).buffer, audio.playerActionBuffers.get("breach"));
  audio.splash();
  assert.equal(sources.at(-1).buffer, audio.playerActionBuffers.get("splash"));

  // Pause & mute stop active voices and block new triggers
  audio.stopPlayerActionVoices();
  assert.equal(audio.playerActionVoices.size, 0);
  assert.ok(sources.every((s) => s.stopped));

  audio.paused = true;
  context.currentTime = 20;
  assert.equal(audio.sprint("orca"), false);
  assert.equal(audio.squidInk(), false);
  audio.paused = false;
  audio.enabled = false;
  assert.equal(audio.sprint("mechanical_shark"), false);
});

test("Corrupt player action decode clears cached bytes so a subsequent prepare can retry and recover", async () => {
  let attempt = 0;
  const context = {
    currentTime: 0,
    state: "running",
    decodeAudioData: async () => {
      if (attempt <= 9) throw new Error("corrupt payload");
      return { duration: 0.7 };
    },
  };
  const bank = new PlayerActionAudioBank({
    fetcher: async () => {
      attempt++;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(12) };
    },
  });
  const audio = new OceanAudio({ context, playerActionAudioBank: bank });
  assert.equal(await audio.preparePlayerActionSounds(), false);
  assert.equal(audio.playerActionSoundState, "unavailable");
  assert.equal(bank.bytes.size, 0);

  assert.equal(await audio.preparePlayerActionSounds(), true);
  assert.equal(audio.playerActionSoundState, "ready");
  assert.equal(audio.playerActionBuffers.size, 9);
});
