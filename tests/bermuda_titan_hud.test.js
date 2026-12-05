import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import { message, t } from "../src/i18n.js";
import { expeditionObjectiveHint } from "../src/expedition_objectives.js";
import { prioritizeTitanEscapeHint } from "../src/bermuda_titan_hud.js";
import { WORLD } from "../src/world_config.js";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8"),
  declarations = parseAst(source).body;
function actualCallback(name) {
  const node = declarations.find(
    (node) => node.type === "FunctionDeclaration" && node.id.name === name,
  );
  assert.ok(node, `Actual ${name} callback must exist`);
  return source.slice(node.start, node.end);
}
const hud = actualCallback("updateHud"),
  objectiveStart = hud.indexOf('$("objective").textContent = t('),
  objectiveEnd = hud.indexOf('$("notification").style.opacity', objectiveStart);
assert.ok(objectiveStart >= 0 && objectiveEnd > objectiveStart);
// 执行生产HUD中所有目标行赋值，保留成长、地图与观察提示的真实优先顺序。
const renderObjective = new Function(
  "environment",
  `const { $, player, ocean, position, objectiveState, surface, expedition,
    nursery, elapsed, surfaceWildlifeHintUntil, isNursery, t, tr, message,
    expeditionObjectiveHint, prioritizeTitanEscapeHint, rescueNavigationUI,
    forward, activeWorld, amazonSeedHud } = environment;
   ${actualCallback("titanHazardAdvice")}
   ${actualCallback("activeObjectiveHint")}
   ${hud.slice(objectiveStart, objectiveEnd)}
   return $("objective").textContent;`,
);
function state(overrides = {}) {
  return {
    relicHeld: false,
    secured: false,
    escaped: false,
    entombed: false,
    escapeRemaining: 29.2,
    sealingRemaining: 2.1,
    ...overrides,
  };
}
function actualHud({
  questState = state(),
  questFeedback = {},
  length = 10,
  wildlife = false,
  nursery = false,
  locale = "zh-CN",
} = {}) {
  const objective = { textContent: "" },
    localize = (value) => t(value, [], locale),
    position = { x: 0, y: -20, z: 0 },
    forward = { x: 0, y: 0, z: -1 };
  let inactiveUpdates = 0,
    inactiveSeedUpdates = 0;
  const result = renderObjective({
    $: (id) => {
      if (id === "europa-rescue-status") return { hidden: true };
      assert.equal(id, "objective");
      return objective;
    },
    player: { length },
    ocean: {
      titanQuest: questState ? { state: questState, ...questFeedback } : null,
      caves: { records: [{ contains: () => false }] },
    },
    position,
    forward,
    activeWorld: () => WORLD,
    amazonSeedHud: {
      update(run, current, world) {
        assert.equal(run, undefined);
        assert.equal(current, position);
        assert.equal(world, WORLD);
        inactiveSeedUpdates++;
      },
    },
    // 百慕大没有营救实例；真实导航面板的显示/隐藏已在木卫二测试中验证。
    // 此边界适配器必须只收到空快照，不能让新增任务覆盖原有巨兽撤离目标。
    rescueNavigationUI: {
      update(navigation, context) {
        assert.equal(navigation, undefined);
        assert.equal(context.position, position);
        assert.equal(context.forward, forward);
        assert.equal(context.world, WORLD);
        inactiveUpdates++;
      },
    },
    objectiveState: {
      regionId: "bermuda",
      defeated: new Set(),
      titanRelicCollected: false,
    },
    surface: { mode: "ocean" },
    expedition: { region: { id: "bermuda" } },
    nursery,
    elapsed: 0,
    surfaceWildlifeHintUntil: wildlife ? 8 : 0,
    isNursery: () => nursery,
    t: localize,
    tr: (parts, ...values) => localize(message(parts, ...values)),
    message,
    expeditionObjectiveHint,
    prioritizeTitanEscapeHint,
  });
  assert.equal(inactiveUpdates, 1);
  assert.equal(inactiveSeedUpdates, 1);
  return result;
}

for (const locale of ["zh-CN", "en"]) {
  test(`actual ${locale} small-body HUD retains escape countdown over growth and nursery observation`, () => {
    for (const length of [3, 10, 18, 25, 30]) {
      for (const wildlife of [false, true]) {
        const text = actualHud({
          questState: state({ relicHeld: true }),
          length,
          wildlife,
          nursery: wildlife,
          locale,
        });
        assert.equal(
          text,
          locale === "en"
            ? "North exit · 30s left · The titan is waking; sprint toward the entrance"
            : "北洞口 · 剩 30秒 · 巨兽正在苏醒，向洞口冲刺",
          `length=${length}, wildlife=${wildlife}`,
        );
      }
    }
  });

  test(`actual ${locale} sealing and collapse HUD retain urgency for small characters`, () => {
    for (const entry of [
      {
        state: state({ relicHeld: true, escaped: true }),
        zh: "已逃出 · 洞口封闭中 3秒",
        en: "Outside safely · Entrance sealing in 3s",
      },
      {
        state: state({ relicHeld: true, entombed: true }),
        zh: "熔岩与落石淹没洞穴 · 未能及时逃离",
        en: "Lava and rockfalls engulf the cave · Escape failed",
      },
    ])
      assert.equal(
        actualHud({
          questState: entry.state,
          length: 10,
          wildlife: true,
          nursery: true,
          locale,
        }),
        locale === "en" ? entry.en : entry.zh,
      );
  });
}

test("ordinary growth, wildlife and secured expedition hints keep their existing behavior", () => {
  assert.equal(actualHud({ length: 3 }), "捕食鱼群，成长至 10 米");
  assert.equal(actualHud({ length: 10 }), "狩猎海洋霸主，探索深水区");
  assert.equal(
    actualHud({ length: 3, nursery: true }),
    "安心吃鱼群 · 成长至 4 米",
  );
  assert.equal(
    actualHud({ length: 10, nursery: true, wildlife: true }),
    "表层有飞鱼群 · 向上游近，观察破水滑翔",
  );
  assert.equal(
    actualHud({ questState: state({ relicHeld: true, secured: true }) }),
    "狩猎海洋霸主，探索深水区",
  );
  assert.equal(actualHud({ questState: null }), "狩猎海洋霸主，探索深水区");
});

test("urgent resolver retains hazard advice, ceils only presentation time and never mutates quest state", () => {
  const fallback = message`领主 ${2}/4 · 深海沉眠巢穴寻宝`,
    quest = state({ relicHeld: true, escapeRemaining: 0.25 }),
    before = structuredClone(quest),
    hint = prioritizeTitanEscapeHint(
      quest,
      fallback,
      "落石预警 · 离开地面标记",
    );
  assert.equal(t(hint), "北洞口 · 剩 1秒 · 落石预警 · 离开地面标记");
  assert.equal(
    t(hint, [], "en"),
    "North exit · 1s left · Rockfall warning · Leave the ground markers",
  );
  assert.deepEqual(quest, before);
  assert.equal(prioritizeTitanEscapeHint(null, fallback), fallback);
  assert.equal(prioritizeTitanEscapeHint(state(), fallback), fallback);
  assert.equal(
    prioritizeTitanEscapeHint(
      state({ relicHeld: true, secured: true }),
      fallback,
    ),
    fallback,
  );
});

test("late escape warns of the closing north exit in both languages and ends on safety", () => {
  const quest = state({ relicHeld: true, escapeRemaining: 11.9 });
  assert.match(
    actualHud({ questState: quest }),
    /北洞口 · 剩 12秒.*封洞.*北洞口/,
  );
  assert.match(
    actualHud({ questState: quest, locale: "en" }),
    /12s.*seal the lair.*north exit/,
  );
  quest.escaped = true;
  assert.match(actualHud({ questState: quest }), /已逃出/);
});

test("a small swimmer sees the fireball warning above growth hints and the countdown survives rising lava", () => {
  const questFeedback = {
    sleepingBreath: { phase: "warning", locked: true },
    hazards: { rocks: [], lava: { phase: "off", paths: [] } },
  };
  for (const locale of ["zh-CN", "en"]) {
    const text = actualHud({
      questState: state({ sleeping: true }),
      questFeedback,
      length: 3,
      locale,
    });
    assert.match(
      text,
      locale === "en" ? /Fireball incoming.*sideways/ : /火球将至.*侧面/,
    );
  }
  questFeedback.sleepingBreath.phase = "idle";
  questFeedback.hazards.lava.flood = { wetArea: 500 };
  const text = actualHud({
    questState: state({ relicHeld: true, escapeRemaining: 8.4 }),
    questFeedback,
    locale: "en",
    length: 3,
  });
  assert.match(text, /North exit · 9s left/);
});
