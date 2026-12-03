import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  amazonCarpetGeometry,
  createAmazonGroundCover,
} from "../src/amazon_ground_cover.js";
import { createAmazonPlantSurface } from "../src/amazon_plant_surface.js";

test("ground carpet retains distinct curved leaves, veins and physical height rather than a ground plane", () => {
  const g = amazonCarpetGeometry();
  try {
    assert.equal(g.index.count / 3, 9 * 40);
    assert.equal(g.attributes.uv.count, g.attributes.position.count);
    assert.equal(g.attributes.normal.count, g.attributes.position.count);
    assert.equal(g.attributes.color.count, g.attributes.position.count);
    assert.ok(g.boundingBox.max.y > 0.6 && g.boundingBox.max.y < 1.5);
    assert.ok(g.boundingBox.min.y >= 0);
    const n = new THREE.Vector3();
    let varied = 0;
    for (let i = 0; i < g.attributes.normal.count; i++) {
      n.fromBufferAttribute(g.attributes.normal, i);
      if (n.y < 0.95) varied++;
    }
    assert.ok(varied > g.attributes.normal.count * 0.2, "folds are geometric");
  } finally {
    g.dispose();
  }
});

test("slope-following carpet has conservative deformed bounds and keeps uniform physical-scale plants", () => {
  const root = new THREE.Group(),
    resources = new Set(),
    chunks = [];
  for (const _ of createAmazonGroundCover(root, resources, chunks)) {
  }
  const fieldResources = new Set(),
    surface = createAmazonPlantSurface(fieldResources);
  const m = new THREE.Matrix4(),
    point = new THREE.Vector3(),
    origin = new THREE.Vector3(),
    scale = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    at = {},
    bed = {};
  let count = 0,
    checked = 0;
  try {
    for (const mesh of root.children) {
      count += mesh.count;
      assert.equal(mesh.name, "amazon_leaf_carpet");
      assert.equal(mesh.material.transparent, false);
      assert.equal(mesh.userData.terrainConforming, true);
      assert.ok(mesh.boundingSphere.radius > 0);
      const indices = new Set([0, Math.floor(mesh.count / 2), mesh.count - 1]);
      for (const i of indices) {
        mesh.getMatrixAt(i, m);
        m.decompose(origin, q, scale);
        assert.ok(
          Math.abs(scale.x - scale.y) < 1e-6 &&
            Math.abs(scale.y - scale.z) < 1e-6,
        );
        surface.sample(origin.x, origin.z, at);
        assert.ok(
          Math.abs(origin.y - at.y - 0.035) < 0.001,
          "root is fitted to the actual float surface",
        );
        for (let v = 0; v < mesh.geometry.attributes.position.count; v += 11) {
          point
            .fromBufferAttribute(mesh.geometry.attributes.position, v)
            .applyMatrix4(m);
          surface.sample(point.x, point.z, bed);
          point.y +=
            bed.y -
            (at.y +
              at.dx * (point.x - origin.x) +
              at.dz * (point.z - origin.z));
          assert.ok(
            point.y >= bed.y - 0.01,
            "curved leaf remains outside the floor",
          );
          assert.ok(
            mesh.boundingBox.containsPoint(point),
            "deformed vertex retained by actual bounds",
          );
          assert.ok(
            point.distanceTo(mesh.boundingSphere.center) <=
              mesh.boundingSphere.radius + 1e-5,
          );
          checked++;
        }
      }
    }
    assert.ok(count > 80000 && count < 180000);
    assert.ok(checked > 50000);
    assert.equal(chunks.length, root.children.length);
    for (const c of chunks)
      assert.ok(c.range >= c.group.boundingSphere.radius + 149);
  } finally {
    for (const r of [...resources, ...fieldResources]) r.dispose();
    root.traverse((m) => {
      if (m.isInstancedMesh) m.dispose();
    });
  }
});

test("cancelling map construction during HF planting releases the partial scene", async () => {
  const { createAmazonOceanSteps } = await import("../src/amazon_ocean.js");
  const scene = new THREE.Group(),
    it = createAmazonOceanSteps(scene);
  let step;
  do {
    step = it.next();
    assert.equal(step.done, false);
  } while (step.value !== "river-hf-foliage-fit");
  assert.ok(scene.children.length > 0);
  it.return();
  assert.equal(scene.children.length, 0);
});
