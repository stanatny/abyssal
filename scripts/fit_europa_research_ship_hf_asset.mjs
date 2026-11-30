/** 把真实 HF 开口船舱压入既有八角承压环，不改变纹理、通道或原始接触。 */
import * as THREE from "three";
import {
  mergeVertices,
  mergeGeometries,
} from "three/addons/utils/BufferGeometryUtils.js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import {
  clipMeshToBox,
  subtractMeshBox,
} from "./europa_research_ship_geometry.mjs";

const PROFILE = [
  [-26, 0],
  [26, 0],
  [32, 6],
  [32, 34],
  [25, 41],
  [-25, 41],
  [-32, 34],
  [-32, 6],
];
const CENTRE = new THREE.Vector2(0, 20.5);
const HALF_THICKNESS = 0.625;
const ROOMS = [
  ["sample_archive", -81.6, -50.4],
  ["command", -50.4, -24],
  ["wet_laboratory", -24, 2.4],
  ["living_quarters", 2.4, 27.6],
  ["engineering", 27.6, 50.4],
  ["probe_hangar", 50.4, 81.6],
];
const BREACH = new THREE.Box3(
  new THREE.Vector3(30, 6, -12),
  new THREE.Vector3(34, 34, 20.4),
);
const USAGE =
  "Usage: node scripts/fit_europa_research_ship_hf_asset.mjs prepared-bay-mesh.json output-directory";
const decode = (value, Type) =>
  new Type(Uint8Array.from(Buffer.from(value, "base64")).buffer);
const encode = (value) =>
  Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString(
    "base64",
  );
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const planes = PROFILE.map((point, i) => {
  const next = PROFILE[(i + 1) % PROFILE.length];
  const normal = new THREE.Vector2(
    next[1] - point[1],
    point[0] - next[0],
  ).normalize();
  return {
    normal,
    constant: normal.dot(new THREE.Vector2(point[0], point[1]).sub(CENTRE)),
  };
});
const targetRadius = (theta, offset) => {
  const d = new THREE.Vector2(Math.cos(theta), Math.sin(theta));
  let radius = Infinity;
  for (const { normal, constant } of planes) {
    const projection = normal.dot(d);
    if (projection > 1e-12)
      radius = Math.min(radius, (constant + offset) / projection);
  }
  return radius;
};
const targetInnerCorners = planes.map((plane, i) => {
  const previous = planes[(i + planes.length - 1) % planes.length];
  const a = previous.normal,
    b = plane.normal;
  const determinant = a.x * b.y - a.y * b.x;
  const ca = previous.constant - HALF_THICKNESS,
    cb = plane.constant - HALF_THICKNESS;
  return [
    (ca * b.y - a.y * cb) / determinant,
    (a.x * cb - ca * b.x) / determinant,
  ];
});
const wedgeAngles = targetInnerCorners
  .map(([x, y]) => Math.atan2(y, x))
  .sort((a, b) => a - b);

function decodeGeometry(packed, preparedSource = true) {
  if (
    packed.format !== 1 ||
    !Number.isInteger(packed.vertices) ||
    packed.vertices < 3
  )
    throw Error("Expected a prepared format1 bay mesh");
  if (
    preparedSource &&
    (packed.kind !== "europa_research_bay" ||
      Math.abs(packed.yaw - Math.PI / 2) > 1e-8)
  )
    throw Error("Expected the measured canonical-Z research bay (yaw PI/2)");
  const position = decode(packed.position, Uint16Array);
  const normal = decode(packed.normal, Int16Array);
  const uv = decode(packed.uv, Uint16Array);
  const index = decode(packed.index, Uint16Array);
  if (
    position.length !== packed.vertices * 3 ||
    normal.length !== position.length ||
    uv.length !== packed.vertices * 2 ||
    index.length !== packed.triangles * 3
  )
    throw Error("Prepared bay attribute counts disagree");
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      Float32Array.from(
        position,
        (value, i) =>
          packed.min[i % 3] +
          (value / 65535) * (packed.max[i % 3] - packed.min[i % 3]),
      ),
      3,
    ),
  );
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      Float32Array.from(normal, (value) => value / 32767),
      3,
    ),
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      Float32Array.from(uv, (value) => value / 65535),
      2,
    ),
  );
  if (packed.color)
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        Float32Array.from(
          decode(packed.color, Uint8Array),
          (value) => value / 255,
        ),
        3,
      ),
    );
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  return geometry;
}

function channelsOf(geometry) {
  return ["position", "normal", "uv", "color"].filter((name) =>
    geometry.hasAttribute(name),
  );
}
function valueAt(geometry, i, names) {
  return Object.fromEntries(
    names.map((name) => {
      const a = geometry.getAttribute(name);
      return [
        name,
        Array.from(
          { length: a.itemSize },
          (_, k) => a.array[i * a.itemSize + k],
        ),
      ];
    }),
  );
}
function mixVertex(a, b, t, names) {
  return Object.fromEntries(
    names.map((name) => [
      name,
      a[name].map((value, i) => value + t * (b[name][i] - value)),
    ]),
  );
}
function clipWedgePolygon(polygon, normal, names) {
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    let da = normal[0] * a.position[0] + normal[1] * a.position[1];
    let db = normal[0] * b.position[0] + normal[1] * b.position[1];
    if (Math.abs(da) < 1e-10) da = 0;
    if (Math.abs(db) < 1e-10) db = 0;
    if (da >= 0) result.push(a);
    if (da >= 0 !== db >= 0)
      result.push(mixVertex(a, b, da / (da - db), names));
  }
  return result;
}

/** 八个角扇区避免平面三角形在映射后抄近路穿过内侧八角棱。 */
function splitAtInnerCorners(geometry) {
  const names = channelsOf(geometry),
    values = Object.fromEntries(names.map((name) => [name, []]));
  const p = geometry.getAttribute("position"),
    index = geometry.index;
  for (let k = 0; k < wedgeAngles.length; k++) {
    const start = wedgeAngles[k],
      end = wedgeAngles[(k + 1) % wedgeAngles.length];
    const n0 = [-Math.sin(start), Math.cos(start)],
      n1 = [Math.sin(end), -Math.cos(end)];
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      let polygon = [0, 1, 2].map((j) =>
        valueAt(geometry, index ? index.getX(i + j) : i + j, names),
      );
      polygon = clipWedgePolygon(polygon, n0, names);
      if (polygon.length < 3) continue;
      polygon = clipWedgePolygon(polygon, n1, names);
      for (let j = 1; j + 1 < polygon.length; j++)
        for (const vertex of [polygon[0], polygon[j], polygon[j + 1]])
          for (const name of names) values[name].push(...vertex[name]);
    }
  }
  const result = new THREE.BufferGeometry();
  for (const name of names)
    result.setAttribute(
      name,
      new THREE.Float32BufferAttribute(
        values[name],
        geometry.getAttribute(name).itemSize,
      ),
    );
  return result;
}

/** 把实际中央截取段沿 Z 投影，求稳定的径向内外壳包络，避免逐顶点包络跳变。 */
function projectedEnvelope(geometry) {
  const resolution = 8192,
    inner = new Float64Array(resolution).fill(Infinity),
    outer = new Float64Array(resolution).fill(-Infinity);
  const p = geometry.getAttribute("position"),
    index = geometry.index,
    turn = Math.PI * 2;
  for (let i = 0; i < (index?.count ?? p.count); i += 3)
    for (let e = 0; e < 3; e++) {
      const ai = index ? index.getX(i + e) : i + e,
        bi = index ? index.getX(i + ((e + 1) % 3)) : i + ((e + 1) % 3);
      const ax = p.getX(ai),
        ay = p.getY(ai),
        bx = p.getX(bi),
        by = p.getY(bi);
      const ex = bx - ax,
        ey = by - ay;
      let aa = Math.atan2(ay, ax),
        ab = Math.atan2(by, bx);
      while (ab - aa > Math.PI) ab -= turn;
      while (ab - aa < -Math.PI) ab += turn;
      const start = Math.ceil((Math.min(aa, ab) / turn) * resolution - 1e-9),
        end = Math.floor((Math.max(aa, ab) / turn) * resolution + 1e-9);
      for (let k = start; k <= end; k++) {
        const angle = (k / resolution) * turn,
          dx = Math.cos(angle),
          dy = Math.sin(angle),
          determinant = dx * ey - dy * ex;
        if (Math.abs(determinant) < 1e-14) continue;
        const radius = (ax * ey - ay * ex) / determinant,
          u = (ax * dy - ay * dx) / determinant;
        if (radius < 0 || u < -1e-8 || u > 1 + 1e-8) continue;
        const slot = ((k % resolution) + resolution) % resolution;
        inner[slot] = Math.min(inner[slot], radius);
        outer[slot] = Math.max(outer[slot], radius);
      }
    }
  if (
    [...inner].some(
      (value, i) =>
        !Number.isFinite(value) ||
        !Number.isFinite(outer[i]) ||
        outer[i] - value < 0.01,
    )
  )
    throw Error(
      "Central projected shell does not provide a complete, thick radial annulus",
    );
  const sample = (theta) => {
    const fractional = ((((theta / turn) % 1) + 1) % 1) * resolution,
      a = Math.floor(fractional) % resolution,
      b = (a + 1) % resolution,
      t = fractional - Math.floor(fractional);
    return {
      inner: inner[a] + t * (inner[b] - inner[a]),
      outer: outer[a] + t * (outer[b] - outer[a]),
    };
  };
  return { resolution, inner, outer, sample };
}

/** 所有 Z 使用同一实测剖面函数；只压缩壁厚，不让纵向管线出现不连续折痕。 */
function radialFitter(source, envelopeSource, longitudinalScale) {
  const envelope = projectedEnvelope(envelopeSource),
    cache = new Map();
  const diagnostics = {
    queries: 0,
    clamped: 0,
    envelopeResolution: envelope.resolution,
    minThickness: Math.min(
      ...envelope.outer.map((value, i) => value - envelope.inner[i]),
    ),
    maxThickness: Math.max(
      ...envelope.outer.map((value, i) => value - envelope.inner[i]),
    ),
    centralEnvelope: [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((theta) => ({
      theta,
      ...envelope.sample(theta),
    })),
  };
  function map(position) {
    const key = position.map((value) => value.toFixed(8)).join(",");
    if (cache.has(key)) return cache.get(key);
    diagnostics.queries++;
    const theta = Math.atan2(position[1], position[0]),
      radius = Math.hypot(position[0], position[1]),
      { inner, outer } = envelope.sample(theta);
    const rawT = (radius - inner) / (outer - inner);
    if (rawT < -1e-6 || rawT > 1 + 1e-6) diagnostics.clamped++;
    const t = clamp(rawT, 0, 1),
      ri = targetRadius(theta, -HALF_THICKNESS),
      ro = targetRadius(theta, HALF_THICKNESS),
      r = ri + (ro - ri) * t;
    const result = [
      Math.cos(theta) * r,
      CENTRE.y + Math.sin(theta) * r,
      position[2] * longitudinalScale,
    ];
    cache.set(key, result);
    return result;
  }
  const geometry = source.clone(),
    positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++)
    positions.setXYZ(
      i,
      ...map(
        Array.from(
          source.getAttribute("position").array.subarray(i * 3, i * 3 + 3),
        ),
      ),
    );

  const deck = makeSingleDeckSurface(geometry);
  geometry.dispose();
  deck.geometry.computeBoundingBox();
  diagnostics.deckUnion = deck.diagnostics;
  return { geometry: deck.geometry, diagnostics };
}

function clipSurfacePolygon(polygon, plane, names, inside = true) {
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    const signed = (v) =>
      plane.n.reduce((sum, value, k) => sum + value * v.position[k], plane.c);
    let da = signed(a),
      db = signed(b);
    if (Math.abs(da) < 1e-9) da = 0;
    if (Math.abs(db) < 1e-9) db = 0;
    const keepA = inside ? da >= 0 : da < 0,
      keepB = inside ? db >= 0 : db < 0;
    if (keepA) result.push(a);
    if (keepA !== keepB) result.push(mixVertex(a, b, da / (da - db), names));
  }
  const unique = result.filter(
    (v, i) =>
      !i ||
      v.position.some(
        (value, k) => Math.abs(value - result[i - 1].position[k]) > 1e-9,
      ),
  );
  if (
    unique.length > 1 &&
    unique[0].position.every(
      (value, k) => Math.abs(value - unique.at(-1).position[k]) <= 1e-9,
    )
  )
    unique.pop();
  return unique.length >= 3 ? unique : [];
}
function hasSurface(polygon) {
  if (polygon.length < 3) return false;
  const a = new THREE.Vector3(...polygon[0].position),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = 1; i + 1 < polygon.length; i++)
    if (
      b
        .fromArray(polygon[i].position)
        .sub(a)
        .cross(c.fromArray(polygon[i + 1].position).sub(a))
        .lengthSq() > 1e-16
    )
      return true;
  return false;
}
function clipSurfacePlanes(polygon, planes, names) {
  for (const plane of planes) {
    polygon = clipSurfacePolygon(polygon, plane, names);
    if (!polygon.length) break;
  }
  return polygon;
}
function subtractSurfacePlanes(polygon, planes, names) {
  const outside = [];
  for (const plane of planes) {
    const part = clipSurfacePolygon(polygon, plane, names, false);
    if (hasSurface(part)) outside.push(part);
    polygon = clipSurfacePolygon(polygon, plane, names);
    if (!polygon.length) break;
  }
  return outside;
}
function geometryFromPolygons(polygons, names, source) {
  const values = Object.fromEntries(names.map((name) => [name, []]));
  for (const polygon of polygons)
    for (let i = 1; i + 1 < polygon.length; i++)
      for (const vertex of [polygon[0], polygon[i], polygon[i + 1]])
        for (const name of names) values[name].push(...vertex[name]);
  const geometry = new THREE.BufferGeometry();
  for (const name of names)
    geometry.setAttribute(
      name,
      new THREE.Float32BufferAttribute(
        values[name],
        source.getAttribute(name).itemSize,
      ),
    );
  return geometry;
}

/** 地板并集边界插入共享 T 点；中心扇分保留每段边界，避免16位量化后长边漏缝。 */
function conformingFloorTriangles(polygons, names) {
  const points = [],
    pointIds = new Map(),
    grid = new Map(),
    cell = 4;
  for (const polygon of polygons)
    for (const vertex of polygon) {
      const key = `${vertex.position[0].toFixed(7)},${vertex.position[2].toFixed(7)}`;
      if (pointIds.has(key)) continue;
      const id = points.length,
        value = [vertex.position[0], vertex.position[2]];
      pointIds.set(key, id);
      points.push(value);
      const slot = `${Math.floor(value[0] / cell)}:${Math.floor(value[1] / cell)}`;
      if (!grid.has(slot)) grid.set(slot, []);
      grid.get(slot).push(id);
    }
  const cross = (a, b, c) =>
    (b.position[0] - a.position[0]) * (c.position[2] - a.position[2]) -
    (b.position[2] - a.position[2]) * (c.position[0] - a.position[0]);
  const signedArea = (polygon) =>
    polygon.reduce((sum, a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return (
        sum + a.position[0] * b.position[2] - b.position[0] * a.position[2]
      );
    }, 0);
  const output = [];
  let inserted = 0;
  for (const polygon of polygons) {
    const boundary = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length],
        dx = b.position[0] - a.position[0],
        dz = b.position[2] - a.position[2],
        squared = dx * dx + dz * dz;
      boundary.push(a);
      if (squared < 1e-16) continue;
      const ids = new Set();
      for (
        let x = Math.floor(
          (Math.min(a.position[0], b.position[0]) - 1e-5) / cell,
        );
        x <= Math.floor((Math.max(a.position[0], b.position[0]) + 1e-5) / cell);
        x++
      )
        for (
          let z = Math.floor(
            (Math.min(a.position[2], b.position[2]) - 1e-5) / cell,
          );
          z <=
          Math.floor((Math.max(a.position[2], b.position[2]) + 1e-5) / cell);
          z++
        )
          for (const id of grid.get(`${x}:${z}`) || []) ids.add(id);
      const insertions = [];
      for (const id of ids) {
        const point = points[id],
          px = point[0] - a.position[0],
          pz = point[1] - a.position[2],
          t = (px * dx + pz * dz) / squared;
        if (
          t <= 1e-7 ||
          t >= 1 - 1e-7 ||
          (px * dz - pz * dx) ** 2 > 1e-10 * squared
        )
          continue;
        insertions.push({ t, point });
      }
      insertions.sort((a, b) => a.t - b.t);
      let previous;
      for (const { t, point } of insertions) {
        if (
          previous &&
          Math.hypot(point[0] - previous[0], point[1] - previous[1]) < 1e-7
        )
          continue;
        const vertex = mixVertex(a, b, t, names);
        vertex.position = [point[0], 0.625, point[1]];
        boundary.push(vertex);
        previous = point;
        inserted++;
      }
    }
    // 通常用保留共线边点的耳切；数值上极薄的剩余凸片才使用属性中心扇分。
    const work = boundary.filter(
      (v, i) =>
        !i ||
        Math.hypot(
          v.position[0] - boundary[i - 1].position[0],
          v.position[2] - boundary[i - 1].position[2],
        ) > 1e-8,
    );
    if (
      work.length > 1 &&
      Math.hypot(
        work[0].position[0] - work.at(-1).position[0],
        work[0].position[2] - work.at(-1).position[2],
      ) <= 1e-8
    )
      work.pop();
    let area = signedArea(work);
    const sign = Math.sign(area);
    while (work.length > 3) {
      let clipped = false;
      for (let i = 0; i < work.length; i++) {
        const previous = (i + work.length - 1) % work.length,
          next = (i + 1) % work.length,
          a = work[previous],
          b = work[i],
          c = work[next],
          earArea = cross(a, b, c);
        if (earArea * sign <= 1e-13 || (area - earArea) * sign <= 1e-13)
          continue;
        const occupied = work.some(
          (point, j) =>
            j !== previous &&
            j !== i &&
            j !== next &&
            cross(a, b, point) * sign >= -1e-14 &&
            cross(b, c, point) * sign >= -1e-14 &&
            cross(c, a, point) * sign >= -1e-14,
        );
        if (occupied) continue;
        output.push([a, b, c]);
        work.splice(i, 1);
        area -= earArea;
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
    if (work.length === 3) {
      if (Math.abs(cross(...work)) > 1e-13) output.push(work);
      continue;
    }
    const centre = Object.fromEntries(
      names.map((name) => [
        name,
        work[0][name].map(
          (_, k) => work.reduce((sum, v) => sum + v[name][k], 0) / work.length,
        ),
      ]),
    );
    centre.position[1] = 0.625;
    for (let i = 0; i < work.length; i++) {
      const a = work[i],
        b = work[(i + 1) % work.length];
      if (cross(centre, a, b) * sign > 1e-13) output.push([centre, a, b]);
    }
  }
  return {
    triangles: output,
    diagnostics: {
      sharedPositions: points.length,
      insertedBoundaryPoints: inserted,
      triangles: output.length,
    },
  };
}

/** 多层真实内甲板贴平之后做精确 XZ 可见并集，保留上层原 UV，避免共面重影。 */
function makeSingleDeckSurface(geometry) {
  const names = channelsOf(geometry),
    p = geometry.getAttribute("position");
  const floorPlanes = [
    { n: [1, 0, 0], c: 26 },
    { n: [-1, 0, 0], c: 26 },
    { n: [0, 1, 0], c: 0.625 },
    { n: [0, -1, 0], c: 0.625 },
  ];
  const rest = [],
    floor = [];
  let extractedUpward = 0;
  for (let i = 0; i < p.count; i += 3) {
    const polygon = [0, 1, 2].map((k) => valueAt(geometry, i + k, names));
    const [a, b, c] = polygon.map((v) => v.position);
    const areaXZ =
      (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
    if (areaXZ >= -1e-10) {
      rest.push(polygon);
      continue;
    }
    const clipped = clipSurfacePlanes(polygon, floorPlanes, names);
    if (!hasSurface(clipped)) {
      rest.push(polygon);
      continue;
    }
    rest.push(...subtractSurfacePlanes(polygon, floorPlanes, names));
    const height =
      clipped.reduce((sum, v) => sum + v.position[1], 0) / clipped.length;
    const top = clipped.map((v) => ({
      ...v,
      position: [v.position[0], 0.625, v.position[2]],
    }));
    const bounds = [
      Math.min(...top.map((v) => v.position[0])),
      Math.max(...top.map((v) => v.position[0])),
      Math.min(...top.map((v) => v.position[2])),
      Math.max(...top.map((v) => v.position[2])),
    ];
    floor.push({ polygon: top, height, bounds });
    extractedUpward++;
  }
  floor.sort((a, b) => b.height - a.height);
  const grid = new Map(),
    covered = [],
    cell = 4,
    visible = [];
  const cells = (bounds) => {
    const result = [];
    for (
      let x = Math.floor(bounds[0] / cell);
      x <= Math.floor(bounds[1] / cell);
      x++
    )
      for (
        let z = Math.floor(bounds[2] / cell);
        z <= Math.floor(bounds[3] / cell);
        z++
      )
        result.push(`${x}:${z}`);
    return result;
  };
  for (const candidate of floor) {
    const ids = new Set(
      cells(candidate.bounds).flatMap((key) => grid.get(key) || []),
    );
    let pieces = [candidate.polygon];
    for (const id of ids) {
      const prior = covered[id];
      if (
        candidate.bounds[0] >= prior.bounds[1] - 1e-8 ||
        candidate.bounds[1] <= prior.bounds[0] + 1e-8 ||
        candidate.bounds[2] >= prior.bounds[3] - 1e-8 ||
        candidate.bounds[3] <= prior.bounds[2] + 1e-8
      )
        continue;
      const next = [];
      for (const piece of pieces) {
        const intersection = clipSurfacePlanes(piece, prior.planes, names);
        if (!hasSurface(intersection)) next.push(piece);
        else next.push(...subtractSurfacePlanes(piece, prior.planes, names));
      }
      pieces = next;
      if (!pieces.length) break;
    }
    if (!pieces.length) continue;
    visible.push(...pieces);
    const planes = candidate.polygon.map((a, i) => {
      const b = candidate.polygon[(i + 1) % candidate.polygon.length],
        dx = b.position[0] - a.position[0],
        dz = b.position[2] - a.position[2];
      const n = [dz, 0, -dx];
      return { n, c: -n[0] * a.position[0] - n[2] * a.position[2] };
    });
    const id = covered.length;
    covered.push({ ...candidate, planes });
    for (const key of cells(candidate.bounds)) {
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(id);
    }
  }
  const conforming = conformingFloorTriangles(visible, names);
  const output = geometryFromPolygons(
    [...rest, ...conforming.triangles],
    names,
    geometry,
  );
  return {
    geometry: output,
    diagnostics: {
      sourceUpwardTriangles: floor.length,
      extractedUpward,
      visiblePolygons: visible.length,
      conforming: conforming.diagnostics,
      visibleTriangles: visible.reduce((sum, p) => sum + p.length - 2, 0),
      method:
        "Exact non-overlapping XZ union of original HF inner-floor surfaces, higher original source surface wins; clipping preserves barycentric UV/color",
    },
  };
}

/** 在真实八块有限承压板的并集中保留 HF 表面；逐次减去已分配部分避免重叠。 */
function confineToPressurePanels(geometry) {
  const panels = [];
  for (let edge = 0; edge < PROFILE.length; edge++) {
    const a = PROFILE[edge],
      b = PROFILE[(edge + 1) % PROFILE.length],
      width = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tx = (b[0] - a[0]) / width,
      ty = (b[1] - a[1]) / width,
      nx = -ty,
      ny = tx,
      cx = (a[0] + b[0]) / 2,
      cy = (a[1] + b[1]) / 2;
    for (const [z0, z1] of edge === 2
      ? [
          [-81.6, -12],
          [20.4, 81.6],
        ]
      : [[-81.6, 81.6]])
      panels.push([
        { n: [tx, ty, 0], c: -tx * cx - ty * cy + width / 2 },
        { n: [-tx, -ty, 0], c: tx * cx + ty * cy + width / 2 },
        { n: [nx, ny, 0], c: -nx * cx - ny * cy + 0.625 },
        { n: [-nx, -ny, 0], c: nx * cx + ny * cy + 0.625 },
        { n: [0, 0, 1], c: -z0 },
        { n: [0, 0, -1], c: z1 },
      ]);
  }
  const names = channelsOf(geometry),
    position = geometry.getAttribute("position"),
    index = geometry.index,
    output = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const polygon = [0, 1, 2].map((k) =>
      valueAt(geometry, index ? index.getX(i + k) : i + k, names),
    );
    const contained = panels.some((planes) =>
      polygon.every((v) =>
        planes.every(
          (p) =>
            p.n.reduce((sum, value, k) => sum + value * v.position[k], p.c) >=
            -1e-5,
        ),
      ),
    );
    if (contained) {
      output.push(polygon);
      continue;
    }
    let remaining = [polygon];
    for (const planes of panels) {
      const next = [];
      for (const piece of remaining) {
        const kept = clipSurfacePlanes(piece, planes, names);
        if (!hasSurface(kept)) next.push(piece);
        else {
          output.push(kept);
          next.push(...subtractSurfacePlanes(piece, planes, names));
        }
      }
      remaining = next;
      if (!remaining.length) break;
    }
  }
  if (!output.length)
    throw Error(
      "Generated shell has no surface inside the real pressure panels",
    );
  return geometryFromPolygons(output, names, geometry);
}

/** 同位置且源法线相同的图集裂缝共享变形后法线；真实硬边仍分开。 */
function recomputeNormalClusters(geometry) {
  const p = geometry.getAttribute("position"),
    n = geometry.getAttribute("normal");
  const buckets = new Map(),
    assignments = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const good = [],
    values = Object.fromEntries(channelsOf(geometry).map((name) => [name, []]));
  let degenerate = 0,
    clusters = 0,
    orientationSplits = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const face = b.sub(a).cross(c.sub(a));
    if (face.lengthSq() < 1e-14) {
      degenerate++;
      continue;
    }
    const faceDirection = face.clone().normalize();
    for (let j = 0; j < 3; j++) {
      const v = i + j;
      const key =
        [p.getX(v), p.getY(v), p.getZ(v)]
          .map((x) => Math.round(x * 1e5))
          .join(",") +
        ":" +
        [n.getX(v), n.getY(v), n.getZ(v)]
          .map((x) => Math.round(x * 1e3))
          .join(",");
      if (!buckets.has(key)) buckets.set(key, []);
      const bucket = buckets.get(key);
      // 激烈压缩后产生的新硬折面单独归组，不让相对的细面抵消，也不跨 UV 裂缝造亮线。
      let cluster = bucket.find(
        (entry) => entry.reference.dot(faceDirection) >= 0.8,
      );
      if (!cluster) {
        if (bucket.length) orientationSplits++;
        cluster = {
          reference: faceDirection.clone(),
          sum: new THREE.Vector3(),
        };
        bucket.push(cluster);
        clusters++;
      }
      cluster.sum.add(face);
      assignments[v] = cluster;
      good.push(v);
    }
  }
  for (const i of good)
    for (const name of Object.keys(values)) {
      const attribute = geometry.getAttribute(name);
      if (name === "normal") {
        const normal = assignments[i].sum.clone().normalize();
        if (normal.lengthSq() < 0.5)
          throw Error("Invalid deformed normal cluster");
        values[name].push(normal.x, normal.y, normal.z);
      } else
        for (let k = 0; k < attribute.itemSize; k++)
          values[name].push(attribute.array[i * attribute.itemSize + k]);
    }
  const result = new THREE.BufferGeometry();
  for (const name of Object.keys(values))
    result.setAttribute(
      name,
      new THREE.Float32BufferAttribute(
        values[name],
        geometry.getAttribute(name).itemSize,
      ),
    );
  const indexed = mergeVertices(result, 1e-6);
  result.dispose();
  return {
    geometry: indexed,
    degenerate,
    clusters,
    orientationSplits,
    cancelledClusters: 0,
  };
}

function packGeometry(name, geometry) {
  geometry.computeBoundingBox();
  const p = geometry.getAttribute("position"),
    n = geometry.getAttribute("normal"),
    uv = geometry.getAttribute("uv"),
    c = geometry.getAttribute("color");
  if (!geometry.index || p.count > 65535)
    throw Error("Fitted room exceeds Uint16 vertex budget");
  const min = geometry.boundingBox.min.toArray(),
    max = geometry.boundingBox.max.toArray();
  // UV/法线裂缝独立保留；仅把数值上同一几何点规范成相同位置，避免量化后张开毫米级裂口。
  const canonical = new Float32Array(p.array),
    cells = new Map(),
    tolerance = 1e-5;
  let canonicalizedVertices = 0,
    maxCanonicalDisplacement = 0;
  for (let i = 0; i < p.count; i++) {
    const value = Array.from(canonical.subarray(i * 3, i * 3 + 3)),
      cell = value.map((v) => Math.floor(v / tolerance));
    let shared;
    for (let x = -1; x <= 1 && !shared; x++)
      for (let y = -1; y <= 1 && !shared; y++)
        for (let z = -1; z <= 1 && !shared; z++)
          shared = (
            cells.get(`${cell[0] + x},${cell[1] + y},${cell[2] + z}`) || []
          ).find(
            (v) => Math.hypot(...v.map((x, k) => x - value[k])) <= tolerance,
          );
    if (shared) {
      const displacement = Math.hypot(...shared.map((x, k) => x - value[k]));
      if (displacement > 0) canonicalizedVertices++;
      maxCanonicalDisplacement = Math.max(
        maxCanonicalDisplacement,
        displacement,
      );
      canonical.set(shared, i * 3);
    } else {
      const key = cell.join(",");
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(value);
    }
  }
  const q = new Uint16Array(p.count * 3),
    nq = new Int16Array(p.count * 3),
    uq = new Uint16Array(p.count * 2),
    cq = c ? new Uint8Array(p.count * 3) : null;
  for (let i = 0; i < p.count; i++) {
    for (let k = 0; k < 3; k++) {
      q[i * 3 + k] = Math.round(
        clamp((canonical[i * 3 + k] - min[k]) / (max[k] - min[k]), 0, 1) *
          65535,
      );
      nq[i * 3 + k] = Math.round(clamp(n.array[i * 3 + k], -1, 1) * 32767);
      if (cq) cq[i * 3 + k] = Math.round(clamp(c.array[i * 3 + k], 0, 1) * 255);
    }
    for (let k = 0; k < 2; k++)
      uq[i * 2 + k] = Math.round(clamp(uv.array[i * 2 + k], 0, 1) * 65535);
  }
  // 最终16位位置解码后再检查，不能把离线浮点的非零面积冒充实际交付面。
  const quantizedPosition = (i) =>
    new THREE.Vector3(
      ...[0, 1, 2].map((k) =>
        Math.fround(min[k] + (q[i * 3 + k] / 65535) * (max[k] - min[k])),
      ),
    );
  const indices = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    crossPoint = new THREE.Vector3();
  let removedQuantizedDegenerateTriangles = 0,
    removedQuantizedInvertedTriangles = 0,
    removedQuantizedOpposedNormalTriangles = 0;
  for (let i = 0; i < geometry.index.count; i += 3) {
    const ids = [0, 1, 2].map((k) => geometry.index.getX(i + k));
    const vertices = ids.map(quantizedPosition);
    const face = vertices[1]
      .clone()
      .sub(vertices[0])
      .cross(vertices[2].clone().sub(vertices[0]));
    if (face.lengthSq() < 4e-20) {
      removedQuantizedDegenerateTriangles++;
      continue;
    }
    a.fromBufferAttribute(p, ids[0]);
    b.fromBufferAttribute(p, ids[1]);
    crossPoint.fromBufferAttribute(p, ids[2]);
    const originalFace = b.sub(a).cross(crossPoint.sub(a));
    if (face.dot(originalFace) <= 0) {
      removedQuantizedInvertedTriangles++;
      continue;
    }
    const averageNormal = ids.reduce(
      (sum, id) => sum.add(new THREE.Vector3().fromArray(nq, id * 3)),
      new THREE.Vector3(),
    );
    if (face.dot(averageNormal) <= 0) {
      if (face.length() > 0.002)
        throw Error("Quantized surface has a meaningful opposed normal face");
      removedQuantizedOpposedNormalTriangles++;
      continue;
    }
    indices.push(...ids);
  }
  return {
    name,
    vertices: p.count,
    triangles: indices.length / 3,
    removedQuantizedDegenerateTriangles,
    removedQuantizedInvertedTriangles,
    removedQuantizedOpposedNormalTriangles,
    positionCanonicalization: {
      toleranceLocal: tolerance,
      canonicalizedVertices,
      maxDisplacementLocal: maxCanonicalDisplacement,
    },
    min,
    max,
    position: encode(q),
    normal: encode(nq),
    uv: encode(uq),
    index: encode(Uint16Array.from(indices)),
    ...(cq ? { color: encode(cq) } : {}),
  };
}

function measureAnnulus(geometry) {
  const p = geometry.getAttribute("position"),
    index = geometry.index;
  let innerIntrusion = 0,
    outerEscape = 0;
  const samples = [];
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    const vertices = [0, 1, 2].map((j) =>
      new THREE.Vector3().fromBufferAttribute(
        p,
        index ? index.getX(i + j) : i + j,
      ),
    );
    samples.push(
      ...vertices,
      vertices[0].clone().add(vertices[1]).multiplyScalar(0.5),
      vertices[1].clone().add(vertices[2]).multiplyScalar(0.5),
      vertices[2].clone().add(vertices[0]).multiplyScalar(0.5),
      vertices[0]
        .clone()
        .add(vertices[1])
        .add(vertices[2])
        .multiplyScalar(1 / 3),
    );
  }
  for (const point of samples) {
    const xy = new THREE.Vector2(point.x, point.y).sub(CENTRE);
    const clearances = planes.map(
      ({ normal, constant }) => normal.dot(xy) - (constant - HALF_THICKNESS),
    );
    innerIntrusion = Math.max(innerIntrusion, -Math.max(...clearances));
    outerEscape = Math.max(
      outerEscape,
      ...planes.map(
        ({ normal, constant }) => normal.dot(xy) - (constant + HALF_THICKNESS),
      ),
    );
  }
  return {
    samples: samples.length,
    maxInnerIntrusionLocal: innerIntrusion,
    maxOuterEscapeLocal: outerEscape,
  };
}

function nearest(meshes, origin, direction, max = 200) {
  const ray = new THREE.Raycaster(origin, direction, 0, max);
  const hits = ray.intersectObjects(meshes, false);
  return hits[0] ?? null;
}
function coverageReport(parts) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
  const meshes = parts.map(
    ({ geometry }) => new THREE.Mesh(geometry, material),
  );
  for (const mesh of meshes) mesh.updateMatrixWorld(true);
  const floor = [],
    roof = [],
    radial = [],
    openPorts = [];
  const excludedBreach = (point) =>
    point.x >= 29.9 &&
    point.y > 6.02 &&
    point.y < 33.98 &&
    point.z > -11.98 &&
    point.z < 20.38;
  for (let room = 0; room < ROOMS.length; room++) {
    const [, z0, z1] = ROOMS[room];
    for (const f of [0.08, 0.25, 0.5, 0.75, 0.92]) {
      const z = z0 + (z1 - z0) * f;
      for (const x of [-24, -18, -10, 0, 10, 18, 24]) {
        const from = new THREE.Vector3(x, 20.5, z);
        const down = nearest(meshes, from, new THREE.Vector3(0, -1, 0), 25);
        const up = nearest(meshes, from, new THREE.Vector3(0, 1, 0), 25);
        floor.push({ room, x, z, y: down?.point.y ?? null });
        roof.push({ room, x, z, y: up?.point.y ?? null });
      }
      for (let k = 0; k < 72; k++) {
        const theta = (k * Math.PI) / 36,
          d = new THREE.Vector3(Math.cos(theta), Math.sin(theta), 0);
        const expected = new THREE.Vector3(
          d.x * targetRadius(theta, -HALF_THICKNESS),
          CENTRE.y + d.y * targetRadius(theta, -HALF_THICKNESS),
          z,
        );
        const inside = nearest(
          meshes,
          new THREE.Vector3(0, CENTRE.y, z),
          d,
          45,
        );
        const outside = nearest(
          meshes,
          new THREE.Vector3(0, CENTRE.y, z).addScaledVector(d, 50),
          d.clone().negate(),
          50,
        );
        radial.push({
          room,
          theta,
          z,
          breach: excludedBreach(expected),
          inner: inside?.distance ?? null,
          innerExpected: targetRadius(theta, -HALF_THICKNESS),
          outer: outside ? 50 - outside.distance : null,
          outerExpected: targetRadius(theta, HALF_THICKNESS),
        });
      }
    }
  }
  for (const z of [-82, 82])
    for (const x of [-20, -10, 0, 10, 20])
      for (const y of [4, 12, 21, 30, 37]) {
        const direction = new THREE.Vector3(0, 0, z < 0 ? 1 : -1);
        const hit = nearest(
          meshes,
          new THREE.Vector3(x, y, z),
          direction,
          163.99,
        );
        openPorts.push({ x, y, z, clear: !hit });
      }
  const breach = [];
  for (const y of [7, 12, 18, 24, 32])
    for (const z of [-11, -7, 0, 10, 19]) {
      const hit = nearest(
        meshes,
        new THREE.Vector3(38, y, z),
        new THREE.Vector3(-1, 0, 0),
        12,
      );
      breach.push({ y, z, clear: !hit });
    }
  const solid = radial.filter((sample) => !sample.breach);
  const summary = {
    floorProbes: floor.length,
    floorMisses: floor.filter((r) => r.y === null).length,
    floorY: [
      Math.min(...floor.map((r) => r.y ?? Infinity)),
      Math.max(...floor.map((r) => r.y ?? -Infinity)),
    ],
    ceilingProbes: roof.length,
    ceilingMisses: roof.filter((r) => r.y === null).length,
    ceilingY: [
      Math.min(...roof.map((r) => r.y ?? Infinity)),
      Math.max(...roof.map((r) => r.y ?? -Infinity)),
    ],
    interiorRays: solid.length,
    interiorMisses: solid.filter((r) => r.inner === null).length,
    exteriorMisses: solid.filter((r) => r.outer === null).length,
    maxInnerSurfaceOffsetLocal: Math.max(
      ...solid.map((r) =>
        r.inner === null ? Infinity : r.inner - r.innerExpected,
      ),
    ),
    maxOuterSurfaceOffsetLocal: Math.max(
      ...solid.map((r) =>
        r.outer === null ? Infinity : r.outerExpected - r.outer,
      ),
    ),
    axialPortalProbes: openPorts.length,
    axialPortalBlocked: openPorts.filter((r) => !r.clear).length,
    breachProbes: breach.length,
    breachBlocked: breach.filter((r) => !r.clear).length,
  };
  material.dispose();
  return { summary, floor, roof, radial, openPorts, breach };
}

export async function fitEuropaResearchShipAsset(input, outDir) {
  const inputBytes = await readFile(input),
    packed = JSON.parse(inputBytes);
  const source = decodeGeometry(packed);
  const longitudinalScale = 65.25 / (packed.max[0] - packed.min[0]);
  const longest = Math.max(...ROOMS.map(([, a, b]) => b - a));
  const central = clipMeshToBox(
    source,
    new THREE.Box3(
      new THREE.Vector3(
        -Infinity,
        -Infinity,
        -longest / (2 * longitudinalScale),
      ),
      new THREE.Vector3(Infinity, Infinity, longest / (2 * longitudinalScale)),
    ),
  );
  const sectors = splitAtInnerCorners(central);
  const fitted = radialFitter(sectors, central, longitudinalScale);
  const parts = [];
  for (const [name, start, end] of ROOMS) {
    const localHalfLength = (end - start) / 2;
    const clipped = clipMeshToBox(
      fitted.geometry,
      new THREE.Box3(
        new THREE.Vector3(-Infinity, -Infinity, -localHalfLength),
        new THREE.Vector3(Infinity, Infinity, localHalfLength),
      ),
    );
    clipped.translate(0, 0, (start + end) / 2);
    const cut = subtractMeshBox(clipped, BREACH);
    const confined = confineToPressurePanels(cut);
    const recomputed = recomputeNormalClusters(confined);
    confined.dispose();
    parts.push({
      name: `europa_research_${name}_hf_shell`,
      geometry: recomputed.geometry,
      removedDegenerateTriangles: recomputed.degenerate,
      normalClusters: recomputed.clusters,
      orientationNormalSplits: recomputed.orientationSplits,
      cancelledNormalCorners: recomputed.cancelledClusters,
    });
    clipped.dispose();
    cut.dispose();
  }
  const annulus = parts.map(({ name, geometry }) => ({
    name,
    ...measureAnnulus(geometry),
  }));
  if (
    annulus.some(
      (r) => r.maxInnerIntrusionLocal > 0.001 || r.maxOuterEscapeLocal > 0.001,
    )
  )
    throw Error("Fitted triangles escape the authoritative pressure annulus");
  const prequantizedCoverage = coverageReport(parts);
  const packedParts = parts.map(({ name, geometry }) =>
    packGeometry(name, geometry),
  );
  const quantizedParts = packedParts.map((part) => ({
    name: part.name,
    geometry: decodeGeometry({ ...part, format: 1 }, false),
  }));
  const coverage = coverageReport(quantizedParts);
  const quantizedAnnulus = quantizedParts.map(({ name, geometry }) => ({
    name,
    ...measureAnnulus(geometry),
  }));
  const output = {
    format: 1,
    source: packed.source,
    sourceSha256: packed.sourceSha256,
    sourceMaterial: packed.sourceMaterial,
    parts: packedParts,
    fitMetadata: {
      method:
        "One measured projected central-span canonical-Z radial envelope shared by every longitudinal vertex and mapped monotonically into the parallel-offset pressure octagon; central source Z cropped per room, never stretched per room",
      preparedSourceSha256: sha256(inputBytes),
      sourceNormalization: packed.sourceNormalization,
      sourceNormalTreatment: packed.sourceNormalTreatment,
      sourcePreparation: packed.preparation,
      textureBake: packed.textureBake,
      profile: PROFILE,
      centre: CENTRE.toArray(),
      halfThickness: HALF_THICKNESS,
      longitudinalScale,
      originalSourceLengthLocal:
        longitudinalScale * (packed.max[2] - packed.min[2]),
      rooms: ROOMS.map(([name, minZ, maxZ]) => ({ name, minZ, maxZ })),
      breach: { min: BREACH.min.toArray(), max: BREACH.max.toArray() },
      confinement:
        "Sequential union clipping to the eight original finite pressure-panel box solids, with the original right-wall sections; no invented contacts or capping faces",
      doorPolicy:
        "Existing five alternating-door/service-window bulkheads and contacts retained; no generated cap or new door surface",
      normalMethod:
        "Area-weighted deformed face normals shared only at coincident positions with matching valid source-normal clusters and compatible geometric directions; opposing deformed faces stay split; source UV hard edges remain split",
      deckMethod:
        "All actual geometric upward-facing HF surfaces within the original finite flat-floor slab X[-26,26]/Y[-0.625,0.625] extracted and fitted to Y0.625, then exact non-overlapping XZ union; downward exterior floor and outside chamfers unchanged; original barycentric UV/PBR/color retained",
      diagnostics: {
        ...fitted.diagnostics,
        parts: parts.map(
          ({
            name,
            removedDegenerateTriangles,
            normalClusters,
            orientationNormalSplits,
            cancelledNormalCorners,
          }) => ({
            name,
            removedDegenerateTriangles,
            normalClusters,
            orientationNormalSplits,
            cancelledNormalCorners,
          }),
        ),
      },
      prequantizedAnnulus: annulus,
      annulus: quantizedAnnulus,
      prequantizedCoverage: prequantizedCoverage.summary,
      coverage: coverage.summary,
      triangles: packedParts.reduce((sum, part) => sum + part.triangles, 0),
      removedQuantizedDegenerateTriangles: packedParts.reduce(
        (sum, part) => sum + part.removedQuantizedDegenerateTriangles,
        0,
      ),
      removedQuantizedInvertedTriangles: packedParts.reduce(
        (sum, part) => sum + part.removedQuantizedInvertedTriangles,
        0,
      ),
      removedQuantizedOpposedNormalTriangles: packedParts.reduce(
        (sum, part) => sum + part.removedQuantizedOpposedNormalTriangles,
        0,
      ),
      vertices: parts.reduce(
        (sum, part) => sum + part.geometry.getAttribute("position").count,
        0,
      ),
      drawSlots: parts.length,
      noNewContacts: true,
    },
  };
  await mkdir(outDir, { recursive: true });
  await writeFile(
    join(outDir, "europa_research_ship_fit_hf_mesh.json"),
    JSON.stringify(output) + "\n",
  );
  await writeFile(
    join(outDir, "fit_report.json"),
    JSON.stringify(output.fitMetadata, null, 2) + "\n",
  );
  await writeFile(
    join(outDir, "coverage_probes.json"),
    JSON.stringify(coverage, null, 2) + "\n",
  );
  for (const geometry of [
    source,
    central,
    sectors,
    fitted.geometry,
    ...parts.map((part) => part.geometry),
    ...quantizedParts.map((part) => part.geometry),
  ])
    geometry.dispose();
  return output.fitMetadata;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  if (process.argv.includes("--help")) console.log(USAGE);
  else {
    const [input, out] = process.argv.slice(2);
    if (!input || !out) throw Error(USAGE);
    console.log(
      JSON.stringify(
        await fitEuropaResearchShipAsset(resolve(input), resolve(out)),
        null,
        2,
      ),
    );
  }
}
