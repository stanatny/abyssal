import test from "node:test";
import assert from "node:assert/strict";
import { measureEuropaRescueMotion } from "../src/europa_rescue_motion.js";

const point = (x = 0, y = 0, z = 0) => ({ x, y, z });
const stopped = { speed: 0, thrust: 0 };
const sample = (options = {}) =>
  measureEuropaRescueMotion({
    previous: point(),
    position: point(0, 0, -0.16),
    dt: 0.02,
    phase: "escort",
    active: true,
    ...options,
  });
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${actual} should equal ${expected}`,
  );

test("Feedback measures final three-dimensional displacement, preserving speed while capping only thrust", () => {
  const motion = sample({
    previous: point(4, -8, 2),
    position: point(4.06, -7.92, 2),
    dt: 0.02,
  });
  near(motion.speed, 5);
  near(motion.thrust, 5 / 16);
  const fast = sample({ position: point(3, -4, 12), dt: 0.5 });
  near(fast.speed, 26);
  assert.equal(fast.thrust, 1);
  assert.deepEqual(sample({ position: point(0, 0, -0.32) }), {
    speed: 16,
    thrust: 1,
  });
});

test("The same continuous capsule motion yields equivalent feedback at 20/30/60/120 Hz", () => {
  for (const speed of [2.4, 8, 16]) {
    for (const hz of [20, 30, 60, 120]) {
      let previous = point(14, -600, -700);
      for (let frame = 0; frame < hz * 2; frame++) {
        const position = point(
          previous.x + (speed * 0.6) / hz,
          previous.y - (speed * 0.8) / hz,
          previous.z,
        );
        const feedback = sample({ previous, position, dt: 1 / hz });
        near(feedback.speed, speed);
        near(feedback.thrust, speed / 16);
        previous = position;
      }
    }
  }
});

test("Motion noise at or below 0.02 m/s is silent, while real slow movement is retained", () => {
  for (const speed of [0, 0.0001, 0.019, 0.02])
    assert.deepEqual(sample({ position: point(speed, 0, 0), dt: 1 }), stopped);
  const creeping = sample({ position: point(0.020001, 0, 0), dt: 1 });
  assert.equal(creeping.speed, 0.020001);
  near(creeping.thrust, 0.020001 / 16);
});

test("A far player, queued route or pure turn cannot create propulsion in a stationary capsule", () => {
  assert.deepEqual(
    sample({
      previous: point(15, -400, -80),
      position: point(15, -400, -80),
      playerDistance: 800,
      remainingDistance: 900,
      waiting: false,
      previousQuaternion: { x: 0, y: 0, z: 0, w: 1 },
      quaternion: { x: 0, y: 1, z: 0, w: 0 },
    }),
    stopped,
  );
});

test("Final contact rollback stops drive, but partial blocked movement and close final approach retain it", () => {
  assert.deepEqual(
    sample({
      previous: point(12, -30, 40),
      position: point(12, -30, 40),
      blocked: true,
      remainingDistance: 90,
    }),
    stopped,
  );
  const partial = sample({
    position: point(0.04, 0, 0),
    blocked: true,
    dt: 0.02,
  });
  assert.deepEqual(partial, { speed: 2, thrust: 0.125 });
  const approach = sample({
    position: point(0, -0.03, 0),
    approaching: true,
    playerDistance: 8,
    dt: 0.01,
  });
  assert.deepEqual(approach, { speed: 3, thrust: 3 / 16 });
});

test("Only an explicitly active escort can drive; old displacement cannot power parked, failed or rescued crew", () => {
  for (const phase of [
    "idle",
    "defend",
    "boarding",
    "rescued",
    "failed",
    "Escort",
    "",
    undefined,
    null,
  ])
    assert.deepEqual(sample({ phase }), stopped, String(phase));
  for (const active of [false, undefined, null, 0, 1, "true"])
    assert.deepEqual(sample({ active }), stopped, String(active));
  assert.deepEqual(sample(), { speed: 8, thrust: 0.5 });
});

test("Zero-dt redraws, invalid timing/coordinates and numerical overflow produce finite stopped feedback", () => {
  for (const dt of [
    0,
    -0,
    -0.01,
    NaN,
    Infinity,
    -Infinity,
    undefined,
    null,
    "0.02",
  ])
    assert.deepEqual(sample({ dt }), stopped);
  for (const invalid of [
    undefined,
    null,
    {},
    point(NaN),
    point(0, Infinity),
    point(0, 0, -Infinity),
    { x: "0", y: 0, z: 0 },
    { x: 0, y: null, z: 0 },
    [0, 0, 0],
  ]) {
    assert.deepEqual(sample({ position: invalid }), stopped);
    assert.deepEqual(sample({ previous: invalid }), stopped);
  }
  assert.deepEqual(
    sample({
      previous: point(-Number.MAX_VALUE),
      position: point(Number.MAX_VALUE),
      dt: 1,
    }),
    stopped,
  );
  assert.deepEqual(
    sample({ position: point(1), dt: Number.MIN_VALUE }),
    stopped,
  );
  assert.deepEqual(measureEuropaRescueMotion(), stopped);
  assert.deepEqual(measureEuropaRescueMotion(null), stopped);
});

test("Measurement never changes physical capsule state, coordinates, flags or caller-owned metadata", () => {
  const previous = Object.freeze(point(12, -30, 40)),
    position = Object.freeze(point(12.1, -30, 40));
  const metadata = Object.freeze({
    blocked: true,
    approaching: false,
    guardianHits: 3,
  });
  const options = Object.freeze({
    previous,
    position,
    dt: 0.02,
    phase: "escort",
    active: true,
    metadata,
  });
  const before = structuredClone(options);
  const first = measureEuropaRescueMotion(options),
    second = measureEuropaRescueMotion(options);
  near(first.speed, 5);
  assert.deepEqual(first, second);
  assert.deepEqual(options, before);
});
