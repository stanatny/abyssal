import * as THREE from "three";

const TAU = Math.PI * 2;
const opening = Math.PI / 5;
const bandWidth = 3.4;
const bandHeight = 5.5;

export function coilRadius(reach, progress) {
  return reach * (1 - THREE.MathUtils.smoothstep(progress, 0, 1));
}

/** 盘流在锁定水层内合拢；两枚琥珀色端点之间始终有能穿出的缺口。 */
export function coilTouches(
  start,
  end,
  center,
  yaw,
  reach,
  before,
  after,
  bodyRadius,
) {
  const travel =
    start.distanceTo(end) +
    Math.abs(coilRadius(reach, before) - coilRadius(reach, after));
  const samples = Math.max(1, Math.ceil(travel / bandWidth));
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = THREE.MathUtils.lerp(start.x, end.x, t) - center.x;
    const y = THREE.MathUtils.lerp(start.y, end.y, t) - center.y;
    const z = THREE.MathUtils.lerp(start.z, end.z, t) - center.z;
    const radius = coilRadius(reach, THREE.MathUtils.lerp(before, after, t));
    if (
      Math.abs(y) > bodyRadius + bandHeight ||
      Math.abs(Math.hypot(x, z) - radius) > bandWidth + bodyRadius
    )
      continue;
    // 在最后一刻涡环收尽，中心处两端会相遇。
    if (
      radius <= bandWidth ||
      Math.cos(Math.atan2(x, z) - yaw) < Math.cos(opening)
    )
      return true;
  }
  return false;
}

export const SERPENT_SWIM = Object.freeze({
  turnRate: 1.04,
  pitchLimit: 0.65,
  pitchRate: 0.54,
  turnRadiusLengths: 0.37,
});

/** 轨迹按实际游程采样；只有蛇头写入水中的路线，后方骨节依次重走。 */
export function bindSerpentTrail(root, base, spine, joints) {
  const headZ = -0.48;
  const samples = Array.from({ length: 72 }, () => new THREE.Vector3());
  const head = new THREE.Vector3(),
    previous = head.clone(),
    delta = head.clone();
  const forward = head.clone(),
    lead = head.clone(),
    side = head.clone();
  const localPoints = joints.map(() => new THREE.Vector3());
  const neck = head.clone(),
    next = head.clone(),
    prevPoint = head.clone();
  const orientation = new THREE.Quaternion(),
    inverseParent = orientation.clone();
  const rootInverse = orientation.clone(),
    angles = new THREE.Euler(0, 0, 0, "YXZ");
  let newest = 0,
    residual = 0,
    stride = 1,
    run = 0,
    initialized = false;
  const reset = () => {
    const size = root.scale.z;
    stride = size / 64;
    newest = residual = run = 0;
    forward.set(0, 0, -1).applyQuaternion(root.quaternion);
    lead.copy(forward);
    head.copy(root.position).addScaledVector(forward, -headZ * size);
    for (let i = 0; i < samples.length; i++)
      samples[(samples.length - i) % samples.length]
        .copy(head)
        .addScaledVector(forward, -i * stride);
    base.position.set(0, 0, 0);
    base.quaternion.identity();
    for (let i = 0; i < joints.length; i++) {
      joints[i].position.fromArray(spine[i]);
      if (i) joints[i].position.sub(next.fromArray(spine[i - 1]));
      joints[i].quaternion.identity();
    }
    initialized = true;
  };
  function sample(behind, out) {
    const recent = samples[newest];
    if (residual > 1e-7 && behind <= residual)
      return out.copy(head).lerp(recent, behind / residual);
    const index = Math.max(0, (behind - residual) / stride),
      whole = Math.floor(index);
    const a = (newest - whole + samples.length) % samples.length;
    return out
      .copy(samples[a])
      .lerp(samples[(a + samples.length - 1) % samples.length], index - whole);
  }
  const localize = (point) =>
    point
      .sub(root.position)
      .applyQuaternion(rootInverse)
      .divideScalar(root.scale.z);
  function setTangent(a, b) {
    forward.subVectors(a, b).normalize();
    angles.set(
      Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1)),
      Math.atan2(-forward.x, -forward.z),
      0,
      "YXZ",
    );
    return orientation.setFromEuler(angles);
  }
  root.userData.resetSwimTravel = reset;
  root.userData.setSwimTravel = (distance, dt) => {
    if (!(dt > 0)) return;
    if (!initialized) reset();
    if (!(distance > 1e-7)) return;
    const size = root.scale.z;
    run += distance / size;
    previous.copy(head);
    forward.set(0, 0, -1).applyQuaternion(root.quaternion);
    // 颈前的引导点按空间延迟转向，切换游向时鼻尖不会被刚性长杆甩出。
    lead.lerp(forward, -Math.expm1(-distance / (size * 0.28)));
    side.set(-lead.z, 0, lead.x).normalize();
    const wave =
      size *
      0.027 *
      Math.sin(run * 7.1) *
      THREE.MathUtils.smoothstep(run, 0, 0.28);
    head
      .copy(root.position)
      .addScaledVector(lead, -headZ * size)
      .addScaledVector(side, wave);
    delta.subVectors(head, previous);
    const travel = delta.length();
    if (travel < 1e-7) return;
    if (travel > size) {
      reset();
      return;
    }
    let addAt = stride - residual;
    for (; addAt <= travel; addAt += stride) {
      newest = (newest + 1) % samples.length;
      samples[newest].copy(previous).addScaledVector(delta, addAt / travel);
    }
    residual = stride - (addAt - travel);
    rootInverse.copy(root.quaternion).invert();
    for (let i = 0; i < spine.length; i++)
      localize(sample(size * (spine[i][2] - headZ), localPoints[i]));
    localize(sample(size * 0.035, neck));
    localize(next.copy(head));
    setTangent(next, neck);
    base.position.set(0, 0, -headZ).applyQuaternion(orientation).add(next);
    base.quaternion.copy(orientation);
    inverseParent.copy(orientation).invert();
    prevPoint.copy(base.position);
    for (let i = 0; i < joints.length; i++) {
      const p = localPoints[i],
        q = joints[i];
      q.position.subVectors(p, prevPoint).applyQuaternion(inverseParent);
      if (i + 1 < joints.length) setTangent(p, localPoints[i + 1]);
      q.quaternion.multiplyQuaternions(inverseParent, orientation);
      inverseParent.copy(orientation).invert();
      prevPoint.copy(p);
    }
  };
  return () => initialized;
}

/** 用当前的行进切向选绕行侧，整轮盘游可以一路向前。 */
export function chooseCoilSide(origin, target, forward) {
  const dx = target.x - origin.x,
    dz = target.z - origin.z;
  return dx * forward.z - dz * forward.x >= 0 ? 1 : -1;
}

export function steerCoilPass(out, origin, target, side) {
  const dx = target.x - origin.x,
    dz = target.z - origin.z;
  const distance = Math.max(0.001, Math.hypot(dx, dz));
  const flank = (1 - THREE.MathUtils.smoothstep(distance, 42, 150)) * 0.78;
  return out
    .set(
      (dx - dz * side * flank) / distance,
      THREE.MathUtils.clamp((target.y - origin.y) / 45, -0.62, 0.62),
      (dz + dx * side * flank) / distance,
    )
    .normalize();
}

function ribbon(lane, color) {
  const positions = [],
    indices = [],
    colors = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96,
      a = opening + (TAU - 2 * opening) * t;
    const ripple = Math.sin(a * 7 + lane * 1.9);
    const mid = 1 + lane * 0.024 + ripple * 0.016;
    for (const edge of [-1, 0, 1]) {
      const r = mid + edge * 0.023;
      positions.push(
        Math.sin(a) * r,
        Math.cos(a * 7 + lane * 1.9) * 0.035 + lane * 0.035,
        Math.cos(a) * r,
      );
      colors.push(1, 1, 1, edge === 0 ? 1 : 0);
    }
    if (i)
      for (let j = 0; j < 2; j++) {
        const k = (i - 1) * 3 + j;
        indices.push(k, k + 1, k + 3, k + 3, k + 1, k + 4);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(indices);
  const m = new THREE.MeshBasicMaterial({
    color,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  m.forceSinglePass = true;
  return new THREE.Mesh(g, m);
}

export function createRiverCoilFx(scene) {
  const group = new THREE.Group();
  group.name = "yacumama_river_coil";
  group.visible = false;
  scene.add(group);
  const crests = [
    ribbon(-1, 0xb1ebac),
    ribbon(0, 0x51e3b6),
    ribbon(1, 0xf0d17c),
  ];
  group.add(...crests);
  const caps = [-1, 1].map((side) => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xffdb82 }),
    );
    group.add(mesh);
    return { mesh, angle: side * opening };
  });
  return {
    group,
    ability: "river_coil",
    update(entry, windup, attack) {
      group.visible = windup || attack;
      if (!group.visible) return;
      const { state } = entry,
        progress = state.timer / state.phaseDuration;
      const r = windup
        ? state.species.abilityRadius
        : coilRadius(state.species.abilityRadius, progress);
      group.position.copy(entry.attackOrigin);
      group.rotation.y = entry.coilYaw;
      for (const [index, crest] of crests.entries()) {
        crest.scale.setScalar(Math.max(0.02, r));
        crest.material.opacity = windup
          ? 0.24 + progress * 0.4
          : 0.95 - index * 0.12;
      }
      for (const { mesh, angle } of caps) {
        mesh.position.set(Math.sin(angle) * r, 0, Math.cos(angle) * r);
        mesh.scale.setScalar((windup ? 1.4 : 1.8) * Math.min(1, r / 3));
      }
    },
  };
}
