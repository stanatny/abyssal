import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { measureUnderstoryCoverage } from "../src/amazon_understory_coverage.js";
import { createAmazonUnderstory } from "../src/amazon_understory.js";
import { createAmazonGroundCover } from "../src/amazon_ground_cover.js";
import { createAmazonBedTriangleSampler } from "../src/amazon_bank_relief.js";
import {
  AMAZON_LAYOUT,
  AMAZON_WORLD,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "../src/amazon_config.js";

function triangle(y = 0.5) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, y, -1, 1, y, -1, -1, y, 1], 3),
  );
  geometry.setIndex([0, 1, 2]);
  return geometry;
}

test("actual triangles, instance and parent transforms define a union rather than counting bounding boxes", (t) => {
  const geometry = triangle(),
    material = new THREE.MeshBasicMaterial(),
    mesh = new THREE.InstancedMesh(geometry, material, 2),
    parent = new THREE.Group(),
    instance = new THREE.Matrix4().makeTranslation(2, 0, 0);
  t.after(() => {
    geometry.dispose();
    material.dispose();
    mesh.dispose();
  });
  parent.position.set(20, 1, -10);
  parent.rotation.y = 0.7;
  parent.scale.set(2, 1, 0.8);
  mesh.position.x = 3;
  parent.add(mesh);
  mesh.setMatrixAt(0, instance);
  mesh.setMatrixAt(1, instance);
  parent.updateMatrixWorld(true);
  const world = new THREE.Matrix4().multiplyMatrices(
      mesh.matrixWorld,
      instance,
    ),
    points = [
      [-0.5, 0, -0.5],
      [0.75, 0, 0.75],
    ].map((p, i) => {
      const point = new THREE.Vector3(...p).applyMatrix4(world);
      return { ...point, weight: i ? 3 : 1, region: "fixture" };
    });
  const result = measureUnderstoryCoverage([mesh], points);
  assert.equal(result.instances, 2);
  assert.equal(result.triangles, 2);
  assert.equal(result.covered, 1);
  assert.equal(result.coverage, 0.25);
  assert.equal(result.projectedCoverage, 0.5);
  assert.deepEqual([...result.coveredMask], [1, 0]);
});

test("canopy height and normal-distance clearance are independent of projected footprint", (t) => {
  const geometry = triangle(5),
    material = new THREE.MeshBasicMaterial(),
    mesh = new THREE.Mesh(geometry, material);
  t.after(() => {
    geometry.dispose();
    material.dispose();
  });
  assert.equal(
    measureUnderstoryCoverage([mesh], [{ x: 0, y: 0, z: -0.5 }]).coverage,
    0,
  );
  const sample = [
    { x: 0, y: 1, z: -0.5, normalY: Math.SQRT1_2, weight: Math.SQRT2 },
  ];
  assert.equal(
    measureUnderstoryCoverage([mesh], sample, { maxHeight: 3 }).coverage,
    1,
  );
  assert.equal(
    measureUnderstoryCoverage([mesh], sample, { maxHeight: 2.8 }).coverage,
    0,
  );
  mesh.position.y = -10;
  assert.equal(measureUnderstoryCoverage([mesh], sample).coverage, 0);
});

test("world-space heightfield deformation uses each complete instance origin", (t) => {
  const geometry = triangle(),
    material = new THREE.MeshBasicMaterial(),
    mesh = new THREE.InstancedMesh(geometry, material, 1);
  t.after(() => {
    geometry.dispose();
    material.dispose();
    mesh.dispose();
  });
  mesh.position.set(40, -20, 70);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(4, 0, 3));
  const samples = [{ x: 43.5, y: -20.5, z: 72.5, normalY: Math.SQRT1_2 }];
  let calls = 0;
  const result = measureUnderstoryCoverage([mesh], samples, {
    maxHeight: 0.6,
    maxHorizontalDeform: 0,
    deform(point, context) {
      assert.deepEqual(context.origin.toArray(), [44, -20, 73]);
      point.y += point.x - context.origin.x;
      calls++;
    },
  });
  assert.equal(calls, 3);
  assert.equal(result.coverage, 1);
});

test("continuous low leaves cover independently selected wet bed including slopes and deep basins", async (t) => {
  const root = new THREE.Group(),
    resources = new Set(),
    chunks = [];
  for (const _ of createAmazonUnderstory(root, resources, chunks, {
    value: 0,
  })) {
  }
  for (const _ of createAmazonGroundCover(root, resources, chunks)) {
  }
  t.after(() => {
    for (const resource of resources) resource.dispose();
    root.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
    });
  });
  const floor = createAmazonBedTriangleSampler(),
    sample = {},
    samples = [];
  // 固定世界网格与生成器的格点/种植列表无关；同时覆盖各水道、林岛下与南端回水。
  for (let z = -176; z >= AMAZON_WORLD.minZ + 24; z -= 96)
    for (let x = AMAZON_WORLD.minX + 37; x < AMAZON_WORLD.maxX - 24; x += 96) {
      floor(x, z, sample);
      const island = amazonIslandBounds(z),
        roof =
          island && x > island.left && x < island.right
            ? amazonIslandCeiling(x, z)
            : AMAZON_WORLD.surfaceY;
      if (sample.y >= -12 || roof - sample.y < 1.5) continue;
      const slope = Math.hypot(sample.dx, sample.dz),
        normalY = 1 / Math.sqrt(1 + slope * slope);
      let region =
        island && x > island.left && x < island.right
          ? "gallery"
          : x < 0
            ? "west"
            : "east";
      for (const basin of AMAZON_LAYOUT.basins)
        if (
          Math.abs(x - basin.home[0]) < basin.flatHalfWidth &&
          Math.abs(z - basin.z) < basin.flatHalfLength
        )
          region = basin.kind;
      samples.push({
        x,
        y: sample.y,
        z,
        normalY,
        weight: 1 / normalY,
        region,
        slope,
      });
    }
  assert.ok(samples.length > 200);
  const meshes = root.children.filter((mesh) =>
    ["amazon_leaf_carpet", "amazon_living_understory"].includes(mesh.name),
  );
  let surface;
  if (meshes.some((mesh) => mesh.name === "amazon_leaf_carpet")) {
    const { createAmazonPlantSurface } = await import(
      "../src/amazon_plant_surface.js"
    );
    surface = createAmazonPlantSurface(resources);
  }
  const base = {},
    ground = {};
  let previous;
  const result = measureUnderstoryCoverage(meshes, samples, {
    maxHeight: 3,
    maxHorizontalDeform: 0,
    deform(point, context) {
      const { mesh, origin } = context;
      if (mesh.name !== "amazon_leaf_carpet") return;
      if (previous !== context) {
        surface.sample(origin.x, origin.z, base);
        previous = context;
      }
      surface.sample(point.x, point.z, ground);
      point.y +=
        ground.y -
        (base.y +
          base.dx * (point.x - origin.x) +
          base.dz * (point.z - origin.z));
    },
  });
  t.diagnostic(
    JSON.stringify({
      samples: result.samples,
      coverage: result.coverage,
      projected: result.projectedCoverage,
      regions: result.byRegion,
    }),
  );
  assert.ok(
    result.coverage >= 0.6,
    `actual low-leaf surface coverage: ${result.coverage}`,
  );
});
