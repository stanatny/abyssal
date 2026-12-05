import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { BERMUDA_TITAN_RULES } from "../src/bermuda_titan_rules.js";
import { BOSS_SPECIES } from "../src/boss_rules.js";
import { getExpedition } from "../src/expedition_config.js";
import { BERMUDA_LORD_SITES } from "../src/bermuda_lord_sites.js";
import { setLanguage, t } from "../src/i18n.js";

// 仅忽略样式加载，实际图鉴构建和领地配置照常运行。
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

const englishHabitats = new Map([
  [
    "风暴外海表层 · 双礁门上方",
    "Stormbound surface · above the twin reef gates",
  ],
  ["泰坦尼克号西侧外水域", "Open water west of the Titanic"],
  ["失踪航线残骸带西侧深水", "Deep water west of the lost-flight wrecks"],
  ["断缆打捞场南侧深盆地", "Deep basin south of the cable salvage field"],
]);

test("Bermuda Guide lord habitats follow the authoritative encounter sites in both languages", () => {
  try {
    const configured = getExpedition("bermuda").region.bossInstances;
    assert.deepEqual(
      configured.map(({ kind, habitat }) => ({ kind, habitat })),
      BERMUDA_LORD_SITES.map(({ kind, habitat }) => ({ kind, habitat })),
    );
    assert.equal(configured.length, 4);
    for (const locale of ["zh-CN", "en"]) {
      setLanguage(locale);
      const lords = filterOceanCatalog(buildOceanCatalog("bermuda"), {
        regionId: "bermuda",
        category: "lord",
      });
      assert.equal(
        lords.filter((entry) => !entry.unkillable).length,
        configured.length,
      );
      assert.equal(lords.length, configured.length + 1);
      for (const site of configured) {
        const record = lords.find(({ kind }) => kind === site.kind);
        assert.ok(record, site.kind);
        const expected =
          locale === "en" ? englishHabitats.get(site.habitat) : site.habitat;
        assert.ok(expected, site.kind);
        assert.equal(t(site.habitat, [], locale), expected);
        assert.equal(record.habitat, expected, site.kind);
        if (locale === "en")
          assert.doesNotMatch(record.habitat, /[\u3400-\u9fff]/u);
      }
    }
  } finally {
    setLanguage("zh-CN");
  }
});

test("Bermuda landmark habitats do not replace shared lord habitats in another region", () => {
  try {
    for (const locale of ["zh-CN", "en"]) {
      setLanguage(locale);
      const lords = filterOceanCatalog(buildOceanCatalog("hawaii"), {
        regionId: "hawaii",
        category: "lord",
      });
      assert.equal(lords.length, 4);
      for (const record of lords) {
        assert.match(record.habitat, /\d/);
        assert.ok(
          !BERMUDA_LORD_SITES.some(
            ({ habitat }) => record.habitat === t(habitat, [], locale),
          ),
          record.kind,
        );
      }
    }
  } finally {
    setLanguage("zh-CN");
  }
});

test("the Bermuda guardian has a searchable bilingual creature record distinct from the lair and the four fights", () => {
  const kind = "bermuda_caldera_titan";
  try {
    for (const language of ["zh-CN", "en"]) {
      setLanguage(language);
      const catalog = buildOceanCatalog("bermuda");
      const lords = filterOceanCatalog(catalog, {
        regionId: "bermuda",
        category: "lord",
      });
      const titan = lords.at(-1);
      assert.equal(titan.kind, kind);
      assert.equal(catalog.filter((row) => row.kind === kind).length, 1);
      assert.deepEqual(titan.regionIds, ["bermuda"]);
      assert.deepEqual(
        lords
          .filter((row) => !row.unkillable)
          .map((row) => row.kind)
          .sort(),
        BERMUDA_LORD_SITES.map((site) => site.kind).sort(),
      );
      assert.equal(
        BOSS_SPECIES.some((row) => row.kind === kind),
        false,
      );
      assert.equal(titan.requiredHits, undefined);
      assert.equal(titan.trackingNote, undefined);
      assert.ok(catalog.find((row) => row.kind === "ipupiara").trackingNote);
      assert.equal(titan.unkillable, true);
      assert.equal(titan.modelPreview, true);
      assert.equal(guideUsesStaticPreview(titan), false);
      assert.equal(
        guideUsesStaticPreview(catalog.find((row) => row.id === "kaiju_lair")),
        true,
      );
      for (const search of ["沉眠巨兽", "Slumbering Titan", "Caldera Titan"]) {
        assert.deepEqual(
          filterOceanCatalog(lords, { search }).map((row) => row.id),
          [kind],
        );
      }
      assert.equal(titan.listSize, "432 m");
      assert.match(titan.size, /432/);
      assert.ok(titan.background.split("\n\n").length >= 2);
      assert.ok(
        titan.counter.includes(String(BERMUDA_TITAN_RULES.escapeDuration)),
      );
      if (language === "en") {
        for (const field of [
          "name",
          "role",
          "size",
          "habitat",
          "ability",
          "text",
          "counter",
          "combat",
          "background",
          "backgroundType",
        ]) {
          assert.doesNotMatch(titan[field], /[\u3400-\u9fff]/u);
        }
        assert.match(titan.counter, /north exit/);
        assert.match(titan.combat, /four lords/);
      } else {
        assert.match(titan.counter, /北洞口/);
        assert.match(titan.combat, /四位/);
      }
    }
  } finally {
    setLanguage("zh-CN");
  }
});
