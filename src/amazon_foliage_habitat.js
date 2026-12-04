import * as THREE from "three";
import { StaticSceneGroup } from "./static_scene_group.js";
import {
  AMAZON_WORLD as W,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";
import {
  AMAZON_FOLIAGE_KINDS,
  AMAZON_FOLIAGE_LOW_SWAY,
  acquireAmazonFoliage,
} from "./amazon_foliage_hf.js";
import { seedRunCourse } from "./amazon_seed_run.js";
import { createAmazonConcealmentField } from "./amazon_stalker_habitat.js";

const LIVING_GROVES = [
  [-382.6, -369],
  [427.9, -945],
  [36.8, -1270],
  [-326.4, -855],
  [461.2, -1730],
  [-51.7, -680],
];
const DEEP_GROVES = [
  [-78, -932],
  [78, -868],
  [-494.0123414330615, -1532],
  [-338.0123414330615, -1468],
  [357.4795396354455, -1850],
  [377.4795396354455, -2180],
];
const UP = new THREE.Vector3(0, 1, 0);
const STILL = Object.freeze({ value: 0 });
const LOW_LIMIT = 35000;
const HIGH_LIMIT = 6500;
const PRIORITY_HIGH_ROOTS = LIVING_GROVES.length * 9 + DEEP_GROVES.length * 4;
const CHUNK_SPAN = 48;
const NEAR_ENTER = 35;
const NEAR_LEAVE = 55;
const SHORE_MAX_SLOPE = 0.2;
// 匍匐叶垫只长在可支撑的缓坡，避免陡壁上显成悬空绿团。
const CREEPING_MAX_SLOPE = 1.2;
const CREEPING_NORMAL_MIN = 1.2;
const CREEPING_NORMAL_MAX = 4.5;
const FLOOR_GAP = 0.045;
const ROOF_GAP = 0.5;
const SWAY_PHASES = Object.freeze([-1, 0, 1]);
// 林岛顶的解析振幅为3.5+2.2m；这是全域保守下界，不是降采样的屋顶近似。
const MIN_ISLAND_ROOF = -29 - 3.5 - 2.2;

/** 全部可能任务点的局部林隙；只约束新软植被，不改变种子、攻击或任何实体。 */
export function amazonFoliageSeedClearances() {
  const volumes = [];
  for (const side of [-1, 1])
    for (const variant of [0, 1]) {
      const course = seedRunCourse(side, variant),
        prefix = `${side}:${variant}`;
      course.beds.forEach((bed, i) =>
        volumes.push({
          id: `${prefix}:bed:${i}`,
          kind: "bed",
          shape: "disk",
          x: bed.x,
          z: bed.z,
          radius: i ? 24 : 18,
        }),
      );
      volumes.push({
        id: `${prefix}:plug`,
        kind: "plug",
        shape: "disk",
        x: course.plug.x,
        z: course.plug.z,
        radius: 16,
      });
      volumes.push({
        id: `${prefix}:inlet`,
        kind: "inlet",
        shape: "capsule",
        ax: course.plug.x,
        az: course.plug.z,
        bx: course.beds[0].x,
        bz: course.beds[0].z,
        radius: 12,
      });
      const inward = course.source.x - side * 15;
      // 只给落果/漂流的上层水留窗；其下50–130m的床面仍能长满水草。
      volumes.push({
        id: `${prefix}:fruit`,
        kind: "fruit",
        shape: "box",
        minX: Math.min(course.source.x, inward) - 9,
        maxX: Math.max(course.source.x, inward) + 9,
        minZ: course.source.z - 17,
        maxZ: course.source.z + 26,
        minY: -16,
        maxY: 5,
      });
    }
  return volumes;
}
const SEED_CLEARANCES = amazonFoliageSeedClearances();

function pointRectangleDistanceSq(x, z, bounds) {
  const dx = Math.max(bounds.min.x - x, 0, x - bounds.max.x),
    dz = Math.max(bounds.min.z - z, 0, z - bounds.max.z);
  return dx * dx + dz * dz;
}

function segmentRectangleDistanceSq(ax, az, bx, bz, bounds) {
  const dx = bx - ax,
    dz = bz - az;
  let enter = 0,
    leave = 1,
    intersects = true;
  for (const [start, delta, low, high] of [
    [ax, dx, bounds.min.x, bounds.max.x],
    [az, dz, bounds.min.z, bounds.max.z],
  ]) {
    if (delta === 0) {
      if (start < low || start > high) intersects = false;
    } else {
      const a = (low - start) / delta,
        b = (high - start) / delta;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
  }
  if (intersects && enter <= leave) return 0;
  let distance = Math.min(
    pointRectangleDistanceSq(ax, az, bounds),
    pointRectangleDistanceSq(bx, bz, bounds),
  );
  const lengthSq = dx * dx + dz * dz;
  for (const x of [bounds.min.x, bounds.max.x])
    for (const z of [bounds.min.z, bounds.max.z]) {
      const t = lengthSq
        ? THREE.MathUtils.clamp(
            ((x - ax) * dx + (z - az) * dz) / lengthSq,
            0,
            1,
          )
        : 0;
      distance = Math.min(
        distance,
        (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2,
      );
    }
  return distance;
}

/** 包含两档完整叶面与风振的实际世界包络，不能只测根点距离。 */
export function amazonFoliageSeedProtection(bounds, volumes = SEED_CLEARANCES) {
  for (const volume of volumes) {
    if (volume.shape === "box") {
      if (
        bounds.max.x >= volume.minX &&
        bounds.min.x <= volume.maxX &&
        bounds.max.y >= volume.minY &&
        bounds.min.y <= volume.maxY &&
        bounds.max.z >= volume.minZ &&
        bounds.min.z <= volume.maxZ
      )
        return volume;
    } else {
      const minX =
          volume.shape === "disk" ? volume.x : Math.min(volume.ax, volume.bx),
        maxX =
          volume.shape === "disk" ? volume.x : Math.max(volume.ax, volume.bx),
        minZ =
          volume.shape === "disk" ? volume.z : Math.min(volume.az, volume.bz),
        maxZ =
          volume.shape === "disk" ? volume.z : Math.max(volume.az, volume.bz);
      if (
        bounds.max.x < minX - volume.radius ||
        bounds.min.x > maxX + volume.radius ||
        bounds.max.z < minZ - volume.radius ||
        bounds.min.z > maxZ + volume.radius
      )
        continue;
      const distance =
        volume.shape === "disk"
          ? pointRectangleDistanceSq(volume.x, volume.z, bounds)
          : segmentRectangleDistanceSq(
              volume.ax,
              volume.az,
              volume.bx,
              volume.bz,
              bounds,
            );
      if (distance <= volume.radius ** 2) return volume;
    }
  }
  return null;
}

function ceilingAt(x, z, emergent) {
  const island = amazonIslandBounds(z);
  if (island && x > island.left && x < island.right)
    return amazonIslandCeiling(x, z);
  return emergent ? Infinity : W.surfaceY;
}

// 只去掉同一实际坐标的UV/法线接缝副本；不取包围盒顶点，也不量化HF轮廓。
function fullVertices(asset) {
  const seen = new Set(),
    points = [];
  for (const geometry of [asset.geometry, asset.farGeometry]) {
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i),
        key = `${x},${y},${z}`;
      if (!seen.has(key)) {
        seen.add(key);
        points.push(x, y, z);
      }
    }
  }
  return new Float64Array(points);
}

function community(x, z) {
  const growth =
    Math.sin(x * 0.011 + z * 0.007) * 0.7 +
    Math.sin(z * 0.013 - x * 0.005) * 0.45;
  return growth > 0.02 ? "mayaca" : "sword";
}

function habitatAt(x, z) {
  for (const site of AMAZON_LAYOUT.basins)
    if (
      Math.abs(x - site.home[0]) < site.flatHalfWidth &&
      Math.abs(z - site.z) < site.flatHalfLength
    )
      return site.id;
  const central = amazonCentralChannel(z);
  if (Math.abs(x - central.center) < central.halfWidth + 25)
    return "root_gallery";
  const route = amazonWaterways(z).reduce((best, next) =>
    Math.abs(next.center - x) < Math.abs(best.center - x) ? next : best,
  );
  return route.tributary ? route.id : route.side < 0 ? "west_arm" : "east_arm";
}

/** 宽低HF叶垫按真实源宽高比统一缩放，不让岸坡的世界竖直跨度压扁株体。 */
export function amazonCreepingPatchScale(
  bounds,
  width,
  normalHeightMax = CREEPING_NORMAL_MAX,
) {
  const span = Math.max(
    bounds.max.x - bounds.min.x,
    bounds.max.z - bounds.min.z,
  );
  if (!(span > 0 && bounds.max.y > 0 && width > 0 && normalHeightMax > 0))
    throw new Error("Creeping patch dimensions must be positive");
  return Math.min(width / span, normalHeightMax / bounds.max.y);
}

/** 分段交错处理完整地图，35k上限也不会先耗尽南端而让北段缺草。 */
export function amazonFoliageLowRows(step = 8.8) {
  const rows = [],
    order = [];
  for (let z = W.minZ + 12; z < 105; z += step) rows.push(z);
  const stride = Math.ceil(rows.length / 7);
  for (let i = 0; i < stride; i++)
    for (let band = 0; band < 7; band++)
      if (band * stride + i < rows.length) order.push(rows[band * stride + i]);
  return order;
}

function* lowSites(random, surface) {
  const step = 8.8,
    floor = {};
  function site(x, z, companion) {
    const kind = random() < 0.8 ? "creeping_patch" : companion;
    return {
      x,
      z,
      kind,
      layer: "low",
      height:
        kind === "creeping_patch"
          ? CREEPING_NORMAL_MAX
          : kind === "mayaca"
            ? 4.2 + random() * 2.8
            : 4.8 + random() * 3.8,
      width: kind === "creeping_patch" ? 10 + random() * 2 : 12 + random() * 6,
    };
  }
  for (const z of amazonFoliageLowRows(step)) {
    for (let x = W.minX + 12; x < W.maxX - 12; x += step) {
      const px = x + (random() - 0.5) * 3,
        pz = z + (random() - 0.5) * 3;
      const dominant = community(px, pz);
      yield site(px, pz, dominant);
      const slope = surface.sample(px, pz, floor);
      // 陡岸适度补根点；不放大网格或改统计分母来制造满铺。
      if (Math.hypot(slope.dx, slope.dz) > 1.1 && random() < 0.65)
        yield site(px + step * 0.44, pz + step * 0.39, dominant);
    }
    yield null;
  }
}

function* shoreSites(random, surface) {
  for (let z = -80; z > W.minZ + 35; z -= 28)
    for (const channel of amazonWaterways(z))
      for (const side of [-1, 1]) {
        const dominant =
          Math.sin(z * 0.011 + channel.center * 0.006) > 0
            ? "arrowleaf"
            : "sedge";
        for (let n = 0; n < 3; n++)
          yield {
            x: channel.center + side * (channel.halfWidth + 5 + n * 6),
            z: z + (random() - 0.5) * 12,
            kind:
              random() < 0.75
                ? dominant
                : dominant === "sedge"
                  ? "arrowleaf"
                  : "sedge",
            layer: "shore",
            height: 4.5 + random() * 3.5,
            width: 13 + random() * 5,
            emergent: true,
          };
      }
  // 浅岸茎秆落在真实缓台，避免把陡坡法线当成植物向上方向。
  const at = {};
  for (let z = 104; z >= -220; z -= 16)
    for (const channel of amazonWaterways(z))
      for (const side of [-1, 1])
        for (const offset of [-8, 0, 8, 16, 24]) {
          const x = channel.center + side * (channel.halfWidth + offset),
            bed = surface.sample(x, z, at),
            depth = W.surfaceY - bed.y;
          if (
            depth < -8 ||
            depth > 12 ||
            Math.hypot(bed.dx, bed.dz) > SHORE_MAX_SLOPE
          )
            continue;
          yield {
            x,
            z,
            kind: Math.sin(x * 0.03 + z * 0.017) > 0 ? "arrowleaf" : "sedge",
            layer: "shore",
            height: 4.5 + random() * 3,
            width: 13 + random() * 5,
            emergent: true,
          };
        }
}

function* highSites(random) {
  const patches = [];
  for (let z = W.minZ + 42; z < 85; z += 44)
    for (let x = W.minX + 30; x < W.maxX - 30; x += 44) {
      const growth =
        Math.sin(x * 0.013 + z * 0.009) * 0.7 +
        Math.sin(z * 0.017 - x * 0.007) * 0.45;
      if (growth > -0.66) patches.push({ x, z });
    }
  LIVING_GROVES.forEach(([x, z]) => patches.push({ x, z, priority: true }));
  DEEP_GROVES.forEach(([x, z]) =>
    patches.push({ x, z, priority: true, crown: true }),
  );
  for (const patch of patches) {
    const dominant = Math.sin(patch.x * 0.006 + patch.z * 0.004) > -0.4;
    for (let n = 0; n < (patch.crown ? 4 : 9); n++) {
      const angle = n * 2.39996 + random() * 0.4,
        radius = n === 0 ? 0 : 10 + Math.sqrt(n / 8) * 11,
        kind =
          patch.priority || (random() < 0.73 ? dominant : !dominant)
            ? "cabomba"
            : "sword";
      yield {
        x:
          patch.x +
          (patch.crown ? (n % 2 ? 24 : -24) : Math.cos(angle) * radius),
        z:
          patch.z +
          (patch.crown ? (n < 2 ? -18 : 18) : Math.sin(angle) * radius),
        kind,
        layer: "high",
        crown: Boolean(patch.crown),
        schoolAnchor: patch.crown ? [patch.x, patch.z] : null,
        crownSlot: patch.crown ? n : null,
        priority: Boolean(patch.priority),
        height: patch.crown
          ? 38 + random() * 6
          : kind === "cabomba"
            ? (patch.priority ? 23 : 18) + random() * (patch.priority ? 3 : 8)
            : 10 + random() * 7,
        width: patch.crown ? 70 : kind === "cabomba" ? 28 : 24,
      };
    }
    yield null;
  }
}

/** 实际HF水草按群落生长；近远层共享根点，全部只影响可见遮掩而非碰撞/攻击规则。 */
export function* createAmazonFoliageHabitat(
  root,
  resources,
  chunks,
  { surface, clock = STILL, acquire = acquireAmazonFoliage },
) {
  if (!surface?.sample || !surface?.bounds || !surface?.decorate)
    throw new Error("Amazon foliage requires the existing plant surface");
  const staticRoot = new StaticSceneGroup();
  staticRoot.name = "amazon_static_hf_foliage";
  root.add(staticRoot);
  const concealment = createAmazonConcealmentField(),
    assets = {},
    variants = new Map(),
    cells = new Map(),
    lods = [],
    dummy = new THREE.Object3D(),
    normal = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    point = new THREE.Vector3(),
    floor = {},
    at = {},
    fitBounds = new THREE.Box3();
  let seed = 0x3f1e927a,
    attempts = 0,
    lowCount = 0,
    highCount = 0,
    disposed = false,
    lastFitYaw,
    lastFitFailure;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stats = {
    lowCount: 0,
    shoreCount: 0,
    highCount: 0,
    deepCount: 0,
    creepingPatch: {
      requested: 0,
      planted: 0,
      slopeRejectedFits: 0,
      warpRejectedFits: 0,
      maxSlope: CREEPING_MAX_SLOPE,
      minNormalHeight: CREEPING_NORMAL_MIN,
      maxNormalHeight: CREEPING_NORMAL_MAX,
      maxWorldWarp: 1.25,
    },
    deepRelocations: 0,
    deepReorientations: 0,
    deepPlacements: [],
    batchCount: 0,
    kinds: Object.fromEntries(AMAZON_FOLIAGE_KINDS.map((kind) => [kind, 0])),
    nearTriangles: 0,
    farTriangles: 0,
    maxSway: 0.12,
    maxLowSway: AMAZON_FOLIAGE_LOW_SWAY,
    certifiedFits: 0,
    exactFits: 0,
    rejectedRoots: 0,
    chunkSpan: CHUNK_SPAN,
    nearEnter: NEAR_ENTER,
    nearLeave: NEAR_LEAVE,
    protectedVolumes: SEED_CLEARANCES.length,
    protectedExclusions: 0,
    protectedExclusionsByLayer: { low: 0, shore: 0, high: 0 },
    protectedExclusionsBySite: {},
  };
  resources.add({
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const lod of lods) lod.group.removeFromParent();
      staticRoot.clear();
      staticRoot.removeFromParent();
      lods.length = 0;
      variants.clear();
      cells.clear();
      concealment.dispose();
    },
  });
  for (const kind of AMAZON_FOLIAGE_KINDS) {
    const asset = acquire(kind);
    resources.add({ dispose: () => asset.release() });
    assets[kind] = { asset, vertices: fullVertices(asset) };
  }

  function materials(kind, conformed) {
    const key = `${kind}:${conformed}`;
    if (!variants.has(key)) {
      const { asset } = assets[kind],
        options = conformed
          ? {
              maxSway: AMAZON_FOLIAGE_LOW_SWAY,
              decorateMaterial: (material) => surface.decorate(material),
            }
          : {},
        near = asset.createMaterial(clock, resources, options),
        far = asset.createMaterial(clock, resources, {
          ...options,
          tier: "far",
        });
      variants.set(key, { near: near.material, far: far.material });
    }
    return variants.get(key);
  }

  function fit(site, yawOverride) {
    lastFitYaw = yawOverride;
    lastFitFailure = null;
    const x = Math.fround(site.x),
      z = Math.fround(site.z);
    if (x < W.minX + 2 || x > W.maxX - 2 || z < W.minZ + 2 || z > 108)
      return null;
    surface.sample(x, z, floor);
    const depth = W.surfaceY - floor.y,
      slope = Math.hypot(floor.dx, floor.dz),
      low = site.layer !== "high";
    const conformed = site.layer === "low",
      creeping = site.kind === "creeping_patch";
    if (
      site.emergent
        ? depth > 12 || depth < -8
        : depth < (creeping ? 3 : low ? 10 : 14)
    )
      return null;
    if (site.emergent && slope > SHORE_MAX_SLOPE) return null;
    if (creeping && slope > CREEPING_MAX_SLOPE) {
      stats.creepingPatch.slopeRejectedFits++;
      return null;
    }
    if (!low && (Math.hypot(x, z - 75) < 74 || slope > 3.5)) return null;
    if (site.crown && slope > 1.2) return null;
    const channel = amazonCentralChannel(z),
      nearestRoute = Math.min(
        Math.abs(x - channel.center),
        ...amazonWaterways(z).map((route) => Math.abs(x - route.center)),
      );
    if (!low && !site.priority && nearestRoute < 11 && random() < 0.67)
      return null;
    const { asset, vertices } = assets[site.kind],
      yaw = yawOverride ?? random() * Math.PI * 2;
    lastFitYaw = yaw;
    normal.set(-floor.dx, 1, -floor.dz).normalize();
    dummy.quaternion.setFromUnitVectors(UP, normal);
    turn.setFromAxisAngle(UP, yaw);
    dummy.quaternion.multiply(turn);
    dummy.position.set(x, floor.y + FLOOR_GAP, z);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    const unitBounds = asset.bounds.clone().applyMatrix4(dummy.matrix),
      unitSize = unitBounds.getSize(new THREE.Vector3()),
      requestedHeight =
        !low && z >= -120 ? Math.min(site.height, 10) : site.height;
    let unitHeight = unitSize.y;
    if (site.crown) {
      unitHeight = 0;
      const e = dummy.matrix.elements;
      for (let i = 0; i < vertices.length; i += 3)
        unitHeight = Math.max(
          unitHeight,
          e[1] * vertices[i] + e[5] * vertices[i + 1] + e[9] * vertices[i + 2],
        );
    }
    let scale = Math.min(
      requestedHeight / Math.max(unitHeight, 0.001),
      site.width / Math.max(unitSize.x, unitSize.z, 0.001),
    );
    if (creeping)
      scale = amazonCreepingPatchScale(
        asset.bounds,
        site.width,
        requestedHeight,
      );
    if (conformed && !creeping)
      scale = Math.min(
        scale,
        requestedHeight /
          Math.max(asset.bounds.max.y * Math.hypot(1, slope), 0.001),
      );
    if (conformed && !creeping && slope > 5) return null;
    if (!low && slope > 1.2) scale = Math.min(scale, 11 / unitSize.y);
    // 两档完整源包络只作保守证明；不能证明时逐一检查实际叶顶点及全部风振极值。
    for (let retry = 0; retry < (creeping ? 5 : 3); retry++, scale *= 0.86) {
      const normalHeight = scale * asset.bounds.max.y,
        warpLimit = Math.min(1.25, normalHeight * 0.4);
      if (creeping && normalHeight < CREEPING_NORMAL_MIN) return null;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      const matrix = dummy.matrix;
      for (let i = 0; i < 16; i++)
        matrix.elements[i] = Math.fround(matrix.elements[i]);
      const maxSway = conformed ? AMAZON_FOLIAGE_LOW_SWAY : asset.maxSway,
        wind = new THREE.Vector3(
          Math.abs(matrix.elements[0]),
          Math.abs(matrix.elements[1]),
          Math.abs(matrix.elements[2]),
        ).multiplyScalar(maxSway / scale),
        proposed = asset.bounds.clone().applyMatrix4(matrix),
        plane = { x, z, y: floor.y, dx: floor.dx, dz: floor.dz };
      proposed.min.sub(wind);
      proposed.max.add(wind);
      let floorCertified = false,
        warpCertified = !creeping;
      if (conformed) {
        const e = matrix.elements,
          coefficients = [
            e[1] - floor.dx * e[0] - floor.dz * e[2],
            e[5] - floor.dx * e[4] - floor.dz * e[6],
            e[9] - floor.dx * e[8] - floor.dz * e[10],
          ];
        let clearance = e[13] - floor.y;
        for (let axis = 0; axis < 3; axis++)
          clearance +=
            coefficients[axis] *
            (coefficients[axis] >= 0
              ? asset.bounds.min.getComponent(axis)
              : asset.bounds.max.getComponent(axis));
        // 摆动沿床面切向，残差恢复真实床面；仍计入矩阵舍入造成的最坏净空变化。
        clearance -= (Math.abs(coefficients[0]) * maxSway) / scale;
        // 地形变形后与床面的差是一个仿射函数，可直接证明完整近/远网格（含面内）净空。
        floorCertified = clearance >= 0.002;
        const residual = surface.bounds(
          proposed.min.x,
          proposed.min.z,
          proposed.max.x,
          proposed.max.z,
          plane,
        );
        if (creeping)
          warpCertified =
            Math.max(Math.abs(residual.min.y), Math.abs(residual.max.y)) <=
            warpLimit;
        proposed.min.y += residual.min.y;
        proposed.max.y += residual.max.y;
      } else {
        floorCertified =
          proposed.min.y >=
          surface.bounds(
            proposed.min.x,
            proposed.min.z,
            proposed.max.x,
            proposed.max.z,
          ).max.y +
            0.002;
      }
      const inWorld =
          proposed.min.x >= W.minX &&
          proposed.max.x <= W.maxX &&
          proposed.min.z >= W.minZ &&
          proposed.max.z <= 120,
        roofCertified = proposed.max.y <= MIN_ISLAND_ROOF - ROOF_GAP;
      if (floorCertified && roofCertified && inWorld && warpCertified) {
        let height = proposed.max.y - floor.y;
        if (!conformed) {
          let peak = -Infinity;
          const e = matrix.elements;
          for (let i = 0; i < vertices.length; i += 3) {
            const py = vertices[i + 1];
            peak = Math.max(
              peak,
              e[1] * vertices[i] +
                e[5] * py +
                e[9] * vertices[i + 2] +
                e[13] +
                ((Math.abs(e[1]) * asset.maxSway) / scale) *
                  THREE.MathUtils.clamp(py, 0, 1) ** 2,
            );
          }
          height = peak - floor.y;
        }
        if (low || height >= (site.crown ? 34 : 8)) {
          stats.certifiedFits++;
          return {
            matrix: matrix.clone(),
            bounds: proposed.expandByScalar(0.015),
            x,
            z,
            y: dummy.position.y,
            height,
            low,
          };
        }
      }
      fitBounds.makeEmpty();
      let valid = true,
        high = -Infinity;
      for (let i = 0; valid && i < vertices.length; i += 3) {
        const py = vertices[i + 1];
        for (const phase of SWAY_PHASES) {
          point
            .set(
              vertices[i] +
                ((phase * maxSway) / scale) *
                  THREE.MathUtils.clamp((py - 0.08) / 0.92, 0, 1) ** 2,
              py,
              vertices[i + 2],
            )
            .applyMatrix4(matrix);
          const bed = surface.sample(point.x, point.z, at).y;
          if (conformed) {
            const warp =
              bed -
              (floor.y + floor.dx * (point.x - x) + floor.dz * (point.z - z));
            if (creeping && Math.abs(warp) > warpLimit + 1e-5) {
              lastFitFailure ??= "bounded-creeping-warp";
              stats.creepingPatch.warpRejectedFits++;
              valid = false;
              break;
            }
            point.y += warp;
          }
          if (
            point.x < W.minX ||
            point.x > W.maxX ||
            point.z < W.minZ ||
            point.z > 120 ||
            point.y < bed - 0.002 ||
            (!roofCertified &&
              point.y > ceilingAt(point.x, point.z, site.emergent) - ROOF_GAP)
          ) {
            lastFitFailure ??=
              point.y < bed - 0.002 ? "floor" : "roof-or-bounds";
            valid = false;
            break;
          }
          fitBounds.expandByPoint(point);
          high = Math.max(high, point.y - floor.y);
        }
      }
      if (valid && (low || high >= (site.crown ? 34 : 8))) {
        // 曲面低丛再并入整格残差，包含边/面内的床面转折，不只包住被采样的叶顶点。
        if (conformed) fitBounds.union(proposed);
        fitBounds.expandByScalar(0.015);
        stats.exactFits++;
        return {
          matrix: matrix.clone(),
          bounds: fitBounds.clone(),
          x,
          z,
          y: dummy.position.y,
          height: high,
          low,
        };
      }
      if (valid) lastFitFailure ??= "minimum-height";
    }
    return null;
  }

  function recordProtection(site, protection) {
    stats.protectedExclusions++;
    stats.protectedExclusionsByLayer[site.layer]++;
    stats.protectedExclusionsBySite[protection.id] =
      (stats.protectedExclusionsBySite[protection.id] || 0) + 1;
  }

  function add(site) {
    if (site.kind === "creeping_patch") stats.creepingPatch.requested++;
    if (
      site.layer === "high"
        ? highCount >=
          (site.priority ? HIGH_LIMIT : HIGH_LIMIT - PRIORITY_HIGH_ROOTS)
        : lowCount >= LOW_LIMIT
    )
      return;
    let accepted = fit(site),
      protection = accepted && amazonFoliageSeedProtection(accepted.bounds),
      relocated = false,
      repaired = false,
      yawDelta = 0;
    if (site.crown && (!accepted || protection)) {
      const yaw = lastFitYaw ?? random() * Math.PI * 2,
        originalFailure = protection
          ? "protected-task"
          : lastFitFailure || "site",
        sx = Math.sign(site.x - site.schoolAnchor[0]),
        sz = Math.sign(site.z - site.schoolAnchor[1]);
      if (protection) recordProtection(site, protection);
      accepted = null;
      // 同一鱼群角落最多挪16m；高度、朝向、完整网格净空与任务保护都照常验算。
      for (const distance of [4, 8, 12, 16]) {
        for (const [dx, dz] of [
          [sx, 0],
          [0, sz],
          [sx * Math.SQRT1_2, sz * Math.SQRT1_2],
          [-sx, 0],
          [0, -sz],
          [-sx * Math.SQRT1_2, sz * Math.SQRT1_2],
          [sx * Math.SQRT1_2, -sz * Math.SQRT1_2],
          [-sx * Math.SQRT1_2, -sz * Math.SQRT1_2],
        ]) {
          const candidate = fit(
            { ...site, x: site.x + dx * distance, z: site.z + dz * distance },
            yaw,
          );
          if (!candidate) continue;
          const blocked = amazonFoliageSeedProtection(candidate.bounds);
          if (blocked) {
            recordProtection(site, blocked);
            continue;
          }
          accepted = candidate;
          protection = null;
          relocated = true;
          repaired = true;
          break;
        }
        if (accepted) break;
      }
      if (!accepted)
        for (const delta of [
          Math.PI / 4,
          -Math.PI / 4,
          Math.PI / 2,
          -Math.PI / 2,
          Math.PI,
        ]) {
          const candidate = fit(site, yaw + delta);
          if (!candidate) continue;
          const blocked = amazonFoliageSeedProtection(candidate.bounds);
          if (blocked) {
            recordProtection(site, blocked);
            continue;
          }
          accepted = candidate;
          protection = null;
          repaired = true;
          yawDelta = delta;
          break;
        }
      stats.deepPlacements.push({
        anchor: site.schoolAnchor,
        slot: site.crownSlot,
        original: [site.x, site.z],
        placed: accepted ? [accepted.x, accepted.z] : null,
        originalFailure,
        yawDelta,
      });
    } else if (site.crown) {
      stats.deepPlacements.push({
        anchor: site.schoolAnchor,
        slot: site.crownSlot,
        original: [site.x, site.z],
        placed: [accepted.x, accepted.z],
        originalFailure: null,
      });
    }
    if (!accepted) {
      stats.rejectedRoots++;
      return;
    }
    if (protection) {
      recordProtection(site, protection);
      return;
    }
    const { x, y, z, low } = accepted,
      key = `${site.kind}:${site.layer}:${site.crown ? "crown" : "ordinary"}:${Math.floor(x / CHUNK_SPAN)}:${Math.floor(y / CHUNK_SPAN)}:${Math.floor(z / CHUNK_SPAN)}`;
    if (site.layer === "high")
      concealment.addFit({
        ...accepted,
        localBounds: assets[site.kind].asset.bounds,
        layer: site.layer,
      });
    let cell = cells.get(key);
    if (!cell) {
      cell = {
        kind: site.kind,
        layer: site.layer,
        crown: Boolean(site.crown),
        matrices: [],
        colors: [],
        bounds: new THREE.Box3(),
        habitats: new Set(),
      };
      cells.set(key, cell);
    }
    cell.matrices.push(accepted.matrix);
    // 新补根点不额外消耗全局随机数，后续原有冠层/群落保持原来的抽样序列。
    const tint =
      0.83 +
      (repaired
        ? (Math.sin(site.x * 0.73 + site.z * 0.39) + 1) * 0.5
        : random()) *
        0.15;
    cell.colors.push(new THREE.Color(tint, tint, tint));
    cell.bounds.union(accepted.bounds);
    cell.habitats.add(habitatAt(x, z));
    stats.kinds[site.kind]++;
    if (site.kind === "creeping_patch") stats.creepingPatch.planted++;
    if (low) {
      lowCount++;
      stats[site.layer === "shore" ? "shoreCount" : "lowCount"]++;
    } else {
      highCount++;
      stats.highCount++;
      if (site.crown) {
        stats.deepCount++;
        if (relocated) stats.deepRelocations++;
        if (yawDelta) stats.deepReorientations++;
      }
    }
  }

  for (const sites of [
    lowSites(random, surface),
    shoreSites(random, surface),
    highSites(random),
  ])
    for (const site of sites) {
      if (site) add(site);
      if (!site || ++attempts % 12 === 0) yield "river-hf-foliage-fit";
    }
  for (const cell of cells.values()) {
    const { asset } = assets[cell.kind],
      material = materials(cell.kind, cell.layer === "low"),
      group = new THREE.Group(),
      center = cell.bounds.getCenter(new THREE.Vector3()),
      sphere = cell.bounds.getBoundingSphere(new THREE.Sphere()),
      meshes = {};
    group.name = `amazon_hf_foliage_${cell.layer}_${cell.kind}_patch`;
    // 株体变换均在实例缓冲中；只冻结本地TRS，父级世界矩阵仍照常传播。
    group.updateMatrix();
    group.matrixAutoUpdate = false;
    for (const tier of ["near", "far"]) {
      const geometry = tier === "near" ? asset.geometry : asset.farGeometry,
        mesh = new THREE.InstancedMesh(
          geometry,
          material[tier],
          cell.matrices.length,
        );
      mesh.name = `amazon_hf_foliage_${cell.layer}_${cell.kind}_${tier}`;
      mesh.userData.softVegetation = true;
      mesh.userData.foliageKind = cell.kind;
      mesh.userData.foliageLayer = cell.layer;
      mesh.userData.terrainConforming = cell.layer === "low";
      mesh.userData.deepCanopy = cell.crown;
      mesh.userData.stylizedDepth = cell.layer !== "shore";
      mesh.userData.habitats = [...cell.habitats];
      cell.matrices.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, cell.colors[i]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      mesh.boundingBox = cell.bounds.clone();
      mesh.boundingSphere = sphere.clone();
      mesh.visible = tier === "far";
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      const disposeInstance = mesh.dispose.bind(mesh);
      let instanceDisposed = false;
      // 整图遍历与取消事务都可能释放同一实例批；两条所有权路径只发一次释放事件。
      mesh.dispose = () => {
        if (instanceDisposed) return;
        instanceDisposed = true;
        disposeInstance();
      };
      resources.add({ dispose: () => mesh.dispose() });
      group.add(mesh);
      meshes[tier] = mesh;
      const triangles =
        (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      stats[`${tier}Triangles`] += triangles * mesh.count;
    }
    staticRoot.add(group);
    chunks.push({
      group,
      x: center.x,
      y: center.y,
      z: center.z,
      range: 165 + sphere.radius,
    });
    lods.push({
      ...meshes,
      group,
      center,
      radius: sphere.radius,
      nearActive: false,
    });
    stats.batchCount++;
    if (stats.batchCount % 8 === 0) yield "river-hf-foliage-batch";
  }
  return {
    staticRoot,
    stats,
    concealment: concealment.seal(),
    prepare(options) {
      if (disposed) return Promise.resolve(false);
      return Promise.all(
        Object.values(assets).map(({ asset }) => asset.prepare(options)),
      ).then((ready) => ready.every(Boolean));
    },
    update(position) {
      if (disposed) return;
      for (const lod of lods) {
        const distance = lod.center.distanceTo(position) - lod.radius;
        if (lod.nearActive ? distance > NEAR_LEAVE : distance < NEAR_ENTER)
          lod.nearActive = !lod.nearActive;
        lod.near.visible = lod.nearActive;
        lod.far.visible = !lod.nearActive;
      }
    },
  };
}
