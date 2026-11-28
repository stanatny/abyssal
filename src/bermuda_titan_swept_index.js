import * as THREE from "three";
import { createStaticColliderGrid } from "./static_collider_grid.js";
import {
  TITAN_WHOLE_WRIST_PIVOT,
  TITAN_WHOLE_WRIST_PITCH,
} from "./bermuda_titan_whole_asset.js";

const AXES = ["x", "y", "z"];
const FITTER_NORMAL_SQUARED_FLOOR = 1e-20;
const UNIT_ROUNDOFF = Number.EPSILON / 2;
const SKIN_GAMMA = (2048 * UNIT_ROUNDOFF) / (1 - 2048 * UNIT_ROUNDOFF);

function matrixNorm(matrix) {
  let maximum = 0;
  for (let row = 0; row < 4; row++) {
    let sum = 0;
    for (let column = 0; column < 4; column++)
      sum += Math.abs(matrix.elements[column * 4 + row]);
    maximum = Math.max(maximum, sum);
  }
  return maximum;
}

// 每个坐标都是 C+B*cos(theta)+D*sin(theta)，端点和区间内驻点给出完整腕弧界。
export function titanWristCoordinateRange(c, b, d) {
  let minimum = Infinity,
    maximum = -Infinity;
  const stationary = Math.atan2(d, b);
  for (const angle of [
    0,
    TITAN_WHOLE_WRIST_PITCH,
    stationary,
    stationary + Math.PI,
    stationary - Math.PI,
  ]) {
    if (angle < 0 || angle > TITAN_WHOLE_WRIST_PITCH) continue;
    const value = c + b * Math.cos(angle) + d * Math.sin(angle);
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  return [minimum, maximum];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function edgeMaximum(a, b) {
  const c = a.c.map((value, axis) => value - b.c[axis]),
    cosine = a.b.map((value, axis) => value - b.b[axis]),
    sine = a.d.map((value, axis) => value - b.d[axis]);
  // X轴旋转下 cosine 与 sine 正交且等长，所以平方长度仍只有一次谐波。
  return Math.sqrt(
    Math.max(
      0,
      titanWristCoordinateRange(
        dot(c, c) + dot(cosine, cosine),
        2 * dot(c, cosine),
        2 * dot(c, sine),
      )[1],
    ),
  );
}

/** 完整腕弧的保守粗筛；只索引候选，精确姿态球仍由原 fitter 按需生成。 */
export function createBermudaTitanSweptIndex({
  asset,
  near,
  skeleton,
  contactCache,
  dynamicRestContacts,
}) {
  const began = performance.now(),
    positions = asset.geometry.attributes.position,
    weights = asset.geometry.attributes.skinWeight,
    skinIndices = asset.geometry.attributes.skinIndex,
    inverse = near.bindMatrixInverse.elements,
    pivot = TITAN_WHOLE_WRIST_PIVOT,
    parents = new Map(),
    entries = [];
  // 同时保留Float32双权重和不严格为1的权重和；仿射逆变换的余项不能省略。
  const coordinateBound = Math.max(
      1,
      ...[
        asset.geometry.boundingBox.min,
        asset.geometry.boundingBox.max,
      ].flatMap((point) => AXES.map((axis) => Math.abs(point[axis]))),
    ),
    transformBound =
      coordinateBound *
      Math.max(1, matrixNorm(near.bindMatrix)) *
      Math.max(1, matrixNorm(near.bindMatrixInverse)) *
      Math.max(
        1,
        ...skeleton.bones.map((bone) => matrixNorm(bone.matrixWorld)),
      ) *
      Math.max(1, ...skeleton.boneInverses.map(matrixNorm)),
    skinRoundoff = SKIN_GAMMA * transformBound * 16;
  if (!Number.isFinite(skinRoundoff))
    throw Error("Whole-titan swept index requires finite placement matrices");

  function parentCoefficients(faceIndex) {
    if (parents.has(faceIndex)) return parents.get(faceIndex);
    const source = contactCache.faces[faceIndex],
      ids = source.indices ?? source,
      coefficients = ids.map((index) => {
        if (
          skinIndices.getX(index) !== 0 ||
          skinIndices.getY(index) !== 1 ||
          weights.getZ(index) !== 0 ||
          weights.getW(index) !== 0
        )
          throw Error(
            "Whole-titan swept index requires the verified two-bone rig",
          );
        const x = positions.getX(index),
          y = positions.getY(index),
          z = positions.getZ(index),
          fixed = weights.getX(index),
          wrist = weights.getY(index),
          remainder = 1 - fixed - wrist;
        return {
          c: [
            (fixed + wrist) * x + remainder * inverse[12],
            fixed * y + wrist * pivot[1] + remainder * inverse[13],
            fixed * z + wrist * pivot[2] + remainder * inverse[14],
          ],
          b: [0, wrist * (y - pivot[1]), wrist * (z - pivot[2])],
          d: [0, -wrist * (z - pivot[2]), wrist * (y - pivot[1])],
        };
      });
    parents.set(faceIndex, coefficients);
    return coefficients;
  }

  let maximumEdge = 0,
    maximumBroadRadius = 0,
    maximumFitterRoundoff = 0;
  for (const contact of dynamicRestContacts) {
    const patch = contactCache.patches[contact.index],
      parent = parentCoefficients(patch[0]),
      points = [];
    for (let point = 0; point < 3; point++) {
      const coefficients = { c: [0, 0, 0], b: [0, 0, 0], d: [0, 0, 0] };
      for (const name of ["c", "b", "d"])
        for (let axis = 0; axis < 3; axis++)
          for (let vertex = 0; vertex < 3; vertex++)
            coefficients[name][axis] +=
              parent[vertex][name][axis] * patch[1 + point * 3 + vertex];
      points.push(coefficients);
    }
    const edge =
        Math.max(
          edgeMaximum(points[0], points[1]),
          edgeMaximum(points[0], points[2]),
          edgeMaximum(points[1], points[2]),
        ) +
        2 * Math.sqrt(3) * skinRoundoff,
      // 球心在三角片凸包内，最长边是比MEB半径更宽的保守界；不更改实体半径。
      // 对原fitter的叉积/除法也加误差界，分母只在原有1e-20门槛以上使用。
      fitterRoundoff =
        SKIN_GAMMA *
        (coordinateBound + edge + edge ** 5 / FITTER_NORMAL_SQUARED_FLOOR),
      broadRadius = edge + contactCache.padding + skinRoundoff + fitterRoundoff,
      bounds = AXES.map((_, axis) => {
        const ranges = points.map((point) =>
          titanWristCoordinateRange(
            point.c[axis],
            point.b[axis],
            point.d[axis],
          ),
        );
        return [
          Math.min(...ranges.map((range) => range[0])) - broadRadius,
          Math.max(...ranges.map((range) => range[1])) + broadRadius,
        ];
      });
    entries.push({
      type: "box",
      index: contact.index,
      x: (bounds[0][0] + bounds[0][1]) / 2,
      y: (bounds[1][0] + bounds[1][1]) / 2,
      z: (bounds[2][0] + bounds[2][1]) / 2,
      halfSize: new THREE.Vector3(
        ...bounds.map((range) => (range[1] - range[0]) / 2),
      ),
    });
    maximumEdge = Math.max(maximumEdge, edge);
    maximumBroadRadius = Math.max(maximumBroadRadius, broadRadius);
    maximumFitterRoundoff = Math.max(maximumFitterRoundoff, fitterRoundoff);
  }
  let grid = createStaticColliderGrid(entries, { cellSize: 0.02 });
  const stats = {
    patches: entries.length,
    parents: parents.size,
    constructionMs: performance.now() - began,
    skinRoundoff,
    maximumFitterRoundoff,
    maximumEdge,
    maximumBroadRadius,
    // 六个Float64轴界的原始数据量；对象、网格和Map的实际堆开销需另行量测。
    boundsScalarBytes: entries.length * 6 * 8,
  };
  // 构建期父面系数不参与查询，不让返回闭包继续持有这些临时数组。
  parents.clear();
  return {
    entries,
    stats,
    query(start, end = start, options = {}) {
      return grid?.query(start, end, options) ?? [];
    },
    dispose() {
      grid = null;
      entries.length = 0;
    },
  };
}
