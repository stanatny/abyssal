import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createCreature } from "../src/creatures.js";
import { preparedCreatureExterior } from "../src/creature_interior.js";

// 独立全量扫描保留优化前的穿越顺序和闭壳配对规则。
function referenceLift(root, skin, point, nearRadius) {
  if (
    point.distanceToSquared(root.position) >
    (root.userData.length * 0.85 + nearRadius) ** 2
  )
    return;
  const geometry = preparedCreatureExterior(skin.geometry);
  try {
    const shell = new THREE.SkinnedMesh(geometry, skin.material);
    shell.skeleton = skin.skeleton;
    root.updateMatrixWorld(true);
    shell.bindMatrix.copy(skin.bindMatrix);
    shell.bindMatrixInverse.copy(skin.bindMatrixInverse);
    const vertices = Array.from(
      { length: geometry.attributes.position.count },
      (_, index) =>
        shell
          .getVertexPosition(index, new THREE.Vector3())
          .applyMatrix4(skin.matrixWorld),
    );
    const bounds = new THREE.Box3().setFromPoints(vertices),
      pad = nearRadius + 0.35;
    if (
      point.y < bounds.min.y - pad ||
      point.y > bounds.max.y + pad ||
      point.x < bounds.min.x - pad ||
      point.x > bounds.max.x + pad ||
      point.z < bounds.min.z - pad ||
      point.z > bounds.max.z + pad
    )
      return;
    const y = point.y,
      ray = new THREE.Ray(),
      hit = new THREE.Vector3(),
      indices = geometry.index.array;
    for (const [dx, dz] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = point.x + dx * nearRadius,
        z = point.z + dz * nearRadius,
        heights = [];
      ray.origin.set(x, bounds.min.y - 1, z);
      ray.direction.set(0, 1, 0);
      for (let i = 0; i < indices.length; i += 3) {
        const a = vertices[indices[i]],
          b = vertices[indices[i + 1]],
          c = vertices[indices[i + 2]];
        if (
          x < Math.min(a.x, b.x, c.x) ||
          x > Math.max(a.x, b.x, c.x) ||
          z < Math.min(a.z, b.z, c.z) ||
          z > Math.max(a.z, b.z, c.z)
        )
          continue;
        if (ray.intersectTriangle(a, b, c, false, hit)) heights.push(hit.y);
      }
      heights.sort((a, b) => a - b);
      let low = null,
        last = -Infinity;
      for (const h of heights) {
        if (h - last < 0.0001) continue;
        last = h;
        if (low === null) low = h;
        else {
          if (y >= low - pad && y <= h + pad) {
            point.y = Math.max(point.y, h + pad);
            break;
          }
          low = null;
        }
      }
    }
  } finally {
    geometry.dispose();
  }
}

test("same-pose lens queries reject distant skin blocks before visiting their triangles", (t) => {
  const guardian = createCreature("mapinguari", 43, 17);
  t.after(() => guardian.userData.disposeLocalMotion());
  const clearance = guardian.userData.cameraClearance;
  // 预热完整当前姿态的外壳，但不运行竖直射线。
  clearance.lift(new THREE.Vector3(0, 34, 0), 1, 0.7);
  const min = Math.min;
  let triangleBounds = 0;
  Math.min = (...values) => {
    if (values.length === 3) triangleBounds++;
    return min(...values);
  };
  const point = new THREE.Vector3();
  try {
    clearance.lift(point, 1, 0.7);
  } finally {
    Math.min = min;
  }
  const shell = preparedCreatureExterior(guardian.userData.hfRig.mesh.geometry);
  t.after(() => shell.dispose());
  assert.ok(point.y > 10, "a genuinely obstructed lens is still lifted");
  assert.ok(
    triangleBounds < (shell.index.count / 3) * 2,
    `five rays must not rescan all ${shell.index.count / 3} triangles: ${triangleBounds} bounds`,
  );
});

test("moving and deforming skin blocks exactly match full paired-shell lens queries", (t) => {
  const guardian = createCreature("mapinguari", 43, 31),
    skin = guardian.userData.hfRig.mesh;
  t.after(() => guardian.userData.disposeLocalMotion());
  let comparisons = 0,
    lifted = 0;
  for (let pose = 0; pose < 5; pose++) {
    guardian.position.set(432 + pose * 17, -3 + pose * 13, -495 - pose * 11);
    guardian.rotation.set(-0.43 + pose * 0.17, pose * 0.72, 0);
    guardian.userData.setFloodMotion(
      -0.43 + pose * 0.1,
      pose % 2,
      pose,
      0.3,
      -0.2,
    );
    guardian.userData.setBossPhase(pose % 2 ? "windup" : "attack");
    guardian.userData.animate(pose * 0.4, 1);
    guardian.updateMatrixWorld(true);
    for (const radius of [0.7, 1.8, 4.7])
      for (const offset of [
        [0, 0, 0],
        [-7, 3, 2],
        [9, -8, -10],
        [20, 1, 8],
        [0, -34, 0],
        [0, 35, 0],
        [400, 0, 0],
      ]) {
        const actual = guardian.position
            .clone()
            .add(new THREE.Vector3(...offset)),
          expected = actual.clone(),
          startY = actual.y;
        for (let pass = 0; pass < 3; pass++) {
          referenceLift(guardian, skin, expected, radius);
          guardian.userData.cameraClearance.lift(actual, pose, radius);
          assert.deepEqual(
            actual,
            expected,
            `pose ${pose}, radius ${radius}, pass ${pass}`,
          );
          comparisons++;
          lifted += +(actual.y !== startY);
        }
      }
  }
  assert.equal(comparisons, 315);
  assert.ok(lifted > 20, "the comparison exercises actual shell crossings");
});
