import test from "node:test";
import assert from "node:assert/strict";
import {
  amazonStalkerHudPresentation,
  createAmazonStalkerHud,
} from "../src/amazon_stalker_hud.js";
import {
  createStalkerState,
  AMAZON_STALKER,
} from "../src/amazon_stalker_rules.js";
import { AMAZON_STALKER_EN } from "../src/locales/amazon_stalker_en.js";
import { setLanguage, t } from "../src/i18n.js";

const position = { x: 0, y: -70, z: -500 };
function fixture(overrides = {}) {
  return {
    state: {
      ...createStalkerState(),
      discovered: true,
      safe: false,
      phase: "chase",
      ...overrides,
    },
    mesh: { position: { x: 0, y: -70, z: -540 } },
    coverAvailable: false,
  };
}

test("stalker card requires real discovery or a real stagger, and terminal/other-map states hide it", () => {
  assert.equal(amazonStalkerHudPresentation(null, {}, position), null);
  const stalker = fixture({ discovered: false, phase: "roam" });
  assert.equal(amazonStalkerHudPresentation(stalker, {}, position), null);
  stalker.state.staggerUntil = AMAZON_STALKER.staggerDuration;
  stalker.state.immuneUntil = AMAZON_STALKER.impactImmunity;
  assert.equal(
    amazonStalkerHudPresentation(stalker, {}, position).phase,
    "stagger",
  );
  for (const terminal of ["dead", "won", "timedOut"])
    assert.equal(
      amazonStalkerHudPresentation(stalker, { [terminal]: true }, position),
      null,
    );
  const distant = fixture({ phase: "roam" });
  distant.mesh.position.z =
    position.z - AMAZON_STALKER.sightRange - AMAZON_STALKER.length - 1;
  assert.equal(amazonStalkerHudPresentation(distant, {}, position), null);
  distant.state.phase = "search";
  assert.equal(
    amazonStalkerHudPresentation(distant, {}, position).phase,
    "search",
  );
});

test("actual concealed state is authoritative: slow input alone and cover eligibility do not invent concealment", () => {
  const stalker = fixture();
  let view = amazonStalkerHudPresentation(
    stalker,
    { speed: 0, slow: true },
    position,
  );
  assert.equal(view.concealed, false);
  assert.equal(view.coverAvailable, false);
  assert.match(view.cover, /未被水草/);
  stalker.coverAvailable = true;
  view = amazonStalkerHudPresentation(stalker, {}, position);
  assert.equal(view.concealed, false);
  assert.match(view.cover, /减速/);
  stalker.state.concealed = true;
  view = amazonStalkerHudPresentation(stalker, {}, position);
  assert.equal(view.concealed, true);
  assert.match(view.instruction, /保持缓游/);
});

test("safe shallows, stagger, chase and last-seen search remain distinct without health or hit-progress UI", () => {
  const stalker = fixture({ staggerUntil: 1.7, immuneUntil: 9 });
  let view = amazonStalkerHudPresentation(stalker, {}, position, "en");
  assert.equal(view.phase, "stagger");
  assert.match(view.status, /Staggered/);
  assert.match(view.resistance, /1.7s.*9.0s/);
  stalker.state.clock = 2;
  view = amazonStalkerHudPresentation(stalker, {}, position, "en");
  assert.equal(view.phase, "chase");
  assert.match(view.resistance, /7.0s/);
  stalker.state.phase = "search";
  assert.equal(
    amazonStalkerHudPresentation(stalker, {}, position).phase,
    "search",
  );
  stalker.state.safe = true;
  view = amazonStalkerHudPresentation(stalker, {}, position, "en");
  assert.equal(view.phase, "safe");
  assert.match(view.instruction, /cannot enter/);
  assert.doesNotMatch(
    JSON.stringify(view),
    /health|HP|hit points|hit count|预计.*发/i,
  );
});

test("presentation is read-only and its timer is driven by the existing simulation clock", () => {
  const stalker = fixture({ clock: 3, staggerUntil: 4, immuneUntil: 10 });
  const player = { health: 80, speed: 5 };
  const before = JSON.stringify({ stalker, player, position });
  const first = amazonStalkerHudPresentation(stalker, player, position);
  for (let i = 0; i < 100; i++)
    assert.deepEqual(
      amazonStalkerHudPresentation(stalker, player, position),
      first,
    );
  assert.equal(JSON.stringify({ stalker, player, position }), before);
  stalker.state.clock = 4.1;
  assert.equal(
    amazonStalkerHudPresentation(stalker, player, position).phase,
    "chase",
  );
});

test("outpaced search and departure explain real separation without inventing plant concealment", () => {
  const stalker = fixture({
    phase: "search",
    searchReason: "outpaced",
    escapeFrom: { ...position },
  });
  for (const locale of ["en", "zh-CN"]) {
    const search = amazonStalkerHudPresentation(stalker, {}, position, locale);
    assert.equal(search.phase, "search");
    assert.equal(search.concealed, false);
    assert.equal(search.coverAvailable, false);
    assert.match(
      search.instruction,
      locale === "en" ? /searching your last position/ : /搜索最后位置/,
    );
    assert.match(
      search.cover,
      locale === "en" ? /Plants do not cover the whole body/ : /未被水草.*遮蔽/,
    );
    stalker.state.phase = "roam";
    const leaving = amazonStalkerHudPresentation(stalker, {}, position, locale);
    assert.match(
      leaving.instruction,
      locale === "en" ? /It is leaving/ : /正在离开/,
    );
    stalker.state.phase = "search";
  }
});

test("all HUD states and registered impact-aim messages are genuinely bilingual", () => {
  for (const phase of ["roam", "chase", "search"])
    for (const overrides of [
      {},
      { concealed: true },
      { safe: true },
      { staggerUntil: 1.7, immuneUntil: 9 },
    ]) {
      const view = amazonStalkerHudPresentation(
        fixture({ phase, ...overrides }),
        {},
        position,
        "en",
      );
      for (const key of [
        "name",
        "status",
        "instruction",
        "cover",
        "resistance",
      ])
        assert.doesNotMatch(view[key], /[\u3400-\u9fff]/u, key);
    }
  for (const [source, translated] of Object.entries(AMAZON_STALKER_EN)) {
    assert.ok(translated);
    assert.equal(t(source, [], "en"), translated);
    assert.equal(t(source, [], "zh-CN"), source);
  }
});

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.hidden = false;
    this._text = "";
    this.writes = 0;
  }
  get firstChild() {
    return this.children[0];
  }
  set textContent(value) {
    this._text = value;
    this.writes++;
  }
  get textContent() {
    return this._text;
  }
  setAttribute(key, value) {
    this.attributes[key] = String(value);
    this.writes++;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  insertBefore(node, other) {
    const index = this.children.indexOf(other);
    if (index < 0) return this.append(node);
    node.parent = this;
    this.children.splice(index, 0, node);
  }
  remove() {
    const index = this.parent?.children.indexOf(this) ?? -1;
    if (index >= 0) this.parent.children.splice(index, 1);
  }
  querySelector(selector) {
    for (const node of this.children) {
      if (selector.startsWith("#") && node.id === selector.slice(1))
        return node;
      if (selector.startsWith(".") && node.className === selector.slice(1))
        return node;
      const found = node.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}

test("DOM card shares the combat column, caches stable output, announces only phase changes and cleans up", (context) => {
  const prior = globalThis.document;
  globalThis.document = {
    documentElement: {},
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
  };
  context.after(() => {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
    setLanguage("zh-CN");
  });
  setLanguage("zh-CN");
  const host = new Element("div");
  const combat = new Element("div");
  combat.id = "combat-status";
  const oldThreat = new Element("div");
  oldThreat.id = "threat";
  oldThreat.textContent = "Existing ordinary threat";
  combat.append(oldThreat);
  host.append(combat);
  const hud = createAmazonStalkerHud(host);
  assert.equal(hud.root.hidden, true);
  assert.equal(combat.children[0], hud.root);
  const stalker = fixture({ staggerUntil: 1.7, immuneUntil: 9 });
  const fleet = { actors: [stalker], primary: stalker };
  hud.update(fleet, {}, position);
  assert.equal(hud.root.querySelector(".stalker-hud-presence"), null);
  assert.equal(hud.root.hidden, false);
  const nodes = [];
  const walk = (node) => {
    nodes.push(node);
    node.children.forEach(walk);
  };
  walk(hud.root);
  const writes = () => nodes.reduce((total, node) => total + node.writes, 0);
  const before = writes();
  hud.update(stalker, {}, position);
  assert.equal(writes(), before);
  const status = hud.root.querySelector(".stalker-hud-phase");
  const phaseWrites = status.writes;
  stalker.state.clock = 0.25;
  hud.update(stalker, {}, position);
  assert.equal(
    status.writes,
    phaseWrites,
    "the countdown must not re-announce a phase",
  );
  assert.equal(status.attributes["aria-live"], "polite");
  assert.equal(hud.root.attributes.role, "group");
  assert.ok(!hud.root.attributes["aria-live"]);
  setLanguage("en");
  hud.update(stalker, {}, position);
  assert.match(status.textContent, /Staggered/);
  hud.reset();
  assert.equal(hud.root.hidden, true);
  hud.update(stalker, {}, position);
  hud.update(null, {}, position);
  assert.equal(hud.root.hidden, true);
  assert.equal(oldThreat.textContent, "Existing ordinary threat");
  hud.dispose();
  assert.equal(combat.children.length, 1);
});

test("one actual fleet member is presentation-transparent across discovery, concealment, stagger and terminal states", () => {
  const actor = fixture();
  actor.patrolLabel = "深林追猎者";
  const fleet = { actors: [actor], primary: actor };
  for (const locale of ["en", "zh-CN"])
    for (const overrides of [
      { phase: "roam", discovered: false },
      { phase: "roam", discovered: true },
      { phase: "chase", concealed: false },
      { phase: "search", concealed: true },
      { phase: "chase", staggerUntil: 1.7, immuneUntil: 9 },
      { phase: "chase", safe: true },
    ]) {
      actor.state = {
        ...createStalkerState(),
        discovered: true,
        safe: false,
        ...overrides,
      };
      const snapshot = JSON.stringify(actor);
      for (const player of [
        {},
        { dead: true },
        { won: true },
        { timedOut: true },
      ])
        assert.deepEqual(
          amazonStalkerHudPresentation(fleet, player, position, locale),
          amazonStalkerHudPresentation(actor, player, position, locale),
        );
      assert.equal(JSON.stringify(actor), snapshot);
    }
  assert.equal(
    amazonStalkerHudPresentation({ actors: [] }, {}, position),
    null,
  );
});

test("single global stalker ignores retired patrol identity and returning metadata", () => {
  const actor = fixture({ phase: "roam" });
  actor.returning = true;
  actor.patrolLabel = "上游追猎者";
  const fleet = { actors: [actor], primary: actor };
  for (const locale of ["en", "zh-CN"]) {
    const view = amazonStalkerHudPresentation(fleet, {}, position, locale);
    assert.equal(view.phase, "roam");
    assert.equal(view.status, locale === "en" ? "Roaming" : "游荡中");
    assert.equal(
      view.name,
      locale === "en"
        ? "Ipupiara · Unkillable stalker"
        : "伊皮乌拉 · 不死追猎者",
    );
    assert.doesNotMatch(
      JSON.stringify(view),
      /Known|Chasing \d|Two stalkers|Upper-river|Deep-forest|Returning|patrol region|上游|深林|两只|巡游区|已发现.*只/,
    );
    assert.equal("chasing" in view, false);
    assert.equal("presence" in view, false);
  }
});

test("live observation states translate bearing and elevation, while lost memory never claims a live direction", () => {
  const actor = fixture({ discovered: false });
  const observation = {
    regionId: "amazon",
    live: true,
    source: "pursuit",
    direction: "右前",
    elevation: "下方",
    distance: 87.4,
    age: 0,
  };
  for (const locale of ["en", "zh-CN"]) {
    for (const source of ["pursuit", "sonar", "visual"]) {
      observation.source = source;
      const view = amazonStalkerHudPresentation(
        actor,
        {},
        position,
        locale,
        observation,
      );
      assert.equal(view.phase, "chase");
      assert.match(view.location, /87m/);
      if (locale === "en") {
        assert.doesNotMatch(view.location, /[\u3400-\u9fff]/u);
        assert.match(view.location, /Below/);
      } else assert.match(view.location, /右前.*下方/);
    }
    observation.live = false;
    observation.source = "last_known";
    observation.age = 12.8;
    actor.state.phase = "roam";
    actor.mesh.position.z = -10000;
    const view = amazonStalkerHudPresentation(
      actor,
      {},
      position,
      locale,
      observation,
    );
    assert.equal(view.phase, "last_known");
    assert.equal(
      view.location,
      locale === "en" ? "Last known · 12s ago" : "最后位置 · 12秒前",
    );
    assert.doesNotMatch(view.location, /87m|Below|右前|下方|Roaming|游荡/);
    observation.live = true;
    actor.state.phase = "chase";
  }
});

test("bearing remains outside the live announcement region, caches output and clears on reset", (context) => {
  const prior = globalThis.document;
  globalThis.document = {
    documentElement: {},
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
  };
  context.after(() => {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
    setLanguage("zh-CN");
  });
  setLanguage("en");
  const host = new Element("div"),
    hud = createAmazonStalkerHud(host),
    actor = fixture();
  const observation = {
    live: true,
    source: "sonar",
    direction: "前方",
    elevation: "同层",
    distance: 85,
    age: 0,
  };
  hud.update(actor, {}, position, observation);
  const bearing = hud.root.querySelector(".stalker-hud-bearing");
  assert.equal(bearing.hidden, false);
  assert.match(bearing.textContent, /Sonar fix/);
  assert.equal(bearing.attributes["aria-live"], undefined);
  const writes = bearing.writes;
  hud.update(actor, {}, position, observation);
  assert.equal(bearing.writes, writes);
  observation.live = false;
  observation.source = "last_known";
  observation.age = 3;
  hud.update(actor, {}, position, observation);
  assert.equal(hud.root.attributes["data-phase"], "last_known");
  assert.equal(bearing.textContent, "Last known · 3s ago");
  hud.reset();
  assert.equal(hud.root.hidden, true);
  assert.equal(bearing.hidden, true);
  assert.equal(hud.root.attributes["data-observation-source"], "");
  hud.dispose();
  assert.equal(host.children.length, 0);
});
