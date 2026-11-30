import * as THREE from "three";
import packed from "./assets/models/europa_rescue_crew_hf_mesh.json" with { type: "json" };
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";

let cached;
const DEFINITIONS = [
  ["pelvis", -1],
  ["chest", 0],
  ["head", 1],
  ["left_shoulder", 1],
  ["left_elbow", 3],
  ["left_wrist", 4],
  ["right_shoulder", 1],
  ["right_elbow", 6],
  ["right_wrist", 7],
  ["left_hip", 0],
  ["left_knee", 9],
  ["left_ankle", 10],
  ["right_hip", 0],
  ["right_knee", 12],
  ["right_ankle", 13],
];
function acquire() {
  if (cached) {
    cached.references++;
    return cached;
  }
  const geometry = decodeOrganicMesh(packed, null, (x, y, z, color) =>
    color.set(z < packed.rig.head[2] ? 0xaaa497 : 0xc9c9bd),
  );
  const pelvis = new THREE.Vector3(...packed.rig.pelvis);
  geometry.translate(-pelvis.x, -pelvis.y, -pelvis.z);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.04,
    vertexColors: true,
  });
  material.name = "trellis_europa_rescue_pressure_suit";
  const prepare = createMaterialPreparation(
    [
      {
        name: "color",
        url: new URL(
          "./assets/models/europa_rescue_crew_hf_color.webp",
          import.meta.url,
        ),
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
  cached = { geometry, material, prepare, references: 1 };
  return cached;
}

/** 新船员以实际骨盆为原点，原站立身高为 length；头向 -Z、背向 +Y，调用方绕 X 转 +π/2 即端坐朝 -Z。 */
export function createEuropaRescueCrew(length = 1.82) {
  if (!Number.isFinite(length) || length <= 0)
    throw Error("Europa crew height must be positive");
  const asset = acquire(),
    root = new THREE.Group();
  root.name = "europa_pressure_suit_crew";
  root.scale.setScalar(length);
  const pelvis = new THREE.Vector3(...packed.rig.pelvis);
  const points = DEFINITIONS.map(([name]) =>
    new THREE.Vector3(...packed.rig[name]).sub(pelvis),
  );
  const bones = DEFINITIONS.map(([name, parent], i) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.copy(points[i]);
    if (parent >= 0) b.position.sub(points[parent]);
    return b;
  });
  DEFINITIONS.forEach(([, parent], i) =>
    (parent < 0 ? root : bones[parent]).add(bones[i]),
  );
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones),
    mesh = new THREE.SkinnedMesh(asset.geometry, asset.material);
  mesh.name = "europa_crew_complete_generated_skin";
  root.add(mesh);
  mesh.bind(skeleton);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // 固定包围球覆盖完整 T 姿与坐姿；不在呼吸帧重复扫描顶点或重建资源。
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.05), 1.1);
  const poseBones = Object.fromEntries(bones.map((b) => [b.name, b]));
  let disposed = false;
  const xAxis = new THREE.Vector3(1, 0, 0),
    q = new THREE.Quaternion(),
    chestRest = new THREE.Quaternion();
  const setRestraintPose = ({ steering = false } = {}) => {
    if (disposed) return;
    for (const bone of bones) bone.quaternion.identity();
    // 肩肘摆转取自新袖管的实际轴向；前臂朝腿前收拢，不沿旧潜水员局部轴硬折。
    for (const [side, upperIndex] of [
      ["left", 3],
      ["right", 6],
    ]) {
      const upperRest = points[upperIndex + 1]
        .clone()
        .sub(points[upperIndex])
        .normalize();
      const lowerRest = points[upperIndex + 2]
        .clone()
        .sub(points[upperIndex + 1])
        .normalize();
      const upperAim = new THREE.Vector3(0, -0.07, 1).normalize();
      const lowerAim = new THREE.Vector3(
        0,
        steering ? -0.95 : -0.82,
        steering ? 0.31 : 0.57,
      ).normalize();
      const shoulder = poseBones[`${side}_shoulder`],
        elbow = poseBones[`${side}_elbow`];
      shoulder.quaternion.setFromUnitVectors(upperRest, upperAim);
      lowerAim.applyQuaternion(shoulder.quaternion.clone().invert());
      elbow.quaternion.setFromUnitVectors(lowerRest, lowerAim);
      poseBones[`${side}_hip`].rotation.x = 1.4;
      poseBones[`${side}_knee`].rotation.x = -1.5;
      poseBones[`${side}_ankle`].rotation.x = 0.1;
    }
    poseBones.chest.rotation.x = -0.035;
    poseBones.head.rotation.x = 0.025;
    chestRest.copy(poseBones.chest.quaternion);
    mesh.boundingBox = null;
  };
  const animateBreathing = (
    time = 0,
    alive = true,
    reducedMotion = false,
    offset = 0,
  ) => {
    if (disposed || !Number.isFinite(time)) return;
    q.setFromAxisAngle(
      xAxis,
      alive && !reducedMotion ? Math.sin(time * 1.4 + offset) * 0.008 : 0,
    );
    poseBones.chest.quaternion.copy(chestRest).multiply(q);
    mesh.boundingBox = null;
  };
  root.userData = {
    kind: "europa_rescue_crew",
    artRevision: "trellis_europa_rescue_20261128",
    length,
    poseBones,
    sourceSha256: packed.sourceSha256,
    seatAnchor: new THREE.Vector3(),
    coordinateConvention: packed.coordinateConvention,
    prepareMaterials: asset.prepare,
    setRestraintPose,
    animateBreathing,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      skeleton.dispose();
      if (--asset.references === 0) {
        asset.prepare.dispose();
        asset.geometry.dispose();
        asset.material.dispose();
        if (cached === asset) cached = undefined;
      }
    },
  };
  root.userData.disposeLocalMotion = root.userData.dispose;
  setRestraintPose();
  asset.prepare();
  return root;
}
