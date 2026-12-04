import * as THREE from "three";

const UP = new THREE.Vector3(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;

export const ROOTJAW_SWIM = Object.freeze({
  pitchLimit: 0.32,
  pitchRate: 0.38,
  turnRate: 1.35,
  turnRadiusLengths: 0.46,
  boundaryRecovery: Object.freeze({
    speed: 6,
    distanceLengths: 0.65,
    maxDistanceLengths: 0.8,
    retryDelay: 0.75,
  }),
});

/** 目标高低错层时沿宽弧逐渐升降，预留回头空间，不贴在对方正下方打转。 */
export function stalkRootjaw(entry, direction, distance, bed) {
  const horizontal = Math.hypot(direction.x, direction.z);
  const rise = direction.y * distance;
  const side = entry.state.attackCount % 2 ? 1 : -1;
  const length = entry.state.species.length;
  if (
    Math.abs(rise) >
    horizontal * distance * Math.tan(ROOTJAW_SWIM.pitchLimit) + length * 0.16
  ) {
    if (horizontal < 1e-5) {
      direction.set(0, 0, -1).applyQuaternion(entry.mesh.quaternion);
      direction.y = 0;
      direction.normalize();
    } else {
      const nx = direction.x / horizontal,
        nz = direction.z / horizontal;
      const radial = THREE.MathUtils.clamp(
        (horizontal * distance - length * 1.35) / length,
        -0.9,
        0.9,
      );
      direction
        .set(nx * radial + side * nz, 0, nz * radial - side * nx)
        .normalize();
    }
    direction.y = Math.sign(rise) * Math.tan(ROOTJAW_SWIM.pitchLimit);
  } else {
    const down = Math.max(0, entry.mesh.position.y - bed - length * 0.4) / 90;
    direction.y -= Math.min(0.24, down) * (1 - smooth(rise, 0, length * 0.25));
    direction.applyAxisAngle(UP, (side * Math.min(16, distance * 0.2)) / 48);
  }
  return direction.normalize();
}

/** 从长吻前方发起突袭，让大型河鳄先游出转身弧线再锁点。 */
export function rootjawFacesTarget(entry, target) {
  const delta = entry.motion.target.copy(target).sub(entry.mesh.position);
  if (delta.lengthSq() < 1e-6) return true;
  const facing = entry.motion.candidate
    .set(0, 0, -1)
    .applyQuaternion(entry.mesh.quaternion);
  return facing.dot(delta.normalize()) > 0.5;
}

/** 牙纹沿已经通过地形检查的吻部朝向延伸，离开这一水层便能躲开。 */
export function alignRootjawCharge(entry) {
  const range = entry.lockTarget.distanceTo(entry.mesh.position);
  entry.attackOrigin.copy(entry.mesh.position);
  entry.heading.set(0, 0, -1).applyQuaternion(entry.mesh.quaternion);
  entry.lockTarget
    .copy(entry.attackOrigin)
    .addScaledVector(entry.heading, range);
}

/** 冲出后逐渐刹停；积分位移供不同帧率使用同一条冲刺曲线。 */
function rushDistance(t) {
  const u = Math.min(1, Math.max(0, t));
  if (u < 0.1) return 0.55 * u + 2.25 * u * u;
  if (u < 0.72) return u - 0.0225;
  const brake = u - 0.72;
  return 0.6975 + brake - (0.84 / 0.56) * brake * brake;
}

export function rootjawRushDistance(state, dt) {
  const duration = state.phaseDuration;
  const end = Math.min(duration, state.timer);
  return (
    state.species.chargeSpeed *
    duration *
    (rushDistance(end / duration) - rushDistance((end - dt) / duration))
  );
}

/** 前牙纹随真实锁定轴收拢；后方泥沙标记排水和刹停，无范围伤害。 */
export function createRootjawAmbushFx(scene) {
  const group = new THREE.Group();
  group.visible = false;
  group.name = "rootjaw_split_jaw";
  scene.add(group);
  const tinted = (color) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  const lanesMat = tinted(0xd5a356),
    teethMat = tinted(0xffdfa0),
    siltMat = tinted(0xbb945a);
  const rows = 12;
  const strip = new THREE.BufferGeometry(),
    vertices = new Float32Array(2 * (rows + 1) * 2 * 3),
    idx = [];
  for (let side = 0; side < 2; side++)
    for (let j = 0; j < rows; j++) {
      const n = side * (rows + 1) * 2 + j * 2;
      idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    }
  const attr = new THREE.BufferAttribute(vertices, 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  strip.setAttribute("position", attr);
  strip.setIndex(idx);
  const lanes = new THREE.Mesh(strip, lanesMat);
  const teeth = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 4),
    teethMat,
    16,
  );
  const silt = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    siltMat,
    34,
  );
  for (const mesh of [teeth, silt])
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (const node of [lanes, teeth, silt]) {
    node.frustumCulled = false;
    group.add(node);
  }
  const right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    back = new THREE.Vector3(),
    basis = new THREE.Matrix4(),
    dummy = new THREE.Object3D(),
    teethBase = new THREE.Color(0xffe5b7),
    teethLocked = new THREE.Color(0xff9542);
  return {
    group,
    ability: "charge",
    trail: [],
    rootjaw: true,
    update(entry, windup, attack, time, reduced) {
      group.visible = windup || attack;
      if (!group.visible) return;
      const { state, heading } = entry,
        t = Math.min(1, state.timer / state.phaseDuration);
      const lock =
        windup && state.timer >= state.phaseDuration - state.species.lockWindow;
      group.position.copy(windup ? entry.attackOrigin : entry.mesh.position);
      right.crossVectors(heading, UP).normalize();
      up.crossVectors(right, heading);
      back.copy(heading).negate();
      group.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
      const mouth = state.species.length * 0.44;
      const length = Math.max(
        mouth + 1,
        Math.min(
          state.species.chargeSpeed * state.species.attackDuration * 0.86,
          entry.lockTarget.distanceTo(entry.attackOrigin),
        ),
      );
      const width = (1 - smooth(t, 0, 0.7)) * 5 + 4.2;
      lanes.visible = teeth.visible = windup;
      if (windup) {
        lanesMat.opacity = lock ? 0.8 : 0.48;
        teethMat.opacity = lock ? 0.98 : 0.68;
        teethMat.color.copy(lock ? teethLocked : teethBase);
        for (let side = 0; side < 2; side++)
          for (let i = 0; i <= rows; i++) {
            const u = i / rows,
              sign = side === 0 ? -1 : 1,
              rail = sign * (width * (1 - u) + 2.3 + Math.sin(u * Math.PI) * 3);
            const y = -1.6 + Math.sin(u * Math.PI) * 1.9,
              z = -(mouth + (length - mouth) * u);
            const v = (side * (rows + 1) + i) * 2;
            attr.setXYZ(v, rail - 0.42, y, z);
            attr.setXYZ(v + 1, rail + 0.42, y, z);
          }
        attr.needsUpdate = true;
        for (let i = 0; i < 16; i++) {
          const sign = i % 2 ? -1 : 1,
            u = (Math.floor(i / 2) + 0.5) / 8;
          dummy.position.set(
            sign * (width * (1 - u) + 2.3 + Math.sin(u * Math.PI) * 3),
            -1.5 + Math.sin(u * Math.PI) * 1.9,
            -mouth - (length - mouth) * u,
          );
          dummy.rotation.set(0, 0, sign * 1.18);
          dummy.scale.set(0.7, 2.6 - u * 0.8, 0.85);
          dummy.updateMatrix();
          teeth.setMatrixAt(i, dummy.matrix);
        }
        teeth.instanceMatrix.needsUpdate = true;
      }
      const braking = attack ? smooth(t, 0.64, 1) : 0;
      silt.count = reduced ? 14 : 34;
      siltMat.opacity = windup ? 0.16 + 0.14 * t : 0.27 + 0.2 * braking;
      for (let i = 0; i < silt.count; i++) {
        const sign = i % 2 ? 1 : -1,
          u = (time * (windup ? 0.58 : 0.92) + i * 0.379) % 1;
        const spread = windup ? 10 : 15 + 17 * braking;
        dummy.position.set(
          sign * (3 + u * spread),
          -2.8 + u * 3 + Math.sin(i * 2.3) * 1.7,
          (windup ? 3 : 6) + u * (windup ? 11 : 30) + Math.sin(i * 5.7) * 3,
        );
        const k = (1 - u * 0.73) * (0.9 + (i % 4) * 0.32);
        dummy.scale.set(k * 1.8, k * 0.56, k * 2.4);
        dummy.rotation.set(0, i + sign * u, sign * u);
        dummy.updateMatrix();
        silt.setMatrixAt(i, dummy.matrix);
      }
      silt.instanceMatrix.needsUpdate = true;
    },
  };
}
