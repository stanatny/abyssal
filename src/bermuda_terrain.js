import { WRECK_BED } from "./bermuda_sites.js";
import { BERMUDA_WORLD as WORLD } from "./bermuda_config.js";
import { BERMUDA_TITAN_ENTRY_TERRAIN as ENTRY } from "./bermuda_cave_config.js";
import { preserveSeabedArea, seabedRelief } from "./seabed_relief.js";
import { BERMUDA_LORD_SITES } from "./bermuda_lord_sites.js";

// 完整沉船床、巨兽岩床与进出洞口不加入新起伏；外海沉积区各自保留缓冲带。
const BERMUDA_RELIEF_RESERVATIONS = [
  {
    minX: WRECK_BED.minX - WRECK_BED.blend,
    maxX: WRECK_BED.maxX + WRECK_BED.blend,
    minZ: WRECK_BED.minZ - WRECK_BED.blend,
    maxZ: WRECK_BED.maxZ + WRECK_BED.blend,
  },
  { minX: -640, maxX: 110, minZ: -1760, maxZ: -1320 },
  { minX: -505, maxX: -355, minZ: -1150, maxZ: -990 },
  { minX: 350, maxX: 500, minZ: -1720, maxZ: -1550 },
  { minX: -301, maxX: -189, minZ: -403, maxZ: -327 },
  { minX: 114, maxX: 226, minZ: -813, maxZ: -737 },
  { minX: -500, maxX: -285, minZ: -655, maxZ: -345 },
  { minX: 265, maxX: 500, minZ: -1240, maxZ: -870 },
  { minX: 45, maxX: 255, minZ: -1555, maxZ: -1345 },
  // 原 HF 机群与货船完整足迹包含法线探针；核心五米、外海二十米网格各留一整圈。
  { minX: 170, maxX: 230, minZ: -585, maxZ: -525 },
  { minX: 145, maxX: 190, minZ: -990, maxZ: -915 },
  { minX: 340, maxX: 440, minZ: -900, maxZ: -800 },
  { minX: 355, maxX: 455, minZ: -1310, maxZ: -1215 },
  // 西侧深门旋转后沿 Z 占满一百四十四米；巢穴旧矩形未覆盖北端与完整粗网格护圈。
  { minX: -550, maxX: -460, minZ: -1465, maxZ: -1275 },
  // 烟囱是固定热泉地标；高度加八米包住已验收斜置网格全投影及五米支撑护圈。
  ...Array.from({ length: 12 }, (_, i) => {
    const x = (i % 2 ? 1 : -1) * (195 + (i % 3) * 15),
      z = -740 - Math.floor(i / 2) * 55,
      radius = 9 + (i % 4) * 5 + 8;
    return {
      minX: x - radius,
      maxX: x + radius,
      minZ: z - radius,
      maxZ: z + radius,
    };
  }),
  ...BERMUDA_LORD_SITES.map(({ home, radius }) => ({
    minX: home[0] - radius - 16,
    maxX: home[0] + radius + 16,
    minZ: home[2] - radius - 16,
    maxZ: home[2] + radius + 16,
  })),
];

/** 原浅滩与沉船地形也是接缝细分的参照，不能因外海扩建改变旧支撑床。 */
export function bermudaLegacySeabedHeight(x, z) {
  const t = Math.max(0, Math.min(1, (-z + 80) / 1130));
  const slope =
    z > -180 ? -38 - Math.max(0, 45 - z) * 0.4 : -128 - (-z - 180) * 0.62;
  const rough =
    (Math.sin(x * 0.035 + z * 0.013) * 8 +
      Math.cos(z * 0.043 - x * 0.018) * 5) *
    t;
  const deep = Math.max(0, Math.min(1, (-z - 200) / 300));
  const crags =
    deep *
    (24 * Math.sin(x * 0.018 + Math.sin(z * 0.009)) * Math.cos(z * 0.017) +
      18 * Math.cos(x * 0.012 - z * 0.01));
  const channel =
    -28 * deep * Math.exp(-(((x - 175 - 15 * Math.sin(z * 0.012)) / 40) ** 2));
  const shelf = Math.max(-WORLD.maxDepth + 24, slope + rough + crags + channel);
  const dx = Math.max(WRECK_BED.minX - x, x - WRECK_BED.maxX, 0);
  const dz = Math.max(WRECK_BED.minZ - z, z - WRECK_BED.maxZ, 0);
  const edge = Math.max(dx, dz);
  const blend = Math.max(0, Math.min(1, edge / WRECK_BED.blend));
  const smooth = blend * blend * (3 - 2 * blend);
  return -486 * (1 - smooth) + shelf * smooth;
}

const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mound = (x, z, cx, cz, rx, rz) =>
  Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));

// Scoured hollow beneath the lower jaw. The paw shelf must leave the same
// space open as the seabed when the guardian pitches down to discharge.
export function bermudaTitanJawHollow(x, z) {
  return (
    smooth(-195, -180, x) *
    (1 - smooth(-146, -118, x)) *
    (1 - smooth(38, 62, Math.abs(z + 1590)))
  );
}

/** 外海礁脊、坡鞍与深盆地使用同一采样器，渲染、站位和实体导航均可读到真实起伏。 */
export function bermudaBaseSeabedHeight(x, z) {
  const legacy = bermudaLegacySeabedHeight(x, z),
    lateral = smooth(300, 460, Math.abs(x)) * smooth(140, 360, -z),
    southern = smooth(1150, 1300, -z);
  if (lateral === 0 && southern === 0) return legacy;
  const reef =
    132 * mound(x, z, -415, -530, 105, 285) +
    116 * mound(x, z, 420, -800, 100, 330) +
    84 * mound(x, z, -425, -1010, 105, 245);
  let floor = legacy + reef * lateral;
  if (southern > 0) {
    let basin =
      -702 +
      6 * Math.sin(x * 0.009 + z * 0.005) +
      5 * Math.cos(x * 0.013 - z * 0.006) +
      110 * mound(x, z, -395, -1400, 90, 255) +
      116 * mound(x, z, 60, -1360, 105, 170) +
      94 * mound(x, z, -135, -1640, 110, 185) +
      120 * mound(x, z, 425, -1490, 85, 310);
    // 领主周围保留宽阔低盆地；脊线在战斗区外形成轮廓，不把整块南海底削成平板。
    for (const [cx, cz, rx, rz, level] of [
      [-290, -1260, 135, 140, -680],
      [230, -1570, 155, 165, -704],
    ]) {
      const distance = Math.hypot((x - cx) / rx, (z - cz) / rz),
        weight = 1 - smooth(0.8, 1.45, distance),
        arena = level + 2 * Math.sin(x * 0.01) * Math.cos(z * 0.009);
      basin += (arena - basin) * weight;
    }
    // A basalt bench supports the colossus's widely splayed hind feet and
    // tapering tail. Its edge blends into the western den, behind the relic.
    const den =
      smooth(-602, -570, x) *
      (1 - smooth(-343, -309, x)) *
      (1 - smooth(104, 133, Math.abs(z + 1590)));
    if (den > 0) {
      const tailRise = 1 - smooth(-438, -398, x),
        bench = -620.75 + 12.35 * tailRise + 0.18 * Math.sin(z / 9 + x / 13);
      basin += (bench - basin) * den;
    }
    basin -= 15 * bermudaTitanJawHollow(x, z);
    floor += (basin - floor) * southern;
  }
  const entryWeight =
    (1 -
      smooth(
        ENTRY.innerHalfWidth,
        ENTRY.outerHalfWidth,
        Math.abs(x - ENTRY.x),
      )) *
    smooth(ENTRY.northStart, ENTRY.northFull, -z) *
    (1 - smooth(ENTRY.southFull, ENTRY.southEnd, -z));
  if (entryWeight > 0) {
    const terrace = -530 - Math.max(0, -z - 1390) * 0.4;
    floor += Math.max(0, terrace - floor) * entryWeight;
  }
  return floor;
}

/** 真实外海沙脊与冲刷槽先于网格和支撑体构造，供所有地貌使用者共用。 */
export function bermudaSeabedHeight(x, z) {
  const base = bermudaBaseSeabedHeight(x, z);
  if (z >= -120) return base;
  const delta = seabedRelief("bermuda", x, z, base);
  if (delta === 0) return base;
  let weight = Math.min(1, (-z - 120) / 40);
  weight = weight * weight * (3 - 2 * weight);
  for (const bounds of BERMUDA_RELIEF_RESERVATIONS) {
    weight = Math.min(weight, preserveSeabedArea(x, z, bounds));
    if (weight === 0) break;
  }
  return base + delta * weight;
}
