import test from "node:test";
import assert from "node:assert/strict";
import {
  AMAZON_BIOMES,
  AMAZON_LORD_SITES,
  AMAZON_WORLD as W,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
} from "../src/amazon_config.js";
import { getExpedition } from "../src/expedition_config.js";
import { regionZone } from "../src/region_appearance.js";
import { getRegionalRare } from "../src/regional_rare.js";
import { deepHazardAnchors } from "../src/deep_hazards.js";
import { setLanguage, t } from "../src/i18n.js";

test("Amazon basin HUD follows the three separated actual territories instead of depth and side alone", () => {
  for (const [kind, expected] of Object.entries({
    thunderbarbel: "root_vault",
    yacumama: "serpent_pool",
    rootjaw: "rootjaw_pool",
  })) {
    const p = AMAZON_LORD_SITES[kind].home;
    assert.equal(
      regionZone("amazon", -p[1], { x: p[0], y: p[1], z: p[2] }).name,
      AMAZON_BIOMES.find((b) => b.id === expected).name,
    );
  }
  for (const id of ["west_oxbow", "east_loop", "backwater"]) {
    const b = AMAZON_BIOMES.find((b) => b.id === id),
      p = b.anchor;
    assert.equal(
      regionZone("amazon", -p[1], { x: p[0], y: p[1], z: p[2] }).name,
      b.name,
    );
  }
  assert.equal(
    regionZone("amazon", 18, { x: 0, y: -18, z: 75 }).name,
    "浮叶育幼湾",
  );
});

test("relocated rare habitats and both silt hazards remain inside expanded wet water columns", () => {
  const rare = getRegionalRare("amazon");
  assert.equal(rare.population, 1);
  for (const p of rare.spawnAnchors) {
    const [x, y, z] = p,
      bounds = amazonIslandBounds(z);
    assert.ok(x > W.minX && x < W.maxX && z > W.minZ && z < W.maxZ);
    assert.ok(y - amazonSeabedHeight(x, z) > 6);
    assert.ok(
      y + 4 <
        (bounds && x > bounds.left && x < bounds.right
          ? amazonIslandCeiling(x, z)
          : W.surfaceY),
    );
  }
  const sites = deepHazardAnchors({}, "amazon");
  assert.equal(sites.length, 2);
  for (const s of sites) {
    assert.ok(s.z < -1200);
    assert.ok(s.x > W.minX && s.x < W.maxX);
    assert.ok(
      amazonSeabedHeight(s.x, s.z) < -300,
      "side dangers remain on the actual deep basin bed",
    );
  }
});

test("redesigned river story, split home text and all landmark names have both language paths", () => {
  const region = getExpedition("amazon").region;
  const copy = [
    region.description,
    region.departureHint,
    ...AMAZON_BIOMES.map((b) => b.name),
    "沿分汊曲流深入淹没雨林，穿过牛轭回湾与暗水根拱。",
    "浑水藏着猎手；东汊浅滩与深潭藏着四位主宰。",
    "沿沉根与鱼群深入曲流，四条根拱横道连接分汊；浑水河湾藏有猎手，宽阔深潭留出绕行与反击空间。",
    "狩猎河道猎手 · 沿曲流与回湾补给",
  ];
  try {
    setLanguage("en");
    for (const value of copy)
      assert.doesNotMatch(t(value), /[\u3400-\u9fff]/, value);
    setLanguage("zh-CN");
    for (const value of copy) assert.equal(t(value), value);
  } finally {
    setLanguage("zh-CN");
  }
});
