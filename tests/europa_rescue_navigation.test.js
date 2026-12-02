import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import { projectMinimapPosition } from "../src/minimap_rules.js";
import { setLanguage, t } from "../src/i18n.js";
import { europaGuideEntries } from "../src/europa_guide.js";
import { EUROPA_EVACUATION_RULES } from "../src/europa_rescue_config.js";
import {
  europaRescueNavigationPresentation,
  createEuropaRescueNavigation,
  europaRescueMarkerPath,
} from "../src/europa_rescue_navigation.js";

// 保留实际雷达构建与更新，只替代Node中不存在的DOM存储和样式加载。
class Element {
  constructor(tag = "div") {
    this.tagName = tag;
    this.children = [];
    this.childNodes = [];
    this.dataset = {};
    this.style = { setProperty() {} };
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.attributes = new Map();
    this.queries = new Map();
    this.textContent = "";
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name);
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  remove() {
    if (this.parent)
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
  }
  get lastChild() {
    return this.children.at(-1);
  }
  querySelector(selector) {
    if (!this.queries.has(selector)) this.queries.set(selector, new Element());
    return this.queries.get(selector);
  }
  querySelectorAll(selector) {
    return selector === ".minimap-zone"
      ? [this.querySelector("zone-deep"), this.querySelector("zone-shallow")]
      : [];
  }
}
const cssHook = registerHooks({
  load(url, context, next) {
    if (url.endsWith(".css"))
      return { format: "module", source: "", shortCircuit: true };
    return next(url, context);
  },
});
const { createMinimap } = await import("../src/minimap.js");
cssHook.deregister();
const world = {
    minX: -480,
    maxX: 480,
    minZ: -1645,
    maxZ: 179,
    displayDepthScale: 4,
    surfaceMode: "ice",
  },
  position = { x: 0, y: -700, z: -900 },
  forward = { x: 0, y: 0, z: -1 },
  spawn = { x: 0, y: -31.2, z: 75 },
  target = { x: 100, y: -975, z: -1000 };
function navigation(extra = {}) {
  return {
    active: true,
    stage: "evacuating",
    target,
    targetName: "热泉维修站",
    destination: { x: 100, y: -1250, z: -1190 },
    destinationName: "深渊撤离站",
    podPosition: { x: 10, y: -710, z: -920 },
    integrity: 80,
    podDistance: 24.49489742783178,
    routeProgress: 0.4,
    remainingDistance: 300,
    escortStopDistance: 100,
    encounter: { index: 1, total: 2, phase: "warning", threatCount: 2 },
    markers: [
      { role: "rally", position: { x: 75, y: -700, z: -950 } },
      { role: "repair", position: target },
      { role: "pod", position: { x: 10, y: -710, z: -920 } },
      { role: "destination", position: { x: 100, y: -1250, z: -1190 } },
    ],
    ...extra,
  };
}
function actualRadar(snapshot = navigation()) {
  const saved = globalThis.document,
    savedStyle = globalThis.getComputedStyle;
  globalThis.document = {
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    documentElement: new Element(),
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  try {
    const root = new Element(),
      map = createMinimap(root);
    map.update({ position, forward, spawn, world, rescueNavigation: snapshot });
    return { root, map };
  } finally {
    globalThis.document = saved;
    globalThis.getComputedStyle = savedStyle;
  }
}

test("actual rescue radar dashed guidance targets evacuation subgoal rather than nursery spawn", () => {
  const { root } = actualRadar(),
    targetMap = projectMinimapPosition(target, world),
    path = root.querySelector(".minimap-home-route").getAttribute("d");
  assert.ok(path.endsWith(`L ${targetMap.x} ${targetMap.y}`), path);
  assert.doesNotMatch(
    root.querySelector(".minimap-home-label").textContent,
    /浅滩|nursery/i,
  );
});

test("ordinary radar returns to its actual spawn guidance when rescue navigation is inactive", () => {
  const { root } = actualRadar(navigation({ active: false })),
    home = projectMinimapPosition(spawn, world);
  assert.ok(
    root
      .querySelector(".minimap-home-route")
      .getAttribute("d")
      .endsWith(`L ${home.x} ${home.y}`),
  );
  assert.match(root.querySelector(".minimap-home-label").textContent, /浅滩/);
});

test("actual rescue radar distinguishes all four site roles by shape and retains the pod marker", () => {
  const { root } = actualRadar(),
    markers = root.querySelector(".minimap-waypoints").children;
  assert.equal(markers.length, 4);
  assert.equal(
    new Set(markers.map((marker) => marker.getAttribute("d"))).size,
    4,
  );
  assert.ok(
    markers.some((marker) => marker.getAttribute("class").includes("is-pod")),
  );
  assert.match(
    root.querySelector(".minimap-depth-label").textContent,
    /下潜 1100m/,
  );
  assert.notEqual(
    root.querySelector(".minimap-home").getAttribute("d"),
    europaRescueMarkerPath("destination"),
  );
  assert.match(root.querySelector(".minimap-home-label").textContent, /566m/);
});

for (const locale of ["zh-CN", "en"]) {
  test(`actual ${locale} ship-exit HUD uses departure distance and hides evacuation encounters`, () => {
    setLanguage(locale);
    const saved = globalThis.document;
    globalThis.document = { createElement: (tag) => new Element(tag) };
    try {
      const hud = createEuropaRescueNavigation(new Element()),
        state = navigation({
          stage: "departing",
          departureProgress: 0.625,
          departureRemainingDistance: 42,
          routeProgress: 0,
          remainingDistance: 900,
        }),
        before = structuredClone(state),
        field = (name) =>
          hud.root.children.find(
            (node) => node.className === `rescue-nav-${name}`,
          );
      hud.update(state, { position, forward, world });
      assert.match(field("progress").textContent, /62%.*168m/);
      assert.equal(field("track").getAttribute("aria-valuenow"), "62");
      assert.equal(field("track").getAttribute("aria-label"), t("出舱进度"));
      assert.match(
        field("action").textContent,
        locale === "en" ? /outside meeting point/ : /船外青色会合点/,
      );
      assert.equal(field("encounter").hidden, true);
      hud.update(navigation({ stage: "waiting" }), {
        position,
        forward,
        world,
      });
      assert.equal(field("encounter").hidden, true);
      assert.equal(field("track").getAttribute("aria-label"), t("撤离航程"));
      assert.deepEqual(state, before);
      if (locale === "en")
        for (const name of ["progress", "action"])
          assert.doesNotMatch(field(name).textContent, /[\u3400-\u9fff]/u);
    } finally {
      globalThis.document = saved;
    }
  });

  test(`actual ${locale} pending and ambient threat copy reflects the live encounter rather than completed ambushes`, () => {
    setLanguage(locale);
    const view = (extra) =>
        europaRescueNavigationPresentation(navigation(extra), {
          position,
          forward,
          world,
        }),
      pending = view({
        encounter: { index: 2, total: 2, phase: "pending", threatCount: 0 },
      });
    assert.match(pending.encounterText, /2\/2/);
    assert.match(
      pending.encounterText,
      locale === "en"
        ? /Patrol ahead.*No incoming threat/
        : /前方巡逻.*当前无来袭威胁/,
    );
    assert.doesNotMatch(pending.encounterText, /伏击|Ambush/);
    for (const phase of ["pending", "cleared"]) {
      const ambient = view({
        remainingDistance: 0,
        encounter: {
          index: 2,
          total: 2,
          phase,
          threatCount: 3,
          ambientCount: 3,
        },
      });
      assert.match(
        ambient.encounterText,
        locale === "en" ? /Nearby incoming hunters 3/ : /周边来袭猎手 3/,
      );
      assert.doesNotMatch(
        ambient.encounterText,
        /No incoming threat|当前无来袭威胁/,
      );
      assert.match(
        ambient.action,
        locale === "en" ? /Hold Sprint/ : /按住冲刺/,
      );
      if (locale === "en")
        assert.doesNotMatch(ambient.encounterText, /[\u3400-\u9fff]/u);
    }
    for (const [extra, expected] of [
      [{ stage: "failed" }, /重新开始|Restart/],
      [{ stage: "rescued" }, /安全撤离|evacuated safely/],
      [{ blocked: true }, /让出|forward lane/],
      [{ repairHold: true }, /自动修复|repairs automatically/],
      [{ pausedForEscort: true }, /400/],
    ]) {
      const priority = view({
        ...extra,
        encounter: { index: 2, total: 2, phase: "cleared", ambientCount: 1 },
      });
      assert.match(priority.action, expected);
    }
  });

  test(`actual ${locale} navigation uses target-relative bearing, common displayed distances and explicit wait action`, () => {
    setLanguage(locale);
    const view = europaRescueNavigationPresentation(
      navigation({ pausedForEscort: true }),
      { position, forward, world },
    );
    assert.equal(view.arrow, "↗");
    assert.equal(view.horizontalDistance, 566);
    assert.equal(view.podDistance, 98);
    assert.equal(view.stopDistance, 400);
    assert.equal(view.remainingDistance, 1200);
    assert.equal(view.progress, 40);
    assert.match(view.vertical, /1100/);
    assert.match(view.action, /400/);
    assert.match(view.encounterText, /1\/2/);
    if (locale === "en") {
      for (const key of [
        "targetName",
        "directionLabel",
        "stageText",
        "destinationName",
        "encounterText",
        "action",
      ])
        assert.doesNotMatch(view[key], /[\u3400-\u9fff]/u, key);
    }
    const vertical = europaRescueNavigationPresentation(
      navigation({ target: { ...position, y: position.y + 20 } }),
      { position, forward: { x: 0, y: -1, z: 0 }, world, fallbackHeading: 1.3 },
    );
    assert.equal(vertical.arrow, "●");
    assert.equal(vertical.horizontalDistance, 0);
    assert.equal(vertical.heading, 1.3);
    assert.match(vertical.vertical, /80/);
  });

  test(`actual ${locale} Guide teaches fixed evacuation, scaled thresholds, warned interception and retained tolerance`, () => {
    setLanguage(locale);
    const entries = europaGuideEntries(),
      wreck = entries.find((entry) => entry.id === "europa_research_wreck"),
      crew = entries.find((entry) => entry.id === "europa_crew_rescue"),
      text = `${wreck.counter} ${crew.text}`;
    assert.match(
      text,
      new RegExp(
        String(EUROPA_EVACUATION_RULES.meetingRadius * world.displayDepthScale),
      ),
    );
    assert.match(
      text,
      new RegExp(
        String(EUROPA_EVACUATION_RULES.escortRadius * world.displayDepthScale),
      ),
    );
    assert.match(text, /120/);
    assert.match(text, /35/);
    assert.match(text, locale === "en" ? /fixed route/ : /固定航路/);
    assert.match(text, locale === "en" ? /head-on/ : /迎头拦截/);
    assert.match(
      text,
      locale === "en" ? /kills are not required/ : /不要求必须击杀/,
    );
    assert.match(text, locale === "en" ? /fifth destroys/ : /第五次会摧毁/);
    assert.doesNotMatch(
      text,
      /实际游过的路线跟随|actual route at about 25|0\.5/,
    );
    if (locale === "en") assert.doesNotMatch(text, /[\u3400-\u9fff]/u);
  });
}

test("the actual HUD factory renders changing warning/health/route states without mutating gameplay or retaining stale UI", () => {
  setLanguage("en");
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new Element(tag) };
  try {
    const parent = new Element(),
      hud = createEuropaRescueNavigation(parent),
      state = navigation(),
      before = structuredClone(state),
      field = (name) =>
        hud.root.children.find(
          (node) => node.className === `rescue-nav-${name}`,
        );
    hud.update(state, { position, forward, world });
    assert.equal(hud.root.hidden, false);
    assert.match(field("target").textContent, /Thermal repair/);
    assert.match(field("pod").textContent, /80%.*98m/);
    assert.match(field("action").textContent, /Sprint/);
    assert.equal(field("track").getAttribute("aria-valuenow"), "40");
    assert.deepEqual(state, before);
    hud.update(
      navigation({ blocked: true, repairHold: true, pausedForEscort: true }),
      { position, forward, world },
    );
    assert.match(field("action").textContent, /forward lane/);
    hud.update(navigation({ repairHold: true }), { position, forward, world });
    assert.match(field("action").textContent, /repairs automatically/);
    hud.update(navigation({ remainingDistance: 0 }), {
      position,
      forward,
      world,
    });
    assert.match(field("action").textContent, /complete delivery/);
    hud.update(navigation({ stage: "failed", integrity: 0 }), {
      position,
      forward,
      world,
    });
    assert.match(field("action").textContent, /Restart/);
    assert.equal(field("encounter").hidden, true);
    hud.hide();
    assert.equal(hud.root.hidden, true);
    hud.update(null, { position, forward, world });
    assert.equal(hud.root.hidden, true);
    hud.dispose();
    assert.equal(parent.querySelector(".mission").children.length, 0);
  } finally {
    globalThis.document = saved;
  }
});

test("marker roles remain distinct without depending on color", () => {
  const roles = ["pod", "rally", "repair", "destination", "ambush"];
  assert.equal(new Set(roles.map(europaRescueMarkerPath)).size, roles.length);
});

test("actual coordinator/navigation and event copy have complete English rather than relying on a stale key list", () => {
  const keys = new Set();
  function visit(node, collect = false) {
    if (!node || typeof node !== "object") return;
    if (
      node.type === "FunctionDeclaration" &&
      ["hint", "navigation", "handleEuropaRescueEvents"].includes(node.id?.name)
    )
      collect = true;
    if (
      collect &&
      node.type === "Literal" &&
      typeof node.value === "string" &&
      /[\u3400-\u9fff]/u.test(node.value)
    )
      keys.add(node.value);
    if (collect && node.type === "TemplateLiteral") {
      const key = node.quasis
        .map(
          (part, index) =>
            part.value.cooked +
            (index < node.expressions.length ? `{${index}}` : ""),
        )
        .join("");
      if (/[\u3400-\u9fff]/u.test(key)) keys.add(key);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value))
        for (const child of value) visit(child, collect);
      else if (value && typeof value === "object") visit(value, collect);
    }
  }
  for (const file of ["../src/main.js", "../src/europa_rescue.js"])
    visit(parseAst(readFileSync(new URL(file, import.meta.url), "utf8")));
  assert.ok(keys.size > 20);
  for (const key of keys)
    assert.doesNotMatch(t(key, [], "en"), /[\u3400-\u9fff]/u, key);
});

test.after(() => setLanguage("zh-CN"));
