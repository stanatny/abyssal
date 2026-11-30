import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createEuropaRescueCrew } from "./europa_rescue_crew_hf.js";
import { acquireEuropaRescueCapsuleHull } from "./europa_rescue_capsule_hf.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addSurfaceDetail } from "./ocean_visuals.js";
import { EUROPA_CAPSULE_SCALE } from "./europa_rescue_config.js";

/** 私有材质与合批几何只由营救场景释放；人物仍遵守既有 HF 引用计数。 */
export function createRescueHardware() {
  const resources = new Set();
  const keep = (resource) => (resources.add(resource), resource);
  const material = (name, color, options = {}) => {
    const result = keep(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.58,
        metalness: 0.35,
        ...options,
      }),
    );
    result.name = name;
    if (!options.transparent) addSurfaceDetail(result, "metal", 2.5);
    return result;
  };
  const materials = {
    shell: material("rescue_pressure_ceramic", 0xc8d4d6),
    frame: material("rescue_titanium_pressure_frame", 0x364b57, {
      metalness: 0.78,
      roughness: 0.4,
    }),
    gasket: material("rescue_elastomer_gaskets", 0x10262c, {
      metalness: 0.05,
      roughness: 0.88,
    }),
    orange: material("rescue_ceramic_identification", 0xe07d36),
    bedding: material("rescue_restrained_crew_berth", 0x263d49, {
      metalness: 0,
      roughness: 0.94,
    }),
    glass: material("rescue_single_pressure_canopy", 0xb1e5ed, {
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      roughness: 0.15,
      metalness: 0.15,
      side: THREE.FrontSide,
    }),
  };
  const lamp = (name, color) =>
    material(name, color, {
      emissive: color,
      emissiveIntensity: 1.2,
      metalness: 0.1,
    });
  materials.life = lamp("rescue_crew_life_indicators", 0x70dcc3);
  materials.status = lamp("rescue_pressure_status", 0x70dcc3);
  materials.signal = lamp("rescue_navigation_signal", 0x65c4e0);
  const batches = new Map();
  const add = (
    group,
    geometry,
    mat,
    position = [0, 0, 0],
    scale = [1, 1, 1],
    rotation = [0, 0, 0],
  ) => {
    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(...scale),
    );
    geometry.applyMatrix4(transform);
    // 所有提交几何统一法线与 UV，避免不同原始图元导致合批退化。
    if (geometry.index) {
      const copy = geometry.toNonIndexed();
      geometry.dispose();
      geometry = copy;
    }
    const key = group.uuid + ":" + mat.uuid;
    if (!batches.has(key)) batches.set(key, { group, mat, parts: [] });
    batches.get(key).parts.push(geometry);
  };
  const box = (g, m, p, s, r) =>
    add(g, new THREE.BoxGeometry(1, 1, 1), m, p, s, r);
  const rod = (g, m, a, b, radius = 0.07, sides = 8) => {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      delta = to.clone().sub(from);
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      delta.length(),
      sides,
    );
    geometry.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        delta.normalize(),
      ),
    );
    add(g, geometry, m, from.add(to).multiplyScalar(0.5).toArray());
  };
  const ring = (
    g,
    m,
    p,
    radius,
    tube,
    scale = [1, 1, 1],
    rotation = [0, 0, 0],
  ) =>
    add(g, new THREE.TorusGeometry(radius, tube, 6, 40), m, p, scale, rotation);
  const flush = () => {
    for (const { group, mat, parts } of batches.values()) {
      const geometry = keep(mergeGeometries(parts, false));
      parts.forEach((part) => part.dispose());
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = mat.name;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    batches.clear();
  };
  const dispose = () => {
    for (const resource of resources) resource.dispose();
    resources.clear();
  };
  return { resources, keep, materials, add, box, rod, ring, flush, dispose };
}

/** 真实 HF 中空舱壳、独立密封观察罩和三位新航天服船员；玩法碰撞仍由原有胶囊体负责。 */
export function createEuropaCrewCapsule(hardware) {
  const { keep, materials: m, add, box, rod } = hardware;
  const root = new THREE.Group();
  root.name = "europa_sealed_crew_escape_capsule";
  root.userData.artRevision = "trellis_europa_rescue_capsule_20261128";
  const rigid = new THREE.Group();
  rigid.name = "capsule_pressure_hardware";
  root.add(rigid);
  const hull = acquireEuropaRescueCapsuleHull();
  root.add(hull.mesh);
  const fit = hull.data.worldFit;
  root.userData.hfSourceSha256 = hull.data.sourceSha256;
  root.userData.cabinFit = fit;

  // 密封罩从最终舱沿采样点连续向上收束，不借助球体与舱口的近似相交。
  const rim = fit.rim.map((p) => new THREE.Vector3(...p));
  const positions = [],
    indices = [],
    rings = 12;
  for (let j = 0; j < rings; j++) {
    const a = ((j / rings) * Math.PI) / 2,
      r = Math.cos(a),
      h = Math.sin(a);
    for (const edge of rim)
      positions.push(
        edge.x * r,
        THREE.MathUtils.lerp(edge.y + 0.012, fit.canopyPeakY, h),
        fit.canopyCenter[1] + (edge.z - fit.canopyCenter[1]) * r,
      );
  }
  for (let j = 0; j < rings - 1; j++)
    for (let i = 0; i < rim.length; i++) {
      const a = j * rim.length + i,
        b = j * rim.length + ((i + 1) % rim.length),
        c = a + rim.length,
        d = b + rim.length;
      indices.push(a, c, b, b, c, d);
    }
  const peak = positions.length / 3;
  positions.push(0, fit.canopyPeakY, fit.canopyCenter[1]);
  for (let i = 0; i < rim.length; i++)
    indices.push(
      (rings - 1) * rim.length + i,
      peak,
      (rings - 1) * rim.length + ((i + 1) % rim.length),
    );
  const glassGeometry = keep(new THREE.BufferGeometry());
  glassGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  glassGeometry.setIndex(indices);
  glassGeometry.computeVertexNormals();
  m.glass.opacity = 0.14;
  m.glass.roughness = 0.09;
  m.glass.metalness = 0.05;
  const canopy = new THREE.Mesh(glassGeometry, m.glass);
  canopy.name = "single_sealed_canopy";
  canopy.renderOrder = 2;
  root.add(canopy);
  const sealCurve = new THREE.CatmullRomCurve3(
    rim.map((p) => p.clone().add(new THREE.Vector3(0, 0.012, 0))),
    true,
    "centripetal",
  );
  add(rigid, new THREE.TubeGeometry(sealCurve, 128, 0.026, 6, true), m.gasket);
  const crew = [],
    lamps = [],
    integrityLamps = [];
  const ray = new THREE.Raycaster(),
    forward = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < fit.seats.length; i++) {
    const seat = fit.seats[i],
      x = seat.x,
      z = seat.z,
      y = seat.floorY + 0.66;
    const person = createEuropaRescueCrew(1.82);
    person.userData.setRestraintPose({ steering: i === 0 });
    person.name = `protected_europa_crew_${i + 1}`;
    person.position.set(x, y, z);
    person.rotation.x = Math.PI / 2;
    root.add(person);
    crew.push(person);
    root.updateMatrixWorld(true);
    person.traverse((n) => {
      if (n.isSkinnedMesh) n.skeleton.update();
    });
    const rounded = (name, p, s, material = m.bedding) => {
      const geo = new RoundedBoxGeometry(1, 1, 1, 1, 0.08);
      add(rigid, geo, material, p, s);
      return name;
    };
    rounded(
      "restrained_seat_cushion",
      [x, y - 0.225, z - 0.13],
      [0.59, 0.16, 0.58],
    );
    rounded("fitted_seat_back", [x, y + 0.21, z + 0.235], [0.59, 0.71, 0.11]);
    rounded("fitted_headrest", [x, y + 0.65, z + 0.235], [0.37, 0.19, 0.13]);
    box(rigid, m.frame, [x, y - 0.4875, z], [0.3, 0.365, 0.25]);
    box(rigid, m.frame, [x, seat.floorY + 0.03, z], [0.49, 0.06, 0.44]);
    box(
      rigid,
      m.frame,
      [x, seat.floorY + 0.019, z - 0.32],
      [0.46, 0.035, 0.31],
    );
    for (const side of [-1, 1]) {
      rounded(
        "seat_armrest",
        [x + side * 0.33, y + 0.12, z - 0.13],
        [0.075, 0.075, 0.38],
        m.frame,
      );
      // 安全带按最终坐姿真实皮肤采样，仅在创建时求交，不逐帧追踪昂贵射线。
      const belt = [];
      for (const [height, width] of [
        [0.6, 0.145],
        [0.43, 0.125],
        [0.22, 0.1],
        [0.015, 0.07],
      ]) {
        ray.set(
          new THREE.Vector3(x + side * width, y + height, z - 1.4),
          forward,
        );
        const hit = ray.intersectObject(person, true)[0];
        if (!hit)
          throw Error("Rescue restraint must touch actual posed crew skin");
        belt.push(hit.point.clone().add(new THREE.Vector3(0, 0, -0.014)));
      }
      add(
        rigid,
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(belt),
          12,
          0.017,
          5,
          false,
        ),
        m.orange,
      );
    }
    box(rigid, m.orange, [x, y + 0.015, z - 0.18], [0.12, 0.07, 0.045]);
    const life = new THREE.Mesh(
      keep(new THREE.SphereGeometry(0.048, 10, 6)),
      m.life,
    );
    life.name = `protected_crew_life_sign_${i + 1}`;
    life.position.set(x + 0.36, y + 0.18, z + 0.11);
    root.add(life);
    lamps.push(life);
  }
  const pilot = fit.seats[0],
    pilotY = pilot.floorY + 0.66;
  roundedConsole(rigid, hardware, [0, pilotY + 0.18, pilot.z - 0.5]);
  for (let i = 0; i < 5; i++) {
    const mat = keep(m.status.clone());
    mat.name = `capsule_integrity_${i + 1}`;
    const lamp = new THREE.Mesh(
      keep(new THREE.SphereGeometry(0.052, 10, 6)),
      mat,
    );
    lamp.name = `capsule_integrity_segment_${i + 1}`;
    lamp.position.set(-0.3 + i * 0.15, 0.2, -2.1);
    root.add(lamp);
    integrityLamps.push(lamp);
  }
  // 前灯从真实 HF 舱首外壳取接触点，灯罩与镜片合并到已有刚性材质批次。
  hull.mesh.updateWorldMatrix(true, false);
  const lampRay = new THREE.Raycaster(),
    headlamps = [];
  for (const sign of [-1, 1]) {
    lampRay.set(
      new THREE.Vector3(sign * 0.64, -0.28, -5),
      new THREE.Vector3(0, 0, 1),
    );
    const hit = lampRay.intersectObject(hull.mesh, false)[0];
    if (!hit) throw new Error("Rescue headlamp has no real hull support");
    const point = hit.point.clone();
    point.z -= 0.04;
    headlamps.push(point);
    add(
      rigid,
      new THREE.TorusGeometry(0.16, 0.035, 6, 16),
      m.frame,
      point.toArray(),
    );
    add(
      rigid,
      new THREE.CircleGeometry(0.132, 16),
      m.signal,
      point
        .clone()
        .add(new THREE.Vector3(0, 0, -0.012))
        .toArray(),
      [1, 1, 1],
      [0, Math.PI, 0],
    );
  }
  root.userData.headlamps = headlamps.map((p) => p.toArray());
  const thrusters = [];
  for (const side of [-1, 1]) {
    const glow = new THREE.Mesh(
      keep(new THREE.CircleGeometry(0.11, 16)),
      m.signal,
    );
    glow.name = "capsule_bounded_thruster_core";
    glow.position.set(side * 1.34, 0.43, 2.55);
    root.add(glow);
    thrusters.push(glow);
  }
  const update = (
    state,
    time,
    reducedMotion = false,
    motion = { thrust: 0 },
  ) => {
    const alive = state.phase !== "failed",
      signal = alive ? (state.integrity > 40 ? 0x70dcc3 : 0xe6a156) : 0xd75648;
    m.status.color.setHex(signal);
    m.status.emissive.setHex(signal);
    for (let i = 0; i < integrityLamps.length; i++) {
      const lit = alive && state.integrity > i * 20,
        color = lit ? signal : 0x182d34;
      integrityLamps[i].material.color.setHex(color);
      integrityLamps[i].material.emissive.setHex(color);
      integrityLamps[i].material.emissiveIntensity = lit ? 1.2 : 0.03;
    }
    m.life.color.setHex(alive ? 0x70dcc3 : 0x7b3a35);
    m.life.emissive.copy(m.life.color);
    m.life.emissiveIntensity = alive
      ? 0.9 + (reducedMotion ? 0 : 0.16 * Math.sin(time * 2.1))
      : 0.1;
    thrusters.forEach(
      (t) => (t.visible = state.phase === "escort" && motion.thrust > 0),
    );
    crew.forEach((p, i) =>
      p.userData.animateBreathing?.(time, alive, reducedMotion, i * 1.7),
    );
  };
  const prepareMaterials = () =>
    Promise.all([
      hull.prepare(),
      ...crew.map((p) => p.userData.prepareMaterials()),
    ]).then((results) => results.every(Boolean));
  // 先在原资产坐标中完成皮肤/约束/灯口拟合，再将完整成品统一放大。
  root.scale.setScalar(EUROPA_CAPSULE_SCALE);
  let disposed = false;
  return {
    root,
    crew,
    lamps,
    headlamps,
    update,
    prepareMaterials,
    dispose() {
      if (disposed) return;
      disposed = true;
      crew.forEach((p) => p.userData.dispose());
      hull.release();
    },
  };
}

/** 仪表板与驾驶员处于同一封闭舱内；微小显示和手柄不另增动态光源。 */
function roundedConsole(group, hardware, position) {
  const { add, box, rod, materials: m } = hardware;
  add(
    group,
    new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
    m.frame,
    position,
    [0.76, 0.12, 0.3],
  );
  box(
    group,
    m.signal,
    [position[0] - 0.17, position[1] + 0.067, position[2]],
    [0.24, 0.012, 0.16],
  );
  box(
    group,
    m.life,
    [position[0] + 0.15, position[1] + 0.067, position[2]],
    [0.2, 0.012, 0.16],
  );
  for (const side of [-1, 1])
    rod(
      group,
      m.gasket,
      [side * 0.226, position[1], position[2] + 0.12],
      [side * 0.226, position[1] + 0.037, position[2] + 0.279],
      0.023,
    );
}
