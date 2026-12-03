import * as THREE from "three";
import { terrainMeshHeight } from "./terrain_mesh_height.js";
import { isPositionBlocked } from "./collision.js";
import { addEuropaColonyLOD } from "./europa_colony_asset.js";
import {
  europaLayoutPoint,
  europaWorldPoint,
  EUROPA_WORLD,
} from "./europa_config.js";

// 仅在原花园间的侧岸补小群落；表中的坐标仍是原始布局坐标。
const PATCHES = [
  ["arch_transition", 145, -70],
  ["garden_transition", -195, -275],
  ["thermal_transition", -245, -555],
  ["hollow_transition", 245, -665],
  ["deep_transition", -235, -840],
];
const UP = new THREE.Vector3(0, 1, 0);

function clip(poly, axis, edge, positive) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      insideA = positive ? a[axis] >= edge : a[axis] <= edge,
      insideB = positive ? b[axis] >= edge : b[axis] <= edge;
    if (insideA) out.push(a);
    if (insideA !== insideB) {
      const t = (edge - a[axis]) / (b[axis] - a[axis]);
      out.push(a.clone().lerp(b, t));
    }
  }
  return out;
}

/** 保存实际渲染地板引用；世界坐标只在接口边界转换一次。 */
export function createEuropaTransitionFloor(geometries) {
  const strips = geometries.map((geometry) => {
    const p = geometry.attributes.position,
      nx = geometry.parameters.widthSegments,
      nz = geometry.parameters.heightSegments,
      row = nx + 1,
      x = p.getX(0),
      z = p.getZ(0);
    return {
      p,
      nx,
      nz,
      row,
      x,
      z,
      dx: (p.getX(nx) - x) / nx,
      dz: (p.getZ(nz * row) - z) / nz,
      sample: terrainMeshHeight(geometry),
    };
  });
  const heightAt = (x, z) => {
    const q = europaLayoutPoint([x, 0, z]);
    for (const s of strips) {
      const y = s.sample(q[0], q[2]);
      if (y !== null) return europaWorldPoint([0, y, 0])[1];
    }
    return null;
  };
  return {
    heightAt,
    // 三角面减去锚点切平面仍为仿射函数，裁切多边形顶点即为精确极值。
    bounds(box, plane) {
      for (const x of [box.min.x, box.max.x])
        for (const z of [box.min.z, box.max.z])
          if (heightAt(x, z) === null) return null;
      const a = europaLayoutPoint([box.min.x, 0, box.min.z]),
        b = europaLayoutPoint([box.max.x, 0, box.max.z]);
      let min = Infinity,
        max = -Infinity;
      for (const s of strips) {
        const us = [(a[0] - s.x) / s.dx, (b[0] - s.x) / s.dx],
          vs = [(a[2] - s.z) / s.dz, (b[2] - s.z) / s.dz];
        if (
          Math.max(...us) < 0 ||
          Math.min(...us) > s.nx ||
          Math.max(...vs) < 0 ||
          Math.min(...vs) > s.nz
        )
          continue;
        const x0 = Math.max(0, Math.floor(Math.min(...us))),
          x1 = Math.min(s.nx - 1, Math.floor(Math.max(...us))),
          z0 = Math.max(0, Math.floor(Math.min(...vs))),
          z1 = Math.min(s.nz - 1, Math.floor(Math.max(...vs))),
          point = (i) =>
            new THREE.Vector3(
              ...europaWorldPoint([s.p.getX(i), s.p.getY(i), s.p.getZ(i)]),
            );
        for (let iz = z0; iz <= z1; iz++)
          for (let ix = x0; ix <= x1; ix++) {
            const i = iz * s.row + ix,
              corners = [
                point(i),
                point(i + 1),
                point(i + s.row),
                point(i + s.row + 1),
              ];
            for (const ids of [
              [0, 1, 2],
              [1, 3, 2],
            ]) {
              let polygon = ids.map((j) => corners[j]);
              polygon = clip(polygon, "x", box.min.x, true);
              polygon = clip(polygon, "x", box.max.x, false);
              polygon = clip(polygon, "z", box.min.z, true);
              polygon = clip(polygon, "z", box.max.z, false);
              for (const v of polygon) {
                const r =
                  v.y -
                  plane.y -
                  plane.dx * (v.x - plane.x) -
                  plane.dz * (v.z - plane.z);
                min = Math.min(min, r);
                max = Math.max(max, r);
              }
            }
          }
      }
      return Number.isFinite(min) ? { min, max } : null;
    },
  };
}

function distanceXZ(p, a, b = a) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = THREE.MathUtils.clamp(
      ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1),
      0,
      1,
    );
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}

function reservations({ rescue, wreckRoot, bosses = [] }) {
  const art = rescue?.art,
    paths = [
      art?.route,
      art?.evacuationRoute,
      ...(art?.encounterSites || []).flatMap((s) => [
        s.approachRoute,
        s.retreatRoute,
      ]),
    ].filter(Boolean),
    sites = Object.values(art?.sites || {}),
    wreckBounds = wreckRoot
      ? new THREE.Box3().setFromObject(wreckRoot).expandByScalar(20)
      : null;
  return (box) => {
    const p = box.getCenter(new THREE.Vector3()),
      radius = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) * 0.5;
    // 连续中央通道、育幼湾、领主领地和任务走廊都保持原有视野。
    if (
      Math.abs(p.x) < 40 + radius ||
      distanceXZ(p, new THREE.Vector3(0, 0, 75)) < 110 + radius
    )
      return true;
    if (
      wreckBounds &&
      box.min.x <= wreckBounds.max.x &&
      box.max.x >= wreckBounds.min.x &&
      box.min.z <= wreckBounds.max.z &&
      box.max.z >= wreckBounds.min.z
    )
      return true;
    for (const b of bosses)
      if (distanceXZ(p, new THREE.Vector3(...b.home)) < b.radius + 20 + radius)
        return true;
    for (const site of sites)
      if (distanceXZ(p, site) < 55 + radius) return true;
    for (const path of paths)
      for (let i = 1; i < path.length; i++)
        if (distanceXZ(p, path[i - 1], path[i]) < 35 + radius) return true;
    return false;
  };
}

function fitPlant(asset, floor, x, z, height, yaw) {
  const y = floor.heightAt(x, z),
    h = 0.25,
    neighbours = [
      floor.heightAt(x + h, z),
      floor.heightAt(x - h, z),
      floor.heightAt(x, z + h),
      floor.heightAt(x, z - h),
    ];
  if (y === null || neighbours.some((n) => n === null)) return null;
  const dx = (neighbours[0] - neighbours[1]) / (2 * h),
    dz = (neighbours[2] - neighbours[3]) / (2 * h);
  if (Math.hypot(dx, dz) > 1.2) return null;
  const geometry = asset.geometry,
    base = geometry.boundingBox,
    scale = height / (base.max.y - base.min.y),
    q = new THREE.Quaternion()
      .setFromUnitVectors(UP, new THREE.Vector3(-dx, 1, -dz).normalize())
      .multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw)),
    matrix = new THREE.Matrix4()
      .compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3().setScalar(scale),
      )
      .multiply(new THREE.Matrix4().makeTranslation(0, -base.min.y, 0)),
    box = new THREE.Box3(),
    v = new THREE.Vector3(),
    plane = { x, z, y, dx, dz },
    attributes = new Set([
      geometry.attributes.position,
      asset.farGeometry.attributes.position,
    ]);
  let minGap = Infinity;
  // 与既有 shader 相同的根部固定摆幅；所有顶点的端点凸包覆盖任意时刻的实际三角面。
  for (const p of attributes)
    for (let i = 0; i < p.count; i++)
      for (const sign of [-1, 1]) {
        v.fromBufferAttribute(p, i);
        v.x += sign * 0.2 * THREE.MathUtils.smoothstep(v.y, 0, 9);
        v.applyMatrix4(matrix);
        box.expandByPoint(v);
        minGap = Math.min(minGap, v.y - y - dx * (v.x - x) - dz * (v.z - z));
      }
  const residual = floor.bounds(box, plane);
  if (!residual || residual.max - residual.min > 0.3) return null;
  const lift = residual.max - minGap + 0.025;
  if (Math.abs(lift) > 0.4) return null;
  matrix.elements[13] += lift;
  // 实例矩阵写入 Float32 后仍需留出世界坐标舍入余量。
  box.translate(new THREE.Vector3(0, lift, 0)).expandByScalar(0.001);
  if (box.max.y > EUROPA_WORLD.surfaceY - 0.4) return null;
  return { matrix, box };
}

/** 仅借用现有 HF 几何/材质；本层只拥有实例缓冲，不增加硬碰撞或生态实体。 */
export function* createEuropaLifeTransitionsSteps(parent, options) {
  const {
      assets,
      materials,
      resources,
      chunks,
      colonyBatches,
      floor,
      colliders = [],
    } = options,
    root = new THREE.Group(),
    ownedBatches = [],
    ownedChunks = [],
    meshes = [],
    reserved = reservations(options),
    stats = {
      count: 0,
      patches: 0,
      batches: 0,
      nearTriangles: 0,
      farTriangles: 0,
      records: [],
    };
  root.name = "europa_hf_colony_transitions";
  root.userData.lifeTransitions = stats;
  parent.add(root);
  let disposed = false,
    complete = false,
    seed = 0x6e627233;
  const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    token = {
      dispose() {
        if (disposed) return;
        disposed = true;
        for (const m of meshes) m.dispose();
        for (const b of ownedBatches) {
          const i = colonyBatches.indexOf(b);
          if (i !== -1) colonyBatches.splice(i, 1);
        }
        for (const c of ownedChunks) {
          const i = chunks.indexOf(c);
          if (i !== -1) chunks.splice(i, 1);
        }
        root.removeFromParent();
        root.clear();
        resources.delete(token);
      },
    },
    ownMesh = (m) => {
      const dispose = m.dispose.bind(m);
      let released = false;
      m.dispose = () => {
        if (!released) {
          released = true;
          dispose();
        }
      };
      meshes.push(m);
    };
  resources.add(token);
  try {
    for (const [id, lx, lz] of PATCHES) {
      const anchor = new THREE.Vector3(...europaWorldPoint([lx, 0, lz])),
        groups = { fan: [], siphon: [] };
      for (let i = 0; i < 20; i++) {
        const angle = i * 2.399963229728653 + random() * 0.3,
          r = Math.sqrt((i + 0.5) / 20),
          x = anchor.x + Math.cos(angle) * r * 7,
          z = anchor.z + Math.sin(angle) * r * 12,
          kind = i % 4 ? "fan" : "siphon",
          fit = fitPlant(
            assets[kind],
            floor,
            x,
            z,
            1.8 + random() * 1.7,
            random() * Math.PI * 2,
          );
        if (!fit || reserved(fit.box)) continue;
        const sphere = fit.box.getBoundingSphere(new THREE.Sphere());
        if (
          isPositionBlocked(sphere.center, {
            colliders,
            radius: sphere.radius + 0.05,
          })
        )
          continue;
        groups[kind].push(fit);
        stats.records.push({
          patch: id,
          kind,
          position: new THREE.Vector3()
            .setFromMatrixPosition(fit.matrix)
            .toArray(),
          bounds: { min: fit.box.min.toArray(), max: fit.box.max.toArray() },
        });
      }
      let count = 0;
      for (const [kind, fits] of Object.entries(groups)) {
        if (!fits.length) continue;
        const asset = assets[kind],
          m = new THREE.InstancedMesh(
            asset.geometry,
            materials[kind],
            fits.length,
          ),
          box = new THREE.Box3();
        m.name = `europa_transition_${id}_${kind}`;
        m.userData.colonyKind = kind;
        fits.forEach((fit, i) => {
          m.setMatrixAt(i, fit.matrix);
          box.union(fit.box);
        });
        m.boundingBox = box;
        m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        root.add(m);
        ownMesh(m);
        addEuropaColonyLOD(m, asset, colonyBatches);
        const b = colonyBatches.at(-1);
        ownMesh(b.far);
        b.far.boundingBox = box.clone();
        ownedBatches.push(b);
        const c = { root: m, center: box.getCenter(new THREE.Vector3()) },
          farChunk = { root: b.far, center: c.center };
        chunks.push(c, farChunk);
        ownedChunks.push(c, farChunk);
        stats.batches++;
        count += fits.length;
        stats.nearTriangles += (fits.length * asset.geometry.index.count) / 3;
        stats.farTriangles += (fits.length * asset.farGeometry.index.count) / 3;
      }
      if (count) stats.patches++;
      stats.count += count;
      yield "colony-transition";
    }
    complete = true;
    return { root, stats, dispose: token.dispose };
  } finally {
    if (!complete) token.dispose();
  }
}
