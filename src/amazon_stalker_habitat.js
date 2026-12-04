import { Matrix4 } from "three";
import { bodyRadius } from "./collision.js";
import { NURSERY } from "./nursery_rules.js";
import { AMAZON_STALKER } from "./amazon_stalker_rules.js";
import {
  AMAZON_WORLD,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
} from "./amazon_config.js";

const finitePoint = (point) =>
  point && [point.x, point.y, point.z].every(Number.isFinite);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const BODY_SAMPLES = Object.freeze([-0.38, -0.19, 0, 0.19, 0.38]);
const EMPTY_COVER = Object.freeze({ covered: false, coverage: 0, clumps: 0 });

/** 只保存实际落成的高层株体；缩进叶冠内部，不以渲染批包围盒充当隐蔽区。 */
export function createAmazonConcealmentField({
  cellSize = 32,
  maxFits = 8192,
} = {}) {
  if (
    !(
      cellSize > 0 &&
      Number.isFinite(cellSize) &&
      Number.isInteger(maxFits) &&
      maxFits > 0
    )
  )
    throw new RangeError("Concealment cell size must be positive");
  const cells = new Map(),
    fits = [],
    key = (x, y, z) => `${x}/${y}/${z}`;
  let sealed = false,
    disposed = false;

  function addFit({ bounds, matrix, localBounds, layer, height } = {}) {
    if (disposed || sealed) return false;
    if (layer !== "high" || !(height >= 8)) return false;
    if (fits.length >= maxFits)
      throw new RangeError("Concealment field capacity exceeded");
    if (
      !finitePoint(bounds?.min) ||
      !finitePoint(bounds?.max) ||
      !finitePoint(localBounds?.min) ||
      !finitePoint(localBounds?.max) ||
      !matrix?.elements?.every(Number.isFinite)
    )
      throw new TypeError("Concealment fits require finite accepted geometry");
    const determinant = matrix.determinant();
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12)
      throw new RangeError("Concealment fit transform must be invertible");
    const inverse = new Matrix4().copy(matrix).invert(),
      elements = inverse.elements,
      fit = {
        inverse: [...elements],
        min: { ...localBounds.min },
        max: { ...localBounds.max },
        // 叶冠边缘、根茎空隙以及风振外沿不承诺遮蔽。
        centerX: (localBounds.min.x + localBounds.max.x) * 0.5,
        centerZ: (localBounds.min.z + localBounds.max.z) * 0.5,
        radiusX: (localBounds.max.x - localBounds.min.x) * 0.34,
        radiusZ: (localBounds.max.z - localBounds.min.z) * 0.34,
        localRadiusX: Math.hypot(elements[0], elements[4], elements[8]),
        localRadiusY: Math.hypot(elements[1], elements[5], elements[9]),
        localRadiusZ: Math.hypot(elements[2], elements[6], elements[10]),
      };
    if (!(fit.radiusX > 0 && fit.radiusZ > 0 && fit.max.y > fit.min.y))
      throw new RangeError("Concealment canopy must have positive dimensions");
    const cellCount =
      (Math.floor(bounds.max.x / cellSize) -
        Math.floor(bounds.min.x / cellSize) +
        1) *
      (Math.floor(bounds.max.y / cellSize) -
        Math.floor(bounds.min.y / cellSize) +
        1) *
      (Math.floor(bounds.max.z / cellSize) -
        Math.floor(bounds.min.z / cellSize) +
        1);
    if (!(cellCount > 0 && cellCount <= 512))
      throw new RangeError("Concealment fit spans too many cells");
    const index = fits.length;
    fits.push(fit);
    for (
      let x = Math.floor(bounds.min.x / cellSize);
      x <= Math.floor(bounds.max.x / cellSize);
      x++
    )
      for (
        let y = Math.floor(bounds.min.y / cellSize);
        y <= Math.floor(bounds.max.y / cellSize);
        y++
      )
        for (
          let z = Math.floor(bounds.min.z / cellSize);
          z <= Math.floor(bounds.max.z / cellSize);
          z++
        ) {
          const cell = key(x, y, z);
          if (!cells.has(cell)) cells.set(cell, []);
          cells.get(cell).push(index);
        }
    return true;
  }

  function query(position, length, { forward, out = {} } = {}) {
    Object.assign(out, EMPTY_COVER);
    if (
      disposed ||
      !finitePoint(position) ||
      !(length > 0 && Number.isFinite(length))
    )
      return out;
    let dx = 0,
      dy = 0,
      dz = -1;
    if (finitePoint(forward)) {
      const scale = Math.max(
        Math.abs(forward.x),
        Math.abs(forward.y),
        Math.abs(forward.z),
      );
      if (scale > 1e-9) {
        // 先缩放再单位化，零朝向和极大有限分量都不能把身体采样坍缩到中心。
        const x = forward.x / scale,
          y = forward.y / scale,
          z = forward.z / scale,
          magnitude = Math.hypot(x, y, z);
        dx = x / magnitude;
        dy = y / magnitude;
        dz = z / magnitude;
      }
    }
    const radius = bodyRadius(length),
      touched = new Set();
    let hits = 0,
      centerCovered = false;
    for (const fraction of BODY_SAMPLES) {
      const distance = length * fraction,
        x = position.x + dx * distance,
        y = position.y + dy * distance,
        z = position.z + dz * distance,
        candidates = cells.get(
          key(
            Math.floor(x / cellSize),
            Math.floor(y / cellSize),
            Math.floor(z / cellSize),
          ),
        );
      let hidden = false;
      for (const index of candidates || []) {
        const fit = fits[index],
          e = fit.inverse,
          lx = e[0] * x + e[4] * y + e[8] * z + e[12],
          ly = e[1] * x + e[5] * y + e[9] * z + e[13],
          lz = e[2] * x + e[6] * y + e[10] * z + e[14],
          ry = (radius + 0.2) * fit.localRadiusY,
          height = fit.max.y - fit.min.y,
          rx = fit.radiusX - (radius + 0.2) * fit.localRadiusX,
          rz = fit.radiusZ - (radius + 0.2) * fit.localRadiusZ;
        if (
          rx > 0 &&
          rz > 0 &&
          ly - ry >= fit.min.y + height * 0.1 &&
          ly + ry <= fit.max.y - height * 0.12 &&
          ((lx - fit.centerX) / rx) ** 2 + ((lz - fit.centerZ) / rz) ** 2 <= 1
        ) {
          hidden = true;
          touched.add(index);
        }
      }
      if (hidden) hits++;
      if (fraction === 0) centerCovered = hidden;
    }
    out.coverage = hits / BODY_SAMPLES.length;
    out.covered = centerCovered && hits >= 4;
    out.clumps = touched.size;
    return out;
  }

  return {
    addFit,
    query,
    seal() {
      sealed = true;
      return this;
    },
    get stats() {
      return { fits: fits.length, cells: cells.size, sealed, disposed };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      sealed = true;
      cells.clear();
      fits.length = 0;
    },
  };
}

/** 只生成解析水域候选；调用者仍须用实际三角面、完整身体与扫掠边验证。 */
export function amazonStalkerWaypointCandidates({
  length = AMAZON_STALKER.length,
  radius = bodyRadius(length),
  stationStep = 90,
  surfaceCentreDepth = AMAZON_STALKER.surfaceCentreDepth,
  heightAt = amazonSeabedHeight,
} = {}) {
  if (
    ![length, radius, stationStep, surfaceCentreDepth].every(
      (value) => value > 0 && Number.isFinite(value),
    )
  )
    throw new RangeError("Stalker waypoint dimensions must be positive");
  const padding = Math.max(length * 0.52, radius) + 8,
    maxZ = Math.min(
      AMAZON_LAYOUT.maxRouteZ,
      NURSERY.predatorShoreLimit - padding,
    ),
    minZ = Math.max(AMAZON_LAYOUT.minRouteZ, AMAZON_WORLD.minZ + padding),
    stations = new Set([maxZ, minZ, ...AMAZON_LAYOUT.crossings]),
    points = [];
  for (let z = maxZ; z >= minZ; z -= stationStep) stations.add(z);
  for (const z of [...stations]
    .filter((z) => z >= minZ && z <= maxZ)
    .sort((a, b) => b - a)) {
    const waterways = [
      ...amazonWaterways(z),
      { ...amazonCentralChannel(z), id: "root_gallery" },
    ];
    for (const waterway of waterways) {
      const x = waterway.center,
        floor = heightAt(x, z),
        island = amazonIslandBounds(z),
        underIsland = island && x > island.left && x < island.right,
        roof = underIsland ? amazonIslandCeiling(x, z) : AMAZON_WORLD.surfaceY,
        low = floor + radius + 5,
        high = underIsland ? roof - radius - 5 : -surfaceCentreDepth;
      if (!Number.isFinite(low) || !(high - low >= 8)) continue;
      const waterDepth = high - low;
      for (const [depthBand, mix] of [
        ["upper", 0.78],
        ["middle", 0.48],
        ["bed", 0.12],
      ]) {
        points.push(
          Object.freeze({
            id: `${waterway.id}:${z}:${depthBand}`,
            x,
            y: low + waterDepth * mix,
            z,
            waterway: waterway.id,
            side: waterway.side ?? 0,
            depthBand,
          }),
        );
      }
    }
  }
  return points;
}

/** 从已验过真实净空的点中换选远处目的地，不返回固定巢穴或修改当前位置。 */
export function selectAmazonStalkerWaypoint(
  validated,
  position,
  { random = Math.random, previousId = null, minDistance = 180 } = {},
) {
  if (!finitePoint(position) || !(minDistance >= 0)) return null;
  const usable = validated.filter(
    (point) => finitePoint(point) && point.id !== previousId,
  );
  if (!usable.length) return null;
  const distance = (point) =>
      Math.hypot(
        point.x - position.x,
        point.y - position.y,
        point.z - position.z,
      ),
    distant = usable.filter((point) => distance(point) >= minDistance);
  if (!distant.length)
    return usable.reduce((best, point) =>
      distance(point) > distance(best) ? point : best,
    );
  const draw = random(),
    index = Math.floor(
      clamp(Number.isFinite(draw) ? draw : 0, 0, 1 - Number.EPSILON) *
        distant.length,
    );
  return distant[index];
}
