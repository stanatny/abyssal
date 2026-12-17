import * as THREE from "three";
import { isPositionBlocked } from "./collision.js";
import { createStaticColliderGrid } from "./static_collider_grid.js";
import { selectSeabedCoverHabitat } from "./seabed_cover_habitat.js";
import { createTerrainSurface } from "./terrain_surface.js";
import { createSeabedCoverKit } from "./seabed_cover_kit.js";

const REGIONS = [
  "hawaii",
  "atlantis",
  "bermuda",
  "mariana",
  "europa",
  "penglai",
  "odyssey",
];
const STEP = 8,
  CELL = 24,
  VIEW_CELL = 8,
  STRIDE = 8;

function hash(x, z, salt) {
  let v = Math.imul(x ^ salt, 374761393) ^ Math.imul(z, 668265263);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

const KINDS = ["sponge", "fan", "siphon", "stone"];
function fadeMaterial(material, view, range) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, { coverView: view, coverRange: range });
    shader.vertexShader =
      "uniform vec3 coverView; uniform vec2 coverRange;\n" +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      vec3 coverRoot=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      float coverScale=1.-smoothstep(coverRange.x,coverRange.y,distance(coverRoot,coverView));
      transformed*=coverScale;
    `,
    );
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => key() + "_hf_cover_range_v2";
}

/** 预先贴合的静态底栖层；主循环只更新两个有上限的邻近实例缓冲。 */
export function createSeabedDeposits(
  root,
  {
    keep,
    region,
    heightAt,
    world,
    colliders = [],
    reservedAreas = [],
    exactHeightAt = false,
  },
) {
  if (
    !REGIONS.includes(region) ||
    typeof keep !== "function" ||
    typeof heightAt !== "function"
  )
    throw new TypeError(
      "Seabed cover requires a region, owner and floor sampler",
    );
  if (
    ![world?.minX, world?.maxX, world?.minZ, world?.maxZ].every(Number.isFinite)
  )
    throw new TypeError("Seabed cover requires finite world bounds");
  root.updateWorldMatrix(true, true);
  const floor = exactHeightAt
    ? heightAt
    : createTerrainSurface(
        {
          traverse(visit) {
            root.traverse((node) => {
              if (node.material?.userData?.seabedSurface) visit(node);
            });
          },
        },
        { fallback: heightAt },
      );
  const group = new THREE.Group();
  group.name = "seabed_deposits";
  const inverse = root.matrixWorld.clone().invert();
  const minX = Math.ceil((world.minX + 5) / STEP),
    maxX = Math.floor((world.maxX - 5) / STEP);
  const minZ = Math.ceil((world.minZ + 5) / STEP),
    maxZ = Math.floor(Math.min(world.maxZ - 5, -165) / STEP);
  const capacity =
    Math.max(0, maxX - minX + 1) * Math.max(0, maxZ - minZ + 1) * 2;
  const scratch = new Float32Array(capacity * STRIDE);
  const cells = new Map();
  let count = 0,
    flora = 0,
    debris = 0,
    rejected = 0;
  const stats = {
    groups: 0,
    flora: 0,
    chips: 0,
    triangles: 0,
    maxHeight: 3.3,
    debrisMaxHeight: 0.24,
    rejected: 0,
    floorIndex: null,
    tableBytes: 0,
    activeFlora: 0,
    activeDebris: 0,
    rebuilds: 0,
    meshes: 2,
  };
  const salt = REGIONS.indexOf(region) * 827 + 11729;
  const point = { x: 0, y: 0, z: 0 };
  let placementGrid = colliders.length
    ? createStaticColliderGrid(colliders)
    : null;
  const nearby = (start, end, dimensions) =>
    placementGrid?.query(start, end, {
      ...dimensions,
      // 保守量化粗筛半径，避免为每个随机株径缓存另一份椭球膨胀结果。
      radius: Math.ceil(dimensions.radius * 4) / 4,
    }) || [];
  let kit;
  const fitNormal = new THREE.Vector3(),
    fitUp = new THREE.Vector3(0, 1, 0),
    fitRotation = new THREE.Quaternion(),
    fitYaw = new THREE.Quaternion(),
    fitPoint = new THREE.Vector3();
  const habitatInput = { region, x: 0, y: 0, z: 0, slope: 0 };
  const recordsByKind = { sponge: 0, fan: 0, siphon: 0, stone: 0 };
  try {
    kit = createSeabedCoverKit(keep, region);
    for (let iz = minZ; iz <= maxZ; iz++)
      for (let ix = minX; ix <= maxX; ix++) {
        const patch =
          0.65 +
          0.2 * Math.sin(ix * 0.29 + Math.sin(iz * 0.17)) +
          0.15 * Math.sin(iz * 0.23 - ix * 0.11);
        if (hash(ix, iz, salt) > patch) continue;
        for (let category = 0; category < 2; category++) {
          const rnd = hash(ix, iz, salt + category + 21);
          const x =
            ix * STEP +
            (hash(ix, iz, salt + category + 1) - 0.5) * 4.8 +
            category * 2.1;
          const z =
            iz * STEP +
            (hash(ix, iz, salt + category + 3) - 0.5) * 4.8 -
            category * 1.7;
          const y = floor(x, z);
          if (!Number.isFinite(y) || y > -18) continue;
          const gx = (floor(x + 1, z) - floor(x - 1, z)) / 2,
            gz = (floor(x, z + 1) - floor(x, z - 1)) / 2;
          const slope = Math.hypot(gx, gz);
          if (!Number.isFinite(slope) || slope > 1.35) {
            rejected++;
            continue;
          }
          Object.assign(habitatInput, { x, y, z, slope });
          const habitat = selectSeabedCoverHabitat(habitatInput),
            kind = category ? "stone" : habitat.kind;
          if (
            !kind ||
            hash(ix, iz, salt + category + 5) >
              (category ? habitat.stoneDensity : habitat.density)
          )
            continue;
          const family = kit.families.get(kind);
          if (!family) continue;
          const size = (0.82 + rnd * 0.38) * (category ? 0.9 : habitat.scale),
            radius = family.radius * size;
          if (
            x - radius < world.minX + 3 ||
            x + radius > world.maxX - 3 ||
            z - radius < world.minZ + 3 ||
            z + radius > -160 ||
            reservedAreas.some(
              (a) =>
                x + radius >= a.minX &&
                x - radius <= a.maxX &&
                z + radius >= a.minZ &&
                z - radius <= a.maxZ,
            )
          ) {
            rejected++;
            continue;
          }
          point.x = x;
          point.y = y + 0.25;
          point.z = z;
          if (
            isPositionBlocked(point, {
              colliders: nearby,
              radius: radius + 0.25,
            })
          ) {
            rejected++;
            continue;
          }
          let error = 0,
            bottom = 0;
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4,
              dx = Math.cos(a) * radius,
              dz = Math.sin(a) * radius;
            const delta = floor(x + dx, z + dz) - (y + gx * dx + gz * dz);
            if (!Number.isFinite(delta)) {
              error = Infinity;
              break;
            }
            error = Math.max(error, Math.abs(delta));
            bottom = Math.min(bottom, delta);
          }
          if (error > (category ? 0.07 : 0.13)) {
            rejected++;
            continue;
          }
          // 保留真实根座：两个 LOD 的最低接触点全部埋入同一条三角海床，不只检查中心。
          fitNormal.set(-gx, 1, -gz).normalize();
          fitRotation.setFromUnitVectors(fitUp, fitNormal);
          fitYaw.setFromAxisAngle(fitUp, rnd * Math.PI * 2);
          fitRotation.multiply(fitYaw);
          let sink = 0;
          for (let j = 0; j < family.support.length; j += 3) {
            fitPoint.fromArray(family.support, j).multiplyScalar(size);
            if (category) fitPoint.y /= Math.hypot(gx, 1, gz);
            fitPoint.applyQuaternion(fitRotation);
            const fy = floor(x + fitPoint.x, z + fitPoint.z);
            if (!Number.isFinite(fy)) {
              sink = Infinity;
              break;
            }
            sink = Math.max(sink, y + bottom - 0.035 + fitPoint.y - fy + 0.012);
          }
          if (!Number.isFinite(sink) || sink > 0.18) {
            rejected++;
            continue;
          }
          const offset = count * STRIDE;
          scratch.set(
            [
              x,
              y + bottom - 0.035 - sink,
              z,
              gx,
              gz,
              size,
              rnd * Math.PI * 2,
              KINDS.indexOf(kind),
            ],
            offset,
          );
          const key = Math.floor(x / CELL) + "," + Math.floor(z / CELL);
          let indices = cells.get(key);
          if (!indices) cells.set(key, (indices = []));
          indices.push(count++);
          recordsByKind[kind]++;
          if (category) debris++;
          else flora++;
        }
      }
  } finally {
    placementGrid = null;
    if (!exactHeightAt) {
      floor.dispose();
      stats.floorIndex = { ...floor.stats };
    }
  }
  const data = scratch.slice(0, count * STRIDE);
  for (const [key, indices] of cells) cells.set(key, Uint32Array.from(indices));
  const view = { value: new THREE.Vector3() },
    range = { value: new THREE.Vector2(40, 52) };
  const drawFamilies = new Map(),
    meshes = [];
  const NEAR_BUDGET = 12000,
    FAR_BUDGET = 32000,
    STONE_BUDGET = 8000;
  for (const [kind, family] of kit.families) {
    const stone = kind === "stone";
    const farCap = Math.max(
      1,
      Math.floor((stone ? STONE_BUDGET : FAR_BUDGET) / family.farTriangles),
    );
    const nearCap = stone
      ? 0
      : Math.max(1, Math.floor(NEAR_BUDGET / family.nearTriangles));
    const make = (geometry, material, capacity, name, mode) => {
      fadeMaterial(material, view, range);
      const m = keep(new THREE.InstancedMesh(geometry, material, capacity));
      m.name = name;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = false;
      m.receiveShadow = false;
      group.add(m);
      meshes.push(m);
      return m;
    };
    drawFamilies.set(kind, {
      ...family,
      near: stone
        ? null
        : make(
            family.geometry,
            family.material,
            nearCap,
            "hf_" + kind + "_near",
            1,
          ),
      far: make(
        family.farGeometry,
        family.farMaterial,
        farCap,
        "hf_" + kind + "_far",
        0,
      ),
      nearCount: 0,
      farCount: 0,
    });
  }
  root.add(group);
  const prepareBefore = root.userData.prepareMaterials;
  const prepare = (options) =>
    Promise.all([prepareBefore?.(options), kit.prepare(options)]);
  root.userData.prepareMaterials = prepare;
  group.userData.prepareMaterials = kit.prepare;
  void kit.prepare();
  keep({
    dispose() {
      if (root.userData.prepareMaterials === prepare)
        root.userData.prepareMaterials = prepareBefore;
    },
  });
  const normal = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    yaw = new THREE.Quaternion(),
    rotation = new THREE.Quaternion(),
    origin = new THREE.Vector3(),
    scaleVector = new THREE.Vector3(),
    matrix = new THREE.Matrix4(),
    local = new THREE.Matrix4(),
    color = new THREE.Color();
  const MAX_CANDIDATES = 512,
    selected = new Uint32Array(MAX_CANDIDATES),
    scores = new Float64Array(MAX_CANDIDATES);
  const nearRecords = new Uint8Array(count);
  let disposed = false,
    lastX = Infinity,
    lastZ = Infinity,
    lastY = Infinity,
    lastQuality = null;
  for (const m of meshes) {
    const release = m.dispose.bind(m);
    let released = false;
    m.dispose = () => {
      if (released) return;
      released = true;
      disposed = true;
      release();
    };
  }
  function put(m, slot, index) {
    const o = index * STRIDE,
      x = data[o],
      y = data[o + 1],
      z = data[o + 2],
      scale = data[o + 5],
      angle = data[o + 6],
      gx = data[o + 3],
      gz = data[o + 4],
      stone = data[o + 7] === 3;
    normal.set(-gx, 1, -gz).normalize();
    rotation.setFromUnitVectors(up, normal);
    yaw.setFromAxisAngle(up, angle);
    rotation.multiply(yaw);
    origin.set(x, y, z);
    scaleVector.set(
      scale,
      stone ? scale / Math.hypot(gx, 1, gz) : scale,
      scale,
    );
    matrix.compose(origin, rotation, scaleVector);
    local.multiplyMatrices(inverse, matrix);
    m.setMatrixAt(slot, local);
    color.setScalar(0.9 + hash(index, 0, salt + 39) * 0.16);
    m.setColorAt(slot, color);
  }
  function update(cameraPosition, highQuality = true) {
    if (
      disposed ||
      !cameraPosition ||
      !Number.isFinite(cameraPosition.x + cameraPosition.y + cameraPosition.z)
    )
      return;
    view.value.copy(cameraPosition);
    const cx = Math.floor(cameraPosition.x / VIEW_CELL),
      cz = Math.floor(cameraPosition.z / VIEW_CELL),
      cy = Math.floor(cameraPosition.y / VIEW_CELL);
    if (
      cx === lastX &&
      cz === lastZ &&
      cy === lastY &&
      lastQuality === highQuality
    )
      return;
    lastX = cx;
    lastZ = cz;
    lastY = cy;
    lastQuality = highQuality;
    const radius = highQuality ? 48 : 32;
    range.value.set(radius - 12, radius);
    let candidates = 0;
    const bx = Math.floor(cameraPosition.x / CELL),
      bz = Math.floor(cameraPosition.z / CELL);
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const list = cells.get(bx + dx + "," + (bz + dz));
        if (!list) continue;
        for (let n = 0; n < list.length; n++) {
          const index = list[n],
            o = index * STRIDE,
            vx = data[o] - (cx + 0.5) * VIEW_CELL,
            vz = data[o + 2] - (cz + 0.5) * VIEW_CELL,
            vy = data[o + 1] - (cy + 0.5) * VIEW_CELL;
          if (
            Math.hypot(vx, vz) > radius + VIEW_CELL * 0.72 ||
            Math.abs(vy) > radius + VIEW_CELL
          )
            continue;
          const score = vx * vx + vz * vz + vy * vy;
          if (
            candidates === MAX_CANDIDATES &&
            score >= scores[MAX_CANDIDATES - 1]
          )
            continue;
          let slot = Math.min(candidates, MAX_CANDIDATES - 1);
          while (slot > 0 && scores[slot - 1] > score) {
            scores[slot] = scores[slot - 1];
            selected[slot] = selected[slot - 1];
            slot--;
          }
          scores[slot] = score;
          selected[slot] = index;
          candidates = Math.min(MAX_CANDIDATES, candidates + 1);
        }
      }
    let nearUsed = 0,
      farUsed = 0,
      stoneUsed = 0,
      activeFlora = 0,
      activeDebris = 0;
    const nearLimit = highQuality ? NEAR_BUDGET : 4500,
      farLimit = highQuality ? FAR_BUDGET : 18000,
      stoneLimit = highQuality ? STONE_BUDGET : 4000;
    for (const f of drawFamilies.values()) f.nearCount = f.farCount = 0;
    for (let j = 0; j < candidates; j++) {
      const index = selected[j],
        kind = KINDS[data[index * STRIDE + 7]],
        f = drawFamilies.get(kind);
      if (!f) continue;
      if (kind === "stone") {
        if (stoneUsed + f.farTriangles > stoneLimit) continue;
        put(f.far, f.farCount++, index);
        stoneUsed += f.farTriangles;
        activeDebris++;
        continue;
      }
      const nearDistance = highQuality
        ? nearRecords[index]
          ? 28
          : 20
        : nearRecords[index]
          ? 20
          : 14;
      if (
        scores[j] < nearDistance ** 2 &&
        nearUsed + f.nearTriangles <= nearLimit
      ) {
        put(f.near, f.nearCount++, index);
        nearUsed += f.nearTriangles;
        nearRecords[index] = 1;
        activeFlora++;
      } else {
        nearRecords[index] = 0;
        if (farUsed + f.farTriangles > farLimit) continue;
        put(f.far, f.farCount++, index);
        farUsed += f.farTriangles;
        activeFlora++;
      }
    }
    let triangles = 0;
    const activeByKind = {};
    for (const [kind, f] of drawFamilies) {
      if (f.near) f.near.count = f.nearCount;
      f.far.count = f.farCount;
      triangles += f.nearCount * f.nearTriangles + f.farCount * f.farTriangles;
      activeByKind[kind] = {
        near: f.nearCount,
        far: f.farCount,
      };
    }
    for (const m of meshes) {
      m.visible = m.count > 0;
      if (m.count) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }
    Object.assign(stats, {
      activeFlora,
      activeDebris,
      triangles,
      activeByKind,
      nearTriangles: nearUsed,
      farTriangles: farUsed,
      stoneTriangles: stoneUsed,
    });
    stats.rebuilds++;
  }
  Object.assign(stats, {
    groups: cells.size,
    flora,
    chips: debris,
    rejected,
    recordsByKind,
    tableBytes:
      data.byteLength +
      nearRecords.byteLength +
      [...cells.values()].reduce((s, a) => s + a.byteLength, 0),
    maxTriangles: NEAR_BUDGET + FAR_BUDGET + STONE_BUDGET,
    meshes: meshes.length,
    source: "Hugging Face TRELLIS.2 existing verified assets",
    newInference: false,
  });
  group.userData.seabedDeposits = stats;
  // 只暴露按需抽样；不为数万静态根创建持久 JavaScript 对象。
  function samples(limit = 64) {
    const rows = [];
    for (let j = 0; j < Math.min(count, limit); j++) {
      const i = Math.floor((j * count) / Math.min(count, limit)),
        o = i * STRIDE;
      rows.push({
        id: i,
        x: data[o],
        y: data[o + 1],
        z: data[o + 2],
        gx: data[o + 3],
        gz: data[o + 4],
        scale: data[o + 5],
        kind: KINDS[data[o + 7]],
      });
    }
    return rows;
  }
  return {
    group,
    mesh: drawFamilies.get("stone").far,
    floraMesh: [...drawFamilies.values()].find((f) => f.near)?.near || null,
    meshes,
    stats,
    update,
    prepare: kit.prepare,
    samples,
    placementData: data,
    cells,
  };
}
