import * as THREE from "three";

const CHANNELS = Object.freeze({ position: 3, normal: 3, uv: 2 });

/** 仅裁切已有表面，不生成封口；门洞侧壁和连接肋由资产装配层明确建模。 */
export function clipMeshToBox(geometry, box) {
  return processMesh(geometry, box, false);
}

/** 依次分出六个半空间的外侧，余下部分继续裁切，避免重叠和仅按重心丢面。 */
export function subtractMeshBox(geometry, box) {
  return processMesh(geometry, box, true);
}

function inspect(geometry, box) {
  if (!geometry?.isBufferGeometry)
    throw Error("Expected a THREE.BufferGeometry");
  if (!box?.isBox3) throw Error("Expected a THREE.Box3");
  const attributes = [];
  for (const [name, itemSize] of Object.entries(CHANNELS)) {
    const attribute = geometry.getAttribute(name);
    if (!attribute || attribute.itemSize !== itemSize)
      throw Error(`Geometry requires a${itemSize}-component ${name} attribute`);
    attributes.push({ name, itemSize, attribute });
  }
  const count = attributes[0].attribute.count,
    color = geometry.getAttribute("color");
  if (color) {
    if (![3, 4].includes(color.itemSize))
      throw Error("Color must contain RGB or RGBA values");
    attributes.push({
      name: "color",
      itemSize: color.itemSize,
      attribute: color,
    });
  }
  let largest = 1;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const entry of attributes) {
    if (entry.attribute.count !== count)
      throw Error("Geometry attribute counts must agree");
    for (let i = 0; i < count; i++)
      for (let k = 0; k < entry.itemSize; k++) {
        const value = component(entry.attribute, i, k);
        if (!Number.isFinite(value))
          throw Error("Geometry attributes must contain finite values");
        if (entry.name === "position") {
          min[k] = Math.min(min[k], value);
          max[k] = Math.max(max[k], value);
          largest = Math.max(largest, Math.abs(value));
        }
      }
  }
  const indexed = geometry.getIndex(),
    triangleValues = indexed?.count ?? count;
  if (triangleValues % 3 !== 0)
    throw Error("Geometry must contain complete triangles");
  if (indexed)
    for (let i = 0; i < indexed.count; i++) {
      const index = indexed.getX(i);
      if (!Number.isInteger(index) || index < 0 || index >= count)
        throw Error("Triangle indices must reference existing vertices");
    }
  const bounds = box.min.toArray().concat(box.max.toArray());
  if (
    !bounds.every(
      (value) =>
        Number.isFinite(value) || value === Infinity || value === -Infinity,
    )
  )
    throw Error("Clip bounds must not contain NaN or nonnumeric values");
  const empty =
    box.isEmpty() ||
    box.min.toArray().some((value) => value === Infinity) ||
    box.max.toArray().some((value) => value === -Infinity);
  const extent = count
    ? Math.max(...max.map((value, k) => value - min[k]), 1)
    : 1;
  const tolerance = Math.max(Number.EPSILON * largest * 32, extent * 1e-12);
  // 无限范围直接省去该平面；有限顶点不会与无穷端点做插值。
  const planes = empty
    ? []
    : [
        [0, 1, box.min.x],
        [0, -1, box.max.x],
        [1, 1, box.min.y],
        [1, -1, box.max.y],
        [2, 1, box.min.z],
        [2, -1, box.max.z],
      ]
        .filter(([, , bound]) => Number.isFinite(bound))
        .map(([axis, sign, bound]) => ({
          axis,
          sign,
          bound,
          tolerance: Math.max(tolerance, Number.EPSILON * Math.abs(bound) * 16),
        }));
  const sourceArray =
    attributes[0].attribute.array ?? attributes[0].attribute.data?.array;
  return {
    attributes,
    count,
    indexed,
    triangleValues,
    empty,
    planes,
    tolerance,
    positions64: sourceArray instanceof Float64Array,
  };
}

function component(attribute, index, k) {
  return k === 0
    ? attribute.getX(index)
    : k === 1
      ? attribute.getY(index)
      : k === 2
        ? attribute.getZ(index)
        : attribute.getW(index);
}
function vertexAt(index, attributes) {
  const vertex = {};
  for (const { name, itemSize, attribute } of attributes)
    vertex[name] = Array.from({ length: itemSize }, (_, k) =>
      component(attribute, index, k),
    );
  return vertex;
}
function interpolate(a, b, t, attributes) {
  const result = {};
  // 法线的线性值保留到最终输出，避免多面裁切时中途归一化改变原三角面的重心插值。
  for (const { name, itemSize } of attributes)
    result[name] = Array.from(
      { length: itemSize },
      (_, k) => a[name][k] * (1 - t) + b[name][k] * t,
    );
  return result;
}
function signedDistance(vertex, plane) {
  const distance = plane.sign * (vertex.position[plane.axis] - plane.bound);
  return Math.abs(distance) <= plane.tolerance ? 0 : distance;
}
function samePoint(a, b, tolerance) {
  let squared = 0;
  for (let k = 0; k < 3; k++) squared += (a.position[k] - b.position[k]) ** 2;
  return squared <= tolerance * tolerance;
}
function tidy(polygon, tolerance) {
  const result = [];
  for (const vertex of polygon)
    if (!result.length || !samePoint(result.at(-1), vertex, tolerance))
      result.push(vertex);
  if (result.length > 1 && samePoint(result[0], result.at(-1), tolerance))
    result.pop();
  return result.length < 3 ? [] : result;
}
function clipPolygon(polygon, plane, inside, attributes, tolerance) {
  if (polygon.length < 3) return [];
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length],
      da = signedDistance(a, plane),
      db = signedDistance(b, plane);
    // 边界只归入内侧；否则共面三角形会被多个外侧片段重复输出。
    const keepA = inside ? da >= 0 : da < 0,
      keepB = inside ? db >= 0 : db < 0;
    if (keepA) result.push(a);
    if (keepA !== keepB) {
      const t = Math.max(0, Math.min(1, da / (da - db)));
      result.push(interpolate(a, b, t, attributes));
    }
  }
  return tidy(result, tolerance);
}
function cross(a, b, c) {
  const u = b.map((v, k) => v - a[k]),
    v = c.map((n, k) => n - a[k]);
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}
function normalized(vector, fallback) {
  const length = Math.hypot(...vector);
  return length > 0 ? vector.map((v) => v / length) : fallback.slice();
}

function processMesh(geometry, box, subtract) {
  const info = inspect(geometry, box),
    values = Object.fromEntries(info.attributes.map(({ name }) => [name, []]));
  const groups = [],
    round = info.positions64 ? (value) => value : Math.fround;
  let emitted = 0;
  const emit = (polygon, sourceNormal, materialIndex) => {
    for (let i = 1; i + 1 < polygon.length; i++) {
      const vertices = [polygon[0], polygon[i], polygon[i + 1]],
        positions = vertices.map((v) => v.position.map(round));
      const normal = cross(...positions),
        area = Math.hypot(...normal);
      if (!(area > 0)) continue;
      if (!Number.isFinite(area))
        throw Error(
          "Triangle coordinates exceed the supported numerical range",
        );
      if (
        normal.reduce((sum, value, k) => sum + value * sourceNormal[k], 0) <= 0
      )
        continue;
      for (let j = 0; j < 3; j++)
        for (const { name } of info.attributes) {
          const channel =
            name === "position"
              ? positions[j]
              : name === "normal"
                ? normalized(vertices[j].normal, sourceNormal)
                : vertices[j][name];
          values[name].push(...channel);
        }
      if (geometry.groups.length) {
        const previous = groups.at(-1);
        if (previous && previous.materialIndex === materialIndex)
          previous.count += 3;
        else groups.push({ start: emitted, count: 3, materialIndex });
      }
      emitted += 3;
    }
  };
  for (let offset = 0; offset < info.triangleValues; offset += 3) {
    const triangle = [0, 1, 2].map((k) =>
      vertexAt(
        info.indexed ? info.indexed.getX(offset + k) : offset + k,
        info.attributes,
      ),
    );
    const sourceCross = cross(...triangle.map((v) => v.position)),
      sourceArea = Math.hypot(...sourceCross);
    if (!(sourceArea > 0)) continue;
    if (!Number.isFinite(sourceArea))
      throw Error("Triangle coordinates exceed the supported numerical range");
    const sourceNormal = sourceCross.map((v) => v / sourceArea);
    const materialIndex =
      geometry.groups.find(
        (g) => offset >= g.start && offset < g.start + g.count,
      )?.materialIndex ?? 0;
    if (info.empty) {
      if (subtract) emit(triangle, sourceNormal, materialIndex);
      continue;
    }
    let remaining = triangle;
    if (subtract) {
      for (const plane of info.planes) {
        emit(
          clipPolygon(remaining, plane, false, info.attributes, info.tolerance),
          sourceNormal,
          materialIndex,
        );
        remaining = clipPolygon(
          remaining,
          plane,
          true,
          info.attributes,
          info.tolerance,
        );
        if (!remaining.length) break;
      }
    } else {
      for (const plane of info.planes) {
        remaining = clipPolygon(
          remaining,
          plane,
          true,
          info.attributes,
          info.tolerance,
        );
        if (!remaining.length) break;
      }
      emit(remaining, sourceNormal, materialIndex);
    }
  }
  const output = new THREE.BufferGeometry();
  output.name = geometry.name;
  for (const { name, itemSize } of info.attributes)
    output.setAttribute(
      name,
      new THREE.BufferAttribute(
        name === "position" && info.positions64
          ? new Float64Array(values[name])
          : new Float32Array(values[name]),
        itemSize,
      ),
    );
  for (const group of groups)
    output.addGroup(group.start, group.count, group.materialIndex);
  return output;
}
