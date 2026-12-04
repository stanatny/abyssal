import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { probeStalkerPlayerBypass } from "../scripts/amazon_stalker_passage_audit.mjs";

test("an adult player can use a smooth real-solver bypass around a stationary conservative giant envelope", () => {
  const result = probeStalkerPlayerBypass({
    origin: new Vector3(0, -100, -600),
    length: 44,
    radius: 18.48,
    colliders: [],
    heightAt: () => -300,
  });
  assert.equal(result.straightBaseline, true);
  assert.equal(result.straightWithMonster, false);
  assert.equal(result.passed, true);
  assert.ok(result.path.length >= 80);
  assert.ok(result.path.some((pose) => Math.abs(pose.position[0]) > 20));
});

test("a genuinely tight corridor does not become a claimed bypass through projection or a smaller body", () => {
  const wall = (x, y, hx, hy) => ({
      type: "box",
      x,
      y,
      z: -600,
      halfSize: { x: hx, y: hy, z: 300 },
    }),
    result = probeStalkerPlayerBypass({
      origin: new Vector3(0, -100, -600),
      length: 44,
      radius: 18.48,
      colliders: [
        wall(-29, -100, 10, 100),
        wall(29, -100, 10, 100),
        wall(0, -60, 100, 21),
      ],
      heightAt: () => -119,
    });
  assert.equal(result.straightBaseline, true);
  assert.equal(result.straightWithMonster, false);
  assert.equal(result.passed, false);
  assert.equal(result.reason, "no-tested-local-bypass");
});
