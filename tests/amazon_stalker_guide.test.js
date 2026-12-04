import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { AMAZON_STALKER } from "../src/amazon_stalker_rules.js";
import { BOSS_SPECIES } from "../src/boss_rules.js";
import { setLanguage, t } from "../src/i18n.js";
import { guideLandmarkIconMarkup } from "../src/guide_landmark_icons.js";
import { REGIONS } from "../src/expedition_config.js";
import { createCreature } from "../src/creatures.js";
import * as THREE from "three";

// 只跳过样式导入；实际图鉴名册、工厂和地区筛选均保持生产实现。
const cssHook = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/src/ocean_guide.css"))
      return { format: "module", source: "", shortCircuit: true };
    return nextLoad(url, context);
  },
});
const { buildOceanCatalog, filterOceanCatalog, guideUsesStaticPreview } =
  await import("../src/ocean_guide.js");
cssHook.deregister();

const find = () =>
  buildOceanCatalog("amazon").find(
    (entry) => entry.kind === AMAZON_STALKER.kind,
  );

test("Ipupiara appears only in the Amazon lord archive without becoming a defeat objective or static landmark", () => {
  const catalog = buildOceanCatalog();
  const entries = catalog.filter((entry) => entry.kind === AMAZON_STALKER.kind);
  assert.equal(entries.length, 1);
  const entry = entries[0];
  assert.equal(entry.kind, "ipupiara");
  assert.equal(entry.name, t("伊皮乌拉"));
  assert.equal(entry.category, "lord");
  assert.equal(entry.unkillable, true);
  assert.equal(entry.role, t("终极领主 · 不可击败"));
  assert.deepEqual(
    filterOceanCatalog(catalog, { regionId: "amazon", category: "lord" })
      .map((record) => record.kind)
      .sort(),
    [
      ...REGIONS.find((region) => region.id === "amazon").bossKinds,
      "ipupiara",
    ].sort(),
  );
  assert.equal(
    filterOceanCatalog(catalog, { category: "hazard" }).some(
      (record) => record.kind === "ipupiara",
    ),
    false,
  );
  assert.equal(
    REGIONS.some((region) => region.bossKinds.includes("ipupiara")),
    false,
  );
  assert.equal(
    filterOceanCatalog(catalog, { regionId: "amazon", category: "lord" }).at(-1)
      .kind,
    "ipupiara",
  );
  assert.equal(
    filterOceanCatalog(catalog, { category: "lord" }).at(-1).kind,
    "ipupiara",
  );
  assert.equal(entry.modelPreview, true);
  assert.equal(entry.id, "amazon_ipupiara");
  assert.match(entry.latin, /^IPUPIARA \/ ORIGINAL AQUATIC CREATION$/);
  assert.equal(entry.length, AMAZON_STALKER.length);
  assert.deepEqual(entry.regionIds, ["amazon"]);
  assert.equal(guideUsesStaticPreview(entry), false);
  assert.equal(guideLandmarkIconMarkup(entry.id), "");
  assert.equal(
    BOSS_SPECIES.some((species) => species.kind === entry.kind),
    false,
  );
  for (const region of REGIONS.filter((region) => region.available))
    assert.equal(
      filterOceanCatalog(catalog, { regionId: region.id }).some(
        (record) => record.id === entry.id,
      ),
      region.id === "amazon",
    );
  for (const staticEntry of catalog.filter(
    (record) =>
      record.category === "reward" ||
      (record.category === "hazard" && !record.modelPreview),
  ))
    assert.equal(guideUsesStaticPreview(staticEntry), true, staticEntry.id);
});

test("Guide and world factory return the same distinct HF rig at exactly one requested length scale", () => {
  assert.equal(AMAZON_STALKER.kind, "ipupiara");
  const models = [1, AMAZON_STALKER.length].map((length) =>
    createCreature(AMAZON_STALKER.kind, length),
  );
  try {
    for (const model of models) {
      assert.equal(model.userData.kind, AMAZON_STALKER.kind);
      assert.equal(typeof model.userData.animate, "function");
      assert.equal(typeof model.userData.disposeLocalMotion, "function");
      assert.ok(model.userData.stalkerBody?.length > 0);
      assert.ok(model.userData.motionRig?.mesh.isSkinnedMesh);
      const extent = new THREE.Box3()
        .setFromObject(model)
        .getSize(new THREE.Vector3());
      assert.ok(Math.abs(extent.z - model.userData.length) < 1e-5);
    }
    assert.notEqual(
      models[0].userData.motionRig.mesh.skeleton,
      models[1].userData.motionRig.mesh.skeleton,
    );
    assert.equal(
      models[0].userData.motionRig.mesh.geometry,
      models[1].userData.motionRig.mesh.geometry,
    );
    assert.equal(
      models[0].userData.motionRig.mesh.material,
      models[1].userData.motionRig.mesh.material,
    );
  } finally {
    for (const model of models) model.userData.disposeLocalMotion();
  }
});

test("stagger and concealment Guide descriptions draw their durations from the actual shared rules", () => {
  const entry = find();
  const invulnerability = entry.skills.find(
    (skill) => skill.id === "ipupiara_deathless",
  );
  const concealment = entry.skills.find(
    (skill) => skill.id === "ipupiara_concealment",
  );
  const escape = entry.skills.find((skill) => skill.id === "ipupiara_outpaced");
  assert.deepEqual(escape.values, [
    AMAZON_STALKER.searchDuration,
    AMAZON_STALKER.escapeReacquireDelay,
  ]);
  assert.deepEqual(invulnerability.values, [
    AMAZON_STALKER.staggerDuration,
    AMAZON_STALKER.impactImmunity,
  ]);
  assert.deepEqual(concealment.values, [AMAZON_STALKER.searchDuration]);
  assert.match(
    t(invulnerability.counter, invulnerability.values, "en"),
    new RegExp(String(AMAZON_STALKER.staggerDuration)),
  );
  assert.match(
    t(concealment.counter, concealment.values, "en"),
    /last seen area/,
  );
});

test("both localized Guide views explain fictional scale, invulnerability, temporary stagger and real slow-cover escape", () => {
  try {
    for (const locale of ["zh-CN", "en"]) {
      setLanguage(locale);
      const entry = find();
      const text = [
        entry.name,
        entry.role,
        entry.size,
        entry.habitat,
        entry.appearance,
        entry.backgroundType,
        entry.background,
        entry.text,
        entry.counter,
        entry.combat,
        ...entry.skills.flatMap((skill) => [
          t(skill.name),
          t(skill.description, skill.values),
          t(skill.counter, skill.values),
        ]),
      ].join(" ");
      if (locale === "en") {
        assert.doesNotMatch(text, /[\u3400-\u9fff]/u);
        assert.match(
          text,
          /original aquatic monster inspired by Ipupiara folklore/i,
        );
        assert.match(text, /not a real species or a reconstruction/i);
        assert.match(text, /copper-orange gill shields/i);
        assert.match(text, /paired pectoral fins and a long tapering tail/i);
        assert.match(text, /Ultimate lord/);
        assert.match(text, /Myth and legend/);
        assert.match(text, /CHC.*free retelling/);
        assert.match(text, /Josias.*manatee/s);
        assert.match(text, /no health bar/i);
        assert.match(text, /Holding Slow in open water/i);
        assert.match(text, /victory conditions/i);
      } else {
        assert.match(text, /受伊皮乌拉传说启发的原创水生怪兽/);
        assert.match(text, /并非现实物种或传说形象的还原/);
        assert.match(text, /铜橙色鳃盾/);
        assert.match(text, /成对胸鳍和渐细长尾/);
        assert.match(text, /终极领主/);
        assert.match(text, /神话传说/);
        assert.match(text, /CHC.*自由改写/);
        assert.match(text, /若西亚斯.*海牛/s);
        assert.match(text, /没有生命条与击败奖励/);
        assert.match(text, /单独按缓游键/);
        assert.match(text, /不计入四位领主的击败目标或通关条件/);
      }
      const matches = filterOceanCatalog(buildOceanCatalog(), {
        regionId: "amazon",
        search: "Ipupiara",
      });
      assert.ok(matches.some((match) => match.kind === AMAZON_STALKER.kind));
    }
  } finally {
    setLanguage("zh-CN");
  }
});
