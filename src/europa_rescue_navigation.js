import { t } from "./i18n.js";
import { WORLD } from "./world_config.js";
import { EUROPA_EVACUATION_RULES } from "./europa_rescue_config.js";

const point = (value) =>
  Array.isArray(value) ? { x: value[0], y: value[1], z: value[2] } : value;
const finitePoint = (value) => {
  const p = point(value);
  return p && [p.x, p.y, p.z].every(Number.isFinite);
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
const directions = [
  "前方",
  "右前方",
  "右侧",
  "右后方",
  "后方",
  "左后方",
  "左侧",
  "左前方",
];

function bearingIndex(relative) {
  return relative === null
    ? -1
    : (Math.round(relative / (Math.PI / 4)) + 8) % 8;
}

/** 护航航向仍然指向救生舱或下一站。来袭方向另按玩家的朝向和高度计算。 */
function incomingText(threat, origin, heading, total) {
  const p = point(threat.position),
    dx = p.x - origin.x,
    dz = p.z - origin.z,
    dy = p.y - origin.y,
    index =
      Math.hypot(dx, dz) > 0.1
        ? bearingIndex(Math.atan2(dx, -dz) - heading)
        : -1,
    direction = index < 0 ? "" : `${t(directions[index])} / `,
    level = t(Math.abs(dy) <= 3 ? "同层" : dy > 0 ? "上方" : "下方"),
    source =
      threat.index > 0
        ? t("伏击 {0}/{1}", [threat.index, total])
        : t("周边猎手"),
    phase =
      threat.phase === "warning"
        ? t("锁定剩余 {0}秒", [Math.ceil(threat.warningRemaining)])
        : t("来袭");
  return `${source} · ${direction}${level} · ${phase}`;
}

/** 雷达与护航面板共用同一显示米制和相对方位，不能各自指向不同目标。 */
export function europaRescueNavigationPresentation(
  navigation,
  { position, forward, world = WORLD, fallbackHeading = 0 } = {},
) {
  if (
    !navigation?.active ||
    !finitePoint(navigation.target) ||
    !finitePoint(position)
  )
    return null;
  const target = point(navigation.target),
    origin = point(position),
    scale = Number.isFinite(world.displayDepthScale)
      ? world.displayDepthScale
      : 4,
    dx = target.x - origin.x,
    dz = target.z - origin.z,
    horizontal = Math.hypot(dx, dz),
    heading =
      Math.hypot(forward?.x || 0, forward?.z || 0) > 1e-6
        ? Math.atan2(forward.x, -forward.z)
        : fallbackHeading,
    bearing = horizontal > 0.1 ? Math.atan2(dx, -dz) : null,
    relative =
      bearing === null
        ? null
        : Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading)),
    index = bearingIndex(relative),
    arrow = index < 0 ? "●" : arrows[index],
    direction = t(index < 0 ? "同一水平位置" : directions[index]),
    horizontalDistance = Math.round(horizontal * scale),
    dy = target.y - origin.y,
    vertical =
      Math.abs(dy) <= 3
        ? t("目标与您同层")
        : t(dy > 0 ? "上浮 {0}m" : "下潜 {0}m", [
            Math.round(Math.abs(dy) * scale),
          ]),
    targetName = t(navigation.targetName || "撤离航路下一站"),
    pod = point(navigation.podPosition),
    rawPodDistance = Number.isFinite(navigation.podDistance)
      ? Math.max(0, navigation.podDistance)
      : finitePoint(pod)
        ? Math.hypot(pod.x - origin.x, pod.y - origin.y, pod.z - origin.z)
        : 0,
    podDistance = Math.round(rawPodDistance * scale),
    stopDistance = Math.round(
      (navigation.escortStopDistance || EUROPA_EVACUATION_RULES.escortRadius) *
        scale,
    ),
    departing = navigation.stage === "departing",
    rawProgress =
      departing && Number.isFinite(navigation.departureProgress)
        ? navigation.departureProgress
        : navigation.routeProgress || 0,
    rawRemainingDistance =
      departing && Number.isFinite(navigation.departureRemainingDistance)
        ? navigation.departureRemainingDistance
        : navigation.remainingDistance || 0,
    progress = Math.floor(clamp(rawProgress, 0, 1) * 100),
    remainingDistance = Math.round(Math.max(0, rawRemainingDistance) * scale),
    progressLabel = t(departing ? "出舱进度" : "撤离航程"),
    progressText = t(
      departing ? "出舱进度 {0}% · 剩余 {1}m" : "撤离航程 {0}% · 剩余 {1}m",
      [progress, remainingDistance],
    ),
    integrity = Math.round(clamp(navigation.integrity ?? 100, 0, 100)),
    encounter = navigation.encounter,
    encounterPhase = encounter?.phase || "pending",
    ambientCount = Math.max(0, encounter?.ambientCount || 0);
  let encounterText = "";
  const incoming =
    navigation.stage === "evacuating" && encounter?.threats?.length > 0;
  if (incoming) {
    encounterText = encounter.threats
      .map((threat) => incomingText(threat, origin, heading, encounter.total))
      .join("\n");
  } else if (navigation.stage === "evacuating" && encounter?.total > 0) {
    const number = Math.max(1, encounter.index || 1),
      total = encounter.total;
    encounterText = t(
      encounterPhase === "pending"
        ? ambientCount > 0
          ? "前方巡逻 {0}/{1}"
          : "前方巡逻 {0}/{1} · 当前无来袭威胁"
        : encounterPhase === "warning"
          ? "伏击 {0}/{1} · 猎手正在锁定救生舱"
          : encounterPhase === "active"
            ? "伏击 {0}/{1} · 来袭猎手 {2}"
            : encounterPhase === "repelled"
              ? "伏击 {0}/{1} · 猎手已被驱退"
              : encounterPhase === "cleared"
                ? "伏击 {0}/{1} · 已摆脱追击"
                : "伏击 {0}/{1} · 接近危险水域",
      [number, total, encounter.threatCount || 0],
    );
  }
  if (!incoming && navigation.stage === "evacuating" && ambientCount > 0)
    encounterText = [encounterText, t("周边来袭猎手 {0}", [ambientCount])]
      .filter(Boolean)
      .join(" · ");
  const waiting = navigation.pausedForEscort || navigation.waitingForEscort,
    stage = navigation.stage,
    stageText = t(
      stage === "failed"
        ? "船员营救失败"
        : stage === "rescued"
          ? "船员已安全接应"
          : stage === "departing"
            ? "救生舱自动出舱"
            : navigation.repairHold
              ? "停靠维修站"
              : waiting || stage === "waiting"
                ? "救生舱等待护航"
                : "固定航路撤离",
    ),
    action = t(
      stage === "failed"
        ? "本局营救已失败，请重新开始"
        : stage === "rescued"
          ? "船员已安全撤离 · 继续完成远征目标"
          : navigation.blocked
            ? "请让出救生舱前方航道 · 在侧面护航"
            : navigation.repairHold
              ? "靠近维修站 · 自动修复救生舱"
              : navigation.pausedForEscort
                ? "距离超过 {0}m · 返回救生舱旁继续护航"
                : stage === "departing"
                  ? "前往船外青色会合点 · 等待救生舱出舱"
                  : stage === "waiting"
                    ? "靠近船外会合圈 · 随救生舱一起出发"
                    : stage === "evacuating" && ambientCount > 0
                      ? "按住冲刺，用前端迎头拦截来袭者"
                      : stage === "evacuating" &&
                          Number.isFinite(navigation.remainingDistance) &&
                          navigation.remainingDistance < 0.1
                        ? "已抵达撤离接应站 · 靠近救生舱完成接应"
                        : stage === "evacuating" &&
                            ["warning", "active"].includes(encounterPhase) &&
                            encounter?.total
                          ? "按住冲刺，用前端迎头拦截来袭者"
                          : "沿固定航路保护救生舱 · 留意前方伏击",
      [stopDistance],
    );
  return {
    target,
    targetName,
    heading,
    bearing,
    relativeBearing: relative,
    arrow,
    direction,
    horizontalDistance,
    vertical,
    horizontalLabel: `${arrow} ${targetName} · ${horizontalDistance}m`,
    directionLabel: t("{0} · 水平 {1}m · {2}", [
      direction,
      horizontalDistance,
      vertical,
    ]),
    stageText,
    integrity,
    podDistance,
    progress,
    progressLabel,
    progressText,
    remainingDistance,
    stopDistance,
    destinationName: t(navigation.destinationName || "撤离接应站"),
    encounterText: ["failed", "rescued"].includes(stage) ? "" : encounterText,
    encounterPhase,
    action,
  };
}

/** 图形外形也编码作用；不能仅用相同颜色圆点代表会合、维修、舱体和终点。 */
export function europaRescueMarkerPath(role) {
  switch (role) {
    case "pod":
      return "M -3 -1.8 L 2 -1.8 L 3 0 L 2 1.8 L -3 1.8 Z";
    case "repair":
      return "M -1 -3 H 1 V -1 H 3 V 1 H 1 V 3 H -1 V 1 H -3 V -1 H -1 Z";
    case "destination":
      return "M 0 -3.5 L 3.5 0 L 0 3.5 L -3.5 0 Z";
    case "ambush":
      return "M 0 -3.5 L 3.5 2.8 L -3.5 2.8 Z";
    default:
      return "M -3 0 A 3 3 0 1 0 3 0 A 3 3 0 1 0 -3 0 Z";
  }
}

/** 不创建计时器、不拦截输入；主循环将实际导航快照送到原任务栏中。 */
export function createEuropaRescueNavigation(parent) {
  const host = parent.querySelector?.(".mission") || parent,
    root = document.createElement("section");
  root.id = "europa-rescue-navigation";
  root.hidden = true;
  root.setAttribute("aria-label", t("船员撤离导航"));
  const field = (tag, name) => {
    const node = document.createElement(tag);
    node.className = `rescue-nav-${name}`;
    root.append(node);
    return node;
  };
  const stage = field("small", "stage"),
    target = field("strong", "target"),
    direction = field("span", "direction"),
    destination = field("small", "destination"),
    progress = field("span", "progress"),
    track = field("div", "track"),
    bar = document.createElement("i"),
    pod = field("span", "pod"),
    encounter = field("span", "encounter"),
    action = field("small", "action");
  track.append(bar);
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", t("撤离航程"));
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  encounter.setAttribute("role", "status");
  host.append(root);
  let heading = 0;
  const write = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  return {
    root,
    update(snapshot, context) {
      const view = europaRescueNavigationPresentation(snapshot, {
        ...context,
        fallbackHeading: heading,
      });
      root.hidden =
        !view ||
        ["docked", "idle", "defend", "boarding"].includes(snapshot.stage);
      if (root.hidden) return;
      heading = view.heading;
      root.dataset.stage = snapshot.stage;
      root.dataset.encounter = view.encounterPhase;
      root.dataset.danger = String(view.integrity <= 40);
      write(stage, view.stageText);
      write(target, `${view.arrow} ${view.targetName}`);
      write(direction, view.directionLabel);
      write(destination, t("最终目的地：{0}", [view.destinationName]));
      write(progress, view.progressText);
      bar.style.width = `${view.progress}%`;
      track.setAttribute("aria-label", view.progressLabel);
      track.setAttribute("aria-valuenow", String(view.progress));
      write(
        pod,
        t("救生舱 {0}% · 间距 {1}m", [view.integrity, view.podDistance]),
      );
      write(encounter, view.encounterText);
      encounter.hidden = !view.encounterText;
      write(action, view.action);
    },
    hide() {
      root.hidden = true;
      heading = 0;
    },
    dispose() {
      root.remove();
    },
  };
}
