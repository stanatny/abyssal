import test from "node:test";
import assert from "node:assert/strict";
import { Group, Vector3 } from "three";
import { createAmazonSiltDrift } from "../src/amazon_silt_drift.js";
import { sampleAmazonAtmosphere } from "../src/amazon_atmosphere.js";
test("outer bend clouds follow active time, can be bypassed and clear on reset", () => {
  const group = new Group(),
    resources = new Set(),
    drift = createAmazonSiltDrift(group, resources, () => 0.1);
  const pos = drift.sites[0].anchor.clone();
  assert.equal(drift.step(1, new Vector3(0, -18, 75)), false);
  assert.equal(drift.step(1, pos), true);
  drift.step(2, pos);
  const density = drift.densityAt(pos);
  assert.ok(density > 0.7);
  assert.equal(drift.densityAt(pos.clone().add(new Vector3(0, 45, 0))), 0);
  assert.ok(
    sampleAmazonAtmosphere(pos, {}, density).fogDensity >
      sampleAmazonAtmosphere(pos).fogDensity,
  );
  drift.step(0, pos);
  assert.equal(drift.densityAt(pos), density);
  drift.step(0.01, pos, true);
  assert.equal(group.children[0].visible, false);
  drift.step(15, pos);
  assert.equal(drift.densityAt(pos), 0);
  assert.equal(drift.step(0.5, pos), false);
  drift.reset();
  assert.equal(drift.densityAt(pos), 0);
  assert.equal(drift.step(0.5, pos), true);
  assert.equal(resources.size, 2);
  for (const r of resources) r.dispose();
});
