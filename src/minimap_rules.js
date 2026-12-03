import { tr } from "./i18n.js";
import { WORLD } from "./world_config.js";

const TAU = Math.PI * 2;
const MAP_PADDING = 9;
const MAP_SIZE = 100;
const COMPASS_POINTS = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];

/** 范围圈与水平坐标共用米制，避免海域长宽不同时缩放失配。 */
export function projectMinimapRadius(radius, world = WORLD) {
  return (
    Math.max(0, finite(radius)) *
    ((MAP_SIZE - MAP_PADDING * 2) /
      Math.max(world.maxX - world.minX, world.maxZ - world.minZ))
  );
}

/**
 * 将世界水平坐标等比例投影到固定北向的100×100地图，越界位置贴在实际边界。
 * @param {{x:number,z:number}} position 世界位置；-Z为北，+X为东。
 * @returns {{x:number,y:number}} 地图坐标，不改变输入。
 */
export function projectMinimapPosition(position, world = WORLD) {
  const width = world.maxX - world.minX;
  const depth = world.maxZ - world.minZ;
  const scale = (MAP_SIZE - MAP_PADDING * 2) / Math.max(width, depth);
  const centerX = (world.minX + world.maxX) / 2;
  const centerZ = (world.minZ + world.maxZ) / 2;
  return {
    x:
      50 +
      (clamp(finite(position?.x, centerX), world.minX, world.maxX) - centerX) *
        scale,
    y:
      50 +
      (clamp(finite(position?.z, centerZ), world.minZ, world.maxZ) - centerZ) *
        scale,
  };
}

/**
 * 计算地图航向及返航提示；角度从北向顺时针，距离遵循游戏的显示米制。
 * @param {object} context 当前坐标、前向、出生点和垂直游动时沿用的航向。
 * @returns {object} 玩家/出生点投影、角度、水平距离和上浮或下潜提示。
 */
export function getMinimapState({
  position,
  forward,
  spawn,
  travelBearing,
  fallbackHeading = 0,
  world = WORLD,
}) {
  const player = readPoint(position);
  const home = readPoint(spawn);
  const headingLength = Math.hypot(finite(forward?.x), finite(forward?.z));
  const heading =
    headingLength > 1e-6
      ? normalizeAngle(Math.atan2(forward.x, -forward.z))
      : normalizeAngle(finite(fallbackHeading));
  const travelling = travelBearing !== undefined;
  const dx = travelling ? finite(travelBearing?.x) : home.x - player.x;
  const dz = travelling ? finite(travelBearing?.z) : home.z - player.z;
  const horizontalDistance = Math.hypot(dx, dz);
  const bearing =
    horizontalDistance > 1e-6 ? normalizeAngle(Math.atan2(dx, -dz)) : null;
  const relativeBearing =
    bearing === null
      ? null
      : Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading));
  const depth = Math.max(0, Math.round(-player.y * WORLD.displayDepthScale));
  // 远程航向只表达下一段水道的方向，不构造目标坐标、距离或深度。
  if (travelling) {
    const point =
      bearing === null
        ? null
        : COMPASS_POINTS[Math.round(bearing / (Math.PI / 4)) % 8];
    return {
      player: projectMinimapPosition(player, world),
      home: null,
      heading,
      bearing,
      relativeBearing,
      horizontalDistance: null,
      elevation: null,
      ascent: null,
      descent: null,
      depth,
      nearby: false,
      homeLabel: point ? tr`航向 ${point}` : "寻找播种区",
      depthLabel: "入区后定位",
    };
  }
  const verticalOffset = home.y - player.y;
  const elevation =
    verticalOffset > 3 ? "above" : verticalOffset < -3 ? "below" : "level";
  const ascent = Math.max(
    0,
    Math.round(verticalOffset * WORLD.displayDepthScale),
  );
  const descent = Math.max(
    0,
    Math.round(-verticalOffset * WORLD.displayDepthScale),
  );
  const distance = Math.round(horizontalDistance * WORLD.displayDepthScale);
  const nearby = horizontalDistance < 8;
  const arrow =
    bearing === null
      ? ""
      : ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"][
          Math.round(bearing / (Math.PI / 4)) % 8
        ];
  let homeLabel = nearby
    ? elevation === "above"
      ? "浅滩正上方"
      : elevation === "below"
        ? "浅滩正下方"
        : "浅滩附近"
    : tr`浅滩 ${arrow} ${formatDistance(distance)}`;
  let depthLabel =
    elevation === "above"
      ? tr`上浮 ${ascent}m`
      : elevation === "below"
        ? tr`下潜 ${descent}m`
        : tr`水深 ${depth}m`;
  if (world.surfaceMode === "aether") {
    homeLabel = nearby
      ? "莲池附近"
      : tr`莲池 ${arrow} ${formatDistance(distance)}`;
    depthLabel =
      elevation === "above"
        ? tr`上升 ${ascent}m`
        : elevation === "below"
          ? tr`下降 ${descent}m`
          : player.y >= 4
            ? tr`高度 ${Math.round((player.y - 4) * world.displayDepthScale)}m`
            : tr`水深 ${depth}m`;
  }
  return {
    player: projectMinimapPosition(player, world),
    home: projectMinimapPosition(home, world),
    heading,
    bearing,
    compassArrow: arrow,
    relativeBearing,
    horizontalDistance: distance,
    elevation,
    ascent,
    descent,
    depth,
    nearby,
    homeLabel,
    depthLabel,
  };
}

function readPoint(point) {
  return Array.isArray(point)
    ? { x: finite(point[0]), y: finite(point[1]), z: finite(point[2]) }
    : { x: finite(point?.x), y: finite(point?.y), z: finite(point?.z) };
}

function formatDistance(distance) {
  return distance >= 1000
    ? tr`${(distance / 1000).toFixed(1)}km`
    : tr`${distance}m`;
}

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeAngle(angle) {
  return ((angle % TAU) + TAU) % TAU;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

const LORD_MARKERS = Object.freeze({
  discovered: Object.freeze({
    status: "discovered",
    path: "M-3.3-1.7L-1.5-.5L0-3.3L1.5-.5L3.3-1.7L2.7 2.5H-2.7Z",
    fill: "#f18aca",
    stroke: "#241b34",
    strokeWidth: ".75",
  }),
  defeated: Object.freeze({
    status: "defeated",
    path: "M3.4 0A3.4 3.4 0 1 1-3.4 0A3.4 3.4 0 1 1 3.4 0ZM-1.8 0L-.5 1.4L2-1.5",
    fill: "#0b2734",
    stroke: "#9aebd3",
    strokeWidth: ".95",
  }),
});

/** 存活据点用冠形，击败据点改为圈勾；状态不只依赖颜色。 */
export function lordMinimapMarker(defeated) {
  return LORD_MARKERS[defeated ? "defeated" : "discovered"];
}
