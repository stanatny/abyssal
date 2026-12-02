import {
  AMAZON_LAYOUT,
  AMAZON_WORLD as W,
  amazonChannels,
  amazonIslandBounds,
} from "./amazon_config.js";

const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mixColor = (a, b, t) => {
  const f = clamp(t),
    r = Math.round(((a >> 16) & 255) * (1 - f) + ((b >> 16) & 255) * f),
    g = Math.round(((a >> 8) & 255) * (1 - f) + ((b >> 8) & 255) * f),
    blue = Math.round((a & 255) * (1 - f) + (b & 255) * f);
  return (r << 16) | (g << 8) | blue;
};

// 静态地形只采样一次；逐帧采样不创建河道数组或新的颜色对象。
const shadeStep = 40,
  shadeRows = [];
for (
  let z = AMAZON_LAYOUT.islandMinZ;
  z <= AMAZON_LAYOUT.islandMaxZ + shadeStep;
  z += shadeStep
) {
  const bounds = amazonIslandBounds(Math.min(z, AMAZON_LAYOUT.islandMaxZ));
  shadeRows.push(bounds || { left: 0, right: 0 });
}
const sedimentBends = AMAZON_LAYOUT.crossings.slice(0, -1).map((z, i) => {
  const next = AMAZON_LAYOUT.crossings[i + 1],
    centerZ = (z + next) * 0.5,
    channel = amazonChannels(centerZ)[i % 2];
  return {
    x: channel.center + (i % 2 ? -1 : 1) * channel.halfWidth * 0.37,
    z: centerZ,
    width: Math.max(90, channel.halfWidth * 0.7),
    length: Math.abs(z - next) * 0.28,
  };
});
const tanninPools = AMAZON_LAYOUT.sidePools.map((pool) => {
  const channel = amazonChannels(pool.z).find((c) => c.side === pool.side);
  return {
    x: pool.x ?? channel.center + pool.side * (pool.outerOffset ?? pool.offset),
    z: pool.z,
    width: pool.halfWidth + 45,
    length: pool.halfLength,
  };
});

/** 真实河湾的茶色水、淤沙与林冠遮蔽；返回对象可由主循环复用。 */
export function sampleAmazonAtmosphere(position, out = {}, driftDensity = 0) {
  const depth = Math.max(0, W.surfaceY - position.y),
    depthBlend = clamp((depth - 25) / 650),
    nursery = smooth((position.z + 230) / 80),
    submerged = 1 - smooth((position.y - W.surfaceY + 1) / 5);
  let sediment = 0,
    blackwater = 0,
    canopy = 0,
    refuge = nursery;
  for (const zone of sedimentBends) {
    const distance = Math.hypot(
      (position.x - zone.x) / zone.width,
      (position.z - zone.z) / zone.length,
    );
    sediment = Math.max(sediment, 1 - smooth((distance - 0.2) / 1.1));
  }
  for (const zone of tanninPools) {
    const distance = Math.hypot(
      (position.x - zone.x) / zone.width,
      (position.z - zone.z) / zone.length,
    );
    blackwater = Math.max(blackwater, 1 - smooth((distance - 0.2) / 1.1));
  }
  const row = (position.z - AMAZON_LAYOUT.islandMinZ) / shadeStep;
  if (row >= 0 && row < shadeRows.length - 1) {
    const index = Math.floor(row),
      t = row - index,
      a = shadeRows[index],
      b = shadeRows[index + 1],
      left = a.left * (1 - t) + b.left * t,
      right = a.right * (1 - t) + b.right * t;
    canopy =
      smooth((position.x - left + 30) / 65) *
      smooth((right - position.x + 30) / 65) *
      smooth((depth - 22) / 45);
  }
  // 领主的近身战斗水域保留轮廓，危险埋伏留在潭缘与回水湾。
  for (const basin of AMAZON_LAYOUT.basins) {
    const home = basin.home,
      distance = Math.hypot(position.x - home[0], position.z - home[2]);
    refuge = Math.max(
      refuge,
      (1 - smooth((distance - basin.radius * 0.42) / (basin.radius * 0.65))) *
        (1 - smooth((Math.abs(position.y - home[1]) - 45) / 95)),
    );
  }
  sediment = Math.max(sediment, driftDensity) * (1 - nursery) * submerged;
  blackwater *= (1 - nursery) * submerged;
  canopy *= (1 - nursery) * submerged;
  let color = mixColor(0x536b48, 0x283f31, depthBlend * 0.85);
  color = mixColor(color, 0x706347, sediment * 0.52);
  color = mixColor(color, 0x30372e, blackwater * 0.72);
  out.sediment = sediment;
  out.blackwater = blackwater;
  out.canopy = canopy;
  out.depthBlend = depthBlend;
  out.refuge = refuge;
  out.fogDensity = clamp(
    0.0082 +
      depthBlend * 0.0016 +
      sediment * 0.0048 +
      driftDensity * 0.002 * (1 - refuge) * submerged +
      blackwater * 0.0062 +
      canopy * 0.001 -
      refuge * 0.0015,
    0.0072,
    0.0175,
  );
  out.fogColor = color;
  out.clarity = 1 - clamp((out.fogDensity - 0.0072) / 0.0103);
  out.ambientMultiplier = clamp(
    0.98 - sediment * 0.08 - blackwater * 0.15 - canopy * 0.08 + refuge * 0.04,
    0.72,
    1.03,
  );
  out.sunMultiplier = clamp(
    0.96 - canopy * 0.25 - blackwater * 0.23 - sediment * 0.1,
    0.36,
    0.98,
  );
  out.sedimentOpacity = 0.3 + sediment * 0.26 + blackwater * 0.12;
  return out;
}
