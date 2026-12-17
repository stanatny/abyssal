import test from "node:test";
import assert from "node:assert/strict";
import {
  seabedRelief,
  seabedReliefFields,
  preserveSeabedArea,
} from "../src/seabed_relief.js";

const regions = [
  "hawaii",
  "atlantis",
  "bermuda",
  "mariana",
  "europa",
  "penglai",
  "odyssey",
];

test("localized seabed fields have raised deposits, shallow scours and unchanged open areas", () => {
  for (const region of regions) {
    let high = 0,
      low = 0,
      unchanged = 0;
    for (let z = -1250; z < 40; z += 11.7)
      for (let x = -295; x < 295; x += 13.1) {
        const value = seabedRelief(region, x, z, -180);
        assert.ok(Number.isFinite(value));
        assert.ok(Math.abs(value) < 3.2, `${region} bounded ${value}`);
        assert.equal(seabedRelief(region, x, z, -180), value);
        high = Math.max(high, value);
        low = Math.min(low, value);
        if (value === 0) unchanged++;
      }
    assert.ok(high > 0.45, `${region} actual raised deposits`);
    assert.ok(low < -0.35, `${region} actual scours`);
    assert.ok(unchanged > 100, `${region} open areas between fields`);
  }
});

test("relief fades out before dry terrain and never leaks outside its local ellipses", () => {
  for (const region of regions) {
    assert.equal(seabedRelief(region, 50, -250, -18), 0);
    assert.equal(seabedRelief(region, 50, -250, 20), 0);
    assert.equal(seabedRelief(region, 10000, 10000, -200), 0);
    for (const p of seabedReliefFields(region).slice(0, 5)) {
      assert.ok(Object.isFrozen(p));
      assert.ok(p.wave >= 54 && p.wave <= 82);
      assert.ok(p.rx >= 67 && p.rz >= 60);
    }
  }
});

test("support-bed masks retain the complete footprint and join without a height step", () => {
  const bounds = { minX: -30, maxX: 20, minZ: -80, maxZ: -10 };
  for (let x = -30; x <= 20; x += 2)
    for (let z = -80; z <= -10; z += 2)
      assert.equal(preserveSeabedArea(x, z, bounds), 0);
  assert.equal(preserveSeabedArea(44, -40, bounds), 1);
  assert.equal(preserveSeabedArea(20, -40, bounds), 0);
  const small = preserveSeabedArea(20.001, -40, bounds);
  assert.ok(small >= 0 && small < 1e-8);
  assert.ok(Math.abs(preserveSeabedArea(43.999, -40, bounds) - 1) < 1e-8);
  assert.ok(preserveSeabedArea(30, -90, bounds) > 0);
});

test("field sampling is independent of call order and rejects invalid input", () => {
  const before = seabedRelief("bermuda", -130, -480, -320);
  for (const r of regions) seabedRelief(r, 140, -830, -550);
  assert.equal(seabedRelief("bermuda", -130, -480, -320), before);
  assert.throws(() => seabedRelief("amazon", 0, 0, -100), /Unknown/);
  assert.throws(() => seabedRelief("hawaii", NaN, 0, -100), /finite/);
  assert.throws(() => seabedReliefFields("unknown"), /Unknown/);
});
