import { SEED_RUN_RULES } from "./amazon_seed_run.js";
import { WORLD } from "./world_config.js";
import { getLanguage, t } from "./i18n.js";

const ACTIVE_PHASES = new Set(["travel", "plant", "dropped"]);
const finitePoint = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);

/** 只读取当前任务事实；提示、颜色和进度条不参与拾取或播种判定。 */
export function amazonSeedHudPresentation(
  run,
  position,
  world = WORLD,
  locale = getLanguage(),
) {
  const state = run?.state;
  if (!state || !ACTIVE_PHASES.has(state.phase)) return null;
  const planted = Math.max(
    0,
    Math.min(SEED_RUN_RULES.beds, state.planted || 0),
  );
  if (planted === SEED_RUN_RULES.beds) return null;
  const dropped = state.phase === "dropped",
    remaining = SEED_RUN_RULES.beds - planted,
    carried = dropped ? 0 : remaining,
    loose = dropped ? remaining : 0,
    step = dropped
      ? "lost"
      : state.phase === "travel" || !state.plugCleared
        ? "inlet"
        : planted === 0
          ? "first-bed"
          : "final-eddy",
    target = run.target,
    scale =
      Number.isFinite(world?.displayDepthScale) && world.displayDepthScale > 0
        ? world.displayDepthScale
        : WORLD.displayDepthScale,
    known = finitePoint(position) && finitePoint(target),
    horizontalDistance = known
      ? Math.round(
          Math.hypot(target.x - position.x, target.z - position.z) * scale,
        )
      : null,
    targetDepth = known ? Math.max(0, Math.round(-target.y * scale)) : null;
  const names = {
    inlet: "① 积叶进水口",
    "first-bed": "① 第一处泥床",
    "final-eddy": "② 最后一粒 · 回流泥床",
    lost: "拾回掉落的种子",
  };
  const hold = Number.isFinite(state.hold) ? Math.max(0, state.hold) : 0,
    nearFinal = step === "final-eddy" && run.nearBed === true,
    steady = hold >= SEED_RUN_RULES.steadySeconds,
    ready = nearFinal && steady && run.calm === true,
    tone =
      step !== "final-eddy"
        ? "none"
        : !nearFinal
          ? "away"
          : ready
            ? "ready"
            : steady
              ? "waiting"
              : "hold",
    timingLabel = ready
      ? "绿色水纹亮起 · 现在松开缓游（K）播种"
      : steady
        ? "已稳住 · 持续按住缓游，等待绿环"
        : "按住缓游（K）稳住种子";
  return {
    phase: state.phase,
    step,
    planted,
    carried,
    loose,
    horizontalDistance,
    targetDepth,
    summary: dropped
      ? t(
          "携带 {0} 粒 · 掉落 {1} 粒 · 已播 {2}/2",
          [carried, loose, planted],
          locale,
        )
      : t("携带 {0} 粒 · 已播 {1}/2", [carried, planted], locale),
    target: t(names[step], [], locale),
    distance: known
      ? t(
          "水平 {0}m · 目标深度 {1}m",
          [horizontalDistance, targetDepth],
          locale,
        )
      : t("等待目的地信息", [], locale),
    instruction: t(run.hint(position), [], locale),
    timing: {
      visible: nearFinal,
      tone,
      ready,
      progress: steady
        ? 100
        : Math.floor((100 * hold) / SEED_RUN_RULES.steadySeconds),
      label: t(timingLabel, [], locale),
    },
  };
}

/** 原任务栏内的只读状态卡；不创建定时器、监听输入或持有玩法计时。 */
export function createAmazonSeedHud(container) {
  const host = container.querySelector?.(".mission") || container,
    root = document.createElement("section");
  root.id = "amazon-seed-hud";
  root.hidden = true;
  const field = (tag, name, parent = root) => {
    const node = document.createElement(tag);
    node.className = `seed-hud-${name}`;
    parent.append(node);
    return node;
  };
  const summary = field("small", "summary"),
    target = field("strong", "target"),
    distance = field("span", "distance"),
    action = field("span", "action"),
    timing = field("div", "timing"),
    timingLabel = field("span", "timing-label", timing),
    meter = field("div", "meter", timing),
    fill = field("i", "fill", meter);
  timing.hidden = true;
  timing.setAttribute("role", "status");
  timing.setAttribute("aria-live", "polite");
  timing.setAttribute("aria-atomic", "true");
  meter.setAttribute("role", "progressbar");
  meter.setAttribute("aria-valuemin", "0");
  meter.setAttribute("aria-valuemax", "100");
  const growth = host.querySelector?.(".growth-track");
  if (growth) host.insertBefore(root, growth);
  else host.append(root);
  const attributes = new Map();
  let lastProgress;
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  const attr = (node, name, value) => {
    let previous = attributes.get(node);
    if (!previous) attributes.set(node, (previous = new Map()));
    value = String(value);
    if (previous.get(name) === value) return;
    previous.set(name, value);
    node.setAttribute(name, value);
  };
  function reset() {
    if (!root.hidden) root.hidden = true;
    if (!timing.hidden) timing.hidden = true;
    for (const [name, value] of Object.entries({
      phase: "",
      step: "",
      carried: 0,
      planted: 0,
      loose: 0,
      timing: "none",
      ready: false,
    }))
      attr(root, `data-${name}`, value);
  }
  reset();
  return {
    root,
    reset,
    update(run, position, world) {
      const view = amazonSeedHudPresentation(run, position, world);
      if (!view) {
        if (!root.hidden) reset();
        return null;
      }
      if (root.hidden) root.hidden = false;
      attr(root, "aria-label", t("洪林播种进度"));
      for (const name of ["phase", "step", "carried", "planted", "loose"])
        attr(root, `data-${name}`, view[name]);
      attr(root, "data-timing", view.timing.tone);
      attr(root, "data-ready", view.timing.ready);
      text(summary, view.summary);
      text(target, view.target);
      text(distance, view.distance);
      text(action, view.instruction);
      if (timing.hidden === view.timing.visible)
        timing.hidden = !view.timing.visible;
      text(timingLabel, view.timing.label);
      attr(meter, "aria-label", t("稳种进度"));
      attr(meter, "aria-valuenow", view.timing.progress);
      if (lastProgress !== view.timing.progress) {
        fill.style.width = `${view.timing.progress}%`;
        lastProgress = view.timing.progress;
      }
      return view;
    },
  };
}
