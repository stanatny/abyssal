import assert from "node:assert/strict";
import test from "node:test";
import {
  createExpeditionObjective,
  advanceExpeditionObjective,
  expeditionObjectiveHint,
  REGION_OBJECTIVES,
} from "../src/expedition_objectives.js";
import { REGIONS } from "../src/expedition_config.js";
import {
  createPlayer,
  applyNutrition,
  canEat,
  consumePrey,
} from "../src/simulation.js";
import { getRegionSpecies } from "../src/region_ecology.js";
import { BOSS_SPECIES } from "../src/boss_rules.js";
import { europaGuideEntries } from "../src/europa_guide.js";
import { getLanguage, setLanguage, t } from "../src/i18n.js";

function fixture(id, random = () => 0.5) {
  const region = REGIONS.find((r) => r.id === id);
  const state = createExpeditionObjective(region, random);
  const player = createPlayer();
  player.expeditionComplete = false;
  player.length = 30;
  player.mass = 125;
  const bosses = (
    region.bossInstances || [{ id: "kraken_0" }, { id: "hydra_0" }]
  ).map((b) => ({
    id: b.id,
    enabled: true,
    state: { defeated: false },
  }));
  return {
    state,
    player,
    bosses,
    step: (options) =>
      advanceExpeditionObjective(state, player, bosses, options),
  };
}

test("Hawaii requires maximum growth and a real local defeat, without duplicate-count farming", () => {
  const f = fixture("hawaii");
  assert.equal(f.step().won, false);
  f.bosses[0].state.defeated = true;
  f.player.length = 29.99;
  assert.equal(f.step().won, false);
  f.player.length = 30;
  assert.equal(f.step().won, true);
  f.step();
  assert.equal(f.state.defeated.size, 1);
});

test("Atlantis conceals a fresh guardian selection, and other victories or meals cannot complete the treasure quest", () => {
  for (const random of [0, 0.34, 0.99]) {
    const f = fixture("atlantis", () => random);
    const guardian = f.bosses.find((b) => b.id === f.state.guardianId);
    const other = f.bosses.find((b) => b !== guardian);
    other.state.defeated = true;
    assert.equal(f.step({ relicContact: true }).unlocked, false);
    assert.equal(f.player.won, false);
    applyNutrition(f.player, { nutrition: 100, growth: 40 });
    assert.equal(f.player.won, false);
    guardian.state.defeated = true;
    assert.equal(f.step().unlocked, false);
    assert.equal(f.state.guardianDefeated, true);
    assert.equal(f.step({ keyContact: true }).unlocked, false);
    assert.equal(f.step({ mechanismSolved: true }).unlocked, true);
    assert.equal(f.player.won, false);
    f.player.length = 29.9;
    assert.equal(f.step({ relicContact: true }).collected, false);
    f.player.length = 30;
    assert.equal(f.step({ relicContact: true }).collected, true);
    assert.equal(f.player.won, true);
    assert.equal(f.step({ relicContact: true }).collected, false);
  }
  assert.notEqual(
    fixture("atlantis", () => 0).state.guardianId,
    fixture("atlantis", () => 0.99).state.guardianId,
  );
});

test("Bermuda needs every distinct local lord and ignores disabled or foreign encounters", () => {
  const f = fixture("bermuda");
  f.player.length = 25;
  for (const b of f.bosses.slice(0, 3)) b.state.defeated = true;
  assert.equal(f.step().won, false);
  // 非当前地图的领主不能冒充第四枚印记。
  f.bosses.push({ id: "foreign", enabled: true, state: { defeated: true } });
  assert.equal(f.step().won, false);
  f.bosses.push({
    id: f.bosses[3].id,
    enabled: false,
    state: { defeated: true },
  });
  assert.equal(f.step().won, false);
  f.bosses[3].state.defeated = true;
  assert.equal(f.step().won, false);
  assert.equal(f.step({ titanRelicCollected: true }).won, true);
});

test("Mariana retains the bottom-arrival exception and rejects premature growth victory", () => {
  const f = fixture("mariana");
  assert.equal(f.step({ trenchArrived: true }).won, false);
  for (const b of f.bosses) b.state.defeated = true;
  assert.equal(f.step().won, false);
  assert.equal(f.step({ trenchArrived: true }).won, true);
  for (const key of ["dead", "timedOut"]) {
    f.player[key] = true;
    assert.equal(f.step({ trenchArrived: true }).won, false);
    f.player[key] = false;
  }
});

test("Destinations retain substantial ecological categories and their recorded regional memberships", () => {
  for (const region of REGIONS) {
    const species = getRegionSpecies(region.id);
    if (region.ecologyKind === "alien") {
      assert.equal(species.length, 16);
      assert.ok(species.every((s) => s.category === "alien"));
    }
    const roles =
      region.ecologyKind === "mythic"
        ? ["mythic"]
        : region.ecologyKind === "alien"
          ? ["grazer", "hunter", "giant"]
          : ["shoal", "hunter", "ancient"];
    for (const category of roles) {
      const entries = species.filter(
        (s) =>
          (region.ecologyKind === "alien" ? s.trophicRole : s.category) ===
          category,
      );
      assert.ok(entries.length >= 3, `${region.id}: ${category}`);
      if (region.id === "hawaii" && category === "ancient") {
        // 古巨龟现为夏威夷与百慕大共用的成长猎物，其余类别继续保留独有物种。
        assert.deepEqual(
          REGIONS.filter((r) => r.speciesKinds.includes("archelon")).map(
            (r) => r.id,
          ),
          ["hawaii", "bermuda"],
        );
      } else {
        assert.ok(
          entries.some(
            (s) =>
              REGIONS.filter((r) => r.speciesKinds.includes(s.kind)).length ===
              1,
          ),
          `${region.id}: exclusive ${category}`,
        );
      }
    }
    for (const length of [3, 6, 10, 16, 20, 25, 30].filter(
      (l) => l >= (region.startLength || 3),
    )) {
      const player = createPlayer();
      player.length = length;
      player.mass = (length / 6) ** 3;
      const meals = species.filter((s) => canEat(player, s.length));
      assert.ok(meals.length >= 3, `${region.id}: food variety at ${length}`);
      player.hunger = 0;
      assert.ok(consumePrey(player, meals.at(-1)));
      assert.ok(
        player.lastMeal.nutrition > 0,
        `${region.id}: nutrition at ${length}`,
      );
      assert.ok(
        species.some((s) => s.predator && s.length > length) ||
          region.bossKinds.some(
            (kind) => BOSS_SPECIES.find((b) => b.kind === kind).length > length,
          ),
        `${region.id}: threat at ${length}`,
      );
    }
    assert.equal(region.objective, REGION_OBJECTIVES[region.id]);
  }
});

// 新地图目标与说明不能只翻译标题，动态完成提示也需要两种语言。
test("Every regional introduction, objective and completion message is translated", async () => {
  const { t } = await import("../src/i18n.js");
  for (const region of REGIONS)
    for (const text of [
      region.description,
      ...Object.values(region.objective).filter(
        (v) => typeof v === "string" && /[\u3400-\u9fff]/u.test(v),
      ),
    ]) {
      assert.equal(
        /[\u3400-\u9fff]/u.test(t(text, [], "en")),
        false,
        region.id + ": " + text,
      );
      assert.equal(t(text, [], "zh-CN"), text);
    }
});

test("Atlantis key and guardian are independent, order-free requirements; optional clues never grant treasure", () => {
  for (const keyFirst of [true, false]) {
    const f = fixture("atlantis", () => 0);
    const guard = f.bosses.find((b) => b.id === f.state.guardianId);
    assert.equal(
      f.step({ clueContact: true, relicContact: true }).clueFound,
      true,
    );
    assert.equal(f.state.keyCollected, false);
    assert.equal(f.step({ clueContact: true }).clueFound, false);
    if (keyFirst) {
      assert.equal(f.step({ keyContact: true }).keyFound, true);
      assert.equal(f.state.relicUnlocked, false);
      guard.state.defeated = true;
    } else {
      guard.state.defeated = true;
      assert.equal(f.step().unlocked, false);
    }
    assert.equal(f.step({ keyContact: true }).unlocked, false);
    assert.equal(f.step({ mechanismSolved: true }).unlocked, true);
    assert.equal(f.player.won, false);
    assert.equal(f.step({ relicContact: true }).won, true);
  }
  for (const flag of ["dead", "timedOut"]) {
    const f = fixture("atlantis");
    f.player[flag] = true;
    f.step({ keyContact: true, clueContact: true, relicContact: true });
    assert.equal(f.state.keyCollected, false);
    assert.equal(f.state.clueRead, false);
    assert.equal(f.player.won, false);
  }
  let n = 0;
  const f = fixture("atlantis", () => [0, 0.99][n++]);
  assert.equal(f.state.guardianId, f.bosses[0].id);
  assert.equal(f.state.keySiteId, "vault_east");
});

test("Bermuda relic is persistent but never substitutes for a lord, life or growth", () => {
  const f = fixture("bermuda");
  assert.equal(f.step({ relicContact: true }).won, false);
  assert.equal(f.state.titanRelicCollected, false);
  f.player.dead = true;
  assert.equal(f.step({ titanRelicCollected: true }).titanRelicFound, false);
  f.player.dead = false;
  assert.equal(f.step({ titanRelicCollected: true }).titanRelicFound, true);
  assert.equal(f.step({ titanRelicCollected: true }).titanRelicFound, false);
  assert.equal(f.player.won, false);
  for (const b of f.bosses) b.state.defeated = true;
  f.player.length = 24.99;
  assert.equal(f.step().won, false);
  f.player.length = 25;
  assert.equal(f.step().won, true);
  f.player.timedOut = true;
  assert.equal(f.step().won, false);
  assert.equal(fixture("bermuda").state.titanRelicCollected, false);
  const other = fixture("amazon");
  other.step({ titanRelicCollected: true });
  assert.equal(other.state.titanRelicCollected, false);
});

test("Europa accepts only a living rescue completion, preserves delivery, and requires a fresh rescue in a new round", () => {
  const delivered = { regionId: "europa", phase: "rescued", rescued: true };
  for (const status of [
    { ...delivered, phase: "escort" },
    { ...delivered, phase: "boarding" },
    { ...delivered, rescued: false },
    { ...delivered, regionId: "amazon" },
  ]) {
    const f = fixture("europa");
    for (const boss of f.bosses) boss.state.defeated = true;
    assert.equal(f.step({ europaRescue: status }).won, false);
    assert.equal(f.state.crewRescued, false);
  }
  for (const flag of ["dead", "timedOut"]) {
    const f = fixture("europa");
    f.player[flag] = true;
    f.step({ europaRescue: delivered });
    assert.equal(f.state.crewRescued, false);
  }
  const f = fixture("europa");
  assert.equal(REGION_OBJECTIVES.europa.kind, "lords_and_rescue");
  assert.equal(f.state.crewRescued, false);
  assert.equal(f.state.crewRescueFailed, false);
  f.player.length = 29.9;
  assert.equal(f.step({ europaRescue: delivered }).won, false);
  for (const boss of f.bosses) boss.state.defeated = true;
  f.step({ europaRescue: { regionId: "europa", phase: "idle" } });
  assert.equal(f.state.crewRescued, true);
  assert.equal(f.player.won, false);
  f.player.length = 30;
  assert.equal(f.step().won, true);
  assert.equal(fixture("europa").state.crewRescued, false);
});

test("Europa rescue failure dominates conflicting delivery and stays isolated from other expeditions", () => {
  const delivered = { regionId: "europa", phase: "rescued", rescued: true };
  for (const failed of [
    { ...delivered, failed: true },
    { ...delivered, phase: "failed" },
  ]) {
    const f = fixture("europa");
    for (const boss of f.bosses) boss.state.defeated = true;
    assert.equal(f.step({ europaRescue: failed }).won, false);
    assert.equal(f.state.crewRescueFailed, true);
    assert.equal(f.state.crewRescued, false);
    assert.equal(f.step({ europaRescue: delivered }).won, false);
    assert.equal(f.player.expeditionComplete, false);
  }
  const f = fixture("europa");
  f.step({
    europaRescue: { regionId: "odyssey", phase: "failed", failed: true },
  });
  assert.equal(f.state.crewRescueFailed, false);
  for (const region of REGIONS.filter((r) => r.id !== "europa")) {
    const other = fixture(region.id);
    other.step({ europaRescue: delivered });
    other.step({
      europaRescue: { regionId: "europa", phase: "failed", failed: true },
    });
    assert.equal(other.state.crewRescued, false, region.id);
    assert.equal(other.state.crewRescueFailed, false, region.id);
  }
});

test("Europa rescue progress and guide instructions are available in both supported languages", () => {
  const f = fixture("europa");
  const hints = [expeditionObjectiveHint(f.state)];
  f.step({
    europaRescue: { regionId: "europa", phase: "rescued", rescued: true },
  });
  hints.push(expeditionObjectiveHint(f.state));
  f.step({
    europaRescue: { regionId: "europa", phase: "failed", failed: true },
  });
  hints.push(expeditionObjectiveHint(f.state));
  for (const text of hints) {
    assert.equal(
      /[\u3400-\u9fff]/u.test(t(text, [], "en")),
      false,
      String(text?.key || text),
    );
    assert.ok(/[\u3400-\u9fff]/u.test(t(text, [], "zh-CN")));
  }
  const previous = getLanguage();
  try {
    for (const locale of ["en", "zh-CN"]) {
      setLanguage(locale);
      for (const entry of europaGuideEntries()) {
        for (const field of [
          "name",
          "habitat",
          "effect",
          "text",
          "counter",
          "role",
          "size",
        ]) {
          assert.equal(
            /[\u3400-\u9fff]/u.test(t(entry[field])),
            locale === "zh-CN",
            entry.id + ": " + field,
          );
        }
      }
    }
  } finally {
    setLanguage(previous);
  }
});
