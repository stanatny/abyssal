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

test("only carried, sowing and dropped phases replace the ordinary mission", () => {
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
  assert.match(view.target, /①/);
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
  assert.equal(amazonSeedHudPresentation(run, position, world), null);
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
test("the DOM card inserts before growth, caches repeated output, and reset/complete hide it", (t) => {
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
  assert.equal(hud.root.hidden, true);
  assert.equal(objective.textContent, "Ordinary objective");
  assert.equal(clock.textContent, "Time29:58");
});
