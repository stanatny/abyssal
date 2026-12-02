import { BANK_ECHO_TIME } from "./mapinguari_attack_rules.js";
import * as THREE from "three";
import data from "./assets/models/mapinguari_hf_mesh.json" with { type: "json" };
import { bindOrganicBody, decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import {
  createLordBones,
  chainWeights,
  prepareLordSkinChunks,
} from "./hawaii_lord_rig.js";

import { createMapinguariCameraClearance } from "./mapinguari_camera.js";

const atlas = new URL(
  "./assets/models/mapinguari_hf_color.webp",
  import.meta.url,
);
const smooth = THREE.MathUtils.smoothstep;
let shared;

// 各链按正面毛肩、前臂及腿的位置分配；胸腹核心保持固定，让吸入叶片准确指向腹口。
function anatomy() {
  const chains = [];
  for (const side of [-1, 1]) {
    chains.push({
      name: "mapinguari_arm_" + side,
      type: "arm",
      side,
      points: [
        [side * 0.255, 0.205, -0.16],
        [side * 0.42, 0.045, -0.27],
        [side * 0.525, -0.155, -0.47],
      ],
    });
    chains.push({
      name: "mapinguari_leg_" + side,
      type: "leg",
      side,
      points: [
        [side * 0.155, -0.17, -0.04],
        [side * 0.19, -0.32, -0.12],
        [side * 0.21, -0.43, -0.17],
      ],
    });
  }
  chains.push({
    name: "mapinguari_tail",
    type: "tail",
    points: [
      [0, -0.19, 0.12],
      [0, -0.27, 0.3],
      [0, -0.36, 0.48],
    ],
  });
  return chains;
}

function assetFor(chains, chestId) {
  if (shared) return shared;
  const point = new THREE.Vector3();
  const geometry = decodeOrganicMesh(
    data,
    (x, y, z, ids, weights, offset) => {
      const ax = Math.abs(x),
        side = x < 0 ? -1 : 1;
      if (z > 0.12 && y < -0.12) {
        point.set(x, y, z);
        chainWeights(
          chains[chains.length - 1],
          point,
          smooth(z, 0.12, 0.23),
          ids,
          weights,
          offset,
        );
        return;
      }
      const arm =
        (ax > 0.36 && y > -0.4 && z < -0.25) ||
        (y > -0.24 && ax > 0.28) ||
        (y > 0.05 && ax > 0.18);
      const chain = chains.find(
        (c) => c.side === side && c.type === (arm ? "arm" : "leg"),
      );
      const influence = arm
        ? smooth(ax, 0.18 + Math.max(0, y - 0.1) * 0.24, 0.37)
        : (1 - smooth(y, -0.25, -0.1)) * smooth(ax, 0.07, 0.14);
      point.set(x, y, z);
      chainWeights(chain, point, influence, ids, weights, offset);
      const chestWeight = weights[offset] * smooth(y, -0.18, -0.03);
      ids[offset + 3] = chestId;
      weights[offset + 3] = chestWeight;
      weights[offset] -= chestWeight;
    },
    (x, y, z, color) => color.setHex(0x85503a),
  );
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
  });
  material.name = "mapinguari_fur";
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
    (ready) => (material.userData.texturesReady = ready),
  );
  const positions = geometry.attributes.position,
    groups = new Map(),
    belly = new THREE.Vector3(0, 0, Infinity);
  // 以实际皮肤分段，胸腹和两条腿分开，腿间或长臂与身体之间的空水不阻挡玩家。
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    if (Math.abs(x) < 0.22 && Math.abs(y) < 0.07 && z < belly.z)
      belly.set(x, y, z);
    if (z > 0.22) {
      const id = "tail/" + Math.floor((z - 0.22) * 12);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(i);
      continue;
    }
    if (Math.abs(x) > 0.24 || (y < -0.16 && Math.abs(x) < 0.09)) continue;
    const id = Math.floor((y + 0.5) * 7) + "/" + (y < -0.18 ? Math.sign(x) : 0);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(i);
  }
  belly.x = 0;
  if (!Number.isFinite(belly.z))
    throw new Error("Mapinguari belly mouth surface missing");
  shared = {
    geometry,
    material,
    prepare,
    packed: data,
    belly,
    core: [...groups.values()].filter((g) => g.length > 20),
  };
  return shared;
}

export function buildMapinguariHF(root, motions) {
  const chains = anatomy(),
    bones = createLordBones(root, chains);
  const chest = new THREE.Bone();
  chest.name = "mapinguari_chest";
  bones[0].add(chest);
  for (const chain of chains)
    if (chain.type === "arm") chest.add(bones[chain.ids[0]]);
  const chestId = bones.push(chest) - 1;
  const asset = assetFor(chains, chestId),
    mesh = bindOrganicBody(
      root,
      "mapinguari_hf_body",
      asset.geometry,
      asset.material,
      bones,
      0.24,
    );
  const cameraClearance = createMapinguariCameraClearance(root, mesh);
  root.userData.cameraClearance = cameraClearance;
  mesh.userData.lordCoreParts = asset.core;
  prepareLordSkinChunks(mesh);
  for (const chain of chains) chain.joints = chain.ids.map((i) => bones[i]);
  const mouth = new THREE.Object3D();
  mouth.name = "mapinguari_belly_mouth";
  mouth.position.copy(asset.belly);
  chest.add(mouth);
  Object.assign(root.userData, {
    hfRig: { mesh, bones, chains, asset },
    artRevision: "hf_mapinguari_flood_forest",
    normalizedLength: 1,
    groundSupport: -asset.geometry.boundingBox.min.y,
    roarMouth: mouth,
    prepareMaterials: asset.prepare,
  });
  void asset.prepare();
  let gait = 0,
    travelled = false,
    stride = 0,
    phase = "dormant",
    previous,
    inhale = 0,
    strike = 0,
    disposed = false;
  let swim = 0,
    inTransit = false,
    transitTime = 0,
    aimYaw = 0,
    aimPitch = 0;
  root.userData.setFloodMotion = (pitch, crossing, elapsed, yaw, aim) => {
    swim = Math.min(1, Math.abs(pitch) / 0.43);
    inTransit = crossing;
    transitTime = elapsed;
    aimYaw = THREE.MathUtils.clamp(yaw, -0.65, 0.65);
    aimPitch = THREE.MathUtils.clamp(aim, -0.36, 0.23);
  };
  let shoreBeat = 0,
    canopyCast = 0;
  root.userData.setFloodAttackPose = (habitat, bossPhase, clock) => {
    shoreBeat =
      habitat === "bank" && bossPhase === "attack"
        ? Math.exp(-clock * 10) +
          (clock >= BANK_ECHO_TIME
            ? Math.exp(-(clock - BANK_ECHO_TIME) * 10)
            : 0)
        : 0;
    canopyCast =
      habitat === "branch"
        ? bossPhase === "windup"
          ? -0.29
          : bossPhase === "attack"
            ? 0.36 * Math.exp(-clock * 3.7)
            : 0
        : 0;
  };
  root.userData.setBossPhase = (next) => (phase = next);
  root.userData.setGroundTravel = (distance, dt) => {
    if (!(dt > 0)) return;
    travelled = true;
    stride = Math.min(1, distance / Math.max(0.01, dt * 5));
    gait +=
      (Math.max(0, distance) * 2 * Math.PI) / Math.max(1, root.scale.y * 0.28);
  };
  root.userData.resetGroundTravel = () => {
    gait = stride = inhale = strike = shoreBeat = canopyCast = 0;
    travelled = false;
    swim = aimYaw = aimPitch = 0;
    inTransit = false;
    chest.rotation.set(0, 0, 0);
    for (const chain of chains)
      for (const joint of chain.joints) joint.rotation.set(0, 0, 0);
    phase = "dormant";
    previous = undefined;
  };
  root.userData.disposeLocalMotion = () => {
    if (!disposed) {
      cameraClearance.dispose();
      mesh.skeleton.dispose();
    }
    disposed = true;
  };
  motions.push((time) => {
    const dt =
      previous === undefined || time < previous
        ? 0
        : Math.min(0.3, time - previous);
    previous = time;
    inhale += ((phase === "windup" ? 1 : 0) - inhale) * (1 - Math.exp(-dt * 4));
    strike += ((phase === "attack" ? 1 : 0) - strike) * (1 - Math.exp(-dt * 8));
    const step = travelled
      ? Math.sin(gait) * stride
      : Math.sin(time * 0.8) * 0.2;
    const ease = 1 - Math.exp(-dt * 4);
    chest.rotation.y += (aimYaw - chest.rotation.y) * ease;
    chest.rotation.x += (aimPitch - chest.rotation.x) * ease;
    const paddle = swim * (0.22 + 0.26 * Math.sin(time * 2.1));
    const reach = inTransit
      ? 0.18 * Math.sin(Math.min(1, transitTime / 2) * Math.PI)
      : 0;
    for (const chain of chains) {
      const [upper, lower, tip] = chain.joints;
      const s = chain.side;
      if (chain.type === "tail") {
        const wave = swim * 0.21 + (inTransit ? 0.08 : 0.015);
        upper.rotation.y = wave * Math.sin(time * 2.3);
        lower.rotation.y = wave * Math.sin(time * 2.3 - 0.7);
        tip.rotation.y = wave * Math.sin(time * 2.3 - 1.4);
      } else if (chain.type === "arm") {
        upper.rotation.x =
          shoreBeat * 0.35 +
          canopyCast -
          s * step * 0.11 -
          inhale * 0.22 +
          strike * 0.21 -
          paddle -
          reach;
        upper.rotation.z = s * (inhale * 0.17 - strike * 0.11 + swim * 0.19);
        lower.rotation.x = -inhale * 0.2 + strike * 0.13;
        tip.rotation.y = s * (0.025 * Math.sin(time * 0.8) + inhale * 0.12);
      } else {
        upper.rotation.x = s * step * 0.19;
        lower.rotation.x = -Math.max(0, s * step) * 0.21;
        tip.rotation.x = -upper.rotation.x - lower.rotation.x;
      }
    }
  });
}
