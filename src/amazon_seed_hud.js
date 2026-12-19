import { SEED_RUN_RULES } from "./amazon_seed_run.js";
import { WORLD } from "./world_config.js";
import { getLanguage, t } from "./i18n.js";

const ACTIVE_PHASES = new Set(["travel", "plant", "dropped", "complete"]);
const finitePoint = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);

/** 只读取当前任务事实；坐标、提示和进度条都不能授权拾取或播种。 */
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
    ),
    complete = state.phase === "complete" && planted === SEED_RUN_RULES.beds;
  if (state.phase === "complete" && !complete) return null;
  if (!complete && planted === SEED_RUN_RULES.beds) return null;
  if (complete)
    return {
      phase: state.phase,
      step: "complete",
      complete: true,
      arrived: false,
      planted,
      carried: 0,
      loose: 0,
      horizontalDistance: null,
      targetDepth: null,
      depthDelta: null,
      summary: "",
      route: "",
      target: t("播种任务完成 · 2/2", [], locale),
      distance: "",
      depth: "",
      instruction: t("可继续成长、挑战领主", [], locale),
      timing: {
        visible: false,
        tone: "none",
        ready: false,
        progress: 100,
        label: "",
        title: "",
      },
    };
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
    targetDepth = known ? Math.max(0, Math.round(-target.y * scale)) : null,
    depthDelta = known ? Math.round((position.y - target.y) * scale) : null,
    hold = Number.isFinite(state.hold) ? Math.max(0, state.hold) : 0,
    nearFirst = step === "first-bed" && run.nearBed === true,
    nearFinal = step === "final-eddy" && run.nearBed === true,
    arrived = nearFirst || nearFinal,
    bend =
      step === "final-eddy" && known && !arrived
        ? run.bendHint?.(position)
        : "",
    steady = hold >= SEED_RUN_RULES.steadySeconds,
    ready = nearFinal && steady && run.calm === true,
    retry = nearFinal && hold === 0 && state.retryFlash > 0;
  const names = {
    inlet: "① 冲开积叶进水口",
    "first-bed": "① 第一粒 · 第一处泥床",
    "final-eddy": "② 最后一粒 · 回流泥床",
    lost: "拾回掉落的种子",
  };
  let instruction;
  if (step === "inlet" || step === "lost") instruction = run.hint(position);
  else if (bend) instruction = bend;
  else if (!arrived) instruction = "尚未进入可播种区域 · 靠近泥床并对齐深度";
  else instruction = "已到可播种位置";
  const timingLabel = nearFirst
    ? "按住缓游（K）· 满格自动播下第一粒"
    : ready
      ? "绿色水纹亮起 · 现在松开缓游（K）播种"
      : retry
        ? "种子仍在 · 重新按住缓游，等绿环松手"
        : steady
          ? "已稳住 · 持续按住缓游，等待绿环"
          : "按住缓游（K）稳住种子";
  const progress = Math.min(
    100,
    Math.floor(
      (100 * hold) /
        (nearFirst ? SEED_RUN_RULES.slowSeconds : SEED_RUN_RULES.steadySeconds),
    ),
  );
  return {
    phase: state.phase,
    step,
    complete: false,
    arrived,
    planted,
    carried,
    loose,
    horizontalDistance,
    targetDepth,
    depthDelta,
    summary: dropped
      ? t(
          "携带 {0} 粒 · 掉落 {1} 粒 · 已播 {2}/2",
          [carried, loose, planted],
          locale,
        )
      : t("携带 {0} 粒 · 已播 {1}/2", [carried, planted], locale),
    route: bend ? "" : t("冲开叶塞 → 按住播① → 等绿播②", [], locale),
    target: t(names[step], [], locale),
    distance: bend
      ? t("距②水平 {0}m", [horizontalDistance], locale)
      : known
        ? t(
            "水平 {0}m · 目标深度 {1}m",
            [horizontalDistance, targetDepth],
            locale,
          )
        : t("等待目的地信息", [], locale),
    depth: arrived
      ? t("已进入泥床范围", [], locale)
      : !known || bend
        ? ""
        : depthDelta > 0
          ? t("标记还在下方 {0}m", [depthDelta], locale)
          : depthDelta < 0
            ? t("标记还在上方 {0}m", [-depthDelta], locale)
            : t("深度已对齐 · 游近当前标记", [], locale),
    instruction: t(instruction, [], locale),
    timing: {
      visible: arrived,
      tone: nearFirst
        ? "hold"
        : !nearFinal
          ? "away"
          : ready
            ? "ready"
            : retry
              ? "retry"
              : steady
                ? "waiting"
                : "hold",
      ready,
      progress,
      label: t(timingLabel, [], locale),
      title: t(nearFirst ? "第一粒播种进度" : "稳种进度", [], locale),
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
    route = field("small", "route"),
    target = field("strong", "target"),
    distance = field("span", "distance"),
    depth = field("span", "depth"),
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
  const hide = (node, value) => {
    if (node.hidden !== value) node.hidden = value;
  };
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
      complete: false,
      arrived: false,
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
      for (const name of [
        "phase",
        "step",
        "carried",
        "planted",
        "loose",
        "complete",
        "arrived",
      ])
        attr(root, `data-${name}`, view[name]);
      attr(root, "data-timing", view.timing.tone);
      attr(root, "data-ready", view.timing.ready);
      text(summary, view.summary);
      hide(summary, !view.summary);
      text(route, view.route);
      hide(route, !view.route);
      text(target, view.target);
      text(distance, view.distance);
      hide(distance, !view.distance);
      text(depth, view.depth);
      hide(depth, !view.depth);
      text(action, view.instruction);
      if (timing.hidden === view.timing.visible)
        timing.hidden = !view.timing.visible;
      text(timingLabel, view.timing.label);
      attr(meter, "aria-label", view.timing.title);
      attr(meter, "aria-valuenow", view.timing.progress);
      if (lastProgress !== view.timing.progress) {
        fill.style.width = `${view.timing.progress}%`;
        lastProgress = view.timing.progress;
      }
      return view;
    },
  };
}
