import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MapinguariSoundBank,
  MAPINGUARI_CUE_URLS,
} from "../src/mapinguari_audio.js";

test("the four Mapinguari movement and warning cues ship distinct mono PCM", () => {
  const sounds = Object.values(MAPINGUARI_CUE_URLS).map((url) =>
    readFileSync(new URL(url)),
  );
  assert.equal(sounds.length, 4);
  for (const samples of sounds) {
    assert.equal(samples.toString("ascii", 0, 4), "RIFF");
    assert.equal(samples.toString("ascii", 8, 12), "WAVE");
    assert.equal(samples.readUInt16LE(22), 1);
    assert.equal(samples.readUInt16LE(34), 16);
    assert.equal(samples.readUInt32LE(24), 32000);
  }
  assert.equal(new Set(sounds.map((data) => data.toString("base64"))).size, 4);
});

test("late samples only change subsequent cues; quiet, distant or foreign events use no voice", async () => {
  let finish;
  const recordings = new Map([["splashdown", { duration: 1.5 }]]);
  const bank = new MapinguariSoundBank({
    load: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  const calls = [],
    gates = [];
  const water = { duration: 2 };
  const audio = {
    regionId: "amazon",
    enabled: true,
    effectReady(key, delay) {
      gates.push([key, delay]);
      return this.enabled;
    },
    lordAttackAudio: {
      buffers: new Map([["water", water]]),
      playSample(...args) {
        calls.push(args);
        return true;
      },
    },
  };
  const owner = {},
    options = { owner, distance: 65 };
  const pending = bank.prepare({});
  assert.equal(bank.play(audio, "splashdown", options), true);
  assert.equal(calls[0][2], water);
  assert.equal(calls[0][3].owner, owner);
  finish(recordings);
  assert.equal(await pending, true);
  assert.equal(calls.length, 1);
  assert.equal(bank.play(audio, "splashdown", options), true);
  assert.equal(calls[1][2], recordings.get("splashdown"));
  assert.equal(calls[1][3].duration, 1.5);
  for (const distance of [-1, 300, Infinity, NaN])
    assert.equal(bank.play(audio, "splashdown", { owner, distance }), false);
  assert.equal(bank.play(audio, "unknown", options), false);
  assert.equal(gates.length, 2);
  audio.regionId = "odyssey";
  assert.equal(bank.play(audio, "splashdown", options), false);
  audio.regionId = "amazon";
  audio.enabled = false;
  assert.equal(bank.play(audio, "splashdown", options), false);
  assert.equal(calls.length, 2);
});

for (const retrySucceeds of [true, false]) {
  test(`a failed regional load gets one audible encounter retry, success=${retrySucceeds}`, async () => {
    const context = { currentTime: 1 },
      recordings = new Map([["inhale", { duration: 1.3 }]]);
    let loads = 0,
      settle;
    const bank = new MapinguariSoundBank({
      load() {
        loads++;
        if (loads === 1) return Promise.reject(new Error("initial timeout"));
        return new Promise((resolve, reject) => {
          settle = () =>
            retrySucceeds
              ? resolve(recordings)
              : reject(new Error("still offline"));
        });
      },
    });
    const fallback = { duration: 1 },
      played = [];
    const audio = {
      context,
      regionId: "amazon",
      enabled: true,
      effectReady() {
        return this.enabled;
      },
      lordAttackAudio: {
        buffers: new Map([["breath", fallback]]),
        playSample(_audio, _cue, buffer) {
          played.push(buffer);
          return true;
        },
      },
    };
    const near = { owner: {}, distance: 70 };
    assert.equal(await bank.prepare(context), false);
    bank.play(audio, "inhale", near);
    assert.equal(loads, 1);
    context.currentTime = 9;
    audio.enabled = false;
    bank.play(audio, "inhale", near);
    audio.enabled = true;
    bank.play(audio, "inhale", { ...near, distance: 300 });
    assert.equal(loads, 1);
    bank.play(audio, "inhale", near);
    bank.play(audio, "inhale", near);
    assert.equal(loads, 2);
    assert.deepEqual(played, [fallback, fallback, fallback]);
    settle();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(played.length, 3);
    context.currentTime = 90;
    bank.play(audio, "inhale", near);
    assert.equal(loads, 2);
    assert.equal(
      played.at(-1),
      retrySucceeds ? recordings.get("inhale") : fallback,
    );
  });
}
