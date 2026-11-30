import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import { message, t, setLanguage } from "../src/i18n.js";
import { europaGuideEntries } from "../src/europa_guide.js";
import { EUROPA_EVACUATION_RULES } from "../src/europa_rescue_config.js";
import { EUROPA_WORLD } from "../src/europa_config.js";
import { createEuropaRescueNavigation } from "../src/europa_rescue_navigation.js";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8"),
  ast = parseAst(source),
  declarations = ast.body;
function actualCallback(name) {
  const node = declarations.find(
    (node) => node.type === "FunctionDeclaration" && node.id.name === name,
  );
  return node && source.slice(node.start, node.end);
}
const hud = actualCallback("updateHud"),
  hudStart = hud.indexOf("const rescue = ocean.rescue;"),
  hudEnd = hud.indexOf('$("notification").style.opacity', hudStart);
assert.ok(hudStart >= 0 && hudEnd > hudStart);
const renderHud = new Function(
  "environment",
  `const { $, ocean, player, t, message, position, forward, activeWorld,
      rescueNavigationUI } = environment;
   ${hud.slice(hudStart, hudEnd)}`,
);
// 旧回调同样直接执行，确保回归先暴露重复通知，而非只因新函数尚不存在而失败。
function legacyEventBody(node) {
  if (!node || typeof node !== "object") return null;
  if (
    node.type === "ForOfStatement" &&
    source.slice(node.start, node.body.start).includes("ocean.rescue?.step")
  )
    return source.slice(node.body.start, node.body.end);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) {
        const found = legacyEventBody(child);
        if (found) return found;
      }
    } else if (value && typeof value === "object") {
      const found = legacyEventBody(value);
      if (found) return found;
    }
  }
  return null;
}
const presenter = actualCallback("handleEuropaRescueEvents"),
  legacy = presenter ? null : legacyEventBody(ast);
assert.ok(presenter || legacy);
const presentEvents = new Function(
  "environment",
  "events",
  `const { audio, notify, effects, ocean } = environment;
   ${presenter || `function handleEuropaRescueEvents(events) { for (const event of events) ${legacy} }`}
   handleEuropaRescueEvents(events);`,
);
// 执行真实导航面板，只替代Node没有的DOM存储；旧倒计时和终态条仍由实际main回调更新。
class HudElement {
  constructor() {
    this.children = [];
    this.attributes = new Map();
    this.style = {};
    this.dataset = {};
    this.textContent = "";
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name);
  }
  append(node) {
    node.parent = this;
    this.children.push(node);
  }
  querySelector() {
    return this;
  }
  remove() {
    if (this.parent)
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
  }
}
function actualHud(stage, locale, overrides = {}) {
  setLanguage(locale);
  const nodes = new Map(),
    node = (id) => {
      if (!nodes.has(id))
        nodes.set(id, { textContent: "", style: {}, dataset: {} });
      return nodes.get(id);
    },
    state = {
      phase: "escort",
      remaining: 120,
      extensions: 0,
      integrity: 80,
      ...overrides,
    },
    position = { x: 0, y: -700, z: -900 },
    forward = { x: 0, y: 0, z: -1 },
    snapshot = {
      active: !["idle", "rescued", "failed"].includes(state.phase),
      stage: state.phase === "escort" ? stage : state.phase,
      target: { x: 100, y: -975, z: -1000 },
      targetName: "中途维修站",
      destinationName: "撤离接应站",
      podPosition: { x: 0, y: -700, z: -910 },
      podDistance: 10,
      integrity: state.integrity,
      routeProgress: 0.375,
      remainingDistance: 300,
      escortStopDistance: EUROPA_EVACUATION_RULES.escortRadius,
      waitingForEscort: stage === "waiting",
      encounter: { index: 1, total: 2, phase: "approaching", threatCount: 0 },
    },
    savedDocument = globalThis.document;
  globalThis.document = { createElement: () => new HudElement() };
  const rescueNavigationUI = createEuropaRescueNavigation(new HudElement());
  try {
    renderHud({
      $: node,
      ocean: {
        rescue: {
          visible: true,
          state,
          status: { transportStage: stage, departureProgress: 0.375 },
          navigation: () => snapshot,
          hint: () => "救生舱等待会合 · 靠近青色集合点后沿固定航路出发",
        },
      },
      player: {},
      message,
      t: (value) => t(value, [], locale),
      position,
      forward,
      activeWorld: () => EUROPA_WORLD,
      rescueNavigationUI,
    });
    return {
      ...Object.fromEntries(nodes),
      navigation: rescueNavigationUI.root,
    };
  } finally {
    rescueNavigationUI.dispose();
    globalThis.document = savedDocument;
  }
}
const navigationField = (nodes, name) =>
  nodes.navigation.children.find(
    (node) => node.className === `rescue-nav-${name}`,
  );
function actualEvents(events, locale = "zh-CN") {
  const notices = [],
    sounds = [],
    flashes = [],
    position = { x: 1, y: 2, z: 3 };
  presentEvents(
    {
      audio: {
        quest: (sound) => sounds.push(sound),
        hit: () => sounds.push("hit"),
      },
      notify: (source, duration) =>
        notices.push({ text: t(source, [], locale), duration }),
      effects: { flash: (...args) => flashes.push(args) },
      ocean: { rescue: { escort: { position } } },
    },
    events,
  );
  return { notices, sounds, flashes, position };
}

for (const locale of ["zh-CN", "en"]) {
  test(`actual ${locale} rescue HUD presents departure, outside wait and fixed-route evacuation through the navigation factory`, () => {
    const labels = [];
    for (const stage of ["departing", "waiting", "evacuating"]) {
      const nodes = actualHud(stage, locale),
        label = navigationField(nodes, "stage").textContent;
      labels.push(label);
      assert.equal(nodes.navigation.hidden, false);
      assert.equal(
        nodes["europa-rescue-status"].hidden,
        true,
        "The active navigation panel replaces the duplicate generic rescue meter",
      );
      assert.match(navigationField(nodes, "pod").textContent, /80%.*40m/);
      assert.equal(nodes["europa-rescue-status"].dataset.phase, "escort");
      assert.equal(nodes["europa-rescue-status"].dataset.transportStage, stage);
      assert.equal(
        navigationField(nodes, "track").getAttribute("aria-valuenow"),
        "37",
      );
      assert.match(
        navigationField(nodes, "progress").textContent,
        /37%.*1200m/,
      );
      assert.match(
        navigationField(nodes, "destination").textContent,
        locale === "en" ? /Evacuation station/ : /撤离接应站/,
      );
      assert.match(
        navigationField(nodes, "direction").textContent,
        /566m.*1100m/,
      );
      if (locale === "en") assert.doesNotMatch(label, /[\u3400-\u9fff]/u);
    }
    assert.equal(new Set(labels).size, 3);
  });

  test(`actual ${locale} auto-launch batch gives one cue without obsolete cabin-release instructions`, () => {
    const result = actualEvents(
      [
        { kind: "rescue_started" },
        { kind: "rescue_extension" },
        { kind: "rescue_phase", phase: "boarding" },
        { kind: "rescue_phase", phase: "escort" },
      ],
      locale,
    );
    assert.deepEqual(result.sounds, ["mechanism"]);
    assert.equal(result.notices.length, 1);
    assert.equal(result.notices[0].duration, 6);
    assert.match(
      result.notices[0].text,
      locale === "en" ? /automatically leaving/ : /自动离船/,
    );
    assert.doesNotMatch(
      result.notices[0].text,
      /进入生活舱|press|hold|按住|K/u,
    );
  });

  test(`actual ${locale} rally and fixed-route departure cues identify the next player action`, () => {
    const rally = actualEvents([{ kind: "rescue_rally" }], locale),
      follow = actualEvents(
        [{ kind: "rescue_rally" }, { kind: "rescue_following" }],
        locale,
      );
    assert.equal(rally.notices.length, 1);
    assert.match(
      rally.notices[0].text,
      locale === "en" ? /cyan meeting circle/ : /青色会合圈/,
    );
    assert.equal(follow.notices.length, 1);
    assert.match(
      follow.notices[0].text,
      locale === "en"
        ? /Protect.*fixed evacuation route/
        : /固定航线撤离.*沿途护航/,
    );
    assert.deepEqual(follow.sounds, ["mechanism"]);
  });

  test(`actual ${locale} rescue Guide teaches automatic exit, scaled meeting/leash and fixed-route protection`, () => {
    setLanguage(locale);
    const entries = europaGuideEntries(),
      wreck = entries.find((entry) => entry.id === "europa_research_wreck"),
      rescue = entries.find((entry) => entry.id === "europa_crew_rescue"),
      text = t(wreck.counter, [], locale),
      escort = t(rescue.text, [], locale);
    assert.match(text, /120/);
    assert.match(text, /0\.8/);
    assert.match(
      text,
      new RegExp(
        String(
          EUROPA_EVACUATION_RULES.meetingRadius *
            EUROPA_WORLD.displayDepthScale,
        ),
      ),
    );
    assert.match(text, locale === "en" ? /automatically exits/ : /自动离船/);
    assert.match(text, locale === "en" ? /open water/ : /通路开阔/);
    assert.doesNotMatch(text, /0\.5|鼻端靠近释放台|hold Slow[^.]*release/);
    assert.match(
      escort,
      new RegExp(
        String(
          EUROPA_EVACUATION_RULES.escortRadius * EUROPA_WORLD.displayDepthScale,
        ),
      ),
    );
    assert.match(escort, locale === "en" ? /fixed route/ : /固定航路/);
    assert.match(escort, locale === "en" ? /head-on/ : /迎头拦截/);
    assert.doesNotMatch(escort, /实际游过的路线跟随|actual route at about 25/);
    assert.match(escort, /35/);
    assert.match(escort, locale === "en" ? /fifth destroys/ : /第五次会摧毁/);
    if (locale === "en") {
      assert.doesNotMatch(text, /[\u3400-\u9fff]/u);
      assert.doesNotMatch(escort, /[\u3400-\u9fff]/u);
    }
  });
}

test("actual event presenter preserves damage feedback and terminal priority over new transport cues", () => {
  const hit = actualEvents([
    { kind: "rescue_capsule_hit" },
    { kind: "rescue_rally" },
  ]);
  assert.equal(hit.flashes.length, 1);
  assert.deepEqual(hit.flashes[0], [hit.position, 0xffa561, 4]);
  assert.deepEqual(hit.sounds, ["hit"]);
  assert.match(hit.notices[0].text, /受击/);
  for (const [kind, word, sound] of [
    ["rescue_failed", "失败", "hit"],
    ["rescue_completed", "目标完成", "chest"],
    ["rescue_repaired", "恢复", "key"],
  ]) {
    const result = actualEvents([
      { kind },
      { kind: "rescue_phase", phase: "escort" },
      { kind: "rescue_following" },
    ]);
    assert.equal(result.notices.length, 1);
    assert.match(result.notices[0].text, new RegExp(word));
    assert.deepEqual(result.sounds, [sound]);
  }
});

test("new coordinator hints and moving-capsule waypoint names have complete English", () => {
  for (const key of [
    "救生舱正在自动出舱 · 前往船外青色会合点接应",
    "救生舱等待会合 · 靠近青色集合点后沿固定航路出发",
    "救生舱出舱受阻 · 请让开通路并前往青色会合点",
    "船员准备启动救生舱 · 守卫被击败后自动出舱",
    "船外集合点",
    "中途维修站",
    "撤离接应站",
    "固定撤离航路",
  ]) {
    assert.equal(t(key, [], "zh-CN"), key);
    assert.doesNotMatch(t(key, [], "en"), /[\u3400-\u9fff]/u, key);
  }
});

test("actual rescue HUD retains defender countdown and terminal integrity semantics", () => {
  const defend = actualHud("docked", "en", {
    phase: "defend",
    remaining: 100.2,
    extensions: 1,
  });
  assert.equal(
    defend["europa-rescue-label"].textContent,
    "Compartment breach in 101 s",
  );
  assert.equal(defend["europa-rescue-status"].hidden, false);
  assert.equal(defend.navigation.hidden, true);
  assert.equal(
    defend["europa-rescue-meter"].style.width,
    `${(100.2 / 130) * 100}%`,
  );
  for (const [phase, expected] of [
    ["failed", "Crew rescue failed"],
    ["rescued", "Crew safely received"],
  ]) {
    const nodes = actualHud("docked", "en", { phase, integrity: 20 });
    assert.equal(nodes["europa-rescue-label"].textContent, expected);
    assert.equal(nodes["europa-rescue-meter"].style.width, "20%");
    assert.equal(nodes["europa-rescue-status"].hidden, false);
    assert.equal(nodes.navigation.hidden, true);
  }
});

test.after(() => setLanguage("zh-CN"));
