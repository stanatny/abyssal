import { Vector3, Quaternion } from "three";
import { bodyOffsets, bodyRadius } from "./collision.js";
import { bodyTerrainFloor } from "./terrain_contact.js";
import { NURSERY } from "./nursery_rules.js";
import { AMAZON_STALKER } from "./amazon_stalker_rules.js";
import {
  AMAZON_WORLD,
  AMAZON_LAYOUT,
  amazonChannels,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
} from "./amazon_config.js";
import {
  amazonStalkerWaypointCandidates,
  selectAmazonStalkerWaypoint,
} from "./amazon_stalker_habitat.js";
import {
  stalkerTerrainSignature,
  stalkerColliderSignature,
  stalkerGraphSignature,
} from "./amazon_stalker_terrain_signature.js";
import bakedNavigation from "./assets/models/amazon_stalker_navigation.json" with { type: "json" };

export const STALKER_NAVIGATION_SCHEMA =
  "amazon-stalker-full-capsule-v2-submerged-centre";
export const stalkerNavigationWorld = () => ({
  world: AMAZON_WORLD,
  layout: AMAZON_LAYOUT,
  nursery: NURSERY,
});

/** 烘焙必须按已测模型包络和共享体长；显式半径只能更保守，不能压缩胸鳍碰撞。 */
export function stalkerNavigationBakeDimensions(
  bounds,
  {
    length = AMAZON_STALKER.length,
    radius,
    surfaceCentreDepth = AMAZON_STALKER.surfaceCentreDepth,
  } = {},
) {
  const radial =
    bounds?.radius ??
    (bounds?.min && bounds?.max
      ? Math.max(
          Math.abs(bounds.min.x),
          Math.abs(bounds.max.x),
          Math.abs(bounds.min.y),
          Math.abs(bounds.max.y),
        ) + 0.045
      : NaN);
  if (
    ![length, radial, surfaceCentreDepth].every(
      (value) => value > 0 && Number.isFinite(value),
    )
  )
    throw new RangeError("Baked navigation requires finite model dimensions");
  const actualRadius = Math.max(7.8, radial * length),
    selectedRadius = radius ?? actualRadius;
  if (!Number.isFinite(selectedRadius) || selectedRadius < actualRadius - 1e-8)
    throw new RangeError(
      "Baked navigation radius cannot shrink the model envelope",
    );
  return { length, radius: selectedRadius, actualRadius, surfaceCentreDepth };
}

const DEFAULT_HEADING = new Vector3(0, 0, -1),
  finitePoint = (point) =>
    point && [point.x, point.y, point.z].every(Number.isFinite);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const toVector = (point) => new Vector3(point.x, point.y, point.z);

/** 稀疏的实际身体航图只在建图期建立；追击不扫描地形或全图两两连边。 */
export function createStalkerNavigation({
  length = AMAZON_STALKER.length,
  radius = bodyRadius(length),
  heightAt = amazonSeabedHeight,
  blocked = () => false,
  clearPose,
  maxPitch = 0.62,
  surfaceCentreDepth = AMAZON_STALKER.surfaceCentreDepth,
  baked = bakedNavigation,
} = {}) {
  if (
    ![length, radius, maxPitch, surfaceCentreDepth].every(
      (value) => value > 0 && Number.isFinite(value),
    )
  )
    throw new RangeError("Stalker navigation dimensions must be positive");
  const physicalLength = (length * 0.52) / 0.42,
    turning = Array.from(
      { length: 8 },
      (_, i) =>
        new Vector3(
          Math.sin((i * Math.PI) / 4),
          0,
          -Math.cos((i * Math.PI) / 4),
        ),
    ),
    extent = Math.max(0, length * 0.52 - radius),
    maxZ = NURSERY.predatorShoreLimit - 2,
    safeCenterZ = NURSERY.predatorShoreLimit - length * 0.52 - radius,
    navigation = {
      points: [],
      edges: [],
      diagnostics: {
        prepared: false,
        candidates: 0,
        accepted: 0,
        components: [],
        rejectedEdges: 0,
        testedEdges: 0,
        length,
        radius,
        physicalLength,
        surfaceCentreDepth,
      },
    };
  let prepared = false,
    disposed = false,
    preparing = false,
    adjacency = [];

  async function prepareBaked({ terrainRoot, colliders } = {}) {
    if (disposed) return false;
    if (prepared) return true;
    if (
      !baked ||
      ![1, 2].includes(baked.schema) ||
      baked.clearanceSchema !== STALKER_NAVIGATION_SCHEMA ||
      baked.length !== length ||
      !Number.isFinite(baked.radius) ||
      !(radius <= baked.radius) ||
      baked.maxPitch !== maxPitch ||
      baked.surfaceCentreDepth !== surfaceCentreDepth ||
      JSON.stringify(baked.world) !==
        JSON.stringify(stalkerNavigationWorld()) ||
      !terrainRoot ||
      !Array.isArray(colliders) ||
      (baked.schema === 2 &&
        (!Array.isArray(baked.variants) || baked.variants.length > 8))
    )
      return false;
    let terrainHash, colliderHash, graphHash;
    try {
      [terrainHash, colliderHash] = await Promise.all([
        stalkerTerrainSignature(terrainRoot),
        stalkerColliderSignature(colliders),
      ]);
    } catch {
      navigation.diagnostics.bakedRejected = "signature-unavailable";
      return false;
    }
    if (disposed || prepared) return prepared;
    const candidates = [baked, ...(baked.schema === 2 ? baked.variants : [])],
      matches = candidates.filter(
        (variant) =>
          variant &&
          variant.terrainHash === terrainHash &&
          variant.colliderHash === colliderHash,
      );
    // 不同 JS 引擎可能生成末位不同的双精度碰撞值。每个版本必须持有自己
    // 在相同实际几何上完成的图，不能让另一个几何签名绕过原图的精确校验。
    if (matches.length !== 1) {
      navigation.diagnostics.bakedRejected = "geometry-signature";
      return false;
    }
    const graph = matches[0];
    if (
      !Array.isArray(graph.points) ||
      !Array.isArray(graph.edges) ||
      !graph.points.length ||
      graph.points.length > 2500 ||
      graph.edges.length > 20000 ||
      !/^[a-f0-9]{64}$/.test(graph.graphHash || "")
    )
      return false;
    try {
      graphHash = await stalkerGraphSignature(graph.points, graph.edges);
    } catch {
      navigation.diagnostics.bakedRejected = "signature-unavailable";
      return false;
    }
    if (disposed || prepared) return prepared;
    if (graphHash !== graph.graphHash) {
      navigation.diagnostics.bakedRejected = "graph-signature";
      return false;
    }
    const points = [],
      links = graph.points.map(() => []),
      edges = [],
      edgeKeys = new Set(),
      turnPadding = Math.max(length * 0.52, baked.radius) + 4,
      bakedSafeZ = NURSERY.predatorShoreLimit - length * 0.52 - baked.radius;
    for (const row of graph.points) {
      if (
        !Array.isArray(row) ||
        row.length !== 6 ||
        !row.slice(0, 3).every(Number.isFinite) ||
        !row.slice(3).every((value) => typeof value === "string")
      )
        return false;
      const point = new Vector3(row[0], row[1], row[2]);
      if (
        point.x < AMAZON_WORLD.minX + turnPadding - 1e-8 ||
        point.x > AMAZON_WORLD.maxX - turnPadding + 1e-8 ||
        point.z < AMAZON_WORLD.minZ + turnPadding - 1e-8 ||
        point.z > bakedSafeZ + 1e-8 ||
        point.y < -AMAZON_WORLD.maxDepth + baked.radius + 1 - 1e-8 ||
        point.y > -surfaceCentreDepth + 1e-8
      )
        return false;
      Object.assign(point, { id: row[3], waterway: row[4], depthBand: row[5] });
      points.push(point);
    }
    for (const edge of graph.edges) {
      if (
        !Array.isArray(edge) ||
        edge.length !== 2 ||
        edge[0] === edge[1] ||
        !edge.every(
          (index) =>
            Number.isInteger(index) && index >= 0 && index < points.length,
        )
      )
        return false;
      const [a, b] = edge,
        span = points[a].distanceTo(points[b]),
        edgeKey = `${Math.min(a, b)}/${Math.max(a, b)}`;
      if (
        !Number.isFinite(span) ||
        span < 5 - 1e-8 ||
        span > 135 + 1e-8 ||
        Math.abs(points[a].y - points[b].y) >
          span * Math.sin(maxPitch) + 1e-8 ||
        edgeKeys.has(edgeKey)
      )
        return false;
      edgeKeys.add(edgeKey);
      links[a].push({ index: b, span });
      links[b].push({ index: a, span });
      edges.push([a, b]);
    }
    const visited = new Set([0]),
      queue = [0];
    for (let i = 0; i < queue.length; i++)
      for (const edge of links[queue[i]])
        if (!visited.has(edge.index)) {
          visited.add(edge.index);
          queue.push(edge.index);
        }
    if (visited.size !== points.length) return false;
    navigation.points.push(...points);
    navigation.edges.push(...edges);
    adjacency = links;
    prepared = true;
    Object.assign(navigation.diagnostics, graph.diagnostics, {
      prepared: true,
      length,
      radius,
      physicalLength,
      surfaceCentreDepth,
      backend: "baked",
      bakedVariant: graph.id || "primary",
      validatedRadius: baked.radius,
      terrainHash,
      colliderHash,
      graphHash,
      retained: points.length,
    });
    delete navigation.diagnostics.bakedRejected;
    return true;
  }

  function poseClear(point, heading, contacts = true) {
    if (!finitePoint(point) || !finitePoint(heading)) return false;
    const vertical = radius + Math.abs(heading.y) * extent;
    if (
      point.x - radius - Math.abs(heading.x) * extent < AMAZON_WORLD.minX + 4 ||
      point.x + radius + Math.abs(heading.x) * extent > AMAZON_WORLD.maxX - 4 ||
      point.z - radius - Math.abs(heading.z) * extent < AMAZON_WORLD.minZ + 4 ||
      point.z + radius + Math.abs(heading.z) * extent > maxZ ||
      point.z > safeCenterZ ||
      point.y - vertical < -AMAZON_WORLD.maxDepth + 1 ||
      // 水面不是实心屋顶；巨兽中心留在水下，头背可正常破水，岛顶仍由实体扫掠阻挡。
      point.y > -surfaceCentreDepth
    )
      return false;
    const floor = bodyTerrainFloor(point.x, point.z, {
      heightAt,
      radius,
      length: physicalLength,
      forward: heading,
      margin: 0.8,
    });
    if (!(point.y >= floor)) return false;
    if (clearPose && !clearPose(point, heading)) return false;
    if (!contacts) return true;
    for (const offset of bodyOffsets({
      radius,
      length: physicalLength,
      forward: heading,
    })) {
      const p = new Vector3(
        point.x + offset.x,
        point.y + offset.y,
        point.z + offset.z,
      );
      if (blocked(p, p, radius)) return false;
    }
    return true;
  }

  function clearSegment(from, to, suppliedHeading) {
    if (disposed || !finitePoint(from) || !finitePoint(to)) return false;
    const heading = suppliedHeading
        ? toVector(suppliedHeading)
        : toVector(to).sub(from),
      span = distance(from, to);
    if (heading.lengthSq() < 1e-10) heading.copy(DEFAULT_HEADING);
    else heading.normalize();
    if (
      span > 1e-8 &&
      Math.abs((to.y - from.y) / span) > Math.sin(maxPitch) + 1e-8
    )
      return false;
    if (!poseClear(from, heading, false) || !poseClear(to, heading, false))
      return false;
    const body = bodyOffsets({
      radius,
      length: physicalLength,
      forward: heading,
    });
    for (const offset of body) {
      const start = new Vector3(
          from.x + offset.x,
          from.y + offset.y,
          from.z + offset.z,
        ),
        end = new Vector3(to.x + offset.x, to.y + offset.y, to.z + offset.z);
      if (blocked(start, end, radius)) return false;
    }
    const steps = Math.max(1, Math.ceil(span / 4)),
      point = new Vector3();
    for (let i = 1; i < steps; i++) {
      point.copy(from).lerp(to, i / steps);
      if (!poseClear(point, heading, false)) return false;
    }
    return true;
  }

  function clearPoseTransition(from, to, oldRotation, rotation) {
    if (disposed || !finitePoint(from) || !finitePoint(to)) return false;
    const span = distance(from, to),
      angle = oldRotation.angleTo(rotation),
      steps = Math.max(1, Math.ceil(span / 0.5), Math.ceil(angle / 0.01));
    if (!Number.isFinite(angle) || steps > 64) return false;
    const point = new Vector3(),
      direction = new Vector3(),
      orientation = new Quaternion(),
      start = new Vector3(),
      end = new Vector3(),
      padding = extent * (1 - Math.cos(angle / steps / 2));
    let previousBody = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      point.copy(from).lerp(to, t);
      orientation.copy(oldRotation).slerp(rotation, t);
      direction.set(0, 0, -1).applyQuaternion(orientation).normalize();
      if (!poseClear(point, direction, false)) return false;
      const body = bodyOffsets({
        radius,
        length: physicalLength,
        forward: direction,
      }).map((offset) => ({
        x: point.x + offset.x,
        y: point.y + offset.y,
        z: point.z + offset.z,
      }));
      for (let j = 0; j < body.length; j++) {
        start.copy(previousBody?.[j] || body[j]);
        end.copy(body[j]);
        // 圆弧与弦的最大偏差只增加保守余量，不削减原25.2m完整包络。
        if (blocked(start, end, radius + padding)) return false;
      }
      previousBody = body;
    }
    return true;
  }

  function candidatePoints() {
    const candidates = amazonStalkerWaypointCandidates({
        length,
        radius,
        heightAt,
        surfaceCentreDepth,
      }),
      more = [],
      seen = new Set();
    const append = (x, z, label, side = 0) => {
      const island = amazonIslandBounds(z),
        underIsland = island && x > island.left && x < island.right,
        roof = underIsland ? amazonIslandCeiling(x, z) : AMAZON_WORLD.surfaceY,
        low = heightAt(x, z) + radius + 7,
        high = underIsland ? roof - radius - 7 : -surfaceCentreDepth,
        span = high - low;
      if (!(span > 8)) return;
      const levels = Math.max(1, Math.ceil(span / 55));
      for (let i = 0; i <= levels; i++)
        more.push({
          x,
          y: low + (span * i) / levels,
          z,
          waterway: label,
          side,
          depthBand: `level_${i}`,
        });
    };
    for (const base of candidates)
      if (base.depthBand === "middle")
        append(base.x, base.z, base.waterway, base.side);
    for (const z of AMAZON_LAYOUT.crossings) {
      const arms = amazonChannels(z),
        span = arms[1].center - arms[0].center,
        steps = Math.ceil(span / 42);
      for (let i = 0; i <= steps; i++)
        append(arms[0].center + (span * i) / steps, z, `crossing_${z}`);
    }
    return [...candidates, ...more].filter((point) => {
      const key = `${point.x.toFixed(3)}/${point.y.toFixed(3)}/${point.z.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function* prepareSteps() {
    if (disposed || prepared) return navigation;
    if (preparing)
      throw new Error("Stalker navigation preparation is already active");
    preparing = true;
    try {
      const candidates = candidatePoints(),
        accepted = [],
        buckets = new Map(),
        cellSize = 112,
        key = (x, y, z) => `${x}/${y}/${z}`;
      navigation.diagnostics.candidates = candidates.length;
      for (let i = 0; i < candidates.length; i++) {
        if (disposed) return navigation;
        const candidate = candidates[i],
          point = toVector(candidate);
        if (turning.every((heading) => poseClear(point, heading))) {
          Object.assign(point, {
            id: `${candidate.waterway}:${i}`,
            waterway: candidate.waterway,
            depthBand: candidate.depthBand,
          });
          accepted.push(point);
        }
        if (i % 8 === 7) yield "stalker-navigation-pose";
      }
      const links = accepted.map(() => []),
        pairs = [];
      accepted.forEach((point, i) => {
        const cell = key(
          Math.floor(point.x / cellSize),
          Math.floor(point.y / cellSize),
          Math.floor(point.z / cellSize),
        );
        if (!buckets.has(cell)) buckets.set(cell, []);
        buckets.get(cell).push(i);
      });
      for (let i = 0; i < accepted.length; i++) {
        if (disposed) return navigation;
        const a = accepted[i],
          gx = Math.floor(a.x / cellSize),
          gy = Math.floor(a.y / cellSize),
          gz = Math.floor(a.z / cellSize),
          neighbors = [];
        for (let x = gx - 1; x <= gx + 1; x++)
          for (let y = gy - 1; y <= gy + 1; y++)
            for (let z = gz - 1; z <= gz + 1; z++) {
              for (const j of buckets.get(key(x, y, z)) || []) {
                if (j <= i) continue;
                const b = accepted[j],
                  span = a.distanceTo(b);
                if (
                  span > 135 ||
                  span < 5 ||
                  Math.abs(b.y - a.y) > span * Math.sin(maxPitch)
                )
                  continue;
                neighbors.push({ index: j, span });
              }
            }
        neighbors.sort((a, b) => a.span - b.span);
        // 各水平扇区和高差方向都保留候选，不让近邻堆满同一垂直水柱。
        const sectors = new Map();
        for (const candidate of neighbors) {
          const b = accepted[candidate.index],
            sector = `${Math.floor((Math.atan2(b.z - a.z, b.x - a.x) + Math.PI) / (Math.PI / 4))}/${Math.sign(b.y - a.y)}`,
            count = sectors.get(sector) || 0;
          if (count >= 2) continue;
          sectors.set(sector, count + 1);
          navigation.diagnostics.testedEdges++;
          if (clearSegment(a, b)) {
            links[i].push({ index: candidate.index, span: candidate.span });
            links[candidate.index].push({ index: i, span: candidate.span });
            pairs.push([i, candidate.index]);
          } else navigation.diagnostics.rejectedEdges++;
          if (navigation.diagnostics.testedEdges % 12 === 0)
            yield "stalker-navigation-edge";
        }
      }
      const visited = new Set(),
        components = [];
      for (let i = 0; i < accepted.length; i++) {
        if (visited.has(i)) continue;
        const component = [i];
        visited.add(i);
        for (let n = 0; n < component.length; n++)
          for (const next of links[component[n]])
            if (!visited.has(next.index)) {
              visited.add(next.index);
              component.push(next.index);
            }
        components.push(component);
      }
      components.sort((a, b) => b.length - a.length);
      const selected = components[0] || [],
        remap = new Map(selected.map((old, index) => [old, index]));
      navigation.points.push(...selected.map((i) => accepted[i]));
      adjacency = selected.map((old) =>
        links[old]
          .filter((edge) => remap.has(edge.index))
          .map((edge) => ({ index: remap.get(edge.index), span: edge.span })),
      );
      navigation.edges.push(
        ...pairs
          .filter(([a, b]) => remap.has(a) && remap.has(b))
          .map(([a, b]) => [remap.get(a), remap.get(b)]),
      );
      Object.assign(navigation.diagnostics, {
        prepared: true,
        accepted: accepted.length,
        components: components.map((group) => group.length),
        retained: navigation.points.length,
        waterways: [
          ...new Set(navigation.points.map((point) => point.waterway)),
        ],
      });
      prepared = true;
      return navigation;
    } finally {
      preparing = false;
    }
  }

  function connectors(point, backwards = false) {
    return navigation.points
      .map((p, index) => ({ index, span: distance(p, point) }))
      .sort((a, b) => a.span - b.span)
      .slice(0, 18)
      .filter((entry) =>
        backwards
          ? clearSegment(navigation.points[entry.index], point)
          : clearSegment(point, navigation.points[entry.index]),
      )
      .slice(0, 8);
  }

  function route(from, to) {
    if (!prepared || disposed || !finitePoint(from) || !finitePoint(to))
      return [];
    if (clearSegment(from, to)) return [toVector(to)];
    const starts = connectors(from),
      ends = new Map(
        connectors(to, true).map((entry) => [entry.index, entry.span]),
      );
    if (!starts.length || !ends.size) return [];
    const cost = new Float64Array(navigation.points.length).fill(Infinity),
      parent = new Int32Array(navigation.points.length).fill(-1),
      queue = [];
    for (const entry of starts) {
      cost[entry.index] = entry.span;
      queue.push({ index: entry.index, cost: entry.span });
    }
    let best = -1,
      bestCost = Infinity;
    while (queue.length) {
      queue.sort((a, b) => b.cost - a.cost);
      const next = queue.pop();
      if (next.cost !== cost[next.index] || next.cost > bestCost) continue;
      const tail = ends.get(next.index);
      if (tail !== undefined && next.cost + tail < bestCost) {
        best = next.index;
        bestCost = next.cost + tail;
      }
      for (const edge of adjacency[next.index]) {
        const candidate = next.cost + edge.span;
        if (candidate >= cost[edge.index]) continue;
        cost[edge.index] = candidate;
        parent[edge.index] = next.index;
        queue.push({ index: edge.index, cost: candidate });
      }
    }
    if (best < 0) return [];
    const path = [];
    while (best >= 0) {
      path.push(navigation.points[best].clone());
      best = parent[best];
    }
    path.reverse();
    path.push(toVector(to));
    return path;
  }

  function roamTarget(from, random = Math.random) {
    if (!prepared || disposed || !finitePoint(from)) return null;
    const point = selectAmazonStalkerWaypoint(navigation.points, from, {
      random,
    });
    return point?.clone() || null;
  }

  return Object.assign(navigation, {
    prepareBaked,
    prepareSteps,
    route,
    roamTarget,
    clearSegment,
    clearPoseTransition,
    clearPose(point, heading = DEFAULT_HEADING) {
      if (disposed || !finitePoint(heading)) return false;
      const direction = toVector(heading);
      if (direction.lengthSq() < 1e-10) direction.copy(DEFAULT_HEADING);
      else direction.normalize();
      return poseClear(point, direction);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      navigation.points.length = 0;
      navigation.edges.length = 0;
      adjacency.length = 0;
    },
  });
}
