import test from "node:test";
import assert from "node:assert/strict";
import {
  amazonSeedHudPresentation,
  createAmazonSeedHud,
} from "../src/amazon_seed_hud.js";
import { SEED_RUN_RULES } from "../src/amazon_seed_run.js";
import { AMAZON_SEED_HUD_EN } from "../src/locales/amazon_seed_hud_en.js";

const position = { x: 0, y: -12, z: 0 };
const world = { displayDepthScale: 4 };
function fixture(phase = "travel", overrides = {}) {
  return {
    state: { phase, planted: 0, plugCleared: false, hold: 0, ...overrides },
    target: { x: 75, y: -40, z: 100 },
    nearBed: false,
    calm: false,
    hint: () => "按住缓游稳住种子 · 水纹合拢时松手",
  };
}

test("only active seed phases and a genuinely completed two-seed run have a card", () => {
  assert.equal(amazonSeedHudPresentation(null, position, world), null);
  for (const phase of ["seek", "warning", "drift", "complete"])
    assert.equal(
      amazonSeedHudPresentation(fixture(phase), position, world),
      null,
    );
  for (const phase of ["travel", "plant", "dropped"])
    assert.ok(amazonSeedHudPresentation(fixture(phase), position, world));
});

test("carrying shows exact fixed target metrics and remaining inventory without changing the run", () => {
  const run = fixture();
  const before = JSON.stringify({
    state: run.state,
    target: run.target,
    position,
  });
  const view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.step, "inlet");
  assert.equal(view.carried, 2);
  assert.equal(view.planted, 0);
  assert.equal(view.horizontalDistance, 500);
  assert.equal(view.targetDepth, 160);
  assert.match(view.target, /① 冲开.*进水口/);
  assert.match(view.route, /冲开叶塞.*按住播①.*等绿播②/);
  assert.equal(view.depthDelta, 112);
  assert.match(view.depth, /下方 112m/);
  assert.match(view.distance, /500m.*160m/);
  assert.equal(
    JSON.stringify({ state: run.state, target: run.target, position }),
    before,
  );
  assert.equal(
    amazonSeedHudPresentation(run, position, { displayDepthScale: 2 })
      .horizontalDistance,
    250,
  );
});

test("the first bed, final seed and dropped cargo remain distinct", () => {
  const first = fixture("plant", { plugCleared: true });
  assert.equal(
    amazonSeedHudPresentation(first, position, world).step,
    "first-bed",
  );
  const last = fixture("plant", { plugCleared: true, planted: 1 });
  const view = amazonSeedHudPresentation(last, position, world);
  assert.equal(view.step, "final-eddy");
  assert.equal(view.carried, 1);
  assert.equal(view.planted, 1);
  assert.match(view.target, /②/);
  const dropped = fixture("dropped", { plugCleared: true, planted: 1 });
  const lost = amazonSeedHudPresentation(dropped, position, world);
  assert.equal(lost.carried, 0);
  assert.equal(lost.loose, 1);
  assert.equal(lost.planted, 1);
  assert.equal(lost.step, "lost");
  dropped.state.phase = "plant";
  assert.equal(amazonSeedHudPresentation(dropped, position, world).carried, 1);
});

test("green release readiness requires actual nearBed, full hold and the displayed calm interval", () => {
  const run = fixture("plant", {
    plugCleared: true,
    planted: 1,
    hold: SEED_RUN_RULES.steadySeconds,
  });
  run.target = position;
  run.calm = true;
  let view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.visible, false);
  assert.equal(
    view.timing.ready,
    false,
    "same XYZ alone cannot authorize sowing",
  );
  run.nearBed = true;
  run.state.hold -= 0.000001;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.tone, "hold");
  assert.ok(view.timing.progress < 100);
  run.state.hold = SEED_RUN_RULES.steadySeconds;
  run.calm = false;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.tone, "waiting");
  assert.equal(view.timing.ready, false);
  run.calm = true;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.tone, "ready");
  assert.equal(view.timing.ready, true);
  assert.match(view.timing.label, /松开.*K/);
  run.state.hold = 0;
  assert.equal(
    amazonSeedHudPresentation(run, position, world).timing.ready,
    false,
  );
  run.state.phase = "complete";
  run.state.planted = 2;
  assert.equal(amazonSeedHudPresentation(run, position, world).complete, true);
});

test("invalid target coordinates do not invent a zero-distance destination", () => {
  const run = fixture();
  for (const target of [null, { x: NaN, y: -10, z: 5 }]) {
    run.target = target;
    const view = amazonSeedHudPresentation(run, position, world);
    assert.equal(view.horizontalDistance, null);
    assert.equal(view.targetDepth, null);
    assert.ok(view.distance);
  }
});

test("English cargo, destination, metrics and release instruction use the registered dictionary", () => {
  assert.ok(Object.keys(AMAZON_SEED_HUD_EN).length >= 10);
  const run = fixture("plant", {
    plugCleared: true,
    planted: 1,
    hold: SEED_RUN_RULES.steadySeconds,
  });
  run.nearBed = run.calm = true;
  const view = amazonSeedHudPresentation(run, position, world, "en");
  assert.match(view.summary, /Seeds carried 1.*Sown 1\/2/);
  assert.match(view.target, /Final seed.*Eddy bed/);
  assert.match(view.distance, /Range 500m.*Depth 160m/);
  assert.match(view.timing.label, /Release Slow.*K.*now/);
  for (const text of [
    view.summary,
    view.target,
    view.distance,
    view.instruction,
    view.timing.label,
  ])
    assert.doesNotMatch(text, /[\u3400-\u9fff]/);
});

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.style = {};
    this.textWrites = 0;
    this.attributeWrites = 0;
    this._text = "";
    this.hidden = false;
  }
  set textContent(value) {
    this._text = value;
    this.textWrites++;
  }
  get textContent() {
    return this._text;
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    this.attributeWrites++;
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  insertBefore(node, before) {
    const i = this.children.indexOf(before);
    if (i < 0) this.append(node);
    else this.children.splice(i, 0, node);
  }
  querySelector(selector) {
    for (const n of this.children) {
      if (selector.startsWith(".") && n.className === selector.slice(1))
        return n;
      const found = n.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}
test("the DOM card caches output, keeps a compact completed state, and resets on a new run", (t) => {
  const prior = globalThis.document;
  globalThis.document = { createElement: (tag) => new Element(tag) };
  t.after(() => {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
  });
  const host = new Element("div"),
    objective = new Element("strong"),
    growth = new Element("div"),
    clock = new Element("small");
  growth.className = "growth-track";
  objective.textContent = "Ordinary objective";
  clock.textContent = "Time29:58";
  host.append(objective, growth, clock);
  const hud = createAmazonSeedHud(host),
    run = fixture();
  assert.equal(hud.root.hidden, true);
  assert.ok(host.children.indexOf(hud.root) < host.children.indexOf(growth));
  hud.update(run, position, world);
  assert.equal(hud.root.hidden, false);
  assert.equal(hud.root.attributes["data-carried"], "2");
  const all = [];
  const walk = (e) => {
    all.push(e);
    e.children.forEach(walk);
  };
  walk(hud.root);
  const writes = () =>
    all.reduce((n, e) => n + e.textWrites + e.attributeWrites, 0);
  const before = writes();
  hud.update(run, position, world);
  assert.equal(writes(), before);
  hud.reset();
  assert.equal(hud.root.hidden, true);
  hud.update(run, position, world);
  assert.equal(hud.root.hidden, false);
  run.state.phase = "complete";
  run.state.planted = 2;
  hud.update(run, position, world);
  assert.equal(hud.root.hidden, false);
  assert.equal(hud.root.attributes["data-complete"], "true");
  assert.match(hud.root.querySelector(".seed-hud-target").textContent, /2\/2/);
  assert.match(
    hud.root.querySelector(".seed-hud-action").textContent,
    /继续成长.*领主/,
  );
  assert.equal(hud.root.querySelector(".seed-hud-distance").hidden, true);
  assert.equal(hud.root.querySelector(".seed-hud-timing").hidden, true);
  for (let i = 0; i < 300; i++) hud.update(run, position, world);
  assert.equal(hud.root.hidden, false, "Completion has no expiring timer");
  hud.update(fixture("seek"), position, world);
  assert.equal(hud.root.hidden, true);
  assert.equal(hud.root.attributes["data-complete"], "false");
  assert.equal(objective.textContent, "Ordinary objective");
  assert.equal(clock.textContent, "Time29:58");
});

test("first-bed progress reads its own continuous hold rule and never implies release timing", () => {
  const run = fixture("plant", {
    plugCleared: true,
    hold: SEED_RUN_RULES.slowSeconds / 2,
  });
  let view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.arrived, false);
  assert.equal(view.timing.visible, false);
  assert.match(view.instruction, /尚未进入/);
  run.nearBed = true;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.arrived, true);
  assert.match(view.instruction, /已到可播种位置/);
  assert.equal(view.timing.visible, true);
  assert.equal(view.timing.progress, 50);
  assert.match(view.timing.label, /按住.*满格自动播/);
  assert.doesNotMatch(view.timing.label, /松开|松手|绿/);
  assert.equal(view.timing.ready, false);
  run.state.hold = 0;
  assert.equal(
    amazonSeedHudPresentation(run, position, world).timing.progress,
    0,
  );
  run.state.planted = 1;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.step, "final-eddy");
  assert.match(view.summary, /已播 1\/2/);
  assert.doesNotMatch(view.timing.label, /自动/);
});

test("zero horizontal range or matching coordinates cannot replace actual 3D bed eligibility", () => {
  const run = fixture("plant", {
    planted: 1,
    plugCleared: true,
    hold: SEED_RUN_RULES.steadySeconds,
  });
  run.target = { x: position.x, y: -40, z: position.z };
  run.calm = true;
  let view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.horizontalDistance, 0);
  assert.equal(view.depthDelta, 112);
  assert.match(view.depth, /下方 112m/);
  assert.equal(view.arrived, false);
  assert.equal(view.timing.ready, false);
  run.target.y = -2;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.depthDelta, -40);
  assert.match(view.depth, /上方 40m/);
  run.target = { ...position };
  view = amazonSeedHudPresentation(run, position, world);
  assert.match(view.depth, /深度已对齐.*游近/);
  assert.match(view.instruction, /尚未进入/);
  run.nearBed = true;
  view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.ready, true);
  assert.match(view.instruction, /已到/);
  assert.doesNotMatch(view.depth, /仍需/);
});

test("final failed release keeps the seed and names the retry before a genuine persistent 2/2 completion", () => {
  const run = fixture("plant", {
    planted: 1,
    plugCleared: true,
    retryFlash: 1,
  });
  run.nearBed = true;
  let view = amazonSeedHudPresentation(run, position, world);
  assert.equal(view.timing.tone, "retry");
  assert.match(view.timing.label, /种子仍在.*等绿环松手/);
  assert.equal(view.carried, 1);
  assert.equal(view.complete, false);
  run.state.phase = "complete";
  run.state.planted = 2;
  run.target = null;
  run.hint = () => {
    throw Error("Complete does not read obsolete guidance");
  };
  const snapshot = JSON.stringify(run.state);
  view = amazonSeedHudPresentation(run, null, world);
  assert.equal(view.complete, true);
  assert.equal(view.planted, 2);
  assert.equal(view.carried, 0);
  assert.equal(view.timing.visible, false);
  assert.match(view.target, /完成.*2\/2/);
  assert.match(view.instruction, /继续成长.*领主/);
  assert.doesNotMatch(view.target + view.instruction, /胜利|通关/);
  assert.equal(JSON.stringify(run.state), snapshot);
});

test("English covers first hold, exact relative depth, retry and completed follow-up", () => {
  const run = fixture("plant", {
    plugCleared: true,
    hold: SEED_RUN_RULES.slowSeconds / 2,
  });
  run.nearBed = true;
  const views = [amazonSeedHudPresentation(run, position, world, "en")];
  run.state.planted = 1;
  run.state.hold = 0;
  run.state.retryFlash = 1;
  views.push(amazonSeedHudPresentation(run, position, world, "en"));
  run.state.phase = "complete";
  run.state.planted = 2;
  views.push(amazonSeedHudPresentation(run, position, world, "en"));
  assert.match(views[0].timing.label, /Hold Slow.*plants when full/);
  assert.match(views[0].depth, /Within.*silt-bed/);
  const away = fixture("plant", { plugCleared: true });
  assert.match(
    amazonSeedHudPresentation(away, position, world, "en").depth,
    /112m deeper/,
  );
  assert.match(views[1].timing.label, /Seed kept.*release on green/);
  assert.match(views[2].target, /complete.*2\/2/);
  assert.match(views[2].instruction, /growing.*lords/);
  for (const view of views)
    for (const text of [
      view.summary,
      view.route,
      view.target,
      view.distance,
      view.depth,
      view.instruction,
      view.timing.label,
      view.timing.title,
    ])
      assert.doesNotMatch(text, /[\u3400-\u9fff]/);
});

test("every visible English seed step has a translated destination and navigation label", () => {
  for (const [phase, overrides] of [
    ["travel", {}],
    ["plant", {}],
    ["plant", { plugCleared: true }],
    ["plant", { plugCleared: true, planted: 1 }],
    ["dropped", { planted: 1 }],
    ["complete", { planted: 2 }],
  ]) {
    const view = amazonSeedHudPresentation(
      fixture(phase, overrides),
      position,
      world,
      "en",
    );
    for (const field of ["target", "depth", "route", "instruction"])
      assert.doesNotMatch(view[field], /[\u3400-\u9fff]/, `${phase}/${field}`);
  }
});
