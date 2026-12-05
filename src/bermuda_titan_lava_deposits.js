export const TITAN_LAVA_DEPOSITS = Object.freeze({
  poolCooling: 3.5,
  poolHotThreshold: 0.25,
  crustDuration: 9,
  fadeStart: 15,
  depositLifetime: 22,
  maxPools: 4,
});

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

function placement(geometry) {
  const row = Math.floor(geometry.rows / 2),
    column = Math.floor(geometry.columns / 2),
    middle = row * geometry.columns + column,
    center = geometry.vertices[middle],
    dx0 = geometry.vertices[middle - 1],
    dx1 = geometry.vertices[middle + 1],
    dz0 = geometry.vertices[middle - geometry.columns],
    dz1 = geometry.vertices[middle + geometry.columns],
    ux = dx1.x - dx0.x,
    uy = dx1.y - dx0.y,
    uz = dx1.z - dx0.z,
    vx = dz1.x - dz0.x,
    vy = dz1.y - dz0.y,
    vz = dz1.z - dz0.z,
    nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx,
    n = (ny < 0 ? -1 : 1) * (Math.hypot(nx, ny, nz) || 1);
  const radius = Math.max(
    ...geometry.footprint.map((p) =>
      Math.hypot(p.x - center.x, p.z - center.z),
    ),
  );
  return {
    center: { ...center },
    normal: { x: nx / n, y: ny / n, z: nz / n },
    radius,
  };
}

// Each bed is anchored to a landed stream. Subsequent aiming and flights alone
// cannot move, multiply or reheat a deposit.
export function createTitanLavaDeposits({ createGeometry, cellClear }) {
  const records = new Map();
  const config = TITAN_LAVA_DEPOSITS;
  function roomFor(siteId) {
    return (
      records.has(siteId) ||
      records.size < config.maxPools ||
      [...records.values()].some((r) => !r.harmful)
    );
  }
  function land(stream, site, clock) {
    let record = records.get(stream.sheet.siteId);
    if (!record) {
      if (records.size >= config.maxPools) {
        const oldest = [...records.values()]
          .filter((r) => !r.harmful)
          .sort((a, b) => a.lastFeed - b.lastFeed)[0];
        if (!oldest) return;
        records.delete(oldest.siteId);
      }
      record = {
        id: `pool_${stream.id}`,
        siteId: stream.sheet.siteId,
        sector: stream.sheet.sector,
        floorAt: site?.floorAt,
        harmful: true,
      };
      records.set(record.siteId, record);
    }
    record.stream = stream;
    record.lastFeed = clock;
    if (record.sheet !== stream.sheet) {
      record.sheet = stream.sheet;
      record.geometry = null;
      record.coverKey = null;
      record.placement = null;
    }
  }
  function step(clock, tailDuration, coverKey) {
    const snapshots = [];
    for (const r of records.values()) {
      const stream = r.stream;
      if (!stream.blocked) {
        r.lastFeed =
          stream.stopTime === null
            ? clock
            : Math.min(clock, stream.stopTime + tailDuration);
      }
      const age = Math.max(0, clock - r.lastFeed);
      if (age >= config.depositLifetime - 1e-8) {
        records.delete(r.siteId);
        continue;
      }
      const temperature = clamp(1 - age / config.poolCooling),
        crusting = smooth(age / config.crustDuration),
        harmful = temperature > config.poolHotThreshold;
      r.harmful = harmful;
      const make = (heat) =>
        createGeometry(r.sheet, {
          id: r.id,
          floorAt: r.floorAt,
          temperature: heat,
        });
      if (r.coverKey !== coverKey) {
        const hot = make(1);
        r.coverClear =
          !cellClear ||
          hot.cells.every((c) =>
            cellClear(c, { kind: "lava", deposit: true, originGrace: false }),
          );
        r.coverKey = coverKey;
        r.placement = placement(hot);
        if (temperature === 1) {
          r.geometry = hot;
          r.geometryHeat = 1;
        }
      }
      if (!r.coverClear) continue;
      if (!r.geometry || r.geometryHeat !== temperature) {
        r.geometry = make(temperature);
        r.geometryHeat = temperature;
      }
      snapshots.push({
        id: r.id,
        siteId: r.siteId,
        sector: r.sector,
        ...r.placement,
        geometry: r.geometry,
        stage: harmful
          ? "molten"
          : age < config.crustDuration
            ? "crusting"
            : "basalt",
        temperature,
        incandescence: 1 - crusting,
        age,
        opacity:
          (1 - 0.2 * crusting) *
          (1 -
            smooth(
              (age - config.fadeStart) /
                (config.depositLifetime - config.fadeStart),
            )),
        remaining: config.depositLifetime - age,
        feeding:
          !stream.blocked &&
          (stream.stopTime === null ||
            clock < stream.stopTime + tailDuration - 1e-8),
        harmful,
        coverClear: true,
      });
    }
    return snapshots;
  }
  return {
    land,
    step,
    roomFor,
    reset: () => records.clear(),
    hotSectors: () =>
      [...records.values()].filter((r) => r.harmful).map((r) => r.sector),
  };
}
