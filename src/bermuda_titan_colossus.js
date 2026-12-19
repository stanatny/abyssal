import * as T from "three";
import { detailColossusTissues } from "./bermuda_titan_tissue_material.js";
import { sculptTitan, TITAN_JOINTS } from "./bermuda_titan_colossus_sculpt.js";
import { colossusContacts } from "./bermuda_titan_colossus_contacts.js";
import { prepareColossusSurfaces } from "./bermuda_titan_hf_material.js";

const { smoothstep, clamp } = T.MathUtils;
const pivots = [
  [0, 0, 0],
  [0, 0.029, -0.229],
  [0, -0.021, -0.303],
  [-0.143627, -0.11011, -0.251236],
  [0, 0.035, -0.223],
  [-0.109, 0.026, -0.391],
  [-0.109, 0.026, -0.391],
  [0.109, 0.026, -0.391],
  [0.109, 0.026, -0.391],
];
const parentJoints = [null, 0, 1, 0, 0, 1, 1, 1, 1];
const vector = (a) => new T.Vector3(...a);
export function createCalderaMaterials() {
  const materials = Array.from(
    { length: 10 },
    () =>
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.045,
        side: T.DoubleSide,
      }),
  );
  const [skin, , horn, lining, vents, , palate] = materials;
  materials[1].name = "caldera ivory";
  materials[1].roughness = 0.51;
  materials[1].metalness = 0.02;

  skin.name = "ventral wrist pad";
  skin.color.setRGB(0.033, 0.122, 0.16);
  horn.name = "basalt horn with sandstone wear";
  horn.color.setRGB(0.56, 0.53, 0.48);
  horn.roughness = 0.61;
  lining.roughness = 0.72;
  palate.roughness = 0.41;
  vents.emissive.set(0xff4108);
  palate.emissive.set(0xb32403);
  vents.emissiveIntensity = 0.025;
  palate.emissiveIntensity = 0.005;
  detailColossusTissues({ skin, horn, lining, vents, palate });
  const open = { value: 0 };
  for (const [i, title] of [
    "HF fossil hide and axial armor",
    "HF basalt skull and mandible",
    "HF guarded wrist and claws",
  ].entries()) {
    const m = materials[i + 7];
    m.name = title;
    m.roughness = i === 1 ? 0.77 : 0.86;
    m.metalness = 0.025;
  }
  return { materials, open, vents, palate };
}
export function createBermudaTitanColossus(
  parent,
  { width = 280, position, rotation } = {},
) {
  const root = new T.Group();
  root.name = "bermuda_caldera_colossus";
  root.scale.setScalar(width);
  if (position) root.position.copy(position);
  if (rotation) root.quaternion.copy(rotation);
  parent.add(root);
  const { materials, open, vents, palate } = createCalderaMaterials(),
    heat = { value: 0 },
    texture = prepareColossusSurfaces(materials.slice(7), open, heat);
  const high = sculptTitan(),
    low = sculptTitan({ distant: true }),
    near = new T.SkinnedMesh(high, materials),
    far = new T.SkinnedMesh(low, materials);
  near.name = "caldera_colossus_sculpt_near";
  far.name = "caldera_colossus_sculpt_far";
  far.visible = false;
  root.add(near, far);
  const bones = pivots.map(() => new T.Bone());
  for (let j = 0; j < bones.length; j++) {
    const parentId = parentJoints[j];
    bones[j].name = [
      "volcanic_ribcage",
      "hinged_upper_skull",
      "lower_jaw",
      "guarded_near_forepaw",
      "branchial_pump",
      "left upper lid",
      "left lower lid",
      "right upper lid",
      "right lower lid",
    ][j];
    bones[j].position.copy(vector(pivots[j]));
    if (parentId !== null) {
      bones[j].position.sub(vector(pivots[parentId]));
      bones[parentId].add(bones[j]);
    }
  }
  near.add(bones[0]);
  root.updateWorldMatrix(true, true);
  const sk = new T.Skeleton(bones);
  near.bind(sk);
  far.bind(sk, near.bindMatrix);
  for (const m of [near, far]) {
    m.boundingBox = m.geometry.boundingBox.clone().expandByScalar(0.18);
    m.boundingSphere = m.geometry.boundingSphere.clone();
    m.boundingSphere.radius += 0.18;
  }
  const transforms = pivots.map(() => new T.Matrix4());
  // 巢穴首次查询时建立碰撞网格，图鉴只需同一具可动骨架。
  let contacts;
  const contactSurface = () =>
    (contacts ??= colossusContacts(high, transforms, width));
  let guard = 1,
    yaw = 0,
    pitch = 0,
    state = {},
    clock = 0,
    revision = 0,
    gone = false;
  const skull = bones[TITAN_JOINTS.neck],
    mouth = bones[TITAN_JOINTS.jaw],
    paw = bones[TITAN_JOINTS.wrist],
    throat = bones[TITAN_JOINTS.throat];
  function matrices() {
    root.updateWorldMatrix(true, true);
    sk.update();
    for (let j = 0; j < bones.length; j++)
      transforms[j]
        .copy(near.bindMatrixInverse)
        .multiply(bones[j].matrixWorld)
        .multiply(sk.boneInverses[j])
        .multiply(near.bindMatrix);
    revision++;
  }
  function pose() {
    const awake =
      state.relicHeld && !state.sleeping && !state.entombed && !state.secured;
    const t = awake ? (state.wakeElapsed ?? 0) : 0,
      phase = awake ? state.phase : "asleep";
    const opened = smoothstep(t, 0.09, 0.64),
      rise = smoothstep(t, 0.48, 1.57),
      ease = 1 - smoothstep(t, 1.85, 2.76);
    const roar = smoothstep(t, 1.34, 1.61) * (1 - smoothstep(t, 2.07, 2.63));
    const charging = phase === "charging",
      firing = phase === "breath",
      progress = clamp(
        1 - (state.remaining ?? 0) / (state.phaseDuration || 1),
        0,
        1,
      );
    const charge = charging ? smoothstep(progress, 0, 0.93) : 0,
      recoil = firing ? Math.sin(Math.PI * progress) : 0;
    // 狂怒时颈部持续撑起，让完整喷流从护宝岩台上方掠过。
    const headX =
      0.115 * opened +
      0.29 * rise * ease +
      0.028 * charge -
      0.014 * recoil +
      0.014 * roar * Math.sin((t - 1.4) * 19) +
      pitch;
    const headY =
      yaw +
      0.064 * rise * ease * Math.sin((t - 0.7) * 3) +
      0.016 * roar * Math.sin((t - 1.4) * 11);
    // 尾段仍在齿间时保持张颚，再收拢下巴，避免闭口切断已经喷出的熔流。
    const restAge =
      phase === "cooldown" ? (state.phaseDuration ?? 0) - state.remaining : 0;
    const followThrough =
      phase === "cooldown" && state.cycles > 0
        ? 1 - smoothstep(restAge, 0.42, 1.12)
        : 0;
    const exhale = state.sleeping ? (state.sleepExhale ?? 0) : 0,
      cough = state.sleeping ? (state.sleepCough ?? 0) : 0;
    const jawAngle =
      -0.011 * exhale -
      0.045 * cough -
      0.035 * opened -
      0.55 * roar -
      0.35 * charge -
      (firing ? 0.35 + 0.024 * Math.sin(progress * 4 * Math.PI) : 0) -
      0.35 * followThrough;
    const breathing =
      awake && phase === "cooldown"
        ? 0.008 * Math.sin(clock * 2.1) * (1 - followThrough)
        : 0;
    const ring =
      0.014 * exhale +
      0.023 * cough +
      0.055 * charge +
      (firing ? 0.048 : 0) +
      0.035 * roar;
    const forearm = 0.53 * (1 - guard);
    const changed =
      skull.rotation.x !== headX + breathing ||
      skull.rotation.y !== headY ||
      mouth.rotation.x !== jawAngle - breathing ||
      paw.rotation.x !== forearm ||
      throat.scale.x !== 1 + ring;
    skull.rotation.order = "YXZ";
    skull.rotation.x = headX + breathing;
    skull.rotation.y = headY;
    mouth.rotation.x = jawAngle - breathing;
    paw.rotation.x = forearm;
    paw.position.y = pivots[3][1] + (6 / 280) * (1 - guard);
    paw.position.x = pivots[3][0] + (2.5 / 280) * (1 - guard);
    throat.scale.set(1 + ring, 1 + ring * 0.6, 1);
    const lidHeight = 0.0095 * opened;
    const lidsChanged =
      bones[5].position.y !== pivots[5][1] - pivots[1][1] + lidHeight;
    for (const j of [5, 6, 7, 8])
      bones[j].position.y =
        pivots[j][1] - pivots[1][1] + (j % 2 ? lidHeight : -lidHeight * 0.65);
    open.value = opened;
    vents.emissiveIntensity =
      0.025 + opened * 0.12 + charge * 0.79 + (firing ? 0.97 : 0) + roar * 0.42;
    heat.value = vents.emissiveIntensity;
    palate.emissiveIntensity =
      0.005 + 0.32 * cough + charge * 0.54 + (firing ? 0.69 : 0) + roar * 0.17;
    if (changed || lidsChanged) matrices();
  }
  const anchors = [
    vector([0.000262, -0.049, -0.5235]),
    vector([0.000262, -0.071, -0.515]),
  ];
  const upperGullet = vector([0, -0.02, -0.372]),
    lowerGullet = vector([0, -0.045, -0.372]);
  matrices();
  return {
    root,
    near,
    far,
    asset: { geometry: high, usedVertexIds: [...new Set(high.index.array)] },
    bones: { fixed: bones[0], paw, skull, jaw: mouth },
    skeleton: sk,
    width,
    staticContacts: [],
    get dynamicBounds() {
      return contactSurface().bounds;
    },
    get guardAmount() {
      return guard;
    },
    get poseVersion() {
      return revision;
    },
    setGuard(n) {
      guard = clamp(n, 0, 1);
      pose();
    },
    setWakeState(s) {
      state = s ?? {};
      pose();
    },
    setBreathLean(y, p) {
      yaw = clamp(y || 0, -0.17, 0.17);
      // The long mandible has to clear the right-hand shelf even at full gape.
      pitch = clamp(p || 0, -0.074, 0.12);
      pose();
    },
    getMouthPose() {
      const upper = anchors[0]
        .clone()
        .applyMatrix4(transforms[1])
        .applyMatrix4(root.matrixWorld);
      const lower = anchors[1]
        .clone()
        .applyMatrix4(transforms[2])
        .applyMatrix4(root.matrixWorld);
      const position = upper.clone().lerp(lower, 0.32);
      const direction = vector([0, -0.14, -0.99])
        .transformDirection(transforms[1])
        .transformDirection(root.matrixWorld);
      const throat = upperGullet
        .clone()
        .applyMatrix4(transforms[1])
        .lerp(lowerGullet.clone().applyMatrix4(transforms[2]), 0.47)
        .applyMatrix4(root.matrixWorld);
      // Project the deformed lip gap onto the outlet plane. Leave clearance for
      // the interlocking teeth and the closer upper lip throughout the stroke.
      const separation = upper.sub(lower);
      const gape = separation
        .addScaledVector(direction, -separation.dot(direction))
        .length();
      const aperture = {
        openWidth: width * 0.114,
        halfWidth: Math.min(width * 0.057, width * 0.025 + gape * 0.29),
        halfHeight: Math.min(width * 0.025, gape * 0.23),
      };
      return { position, direction, throat, aperture };
    },
    queryDynamicContacts(...args) {
      return contactSurface().query(...args);
    },
    prepare: texture,
    update(elapsed, { distant = false } = {}) {
      if (gone) return;
      clock = elapsed;
      near.visible = !distant;
      far.visible = distant;
      pose();
    },
    dispose() {
      if (gone) return;
      gone = true;
      texture.dispose();
      contacts?.dispose();
      sk.dispose();
      for (const m of materials) m.dispose();
      high.dispose();
      low.dispose();
      root.clear();
      root.removeFromParent();
    },
  };
}
