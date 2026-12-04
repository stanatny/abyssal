import * as THREE from "three";

const caches = new WeakMap();
const temp = new THREE.Vector3();
const transform = new THREE.Matrix4();

// 每个受骨骼影响的原始顶点先进入绑定空间包络。蒙皮是正权重凸组合，
// 因而变换这些包络的并集始终包含真实皮肤，也包含大鳍和长棘。
// 只用于镜头，不改变实体碰撞、攻击范围或材质；每帧仅变换18个包络。
function prepare(skin, stamp) {
  let cache = caches.get(skin);
  if (!cache) {
    const boxes = skin.skeleton.bones.map(() => new THREE.Box3());
    const { position, skinIndex, skinWeight } = skin.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      temp.fromBufferAttribute(position, i).applyMatrix4(skin.bindMatrix);
      for (let k = 0; k < 4; k++) {
        if (skinWeight.getComponent(i, k) > 0)
          boxes[skinIndex.getComponent(i, k)].expandByPoint(temp);
      }
    }
    cache = { boxes, posed: new THREE.Box3(), part: new THREE.Box3() };
    caches.set(skin, cache);
  }
  if (cache.stamp !== stamp) {
    skin.updateWorldMatrix(true, false);
    skin.skeleton.update();
    cache.posed.makeEmpty();
    for (let i = 0; i < cache.boxes.length; i++) {
      if (cache.boxes[i].isEmpty()) continue;
      transform
        .multiplyMatrices(skin.matrixWorld, skin.bindMatrixInverse)
        .multiply(skin.skeleton.bones[i].matrixWorld)
        .multiply(skin.skeleton.boneInverses[i]);
      cache.part.copy(cache.boxes[i]).applyMatrix4(transform);
      cache.posed.union(cache.part);
    }
    cache.stamp = stamp;
  }
  return cache.posed;
}

/** 跟随镜头越过巨兽完整蒙皮的上缘，保留原来的水平跟随距离。 */
export function liftAmazonStalkerCamera(
  point,
  monster,
  stamp,
  nearRadius = 0.7,
) {
  const skin = monster?.userData.motionRig?.mesh;
  if (!skin || !monster.visible) return false;
  const length = Math.max(monster.scale.x, monster.scale.y, monster.scale.z);
  if (point.distanceToSquared(monster.position) > (length + 10) ** 2)
    return false;
  const box = prepare(skin, stamp);
  const pad = nearRadius + 0.8;
  if (point.y < box.min.y - pad || point.y >= box.max.y + pad) return false;
  const horizontal = Math.hypot(
    Math.max(box.min.x - point.x, 0, point.x - box.max.x),
    Math.max(box.min.z - point.z, 0, point.z - box.max.z),
  );
  const feather = 4 + nearRadius;
  if (horizontal >= feather) return false;
  const weight = 1 - THREE.MathUtils.smoothstep(horizontal, 0, feather);
  point.y += (box.max.y + pad - point.y) * weight;
  return true;
}
