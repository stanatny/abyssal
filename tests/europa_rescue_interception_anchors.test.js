import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { preyCaptureOffsets } from "../src/prey_capture.js";
import { europaEscortRamNose } from "../src/europa_rescue_encounters.js";
test("all four characters use the complete physical leading tip, independently of feeding order", () => {
  for (const character of ["orca", "squid", "zombie_shark", "mechanical_shark"])
    for (const f of [
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0.6, -0.8, 0),
    ]) {
      const position = new THREE.Vector3(0, -850, -990),
        previous = position.clone().addScaledVector(f, -0.5);
      const nose = europaEscortRamNose({
        playerPosition: position,
        previousPlayer: previous,
        forward: f,
        playerLength: 25,
      });
      assert.ok(
        Math.abs(nose.end.clone().sub(position).dot(f) - 10.5) < 1e-8,
        character,
      );
      assert.ok(
        Math.abs(nose.start.clone().sub(previous).dot(f) - 10.5) < 1e-8,
        character,
      );
      assert.ok(Math.abs(nose.end.distanceTo(nose.start) - 0.5) < 1e-8);
    }
  assert.deepEqual(preyCaptureOffsets("squid"), [0.36, -0.36]);
  assert.deepEqual(preyCaptureOffsets("orca"), [-0.36]);
});
test("nonfinite or zero-facing input cannot create an invisible ram", () => {
  const p = new THREE.Vector3();
  assert.equal(
    europaEscortRamNose({
      playerPosition: p,
      previousPlayer: p,
      forward: p,
      playerLength: 25,
    }),
    null,
  );
  assert.equal(
    europaEscortRamNose({
      playerPosition: p,
      previousPlayer: p,
      forward: new THREE.Vector3(NaN, 0, -1),
      playerLength: 25,
    }),
    null,
  );
});
