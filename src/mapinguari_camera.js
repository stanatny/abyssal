import * as THREE from "three";
import { preparedCreatureExterior } from "./creature_interior.js";

// 查询使用截面渲染的同一个闭合外壳。只在镜头靠近守卫时给外壳顶点蒙皮，
// 同一帧的理想和插值镜位复用这一份姿态，不参与玩家或攻击碰撞。
export function createMapinguariCameraClearance(root, skin) {
  let shell, vertices, frame;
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
    return true;
  }
  function clearanceAt(x, y, z, pad) {
    heights.length = 0;
    ray.origin.set(x, bounds.min.y - 1, z);
    ray.direction.set(0, 1, 0);
    const indices = shell.geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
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
      shell = vertices = undefined;
      frame = undefined;
    },
  };
}
