import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { createCreature } from "../src/creatures.js";

test("a lens inside the posed guardian clears the skin while open water keeps its follow position", (t) => {
  const guardian = createCreature("mapinguari", 43, 17);
  t.after(() => guardian.userData.disposeLocalMotion());
  const { cameraClearance } = guardian.userData;
  const bodyCenter = new Vector3(432, -3, -495);
  guardian.position.copy(bodyCenter);
  const eye = bodyCenter.clone();
  cameraClearance.lift(eye, 1, 0.7);
  assert.ok(eye.y > bodyCenter.y + 10 && eye.y < bodyCenter.y + 26);
  assert.equal(eye.x, bodyCenter.x);
  assert.equal(eye.z, bodyCenter.z);
  const clear = eye.clone();
  cameraClearance.lift(eye, 1, 0.7);
  assert.deepEqual(eye, clear);
  for (const offset of [
    [25, 4, 3],
    [0, -33, 0],
    [0, 34, 0],
    [600, 0, 0],
  ]) {
    const start = new Vector3(...offset).add(bodyCenter);
    const end = start.clone();
    cameraClearance.lift(end, 1, 0.7);
    assert.deepEqual(end, start);
  }
  guardian.position.add(new Vector3(50, 32, -20));
  guardian.rotation.y = Math.PI * 0.42;
  guardian.userData.hfRig.bones[1].rotation.x += 0.2;
  const landed = guardian.position.clone();
  cameraClearance.lift(landed, 2, 0.7);
  assert.ok(landed.y > guardian.position.y + 10);
  const oldWater = bodyCenter.clone();
  cameraClearance.lift(oldWater, 2, 0.7);
  assert.deepEqual(oldWater, bodyCenter);
});
