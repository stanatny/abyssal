import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAmazonUnderstory } from "../src/amazon_understory.js";
import {
  createAmazonBedTriangleSampler,
  amazonBankStations,
} from "../src/amazon_bank_relief.js";
import { AMAZON_LAYOUT } from "../src/amazon_config.js";

test("independent river understory covers every channel district and deep basin with fitted leaves", () => {
  const root = new THREE.Group(),
    resources = new Set(),
    chunks = [];
  for (const _ of createAmazonUnderstory(root, resources, chunks, {
    value: 0,
  })) {
  }
  let count = 0;
  const habitats = new Set(),
    bands = new Set(),
    matrix = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    floor = createAmazonBedTriangleSampler(),
    sample = {};
  const basinCounts = new Map(AMAZON_LAYOUT.basins.map((b) => [b.kind, 0]));
  for (const mesh of root.children) {
    assert.equal(mesh.name, "amazon_living_understory");
    assert.ok(mesh.isInstancedMesh);
    count += mesh.count;
    mesh.userData.habitats.forEach((h) => habitats.add(h));
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      p.setFromMatrixPosition(matrix);
      bands.add(Math.floor(-p.z / 400));
      assert.ok(
        Math.abs(p.y - floor(p.x, p.z, sample).y - 0.03) < 0.0003,
        "Float32 instance root is attached to rendered bed",
      );
      for (const b of AMAZON_LAYOUT.basins)
        if (
          Math.abs(p.z - b.z) < b.flatHalfLength &&
          Math.abs(p.x - b.home[0]) < b.flatHalfWidth
        )
          basinCounts.set(b.kind, basinCounts.get(b.kind) + 1);
      for (let v = 0; v < mesh.geometry.attributes.position.count; v++) {
        for (const sway of [-1, 0, 1]) {
          p.fromBufferAttribute(mesh.geometry.attributes.position, v);
          p.x += sway * 0.018 * p.z * p.z;
          p.applyMatrix4(matrix);
          assert.ok(
            p.y >= floor(p.x, p.z, sample).y - 0.121,
            "animated full leaf does not enter visible bed",
          );
        }
      }
    }
  }
  assert.ok(
    count > 7000 && count < 23000,
    `bounded independently distributed stock: ${count}`,
  );
  assert.deepEqual(
    habitats,
    new Set(["river_arm", "side_pool", "root_gallery", "deep_basin"]),
  );
  assert.deepEqual([...bands].sort(), [0, 1, 2, 3, 4, 5]);
  for (const [name, n] of basinCounts)
    assert.ok(n > 350, `${name} retains bottom vegetation: ${n}`);
  assert.equal(chunks.length, root.children.length);
  assert.ok(chunks.every((c) => c.range <= 260 && Number.isFinite(c.y)));
  for (const item of resources) item.dispose();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
  });
});

test("giant embedded root fans extend through both river arms and three deep-basin margins", () => {
  const sites = amazonBankStations();
  assert.ok(sites.length >= 95);
  for (const basin of AMAZON_LAYOUT.basins) {
    const near = sites.filter(
      (s) =>
        s.habitat === "lord_bank" &&
        Math.abs(s.z - basin.z) < basin.flatHalfLength,
    );
    assert.ok(near.length >= 9);
    for (const side of [-1, 1])
      assert.ok(
        near.filter((s) => Math.sign(s.x - basin.home[0]) === side).length >= 3,
      );
  }
});

test("integrated HF foliage shares reduced motion and is disposed once with its map", async () => {
  const { createAmazonOcean } = await import("../src/amazon_ocean.js");
  const scene = new THREE.Group(),
    ocean = createAmazonOcean(scene);
  let leaf;
  ocean.root.traverse((n) => {
    if (
      !leaf &&
      n.name.startsWith("amazon_hf_foliage_high_") &&
      n.name.endsWith("_near")
    )
      leaf = n;
  });
  const shader = {
    uniforms: {},
    vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>",
  };
  leaf.material.onBeforeCompile(shader, {});
  const p = new THREE.Vector3(-416, -620, -1500);
  ocean.update(7, p, 1 / 60, true, p, true);
  assert.equal(shader.uniforms.amazonFoliageTime.value, 0);
  ocean.update(8, p, 1 / 60, true, p, false);
  assert.equal(shader.uniforms.amazonFoliageTime.value, 8);
  let geometryDisposed = 0,
    materialDisposed = 0,
    instancesDisposed = 0;
  leaf.geometry.addEventListener("dispose", () => geometryDisposed++);
  leaf.material.addEventListener("dispose", () => materialDisposed++);
  leaf.addEventListener("dispose", () => instancesDisposed++);
  ocean.dispose();
  ocean.dispose();
  assert.deepEqual(
    [geometryDisposed, materialDisposed, instancesDisposed],
    [1, 1, 1],
  );
  assert.equal(scene.children.length, 0);
});
