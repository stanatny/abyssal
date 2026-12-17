// 局部沙脊、冲刷槽与沉积透镜共用确定性场；开阔海床保留在地形区之间。
const profiles = {
  hawaii: { seed: 17, amplitude: 2.4, direction: 0.35 },
  atlantis: { seed: 29, amplitude: 2.0, direction: -0.4 },
  bermuda: { seed: 43, amplitude: 2.5, direction: 0.7 },
  mariana: { seed: 59, amplitude: 1.8, direction: -0.25 },
  europa: { seed: 71, amplitude: 1.5, direction: 0.45 },
  penglai: { seed: 89, amplitude: 2.2, direction: 0.2 },
  odyssey: { seed: 101, amplitude: 2.4, direction: -0.6 },
};
const cell = 160,
  minCellX = -7,
  maxCellX = 7,
  minCellZ = -21,
  maxCellZ = 2;
const smooth = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
function random(x, z, seed) {
  let n = Math.imul(x + 713, 374761393) ^ Math.imul(z + 1789, 668265263) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const fields = Object.fromEntries(
  Object.entries(profiles).map(([region, p]) => {
    const rows = [];
    for (let z = minCellZ; z <= maxCellZ; z++) {
      const row = [];
      for (let x = minCellX; x <= maxCellX; x++) {
        if (random(x, z, p.seed) < 0.28) {
          row.push(null);
          continue;
        }
        const a = p.direction + (random(x, z, p.seed + 1) - 0.5) * 1.3;
        row.push(
          Object.freeze({
            x: (x + 0.5) * cell + (random(x, z, p.seed + 2) - 0.5) * 44,
            z: (z + 0.5) * cell + (random(x, z, p.seed + 3) - 0.5) * 44,
            rx: 67 + random(x, z, p.seed + 4) * 28,
            rz: 60 + random(x, z, p.seed + 5) * 32,
            c: Math.cos(a),
            s: Math.sin(a),
            wave: 54 + random(x, z, p.seed + 6) * 28,
            phase: random(x, z, p.seed + 7) * Math.PI * 2,
            kind: Math.floor(random(x, z, p.seed + 8) * 3),
            amplitude: p.amplitude * (0.65 + 0.35 * random(x, z, p.seed + 9)),
          }),
        );
      }
      rows.push(Object.freeze(row));
    }
    return [region, Object.freeze(rows)];
  }),
);

/** 矩形支撑床与完整缓冲带内保持连续；边界不产生台阶。 */
export function preserveSeabedArea(x, z, bounds, blend = 24) {
  const dx = Math.max(bounds.minX - x, x - bounds.maxX, 0);
  const dz = Math.max(bounds.minZ - z, z - bounds.maxZ, 0);
  return smooth(Math.hypot(dx, dz) / blend);
}

/** 返回真实海床的附加高度，单位为世界米；不读取时钟或修改地图状态。 */
export function seabedRelief(region, x, z, baseY) {
  if (!fields[region]) throw Error("Unknown seabed relief region");
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(baseY))
    throw Error("Seabed relief requires finite coordinates");
  const wet = smooth((-baseY - 18) / 30);
  if (!wet) return 0;
  const ix = Math.floor(x / cell),
    iz = Math.floor(z / cell),
    rows = fields[region];
  let height = 0;
  for (let j = iz - 1; j <= iz + 1; j++) {
    const row = rows[j - minCellZ];
    if (!row) continue;
    for (let i = ix - 1; i <= ix + 1; i++) {
      const p = row[i - minCellX];
      if (!p) continue;
      const dx = x - p.x,
        dz = z - p.z,
        u = dx * p.c + dz * p.s,
        v = -dx * p.s + dz * p.c;
      const q = (u / p.rx) ** 2 + (v / p.rz) ** 2;
      if (q >= 1) continue;
      const envelope = (1 - q) ** 3;
      const bend = u + 8 * Math.sin(v / 55 + p.phase),
        phase = (bend * Math.PI * 2) / p.wave + p.phase;
      let shape;
      if (p.kind === 0)
        shape =
          0.64 * Math.sin(phase) +
          0.17 * Math.sin(phase * 0.57 + v / 70) +
          0.12;
      else if (p.kind === 1)
        shape = 0.55 + 0.25 * Math.sin((u + v * 0.3) / 45 + p.phase);
      else
        shape =
          -0.74 * Math.exp(-((bend / 27) ** 2)) +
          0.22 * Math.exp(-(((bend - 36) / 31) ** 2));
      height += p.amplitude * envelope * shape;
    }
  }
  return wet * height;
}

/** 制作与验证可读取不可变地形区，不在产品中暴露调试入口。 */
export function seabedReliefFields(region) {
  if (!fields[region]) throw Error("Unknown seabed relief region");
  return Object.freeze(fields[region].flat().filter(Boolean));
}
