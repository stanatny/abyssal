import * as THREE from "three";
import { preparedCreatureExterior } from "./creature_interior.js";

const INDEX_BLOCK_SPAN = 64 * 3;

// 查询使用截面渲染的同一个闭合外壳。只在镜头靠近守卫时给外壳顶点蒙皮，
// 同一帧的理想和插值镜位复用这一份姿态，不参与玩家或攻击碰撞。
export function createMapinguariCameraClearance(root, skin) {
  let shell, vertices, blocks, frame;
  const bounds = new THREE.Box3();
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const heights = [];
  const offsets = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  function prepare(stamp) {
    if (!shell) {
      const geometry = preparedCreatureExterior(skin.geometry);
      if (!geometry) return false;
      shell = new THREE.SkinnedMesh(geometry, skin.material);
      shell.skeleton = skin.skeleton;
      vertices = Array.from(
        { length: geometry.attributes.position.count },
        () => new THREE.Vector3(),
      );
      blocks = new Float64Array(
        Math.ceil(geometry.index.count / INDEX_BLOCK_SPAN) * 4,
      );
    }
    if (frame === stamp) return true;
    frame = stamp;
    root.updateMatrixWorld(true);
    shell.bindMatrix.copy(skin.bindMatrix);
    shell.bindMatrixInverse.copy(skin.bindMatrixInverse);
    bounds.makeEmpty();
    for (let i = 0; i < vertices.length; i++) {
      shell.getVertexPosition(i, vertices[i]).applyMatrix4(skin.matrixWorld);
      bounds.expandByPoint(vertices[i]);
    }
    // 连续索引保留原三角顺序；每个姿态只建一次XZ包络，不缓存镜头射线结果。
    const indices = shell.geometry.index.array;
    for (
      let start = 0, block = 0;
      start < indices.length;
      start += INDEX_BLOCK_SPAN, block += 4
    ) {
      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      const end = Math.min(start + INDEX_BLOCK_SPAN, indices.length);
      for (let i = start; i < end; i++) {
        const point = vertices[indices[i]];
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minZ = Math.min(minZ, point.z);
        maxZ = Math.max(maxZ, point.z);
      }
      blocks[block] = minX;
      blocks[block + 1] = maxX;
      blocks[block + 2] = minZ;
      blocks[block + 3] = maxZ;
    }
    return true;
  }
  function clearanceAt(x, y, z, pad) {
    heights.length = 0;
    ray.origin.set(x, bounds.min.y - 1, z);
    ray.direction.set(0, 1, 0);
    const indices = shell.geometry.index.array;
    for (
      let start = 0, block = 0;
      start < indices.length;
      start += INDEX_BLOCK_SPAN, block += 4
    ) {
      if (
        x < blocks[block] ||
        x > blocks[block + 1] ||
        z < blocks[block + 2] ||
        z > blocks[block + 3]
      )
        continue;
      const end = Math.min(start + INDEX_BLOCK_SPAN, indices.length);
      for (let i = start; i < end; i += 3) {
        const a = vertices[indices[i]],
          b = vertices[indices[i + 1]],
          c = vertices[indices[i + 2]];
        if (
          x < Math.min(a.x, b.x, c.x) ||
          x > Math.max(a.x, b.x, c.x) ||
          z < Math.min(a.z, b.z, c.z) ||
          z > Math.max(a.z, b.z, c.z)
        )
          continue;
        if (ray.intersectTriangle(a, b, c, false, hit)) heights.push(hit.y);
      }
    }
    heights.sort((a, b) => a - b);
    let low = null,
      last = -Infinity;
    for (const h of heights) {
      if (h - last < 0.0001) continue;
      last = h;
      if (low === null) {
        low = h;
        continue;
      }
      if (y >= low - pad && y <= h + pad) return h + pad;
      low = null;
    }
    return y;
  }
  return {
    lift(point, stamp, nearRadius) {
      if (
        point.distanceToSquared(root.position) >
          (root.userData.length * 0.85 + nearRadius) ** 2 ||
        !prepare(stamp)
      )
        return;
      const pad = nearRadius + 0.35;
      if (
        point.y < bounds.min.y - pad ||
        point.y > bounds.max.y + pad ||
        point.x < bounds.min.x - pad ||
        point.x > bounds.max.x + pad ||
        point.z < bounds.min.z - pad ||
        point.z > bounds.max.z + pad
      )
        return;
      const y = point.y;
      for (const [dx, dz] of offsets) {
        point.y = Math.max(
          point.y,
          clearanceAt(
            point.x + dx * nearRadius,
            y,
            point.z + dz * nearRadius,
            pad,
          ),
        );
      }
    },
    dispose() {
      shell?.geometry.dispose();
      shell = vertices = blocks = undefined;
      frame = undefined;
    },
  };
}
