import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import { message, setLanguage, t } from "../src/i18n.js";
import { oceanCurrentRoutes } from "../src/ocean_current_rules.js";
import {
  movementHudState,
  renderMovementHud,
  resetMovementHud,
} from "../src/movement_hud.js";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const declarations = parseAst(source).body;
const update = declarations.find(
  (node) =>
    node.type === "FunctionDeclaration" && node.id.name === "updatePlayer",
);
assert.ok(update, "Use the real production movement callback");
const statements = update.body.body;
const start = statements.find(
  (node) =>
    node.type === "ExpressionStatement" &&
    node.expression.type === "AssignmentExpression" &&
    node.expression.left.type === "Identifier" &&
    ["movementFeedback", "movementLabel"].includes(node.expression.left.name),
);
const finish =
  statements.find(
    (node) =>
      node.type === "ExpressionStatement" &&
      node.expression.type === "CallExpression" &&
      node.expression.callee.name === "renderMovementHud",
  ) ||
  statements.find(
    (node) =>
      node.type === "ExpressionStatement" &&
      node.expression.type === "AssignmentExpression" &&
      node.expression.left.type === "MemberExpression" &&
      node.expression.left.property.name === "textContent" &&
      node.expression.left.object.type === "CallExpression" &&
      node.expression.left.object.callee.name === "$" &&
      node.expression.left.object.arguments[0]?.value === "movement-mode",
  );
assert.ok(start && finish && start.start < finish.end);
// 只替代不存在于Node中的DOM存储；标签与洋流覆盖顺序完全执行实际main回调。
const renderActual = new Function(
  "environment",
  `const { $, surface, position, WORLD, boosting, waterMotion, jet, player,
      targetSpeed, current, mode, keys, touchBoost, t, message,
      movementHudState, renderMovementHud, movementHudElements } = environment;
   let movementLabel, movementFeedback;
   ${source.slice(start.start, finish.end)}
   return $("movement-mode").textContent;`,
);
function renderFrame({ locale = "zh-CN", ...overrides } = {}) {
  setLanguage(locale);
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, new HudElement());
    return nodes.get(id);
  };
  const environment = {
    $: node,
    surface: { mode: "ocean", airborne: false },
    position: { x: 0, y: -300, z: 0 },
    WORLD: { surfaceY: 0 },
    boosting: false,
    waterMotion: null,
    jet: false,
    player: { exhausted: false },
    targetSpeed: 12,
    current: null,
    mode: "playing",
    keys: new Set(overrides.boosting ? ["Space"] : []),
    touchBoost: false,
    t: (value) => t(value, [], locale),
    message,
    movementHudState,
    renderMovementHud,
    movementHudElements: {
      modeLabel: node("movement-mode"),
      boostButton: node("touch-boost"),
      keyHint: node("sprint-key-hint"),
      speedPanel: node("speed-panel"),
    },
    ...overrides,
  };
  const before = JSON.stringify({
    surface: environment.surface,
    player: environment.player,
    current: environment.current,
  });
  const label = renderActual(environment);
  assert.equal(
    JSON.stringify({
      surface: environment.surface,
      player: environment.player,
      current: environment.current,
    }),
    before,
    "Presentation must not mutate movement, physiology or current state",
  );
  return { label, nodes };
}
const render = (options) => renderFrame(options).label;
class HudElement {
  constructor(tag = "div") {
    this.tagName = tag;
    this.textContent = "";
    this.dataset = {};
    this.style = {};
    this.attributes = new Map();
    this.captured = new Set();
    this.released = [];
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith("data-")) this.dataset[name.slice(5)] = String(value);
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
  closest(selector) {
    return selector
      .split(",")
      .map((tag) => tag.trim())
      .includes(this.tagName)
      ? this
      : null;
  }
  hasPointerCapture(id) {
    return this.captured.has(id);
  }
  releasePointerCapture(id) {
    this.captured.delete(id);
    this.released.push(id);
  }
}
const elements = () => ({
  modeLabel: new HudElement(),
  boostButton: new HudElement(),
  keyHint: new HudElement(),
  speedPanel: new HudElement(),
});
const state = (overrides = {}) =>
  movementHudState({
    mode: "playing",
    boosting: false,
    requested: false,
    exhausted: false,
    jet: false,
    airborne: false,
    surfaceMode: "ocean",
    positionY: -300,
    surfaceY: 0,
    flightMode: null,
    slow: false,
    current: null,
    ...overrides,
  });
const namedCurrent = (against = false) => ({
  speed: 12,
  against,
  route: oceanCurrentRoutes("bermuda")[2],
});

for (const locale of ["zh-CN", "en"]) {
  const sprint = locale === "en" ? /Sprint/i : /冲刺/;
  const recovery = locale === "en" ? /Recover|Exhaust/i : /体力恢复/;
  test(`actual ${locale} movement HUD retains active Sprint in a named current`, () => {
    const label = render({ locale, boosting: true, current: namedCurrent() });
    assert.match(label, sprint, "A real active Sprint must remain visible");
    assert.match(label, locale === "en" ? /Current/i : /洋流/);
    if (locale === "en") assert.doesNotMatch(label, /[\u3400-\u9fff]/u);
  });
  test(`actual ${locale} movement HUD retains active Sprint while swimming against current`, () => {
    const label = render({
      locale,
      boosting: true,
      current: namedCurrent(true),
    });
    assert.match(label, sprint);
    assert.match(label, locale === "en" ? /Against current/i : /逆流/);
  });
  test(`actual ${locale} movement HUD explains stamina recovery instead of losing it under current text`, () => {
    const label = render({
      locale,
      player: { exhausted: true },
      keys: new Set(["Space"]),
      current: namedCurrent(),
    });
    assert.match(label, recovery);
    assert.doesNotMatch(label, sprint, "Held input is not an effective Sprint");
  });
  test(`actual ${locale} ordinary cruise and current feedback keep their existing meaning`, () => {
    assert.match(render({ locale }), locale === "en" ? /Cruis/i : /巡游/);
    assert.match(
      render({ locale, current: namedCurrent() }),
      locale === "en" ? /Current/i : /洋流/,
    );
    assert.match(render({ locale, boosting: true }), sprint);
    assert.match(
      render({ locale, targetSpeed: 5 }),
      locale === "en" ? /Slow/i : /慢游/,
    );
  });
  test(`actual ${locale} Sprint remains visible across all four real Bermuda lanes in either travel direction`, () => {
    for (const route of oceanCurrentRoutes("bermuda")) {
      for (const against of [false, true]) {
        const label = render({
          locale,
          boosting: true,
          current: { route, against, speed: 72 },
        });
        assert.match(label, sprint, `${route.id}, against=${against}`);
        assert.match(label, locale === "en" ? /current/i : /洋流|逆流/);
        if (locale === "en") assert.doesNotMatch(label, /[\u3400-\u9fff]/u);
      }
    }
  });

  test(`actual ${locale} main callback connects keyboard and touch Sprint to the same real adapter state`, () => {
    for (const input of [
      { keys: new Set(["Space"]), touchBoost: false },
      { keys: new Set(), touchBoost: true },
    ]) {
      const { label, nodes } = renderFrame({
        locale,
        boosting: true,
        current: namedCurrent(),
        ...input,
      });
      assert.match(label, sprint);
      assert.equal(nodes.get("touch-boost").dataset.state, "active");
      assert.equal(nodes.get("sprint-key-hint").dataset.state, "active");
      assert.equal(
        nodes.get("touch-boost").getAttribute("aria-pressed"),
        "true",
      );
    }
  });

  test(`actual ${locale} adapter updates touch and desktop feedback from effective Sprint`, () => {
    setLanguage(locale);
    const nodes = elements(),
      active = state({ boosting: true, requested: true });
    renderMovementHud(active, nodes);
    assert.equal(active.sprintState, "active");
    assert.equal(active.pressed, true);
    assert.equal(nodes.boostButton.dataset.state, "active");
    assert.equal(nodes.keyHint.dataset.state, "active");
    assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "true");
    assert.match(
      nodes.boostButton.textContent,
      locale === "en" ? /Sprint/i : /冲刺中/,
    );
    renderMovementHud(state(), nodes);
    assert.equal(nodes.boostButton.dataset.state, "idle");
    assert.equal(nodes.keyHint.dataset.state, "idle");
    assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "false");
    assert.match(
      nodes.boostButton.textContent,
      locale === "en" ? /Sprint/i : /^冲刺$/,
    );
  });

  test(`actual ${locale} exhausted input reports recovery instead of a successful Sprint`, () => {
    setLanguage(locale);
    const nodes = elements(),
      exhausted = state({ requested: true, exhausted: true });
    renderMovementHud(exhausted, nodes);
    assert.equal(exhausted.sprintState, "exhausted");
    assert.equal(nodes.boostButton.dataset.state, "exhausted");
    assert.equal(nodes.keyHint.dataset.state, "exhausted");
    assert.match(
      nodes.boostButton.textContent,
      locale === "en" ? /Recover/i : /恢复中/,
    );
    assert.match(nodes.modeLabel.textContent, recovery);
    assert.notEqual(nodes.boostButton.dataset.state, "active");
    renderMovementHud(state({ requested: true, boosting: false }), nodes);
    assert.equal(nodes.boostButton.dataset.state, "idle");
    assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "false");
  });

  test(`actual ${locale} pause/menu feedback releases stale input and reset preserves frozen movement text`, () => {
    setLanguage(locale);
    const nodes = elements();
    renderMovementHud(state({ boosting: true, requested: true }), nodes);
    const frozenLabel = nodes.modeLabel.textContent;
    resetMovementHud(nodes);
    assert.equal(nodes.modeLabel.textContent, frozenLabel);
    assert.equal(nodes.boostButton.dataset.state, "idle");
    assert.equal(nodes.keyHint.dataset.state, "idle");
    assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "false");
    for (const mode of ["paused", "menu", "won", "dead", "timeup"]) {
      const inactive = state({ mode, boosting: true, requested: true });
      renderMovementHud(inactive, nodes);
      assert.equal(inactive.sprintState, "idle", mode);
      assert.equal(inactive.pressed, false, mode);
      assert.equal(nodes.boostButton.dataset.state, "idle", mode);
      assert.equal(nodes.keyHint.dataset.state, "idle", mode);
    }
  });

  test(`actual ${locale} jet, airborne and cloud modes retain their labels without falsely activating Sprint`, () => {
    setLanguage(locale);
    for (const [overrides, expected] of [
      [{ jet: true }, locale === "en" ? /Jet/i : /喷射逃逸/],
      [
        { airborne: true },
        locale === "en" ? /Breach|Air|surface/i : /跃出水面/,
      ],
      [
        { surfaceMode: "aether", positionY: 20, flightMode: "sink" },
        locale === "en" ? /Sink|Descent|Descend/i : /慢速下坠/,
      ],
      [
        { surfaceMode: "aether", positionY: 20 },
        locale === "en" ? /Glid/i : /云间滑翔/,
      ],
    ]) {
      const view = state({ ...overrides, current: namedCurrent() });
      assert.match(t(view.label), expected);
      assert.match(t(view.label), locale === "en" ? /Current/i : /洋流/);
      assert.equal(view.sprintState, "idle");
      assert.equal(view.pressed, false);
    }
  });
}

test("the real adapter relocalizes an existing active state without changing semantic input or current data", () => {
  const current = namedCurrent(true),
    before = JSON.stringify(current),
    active = state({ boosting: true, requested: true, current }),
    nodes = elements();
  setLanguage("zh-CN");
  renderMovementHud(active, nodes);
  assert.match(nodes.modeLabel.textContent, /冲刺.*逆流/);
  setLanguage("en");
  renderMovementHud(active, nodes);
  assert.match(nodes.modeLabel.textContent, /Sprint.*Against current/i);
  assert.doesNotMatch(nodes.modeLabel.textContent, /[\u3400-\u9fff]/u);
  assert.equal(nodes.keyHint.dataset.state, "active");
  assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "true");
  assert.equal(JSON.stringify(current), before);
});

function actualWindowListener(type) {
  const statement = declarations.find(
    (node) =>
      node.type === "ExpressionStatement" &&
      node.expression.type === "CallExpression" &&
      node.expression.callee.type === "MemberExpression" &&
      node.expression.callee.object.name === "window" &&
      node.expression.callee.property.name === "addEventListener" &&
      node.expression.arguments[0]?.value === type,
  );
  assert.ok(statement, `Actual ${type} listener must exist`);
  const callback = statement.expression.arguments[1];
  return source.slice(callback.start, callback.end);
}

test("the actual Space callbacks respect focused controls and release keyboard Sprint", () => {
  const keys = new Set(),
    canvas = new HudElement("canvas"),
    environment = {
      keys,
      mode: "playing",
      regionLoading: false,
      guide: { isOpen: false },
      runRecords: { isOpen: false },
      $: (id) => {
        assert.equal(id, "overlay");
        return { hidden: true };
      },
      Element: HudElement,
    },
    runKeydown = new Function(
      "environment",
      "event",
      `const { keys, mode, regionLoading, guide, runRecords, $, Element } = environment;
       return (${actualWindowListener("keydown")})(event);`,
    ),
    runKeyup = new Function(
      "keys",
      "event",
      `return (${actualWindowListener("keyup")})(event);`,
    );
  for (const tag of ["button", "input", "select", "textarea"]) {
    let prevented = false;
    runKeydown(environment, {
      code: "Space",
      target: new HudElement(tag),
      preventDefault: () => (prevented = true),
    });
    assert.equal(keys.has("Space"), false, `${tag} retains native Space`);
    assert.equal(
      prevented,
      false,
      `${tag} retains native activation or typing`,
    );
  }
  let prevented = false;
  runKeydown(environment, {
    code: "Space",
    target: canvas,
    preventDefault: () => (prevented = true),
  });
  assert.equal(keys.has("Space"), true);
  assert.equal(prevented, true);
  runKeyup(keys, { code: "Space" });
  assert.equal(keys.has("Space"), false);
  runKeydown(
    { ...environment, mode: "paused" },
    { code: "Space", target: canvas, preventDefault() {} },
  );
  assert.equal(keys.has("Space"), false);
});

test("actual resetInput clears active keyboard/touch feedback and captured pointers without changing frozen motion text", () => {
  const reset = declarations.find(
    (node) =>
      node.type === "FunctionDeclaration" && node.id.name === "resetInput",
  );
  assert.ok(reset);
  const nodes = elements(),
    slow = new HudElement(),
    joystick = new HudElement(),
    pointer = { x: 0.6, y: -0.2 },
    active = state({
      requested: true,
      boosting: true,
      current: namedCurrent(),
    });
  joystick.firstElementChild = { style: { transform: "translate(10px,4px)" } };
  renderMovementHud(active, nodes);
  const frozen = nodes.modeLabel.textContent;
  joystick.captured.add(1);
  nodes.boostButton.captured.add(2);
  slow.captured.add(3);
  slow.setAttribute("aria-pressed", "true");
  let sowingCancellations = 0;
  const result = new Function(
    "environment",
    `const { ocean, keys, pointer, joystick, $, resetMovementHud, movementHudElements } = environment;
     let { touchBoost, touchSlow, movementFeedback, joystickId, boostPointerId, slowPointerId } = environment;
     ${source.slice(reset.start, reset.end)}
     resetInput();
     return { touchBoost, touchSlow, movementFeedback, joystickId, boostPointerId, slowPointerId,
       keys: [...keys] };`,
  )({
    ocean: { seedRun: { cancelSowing: () => sowingCancellations++ } },
    keys: new Set(["Space", "KeyW"]),
    pointer,
    joystick,
    touchBoost: true,
    touchSlow: true,
    movementFeedback: active,
    joystickId: 1,
    boostPointerId: 2,
    slowPointerId: 3,
    movementHudElements: nodes,
    resetMovementHud,
    $: (id) => {
      assert.ok(["touch-boost", "touch-slow"].includes(id));
      return id === "touch-boost" ? nodes.boostButton : slow;
    },
  });
  assert.equal(sowingCancellations, 1);
  assert.deepEqual(result.keys, []);
  assert.equal(result.touchBoost, false);
  assert.equal(result.touchSlow, false);
  assert.equal(result.movementFeedback.sprintState, "idle");
  assert.equal(result.movementFeedback.pressed, false);
  assert.deepEqual(pointer, { x: 0, y: 0 });
  for (const name of ["joystickId", "boostPointerId", "slowPointerId"])
    assert.equal(result[name], null);
  assert.deepEqual(joystick.released, [1]);
  assert.deepEqual(nodes.boostButton.released, [2]);
  assert.deepEqual(slow.released, [3]);
  assert.equal(slow.getAttribute("aria-pressed"), "false");
  assert.equal(nodes.boostButton.getAttribute("aria-pressed"), "false");
  assert.equal(nodes.boostButton.dataset.state, "idle");
  assert.equal(nodes.keyHint.dataset.state, "idle");
  assert.equal(nodes.modeLabel.textContent, frozen);
  assert.equal(joystick.firstElementChild.style.transform, "");
});

test.after(() => setLanguage("zh-CN"));
