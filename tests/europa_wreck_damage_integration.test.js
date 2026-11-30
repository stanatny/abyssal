import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaResearchWreckSteps } from "../src/europa_research_wreck.js";
import { europaSeabedHeight } from "../src/europa_config.js";

function fixture() {
  const parent = new THREE.Group(),
    resources = new Set();
  const steps = createEuropaResearchWreckSteps(parent, {
    heightAt: europaSeabedHeight,
    keep: (resource) => (resources.add(resource), resource),
    time: { value: 0 },
  });
  let result;
  do result = steps.next();
  while (!result.done);
  return {
    parent,
    wreck: result.value,
    dispose() {
      for (const r of resources) r.dispose();
    },
  };
}

test("Every worn-material user, including four external feet and nine debris meshes, supplies actual color attributes", () => {
  const f = fixture();
  try {
    let feet = 0,
      debris = 0,
      checked = 0;
    f.parent.traverse((mesh) => {
      if (
        !mesh.isMesh ||
        ![].concat(mesh.material).some((m) => m.userData.wreckDamageRole)
      )
        return;
      if (mesh.name === "research_wreck_terrain_foot") feet++;
      if (mesh.parent?.name === "europa_research_debris") debris++;
      const color = mesh.geometry.getAttribute("color");
      assert.ok(
        color,
        `Missing worn color on ${mesh.name || mesh.parent?.name}`,
      );
      assert.equal(color.itemSize, 3);
      assert.equal(color.count, mesh.geometry.attributes.position.count);
      for (const value of color.array)
        assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
      checked++;
    });
    assert.equal(feet, 4);
    assert.equal(debris, 9);
    assert.ok(checked > 13);
  } finally {
    f.dispose();
  }
});

test("Every actual painted mesh has nonconstant secondary UVs inside the nonwrapped coating image", () => {
  const f = fixture();
  try {
    let paintedDebris = 0,
      checked = 0;
    f.parent.traverse((mesh) => {
      if (
        !mesh.isMesh ||
        ![].concat(mesh.material).some((m) => m.name === "wreck_ceramic_panels")
      )
        return;
      if (mesh.parent?.name === "europa_research_debris") paintedDebris++;
      const uv = mesh.geometry.getAttribute("uv1");
      assert.ok(uv, `Missing coating UVs on ${mesh.name || mesh.parent?.name}`);
      assert.equal(uv.itemSize, 2);
      assert.equal(uv.count, mesh.geometry.attributes.position.count);
      let min = Infinity,
        max = -Infinity;
      for (const value of uv.array) {
        assert.ok(
          Number.isFinite(value) && value >= -1e-7 && value <= 1 + 1e-7,
        );
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      assert.ok(
        max - min > 0.1,
        "Actual coating samples must not collapse to one texel",
      );
      checked++;
    });
    assert.equal(paintedDebris, 6);
    assert.ok(checked > 6);
  } finally {
    f.dispose();
  }
});
