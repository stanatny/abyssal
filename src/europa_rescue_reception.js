import * as THREE from "three";
import { acquireEuropaSceneryAsset } from "./europa_scenery_asset.js";
import { castBodySegment, bodyRadius } from "./collision.js";

/** 固定接应阵列复用真实 HF 指挥舱/仪器和船用构件；水中泊位不放硬地板阻塞完整舱体。 */
export function buildEuropaRescueReception({
  parent,
  hardware,
  heightAt,
  site,
  route,
  reservedRoutes = [],
  colliders: existing = [],
}) {
  const { materials: m, add, box, rod, ring } = hardware,
    root = new THREE.Group(),
    guides = new THREE.Group(),
    colliders = [],
    feet = [],
    guideMarkers = [],
    assets = [];
  root.name = "protected_crew_rescue_rendezvous";
  root.position.copy(site);
  root.rotation.y = Math.PI / 2;
  root.userData.artRevision = "accepted_hf_europa_reception_20261130";
  guides.name = "europa_fixed_evacuation_navigation";
  parent.add(root, guides);
  root.updateWorldMatrix(true, false);
  guides.updateWorldMatrix(true, false);
  const rotation = root.getWorldQuaternion(new THREE.Quaternion()),
    world = (point) => root.localToWorld(new THREE.Vector3(...point));
  const solidBox = (position, size, material = m.frame, tag = "frame") => {
    box(root, material, position, size);
    const p = world(position);
    colliders.push({
      type: "box",
      x: p.x,
      y: p.y,
      z: p.z,
      halfSize: { x: size[0] / 2, y: size[1] / 2, z: size[2] / 2 },
      rotation: rotation.clone(),
      id: `europa_receiver_${colliders.length}_${tag}`,
    });
  };
  const solidRod = (
    from,
    to,
    radius = 0.18,
    material = m.frame,
    tag = "truss",
  ) => {
    rod(root, material, from, to, radius, 10);
    colliders.push({
      type: "capsule",
      a: world(from),
      b: world(to),
      radius,
      id: `europa_receiver_${colliders.length}_${tag}`,
    });
  };
  // 每个底盘的整个下表面按原海床取样；顶面可水平，底面不能只用中心点落地。
  const groundedFoot = (group, x, z, width, depth, tag) => {
    group.updateWorldMatrix(true, false);
    const inverse = group.matrixWorld.clone().invert(),
      positions = [],
      uvs = [],
      indices = [],
      samples = [],
      n = 4;
    let top = -Infinity,
      bottom = Infinity;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const p = new THREE.Vector3(
          x + (i / n - 0.5) * width,
          0,
          z + (j / n - 0.5) * depth,
        ).applyMatrix4(group.matrixWorld);
        p.y = heightAt(p.x, p.z);
        samples.push(p.clone());
        p.applyMatrix4(inverse);
        positions.push(p.x, p.y, p.z);
        uvs.push(i / n, j / n);
        top = Math.max(top, p.y);
        bottom = Math.min(bottom, p.y);
      }
    top += 0.3;
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      positions.push(positions[i * 3], top, positions[i * 3 + 2]);
      uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
    }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i,
          b = a + 1,
          c = b + n + 1,
          d = a + n + 1;
        indices.push(
          a,
          b,
          c,
          a,
          c,
          d,
          count + a,
          count + c,
          count + b,
          count + a,
          count + d,
          count + c,
        );
      }
    const edges = [];
    for (let i = 0; i < n; i++)
      edges.push([i, i + 1], [n * (n + 1) + i + 1, n * (n + 1) + i]);
    for (let j = 0; j < n; j++)
      edges.push(
        [(j + 1) * (n + 1), j * (n + 1)],
        [j * (n + 1) + n, (j + 1) * (n + 1) + n],
      );
    for (const [a, b] of edges)
      indices.push(a, count + a, count + b, a, count + b, b);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(group, geometry, m.shell);
    const p = new THREE.Vector3(x, (top + bottom) / 2, z).applyMatrix4(
      group.matrixWorld,
    );
    colliders.push({
      type: "box",
      x: p.x,
      y: p.y,
      z: p.z,
      halfSize: { x: width / 2, y: (top - bottom) / 2, z: depth / 2 },
      rotation: group.getWorldQuaternion(new THREE.Quaternion()),
      id: `europa_receiver_${colliders.length}_${tag}_foot`,
    });
    feet.push({ tag, group, samples, topLocal: new THREE.Vector3(x, top, z) });
    return new THREE.Vector3(x, top, z);
  };
  // 两组 A 架跨在真实斜坡两侧；不在水道中央建悬空展台或实体横杆。
  for (const sign of [-1, 1])
    for (const z of [-4, 4]) {
      const foot = groundedFoot(root, sign * 23, z, 3.2, 3.2, "gantry");
      solidRod(foot.toArray(), [sign * 21, 61, z], 0.45, m.frame, "gantry_leg");
      solidRod([sign * 23, foot.y + 1, z], [sign * 21, 61, -z], 0.17);
      box(root, m.orange, [sign * 21, 60, z], [0.9, 0.25, 0.9]);
    }
  for (const z of [-4, 4]) {
    solidRod([-21, 61, z], [21, 61, z], 0.42);
    solidRod([-21, 65, z], [21, 65, z], 0.36);
    for (let i = 0; i < 6; i++)
      solidRod(
        [-21 + i * 7, i % 2 ? 65 : 61, z],
        [-14 + i * 7, i % 2 ? 61 : 65, z],
        0.14,
      );
  }
  for (const x of [-21, 0, 21]) solidRod([x, 61, -4], [x, 61, 4], 0.18);
  // 接收舱在南侧岩阶上；其完整台面、独立地脚和仪器都避开成年角色的水中航道。
  const deck = -6,
    deckX = 37,
    deckZ = -18;
  solidBox([deckX, deck - 0.3, deckZ], [24, 0.6, 38], m.shell, "side_platform");
  for (const x of [deckX - 10, deckX + 10])
    for (const z of [deckZ - 16, deckZ + 16]) {
      const foot = groundedFoot(root, x, z, 2.5, 2.5, "platform");
      solidRod(
        foot.toArray(),
        [x, deck - 0.6, z],
        0.34,
        m.frame,
        "platform_support",
      );
      solidRod([x, foot.y + 0.3, z], [deckX, deck - 0.6, z], 0.12);
    }
  for (const x of [deckX - 11.6, deckX + 11.6]) {
    solidRod([x, deck, deckZ - 18], [x, deck + 2, deckZ - 18], 0.09);
    solidRod([x, deck, deckZ + 18], [x, deck + 2, deckZ + 18], 0.09);
    solidRod([x, deck + 2, deckZ - 18], [x, deck + 2, deckZ + 18], 0.07);
  }
  const installAsset = (kind, scale, x, z, name) => {
    const asset = acquireEuropaSceneryAsset(kind);
    assets.push(asset);
    const mesh = new THREE.Mesh(asset.geometry, asset.material),
      bounds = asset.geometry.boundingBox;
    mesh.name = name;
    mesh.scale.setScalar(scale);
    mesh.position.set(x, deck - bounds.min.y * scale, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    mesh.userData.acceptedEuropaScenery = kind;
    const center = bounds
        .getCenter(new THREE.Vector3())
        .multiplyScalar(scale)
        .add(mesh.position),
      size = bounds.getSize(new THREE.Vector3()).multiplyScalar(scale),
      p = world(center.toArray());
    colliders.push({
      type: "box",
      x: p.x,
      y: p.y,
      z: p.z,
      halfSize: { x: size.x / 2, y: size.y / 2, z: size.z / 2 },
      rotation: rotation.clone(),
      id: `europa_receiver_${kind}_hf`,
    });
    return mesh;
  };
  const cabin = installAsset(
      "bow",
      30,
      deckX,
      deckZ,
      "receiver_accepted_hf_pressure_command_room",
    ),
    console = installAsset(
      "console",
      5,
      deckX,
      -1,
      "receiver_accepted_hf_control_instruments",
    );
  // 使用科考船同类有凹面、真实厚度和三馈源支撑的接收反射器。
  solidRod(
    [deckX, deck, deckZ],
    [deckX, 25, deckZ],
    0.38,
    m.frame,
    "receiver_mast",
  );
  const dishGeometry = new THREE.LatheGeometry(
    [
      [0, 0],
      [1.8, -0.18],
      [4, 0.2],
      [7, 1.4],
      [8, 2],
      [8, 1.72],
      [7, 1.12],
      [4, -0.08],
      [1.8, -0.46],
      [0, -0.28],
    ]
      .reverse()
      .map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  );
  add(
    root,
    dishGeometry,
    m.shell,
    [deckX, 25, deckZ],
    [1.1, 1.1, 1.1],
    [0.25, 0, -0.18],
  );
  const dishMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(deckX, 25, deckZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0, -0.18)),
      new THREE.Vector3(1.1, 1.1, 1.1),
    ),
    feed = new THREE.Vector3(0, 6, 0).applyMatrix4(dishMatrix);
  for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3])
    solidRod(
      new THREE.Vector3(Math.cos(angle) * 7, 1.4, Math.sin(angle) * 7)
        .applyMatrix4(dishMatrix)
        .toArray(),
      feed.toArray(),
      0.12,
    );
  solidBox(feed.toArray(), [1.4, 1.4, 1.4], m.gasket, "receiver_feed");
  const dishCenter = world([deckX, 26, deckZ]);
  colliders.push({
    type: "box",
    x: dishCenter.x,
    y: dishCenter.y,
    z: dishCenter.z,
    halfSize: { x: 8.8, y: 1.8, z: 8.8 },
    rotation: rotation
      .clone()
      .multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0, -0.18)),
      ),
    id: "europa_receiver_reflector",
  });
  solidRod(
    [deckX, deck, deckZ - 13],
    [deckX, 58, deckZ - 13],
    0.22,
    m.frame,
    "steady_beacon_mast",
  );
  for (const y of [43, 49, 55]) {
    box(root, m.signal, [deckX, y, deckZ - 13], [2.8, 3.2, 2.8]);
    for (const sign of [-1, 1])
      solidRod(
        [deckX + sign * 1.65, y - 1.8, deckZ - 14.65],
        [deckX + sign * 1.65, y + 1.8, deckZ - 14.65],
        0.1,
      );
  }
  // 低亮度水中导航投影来自两侧实体发射器，不充当平台或物理障碍。
  const projection = new THREE.Group();
  projection.name = "receiver_water_clear_docking_guidance";
  projection.userData.visualOnly = true;
  root.add(projection);
  for (const z of [-6, 10, 26]) {
    ring(projection, m.signal, [0, 1, z], 7, 0.065, [1, 1, 1]);
    for (const sign of [-1, 1])
      box(root, m.signal, [sign * 21, 61, z < 0 ? -4 : 4], [1.4, 0.35, 0.6]);
  }
  ring(projection, m.status, [0, 1, -6], 5.5, 0.04);
  // 固定路线航标通过系缆真实连接海床；创建时才做有限候选检查，不逐帧扫描世界。
  const body = { length: 30, radius: bodyRadius(30) },
    statics = [...existing, ...colliders];
  for (const index of [1, 2, 3, 5, 6, 7]) {
    const point = route[index],
      next = route[Math.min(index + 1, route.length - 1)],
      direction = next.clone().sub(point),
      right = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
    let selected = null;
    for (const distance of [28, -28, 40, -40, 54, -54]) {
      const head = point.clone().addScaledVector(right, distance),
        ground = heightAt(head.x, head.z);
      if (head.y - ground < 7) continue;
      const start = head.clone().setY(ground + 0.5),
        end = head.clone().add(new THREE.Vector3(0, -1.4, 0));
      if (castBodySegment(start, end, { radius: 0.1, colliders: statics }))
        continue;
      const pin = { type: "capsule", a: start, b: end, radius: 0.07 };
      if (
        route.slice(1).some((to, i) =>
          castBodySegment(route[i], to, {
            ...body,
            forward: to.clone().sub(route[i]).normalize(),
            colliders: [pin],
          }),
        )
      )
        continue;
      // 实体系缆也要避开已注册的猎手完整进场体，不能只保证救生舱自己能走。
      if (
        reservedRoutes.some(({ points, length, radius }) =>
          points.slice(1).some((to, i) =>
            castBodySegment(points[i], to, {
              length,
              radius,
              forward: to.clone().sub(points[i]).normalize(),
              colliders: [pin],
            }),
          ),
        )
      )
        continue;
      selected = { head, ground };
      break;
    }
    if (!selected)
      throw new Error(
        "Fixed Europa evacuation marker has no legal supported location",
      );
    const group = new THREE.Group();
    group.name = `evacuation_route_navigation_${index}`;
    group.position.set(selected.head.x, 0, selected.head.z);
    guides.add(group);
    group.updateWorldMatrix(true, false);
    const foot = groundedFoot(group, 0, 0, 1.8, 1.8, "navigation"),
      top = selected.head.y;
    rod(group, m.gasket, foot.toArray(), [0, top - 1.2, 0], 0.055, 6);
    add(group, new THREE.SphereGeometry(1.1, 12, 8), m.signal, [0, top, 0]);
    ring(
      group,
      m.signal,
      [0, top, 0],
      2.3,
      0.07,
      [1, 1, 1],
      [0, Math.atan2(-direction.x, -direction.z), 0],
    );
    for (const sign of [-1, 1])
      rod(
        group,
        m.frame,
        [sign * 1.1, top - 1.2, 0],
        [sign * 1.1, top + 1.2, 0],
        0.075,
        6,
      );
    colliders.push({
      type: "capsule",
      a: new THREE.Vector3(selected.head.x, foot.y, selected.head.z),
      b: selected.head.clone(),
      radius: 0.1,
      id: `europa_receiver_route_marker_${index}`,
    });
    guideMarkers.push({
      root: group,
      routeIndex: index,
      position: selected.head.clone(),
    });
  }
  root.userData.groundSupports = feet.flatMap((foot) =>
    foot.samples.map((point) => point.clone()),
  );
  let disposed = false;
  return {
    root,
    guides,
    colliders,
    feet,
    guideMarkers,
    cabin,
    console,
    site: site.clone(),
    approachForward: new THREE.Vector3(-1, 0, 0),
    approachPoint: route.at(-2).clone(),
    prepareMaterials: () =>
      Promise.all(assets.map((asset) => asset.prepare())).then((values) =>
        values.every(Boolean),
      ),
    dispose() {
      if (disposed) return;
      disposed = true;
      assets.forEach((asset) => asset.release());
      root.removeFromParent();
      guides.removeFromParent();
    },
  };
}
