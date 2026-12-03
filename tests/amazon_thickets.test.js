import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { broadLeafGeometry } from "../src/amazon_forest.js";
import { createAmazonPlantSurface } from "../src/amazon_plant_surface.js";
import {
  amazonIslandBounds,
  amazonIslandCeiling,
  AMAZON_LAYOUT,
} from "../src/amazon_config.js";
const module = await import("../src/amazon_thickets.js").catch((error) => {
  if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  return {
    amazonThicketGeometry: () => {
      const g = broadLeafGeometry();
      g.computeBoundingBox();
      return g;
    },
  };
});

test("two volumetric thicket kits retain connected curved leaves with real height and breadth", () => {
  for (const kind of ["ribbon", "broad"]) {
    const g = module.amazonThicketGeometry(kind),
      p = g.attributes.position;
    const size = g.boundingBox.getSize(new T.Vector3());
    assert.ok(size.y >= 8 && size.y <= 26, `${kind}: height ${size.y}`);
    assert.ok(
      Math.max(size.x, size.z) >= 12 && Math.max(size.x, size.z) <= 26,
      `${kind}: footprint ${size.toArray()}`,
    );
    assert.ok(g.index.count / 3 >= 400 && g.index.count / 3 <= 600);
    assert.equal(g.attributes.uv.count, p.count);
    assert.equal(g.attributes.normal.count, p.count);
    assert.equal(g.attributes.color.count, p.count);
    let roots = 0,
      canopy = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) < 1e-6) roots++;
      if (p.getY(i) > size.y * 0.65) canopy++;
    }
    assert.ok(roots >= 27, "every real leaf reaches the common root");
    assert.ok(canopy > p.count * 0.15, "a real upper volume exists");
    g.dispose();
  }
});

test("groves use shared soft batches, actual complete fitted vertices and no new surface texture", (t) => {
  const fieldResources = new Set(),
    surface = createAmazonPlantSurface(fieldResources);
  const root = new T.Group(),
    resources = new Set(),
    chunks = [],
    clock = Object.freeze({ value: 0 });
  for (const _ of module.createAmazonThickets(root, resources, chunks, {
    surface,
    clock,
  })) {
  }
  const matrix = new T.Matrix4(),
    v = new T.Vector3(),
    origin = new T.Vector3(),
    at = {},
    habitats = new Set(),
    kits = new Set();
  let count = 0,
    checked = 0,
    tall = 0,
    nursery = 0,
    deepCount = 0;
  const deepBasins = new Set();
  const geometries = new Set(),
    materials = new Set();
  try {
    for (const mesh of root.children) {
      assert.ok(mesh.isInstancedMesh);
      assert.equal(mesh.userData.softVegetation, true);
      assert.equal(mesh.material.transparent, false);
      geometries.add(mesh.geometry);
      materials.add(mesh.material);
      kits.add(mesh.userData.thicketKind);
      mesh.userData.habitats.forEach((h) => habitats.add(h));
      count += mesh.count;
      const p = mesh.geometry.attributes.position,
        inv = mesh.geometry.attributes.thicketInvHeight;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        origin.setFromMatrixPosition(matrix);
        surface.sample(origin.x, origin.z, at);
        const instanceScale = Math.hypot(
          matrix.elements[0],
          matrix.elements[1],
          matrix.elements[2],
        );
        assert.ok(Math.abs(origin.y - at.y - 0.1) < 0.001);
        let peak = 0;
        for (let j = 0; j < p.count; j++)
          for (const phase of [-1, 0, 1]) {
            v.fromBufferAttribute(p, j);
            v.x += ((phase * 0.18) / instanceScale) * (v.y * inv.getX(j)) ** 2;
            v.applyMatrix4(matrix);
            assert.ok(
              v.y >= surface.sample(v.x, v.z, at).y - 0.121,
              "all actual leaves stay outside floor",
            );
            const cap = amazonIslandBounds(v.z),
              ceiling =
                cap && v.x > cap.left && v.x < cap.right
                  ? amazonIslandCeiling(v.x, v.z)
                  : 4;
            assert.ok(
              v.y <= ceiling - 0.45,
              "leaves and sway stay below roof/water",
            );
            assert.ok(mesh.boundingBox.containsPoint(v));
            assert.ok(
              v.distanceTo(mesh.boundingSphere.center) <=
                mesh.boundingSphere.radius + 0.001,
            );
            peak = Math.max(peak, v.y - origin.y);
            checked++;
          }
        assert.ok(
          peak >= (mesh.userData.deepCanopy ? 33.8 : 7.8) &&
            peak <= (mesh.userData.deepCanopy ? 44.25 : 26.25),
          `actual plant height ${peak}`,
        );
        if (peak > 17) tall++;
        if (mesh.userData.deepCanopy) {
          deepCount++;
          const basin = AMAZON_LAYOUT.basins.find(
            (b) =>
              Math.abs(origin.x - b.home[0]) < b.outerHalfWidth &&
              Math.abs(origin.z - b.z) < b.outerHalfLength,
          );
          assert.ok(basin, "high crowns belong to an actual deep basin");
          deepBasins.add(basin.kind);
        }
        if (origin.z >= -120) {
          nursery++;
          assert.ok(peak <= 10.8);
          assert.ok(Math.hypot(origin.x, origin.z - 75) > 70);
        }
      }
    }
    assert.equal(geometries.size, 2);
    assert.equal(materials.size, 1);
    assert.equal(kits.size, 2);
    assert.ok(
      count > 900 && count < 12000,
      `bounded dense grove stock ${count}`,
    );
    assert.ok(tall > 200 && checked > 100000);
    assert.ok(deepCount >= 16 && deepCount <= 24);
    assert.equal(deepBasins.size, 3);
    assert.ok(
      habitats.has("side_pool") &&
        habitats.has("deep_basin") &&
        habitats.has("river_arm"),
    );
    assert.equal(chunks.length, root.children.length);
    assert.equal(
      [...resources].filter((r) => r.isTexture).length,
      0,
      "the existing field is reused, not copied",
    );
    assert.equal(fieldResources.size, 1);
    const material = [...materials][0],
      shader = {
        uniforms: {},
        vertexShader:
          "#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>",
        fragmentShader: "#include <common>\n#include <color_fragment>",
      };
    material.onBeforeCompile(shader, {});
    assert.equal(shader.uniforms.amazonThicketTime, clock);
    assert.match(shader.vertexShader, /sin\(amazonThicketTime \* 0\.65\)/);
    assert.match(
      shader.vertexShader,
      /max\(length\(instanceMatrix\[0\]\.xyz\)/,
    );
    assert.match(shader.vertexShader, /objectNormal\.y -=/);
    assert.match(shader.fragmentShader, /vLeafDetail/);
    t.diagnostic(
      JSON.stringify({
        count,
        batches: chunks.length,
        tall,
        nursery,
        deepCount,
        deepBasins: [...deepBasins],
        checked,
        habitats: [...habitats],
      }),
    );
  } finally {
    root.traverse((n) => {
      if (n.isInstancedMesh) n.dispose();
    });
    for (const r of resources) r.dispose();
    for (const r of fieldResources) r.dispose();
  }
});
