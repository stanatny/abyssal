import * as THREE from "three";
import packed from "./assets/models/ipupiara_hf_mesh.json" with { type: "json" };
import { bindOrganicBody, decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import { decodePackedArray } from "./packed_array.js";
import { AMAZON_STALKER as C } from "./amazon_stalker_rules.js";

const atlas = new URL(
  "./assets/models/ipupiara_hf_color.webp",
  import.meta.url,
);
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;
const spineZ = [-0.24, -0.15, -0.05, 0.05, 0.15, 0.25, 0.34, 0.42, 0.49];
const shieldAxis = new THREE.Vector3(0, 1, 0);
let shared;

function skeleton(root) {
  const bones = [];
  const add = (name, position, parent = 0) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.fromArray(position);
    if (bones.length) {
      const parentWorld = bones[parent].userData.restPosition;
      bone.position.sub(parentWorld);
      bones[parent].add(bone);
    } else root.add(bone);
    bone.userData.restPosition = new THREE.Vector3(...position);
    bones.push(bone);
    return bones.length - 1;
  };
  add("ipupiara_stable_chest", [0, 0, 0]);
  const head = add("ipupiara_neck_and_skull", [0, -0.02, -0.288]);
  const jaw = add("ipupiara_lower_jaw", [0, -0.014, -0.407], head);
  const fins = [-1, 1].map((side) => {
    const base = add(`ipupiara_pectoral_root_${side}`, [
      side * 0.075,
      -0.052,
      -0.292,
    ]);
    const tip = add(
      `ipupiara_pectoral_distal_${side}`,
      [side * 0.2, -0.11, -0.246],
      base,
    );
    return { side, base, tip };
  });
  const shields = [-1, 1].map((side) => ({
    side,
    id: add(
      `ipupiara_gill_shield_${side}`,
      [side * 0.043, 0.018, -0.407],
      head,
    ),
  }));
  const spine = [];
  for (const z of spineZ)
    spine.push(
      add(
        `ipupiara_axial_${spine.length}`,
        [0, -0.025, z],
        spine.length ? spine.at(-1) : 0,
      ),
    );
  return { bones, head, jaw, fins, shields, spine };
}

function asset(rig) {
  if (shared) return shared;
  const jaw = decodePackedArray(packed.jawWeight, Uint16Array);
  const geometry = decodeOrganicMesh(
    packed,
    (x, y, z, ids, weights, offset, vertex) => {
      const side = x < 0 ? -1 : 1;
      const fin = rig.fins.find((f) => f.side === side);
      const shield = rig.shields.find((f) => f.side === side);
      // 胸鳍只从真实低位肩根向外过渡；上方鳃盾和腹部不会随鳍扭转。
      const finWeight =
        smooth(Math.abs(x), 0.073, 0.12) *
        smooth(z, -0.335, -0.31) *
        (1 - smooth(z, -0.14, -0.065)) *
        (1 - smooth(y, -0.028, -0.005));
      const shieldPlane = z - y * 0.3 - (Math.abs(x) - 0.043) * 0.12;
      const shieldWeight =
        smooth(Math.abs(x), 0.043, 0.09) *
        smooth(z, -0.445, -0.419) *
        (1 - smooth(shieldPlane, -0.385, -0.315));
      const influences = new Map();
      const add = (id, weight) => {
        if (weight > 0) influences.set(id, (influences.get(id) ?? 0) + weight);
      };
      const headWeight = 1 - smooth(z, -0.36, -0.27);
      if (headWeight > 0) {
        const jawWeight = jaw[vertex] / 65535;
        add(0, 1 - headWeight);
        add(rig.head, headWeight * (1 - jawWeight));
        add(rig.jaw, headWeight * jawWeight);
      } else if (z < spineZ[0]) add(0, 1);
      else {
        let a = 0;
        while (a < spineZ.length - 2 && z > spineZ[a + 1]) a++;
        const blend = clamp(
          (z - spineZ[a]) / (spineZ[a + 1] - spineZ[a]),
          0,
          1,
        );
        add(rig.spine[a], 1 - blend);
        add(rig.spine[a + 1], blend);
      }
      // 附肢过渡继续混合原支撑，不在阈值边界突然把头颈切回胸骨。
      const gill = shieldWeight * (1 - finWeight),
        body = (1 - finWeight) * (1 - shieldWeight);
      for (const [id, weight] of influences) influences.set(id, weight * body);
      const distal = smooth(Math.abs(x), 0.15, 0.285);
      add(fin.base, finWeight * (1 - distal));
      add(fin.tip, finWeight * distal);
      add(shield.id, gill);
      const chosen = [...influences]
        .filter(([, weight]) => weight > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const sum = chosen.reduce((total, [, weight]) => total + weight, 0);
      chosen.forEach(([id, weight], i) => {
        ids[offset + i] = id;
        weights[offset + i] = weight / sum;
      });
    },
    (x, y, z, color) => color.setHex(y < -0.04 ? 0x9d4728 : 0x29274d),
  );
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
  });
  material.name = "ipupiara_indigo_copper_hf_skin";
  const prepare = createMaterialPreparation(
    [
      {
        name: "color",
        url: atlas,
        colorSpace: THREE.SRGBColorSpace,
        apply(texture) {
          material.map = texture;
          material.vertexColors = false;
          material.needsUpdate = true;
        },
      },
    ],
    (ready) => {
      material.userData.texturesReady = ready;
    },
  );
  shared = { geometry, material, prepare };
  return shared;
}

/** 真正水生的原创伊普皮亚拉改编；头朝 -Z，背朝 +Y，实际头尾长度为 1。 */
export function createIpupiara() {
  const root = new THREE.Group();
  root.name = "ipupiara";
  const rig = skeleton(root),
    kit = asset(rig),
    { bones, head, jaw, fins, shields, spine } = rig;
  const mesh = bindOrganicBody(
    root,
    "ipupiara_hf_body",
    kit.geometry,
    kit.material,
    bones,
    0.16,
  );
  root.userData.kind = "ipupiara";
  root.userData.aquaticUpright = true;
  root.userData.prepareMaterials = kit.prepare;
  root.userData.motionRig = { mesh, ...rig };
  root.userData.mouthAnchor = new THREE.Vector3(0, 0.002, -0.481);
  // 最终包络由全顶点游泳、转向、咬合和抬头采样验证；不压缩真实鳍宽。
  root.userData.stalkerBounds = {
    min: new THREE.Vector3(-0.345802, -0.233324, -0.505149),
    max: new THREE.Vector3(0.345802, 0.20133, 0.500064),
    radius: 0.42,
  };
  root.userData.stalkerBody = [
    {
      center: new THREE.Vector3(0, -0.025, -0.235),
      axes: new THREE.Vector3(0.09, 0.095, 0.14),
    },
    {
      center: new THREE.Vector3(0, 0.025, -0.115),
      axes: new THREE.Vector3(0.052, 0.067, 0.105),
      bone: bones[head],
    },
  ];
  for (let i = 1; i < spine.length; i++)
    root.userData.stalkerBody.push({
      center: new THREE.Vector3(0, 0, 0),
      axes: new THREE.Vector3(
        Math.max(0.012, 0.082 - i * 0.009),
        Math.max(0.014, 0.068 - i * 0.007),
        0.066,
      ),
      bone: bones[spine[i]],
    });
  const upperMouth = new THREE.Vector3(0, 0.031, -0.488).sub(
    bones[head].userData.restPosition,
  );
  const lowerMouth = new THREE.Vector3(0, -0.038, -0.468).sub(
    bones[jaw].userData.restPosition,
  );
  const corners = [-1, 1].map((side) =>
    new THREE.Vector3(side * 0.025, 0.031, -0.488).sub(
      bones[head].userData.restPosition,
    ),
  );
  const temp = new THREE.Vector3();
  root.userData.getAttackAnchors = (out = []) => {
    root.updateMatrixWorld(true);
    mesh.skeleton.update();
    for (let i = 0; i < 3; i++) if (!out[i]) out[i] = new THREE.Vector3();
    bones[head].localToWorld(out[0].copy(upperMouth));
    bones[jaw].localToWorld(temp.copy(lowerMouth));
    out[0].add(temp).multiplyScalar(0.5);
    corners.forEach((v, i) => bones[head].localToWorld(out[i + 1].copy(v)));
    out.length = 3;
    return out;
  };
  root.userData.getMouthQuaternion = (out = new THREE.Quaternion()) =>
    bones[head].getWorldQuaternion(out);
  let previous,
    phase = 0,
    drive = 0,
    strike = 0,
    startled = 0,
    aim = 0,
    turn = 0,
    pitch = 0,
    display = 0,
    jawAngle = 0,
    disposed = false;
  const reset = () => {
    previous = undefined;
    phase = 0;
    drive = 0;
    strike = 0;
    startled = 0;
    aim = 0;
    turn = 0;
    pitch = 0;
    display = 0;
    jawAngle = 0;
    for (const b of bones) b.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    mesh.skeleton.update();
  };
  root.userData.resetMotion = reset;
  root.userData.animate = (time, effort = 0.5, pose = {}) => {
    if (disposed || !Number.isFinite(time)) return;
    if (previous !== undefined && time < previous) reset();
    const dt = previous === undefined ? 0 : Math.max(0, time - previous);
    const first = previous === undefined;
    const target = clamp(Number.isFinite(effort) ? effort : 0, 0, 1.5);
    if (previous === undefined) drive = target;
    else drive += (target - drive) * (1 - Math.exp(-dt * 4.5));
    const attack = clamp(pose.attack ?? 0, 0, 1);
    const warningEnd = C.biteWarning / (C.biteWarning + C.biteDuration);
    const striking = pose.striking ?? attack >= warningEnd;
    const warning = pose.warning ?? (attack > 0 && !striking);
    const opening = warning ? smooth(attack / warningEnd, 0.02, 0.62) : 0;
    const jawTarget =
      (striking ? 0.385 : 0.37 * (1 - opening)) - (pose.stagger ? 0.018 : 0);
    if (first) jawAngle = jawTarget;
    else
      jawAngle +=
        (jawTarget - jawAngle) * (1 - Math.exp(-dt * (striking ? 100 : 13)));
    strike += (attack - strike) * (1 - Math.exp(-dt * 15));
    startled += ((pose.stagger ? 1 : 0) - startled) * (1 - Math.exp(-dt * 12));
    aim +=
      (clamp(pose.aimPitch ?? 0, -0.32, 0.32) - aim) *
      (1 - Math.exp(-dt * 4.5));
    turn += (clamp(pose.turn ?? 0, -1, 1) - turn) * (1 - Math.exp(-dt * 3.5));
    pitch +=
      (clamp(pose.pitch ?? 0, -0.7, 0.7) - pitch) * (1 - Math.exp(-dt * 3));
    const threat =
      warning || striking || pose.phase === "attack"
        ? 1
        : pose.phase === "chase" && (pose.phaseTime ?? 2) < 1.15
          ? 1 - smooth(pose.phaseTime ?? 0, 0.45, 1.15)
          : 0;
    display += (Math.max(threat, strike) - display) * (1 - Math.exp(-dt * 7));
    phase += dt * Math.PI * 2 * (0.13 + drive * 0.66) * (1 - startled * 0.75);
    previous = time;
    bones[head].rotation.set(
      aim - 0.018 * strike + 0.025 * startled,
      turn * 0.018,
      0,
    );
    bones[jaw].rotation.x = jawAngle;
    for (const f of fins) {
      const pulse = Math.sin(phase - 0.5) * 0.035 * (0.2 + drive * 0.8);
      bones[f.base].rotation.set(
        pitch * 0.11 - strike * 0.035,
        -f.side * (0.07 + drive * 0.085 + pulse) - turn * 0.06,
        f.side * (-0.025 + pitch * 0.08 + pulse),
      );
      bones[f.tip].rotation.set(
        -pitch * 0.045,
        -f.side * Math.sin(phase - 0.95) * 0.035 * drive,
        f.side * Math.sin(phase - 0.85) * 0.035 * drive,
      );
    }
    for (const g of shields)
      bones[g.id].quaternion.setFromAxisAngle(
        shieldAxis,
        -g.side * (0.74 - display * 0.69),
      );
    let beforeYaw = 0,
      beforePitch = 0;
    for (let i = 0; i < spine.length; i++) {
      const p = i / (spine.length - 1);
      const yaw =
        (Math.sin(phase - p * 2.8) *
          (0.009 + p ** 1.65 * 0.34) *
          (0.09 + drive * 0.91) -
          turn * (0.025 + p * 0.3)) *
        (1 - startled * 0.7);
      const tilt = pitch * p * 0.085 + startled * p * 0.015;
      bones[spine[i]].rotation.set(tilt - beforePitch, yaw - beforeYaw, 0);
      beforeYaw = yaw;
      beforePitch = tilt;
    }
    root.updateMatrixWorld(true);
    mesh.skeleton.update();
  };
  root.userData.dispose = root.userData.disposeLocalMotion = () => {
    if (disposed) return;
    disposed = true;
    mesh.skeleton.dispose();
  };
  reset();
  return root;
}
