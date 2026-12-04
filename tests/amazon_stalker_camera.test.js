import assert from "node:assert/strict";
import test from "node:test";
import { Box3, Vector3 } from "three";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { liftAmazonStalkerCamera } from "../src/amazon_stalker_camera.js";

test("follow lens clears the full posed aquatic skin including spines without changing art or contacts", () => {
  const monster = createIpupiara();
  monster.scale.setScalar(44);
  const skin = monster.userData.motionRig.mesh;
  const original = skin.geometry.attributes.position.array.slice();
  const bounds = new Box3(),
    vertex = new Vector3();
  for (let i = 0; i < 8; i++) {
    monster.position.set(-380 + i * 3, -79 + i * 5, -620 - i * 10);
    monster.rotation.set(i * 0.04, i * 0.25, 0, "YXZ");
    monster.userData.animate(i * 0.22, 1, {
      attack: i / 8,
      turn: 0.8,
      aimPitch: 0.32,
    });
    monster.updateMatrixWorld(true);
    skin.skeleton.update();
    bounds.makeEmpty();
    for (let j = 0; j < skin.geometry.attributes.position.count; j++)
      bounds.expandByPoint(
        skin.getVertexPosition(j, vertex).applyMatrix4(skin.matrixWorld),
      );
    const lens = bounds.getCenter(new Vector3());
    lens.y = bounds.max.y - 0.2;
    const x = lens.x,
      z = lens.z;
    assert.equal(liftAmazonStalkerCamera(lens, monster, i, 0.7), true);
    assert.ok(lens.y >= bounds.max.y + 0.7);
    assert.ok(
      lens.y < bounds.max.y + 8,
      "camera lift remains near the actual upper skin",
    );
    assert.equal(lens.x, x);
    assert.equal(lens.z, z);
    const again = lens.clone();
    liftAmazonStalkerCamera(lens, monster, i, 0.7);
    assert.deepEqual(lens, again);
  }
  assert.deepEqual(skin.geometry.attributes.position.array, original);
  assert.equal(monster.userData.stalkerBody.length, 10);
});

test("open water, hidden monster and below-body lenses retain their ordinary follow position", () => {
  const monster = createIpupiara();
  monster.scale.setScalar(44);
  monster.userData.animate(0, 0.5);
  monster.updateMatrixWorld(true);
  for (const coordinates of [
    [0, 80, 0],
    [90, 0, 0],
    [0, -30, 0],
  ]) {
    const lens = new Vector3(...coordinates),
      before = lens.clone();
    assert.equal(liftAmazonStalkerCamera(lens, monster, 0), false);
    assert.deepEqual(lens, before);
  }
  monster.visible = false;
  const lens = new Vector3();
  assert.equal(liftAmazonStalkerCamera(lens, monster, 1), false);
  assert.deepEqual(lens, new Vector3());
});
