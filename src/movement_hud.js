import { message, t } from "./i18n.js";

/** 运动状态来自已结算的体力结果；洋流说明不能覆盖真实冲刺或恢复状态。 */
export function movementHudState({
  mode = "playing",
  boosting = false,
  requested = false,
  exhausted = false,
  jet = false,
  airborne = false,
  surfaceMode = "ocean",
  positionY = -1,
  surfaceY = 0,
  flightMode,
  slow = false,
  current,
} = {}) {
  const label =
    surfaceMode === "aether" && positionY > surfaceY
      ? boosting
        ? "凌云冲刺"
        : flightMode === "sink"
          ? "慢速下坠"
          : "云间滑翔"
      : airborne
        ? "跃出水面"
        : jet
          ? "喷射逃逸"
          : boosting
            ? "冲刺"
            : exhausted
              ? "体力恢复中"
              : slow
                ? "慢游"
                : "巡游";
  let currentLabel = null;
  if (current?.route && current.speed > 3)
    currentLabel = current.route.name
      ? current.against
        ? message`逆流受阻 · ${current.route.name}`
        : message`洋流 · ${current.route.name}`
      : current.against
        ? current.route.inbound
          ? "逆流受阻 → 浅海"
          : "逆流受阻 → 外海"
        : current.route.inbound
          ? "洋流 → 浅海"
          : "洋流 → 外海";
  const activeMode = mode === "playing" || mode === "epilogue";
  const sprintState =
    activeMode && boosting
      ? "active"
      : activeMode && requested && exhausted && !jet && !airborne
        ? "exhausted"
        : "idle";
  return {
    label: currentLabel
      ? boosting ||
        exhausted ||
        jet ||
        airborne ||
        (surfaceMode === "aether" && positionY > surfaceY)
        ? message`${label} · ${currentLabel}`
        : currentLabel
      : label,
    currentLabel,
    sprintState,
    pressed: sprintState === "active",
  };
}

const attribute = (node, key, value) => {
  if (node && node.getAttribute(key) !== value) node.setAttribute(key, value);
};
const text = (node, value) => {
  if (node && node.textContent !== value) node.textContent = value;
};

/** 键盘提示和触控按钮共享实际状态，避免原生:active在捕获触点后失效。 */
export function renderMovementHud(
  view,
  { modeLabel, boostButton, keyHint, speedPanel } = {},
) {
  const state = view.sprintState || "idle";
  if (view.label !== undefined) text(modeLabel, t(view.label));
  for (const node of [boostButton, keyHint, speedPanel])
    attribute(node, "data-state", state);
  attribute(boostButton, "aria-pressed", String(view.pressed === true));
  const label =
    state === "active" ? "冲刺中" : state === "exhausted" ? "恢复中" : "冲刺";
  const title =
    state === "active"
      ? "正在冲刺"
      : state === "exhausted"
        ? "体力恢复后可冲刺"
        : "按住空格或冲刺按钮";
  text(boostButton, t(label));
  attribute(boostButton, "title", t(title));
  attribute(boostButton, "aria-label", t(label));
  attribute(keyHint, "title", t(title));
}

/** 暂停、失焦与新局释放旧按下反馈，速度文字保留当前冻结画面。 */
export function resetMovementHud(elements) {
  renderMovementHud({ sprintState: "idle", pressed: false }, elements);
}
