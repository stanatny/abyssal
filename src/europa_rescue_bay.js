import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { acquireEuropaSceneryAsset } from "./europa_scenery_asset.js";

/** 营救舱周围是连续的船载维护工位；所有尺寸使用救生舱世界米制坐标，不重复放大三倍。 */
export function buildEuropaRescueBay({
  ocean,
  root: parent,
  hardware,
  sites,
  dockQuaternion,
}) {
  if (
    !ocean?.researchWreck?.root ||
    !parent ||
    !hardware ||
    !sites?.capsuleDock ||
    !dockQuaternion
  )
    throw Error(
      "Rescue bay requires the actual fitted wreck and capsule frame",
    );
  const { materials: m, keep, add, rod } = hardware;
  const ring = (
    group,
    material,
    position,
    radius,
    tube,
    scale = [1, 1, 1],
    rotation = [0, 0, 0],
  ) =>
    add(
      group,
      new THREE.TorusGeometry(radius, tube, 5, 24),
      material,
      position,
      scale,
      rotation,
    );
  const frame = new THREE.Matrix4().compose(
    sites.capsuleDock,
    dockQuaternion,
    new THREE.Vector3(1, 1, 1),
  );
  parent.updateWorldMatrix(true, false);
  const root = new THREE.Group();
  root.name = "europa_shipboard_rescue_bay";
  root.matrixAutoUpdate = false;
  root.matrix.copy(parent.matrixWorld).invert().multiply(frame);
  parent.add(root);
  const world = (p) => new THREE.Vector3(...p).applyMatrix4(frame);
  const wreck = ocean.researchWreck.root;
  wreck.updateWorldMatrix(true, false);
  const deckWorld = wreck.localToWorld(new THREE.Vector3(-18, 0.625, 14.4));
  const deck = new THREE.Vector3()
    .copy(deckWorld)
    .applyMatrix4(frame.clone().invert()).y;
  const supports = [],
    colliders = [],
    fixtures = [];
  let activeFixture;
  const fixture = (id, build, solid = true) => {
    activeFixture = { id, solid, colliderIds: [] };
    fixtures.push(activeFixture);
    build();
    activeFixture = null;
  };
  const contact = (shape) => {
    const id = `rescue_bay_${colliders.length}_${activeFixture?.id || "structure"}`;
    colliders.push({ ...shape, id });
    activeFixture?.colliderIds.push(id);
  };
  const box = (
    position,
    size,
    material = m.frame,
    solid = true,
    rotation = [0, 0, 0],
  ) => {
    add(
      root,
      Math.min(...size) < 0.34
        ? new THREE.BoxGeometry(1, 1, 1)
        : new RoundedBoxGeometry(1, 1, 1, 1, 0.025),
      material,
      position,
      size,
      rotation,
    );
    if (solid) {
      const p = world(position),
        q = dockQuaternion
          .clone()
          .multiply(
            new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
          );
      contact({
        type: "box",
        x: p.x,
        y: p.y,
        z: p.z,
        halfSize: new THREE.Vector3(...size).multiplyScalar(0.5),
        rotation: q,
      });
    }
  };
  const pipe = (a, b, radius, material = m.frame, solid = true) => {
    rod(root, material, a, b, radius, 10);
    for (const p of [a, b])
      add(
        root,
        new THREE.SphereGeometry(
          radius,
          radius > 0.2 ? 10 : 8,
          radius > 0.2 ? 6 : 4,
        ),
        material,
        p,
      );
    if (solid) contact({ type: "capsule", a: world(a), b: world(b), radius });
  };
  const foot = (x, z, top, width = 0.22) => {
    supports.push(world([x, deck, z]));
    box([x, deck + 0.08, z], [0.65, 0.16, 0.65], m.shell);
    box([x, (deck + top) / 2, z], [width, top - deck, width], m.frame);
  };
  const platform = -2.1;

  fixture("rescue_pressure_service_wall", () => {
    // 三块带真实板缝、锁条和承压边框的后隔板与原来的隔门形成一个维护框架。
    for (const x of [-4.25, 0, 4.25]) {
      box([x, deck + 5.1, 7.1], [4.15, 9.85, 0.18], m.shell);
      for (const sign of [-1, 1])
        box([x + sign * 1.96, deck + 5.1, 6.94], [0.11, 9.45, 0.16], m.frame);
      for (const y of [deck + 0.45, deck + 5.1, deck + 9.7])
        box([x, y, 6.93], [3.9, 0.11, 0.18], m.frame);
    }
    for (const x of [-6.45, 6.45]) foot(x, 7.1, deck + 10.3, 0.3);
    box([0, deck + 10.2, 7.1], [13.2, 0.32, 0.42], m.frame);
    box([0, deck + 0.22, 7.1], [13.2, 0.44, 0.5], m.frame);
    for (const x of [-1.5, 1.5]) {
      ring(root, m.orange, [x, deck + 8.3, 6.9], 0.34, 0.045);
      box([x, deck + 8.3, 6.84], [0.14, 0.42, 0.12], m.frame);
    }
  });

  fixture("rescue_side_maintenance_walks", () => {
    for (const sign of [-1, 1]) {
      const x = sign * 6.1;
      box([x, platform - 0.11, 1.5], [3.2, 0.22, 8], m.frame);
      for (const edge of [-1, 1])
        for (const z of [-2.2, 5.2])
          foot(x + edge * 1.3, z, platform - 0.22, 0.19);
      for (const z of [-2.2, 1.5, 5.2]) {
        pipe(
          [sign * 7.6, platform, z],
          [sign * 7.6, platform + 1.05, z],
          0.055,
        );
      }
      pipe(
        [sign * 7.6, platform + 1.05, -2.2],
        [sign * 7.6, platform + 1.05, 5.2],
        0.055,
      );
      // 内沿低踢脚边保护工具，舱体四周与离港转向保留完整的空心净空。
      box([sign * 4.55, platform + 0.1, 1.5], [0.12, 0.2, 8], m.orange);
      for (let i = 0; i < 20; i++) {
        const top = deck + ((platform - deck) * (i + 1)) / 20,
          z = -8.5 + (i + 0.5) * 0.3;
        box([x, (deck + top) / 2, z], [1.8, top - deck, 0.3], m.frame);
        box([x, top + 0.006, z - 0.12], [1.68, 0.012, 0.035], m.orange, false);
      }
      pipe(
        [sign * 7.15, deck + 1, -8.5],
        [sign * 7.15, platform + 1, -2.5],
        0.06,
      );
      // 维护平台通过甲板横梁与原有四脚托架连接，不增加穿越艇体的横杆。
      box([sign * 3.7, deck + 0.23, 1.7], [4.9, 0.24, 0.3], m.frame);
    }
  });

  fixture("rescue_life_support_manifold", () => {
    const side = -4.7,
      z = 6.4;
    box([side, deck + 0.3, z], [3.2, 0.6, 1.7], m.frame);
    for (const offset of [-0.95, 0, 0.95]) {
      const x = side + offset;
      pipe([x, deck + 1.0, z], [x, deck + 4.3, z], 0.32, m.shell);
      for (const y of [deck + 1.4, deck + 3.9])
        ring(
          root,
          m.orange,
          [x, y, z],
          0.35,
          0.045,
          [1, 1, 1],
          [Math.PI / 2, 0, 0],
        );
      pipe([x, deck + 4.6, z], [x, deck + 5.2, z], 0.08, m.frame);
    }
    pipe(
      [side - 1.2, deck + 5.2, z],
      [side + 1.2, deck + 5.2, z],
      0.09,
      m.frame,
    );
    box([side, deck + 5.6, z], [1.6, 0.6, 0.35], m.frame);
    for (const x of [side - 0.44, side + 0.44]) {
      ring(root, m.shell, [x, deck + 5.65, z - 0.22], 0.19, 0.035);
      box(
        [x, deck + 5.65, z - 0.26],
        [0.045, 0.2, 0.035],
        m.orange,
        false,
        [0, 0, -0.5],
      );
    }
  });

  fixture("rescue_emergency_supply_rack", () => {
    const x = 5.6,
      z = 6.35;
    for (const side of [-1, 1]) foot(x + side * 1.15, z, platform + 3.1, 0.13);
    for (const y of [platform, platform + 1.25, platform + 2.5]) {
      box([x, y, z], [2.6, 0.12, 1.1], m.frame);
      box([x, y + 0.49, z], [2.18, 0.84, 0.83], m.shell);
      box([x, y + 0.49, z - 0.445], [1.84, 0.07, 0.04], m.orange, false);
      box([x, y + 0.49, z - 0.445], [0.07, 0.58, 0.04], m.orange, false);
      for (const sign of [-1, 1])
        pipe(
          [x + sign * 0.84, y + 0.39, z - 0.46],
          [x + sign * 0.84, y + 0.64, z - 0.46],
          0.035,
          m.gasket,
          false,
        );
    }
    box([x, platform + 3.1, z], [2.6, 0.14, 1.1], m.frame);
  });

  fixture("rescue_fixed_pressure_plumbing", () => {
    // 管线只连固定歧管与托架服务接头；舱体离开时不拖着仍然接上的软管。
    const path = [
      [-3.9, deck + 5.2, 6.4],
      [-3.4, deck + 4.3, 6.3],
      [-3.4, deck + 1.2, 5.7],
      [-2.5, deck + 0.6, 3.5],
      [-1.4, deck + 0.6, 1.7],
    ];
    const curve = new THREE.CatmullRomCurve3(
      path.map((p) => new THREE.Vector3(...p)),
    );
    add(root, new THREE.TubeGeometry(curve, 24, 0.07, 6, false), m.gasket);
    const samples = curve.getPoints(8);
    for (let i = 1; i < samples.length; i++)
      contact({
        type: "capsule",
        a: world(samples[i - 1].toArray()),
        b: world(samples[i].toArray()),
        radius: 0.085,
      });
    pipe([4.7, deck + 0.6, 6.4], [1.4, deck + 0.6, 1.7], 0.065, m.frame);
    for (const sign of [-1, 1]) {
      box([sign * 1.4, deck + 0.65, 1.7], [0.34, 0.24, 0.34], m.frame);
      ring(
        root,
        m.orange,
        [sign * 1.4, deck + 0.8, 1.7],
        0.15,
        0.025,
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
      );
    }
  });

  fixture(
    "rescue_loading_safety_markings",
    () => {
      // 船甲板上的薄涂装无独立实体；抬离原板面数厘米避免共面闪烁。
      for (const sign of [-1, 1]) {
        box(
          [sign * 8.1, deck + 0.025, 0.7],
          [0.13, 0.012, 18],
          m.orange,
          false,
        );
        box(
          [sign * 3.9, deck + 0.026, -3.2],
          [0.11, 0.012, 8.5],
          m.shell,
          false,
        );
        for (let i = 0; i < 7; i++)
          box(
            [sign * (4.4 + i * 0.5), deck + 0.027, 8.2],
            [0.11, 0.012, 0.75],
            m.orange,
            false,
            [0, -sign * 0.6, 0],
          );
        for (let i = 0; i < 4; i++)
          box(
            [sign * 0.65, deck + 0.028, -3.8 - i * 1.05],
            [0.12, 0.012, 1.1],
            m.shell,
            false,
            [0, sign * 0.6, 0],
          );
      }
      box([0, deck + 0.027, 8.65], [16.2, 0.012, 0.12], m.orange, false);
    },
    false,
  );

  const shared = acquireEuropaSceneryAsset("console");
  let disposed = false;
  const desk = new THREE.Mesh(shared.geometry, shared.material);
  desk.name = "shared_hf_rescue_diagnostic_desk";
  desk.userData.sharedEuropaScenery = true;
  desk.userData.acceptedSource = "europa_lab_console_hf_mesh.json";
  desk.rotation.y = Math.PI / 2;
  desk.scale.setScalar(3);
  desk.position.set(
    -6.1,
    platform - shared.geometry.boundingBox.min.y * 3,
    0.7,
  );
  root.add(desk);
  desk.updateMatrix();
  const deskBounds = shared.geometry.boundingBox
      .clone()
      .applyMatrix4(desk.matrix),
    deskCenter = deskBounds.getCenter(new THREE.Vector3()),
    deskSize = deskBounds.getSize(new THREE.Vector3());
  fixture("shared_hf_rescue_diagnostic_desk", () => {
    const p = world(deskCenter.toArray());
    contact({
      type: "box",
      x: p.x,
      y: p.y,
      z: p.z,
      halfSize: deskSize.multiplyScalar(0.5),
      rotation: dockQuaternion.clone(),
    });
  });
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    shared.release();
    root.removeFromParent();
  };
  keep({ dispose });
  root.userData.revision = "shipboard_rescue_bay_20261128";
  root.userData.supports = supports;
  root.userData.propIds = fixtures.map((f) => f.id);
  root.userData.acceptedHFSource = "europa_lab_console_hf_mesh.json";
  const stats = () => {
    let triangles = 0,
      draws = 0,
      pointLights = 0;
    root.traverse((node) => {
      if (node.isPointLight) pointLights++;
      if (node.isMesh) {
        draws++;
        triangles +=
          ((node.geometry.index?.count ||
            node.geometry.attributes.position.count) /
            3) *
          (node.isInstancedMesh ? node.count : 1);
      }
    });
    return { triangles, draws, pointLights, colliders: colliders.length };
  };
  return {
    root,
    colliders,
    supports,
    fixtures,
    prepareMaterials: shared.prepare,
    dispose,
    release: dispose,
    stats,
  };
}
