import { troyLandHeight } from "./odyssey_coast_layout.js";
import { WORLD } from "./world_config.js";
import { preserveSeabedArea, seabedRelief } from "./seabed_relief.js";

/** 神话航路保留共享水深比例与开阔战斗尺度。 */
export const ODYSSEY_WORLD = Object.freeze({
  ...WORLD,
  minX: -680,
  maxX: 680,
  minZ: -2320,
  maxZ: 180,
  maxDepth: 1230,
});

/** 渲染地形、生态和运动使用同一最低海床；浅湾向三守卫的深水航路缓缓下降。 */
function legacyShelfHeight(x, z) {
  const progress = Math.max(0, Math.min(1, (-z - 90) / 1040));
  const center = 22 * Math.sin(z * 0.007);
  const edge = Math.max(0, (Math.abs(x - center) - 210) / 90);
  const shelf = -44 - progress * 670;
  const relief =
    (Math.sin(x * 0.035 + z * 0.019) * 3 +
      Math.sin(x * 0.08 - z * 0.045) * 1.3) *
    (0.4 + progress);
  return shelf + edge ** 2 * (85 + progress * 180) + relief;
}
export function odysseyLegacySeabedHeight(x, z) {
  return troyLandHeight(x, z, Math.min(38, legacyShelfHeight(x, z)));
}

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 只展开离岸航路，特洛伊海岸与育幼湾保持原位置和地形。 */
function previousRouteXZ(x, z) {
  return [
    x * (1 + 0.5 * smooth(200, 600, -z)),
    z >= -200 ? z : -200 + (z + 200) * 1.55,
  ];
}
export const ODYSSEY_PREVIOUS_SITES = Object.freeze({
  garden: Object.freeze([-80, -345]),
  passage: Object.freeze([30, -755]),
  wreck: Object.freeze([-175, -615]),
  karkinos: Object.freeze([190, -625]),
  scylla: Object.freeze([-200, -1170]),
  charybdis: Object.freeze([190, -1430]),
});
/** 权威地貌包含开阔蟹礁、双侧高崖和吞潮沉降盆地，网格与实体使用同一采样器。 */
export function odysseyPreviousSeabedHeight(x, z) {
  if (z >= -200) return odysseyLegacySeabedHeight(x, z);
  const legacyZ = -200 + (z + 200) / 1.55;
  const legacyX = x / (1 + 0.5 * smooth(200, 600, -legacyZ));
  const raw = legacyShelfHeight(legacyX, legacyZ);
  // 扩展侧壁的崖顶连续过渡，避免旧硬截断在四米网格上产生高程折缝。
  const capBlend = Math.max(0, 96 - Math.abs(raw - 38));
  let y =
    odysseyLegacySeabedHeight(legacyX, legacyZ) -
    ((capBlend * capBlend) / 384) * smooth(200, 280, -z) -
    210 * smooth(220, 1660, -z);
  const shelf = Math.hypot((x - 190) / 165, (z + 625) / 160);
  y += (-345 - y) * (1 - smooth(0.65, 1.5, shelf));
  const strait = Math.exp(-(((z + 1180) / 210) ** 2));
  y += 96 * strait * Math.exp(-(((Math.abs(x) - 355) / 90) ** 2));
  const basin = Math.exp(-(((x - 190) / 180) ** 2 + ((z + 1430) / 185) ** 2));
  y -= 60 * basin;
  return Math.max(-942, y);
}
/** 原有生物的离底距离保持，世界布局改变时无需重写其文字和收益。 */
export function odysseyWorldPoint([x, y, z]) {
  const [xx, zz] = previousRouteXZ(x, z);
  const clearance = Math.max(8, y - odysseyLegacySeabedHeight(x, z));
  return [
    xx,
    Math.min(-8, odysseyPreviousSeabedHeight(xx, zz) + clearance),
    zz,
  ];
}
/** 二次扩海只迁移离岸地点，旧育幼湾及原海岸保留；实体尺寸不随地图放大。 */
export function expandOdysseyXZ(x, z) {
  return [
    x * (1 + 0.4 * smooth(200, 700, -z)),
    z >= -200 ? z : -200 + (z + 200) * 1.4,
  ];
}
export function odysseyRouteXZ(x, z) {
  return expandOdysseyXZ(...previousRouteXZ(x, z));
}
export const ODYSSEY_SITES = Object.freeze({
  ladon: Object.freeze([-430, -950]),
  ...Object.fromEntries(
    Object.entries(ODYSSEY_PREVIOUS_SITES).map(([kind, point]) => [
      kind,
      Object.freeze(expandOdysseyXZ(...point)),
    ]),
  ),
});
/** 原扩海结果保留作支撑和栖地迁移的基准，不叠加新的局部地形。 */
export function odysseyBaseSeabedHeight(x, z) {
  if (z >= -200) return odysseyPreviousSeabedHeight(x, z);
  const oldZ = -200 + (z + 200) / 1.4;
  const oldX = x / (1 + 0.4 * smooth(200, 700, -oldZ));
  const y =
    odysseyPreviousSeabedHeight(oldX, oldZ) - 230 * smooth(300, 1700, -oldZ);
  return Math.max(-1190, y);
}
// 机关、底座和原巡守水层保持原海床；这里只存纯坐标，避免反向导入依赖本采样器的地点模块。
const reliefReservations = [
  // 独眼巨人完整台基与西侧石盘、试潮石。
  { minX: -625, maxX: -360, minZ: -1105, maxZ: -880 },
  // 三位游荡守卫的完整战斗区域。
  {
    minX: ODYSSEY_SITES.karkinos[0] - 295,
    maxX: ODYSSEY_SITES.karkinos[0] + 295,
    minZ: ODYSSEY_SITES.karkinos[1] - 295,
    maxZ: ODYSSEY_SITES.karkinos[1] + 295,
  },
  {
    minX: ODYSSEY_SITES.scylla[0] - 190,
    maxX: ODYSSEY_SITES.scylla[0] + 190,
    minZ: ODYSSEY_SITES.scylla[1] - 190,
    maxZ: ODYSSEY_SITES.scylla[1] + 190,
  },
  {
    minX: ODYSSEY_SITES.charybdis[0] - 200,
    maxX: ODYSSEY_SITES.charybdis[0] + 200,
    minZ: ODYSSEY_SITES.charybdis[1] - 220,
    maxZ: ODYSSEY_SITES.charybdis[1] + 180,
  },
  // 六首守卫的机关偏在东侧，与领地一起保留。
  { minX: -315, maxX: 85, minZ: -1690, maxZ: -1440 },
  // 风神像、承重拱门与最后一段回升水路。
  { minX: -285, maxX: -45, minZ: -930, maxZ: -530 },
  // 归航深水直段及四条原有交通洋流。
  { minX: -124, maxX: -56, minZ: -2190, maxZ: -876 },
  { minX: 150, maxX: 210, minZ: -2245, maxZ: -40 },
  { minX: -290, maxX: -230, minZ: -2205, maxZ: -525 },
  { minX: -110, maxX: -50, minZ: -1795, maxZ: -1075 },
  { minX: 410, maxX: 470, minZ: -2195, maxZ: -1695 },
  ...["garden", "passage", "wreck"].map((id) => ({
    minX: ODYSSEY_SITES[id][0] - 85,
    maxX: ODYSSEY_SITES[id][0] + 85,
    minZ: ODYSSEY_SITES[id][1] - 85,
    maxZ: ODYSSEY_SITES[id][1] + 85,
  })),
];
const reliefRoute = [
  [0, 75],
  [-15, -140],
  ODYSSEY_SITES.garden,
  ODYSSEY_SITES.passage,
  expandOdysseyXZ(-170, -1110),
  expandOdysseyXZ(145, -1370),
  expandOdysseyXZ(0, -1650),
];
for (let i = 1; i < reliefRoute.length; i++) {
  const a = reliefRoute[i - 1],
    b = reliefRoute[i];
  reliefReservations.push({
    minX: Math.min(a[0], b[0]) - 24,
    maxX: Math.max(a[0], b[0]) + 24,
    minZ: Math.min(a[1], b[1]) - 24,
    maxZ: Math.max(a[1], b[1]) + 24,
  });
}

/** 只给最终深水海床加入局部地形；海岸、旧迁移比例与机关路线保留。 */
export function odysseySeabedHeight(x, z) {
  const base = odysseyBaseSeabedHeight(x, z);
  if (z >= -200) return base;
  let amount = smooth(200, 248, -z);
  for (const area of reliefReservations) {
    amount = Math.min(amount, preserveSeabedArea(x, z, area));
    if (!amount) return base;
  }
  return base + amount * seabedRelief("odyssey", x, z, base);
}

/** 旧最终栖地在此迁移一次，保持离底水层；育幼居民完全不动。 */
export function expandOdysseyPoint([x, y, z]) {
  if (z >= -200) return [x, y, z];
  const [xx, zz] = expandOdysseyXZ(x, z);
  return [
    xx,
    Math.min(
      -8,
      odysseySeabedHeight(xx, zz) +
        Math.max(8, y - odysseyPreviousSeabedHeight(x, z)),
    ),
    zz,
  ];
}
export const ODYSSEY_LANDMARKS = Object.freeze([
  {
    id: "nereid_garden",
    position: [
      ODYSSEY_SITES.garden[0],
      odysseySeabedHeight(...ODYSSEY_SITES.garden) + 25,
      ODYSSEY_SITES.garden[1],
    ],
  },
  {
    id: "amphora_passage",
    position: [
      ODYSSEY_SITES.passage[0],
      odysseySeabedHeight(...ODYSSEY_SITES.passage) + 25,
      ODYSSEY_SITES.passage[1],
    ],
  },
  ...["karkinos", "scylla", "charybdis"].map((kind, i) => ({
    id: ["karkinos_shelf", "scylla_strait", "charybdis_basin"][i],
    position: [
      ODYSSEY_SITES[kind][0],
      odysseySeabedHeight(...ODYSSEY_SITES[kind]) + [16, 24, 70][i],
      ODYSSEY_SITES[kind][1],
    ],
  })),
]);
