import * as T from "three";
import { updateLordBody } from "./lord_body.js";
import { MECHANICAL_RULES } from "./mechanical_shark_rules.js";

const MAX_ANCHORS = 8;
const MAX_SURFACE_CHECKS = 24;
const REFINE_STEPS = 6;
const EPSILON = 1e-7;
const SIGNS = Object.freeze([1, -1]);
const finite = (p) =>
  p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/** 近体代理只筛选和提供方向；起爆须由2.5m内的可见真实皮肤及无遮挡航段确认。 */
export function createMechanicalTorpedoFuse({
  radius = MECHANICAL_RULES.proximityFuseRadius,
  blocked = () => false,
} = {}) {
  if (!(radius > 0) || !Number.isFinite(radius))
    throw new RangeError("Torpedo fuse radius must be finite and positive");
  const ray = new T.Raycaster(),
    relativeStart = new T.Vector3(),
    relativeEnd = new T.Vector3(),
    delta = new T.Vector3(),
    movement = new T.Vector3(),
    center = new T.Vector3(),
    scale = new T.Vector3(),
    near = new T.Vector3(),
    direction = new T.Vector3(),
    rayDirection = new T.Vector3(),
    rayStart = new T.Vector3(),
    physical = new T.Vector3(),
    skin = new T.Vector3(),
    confirmedSkin = new T.Vector3(),
    bestSkin = new T.Vector3(),
    intersections = [],
    slots = Array.from({ length: MAX_ANCHORS }, () => ({
      center: new T.Vector3(),
      entry: 0,
      closest: 0,
      distance: 0,
    }));
  let count = 0,
    spanSquared = 0,
    limit = 1,
    disposed = false;
  const stats = { candidates: 0, surfaceChecks: 0, raycasts: 0, losChecks: 0 };
  const reset = () => {
    count = 0;
    intersections.length = 0;
    for (const key of Object.keys(stats)) stats[key] = 0;
  };
  function visible(part, root) {
    for (let node = part; node; node = node.parent) {
      if (node !== root && !node.visible) return false;
      if (node === root) return true;
    }
    return false;
  }
  function interval(point, reach) {
    const x = relativeStart.x - point.x,
      y = relativeStart.y - point.y,
      z = relativeStart.z - point.z,
      c = x * x + y * y + z * z - reach * reach;
    const closest =
      spanSquared > 1e-12
        ? T.MathUtils.clamp(
            -(x * movement.x + y * movement.y + z * movement.z) / spanSquared,
            0,
            limit,
          )
        : 0;
    near.copy(relativeStart).addScaledVector(movement, closest);
    const distance = near.distanceToSquared(point);
    if (distance > reach * reach + EPSILON) return null;
    if (c <= 0) return { entry: 0, closest, distance };
    const b = x * movement.x + y * movement.y + z * movement.z,
      discriminant = b * b - spanSquared * c;
    if (spanSquared < 1e-12 || discriminant < 0) return null;
    const entry = (-b - Math.sqrt(discriminant)) / spanSquared;
    return entry <= limit && entry >= 0 ? { entry, closest, distance } : null;
  }
  function anchor(point, bound) {
    if (!finite(point) || !(bound >= 0) || !Number.isFinite(bound)) return;
    const next = interval(point, bound + radius);
    if (!next) return;
    stats.candidates++;
    for (let i = 0; i < count; i++)
      if (slots[i].center.distanceToSquared(point) < 1e-10) return;
    let index = count;
    for (let i = 0; i < count; i++)
      if (
        next.entry < slots[i].entry ||
        (next.entry === slots[i].entry && next.distance < slots[i].distance)
      ) {
        index = i;
        break;
      }
    if (index >= MAX_ANCHORS) return;
    if (count < MAX_ANCHORS) count++;
    const spare = slots[count - 1];
    for (let i = count - 1; i > index; i--) slots[i] = slots[i - 1];
    slots[index] = spare;
    spare.center.copy(point);
    Object.assign(spare, next);
  }
  function eligible(target, kind) {
    if (!target?.mesh || !finite(target.mesh.position)) return false;
    if (kind === "impact")
      return (
        target.impactOnly &&
        target.invulnerable &&
        target.alive !== false &&
        target.mesh.visible
      );
    if (kind === "lord")
      return target.enabled && !target.state?.defeated && target.mesh.visible;
    return !(
      target.hiddenFor > 0 ||
      target.impactOnly ||
      target.invulnerable ||
      target.species?.vehicle ||
      target.species?.boss ||
      target.species?.tier === 3 ||
      target.species?.category === "lord"
    );
  }
  function query(
    from,
    to,
    target,
    { kind = "ordinary", previous = target?.mesh?.position, maxTime = 1 } = {},
  ) {
    reset();
    if (
      disposed ||
      !finite(from) ||
      !finite(to) ||
      !finite(previous) ||
      !Number.isFinite(maxTime) ||
      maxTime < 0 ||
      !eligible(target, kind)
    )
      return null;
    const length = (target.state?.species || target.species)?.length;
    if (!(length > 0) || !Number.isFinite(length)) return null;
    limit = Math.min(1, maxTime);
    delta.copy(target.mesh.position).sub(previous);
    relativeStart.copy(from).add(delta);
    relativeEnd.copy(to);
    movement.copy(relativeEnd).sub(relativeStart);
    spanSquared = movement.lengthSq();
    // 生物体长先作廉价保守筛选；远处对象不更新骨骼、遍历部件或查询三角面。
    if (!interval(target.mesh.position, length * 1.5 + radius)) return null;
    const contact = target.mesh.userData.contactRoot || target.mesh;
    contact.updateWorldMatrix(true, true);
    // 同步SkinnedMesh的bindMatrixInverse；仅更新世界矩阵不会调用该重载。
    contact.updateMatrixWorld(true);
    const sections =
      kind === "impact"
        ? target.bodyColliders?.() || []
        : target.mesh.userData.lordBody
          ? updateLordBody(target.mesh)
          : [];
    for (const part of sections) {
      center.set(part.x, part.y, part.z);
      anchor(center, Math.max(part.axes.x, part.axes.y, part.axes.z));
    }
    contact.traverse((part) => {
      if (!part.isMesh || !visible(part, target.mesh)) return;
      if (part.isSkinnedMesh) part.skeleton.update();
      if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
      const sphere = part.boundingSphere || part.geometry.boundingSphere;
      if (!sphere || sphere.isEmpty()) return;
      center.copy(sphere.center).applyMatrix4(part.matrixWorld);
      scale.setFromMatrixScale(part.matrixWorld);
      anchor(
        center,
        sphere.radius *
          Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z)),
      );
    });
    let best = Infinity;
    function sample(time, at) {
      if (stats.surfaceChecks >= MAX_SURFACE_CHECKS) return false;
      stats.surfaceChecks++;
      near.copy(relativeStart).addScaledVector(movement, time);
      direction.copy(at).sub(near);
      if (direction.lengthSq() < 1e-12) {
        direction.copy(movement);
        if (direction.lengthSq() < 1e-12) direction.set(0, 0, -1);
      }
      direction.normalize();
      // 双向短射线同时容纳擦边及已进入薄表皮的弹心，不修改共享材质的面向。
      for (const sign of SIGNS) {
        rayStart.copy(near).addScaledVector(direction, -sign * radius);
        ray.set(rayStart, rayDirection.copy(direction).multiplyScalar(sign));
        ray.far = radius * 2 + EPSILON;
        intersections.length = 0;
        stats.raycasts++;
        ray.intersectObject(contact, true, intersections);
        let inspected = 0;
        for (const hit of intersections) {
          if (
            !hit.object.isMesh ||
            !visible(hit.object, target.mesh) ||
            hit.point.distanceToSquared(near) > (radius + EPSILON) ** 2
          )
            continue;
          if (inspected++ >= 8) break;
          physical.copy(from).lerp(to, time);
          skin.copy(hit.point).addScaledVector(delta, time - 1);
          stats.losChecks++;
          if (blocked(physical, skin)) continue;
          confirmedSkin.copy(skin);
          return true;
        }
      }
      return false;
    }
    try {
      for (
        let i = 0;
        i < count && stats.surfaceChecks < MAX_SURFACE_CHECKS;
        i++
      ) {
        const a = slots[i];
        if (a.entry >= best) continue;
        let lo = a.entry,
          hi = Math.min(a.closest, best, limit),
          found = sample(lo, a.center);
        if (found) hi = lo;
        else {
          if (hi <= lo || !sample(hi, a.center)) continue;
          bestSkin.copy(confirmedSkin);
          for (
            let step = 0;
            step < REFINE_STEPS && stats.surfaceChecks < MAX_SURFACE_CHECKS;
            step++
          ) {
            const mid = (lo + hi) / 2;
            if (sample(mid, a.center)) {
              hi = mid;
              bestSkin.copy(confirmedSkin);
            } else lo = mid;
          }
        }
        if (found) bestSkin.copy(confirmedSkin);
        if (hi < best) best = hi;
      }
      return Number.isFinite(best)
        ? {
            time: best,
            point: new T.Vector3().lerpVectors(from, to, best),
            surface: bestSkin.clone(),
            proximity: true,
          }
        : null;
    } finally {
      intersections.length = 0;
    }
  }
  return {
    query,
    stats,
    reset,
    dispose() {
      disposed = true;
      reset();
    },
  };
}
