import * as T from "three";
import { castSegment } from "./collision.js";

const pairA = new T.Vector3(),
  pairB = new T.Vector3(),
  pairInverse = new T.Quaternion();
const identity = new T.Quaternion(),
  single = [null];
/** 已经接触时允许向外退让；只用于实体运动，不能作为攻击或视线判定。 */
export function movementSegmentHit(a, b, bodies, radius = 0) {
  for (const body of bodies || []) {
    single[0] = body;
    const hit = castSegment(a, b, single, radius);
    if (!hit) continue;
    pairInverse.copy(body.rotation || identity).invert();
    pairA
      .set(a.x - body.x, a.y - body.y, a.z - body.z)
      .applyQuaternion(pairInverse);
    pairB
      .set(b.x - body.x, b.y - body.y, b.z - body.z)
      .applyQuaternion(pairInverse);
    const rx = (body.axes?.x ?? body.radius) + radius,
      ry = (body.axes?.y ?? body.radius) + radius,
      rz = (body.axes?.z ?? body.radius) + radius;
    const before =
      (pairA.x / rx) ** 2 + (pairA.y / ry) ** 2 + (pairA.z / rz) ** 2;
    const after =
      (pairB.x / rx) ** 2 + (pairB.y / ry) ** 2 + (pairB.z / rz) ** 2;
    const outward =
      (pairA.x * (pairB.x - pairA.x)) / rx ** 2 +
      (pairA.y * (pairB.y - pairA.y)) / ry ** 2 +
      (pairA.z * (pairB.z - pairA.z)) / rz ** 2;
    if (before < 1.000001 && after > before + 1e-8 && outward >= -1e-10)
      continue;
    return hit;
  }
  return null;
}

/** 仅供实体移动使用；不改变视线、攻击射线、静态索引或已烘焙航图。 */
export function createMovementBodyGuard(mesh, length, getBodies) {
  const inverse = new T.Quaternion(),
    local = new T.Vector3();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    nearest = new T.Vector3();
  const startQ = new T.Quaternion(),
    endQ = new T.Quaternion();
  const line = new T.Line3(),
    localA = new T.Vector3(),
    localB = new T.Vector3();
  const own = [];
  let query,
    owner,
    captured = false;
  const guard = {
    blocker: null,
    beginFrame(nextQuery, nextOwner) {
      query = typeof nextQuery === "function" ? nextQuery : null;
      owner = nextOwner;
      captured = false;
      guard.blocker = null;
    },
    get enabled() {
      return Boolean(query);
    },
    clear(from, to, rotation = mesh.quaternion, oldRotation = mesh.quaternion) {
      guard.blocker = null;
      if (!query) return true;
      const others = query(from, to, length, owner) || [];
      if (!others.length) return true;
      line.set(from, to);
      const nearby = [];
      for (const body of others) {
        if (
          !body ||
          body.owner === owner ||
          !Number.isFinite(body.x + body.y + body.z)
        )
          continue;
        local.set(body.x, body.y, body.z);
        if (from.distanceToSquared(to) < 1e-12) nearest.copy(from);
        else line.closestPointToPoint(local, true, nearest);
        const r = Math.max(
          body.axes?.x ?? body.radius ?? 0,
          body.axes?.y ?? body.radius ?? 0,
          body.axes?.z ?? body.radius ?? 0,
        );
        if (nearest.distanceToSquared(local) <= (length * 1.1 + r + 4) ** 2)
          nearby.push(body);
      }
      if (!nearby.length) return true;
      if (!captured) {
        own.length = 0;
        inverse.copy(mesh.quaternion).invert();
        for (const body of getBodies()) {
          local
            .set(body.x, body.y, body.z)
            .sub(mesh.position)
            .applyQuaternion(inverse);
          own.push({
            offset: local.clone(),
            radius: Math.max(body.axes.x, body.axes.y, body.axes.z) + 0.3,
          });
        }
        captured = true;
      }
      const steps = Math.max(
        1,
        Math.min(8, Math.ceil(oldRotation.angleTo(rotation) / 0.12)),
      );
      for (let step = 0; step < steps; step++) {
        const lo = step / steps,
          hi = (step + 1) / steps;
        startQ.copy(oldRotation).slerp(rotation, lo);
        endQ.copy(oldRotation).slerp(rotation, hi);
        for (const section of own) {
          a.copy(section.offset)
            .applyQuaternion(startQ)
            .addScaledVector(from, 1 - lo)
            .addScaledVector(to, lo);
          b.copy(section.offset)
            .applyQuaternion(endQ)
            .addScaledVector(from, 1 - hi)
            .addScaledVector(to, hi);
          for (const body of nearby) {
            const hit = castSegment(a, b, [body], section.radius);
            if (!hit) continue;
            // 允许已有接触连续向外退让，不把受压的身体永久锁在原处。
            inverse.copy(body.rotation || new T.Quaternion()).invert();
            localA
              .set(a.x - body.x, a.y - body.y, a.z - body.z)
              .applyQuaternion(inverse);
            localB
              .set(b.x - body.x, b.y - body.y, b.z - body.z)
              .applyQuaternion(inverse);
            const rx = (body.axes?.x ?? body.radius) + section.radius;
            const ry = (body.axes?.y ?? body.radius) + section.radius;
            const rz = (body.axes?.z ?? body.radius) + section.radius;
            const before =
              (localA.x / rx) ** 2 +
              (localA.y / ry) ** 2 +
              (localA.z / rz) ** 2;
            const after =
              (localB.x / rx) ** 2 +
              (localB.y / ry) ** 2 +
              (localB.z / rz) ** 2;
            const outward =
              (localA.x * (localB.x - localA.x)) / rx ** 2 +
              (localA.y * (localB.y - localA.y)) / ry ** 2 +
              (localA.z * (localB.z - localA.z)) / rz ** 2;
            if (before < 1.000001 && after > before + 1e-8 && outward >= -1e-10)
              continue;
            guard.blocker = body;
            return false;
          }
        }
      }
      return true;
    },
  };
  return guard;
}

/** 根运动已合法后，仅约束骨骼造成的实体扫掠；不改根节点、状态、尺寸或碰撞截面。 */
export function createMovementPoseGuard(mesh, length, getBodies) {
  const bones = [],
    skins = [],
    seen = new Set();
  mesh.traverse((part) => {
    if (part.isSkinnedMesh) {
      skins.push(part);
      for (const bone of part.skeleton.bones) {
        if (seen.has(bone)) continue;
        seen.add(bone);
        bones.push(bone);
      }
    }
    if (part.isBone && !seen.has(part)) {
      seen.add(part);
      bones.push(part);
    }
  });
  const poses = bones.map((bone) => ({
    bone,
    position: new T.Vector3(),
    rotation: new T.Quaternion(),
    scale: new T.Vector3(),
    nextPosition: new T.Vector3(),
    nextRotation: new T.Quaternion(),
    nextScale: new T.Vector3(),
  }));
  const center = new T.Vector3(),
    end = new T.Vector3(),
    nearby = [],
    sections = [];
  let captured = false,
    sectionCount = 0;
  const updateWorld = () => {
    mesh.updateWorldMatrix(true, true);
    for (const skin of skins) skin.skeleton.update();
  };
  const ownRadius = (body) =>
    Math.max(
      body.axes?.x ?? body.radius ?? 0,
      body.axes?.y ?? body.radius ?? 0,
      body.axes?.z ?? body.radius ?? 0,
    ) + 0.3;
  const guard = {
    blocker: null,
    fraction: 1,
    capture(query, owner) {
      captured = false;
      sectionCount = 0;
      nearby.length = 0;
      guard.blocker = null;
      guard.fraction = 1;
      if (typeof query !== "function" || !poses.length) return false;
      mesh.getWorldPosition(center);
      for (const body of query(center, center, length, owner) || []) {
        if (
          !body ||
          (owner != null && body.owner === owner) ||
          !Number.isFinite(body.x + body.y + body.z)
        )
          continue;
        const radius = Math.max(
          body.axes?.x ?? body.radius ?? body.halfSize?.x ?? 0,
          body.axes?.y ?? body.radius ?? body.halfSize?.y ?? 0,
          body.axes?.z ?? body.radius ?? body.halfSize?.z ?? 0,
        );
        if (
          center.distanceToSquared(end.set(body.x, body.y, body.z)) <=
          (length * 1.1 + radius + 4) ** 2
        )
          nearby.push(body);
      }
      if (!nearby.length) return false;
      updateWorld();
      const own = getBodies();
      for (let i = nearby.length - 1; i >= 0; i--)
        if (own.includes(nearby[i])) nearby.splice(i, 1);
      if (!nearby.length || !own.length) return false;
      for (const body of own) {
        const section = (sections[sectionCount] ||= {
          center: new T.Vector3(),
          radius: 0,
        });
        section.center.set(body.x, body.y, body.z);
        section.radius = ownRadius(body);
        sectionCount++;
      }
      for (const pose of poses) {
        pose.position.copy(pose.bone.position);
        pose.rotation.copy(pose.bone.quaternion);
        pose.scale.copy(pose.bone.scale);
      }
      captured = true;
      return true;
    },
    constrain() {
      if (!captured) return guard.fraction;
      captured = false;
      for (const pose of poses) {
        pose.nextPosition.copy(pose.bone.position);
        pose.nextRotation.copy(pose.bone.quaternion);
        pose.nextScale.copy(pose.bone.scale);
      }
      const clear = () => {
        updateWorld();
        const current = getBodies();
        if (current.length !== sectionCount) return false;
        for (let i = 0; i < sectionCount; i++) {
          end.set(current[i].x, current[i].y, current[i].z);
          const hit = movementSegmentHit(
            sections[i].center,
            end,
            nearby,
            Math.max(sections[i].radius, ownRadius(current[i])),
          );
          if (hit) {
            guard.blocker = hit.collider;
            return false;
          }
        }
        return true;
      };
      const apply = (fraction) => {
        // 每次都从同一旧姿态插到完整候选，不能把二分结果反复叠乘。
        for (const pose of poses) {
          pose.bone.position.lerpVectors(
            pose.position,
            pose.nextPosition,
            fraction,
          );
          pose.bone.quaternion
            .copy(pose.rotation)
            .slerp(pose.nextRotation, fraction);
          pose.bone.scale.lerpVectors(pose.scale, pose.nextScale, fraction);
        }
      };
      if (clear()) return 1;
      let low = 0,
        high = 1;
      for (let pass = 0; pass < 4; pass++) {
        const fraction = (low + high) * 0.5;
        apply(fraction);
        if (clear()) low = fraction;
        else high = fraction;
      }
      apply(low);
      updateWorld();
      guard.fraction = low;
      return low;
    },
  };
  return guard;
}
