import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import {
  BOSS_SPECIES,
  createBossState,
  tickBoss,
  hitBoss,
} from "../src/boss_rules.js";
import { createPlayer } from "../src/simulation.js";
import { ODYSSEY_WORLD } from "../src/odyssey_config.js";
import { createWindTrialRuntime } from "../src/odyssey_wind_trial.js";
import { atlantisKeyNavigation } from "../src/atlantis_key_guidance.js";
import { t as translate } from "../src/i18n.js";
import { WORLD } from "../src/world_config.js";
import { setLanguage, getLanguage } from "../src/i18n.js";
import { createAmazonSeedRun } from "../src/amazon_seed_run.js";
import { AMAZON_WORLD } from "../src/amazon_config.js";
import { projectMinimapPosition } from "../src/minimap_rules.js";

// 运行真实雷达，只替代 Node 不提供的 DOM 属性存储与 CSS 加载。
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
const hook = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});
const { createMinimap } = await import("../src/minimap.js");
hook.deregister();
function boss(id = "site-a") {
  return {
    id,
    enabled: true,
    home: { x: 100, y: -300, z: -650 },
    mesh: { position: { x: 100, y: -300, z: -650 }, visible: true },
    state: createBossState(BOSS_SPECIES.find((s) => s.kind === "hydra")),
  };
}
function fight(entry) {
  tickBoss(entry.state, 0.1, {
    inTerritory: true,
    distance: 0,
    lineOfSight: true,
  });
}
function defeat(entry) {
  const player = createPlayer("orca", 25);
  for (let i = 0; i < 3; i++) {
    player.biteCooldown = entry.state.biteCooldown = 0;
    entry.state.contactArmed = true;
    entry.state.openingSpent = false;
    entry.state.phase = "recover";
    assert.equal(
      hitBoss(player, entry.state, { inRange: true, isFlank: true }).hit,
      true,
    );
  }
  assert.equal(entry.state.defeated, true);
}
function radar(t) {
  const prior = globalThis.document,
    priorStyle = globalThis.getComputedStyle;
  globalThis.document = {
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    documentElement: new Element(),
    querySelectorAll: () => [],
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  const root = new Element(),
    map = createMinimap(root);
  t.after(() => {
    map.dispose();
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
    if (priorStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = priorStyle;
  });
  return { root, map };
}
const common = {
  position: { x: 0, y: -18, z: 75 },
  forward: { x: 0, y: 0, z: -1 },
  spawn: [0, -18, 75],
  world: WORLD,
  sonarActive: false,
  contacts: [],
};

test("each Odyssey board and the final arch show their own localized name and signed depth", (t) => {
  const prior = getLanguage();
  t.after(() => setLanguage(prior));
  const { root, map } = radar(t);
  const runtime = createWindTrialRuntime({ seed: 3 });
  const label = root.querySelector(".minimap-depth-label");
  const draw = (position) => {
    const snapshot = map.update({
      ...common,
      world: ODYSSEY_WORLD,
      position,
      waypoints: runtime.waypoints(),
    });
    assert.equal(label.textContent, snapshot.depthLabel);
    assert.ok(root.getAttribute("aria-label").includes(label.textContent));
    return label.textContent;
  };
  for (const [lang, names] of [
    ["zh-CN", ["石柱之门", "浅礁之门", "回声风门", "涡心之门", "归航拱门"]],
    [
      "en",
      ["Pillar Gate", "Reef Gate", "Echo Gate", "Vortex Gate", "Homeward Arch"],
    ],
  ]) {
    setLanguage(lang);
    runtime.reset();
    for (const [i, p] of runtime.waypoints().entries()) {
      assert.equal(draw({ ...p, y: p.y - 5 }), names[i] + " ↑ 20m");
      assert.equal(draw({ ...p, y: p.y + 6 }), names[i] + " ↓ 24m");
    }
    const first = runtime.waypoints()[0];
    runtime.state.gates.reef_gate.defeated = true;
    assert.ok(draw(first).startsWith(names[1]));
    runtime.state.gates.reef_gate.solved = true;
    assert.ok(draw(first).startsWith(names[0]));
    runtime.state.unlocked = true;
    assert.equal(draw({ x: -210, y: -135, z: -690 }), names[4] + " ↑ 360m");
    assert.equal(draw({ x: -160, y: -35, z: -600 }), names[4] + " ↓ 40m");
    assert.equal(
      draw({ x: -160, y: -45, z: -600 }),
      names[4] + (lang === "en" ? " · Level" : " · 同层"),
    );
  }
  map.reset();
  assert.equal(root.dataset.routeCaption, undefined);
});

test("an open Mariana passage keeps a descent cue after reaching the lip, not an arrow back to the mouth", (t) => {
  const prior = getLanguage();
  t.after(() => setLanguage(prior));
  const { root, map } = radar(t);
  const waypoint = {
    x: -65,
    y: -650,
    z: -350,
    name: "潮汐之门",
    passage: true,
    open: false,
  };
  const draw = (y) => {
    map.update({
      ...common,
      position: { ...waypoint, y },
      waypoints: [waypoint],
    });
    return root.querySelector(".minimap-depth-label").textContent;
  };
  setLanguage("zh-CN");
  assert.equal(draw(-630), "潮汐之门 ↓ 80m");
  assert.equal(draw(-647), "潮汐之门 · 继续下潜");
  assert.equal(draw(-683), "潮汐之门 · 继续下潜");
  setLanguage("en");
  assert.equal(draw(-669), "Tidal Threshold · Dive");
});

test("Atlantis key entry card, radar and accessible depth agree at both sides of the level tolerance", (t) => {
  const prior = getLanguage();
  t.after(() => setLanguage(prior));
  const { root, map } = radar(t);
  const entry = {
    x: 0,
    y: -300,
    z: -670,
    key: true,
    open: false,
    name: "纪念圣厅",
    entry: "下层大厅入口",
  };
  for (const lang of ["zh-CN", "en"]) {
    setLanguage(lang);
    for (const gap of [-9, -8, -5, 0, 5, 8, 9]) {
      const position = { ...entry, y: entry.y + gap };
      const snapshot = map.update({ ...common, position, waypoints: [entry] });
      const expected = translate(
        atlantisKeyNavigation(entry, position).vertical,
      );
      assert.equal(
        root.querySelector(".minimap-depth-label").textContent,
        expected,
      );
      assert.equal(snapshot.depthLabel, expected);
      assert.ok(root.getAttribute("aria-label").includes(expected));
    }
  }
});

test("actual battle discovery persists without sonar and defeat changes the marker shape", (t) => {
  const { root, map } = radar(t),
    entry = boss();
  const update = (extra = {}) =>
    map.update({
      ...common,
      lordEncounters: [entry],
      lordRegionId: "bermuda",
      discoverLords: true,
      ...extra,
    });
  update();
  const layer = root.querySelector(".minimap-lords");
  assert.equal(layer.children.length, 0, "a dormant lord stays secret");
  fight(entry);
  update();
  assert.equal(
    layer.children.length,
    1,
    "a real hunt transition creates a persistent marker",
  );
  const marker = layer.children[0],
    path = marker.children.find((n) => n.tagName === "path");
  const living = path.getAttribute("d");
  assert.equal(marker.dataset.status, "discovered");
  tickBoss(entry.state, 5, { inTerritory: false });
  update();
  assert.equal(entry.state.phase, "dormant");
  assert.equal(layer.children[0], marker);
  assert.equal(root.dataset.contacts, "0");
  defeat(entry);
  entry.mesh.visible = false;
  update({ discoverLords: false });
  assert.equal(marker.dataset.status, "defeated");
  assert.notEqual(
    path.getAttribute("d"),
    living,
    "defeat differs by shape, not just color",
  );
  assert.equal(root.dataset.defeatedLords, "1");
  map.update(common);
  assert.equal(
    layer.children.length,
    1,
    "inactive-overlay presentation preserves known sites",
  );
  map.reset();
  assert.equal(layer.children.length, 0);
  assert.equal(root.dataset.discoveredLords, "0");
});

test("radar keeps same-kind encounter ids independent and does not discover from inactive updates", (t) => {
  const { root, map } = radar(t),
    a = boss("guard-a"),
    b = boss("guard-b");
  fight(a);
  fight(b);
  const update = (extra = {}) =>
    map.update({
      ...common,
      lordEncounters: [a, b],
      lordRegionId: "mariana",
      discoverLords: false,
      ...extra,
    });
  update();
  const layer = root.querySelector(".minimap-lords");
  assert.equal(layer.children.length, 0);
  update({ discoverLords: true });
  assert.equal(layer.children.length, 2);
  defeat(a);
  update();
  assert.deepEqual(
    layer.children.map((n) => n.dataset.status),
    ["defeated", "discovered"],
  );
  update({ lordRegionId: "hawaii" });
  assert.equal(
    layer.children.length,
    0,
    "changing region clears both previous sites",
  );
});

test("English radar names both geometric states and summary without untranslated status text", (t) => {
  setLanguage("en");
  t.after(() => setLanguage("zh-CN"));
  const { root, map } = radar(t),
    entry = boss();
  fight(entry);
  const update = () =>
    map.update({
      ...common,
      lordEncounters: [entry],
      lordRegionId: "bermuda",
      discoverLords: true,
    });
  update();
  const marker = root.querySelector(".minimap-lords").children[0];
  assert.match(marker.getAttribute("aria-label"), /Discovered lord territory/);
  assert.doesNotMatch(marker.getAttribute("aria-label"), /\p{Script=Han}/u);
  assert.match(
    root.getAttribute("aria-label"),
    /Lord territories: 1 discovered, 0 defeated/,
  );
  defeat(entry);
  update();
  assert.match(marker.getAttribute("aria-label"), /Defeated lord territory/);
  assert.match(
    root.getAttribute("aria-label"),
    /Lord territories: 1 discovered, 1 defeated/,
  );
});

test("the real seed radar keeps a fixed distant destination, depth and range instead of a bearing or overland line", (t) => {
  const prior = getLanguage();
  setLanguage("zh-CN");
  t.after(() => setLanguage(prior));
  const { root, map } = radar(t);
  const run = createAmazonSeedRun(() => 0.1);
  run.reset();
  const position = run.state.source.clone();
  const step = (dt, rest = {}) =>
    run.step(dt, { player: {}, position, blocked: () => false, ...rest });
  step(0.01);
  step(2.4);
  position.copy(run.fruit);
  assert.equal(step(0.01, { mouthEnd: run.fruit.clone() }), "gathered");
  const target = projectMinimapPosition(run.state.plug, AMAZON_WORLD);
  const update = (forward) =>
    map.update({
      ...common,
      position,
      forward,
      world: AMAZON_WORLD,
      seedRun: run,
    });
  let view = update({ x: 0, y: 0, z: -1 });
  assert.deepEqual(view.home, target);
  assert.ok(view.horizontalDistance > 3000);
  assert.match(view.homeLabel, /播种河湾/);
  assert.doesNotMatch(view.homeLabel, /[↑↗→↘↓↙←↖]/);
  assert.match(view.depthLabel, /下潜/);
  assert.equal(
    root.querySelector(".minimap-home").getAttribute("visibility"),
    "visible",
  );
  assert.equal(root.querySelector(".minimap-home-route").getAttribute("d"), "");
  const transform = root
    .querySelector(".minimap-home")
    .getAttribute("transform");
  position.z += 30;
  view = update({ x: 1, y: 0, z: 0 });
  assert.deepEqual(view.home, target);
  assert.equal(
    root.querySelector(".minimap-home").getAttribute("transform"),
    transform,
  );
  assert.equal(root.querySelector(".minimap-home-route").getAttribute("d"), "");
  assert.equal(run.dropOnHit(position), "dropped");
  view = update({ x: 0, y: 0, z: 1 });
  assert.match(view.homeLabel, /掉落种子/);
  assert.deepEqual(view.home, projectMinimapPosition(run.target, AMAZON_WORLD));
  assert.equal(root.querySelector(".minimap-home-route").getAttribute("d"), "");
  map.reset();
  assert.equal(
    root.querySelector(".minimap-home").getAttribute("visibility"),
    "hidden",
  );
});

test("numbered seed beds stay fixed and turn into persistent checks after real sowing", (t) => {
  const { root, map } = radar(t),
    run = createAmazonSeedRun(() => 0.1);
  run.reset();
  const position = run.state.source.clone();
  const update = () =>
    map.update({ ...common, position, world: AMAZON_WORLD, seedRun: run });
  update();
  const layer = root.querySelector(".minimap-seed-beds");
  assert.equal(layer.getAttribute("visibility"), "hidden");
  run.state.phase = "plant";
  run.state.plugCleared = true;
  position.copy(run.state.beds[0]);
  update();
  const [first, last] = layer.children;
  const fixed = first.getAttribute("transform");
  assert.equal(first.children[1].textContent, "1");
  assert.equal(last.children[1].textContent, "2");
  assert.equal(first.dataset.status, "active");
  assert.equal(
    run.step(0.7, { player: {}, position, slow: true, blocked: () => false }),
    "planted",
  );
  const crossing = update();
  assert.equal(crossing.depthLabel, translate(run.bendHint(position)));
  assert.ok(root.getAttribute("aria-label").includes(crossing.depthLabel));
  assert.equal(root.dataset.routeCaption, "bend");
  assert.equal(first.dataset.status, "complete");
  assert.equal(first.children[1].textContent, "✓");
  assert.equal(first.getAttribute("transform"), fixed);
  assert.equal(last.dataset.status, "active");
  position.copy(run.state.beds[1]);
  run.step(0.45, { player: {}, position, slow: true, blocked: () => false });
  while (!run.calm)
    run.step(0.05, { player: {}, position, slow: true, blocked: () => false });
  assert.equal(
    run.step(0.01, { player: {}, position, slow: false, blocked: () => false }),
    "restored",
  );
  update();
  assert.equal(layer.getAttribute("visibility"), "visible");
  assert.ok(
    layer.children.every(
      (site) =>
        site.dataset.status === "complete" &&
        site.children[1].textContent === "✓",
    ),
  );
  assert.equal(root.dataset.seedPlanted, "2");
  map.reset();
  assert.equal(layer.getAttribute("visibility"), "hidden");
  assert.equal(root.dataset.seedPlanted, undefined);
  map.update(common);
  assert.equal(layer.getAttribute("visibility"), "hidden");
});

test("discovered seed sites survive dropping the first cargo and clear for a new run", (t) => {
  const { root, map } = radar(t),
    run = createAmazonSeedRun(() => 0.1);
  run.reset();
  const position = run.state.beds[0].clone();
  const update = () =>
    map.update({ ...common, position, world: AMAZON_WORLD, seedRun: run });
  run.state.phase = "plant";
  update();
  const layer = root.querySelector(".minimap-seed-beds");
  assert.equal(layer.getAttribute("visibility"), "visible");
  assert.equal(run.dropOnHit(position), "dropped");
  update();
  assert.equal(layer.getAttribute("visibility"), "visible");
  assert.equal(
    root.querySelector(".minimap-home").getAttribute("visibility"),
    "visible",
  );
  run.reset();
  update();
  assert.equal(layer.getAttribute("visibility"), "hidden");
});
