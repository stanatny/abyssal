import * as THREE from "three";
import {
  createRescueHardware,
  createEuropaCrewCapsule,
} from "./europa_rescue_capsule.js";

import { buildEuropaRescueBay } from "./europa_rescue_bay.js";
import { createEuropaRescueFeedback } from "./europa_rescue_feedback.js";
import { buildEuropaRescueReception } from "./europa_rescue_reception.js";
import { EUROPA_SPECIES } from "./europa_species.js";
import {
  EUROPA_CAPSULE_SCALE,
  EUROPA_ESCORT_BODY,
} from "./europa_rescue_config.js";

const LOCAL_ESCAPE_ROUTE = Object.freeze([
  [-18, 2.8, 14.4],
  [-10, 8, 14.4],
  [0, 21, 15],
  [12, 21, 7.4],
  [12, 21, -2.6],
  [0, 21, -10.8],
  [7, 19, -9],
  [19, 18, -7.5],
  [35, 18, -7.5],
  [51, 18, -7.5],
]);
const DEFAULT_STATE = {
  phase: "idle",
  integrity: 100,
  remaining: 120,
  clock: 0,
  repairUsed: 0,
  hitProtectionRemaining: 0,
};

/** 固定世界点只取自最终斜置船体；主循环拥有任务状态和胶囊的真实运动。 */
export function createEuropaRescueScene(ocean, { parent = ocean.root } = {}) {
  if (!ocean.researchWreck?.root || typeof ocean.heightAt !== "function")
    throw new Error(
      "Europa rescue requires the fitted research wreck and real terrain",
    );
  const wreck = ocean.researchWreck.root;
  wreck.updateWorldMatrix(true, false);
  const point = (local) => wreck.localToWorld(new THREE.Vector3(...local));
  const route = LOCAL_ESCAPE_ROUTE.map(point);
  const departureRoute = route.map((p) => p.clone());
  const side = route.at(-1);
  const terrainSite = (dx, dz) => {
    const p = side.clone().add(new THREE.Vector3(dx, 0, dz));
    p.y = ocean.heightAt(p.x, p.z) + 18;
    return p;
  };
  const sites = {
    beacon: point([0, 21, -98.4]),
    boarding: route[1].clone(),
    capsuleDock: route[0].clone(),
    rally: side.clone(),
    refuge: terrainSite(50, -50),
    rendezvous: new THREE.Vector3(220, ocean.heightAt(220, -1190) + 18, -1190),
    releaseConsole: point([-10, 8, 9.466666666666667]),
  };
  const evacuationRoute = [
    sites.rally.clone(),
    new THREE.Vector3(95, -770, -976),
    new THREE.Vector3(110, -850, -992),
    new THREE.Vector3(119, -930, -1002),
    sites.refuge.clone(),
    new THREE.Vector3(140, -1040, -1065),
    new THREE.Vector3(165, -1135, -1145),
    new THREE.Vector3(sites.rendezvous.x + 75, sites.rendezvous.y + 60, -1145),
    new THREE.Vector3(sites.rendezvous.x + 75, sites.rendezvous.y, -1190),
    sites.rendezvous.clone(),
  ];
  // 船内十个点原样保留；完整旧 API 的外部后缀也采用同一条新固定航路，避免直线撞进接应站。
  route.push(...evacuationRoute.slice(1).map((p) => p.clone()));
  const encounterSites = [
    {
      id: "rift_intercept",
      kind: "rift_reaver",
      populationIndex: 2,
      routeIndex: 2,
      prepareIndex: 0,
      position: evacuationRoute[2].clone(),
      approachRoute: [
        new THREE.Vector3(-266.536766664745, -842.4, -1019.0524164909923),
        new THREE.Vector3(-160, -810, -1085),
        new THREE.Vector3(30, -835, -1090),
        evacuationRoute[2].clone(),
      ],
    },
    {
      id: "void_intercept",
      kind: "void_siphon",
      populationIndex: 0,
      routeIndex: 6,
      prepareIndex: 4,
      position: evacuationRoute[6].clone(),
      approachRoute: [
        new THREE.Vector3(88, -1170.4, -1269),
        new THREE.Vector3(120, -1165, -1230),
        evacuationRoute[6].clone(),
      ],
    },
  ];
  for (const site of encounterSites)
    site.retreatRoute = site.approachRoute
      .slice(0, -1)
      .reverse()
      .map((p) => p.clone());
  const adultRoute = route.slice(1).map((p) => p.clone());
  const dockQuaternion = wreck
    .getWorldQuaternion(new THREE.Quaternion())
    .multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        -Math.PI / 2,
      ),
    );
  const root = new THREE.Group();
  root.name = "europa_crew_rescue_presentation";
  parent.add(root);
  // 场景采用世界坐标建模；父节点可能另有变换，保持站点合同的世界坐标意义。
  parent.updateWorldMatrix(true, false);
  root.matrixAutoUpdate = false;
  root.matrix.copy(parent.matrixWorld).invert();
  const hardware = createRescueHardware(),
    { materials: m, keep, add, box, rod, ring } = hardware;
  const capsule = createEuropaCrewCapsule(hardware),
    capsuleGroup = capsule.root;
  root.add(capsuleGroup);
  const colliders = [];
  const makeGroup = (name, position, quaternion) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(position);
    if (quaternion) g.quaternion.copy(quaternion);
    root.add(g);
    return g;
  };
  const cradle = makeGroup(
    "crew_pressure_berth_and_release",
    sites.capsuleDock,
    dockQuaternion,
  );
  const size = EUROPA_CAPSULE_SCALE,
    up = new THREE.Vector3(0, 1, 0),
    deckY = point([-18, 0.625, 14.4])
      .sub(sites.capsuleDock)
      .applyQuaternion(dockQuaternion.clone().invert()).y;
  // 支座在最终放大后的真实舱壳上取样；地脚仍落在原船地板，不把整座支架缩放进地板。
  capsuleGroup.updateWorldMatrix(true, true);
  const hull = capsuleGroup.getObjectByName(
      "trellis_complete_hollow_rescue_hull",
    ),
    hullRay = new THREE.Raycaster(),
    normalMatrix = new THREE.Matrix3().getNormalMatrix(hull.matrixWorld),
    berthContacts = [],
    berthFeet = [];
  const hullContact = (origin, direction) => {
    hullRay.set(
      new THREE.Vector3(...origin).multiplyScalar(size),
      new THREE.Vector3(...direction),
    );
    const hit = hullRay.intersectObject(hull, false)[0];
    if (!hit) throw new Error("Enlarged rescue berth has no real hull contact");
    return {
      point: hit.point.clone(),
      normal: hit.face.normal.clone().applyMatrix3(normalMatrix).normalize(),
    };
  };
  for (const x of [-1.2, 1.2])
    for (const z of [-1.7, 1.7]) {
      const hit = hullContact([x, -10, z], [0, 1, 0]),
        radius = 0.16 * size,
        pad = hit.point.clone().addScaledVector(hit.normal, radius),
        foot = new THREE.Vector3(pad.x, deckY, pad.z),
        top = pad.clone().addScaledVector(up, -radius * 0.6),
        bottom = foot.clone().addScaledVector(up, 0.12 * size);
      add(
        cradle,
        new THREE.SphereGeometry(radius, 10, 6).applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(
            up,
            hit.normal.clone().negate(),
          ),
        ),
        m.gasket,
        pad.toArray(),
      );
      box(
        cradle,
        m.shell,
        [foot.x, deckY + 0.06 * size, foot.z],
        [0.7 * size, 0.12 * size, 0.66 * size],
      );
      rod(cradle, m.frame, bottom.toArray(), top.toArray(), 0.12 * size);
      rod(
        cradle,
        m.frame,
        [foot.x * 0.65, deckY + 0.12 * size, foot.z],
        top.toArray(),
        0.08 * size,
      );
      box(
        cradle,
        m.orange,
        [foot.x, (bottom.y + top.y) / 2, foot.z],
        [0.28 * size, 0.16 * size, 0.28 * size],
      );
      berthFeet.push(foot);
      berthContacts.push({
        kind: "bottom",
        point: hit.point,
        normal: hit.normal,
        pad,
        radius,
      });
    }
  for (const z of [-1.7, 1.7])
    rod(
      cradle,
      m.frame,
      [-1.35 * size, deckY + 0.35, z * size],
      [1.35 * size, deckY + 0.35, z * size],
      0.12 * size,
    );
  cradle.userData.deckFeet = berthFeet;
  cradle.userData.hullContacts = berthContacts;
  // 压力门来自真实三段受力构件；裂缝与脱锁分阶段发生，胶囊上视窗仍持续密闭。
  const door = makeGroup(
    "crew_breach_pressure_shutter",
    sites.capsuleDock,
    dockQuaternion,
  );
  const doorTop = 1.45 * size,
    doorHeight = doorTop - deckY,
    doorCenter = (doorTop + deckY) / 2,
    leafHeight = doorHeight - 0.2;
  ring(door, m.frame, [0, doorCenter, 3.48 * size], 1, 0.06, [
    (2.72 * size) / 1.06,
    doorHeight / 2 / 1.06,
    1,
  ]);
  ring(door, m.orange, [0, doorCenter, 3.55 * size], 1, 0.025, [
    (2.52 * size) / 1.025,
    (doorHeight - 0.25) / 2 / 1.025,
    1,
  ]);
  for (const sign of [-1, 1])
    box(
      door,
      m.frame,
      [sign * 2.55 * size, doorCenter, 3.45 * size],
      [0.24 * size, doorHeight, 0.3 * size],
    );
  box(
    door,
    m.frame,
    [0, deckY + 0.09 * size, 3.45 * size],
    [5.5 * size, 0.18 * size, 0.9 * size],
  );
  const sealLeaves = [];
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Group();
    leaf.name = `pressure_shutter_stage_${i + 1}`;
    leaf.position.set((i - 1) * 1.55 * size, doorCenter, 3.5 * size);
    door.add(leaf);
    box(leaf, m.shell, [0, 0, 0], [1.47 * size, leafHeight, 0.18 * size]);
    for (const fraction of [-0.39, -0.13, 0.13, 0.39]) {
      const y = fraction * leafHeight;
      box(
        leaf,
        m.frame,
        [0, y, -0.13 * size],
        [1.35 * size, 0.14 * size, 0.14 * size],
      );
      add(
        leaf,
        new THREE.CylinderGeometry(0.09 * size, 0.09 * size, 0.065 * size, 6),
        m.orange,
        [0, y, -0.23 * size],
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
      );
    }
    box(
      leaf,
      m.gasket,
      [0, 0, -0.15 * size],
      [0.07 * size, leafHeight * 0.87, 0.05 * size],
    );
    sealLeaves.push(leaf);
  }
  const breachLampMaterial = keep(m.status.clone());
  breachLampMaterial.name = "crew_room_breach_warning";
  const breachWarning = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(0.17 * size, 0.17 * size, 1.2 * size, 12)),
    breachLampMaterial,
  );
  breachWarning.name = "crew_room_breach_indicator";
  breachWarning.position.set(0, 2.25 * size, 3.35 * size);
  door.add(breachWarning);
  const clamps = [];
  for (const z of [-1.65, 0, 1.65])
    for (const sign of [-1, 1]) {
      const hit = hullContact([sign * 10, -0.2, z], [-sign, 0, 0]),
        axisX = hit.normal.clone().multiplyScalar(sign),
        axisY = up.clone().addScaledVector(axisX, -up.dot(axisX)).normalize(),
        axisZ = new THREE.Vector3().crossVectors(axisX, axisY),
        mount = new THREE.Group();
      mount.name = "capsule_fitted_release_mount";
      mount.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(axisX, axisY, axisZ),
      );
      mount.position
        .copy(hit.point)
        .addScaledVector(hit.normal, 0.36 * size)
        .addScaledVector(axisY, -0.36 * size);
      cradle.add(mount);
      const clamp = new THREE.Group();
      clamp.name = "crew_capsule_release_lug";
      mount.add(clamp);
      box(
        clamp,
        m.orange,
        [0, 0.18 * size, 0],
        [0.15 * size, 0.5 * size, 0.22 * size],
      );
      box(
        clamp,
        m.frame,
        [-sign * 0.12 * size, 0.36 * size, 0],
        [0.27 * size, 0.12 * size, 0.22 * size],
      );
      add(clamp, new THREE.SphereGeometry(0.12 * size, 10, 6), m.gasket, [
        -sign * 0.24 * size,
        0.36 * size,
        0,
      ]);
      const foot = new THREE.Vector3(mount.position.x, deckY, mount.position.z);
      box(
        cradle,
        m.shell,
        [foot.x, deckY + 0.06 * size, foot.z],
        [0.5 * size, 0.12 * size, 0.5 * size],
      );
      rod(
        cradle,
        m.frame,
        [foot.x, deckY + 0.12 * size, foot.z],
        mount.position.toArray(),
        0.1 * size,
      );
      berthFeet.push(foot);
      berthContacts.push({
        kind: "side",
        point: hit.point,
        normal: hit.normal,
        mount,
        radius: 0.12 * size,
      });
      clamps.push({ group: clamp, sign });
    }
  const console = makeGroup(
    "crew_capsule_physical_release_console",
    sites.releaseConsole,
    wreck.getWorldQuaternion(new THREE.Quaternion()),
  );
  // 控制台采用船舱服务立柱，底板真实接触局部 Y=.625 的地板；操作面在成年鼻尖可达的外侧。
  const consoleFoot = -(8 - 0.625) * 3;
  box(
    console,
    m.frame,
    [0, consoleFoot / 2, -0.75],
    [0.45, -consoleFoot, 0.45],
  );
  box(console, m.shell, [0, consoleFoot + 0.12, -0.75], [3.0, 0.24, 2.6]);
  for (const sign of [-1, 1])
    rod(
      console,
      m.frame,
      [sign * 1.3, consoleFoot + 0.25, -0.75],
      [0, -2, -0.75],
      0.1,
    );
  for (let y = -2; y > consoleFoot; y -= 0.85)
    rod(console, m.frame, [-0.55, y, -1.15], [0.55, y, -1.15], 0.045);
  rod(
    console,
    m.frame,
    [-0.55, -1.2, -1.15],
    [-0.55, consoleFoot, -1.15],
    0.045,
  );
  rod(console, m.frame, [0.55, -1.2, -1.15], [0.55, consoleFoot, -1.15], 0.045);
  box(console, m.shell, [0, -0.2, -0.6], [1.9, 1.3, 0.9], [-0.12, 0, 0]);
  box(console, m.status, [0, 0, -0.09], [1.25, 0.18, 0.06]);
  box(console, m.orange, [0, -0.36, -0.08], [0.5, 0.12, 0.08]);
  // 密闭电缆沿服务柱落地再去往释放锁，不跨过主通路或胶囊出发线。
  const cable = new THREE.Group();
  cable.name = "rescue_console_berth_control_cable";
  root.add(cable);
  const cableA = point([-10, 0.72, 8.65]),
    cableB = point([-18, 0.72, 8.65]),
    cableC = point([-18, 0.72, 14.4]);
  rod(cable, m.gasket, cableA.toArray(), cableB.toArray(), 0.07);
  rod(cable, m.gasket, cableB.toArray(), cableC.toArray(), 0.07);
  const consoleColliderPosition = sites.releaseConsole
    .clone()
    .add(
      new THREE.Vector3(0, consoleFoot / 2, -0.75).applyQuaternion(
        wreck.getWorldQuaternion(new THREE.Quaternion()),
      ),
    );
  colliders.push({
    type: "box",
    x: consoleColliderPosition.x,
    y: consoleColliderPosition.y,
    z: consoleColliderPosition.z,
    halfSize: { x: 0.28, y: -consoleFoot / 2, z: 0.28 },
    rotation: wreck.getWorldQuaternion(new THREE.Quaternion()),
    tag: "crew_release_console_support",
  });
  const marker = (name, site, { repair = false, signal = true } = {}) => {
    const ground = ocean.heightAt(site.x, site.z);
    const g = makeGroup(name, new THREE.Vector3(site.x, ground, site.z));
    const poleX = repair ? -15 : 15,
      poleZ = 6;
    const supports = [];
    for (const x of [-1.8, 1.8])
      for (const z of [-1.8, 1.8])
        supports.push({
          x,
          z,
          y: ocean.heightAt(site.x + poleX + x, site.z + poleZ + z) - ground,
        });
    const baseY = Math.max(...supports.map((p) => p.y)) + 0.2;
    // 到达圈是水中的导航显示，实体桅杆从实际海床连续支撑到显示器。
    box(g, m.frame, [poleX, baseY, poleZ], [5, 0.4, 5]);
    for (const support of supports) {
      box(
        g,
        m.frame,
        [poleX + support.x, (support.y + baseY) / 2, poleZ + support.z],
        [0.24, baseY - support.y + 0.08, 0.24],
      );
    }
    rod(g, m.frame, [poleX, baseY + 0.2, poleZ], [poleX, 20, poleZ], 0.2, 10);
    for (let i = 1; i < 6; i++)
      box(g, m.orange, [poleX, i * 3, poleZ], [0.48, 0.16, 0.48]);
    ring(g, m.frame, [poleX, 19, poleZ], 1.65, 0.12);
    ring(
      g,
      signal ? m.signal : m.status,
      [poleX, 19, poleZ - 0.1],
      1.35,
      0.065,
    );
    if (repair) {
      box(g, m.shell, [poleX, 2, poleZ], [3, 3.2, 2.2]);
      box(g, m.orange, [poleX, 2, poleZ - 1.15], [2.7, 0.2, 0.12]);
      box(g, m.orange, [poleX, 2, poleZ - 1.15], [0.2, 2.7, 0.12]);
      // 两条绕盘修理软管与接头均挂在箱体，不伸入成年通路。
      for (const side of [-1, 1]) {
        ring(g, m.gasket, [poleX + side * 0.8, 1.5, poleZ - 1.2], 0.55, 0.055);
        rod(
          g,
          m.frame,
          [poleX + side * 0.8, 1.0, poleZ - 1.23],
          [poleX + side * 0.8, 0.65, poleZ - 1.23],
          0.07,
        );
      }
    } else {
      box(g, m.shell, [poleX, 1.4, poleZ], [2.7, 2.2, 2.2]);
      box(g, m.signal, [poleX, 1.65, poleZ - 1.12], [1.8, 0.16, 0.08]);
    }
    colliders.push({
      type: "box",
      x: site.x + poleX,
      y: ground + (baseY + 20) / 2,
      z: site.z + poleZ,
      halfSize: { x: 0.35, y: (20 - baseY) / 2, z: 0.35 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      tag: name,
    });
    g.userData.groundSupports = supports.map((p) => ({
      x: site.x + poleX + p.x,
      y: ground + p.y,
      z: site.z + poleZ + p.z,
    }));
    return g;
  };
  const refugeMarker = marker("one_use_crew_repair_refuge", sites.refuge, {
    repair: true,
  });
  const rallyMarker = marker("crew_capsule_outside_rally_signal", sites.rally);
  const reception = buildEuropaRescueReception({
    parent: root,
    hardware,
    heightAt: ocean.heightAt,
    site: sites.rendezvous,
    route: evacuationRoute,
    reservedRoutes: encounterSites.map((encounter) => {
      const species = EUROPA_SPECIES.find((s) => s.kind === encounter.kind);
      return {
        points: encounter.approachRoute,
        length: species.length,
        radius: species.length * (species.swimClearance ?? 0.18),
      };
    }),
    colliders: [...ocean.colliders, ...colliders],
  });
  colliders.push(...reception.colliders);
  const rendezvousMarker = reception.root;
  const repairLampMaterial = keep(m.status.clone());
  repairLampMaterial.name = "one_use_refuge_available_indicator";
  const repairLamp = new THREE.Mesh(
    keep(new THREE.SphereGeometry(0.24, 12, 8)),
    repairLampMaterial,
  );
  repairLamp.name = "one_use_crew_repair_indicator";
  repairLamp.position.set(-15, 19, 6);
  refugeMarker.add(repairLamp);

  // 信标桅杆从真实船首地板连续伸出；投影响应圈正好标出成年角色实际按住缓游的位置。
  const beaconMount = makeGroup(
    "crew_distress_beacon_mount",
    point([-6, 0.625, -78]),
    wreck.getWorldQuaternion(new THREE.Quaternion()),
  );
  const mastHeight = (21 - 0.625) * 3,
    boomLength = (98.4 - 78) * 3;
  beaconMount.userData.deckSupports = [];
  box(beaconMount, m.shell, [0, 0.14, 0], [3.6, 0.28, 3.6]);
  for (const x of [-1.4, 1.4])
    for (const z of [-1.4, 1.4]) {
      beaconMount.userData.deckSupports.push(
        point([-6 + x / 3, 0.625, -78 + z / 3]),
      );
      add(
        beaconMount,
        new THREE.CylinderGeometry(0.15, 0.15, 0.2, 6),
        m.orange,
        [x, 0.32, z],
      );
    }
  for (const x of [-0.7, 0.7]) {
    rod(beaconMount, m.frame, [x, 0.28, 0], [x, mastHeight, 0], 0.19);
    for (const y of [mastHeight - 0.7, mastHeight + 0.7])
      rod(beaconMount, m.frame, [x, y, 0], [x, y, -boomLength], 0.14);
    for (let i = 0; i < 5; i++) {
      const z = (-i * boomLength) / 5,
        next = (-(i + 1) * boomLength) / 5;
      rod(
        beaconMount,
        m.frame,
        [x, mastHeight + (i % 2 ? 0.7 : -0.7), z],
        [x, mastHeight + (i % 2 ? -0.7 : 0.7), next],
        0.075,
      );
    }
    rod(
      beaconMount,
      m.frame,
      [x, mastHeight * 0.3, 0],
      [x, mastHeight, -boomLength * 0.55],
      0.09,
    );
  }
  for (let y = 3; y < mastHeight; y += 6) {
    rod(beaconMount, m.orange, [-0.7, y, 0], [0.7, y, 0], 0.09);
    rod(beaconMount, m.frame, [-0.7, y - 3, 0], [0.7, y + 3, 0], 0.055);
  }
  box(beaconMount, m.orange, [0, mastHeight, -boomLength], [2.2, 1.8, 1.8]);
  ring(beaconMount, m.frame, [0, mastHeight, -boomLength - 0.96], 0.58, 0.1);
  const projector = point([-6, 21, -98.4]);
  beaconMount.userData.projectorSurface = projector.clone();
  const responseMaterial = keep(
    new THREE.MeshBasicMaterial({
      color: 0x65c4e0,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  responseMaterial.name = "distress_beacon_projected_response";
  const beaconResponse = makeGroup(
    "crew_distress_response_surface",
    sites.beacon,
    wreck.getWorldQuaternion(new THREE.Quaternion()),
  );
  ring(beaconResponse, responseMaterial, [0, 0, 0], 4.8, 0.1);
  ring(beaconResponse, responseMaterial, [0, 0, 0.12], 3.5, 0.045);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    rod(
      beaconResponse,
      responseMaterial,
      [Math.cos(angle) * 5.4, Math.sin(angle) * 5.4, 0],
      [Math.cos(angle) * 6.5, Math.sin(angle) * 6.5, 0],
      0.1,
    );
  }
  const projection = makeGroup(
    "distress_beacon_visible_projector_link",
    new THREE.Vector3(),
  );
  const rimA = sites.beacon.clone().add(new THREE.Vector3(0, 4.8, 0));
  const rimB = sites.beacon.clone().add(new THREE.Vector3(0, -4.8, 0));
  rod(
    projection,
    responseMaterial,
    projector.toArray(),
    rimA.toArray(),
    0.025,
    6,
  );
  rod(
    projection,
    responseMaterial,
    projector.toArray(),
    rimB.toArray(),
    0.025,
    6,
  );
  const mastBottom = point([-6, 1.3, -78]),
    mastTop = point([-6, 21, -78]);
  colliders.push({
    type: "capsule",
    a: mastBottom,
    b: mastTop,
    radius: 1.3,
    tag: "distress_beacon_deck_mast",
  });
  colliders.push({
    type: "capsule",
    a: mastTop.clone(),
    b: projector.clone(),
    radius: 1.5,
    tag: "distress_beacon_supported_boom",
  });
  colliders.push({
    type: "capsule",
    a: point([-6, 7, -78]),
    b: point([-6, 21, -89.22]),
    radius: 0.8,
    tag: "distress_beacon_boom_stay",
  });
  const bay = buildEuropaRescueBay({
    ocean,
    root,
    hardware,
    sites,
    dockQuaternion,
    route,
    adultRoute,
  });
  colliders.push(...bay.colliders);
  // 灯光查询只读最终静态接触集合，光束/尾流自身从不加入这个集合。
  const feedback = createEuropaRescueFeedback({
    parent: root,
    capsuleGroup,
    headlamps: capsule.headlamps,
    colliders: [...ocean.colliders, ...colliders],
    heightAt: ocean.heightAt,
  });
  hardware.flush();
  // 三片隔门与两侧六个释放锁复用完整成品网格；实例矩阵只在姿态改变时上传。
  const instanceUpdaters = [];
  const instanceMechanism = (groups, parent, name) => {
    const first = groups[0];
    for (const prototype of [...first.children]) {
      if (!prototype.isMesh) continue;
      const sources = groups.map((group) =>
        group.children.find(
          (mesh) => mesh.isMesh && mesh.material === prototype.material,
        ),
      );
      const instance = keep(
        new THREE.InstancedMesh(
          prototype.geometry,
          prototype.material,
          groups.length,
        ),
      );
      instance.name = name + "_" + prototype.material.name;
      instance.receiveShadow = true;
      instance.frustumCulled = false;
      parent.add(instance);
      for (let i = 0; i < sources.length; i++) {
        const source = sources[i];
        source.removeFromParent();
        if (i > 0) {
          source.geometry.dispose();
          hardware.resources.delete(source.geometry);
        }
      }
      instanceUpdaters.push(() => {
        parent.updateWorldMatrix(true, false);
        const inverse = parent.matrixWorld.clone().invert(),
          matrix = new THREE.Matrix4();
        for (let i = 0; i < groups.length; i++) {
          groups[i].updateWorldMatrix(true, false);
          matrix.multiplyMatrices(inverse, groups[i].matrixWorld);
          instance.setMatrixAt(i, matrix);
        }
        instance.instanceMatrix.needsUpdate = true;
      });
    }
  };
  instanceMechanism(sealLeaves, door, "three_stage_pressure_shutter");
  for (const sign of [-1, 1])
    instanceMechanism(
      clamps.filter((c) => c.sign === sign).map((c) => c.group),
      cradle,
      "capsule_release_lug_instances",
    );
  let lastStage = -1,
    lastRelease = -1;
  let disposed = false;
  const localPosition = new THREE.Vector3(),
    localQuaternion = new THREE.Quaternion();
  const warningPosition = new THREE.Vector3();
  const lightSources = [
    {
      position: sites.capsuleDock.clone(),
      color: 0x83ccd4,
      intensity: 12,
      distance: 36,
    },
  ];
  const update = (state = DEFAULT_STATE, options = {}) => {
    if (disposed) return;
    const time = Number.isFinite(options.time)
      ? options.time
      : state.clock || 0;
    const p = options.capsulePosition || sites.capsuleDock;
    // root 的矩阵已抵消父世界矩阵，所以传入与导出的坐标始终是世界坐标。
    capsuleGroup.position.copy(localPosition.copy(p));
    capsuleGroup.quaternion.copy(
      options.capsuleQuaternion
        ? localQuaternion.copy(options.capsuleQuaternion)
        : dockQuaternion,
    );
    lightSources[0].position.copy(capsuleGroup.position);
    lightSources[0].position.y += 1;
    lightSources[0].intensity = state.phase === "failed" ? 3 : 12;
    const ratio = THREE.MathUtils.clamp(
      1 - (state.remaining ?? 120) / 120,
      0,
      1,
    );
    const stage =
      state.phase === "failed" && state.failureReason === "breach"
        ? 3
        : state.phase === "defend"
          ? Math.min(2, Math.floor(ratio * 3))
          : 0;
    root.userData.breachStage = stage;
    const breachColor =
      stage === 0 ? 0x70dcc3 : stage === 1 ? 0xe6a156 : 0xd75648;
    breachLampMaterial.color.setHex(breachColor);
    breachLampMaterial.emissive.setHex(breachColor);
    root.userData.repairAvailable = !(state.repairUsed > 0);
    repairLampMaterial.emissiveIntensity = state.repairUsed > 0 ? 0.03 : 1.2;
    repairLampMaterial.color.setHex(state.repairUsed > 0 ? 0x33474b : 0x70dcc3);
    repairLampMaterial.emissive.copy(repairLampMaterial.color);
    root.userData.phase = state.phase;
    responseMaterial.color.setHex(
      state.phase === "failed"
        ? 0xd75648
        : state.phase === "defend"
          ? 0xe6a156
          : state.phase === "idle"
            ? 0x65c4e0
            : 0x70dcc3,
    );
    responseMaterial.opacity = options.reducedMotion
      ? 0.68
      : 0.68 + Math.sin(time * 2.1) * 0.08;

    for (let i = 0; i < sealLeaves.length; i++) {
      const displaced = stage > i;
      sealLeaves[i].position.x =
        ((i - 1) * 1.55 + (displaced ? (i - 1 || 1) * 0.17 : 0)) * size;
      sealLeaves[i].position.z = (3.5 + (displaced ? 0.23 : 0)) * size;
      sealLeaves[i].rotation.z = displaced ? (i - 1 || 1) * 0.025 : 0;
    }
    const released = ["escort", "rescued"].includes(state.phase);
    const releaseProgress = released
      ? THREE.MathUtils.clamp(
          Number.isFinite(options.releaseProgress)
            ? options.releaseProgress
            : 1,
          0,
          1,
        )
      : THREE.MathUtils.clamp(options.boardingProgress || 0, 0, 1);
    const releasePose = 0.5 - Math.cos(releaseProgress * Math.PI) * 0.5;
    for (const clamp of clamps)
      clamp.group.rotation.z = -clamp.sign * 1.15 * releasePose;
    root.userData.releaseProgress = releaseProgress;
    root.userData.releaseClear = releaseProgress === 1;
    if (lastStage !== stage || lastRelease !== releasePose) {
      for (const upload of instanceUpdaters) upload();
      lastStage = stage;
      lastRelease = releasePose;
    }
    feedback.update(state, options);
    capsule.update(state, time, options.reducedMotion, feedback.snapshot());
    refugeMarker.visible = state.phase !== "idle";
    rallyMarker.visible = state.phase !== "idle";
    rendezvousMarker.visible = true;
    root.userData.warningTarget = options.warningTarget
      ? warningPosition.copy(options.warningTarget)
      : null;
  };
  const reset = () => {
    feedback.reset();
    update(DEFAULT_STATE, {
      time: 0,
      capsulePosition: sites.capsuleDock,
      capsuleQuaternion: dockQuaternion,
      reducedMotion: true,
    });
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    feedback.dispose();
    reception.dispose();
    bay.dispose();
    capsule.dispose();
    hardware.dispose();
    root.removeFromParent();
  };
  reset();
  return {
    root,
    capsuleGroup,
    crew: capsule.crew,
    sites,
    route,
    departureRoute,
    evacuationRoute,
    encounterSites,
    reception,
    adultRoute,
    dockQuaternion,
    capsuleBody: EUROPA_ESCORT_BODY,
    colliders,
    lightSources,
    dockForward: new THREE.Vector3(0, 0, -1).applyQuaternion(dockQuaternion),
    bay,
    feedback,
    rallyMarker,
    prepareMaterials: () =>
      Promise.all([
        capsule.prepareMaterials(),
        bay.prepareMaterials(),
        reception.prepareMaterials(),
      ]).then((results) => results.every(Boolean)),
    reset,
    update,
    dispose,
  };
}
