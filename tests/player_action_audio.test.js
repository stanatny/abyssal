import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { OceanAudio } from "../src/audio.js";
import {
  PLAYER_ACTION_AUDIO_URLS,
  PlayerActionAudioBank,
} from "../src/player_action_audio_assets.js";
import { createMechanicalTorpedoes } from "../src/mechanical_torpedoes.js";
import { createPlayer } from "../src/simulation.js";

const LOOP_KEYS = new Set([
  "sprint_swim_loop",
  "sprint_jet_loop",
  "sprint_mech_loop",
]);

test("All twelve player sprint, loop and ability PCM cues are distinct 48kHz mono WAVs with headroom and clean boundaries", async () => {
  const keys = Object.keys(PLAYER_ACTION_AUDIO_URLS);
  assert.deepEqual(keys, [
    "sprint_swim",
    "sprint_jet",
    "sprint_mech",
    "sprint_swim_loop",
    "sprint_jet_loop",
    "sprint_mech_loop",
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
    assert.ok(peak <= 0.69 && peak > 0.12, `${key} peak ${peak}`);
    assert.ok(sum > 5, `${key} energy ${sum}`);
    const first = bytes.readInt16LE(44) / 32768;
    const last = bytes.readInt16LE(bytes.length - 2) / 32768;
    if (LOOP_KEYS.has(key)) {
      // Seamless loop: wrap-around sample jump must stay small (< 0.03) and duration >= 1.8s
      const frames = (bytes.length - 44) / 2;
      assert.ok(frames >= 48000 * 1.8, `${key} loop duration`);
      assert.ok(
        Math.abs(first - last) < 0.03,
        `${key} loop seam ${Math.abs(first - last)}`,
      );
    } else {
      assert.equal(bytes.readInt16LE(44), 0, `${key} zero start`);
      assert.equal(bytes.readInt16LE(bytes.length - 2), 0, `${key} zero end`);
    }
  }
  assert.equal(hashes.size, 12);
});

test("Player action audio routes per-character sprint bursts, continuous loops and all ability cues with lifecycle cleanup", async () => {
  const sources = [];
  const notes = [];
  const noises = [];
  const context = {
    currentTime: 0,
    state: "running",
    decodeAudioData: async (buf) => ({
      duration: 2.2,
      byteLength: buf.byteLength,
    }),
    createBufferSource: () => {
      const s = {
        playbackRate: { value: 1 },
        loop: false,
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
  audio.waterBuffer = { duration: 6, fallback: true };
  audio.makeBus = () => ({
    gain: {
      value: 0,
      setValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
    },
  });
  audio.connectVoice = () => {};
  audio.releaseWhenEnded = () => {};
  audio.duckMusic = () => {};
  audio.bubbles = () => {};
  audio.note = (...a) => notes.push(a);
  audio.noise = (...a) => noises.push(a);

  // Before decode finishes: sprint & squidInk fall back immediately; sprint loop uses waterBuffer bed
  assert.equal(audio.sprint("orca"), true);
  assert.equal(sources.length, 0);
  assert.ok(notes.length > 0 && noises.length > 0);
  assert.equal(audio.setSprintLoop(true, "mechanical_shark"), true);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[0].buffer, audio.waterBuffer);
  assert.equal(audio.setSprintLoop(false), false);
  assert.equal(sources[0].stopped, true);
  assert.equal(audio.sprintLoop, null);

  // Prepare decodes all 12 cues once without replaying past events
  assert.equal(await audio.preparePlayerActionSounds(), true);
  assert.equal(fetchCount, 12);
  assert.equal(sources.length, 1);
  assert.equal(audio.playerActionBuffers.size, 12);

  // Continuous sprint loops per character: idempotent while active, clean swap on character change, stops aboveWater
  assert.equal(audio.setSprintLoop(true, "mechanical_shark"), true);
  const mechLoopSrc = sources.at(-1);
  assert.equal(mechLoopSrc.loop, true);
  assert.equal(
    mechLoopSrc.buffer,
    audio.playerActionBuffers.get("sprint_mech_loop"),
  );
  // Repeated call for same character creates no duplicate source
  assert.equal(audio.setSprintLoop(true, "mechanical_shark"), true);
  assert.equal(sources.at(-1), mechLoopSrc);

  // Character switch cleanly stops old loop and starts new character loop
  assert.equal(audio.setSprintLoop(true, "squid"), true);
  assert.equal(mechLoopSrc.stopped, true);
  const squidLoopSrc = sources.at(-1);
  assert.equal(
    squidLoopSrc.buffer,
    audio.playerActionBuffers.get("sprint_jet_loop"),
  );

  // Going above water stops continuous underwater sprint loop
  audio.aboveWater = true;
  assert.equal(audio.setSprintLoop(true, "squid"), false);
  assert.equal(squidLoopSrc.stopped, true);
  assert.equal(audio.sprintLoop, null);
  audio.aboveWater = false;

  // Orca & Zombie Shark share sprint_swim_loop
  assert.equal(audio.setSprintLoop(true, "orca"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_swim_loop"),
  );
  audio.stopPlayerActionVoices();
  assert.equal(audio.sprintLoop, null);

  // Character-specific one-shot sprint bursts and ability cues
  context.currentTime = 2;
  assert.equal(audio.sprint("orca"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_swim"),
  );
  context.currentTime = 4;
  assert.equal(audio.sprint("squid"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_jet"),
  );
  context.currentTime = 6;
  assert.equal(audio.sprint("mechanical_shark"), true);
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("sprint_mech"),
  );
  context.currentTime = 8;
  audio.mechanicalLaunch();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("torpedo_launch"),
  );
  assert.equal(audio.playerActionVoices.size, 4);

  // 5th concurrent player action one-shot evicts oldest cleanly
  context.currentTime = 10;
  audio.mechanicalExplosion();
  assert.equal(
    sources.at(-1).buffer,
    audio.playerActionBuffers.get("torpedo_explosion"),
  );
  assert.equal(audio.playerActionVoices.size, 4);

  context.currentTime = 12;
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

  // Pause & mute stop active voices & sprint loop and block new triggers
  audio.stopPlayerActionVoices();
  assert.equal(audio.playerActionVoices.size, 0);
  assert.ok(sources.every((s) => s.stopped));

  audio.paused = true;
  context.currentTime = 20;
  assert.equal(audio.sprint("orca"), false);
  assert.equal(audio.setSprintLoop(true, "mechanical_shark"), false);
  assert.equal(audio.squidInk(), false);
  audio.paused = false;
  audio.enabled = false;
  assert.equal(audio.sprint("mechanical_shark"), false);
  assert.equal(audio.setSprintLoop(true, "orca"), false);
});

test("Corrupt player action decode clears cached bytes so a subsequent prepare can retry and recover", async () => {
  let attempt = 0;
  const context = {
    currentTime: 0,
    state: "running",
    decodeAudioData: async () => {
      if (attempt <= 12) throw new Error("corrupt payload");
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
  assert.equal(audio.playerActionBuffers.size, 12);
});

test("Torpedo explosion scales gain and underwater lowpass cutoff smoothly by listener distance", async () => {
  const filters = [];
  const gains = [];
  const context = {
    currentTime: 0,
    state: "running",
    decodeAudioData: async () => ({ duration: 1.5 }),
    createBufferSource: () => ({
      playbackRate: { value: 1 },
      loop: false,
      connect(dest) {
        return dest;
      },
      start() {},
      stop() {},
    }),
    createBiquadFilter: () => {
      const f = {
        type: "",
        frequency: { value: 0 },
        Q: { value: 0 },
        connect(dest) {
          return dest;
        },
      };
      filters.push(f);
      return f;
    },
  };
  const bank = new PlayerActionAudioBank({
    fetcher: async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(16),
    }),
  });
  const audio = new OceanAudio({ context, playerActionAudioBank: bank });
  audio.ready = true;
  audio.effects = { id: "effects" };
  audio.combatEffects = { id: "combatEffects" };
  audio.makeBus = (value = 1) => {
    const bus = {
      initialGain: value,
      gain: {
        value,
        setValueAtTime() {},
        setTargetAtTime() {},
        cancelScheduledValues() {},
      },
      connect(dest) {
        return dest;
      },
    };
    gains.push(bus);
    return bus;
  };
  audio.connectVoice = () => {};
  audio.releaseWhenEnded = () => {};
  audio.duckMusic = () => {};
  assert.equal(await audio.preparePlayerActionSounds(), true);

  // Near (<=14m), mid (70m), far (140m) explosions
  context.currentTime = 1;
  audio.mechanicalExplosion({ distance: 10, maxRange: 140 });
  const nearGain = gains.at(-1).initialGain;
  const nearCutoff = filters.at(-1).frequency.value;

  context.currentTime = 2;
  audio.mechanicalExplosion({ distance: 70, maxRange: 140 });
  const midGain = gains.at(-1).initialGain;
  const midCutoff = filters.at(-1).frequency.value;

  context.currentTime = 3;
  audio.mechanicalExplosion({ distance: 140, maxRange: 140 });
  const farGain = gains.at(-1).initialGain;
  const farCutoff = filters.at(-1).frequency.value;

  assert.ok(
    nearGain > midGain && midGain > farGain,
    `Expected strictly decreasing gain: ${nearGain} > ${midGain} > ${farGain}`,
  );
  assert.ok(
    nearGain / farGain >= 4,
    `Expected clear close-vs-far loudness contrast (>=4x), got ${nearGain / farGain}`,
  );
  assert.ok(
    nearCutoff > midCutoff && midCutoff > farCutoff,
    `Expected strictly decreasing underwater cutoff: ${nearCutoff} > ${midCutoff} > ${farCutoff}`,
  );

  // Mechanical torpedoes pass live listener-to-detonation distance to audio.mechanicalExplosion
  const events = [];
  const listener = new THREE.Vector3(0, -50, 0);
  const scene = new THREE.Scene();
  const tube = createMechanicalTorpedoes(scene, {
    listenerPosition: () => listener,
    audio: {
      mechanicalLaunch() {},
      mechanicalExplosion(opts) {
        events.push(opts);
      },
    },
  });
  const player = createPlayer("mechanical_shark", 20);
  tube.activate(
    player,
    new THREE.Vector3(0, -50, 0),
    new THREE.Vector3(0, 0, -1),
  );
  // Move player 20m backward while torpedo travels to max range (z = -140) -> live distance ~160m
  listener.set(0, -50, 20);
  for (let i = 0; i < 125; i++) {
    player.elapsed += 1 / 60;
    tube.update(1 / 60, player);
  }
  assert.equal(events.length, 1);
  assert.ok(
    Math.abs(events[0].distance - 160) < 0.5,
    `Expected live listener distance ~160, got ${events[0].distance}`,
  );
  assert.equal(events[0].maxRange, 140);
  tube.dispose();
});
