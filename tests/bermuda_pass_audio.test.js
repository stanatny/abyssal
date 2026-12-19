import assert from "node:assert/strict";
import test from "node:test";
import { OceanAudio } from "../src/audio.js";
import {
  createPassCall,
  PASS_CALL_RATE,
  PASS_CALL_SECONDS,
} from "../src/bermuda_pass_audio.js";

function rms(samples, start, end) {
  const from = start * PASS_CALL_RATE,
    to = Math.round(end * PASS_CALL_RATE);
  let energy = 0;
  for (let i = from; i < to; i++) energy += samples[i] ** 2;
  return Math.sqrt(energy / (to - from));
}

test("The distant call rises over the reveal and closes its stereo reflections without a loop", () => {
  const channels = createPassCall();
  assert.deepEqual(channels, createPassCall());
  assert.equal(channels.length, 2);
  assert.notDeepEqual(channels[0], channels[1]);
  for (const samples of channels) {
    assert.equal(
      samples.length,
      Math.round(PASS_CALL_RATE * PASS_CALL_SECONDS),
    );
    assert.ok(samples.every((s) => Number.isFinite(s) && Math.abs(s) < 0.9));
    assert.ok(samples[0] === 0 && samples.at(-1) === 0);
    const crest = rms(samples, 2, 3);
    assert.ok(crest > 0.15 && crest > 2 * rms(samples, 0, 1));
    assert.ok(rms(samples, 5, 6) > crest * 0.5);
    assert.ok(rms(samples, 9, PASS_CALL_SECONDS) < crest * 0.01);
  }
  const mono = channels[0].map((x, i) => (x + channels[1][i]) / 2);
  assert.ok(rms(mono, 1, 6) > 0.8 * rms(channels[0], 1, 6));
});

function fixture() {
  const node = () => ({
    gain: {
      setTargetAtTime(value) {
        this.target = value;
      },
      setValueAtTime() {},
      cancelScheduledValues() {},
      linearRampToValueAtTime() {},
    },
    connect(next) {
      this.next = next;
      return next;
    },
    disconnect() {
      this.disconnected = true;
    },
    start(at) {
      this.started = at;
    },
    stop(at) {
      this.stopped = at;
    },
  });
  const context = {
    state: "running",
    currentTime: 2,
    createBuffer(channels, length, rate) {
      const pcm = Array.from(
        { length: channels },
        () => new Float32Array(length),
      );
      return { getChannelData: (i) => pcm[i], sampleRate: rate };
    },
    createGain: node,
    createBufferSource: node,
    startRendering() {},
  };
  const audio = new OceanAudio({ context });
  audio.ready = true;
  audio.regionId = "bermuda";
  for (const name of [
    "combatEffects",
    "pauseGate",
    "master",
    "calm",
    "chase",
    "bossLayer",
    "musicDuck",
    "reverbInput",
    "convolver",
  ])
    audio[name] = node();
  audio.stopMusic = audio.connectReverb = audio.replaceMusicRoom = () => {};
  audio.note = audio.pad = audio.duckMusic = () => {};
  return audio;
}

test("A pass has one voice on the dry depth-filtered bus and cannot initiate boss music", () => {
  const audio = fixture(),
    owner = {};
  audio.passAudio.prepare(audio.context);
  const buffer = audio.passAudio.buffer;
  assert.ok(audio.bermudaPass(owner));
  assert.equal(audio.bermudaPass(owner), false);
  const { source, gain } = audio.passAudio.voice;
  assert.equal(source.started, 2);
  assert.equal(source.buffer, buffer);
  assert.equal(source.next, gain);
  assert.equal(gain.next, audio.combatEffects);
  assert.equal(audio.boss, false);
  assert.equal(audio.pursuing, false);
  audio.stopBermudaPass({});
  assert.equal(source.stopped, undefined);
  audio.stopBermudaPass(owner);
  assert.equal(gain.gain.target, 0);
  assert.ok(source.stopped > 2 && source.stopped < 2.03);
  assert.ok(audio.bermudaPass(owner));
  const next = audio.passAudio.voice;
  source.onended();
  assert.equal(audio.passAudio.voice, next);
  assert.equal(next.source.buffer, buffer);
  next.source.onended();
  assert.equal(audio.voices.size, 0);
  assert.ok(source.disconnected && gain.disconnected);
  assert.equal(audio.passAudio.voice, null);
});

test("Muted, paused or absent calls never replay after resume, restart or map changes", () => {
  const audio = fixture(),
    owner = {};
  for (const stop of [
    () => audio.toggle(),
    () => audio.setPaused(true),
    () => audio.victory(),
    () => audio.reset(),
    () => audio.setRegion("hawaii"),
  ]) {
    assert.ok(audio.bermudaPass(owner));
    const { source } = audio.passAudio.voice;
    stop();
    assert.equal(audio.passAudio.voice, null);
    assert.ok(Number.isFinite(source.stopped));
    source.onended();
    if (!audio.enabled || audio.paused || audio.regionId !== "bermuda")
      assert.equal(audio.bermudaPass(owner), false);
    if (!audio.enabled) audio.toggle();
    if (audio.paused) audio.setPaused(false);
    assert.equal(audio.voices.size, 0);
    assert.equal(audio.passAudio.voice, null);
  }
  audio.regionId = "bermuda";
  delete audio.context.startRendering;
  audio.context.state = "suspended";
  assert.equal(audio.bermudaPass(owner), false);
  audio.context.state = "closed";
  assert.equal(audio.bermudaPass(owner), false);
});
