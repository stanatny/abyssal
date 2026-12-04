import { getLanguage, t } from "./i18n.js";
import { AMAZON_STALKER, stalkerStaggered } from "./amazon_stalker_rules.js";

const finitePoint = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);
const seconds = (value) => (Math.ceil(Math.max(0, value) * 10) / 10).toFixed(1);

/** 只读取实际追猎与遮蔽结果；卡片不推进计时，也不替角色判定隐蔽。 */
export function amazonStalkerHudPresentation(
  stalker,
  player,
  position,
  locale = getLanguage(),
  observation = null,
) {
  // 兼容保留的单元素容器；提示只读取唯一实际个体，不产生计数或区域身份。
  if (Array.isArray(stalker?.actors)) stalker = stalker.actors[0];
  const state = stalker?.state;
  if (!state || player?.dead || player?.won || player?.timedOut) return null;
  const location = stalker.mesh?.position || stalker.entry?.mesh?.position;
  const distance =
    finitePoint(location) && finitePoint(position)
      ? Math.hypot(
          location.x - position.x,
          location.y - position.y,
          location.z - position.z,
        )
      : Infinity;
  const staggered = !state.safe && stalkerStaggered(state);
  if (!state.discovered && !staggered && !observation) return null;
  if (
    state.phase === "roam" &&
    !observation &&
    !staggered &&
    distance > AMAZON_STALKER.sightRange + AMAZON_STALKER.length
  )
    return null;
  const phase = state.safe
    ? "safe"
    : staggered
      ? "stagger"
      : observation && !observation.live && !state.concealed
        ? "last_known"
        : state.phase;
  const concealed = !state.safe && state.concealed === true;
  const outpaced = state.searchReason === "outpaced" && state.escapeFrom;
  const coverAvailable = concealed || stalker.coverAvailable === true;
  const phaseNames = {
    safe: "浅滩安全",
    roam: "游荡中",
    chase: "追击中",
    search: "搜寻中",
    stagger: "被击退",
    last_known: "失去踪迹",
  };
  const instruction = state.safe
    ? "已进入浅滩 · 它不会进入安全区"
    : staggered
      ? "趁停顿拉开距离，或藏入密集水草"
      : concealed
        ? "已隐蔽 · 保持缓游，等它离开"
        : phase === "last_known"
          ? "按住冲刺逃离，或藏入高密水草后按住缓游（K）"
          : state.phase === "search"
            ? outpaced
              ? "已拉开距离 · 它在搜索最后位置，继续远离"
              : "搜索中 · 避开视线，藏入高密水草后按住缓游（K）"
            : outpaced
              ? "追猎已结束 · 它正在离开，别重新靠近"
              : "按住冲刺逃离，或藏入高密水草后按住缓游（K）";
  const cover = state.safe
    ? "无敌威胁不会进入浅滩"
    : concealed
      ? "真实水草遮蔽 · 已隐蔽"
      : coverAvailable
        ? "已进入水草 · 减速至缓游才能隐蔽"
        : "未被水草完整遮蔽";
  const immuneRemaining = Math.max(0, state.immuneUntil - state.clock);
  const locationText =
    !observation || state.safe
      ? ""
      : !observation.live
        ? t("最后位置 · {0}秒前", [Math.floor(observation.age)], locale)
        : t(
            observation.source === "pursuit"
              ? "追击方位 · {0} · {1} · {2}m"
              : observation.source === "sonar"
                ? "声呐定位 · {0} · {1} · {2}m"
                : "当前目击 · {0} · {1} · {2}m",
            [
              t(observation.direction, [], locale),
              t(observation.elevation, [], locale),
              Math.round(observation.distance),
            ],
            locale,
          );
  return {
    phase,
    location: locationText,
    observationSource: observation?.source || "",
    concealed,
    coverAvailable,
    name: t("{0} · 不死追猎者", [t(AMAZON_STALKER.label, [], locale)], locale),
    status: t(
      phaseNames[phase] || phaseNames.roam,
      [seconds(state.staggerUntil - state.clock)],
      locale,
    ),
    instruction: t(instruction, [], locale),
    cover: t(cover, [], locale),
    resistance: staggered
      ? t(
          "停顿 {0}s · 抗击退 {1}s",
          [seconds(state.staggerUntil - state.clock), seconds(immuneRemaining)],
          locale,
        )
      : immuneRemaining > 0 && !state.safe
        ? t("暂时抗击退 · {0}s", [seconds(immuneRemaining)], locale)
        : t("无敌 · 爆炸只能暂时击退", [], locale),
  };
}

/** 复用原战斗提示列；不覆盖任务卡，不启动输入监听或额外动画循环。 */
export function createAmazonStalkerHud(container) {
  const host = container.querySelector?.("#combat-status") || container;
  const root = document.createElement("section");
  root.id = "amazon-stalker-hud";
  root.hidden = true;
  const field = (tag, className, parent = root) => {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  };
  const heading = field("div", "stalker-hud-heading");
  const name = field("strong", "stalker-hud-name", heading);
  const status = field("b", "stalker-hud-phase", heading);
  const bearing = field("span", "stalker-hud-bearing");
  const instruction = field("span", "stalker-hud-action");
  const cover = field("span", "stalker-hud-cover");
  const resistance = field("small", "stalker-hud-resistance");
  root.setAttribute("role", "group");
  // 只有阶段文字播报；倒计时不进入实时区，避免每帧排队朗读整张卡。
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const prior = host.firstChild;
  if (prior) host.insertBefore(root, prior);
  else host.append(root);
  const attributes = new Map();
  const attr = (key, value) => {
    value = String(value);
    if (attributes.get(key) === value) return;
    attributes.set(key, value);
    root.setAttribute(key, value);
  };
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  const reset = () => {
    root.hidden = true;
    attr("data-phase", "");
    attr("data-concealed", false);
    attr("data-cover", false);
    attr("data-observation-source", "");
    bearing.hidden = true;
  };
  reset();
  return {
    root,
    reset,
    dispose() {
      reset();
      root.remove();
    },
    update(stalker, player, position, observation = null) {
      const view = amazonStalkerHudPresentation(
        stalker,
        player,
        position,
        getLanguage(),
        observation,
      );
      if (!view) {
        if (!root.hidden) reset();
        return null;
      }
      root.hidden = false;
      attr("aria-label", t("不死追猎状态"));
      attr("data-phase", view.phase);
      attr("data-concealed", view.concealed);
      attr("data-cover", view.coverAvailable);
      attr("data-observation-source", view.observationSource);
      bearing.hidden = !view.location;
      text(bearing, view.location);
      text(name, view.name);
      text(status, view.status);
      text(instruction, view.instruction);
      text(cover, view.cover);
      text(resistance, view.resistance);
      return view;
    },
  };
}
