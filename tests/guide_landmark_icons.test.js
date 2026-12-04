import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import {
  GUIDE_LANDMARK_ICONS,
  guideLandmarkIconMarkup,
} from "../src/guide_landmark_icons.js";
import { REGIONS } from "../src/expedition_config.js";
import { setLanguage } from "../src/i18n.js";
import { REWARDS } from "../src/reward_config.js";

// 仅忽略样式导入，名册、地区归属和本地化均执行真实图鉴构建逻辑。
const cssHook = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/src/ocean_guide.css"))
      return { format: "module", source: "", shortCircuit: true };
    return nextLoad(url, context);
  },
});
const { buildOceanCatalog, filterOceanCatalog } = await import(
  "../src/ocean_guide.js"
);
cssHook.deregister();

const hazardEntries = () =>
  buildOceanCatalog().filter(
    (entry) => entry.category === "hazard" && !entry.modelPreview,
  );
const shape = (markup) =>
  markup.replace(/^<svg\b[^>]*>/, "").replace(/<\/svg>$/, "");

test("the icon registry covers every actual landmark exactly once", () => {
  const ids = hazardEntries().map((entry) => entry.id);
  assert.equal(ids.length, 31);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(Object.keys(GUIDE_LANDMARK_ICONS).sort(), ids.sort());
  assert.ok(Object.isFrozen(GUIDE_LANDMARK_ICONS));
});

test("all eight real regional catalogs resolve their own landmark illustrations", () => {
  const regions = REGIONS.filter((region) => region.available);
  assert.equal(regions.length, 8);
  for (const region of regions) {
    const entries = filterOceanCatalog(buildOceanCatalog(region.id), {
      regionId: region.id,
      category: "hazard",
    });
    assert.ok(entries.length, region.id);
    for (const entry of entries) {
      if (entry.modelPreview) continue;
      const markup = guideLandmarkIconMarkup(entry.id);
      assert.ok(markup.startsWith("<svg "), `${region.id}/${entry.id}`);
      assert.ok(
        markup.includes(`data-landmark-icon="${entry.id}"`),
        `${region.id}/${entry.id}`,
      );
      assert.ok(shape(markup).trim(), entry.id);
    }
  }
});

test("known landmarks differ by geometry rather than only a color or metadata", () => {
  const illustrations = hazardEntries().map((entry) =>
    shape(guideLandmarkIconMarkup(entry.id)),
  );
  assert.equal(new Set(illustrations).size, illustrations.length);
  for (const illustration of illustrations)
    assert.doesNotMatch(
      illustration,
      /\b(?:stroke|fill)\s*=\s*["'](?:#[\da-f]+|rgb|hsl)/i,
    );
});

test("different Atlantis puzzle records retain different icons despite sharing kind", () => {
  const entries = hazardEntries();
  const chest = entries.find((entry) => entry.id === "atlantis_key_chest");
  const mural = entries.find((entry) => entry.id === "atlantis_mural_path");
  assert.ok(chest && mural);
  assert.equal(chest.kind, mural.kind);
  assert.notEqual(chest.id, mural.id);
  assert.notEqual(
    shape(guideLandmarkIconMarkup(chest.id)),
    shape(guideLandmarkIconMarkup(mural.id)),
  );
});

test("the three caves no longer inherit their shared legacy arch silhouette", () => {
  const caves = hazardEntries().filter((entry) =>
    ["kaiju_lair", "luminous_grotto", "fossil_passage"].includes(entry.id),
  );
  assert.equal(caves.length, 3);
  assert.equal(new Set(caves.map((entry) => entry.symbol)).size, 1);
  assert.equal(
    new Set(caves.map((entry) => shape(guideLandmarkIconMarkup(entry.id))))
      .size,
    caves.length,
  );
});

test("shared old thermal glyphs do not collapse distinct hazards back to one icon", () => {
  const thermalGlyph = hazardEntries().find(
    (entry) => entry.id === "deep_thermal_vents",
  ).symbol;
  const repeatedGlyphEntries = hazardEntries().filter(
    (entry) => entry.symbol === thermalGlyph,
  );
  assert.ok(repeatedGlyphEntries.length > 2);
  assert.equal(
    new Set(
      repeatedGlyphEntries.map((entry) =>
        shape(guideLandmarkIconMarkup(entry.id)),
      ),
    ).size,
    repeatedGlyphEntries.length,
  );
});

test("simultaneous list and detail instances have no global SVG identifiers or references", () => {
  for (const { id } of hazardEntries()) {
    const first = guideLandmarkIconMarkup(id);
    const second = guideLandmarkIconMarkup(id);
    assert.equal(first, second);
    const simultaneous = first + second;
    assert.equal((simultaneous.match(/<svg\b/g) || []).length, 2);
    assert.doesNotMatch(simultaneous, /\s+id\s*=/i, id);
    assert.doesNotMatch(simultaneous, /\b(?:href|xlink:href)\s*=/i, id);
    assert.doesNotMatch(simultaneous, /url\s*\(/i, id);
    assert.doesNotMatch(simultaneous, /<(?:defs|use|clipPath|mask)\b/i, id);
  }
});

test("landmark SVGs are static decorative markup with a shared scalable color contract", () => {
  for (const { id } of hazardEntries()) {
    const markup = guideLandmarkIconMarkup(id);
    assert.match(markup, /viewBox="0 0 64 64"/, id);
    assert.match(markup, /aria-hidden="true"/, id);
    assert.match(markup, /focusable="false"/, id);
    assert.match(markup, /stroke="currentColor"/, id);
    assert.doesNotMatch(
      markup,
      /<(?:script|foreignObject|image|animate|animateTransform|set|canvas)\b|\s+on\w+\s*=/i,
      id,
    );
    for (const tag of markup.matchAll(/<\/?([A-Za-z][\w:-]*)\b/g))
      assert.ok(["svg", "path", "g", "circle", "ellipse"].includes(tag[1]), id);
  }
});

test("unknown and inherited property names return the caller's text fallback", () => {
  for (const id of [
    "",
    "future_unregistered_landmark",
    "__proto__",
    "prototype",
    "constructor",
    "toString",
    "valueOf",
    "hasOwnProperty",
    'kaiju_lair" onload="alert(1)',
    null,
    undefined,
  ])
    assert.equal(guideLandmarkIconMarkup(id), "", String(id));
});

test("creature and human records and real reward pickup symbols stay outside the landmark registry", () => {
  const before = structuredClone(REWARDS);
  for (const entry of buildOceanCatalog().filter(
    (entry) => entry.category !== "hazard",
  ))
    assert.equal(guideLandmarkIconMarkup(entry.id), "", entry.id);
  for (const [id, reward] of Object.entries(REWARDS)) {
    assert.ok(reward.symbol, id);
    assert.equal(guideLandmarkIconMarkup(`reward_${id}`), "", id);
  }
  assert.deepEqual(REWARDS, before);
});

test("language changes preserve the actual record IDs and exact icon geometry", () => {
  try {
    setLanguage("zh-CN");
    const chinese = hazardEntries().map(({ id }) => [
      id,
      guideLandmarkIconMarkup(id),
    ]);
    setLanguage("en");
    const english = hazardEntries().map(({ id }) => [
      id,
      guideLandmarkIconMarkup(id),
    ]);
    assert.deepEqual(english, chinese);
  } finally {
    setLanguage("zh-CN");
  }
});
