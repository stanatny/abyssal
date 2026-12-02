import test from "node:test";
import assert from "node:assert/strict";
import {
  bodyRadius,
  isPositionBlocked,
  resolveMotion,
} from "../src/collision.js";
import { bodyTerrainFloor } from "../src/terrain_contact.js";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function slopeFloor(gradient, length, forward) {
  const heightAt = (x) => -400 + x * gradient;
  heightAt.supportHeight = (x, z, radius) =>
    heightAt(x, z) + radius * Math.hypot(1, gradient);
  return (x, z) =>
    bodyTerrainFloor(x, z, {
      heightAt,
      radius: bodyRadius(length),
      length: (length * 0.52) / 0.42,
      margin: 0.4,
      forward,
    });
}

test("Amazon terrain sliding does not turn level or downward swimming into a fast uphill lift", () => {
  for (const length of [7.3, 12.5, 25, 30])
    for (const dt of [1 / 20, 1 / 30, 1 / 60])
      for (const gradient of [0.25, 2, 15])
        for (const pitch of [0, (-12 * Math.PI) / 180]) {
          const forward = { x: Math.cos(pitch), y: Math.sin(pitch), z: 0 },
            floorHeight = slopeFloor(gradient, length, forward),
            start = { x: 0, y: floorHeight(0, 0), z: 0 },
            desired = {
              x: forward.x * 12 * dt,
              y: start.y + forward.y * 12 * dt,
              z: 0,
            },
            actual = resolveMotion(start, desired, {
              floorHeight,
              terrainSlide: true,
              radius: bodyRadius(length),
              length,
              forward,
            });
          assert.ok(
            distance(start, actual.position) <= 12 * dt + 1e-6,
            `${length}/${dt}/${gradient}/${pitch}: displacement exceeds swimming budget`,
          );
          assert.ok(
            actual.position.y >= floorHeight(actual.position.x, 0) - 1e-7,
          );
          assert.equal(actual.stuck, false);
          if (gradient >= 2 && pitch === 0)
            assert.ok(actual.position.y - start.y < 6 * dt + 1e-6);
        }
});

test("A requested ascent, flat water and downward travel away from the floor remain exact", () => {
  for (const forward of [
    { x: 0, y: 1, z: 0 },
    { x: Math.cos(0.8), y: Math.sin(0.8), z: 0 },
    { x: -1, y: 0, z: 0 },
  ]) {
    const length = 30,
      floorHeight = slopeFloor(0.25, length, forward),
      start = { x: 0, y: floorHeight(0, 0) + 0.2, z: 0 },
      desired = {
        x: forward.x * 0.4,
        y: start.y + forward.y * 0.4,
        z: forward.z * 0.4,
      };
    assert.deepEqual(
      resolveMotion(start, desired, { floorHeight, terrainSlide: true })
        .position,
      desired,
    );
  }
});

test("Continuous plane sliding stays stable at20/30/60Hz without an added vertical budget", () => {
  for (const length of [7.3, 12.5, 25, 30])
    for (const gradient of [0.25, 2, 15]) {
      const forward = { x: 1, y: 0, z: 0 },
        floorHeight = slopeFloor(gradient, length, forward),
        outcomes = [];
      for (const hz of [20, 30, 60]) {
        let position = { x: 0, y: floorHeight(0, 0), z: 0 };
        for (let frame = 0; frame < hz * 2; frame++) {
          const next = resolveMotion(
            position,
            { ...position, x: position.x + 12 / hz },
            { floorHeight, terrainSlide: true, length, forward },
          );
          assert.ok(distance(position, next.position) <= 12 / hz + 1e-6);
          assert.ok(next.position.y >= floorHeight(next.position.x, 0) - 1e-7);
          position = next.position;
        }
        outcomes.push(position);
      }
      for (const actual of outcomes)
        assert.ok(distance(actual, outcomes[0]) < 0.005);
    }
});

test("Terrain sliding keeps real growth recovery, a wall and a low roof solid", () => {
  const floorHeight = (x) => -40 + x * 0.5,
    wall = {
      type: "box",
      x: 2,
      y: -30,
      z: 0,
      halfSize: { x: 0.2, y: 20, z: 20 },
    },
    roof = {
      type: "box",
      x: 0,
      y: -34,
      z: 0,
      halfSize: { x: 20, y: 0.2, z: 20 },
    },
    options = {
      floorHeight,
      terrainSlide: true,
      colliders: [wall, roof],
      radius: 0.65,
    },
    recovered = resolveMotion(
      { x: -2, y: -48, z: 0 },
      { x: -2, y: -48, z: 0 },
      options,
    ),
    result = resolveMotion(recovered.position, { x: 5, y: -32, z: 0 }, options);
  assert.ok(recovered.position.y >= floorHeight(-2));
  assert.equal(recovered.stuck, false);
  assert.equal(isPositionBlocked(result.position, options), false);
  assert.ok(result.position.x <= 1.15 + 1e-6);
  assert.ok(result.position.y <= -34.85 + 1e-6);
});

test("The default collision path retains its preceding floor projection contract", () => {
  const start = { x: 0, y: -40, z: 0 },
    desired = { x: 1, y: -40, z: 0 };
  assert.deepEqual(
    resolveMotion(start, desired, { floorHeight: (x) => -40 + 15 * x })
      .position,
    { x: 1, y: -25, z: 0 },
  );
});
