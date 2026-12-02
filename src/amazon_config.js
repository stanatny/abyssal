import { WORLD } from "./world_config.js";

/** 扩展的幻想雨林河谷；显示深度仍沿用共享比例，外岸和林岛保留真实实体边界。 */
export const AMAZON_WORLD = Object.freeze({
  ...WORLD,
  minX: -720,
  maxX: 720,
  minZ: -2350,
  maxDepth: 900,
});
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const expansion = (z) => smooth((-z - 155) / 175);
const envelope = (value, flat, outer) =>
  1 - smooth((Math.abs(value) - flat) / (outer - flat));
const freezeSite = (site) =>
  Object.freeze({ ...site, home: Object.freeze(site.home) });

/** 三个宽底领地共享地貌与生态位置；技能强度由原有领主配置负责。 */
export const AMAZON_LORD_SITES = Object.freeze({
  thunderbarbel: freezeSite({
    id: "amazon_thunderbarbel",
    kind: "thunderbarbel",
    side: 0,
    z: -900,
    home: [0, -205, -900],
    radius: 170,
    encounterRadius: 220,
    maxCenterY: -90,
    floorDepth: 350,
    flatHalfWidth: 190,
    flatHalfLength: 240,
    outerHalfWidth: 260,
    outerHalfLength: 365,
  }),
  yacumama: freezeSite({
    id: "amazon_serpent",
    kind: "yacumama",
    side: -1,
    z: -1500,
    home: [-416.0123414330615, -445, -1500],
    radius: 180,
    maxCenterY: -260,
    floorDepth: 650,
    flatHalfWidth: 210,
    flatHalfLength: 240,
    outerHalfWidth: 295,
    outerHalfLength: 365,
  }),
  rootjaw: freezeSite({
    id: "amazon_rootjaw",
    kind: "rootjaw",
    side: 1,
    z: -2050,
    home: [367.4795396354455, -620, -2050],
    radius: 185,
    maxCenterY: -400,
    floorDepth: 790,
    flatHalfWidth: 215,
    flatHalfLength: 240,
    outerHalfWidth: 300,
    outerHalfLength: 365,
  }),
});
export const AMAZON_LAYOUT = Object.freeze({
  islandMinZ: -2240,
  islandMaxZ: -110,
  minRouteZ: -2280,
  maxRouteZ: -155,
  crossings: Object.freeze([-370, -970, -1570, -2200]),
  basins: Object.freeze(Object.values(AMAZON_LORD_SITES)),
  sidePools: Object.freeze([
    Object.freeze({
      id: "west_oxbow",
      side: -1,
      z: -1040,
      halfLength: 210,
      offset: 215,
      halfWidth: 62,
      depth: 190,
    }),
    Object.freeze({
      id: "east_blackwater_loop",
      side: 1,
      z: -1680,
      halfLength: 210,
      offset: 220,
      halfWidth: 65,
      depth: 260,
    }),
  ]),
});

function originalChannels(z) {
  return [
    {
      side: -1,
      center: -230 + 55 * Math.sin((z + 100) * 0.011),
      halfWidth:
        88 + 7 * Math.cos(z * 0.018) + 53 * Math.exp(-(((z + 760) / 130) ** 2)),
    },
    {
      side: 1,
      center: 230 + 55 * Math.sin((z - 90) * 0.009 + 1.2),
      halfWidth:
        88 +
        8 * Math.sin(z * 0.016) +
        56 * Math.exp(-(((z + 1040) / 145) ** 2)),
    },
  ];
}
function originalSurfaceHeight(x, z, channels = originalChannels(z)) {
  let distance = Math.min(
    ...channels.map((c) => Math.abs(x - c.center) / c.halfWidth),
  );
  if (z > -155)
    distance = Math.min(distance, Math.hypot(x / 350, (z - 70) / 195));
  if (z < -1160)
    distance = Math.min(distance, Math.hypot(x / 355, (z + 1270) / 190));
  const progress = clamp((-z - 70) / 1130);
  let depth = 48 + 110 * progress;
  depth +=
    220 *
    Math.exp(-(((z + 760) / 125) ** 2)) *
    Math.exp(-(((x - channels[0].center) / 105) ** 2));
  depth +=
    300 *
    Math.exp(-(((z + 1040) / 130) ** 2)) *
    Math.exp(-(((x - channels[1].center) / 105) ** 2));
  depth += Math.sin(z * 0.043 + x * 0.02) * 2.5 + Math.sin(x * 0.07) * 1.2;
  const shore = smooth((distance - 0.73) / 0.34);
  const land =
    16 + Math.sin(x * 0.017 + z * 0.023) * 4 + Math.sin(z * 0.012) * 3;
  const relief =
    Math.sin(z * 0.19 + x * 0.15) * 1.8 + Math.sin(x * 0.31 - z * 0.09) * 0.9;
  return (
    -depth * (1 - shore) + land * shore + relief * Math.sin(Math.PI * shore)
  );
}
function originalSeabedHeight(x, z) {
  const channels = originalChannels(z);
  const surface = originalSurfaceHeight(x, z, channels);
  const [west, east] = channels;
  const opening =
    smooth((-z - 150) / 65) *
    smooth((z + 1215) / 65) *
    smooth((x - west.center) / 50) *
    smooth((east.center - x) / 50);
  const progress = clamp((-z - 180) / 1000);
  const bed =
    -103 -
    90 * progress +
    Math.sin(x * 0.017 + z * 0.021) * 8 +
    Math.sin(x * 0.055 - z * 0.043) * 3;
  return surface * (1 - opening) + Math.min(surface, bed) * opening;
}

/** 两条主河道保留左右标识；开局水域逐点不变，深处改为复合曲流和宽底潭。 */
export function amazonChannels(z) {
  return channelsAt(z, expansion(z));
}

function channelsAt(z, blend) {
  if (blend === 0)
    return originalChannels(z).map((c) => ({
      ...c,
      id: c.side < 0 ? "west_main" : "east_main",
    }));
  const original = blend < 1 ? originalChannels(z) : null;
  return [-1, 1].map((side, index) => {
    let center =
      side < 0
        ? -350 +
          90 * Math.sin((z + 100) * 0.005) +
          35 * Math.sin((z + 90) * 0.011)
        : 350 +
          90 * Math.sin((z - 50) * 0.0045) +
          35 * Math.sin((z + 210) * 0.01);
    let halfWidth = 98 + 9 * Math.sin(z * 0.012 + side);
    for (const site of AMAZON_LAYOUT.basins) {
      if (site.side !== side) continue;
      const weight = envelope(
        z - site.z,
        site.flatHalfLength,
        site.outerHalfLength,
      );
      center = mix(center, site.home[0], weight);
      halfWidth = mix(halfWidth, side < 0 ? 250 : 260, weight);
    }
    return {
      id: side < 0 ? "west_main" : "east_main",
      side,
      center: original ? mix(original[index].center, center, blend) : center,
      halfWidth: original
        ? mix(original[index].halfWidth, halfWidth, blend)
        : halfWidth,
    };
  });
}

/** 外岸牛轭旁支在两端接回主河；独立查询避免旧消费者误把旁支当作另一侧主道。 */
export function amazonWaterways(z) {
  return waterwaysAt(z, amazonChannels(z));
}

function waterwaysAt(z, channels) {
  const branches = [];
  for (const site of AMAZON_LAYOUT.sidePools) {
    const t = (z - (site.z - site.halfLength)) / (site.halfLength * 2);
    if (t <= 0 || t >= 1) continue;
    const main = channels.find((c) => c.side === site.side);
    branches.push({
      id: site.id,
      side: site.side,
      center:
        main.center + site.side * site.offset * Math.sin(Math.PI * t) ** 2,
      halfWidth: site.halfWidth,
      depth: site.depth,
      tributary: true,
    });
  }
  return [...channels, ...branches];
}

/** 林岛下的第三条蜿蜒通路由泥脊分隔，仅四条横向根拱与主河互通。 */
export function amazonCentralChannel(z) {
  return {
    center: 55 * Math.sin((z + 310) * 0.006) + 22 * Math.sin(z * 0.014),
    halfWidth: 58,
    depth: 128 + 135 * clamp((-z - 180) / 2050),
  };
}
const landHeight = (x, z) =>
  20 + 4 * Math.sin(x * 0.017 + z * 0.017) + 3 * Math.sin(z * 0.009);
const baseDepth = (z) =>
  48 + (110 * 85) / 1130 + 210 * clamp((-z - 155) / 2100);
function channelDepth(channel, x, z) {
  let depth = channel.depth ?? baseDepth(z);
  if (!channel.tributary)
    for (const site of AMAZON_LAYOUT.basins) {
      if (site.side !== channel.side) continue;
      const weight =
        envelope(z - site.z, site.flatHalfLength, site.outerHalfLength) *
        envelope(x - site.home[0], site.flatHalfWidth, site.outerHalfWidth);
      depth = mix(depth, site.floorDepth, weight);
    }
  return depth;
}

// 抬起内弯淤积带、冲深对岸。纵向与横向均平滑收束，不形成封河台阶。
const BEND_BARS = {
  west_main: [
    [-590, 120, -1],
    [-1950, 170, 1],
  ],
  east_main: [
    [-795, 130, 1],
    [-1220, 145, -1],
  ],
  west_oxbow: [[-1040, 165, 1]],
  east_blackwater_loop: [[-1680, 170, -1]],
};

function bendBedRelief(channel, x, z) {
  const bends = BEND_BARS[channel.id];
  if (!bends) return 0;
  for (const [centerZ, span, innerSide] of bends) {
    const v = (z - centerZ) / span;
    if (Math.abs(v) >= 1) continue;
    const u = ((x - channel.center) / channel.halfWidth) * innerSide;
    if (Math.abs(u) >= 0.9) return 0;
    const along = (1 - v * v) ** 2;
    // 沉积弧顺弯道弯曲，内弯缓坡有三列沙脊，外弯留出一条不对称冲槽。
    const crest = 0.48 + 0.13 * v + 0.1 * v * v;
    const bar = Math.max(0, 1 - ((u - crest) / 0.42) ** 2) ** 2;
    const scour = Math.max(0, 1 - ((u + 0.43 - 0.13 * v) / 0.42) ** 2) ** 2;
    const scroll = 0.74 + 0.26 * Math.cos((u - crest) * 30 - 2.8 * v);
    return (
      along *
      ((channel.tributary ? 17 : 24) * scroll * bar -
        (channel.tributary ? 12 : 28) * scour)
    );
  }
  return 0;
}

// 在东岸挖出一块露根浅滩。向内有连续水下坡道，主河深槽与育幼湾保持可通。
function floodForestShelf(height, x, z, east) {
  const along = envelope(z + 495, 46, 100);
  if (!along || x < east.center) return height;
  if (x < 507) {
    const cross = 1 - smooth((x - 459) / 48);
    const shelf =
      -31 + 0.4 * Math.sin(x * 0.1 + z * 0.05) + 0.25 * Math.cos(z * 0.13);
    const apron = Math.min(height, shelf);
    const top = mix(apron, shelf, smooth((x - 385) / 20));
    height = mix(height, top, along * cross);
  }
  // 岸顶由河床本身隆起；成年护林兽转身时掌趾仍有一整圈实体、平缓的泥台。
  const bankX = x - 508,
    bankZ = z + 495;
  if (Math.abs(bankX) < 38 && Math.abs(bankZ) < 38)
    return mix(height, 23.8, envelope(Math.hypot(bankX, bankZ), 23, 38));
  return height;
}

/** 地表切出主河与牛轭旁支，林岛仍有独立的真实树根顶盖。 */
export function amazonSurfaceHeight(x, z) {
  if (z >= -155) return originalSurfaceHeight(x, z);
  const blend = expansion(z);
  return surfaceHeightAt(x, z, blend, channelsAt(z, blend));
}

function surfaceHeightAt(x, z, blend, channels) {
  const oldLand =
    16 + Math.sin(x * 0.017 + z * 0.023) * 4 + Math.sin(z * 0.012) * 3;
  const land = mix(oldLand, landHeight(x, z), blend);
  let height = land;
  for (const channel of waterwaysAt(z, channels)) {
    const distance = Math.abs(x - channel.center) / channel.halfWidth;
    const shore = smooth((distance - 0.73) / 0.34);
    // Beyond this bank, its contribution equals land exactly.
    if (shore === 1) continue;
    const depth = channelDepth(channel, x, z);
    const relief =
      Math.sin(z * 0.043 + x * 0.02) * 2.5 + Math.sin(x * 0.07) * 1.2;
    height = Math.min(
      height,
      (-depth + relief + bendBedRelief(channel, x, z)) * (1 - shore) +
        land * shore,
    );
  }
  // 尽头的回水湖连接两条主河；它是有边界的回转水域，不通向图外。
  if (z < -2220) {
    const lagoonDistance = Math.hypot(x / 545, (z + 2265) / 180);
    const lagoonShore = Math.max(
      smooth((lagoonDistance - 0.72) / 0.38),
      1 - smooth((-z - 2220) / 50),
    );
    height = Math.min(height, -255 * (1 - lagoonShore) + land * lagoonShore);
  }
  return floodForestShelf(height, x, z, channels[1]);
}

/** 林岛盖层随主河内岸变化；表面不会铺出第二层共面地板。 */
export function amazonIslandBounds(z) {
  const { islandMinZ, islandMaxZ } = AMAZON_LAYOUT;
  if (z < islandMinZ || z > islandMaxZ) return null;
  const [west, east] = amazonChannels(z);
  const taper = smooth((z - islandMinZ) / 35) * smooth((islandMaxZ - z) / 35);
  const center = (west.center + east.center) * 0.5;
  const left = west.center + west.halfWidth * 0.88;
  const right = east.center - east.halfWidth * 0.88;
  return {
    left: center + (left - center) * taper,
    right: center + (right - center) * taper,
  };
}
export function amazonIslandCeiling(x, z) {
  return (
    -29 - 3.5 * Math.sin(x * 0.031 + z * 0.027) - 2.2 * Math.sin(z * 0.071)
  );
}

/** 最低河床保留通路之间的高泥脊，宽潭有长平底与渐变坡，不再是整片岛下大厅。 */
export function amazonSeabedHeight(x, z) {
  if (z >= -155) return originalSeabedHeight(x, z);
  // One private profile serves this sample. Public channel queries still return
  // independent arrays; no coordinate quantization or cross-call cache is used.
  const blend = expansion(z);
  const channels = channelsAt(z, blend);
  const surface = surfaceHeightAt(x, z, blend, channels);
  if (z < AMAZON_LAYOUT.islandMinZ || z > AMAZON_LAYOUT.islandMaxZ)
    return surface;
  const [west, east] = channels;
  if (x <= west.center || x >= east.center) return surface;
  const trunk = amazonCentralChannel(z);
  let opening = envelope(
    x - trunk.center,
    trunk.halfWidth,
    trunk.halfWidth + 44,
  );
  for (const crossing of AMAZON_LAYOUT.crossings)
    opening = Math.max(opening, envelope(z - crossing, 45, 85));
  const ridge = amazonIslandCeiling(x, z) - 4.5;
  const bed = -trunk.depth + Math.sin(x * 0.024 + z * 0.017) * 3;
  let under = mix(ridge, bed, opening);
  for (const site of AMAZON_LAYOUT.basins) {
    const weight =
      envelope(x - site.home[0], site.flatHalfWidth, site.outerHalfWidth) *
      envelope(z - site.z, site.flatHalfLength, site.outerHalfLength);
    under = Math.min(under, mix(ridge, -site.floorDepth, weight));
  }
  const edge =
    smooth((x - west.center) / 16) *
    smooth((east.center - x) / 16) *
    smooth((-z - 155) / 65) *
    smooth((z - AMAZON_LAYOUT.islandMinZ) / 40);
  const floor = mix(surface, Math.min(surface, under), edge);
  return blend === 1
    ? floor
    : Math.min(floor, mix(originalSeabedHeight(x, z), floor, blend));
}

/** Fish steering and contact both sample a swimmer's previous and next positions. */
export function createAmazonHeightSampler() {
  const xs = new Float64Array(4).fill(NaN);
  const zs = new Float64Array(4);
  const heights = new Float64Array(4);
  let next = 0;
  return (x, z) => {
    for (let i = 0; i < xs.length; i++) {
      if (xs[i] === x && zs[i] === z) return heights[i];
    }
    const height = amazonSeabedHeight(x, z);
    xs[next] = x;
    zs[next] = z;
    heights[next] = height;
    next = (next + 1) % xs.length;
    return height;
  };
}

/** 河道锚点带明确水层，配置必须可被成年角色及实际碰撞共同访问。 */
export function amazonAnchor(side, z, depth = 28, lateral = 0) {
  const c = amazonChannels(z).find((a) => a.side === side);
  return [c.center + lateral, -depth, z];
}
export const AMAZON_BIOMES = Object.freeze(
  [
    { id: "nursery", name: "浮叶育幼湾", anchor: [0, -18, 75] },
    { id: "roots", name: "沉根曲流", anchor: amazonAnchor(-1, -400, 64) },
    { id: "floodforest", name: "淹没雨林", anchor: amazonAnchor(1, -680, 95) },
    { id: "root_vault", name: "雷沼根殿", anchor: [0, -175, -900] },
    {
      id: "west_oxbow",
      name: "牛轭沉木湾",
      anchor: [
        amazonWaterways(-1040).find((c) => c.id === "west_oxbow").center,
        -110,
        -1040,
      ],
    },
    {
      id: "serpent_pool",
      name: "蛇母黑水潭",
      anchor: amazonAnchor(-1, -1500, 390),
    },
    {
      id: "east_loop",
      name: "黑水回环",
      anchor: [
        amazonWaterways(-1680).find((c) => c.id === "east_blackwater_loop")
          .center,
        -170,
        -1680,
      ],
    },
    {
      id: "rootjaw_pool",
      name: "巨颚沉根渊",
      anchor: amazonAnchor(1, -2050, 565),
    },
    { id: "backwater", name: "远林回水湖", anchor: [0, -205, -2265] },
  ].map((b) => Object.freeze({ ...b, anchor: Object.freeze(b.anchor) })),
);
