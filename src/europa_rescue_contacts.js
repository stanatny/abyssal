import * as THREE from "three";
import {
  bodyOffsets,
  castBodySegment,
  isPositionBlocked,
} from "./collision.js";
import { ordinaryBodyEnabled, updateOrdinaryBody } from "./ordinary_body.js";
import { EUROPA_ESCORT_BODY } from "./europa_rescue_escort.js";

const PHASES = new Set([
  "idle",
  "defend",
  "boarding",
  "escort",
  "rescued",
  "failed",
]);
const SKIN = 0.025;
const vector = (p) => new THREE.Vector3(p.x, p.y, p.z);
const valid = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);

/** 密封船体不属于可攻击食物；交付后可保留实体，任务重置/销毁由调用方撤下。 */
export function europaRescueCapsuleColliders(
  capsule,
  { phase = "escort", includeDocked = false } = {},
) {
  if (
    !valid(capsule?.position) ||
    capsule.enabled === false ||
    !PHASES.has(phase) ||
    (!includeDocked && phase !== "escort")
  )
    return [];
  return bodyOffsets({ ...EUROPA_ESCORT_BODY, forward: capsule.forward }).map(
    (offset) => ({
      type: "sphere",
      tag: "europa_rescue_capsule",
      radius: EUROPA_ESCORT_BODY.radius,
      x: capsule.position.x + offset.x,
      y: capsule.position.y + offset.y,
      z: capsule.position.z + offset.z,
    }),
  );
}

/** 相对扫掠只提出本帧合法路段上的停止点，不推走静止居民，也不深穿恢复传送。 */
export function resolveEuropaRescueOrdinaryContact(
  entity,
  previous,
  capsule,
  { phase = "escort", includeDocked = true, validatePosition } = {},
) {
  const desired = entity?.mesh?.position;
  const result = {
    blocked: false,
    position: valid(desired) ? vector(desired) : null,
    initialOverlap: false,
    requiresCapsuleStop: false,
    worldRejected: false,
    contact: null,
  };
  if (
    !valid(previous) ||
    !valid(desired) ||
    entity.disabled ||
    entity.enabled === false ||
    entity.dead ||
    entity.retired ||
    // 舱体不是会吞食小鱼的玩家，放大后仍保留原来八米以上居民的实体接触。
    !ordinaryBodyEnabled(entity, 8) ||
    !europaRescueCapsuleColliders(capsule, { phase, includeDocked }).length
  )
    return result;
  const oldCapsule = valid(capsule.previous)
    ? capsule.previous
    : capsule.position;
  const delta = vector(desired).sub(previous);
  const relativeStart = vector(oldCapsule).add(delta);
  const target = vector(capsule.position);
  const near = new THREE.Line3(relativeStart, target).closestPointToPoint(
    desired,
    true,
    new THREE.Vector3(),
  );
  if (
    near.distanceTo(desired) >
    entity.species.length * 0.85 + EUROPA_ESCORT_BODY.length + 2
  )
    return result;
  const options = {
    ...EUROPA_ESCORT_BODY,
    forward: capsule.forward,
    colliders: updateOrdinaryBody(entity.mesh),
  };
  if (isPositionBlocked(relativeStart, options)) {
    result.blocked = result.initialOverlap = result.requiresCapsuleStop = true;
    result.position.copy(previous);
    return result;
  }
  const hit = castBodySegment(relativeStart, target, options);
  if (!hit) return result;
  result.blocked = true;
  result.contact = hit;
  const relativeDistance = relativeStart.distanceTo(target);
  const time = Math.max(0, hit.time - SKIN / Math.max(relativeDistance, SKIN));
  const candidate = vector(desired).sub(
    relativeStart.lerp(target, time).sub(target),
  );
  const fraction =
    delta.lengthSq() > 1e-10
      ? candidate.clone().sub(previous).dot(delta) / delta.lengthSq()
      : 0;
  const projected = vector(previous).addScaledVector(
    delta,
    Math.max(0, Math.min(1, fraction)),
  );
  if (
    delta.lengthSq() < 1e-10 ||
    fraction < -1e-5 ||
    fraction > 1.00001 ||
    projected.distanceTo(candidate) > SKIN
  ) {
    // 胶囊自己的动态世界求解必须先停住；这里不能把另一个生命体横向推出路线。
    result.requiresCapsuleStop = true;
    result.position.copy(previous);
  } else if (
    validatePosition &&
    !validatePosition(candidate, { previous, desired, capsule, contact: hit })
  ) {
    result.worldRejected = true;
    result.position.copy(previous);
  } else result.position.copy(candidate);
  return result;
}

/** 邻近配对只缓存实例姿态；动画产生无解重叠时退回原姿态，不把双方同时锁死。 */
export function createEuropaRescueContactGuard({ maxTracked = 16 } = {}) {
  let records = new WeakMap();
  const retained = new Set();
  const limit = Number.isFinite(maxTracked)
    ? Math.max(1, Math.min(32, Math.floor(maxTracked)))
    : 16;
  const nearLine = new THREE.Line3(),
    nearest = new THREE.Vector3();
  function release(entity) {
    const record = records.get(entity);
    if (!record) return;
    retained.delete(record);
    records.delete(entity);
  }
  function begin(entity, capsule, options = {}) {
    const root = entity?.mesh;
    if (
      !root ||
      entity.disabled ||
      entity.enabled === false ||
      entity.dead ||
      entity.retired ||
      !ordinaryBodyEnabled(entity, 8) ||
      !europaRescueCapsuleColliders(capsule, {
        includeDocked: true,
        ...options,
      }).length
    ) {
      if (entity) release(entity);
      return false;
    }
    nearLine.set(capsule.previous || capsule.position, capsule.position);
    if (nearLine.start.distanceToSquared(nearLine.end) < 1e-12)
      nearest.copy(capsule.position);
    else nearLine.closestPointToPoint(root.position, true, nearest);
    if (
      nearest.distanceTo(root.position) >
      entity.species.length * 0.85 + EUROPA_ESCORT_BODY.length + 4
    ) {
      release(entity);
      return false;
    }
    let record = records.get(entity);
    if (record?.root !== root) {
      release(entity);
      record = null;
    }
    if (!record) {
      if (retained.size >= limit) return false;
      const nodes = [];
      root.traverse((node) =>
        nodes.push({
          node,
          position: new THREE.Vector3(),
          quaternion: new THREE.Quaternion(),
          scale: new THREE.Vector3(),
          matrix: new THREE.Matrix4(),
          morph: null,
        }),
      );
      record = { root, nodes, previous: new THREE.Vector3(), ready: false };
      records.set(entity, record);
      retained.add(record);
    }
    record.previous.copy(root.position);
    record.ready = true;
    for (const p of record.nodes) {
      p.position.copy(p.node.position);
      p.quaternion.copy(p.node.quaternion);
      p.scale.copy(p.node.scale);
      p.matrix.copy(p.node.matrix);
      if (p.node.morphTargetInfluences) {
        p.morph ??= [];
        p.morph.length = p.node.morphTargetInfluences.length;
        for (let i = 0; i < p.morph.length; i++)
          p.morph[i] = p.node.morphTargetInfluences[i];
      }
    }
    return true;
  }
  function restore(record) {
    for (const p of record.nodes) {
      p.node.position.copy(p.position);
      p.node.quaternion.copy(p.quaternion);
      p.node.scale.copy(p.scale);
      p.node.matrix.copy(p.matrix);
      p.node.matrixWorldNeedsUpdate = true;
      if (p.morph)
        for (let i = 0; i < p.morph.length; i++)
          p.node.morphTargetInfluences[i] = p.morph[i];
    }
    record.root.updateWorldMatrix(true, true);
  }
  function resolve(entity, capsule, options = {}) {
    const record = records.get(entity);
    const previous = record?.ready ? record.previous : entity.mesh.position;
    const result = resolveEuropaRescueOrdinaryContact(
      entity,
      previous,
      capsule,
      { includeDocked: true, ...options },
    );
    result.poseRestored = false;
    if (!record?.ready) {
      result.captureMissing = true;
      return result;
    }
    record.ready = false;
    if (!result.blocked) return result;
    if (
      !result.initialOverlap &&
      !result.requiresCapsuleStop &&
      !result.worldRejected
    ) {
      entity.mesh.position.copy(result.position);
      if (
        !isPositionBlocked(capsule.position, {
          ...EUROPA_ESCORT_BODY,
          forward: capsule.forward,
          colliders: updateOrdinaryBody(entity.mesh),
        })
      )
        return result;
    }
    // 旧姿态已参与胶囊此前的动态扫掠；仅新姿态冲突时不应撤销已经合法的离开运动。
    restore(record);
    result.position.copy(record.previous);
    result.poseRestored = true;
    const oldBody = {
      ...EUROPA_ESCORT_BODY,
      forward: capsule.forward,
      colliders: updateOrdinaryBody(entity.mesh),
    };
    const oldCapsule = capsule.previous || capsule.position;
    const oldSweep = castBodySegment(oldCapsule, capsule.position, oldBody);
    result.requiresCapsuleStop =
      isPositionBlocked(oldCapsule, oldBody) ||
      isPositionBlocked(capsule.position, oldBody) ||
      !!oldSweep;
    return result;
  }
  function reset() {
    retained.clear();
    records = new WeakMap();
  }
  return {
    begin,
    resolve,
    release,
    reset,
    get trackedCount() {
      return retained.size;
    },
  };
}
