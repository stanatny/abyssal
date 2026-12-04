import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { WORLD } from "../src/world_config.js";
import { setLanguage } from "../src/i18n.js";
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

test("an independent live fix becomes a stationary hollow last-known marker without discovering or defeating a lord", (t) => {
  const { root, map } = radar(t);
  const observation = {
    regionId: "amazon",
    position: { x: 110, y: -160, z: -980 },
    live: true,
    age: 0,
  };
  const update = (extra) =>
    map.update({
      ...common,
      lordRegionId: "amazon",
      stalkerObservation: observation,
      ...extra,
    });
  update();
  const marker = root.querySelector(".minimap-stalker");
  const point = projectMinimapPosition(observation.position, WORLD);
  assert.equal(marker.getAttribute("visibility"), "visible");
  assert.equal(
    marker.getAttribute("transform"),
    `translate(${point.x} ${point.y})`,
  );
  assert.equal(marker.getAttribute("data-live"), "true");
  assert.equal(root.dataset.discoveredLords, "0");
  assert.equal(root.dataset.defeatedLords, "0");
  assert.equal(root.querySelector(".minimap-lords").children.length, 0);
  const transform = marker.getAttribute("transform");
  observation.live = false;
  observation.age = 11.8;
  update({ position: { x: -550, y: -30, z: 500 } });
  assert.equal(marker.getAttribute("transform"), transform);
  assert.equal(marker.getAttribute("data-live"), "false");
  assert.match(marker.querySelector("title").textContent, /◇.*11s/);
  assert.equal(root.dataset.contacts, "0");
  assert.equal(root.dataset.stalkerKnown, "true");
  assert.equal(root.dataset.stalkerLive, "false");
});

test("bilingual map memory clears on reset, another region, absent observation and disposal", (t) => {
  const { root, map } = radar(t);
  t.after(() => setLanguage("zh-CN"));
  const marker = root.querySelector(".minimap-stalker");
  const observation = {
    regionId: "amazon",
    position: { x: 110, y: -160, z: -980 },
    live: false,
    age: 3,
  };
  const update = (extra) =>
    map.update({
      ...common,
      lordRegionId: "amazon",
      stalkerObservation: observation,
      ...extra,
    });
  for (const locale of ["en", "zh-CN"]) {
    setLanguage(locale);
    update();
    const caption = marker.querySelector("title").textContent;
    assert.equal(
      caption,
      locale === "en" ? "◇ Last known · 3s" : "◇ 最后位置 · 3s",
    );
    if (locale === "en")
      assert.doesNotMatch(root.getAttribute("aria-label"), /[\u3400-\u9fff]/u);
    observation.live = true;
    update();
    assert.equal(
      marker.querySelector("title").textContent,
      locale === "en" ? "◆ Stalker fix" : "◆ 追猎者定位",
    );
    observation.live = false;
  }
  update({ lordRegionId: "mariana" });
  assert.equal(marker.getAttribute("visibility"), "hidden");
  update();
  map.reset();
  assert.equal(marker.getAttribute("visibility"), "hidden");
  assert.equal(root.dataset.stalkerKnown, undefined);
  update({ stalkerObservation: null });
  assert.equal(marker.getAttribute("visibility"), "hidden");
  update({
    stalkerObservation: { ...observation, position: { x: NaN, z: 0 } },
  });
  assert.equal(marker.getAttribute("visibility"), "hidden");
  map.dispose();
  assert.equal(root.children.length, 0);
});
