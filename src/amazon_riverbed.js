import { acquireBermudaGeologyAsset } from "./bermuda_geology_asset.js";
import { createAmazonFoliageHabitat } from "./amazon_foliage_habitat.js";
import { createAmazonRootLandforms } from "./amazon_root_landforms.js";
import { createAmazonPlantSurfaceSteps } from "./amazon_plant_surface.js";
import { createAmazonBasinAprons } from "./amazon_basin_aprons.js";
import { createAmazonBankRelief } from "./amazon_bank_relief.js";
import { acquireAmazonRoot } from "./amazon_root_asset.js";
import { fitAmazonDriftwood } from "./amazon_driftwood_placement.js";
import { acquireAmazonDriftwood } from "./amazon_driftwood_asset.js";
import * as THREE from "three";
import {
  amazonWaterways,
  amazonCentralChannel,
  AMAZON_WORLD as W,
  AMAZON_LAYOUT,
  amazonSeabedHeight,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";
import { broadLeafGeometry } from "./amazon_forest.js";
import { addSurfaceDetail } from "./ocean_visuals.js";

/** 淤泥河床、冲刷河石、沉木根系和水草；按空间分块实例化，航道保留成年净空。 */
export function* createAmazonRiverbedSteps(parent, resources, colliders) {
  const keep = (r) => (resources.add(r), r),
    root = new THREE.Group();
  root.name = "amazon_flooded_riverbed";
  parent.add(root);
  const stone = keep(
      new THREE.MeshStandardMaterial({ color: "#918066", roughness: 0.99 }),
    ),
    leaf = keep(
      new THREE.MeshStandardMaterial({
        color: "#70874a",
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    ),
    shell = keep(
      new THREE.MeshStandardMaterial({ color: "#8d8068", roughness: 0.69 }),
    );
  addSurfaceDetail(stone, "stone", 0.65);
  const driftwood = acquireAmazonDriftwood();
  // 回收入口纳入既有构造事务；取消建图也释放引用，悬根仍使用原网格。
  keep({ dispose: driftwood.release });
  const hanging = acquireAmazonRoot("hanging");
  keep({ dispose: hanging.release });
  const cobble = acquireBermudaGeologyAsset("rock");
  keep({ dispose: cobble.release });
  const buttress = acquireAmazonRoot("buttress");
  keep({ dispose: buttress.release });
  root.userData.prepareMaterials = async (options) =>
    Promise.all([
      driftwood.prepare(options),
      hanging.prepare(options),
      buttress.prepare(options),
      cobble.prepare(options),
    ]);
  void cobble.prepare();
  void buttress.prepare();
  void hanging.prepare();
  void driftwood.prepare();
  const clock = { value: 0 };
  leaf.onBeforeCompile = (shader) => {
    shader.uniforms.riverPlantTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float riverPlantTime;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.x += sin(position.z * 0.7 + riverPlantTime) * 0.12 * position.z;",
      );
  };
  leaf.customProgramCacheKey = () => "amazon_riverbed_plants_v2";
  const rock = keep(new THREE.IcosahedronGeometry(1, 2)),
    rp = rock.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i),
      y = rp.getY(i),
      z = rp.getZ(i),
      n = 1 + 0.16 * Math.sin(x * 9 + z * 5) * Math.cos(y * 7 - z * 3);
    rp.setXYZ(i, x * n, y * n * 0.65, z * n);
  }
  rock.computeVertexNormals();
  const hangingGeometry = keep(hanging.geometry.clone());
  // 将根束主体拟合在原胶囊下半段；上端埋入顶棚，避免只有末梢露出。
  hangingGeometry.scale(14, 14, 7);
  hangingGeometry.translate(0, 0, 2.4);
  const blade = keep(broadLeafGeometry(1, 0.18)),
    mussel = keep(new THREE.SphereGeometry(1, 12, 8));
  mussel.scale(0.8, 0.3, 1.2);
  const woodPositions = driftwood.geometry.attributes.position;
  let woodRadius = 0;
  for (let i = 0; i < woodPositions.count; i++)
    woodRadius = Math.max(
      woodRadius,
      Math.hypot(
        woodPositions.getX(i),
        woodPositions.getY(i),
        woodPositions.getZ(i) -
          THREE.MathUtils.clamp(woodPositions.getZ(i), -6, 6),
      ),
    );
  const allRocks = [],
    logGroups = [];
  const chunks = [],
    dummy = new THREE.Object3D();
  let seed = 527196;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let z = W.minZ + 130; z < -170; z += 70) {
    const items = { rocks: [], logs: [], leaves: [], shells: [] };
    for (let j = 0; j < 72; j++) {
      const pz = z + rand() * 70,
        channels = amazonWaterways(pz),
        ch = channels[j % channels.length],
        under = j % 5 === 0,
        bounds = amazonIslandBounds(pz),
        central = amazonCentralChannel(pz),
        x =
          under && bounds
            ? central.center +
              (j % 2 ? -1 : 1) * central.halfWidth * (0.86 + rand() * 0.12)
            : ch.center +
              (rand() < 0.5 ? -1 : 1) * ch.halfWidth * (0.53 + rand() * 0.28),
        y = amazonSeabedHeight(x, pz);
      if (y > -12) continue;
      const size = 1.2 + rand() * 3.6,
        stoneZ = size * (0.85 + rand() * 0.6),
        stoneYaw = rand() * 6.28,
        nearCrossing =
          bounds &&
          x > bounds.left - 25 &&
          x < bounds.right + 25 &&
          AMAZON_LAYOUT.crossings.some((gate) => Math.abs(pz - gate) < 54),
        centerRoute = under && Math.abs(x - central.center) < 44,
        battle = AMAZON_LAYOUT.basins.some(
          (site) =>
            Math.hypot(x - site.home[0], pz - site.z) < site.radius + 40,
        );
      if (nearCrossing || centerRoute || battle) continue;
      const support = [y];
      for (let sample = 0; sample < 8; sample++) {
        const angle = (sample * Math.PI) / 4,
          sx = Math.cos(angle) * size,
          sz = Math.sin(angle) * stoneZ;
        support.push(
          amazonSeabedHeight(
            x + Math.cos(stoneYaw) * sx + Math.sin(stoneYaw) * sz,
            pz - Math.sin(stoneYaw) * sx + Math.cos(stoneYaw) * sz,
          ),
        );
      }
      const high = Math.max(...support),
        low = Math.min(...support);
      // 陡岸不摆悬空石块；完整脚印嵌入同源河床，保留轮廓与成年路线。
      if (high - low > size * 0.45) continue;
      const stoneY = high + size * 0.03;
      items.rocks.push({
        p: [x, stoneY, pz],
        s: [size, size * 0.72, stoneZ],
        yaw: stoneYaw,
        tint: j % 3 ? "#a18d72" : "#615846",
      });
      colliders.push({
        type: "ellipsoid",
        kind: "riverbed_stone",
        x,
        y: stoneY,
        z: pz,
        axes: {
          x: size * 1.14,
          y: size * 0.72 * 0.65 * 1.14,
          z: stoneZ * 1.14,
        },
        rotation: new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          stoneYaw,
        ),
      });
      if (j % 4 === 0) {
        const route = AMAZON_LAYOUT.crossings.some(
            (g) => Math.abs(pz - g) < 54,
          ),
          center = Math.abs(x) < 35;
        if (!route && !center) {
          const yaw = rand() * 6.28,
            scale = 0.65 + rand() * 0.75;
          items.logs.push({
            p: [x, y + 1, pz],
            s: [scale, scale, scale],
            yaw,
            tint: j % 2 ? "#766244" : "#4f4230",
          });
          const a = new THREE.Vector3(
              -Math.sin(yaw) * 6 * scale + x,
              y + 1,
              -Math.cos(yaw) * 6 * scale + pz,
            ),
            b = new THREE.Vector3(
              Math.sin(yaw) * 6 * scale + x,
              y + 1,
              Math.cos(yaw) * 6 * scale + pz,
            );
          const contact = {
            type: "capsule",
            kind: "submerged_driftwood",
            a,
            b,
            radius: (woodRadius + 0.025) * scale,
          };
          colliders.push(contact);
          items.logs.at(-1).collider = contact;
        }
      }
      for (let k = 0; k < 7; k++) {
        const px = x + (rand() - 0.5) * 6,
          pzz = pz + (rand() - 0.5) * 6;
        items.leaves.push({
          p: [px, amazonSeabedHeight(px, pzz) + 0.2, pzz],
          s: [0.8 + rand(), 1, 2 + rand() * 4],
          yaw: rand() * 6.28,
          tint: k % 2 ? "#7d9657" : "#52673b",
        });
      }
      if (j % 4 === 0)
        for (let k = 0; k < 9; k++) {
          const px = x + (rand() - 0.5) * 3,
            pzz = pz + (rand() - 0.5) * 3;
          items.shells.push({
            p: [px, amazonSeabedHeight(px, pzz) + 0.04, pzz],
            s: [0.18, 0.18, 0.28],
            yaw: rand() * 6.28,
            tint: k % 2 ? "#aa9573" : "#665c46",
          });
        }
    }
    allRocks.push(...items.rocks);
    const spatial = new Map();
    for (const kind of ["rocks", "logs", "leaves", "shells"])
      for (const item of items[kind]) {
        const key = `${Math.floor(item.p[0] / 140)},${Math.floor(item.p[2] / 140)}`;
        if (!spatial.has(key)) {
          const [cx, cz] = key.split(",").map(Number);
          spatial.set(key, {
            rocks: [],
            logs: [],
            leaves: [],
            shells: [],
            x: cx * 140 + 70,
            z: cz * 140 + 70,
          });
        }
        spatial.get(key)[kind].push(item);
      }
    for (const cluster of spatial.values()) {
      const group = new THREE.Group();
      group.name = "riverbed_ecology_chunk";
      root.add(group);
      for (const [key, geometry, material] of [
        ["rocks", rock, stone],
        ["logs", driftwood.geometry, driftwood.material],
        ["leaves", blade, leaf],
        ["shells", mussel, shell],
      ]) {
        const values = cluster[key];
        if (!values.length) continue;
        const mesh = new THREE.InstancedMesh(geometry, material, values.length);
        mesh.name = `river_${key}`;
        values.forEach((v, i) => {
          dummy.position.fromArray(v.p);
          dummy.scale.fromArray(v.s);
          dummy.rotation.set(
            key === "leaves" ? -0.65 : v.pitch || 0,
            v.yaw,
            0,
            key === "logs" ? "YXZ" : "XYZ",
          );
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(
            i,
            new THREE.Color(key === "logs" ? "#ffffff" : v.tint),
          );
        });
        mesh.computeBoundingSphere();
        group.add(mesh);
        if (key === "logs") logGroups.push({ mesh, items: values });
      }
      chunks.push({ group, x: cluster.x, z: cluster.z, range: 300 });
    }
    // 顶棚的根束垂入水中，避免在开口下堆成挡住成年通道的整片栅栏。
    const bounds = amazonIslandBounds(z + 35);
    if (
      bounds &&
      !AMAZON_LAYOUT.crossings.some((gate) => Math.abs(z + 35 - gate) < 70)
    )
      for (const side of [-1, 1]) {
        const x =
            (side < 0 ? bounds.left : bounds.right) + (side < 0 ? 12 : -12),
          pz = z + 32,
          y = amazonIslandCeiling(x, pz),
          scale = 0.8;
        const mesh = new THREE.Mesh(hangingGeometry, hanging.material);
        mesh.name = "island_hanging_root_hf";
        mesh.position.set(x, y + 1, pz);
        mesh.rotation.set(0.8, side * 0.7, 0.3);
        mesh.scale.set(0.6, scale, 0.8);
        const group = new THREE.Group();
        group.name = "riverbed_root_gallery";
        root.add(group);
        group.add(mesh);
        chunks.push({ group, x, z: pz, range: 260 });
        mesh.updateMatrixWorld(true);
        const a = new THREE.Vector3(0, 0, -6).applyMatrix4(mesh.matrixWorld),
          b = new THREE.Vector3(0, 0, 6).applyMatrix4(mesh.matrixWorld);
        colliders.push({
          type: "capsule",
          kind: "island_hanging_root",
          a,
          b,
          radius: 0.7,
        });
      }
    yield "riverbed-ecology";
  }
  // 淹没枯木沿航道边缘伸入中水层，真实床面支撑，不把整片河水留成空雾。
  const woodPoint = new THREE.Vector3(),
    woodMatrix = new THREE.Matrix4(),
    groveGroups = new Map(),
    groveSites = [];
  for (let z = -275; z > W.minZ + 140; z -= 90)
    for (const channel of amazonWaterways(z)) {
      if (channel.tributary) continue;
      if (AMAZON_LAYOUT.crossings.some((gate) => Math.abs(z - gate) < 68))
        continue;
      const index = Math.round((-z - 275) / 90),
        side = index % 2 ? -1 : 1;
      for (let j = 0; j < 2; j++)
        groveSites.push({
          x:
            channel.center +
            side * Math.min(65, channel.halfWidth * 0.54) +
            j * 9,
          z: z - j * 17,
          side,
          index: index + j,
          oxbow: false,
        });
    }
  for (const site of AMAZON_LAYOUT.sidePools) {
    const channel = amazonWaterways(site.z).find((c) => c.id === site.id);
    if (!channel) continue;
    for (let i = 0; i < 7; i++)
      groveSites.push({
        x:
          channel.center + site.side * (channel.halfWidth * 0.53 + (i % 2) * 5),
        z: site.z + (i - 3) * 19,
        side: site.side,
        index: i,
        oxbow: true,
      });
  }
  for (const site of groveSites) {
    const { x, z, index, side, oxbow } = site,
      floor = amazonSeabedHeight(x, z),
      radialScale = 1.05 + (index % 4) * 0.14,
      height = Math.min(130, Math.max(38, (-floor - 25) * 0.85)),
      axialScale = height / 14,
      pitch = -1.36 - (index % 3) * 0.055,
      yaw = side * 0.4 + index * 1.31;
    if (
      floor > -25 ||
      AMAZON_LAYOUT.basins.some(
        (basin) =>
          Math.hypot(x - basin.home[0], z - basin.z) < basin.radius + 65,
      )
    )
      continue;
    dummy.position.set(
      x,
      floor + Math.sin(-pitch) * height * 0.5 - 0.6 * radialScale,
      z,
    );
    dummy.rotation.set(pitch, yaw, 0, "YXZ");
    dummy.scale.set(radialScale, radialScale, axialScale);
    dummy.updateMatrix();
    woodMatrix.copy(dummy.matrix);
    let clear = true,
      lowest = Infinity,
      headroom = Infinity;
    for (let vertex = 0; vertex < woodPositions.count; vertex++) {
      woodPoint
        .fromBufferAttribute(woodPositions, vertex)
        .applyMatrix4(woodMatrix);
      const bed = amazonSeabedHeight(woodPoint.x, woodPoint.z),
        bounds = amazonIslandBounds(woodPoint.z);
      lowest = Math.min(lowest, woodPoint.y - bed);
      const ceiling =
        bounds && woodPoint.x > bounds.left && woodPoint.x < bounds.right
          ? amazonIslandCeiling(woodPoint.x, woodPoint.z) - 1
          : W.surfaceY - 2;
      headroom = Math.min(headroom, ceiling - woodPoint.y);
      if (
        AMAZON_LAYOUT.basins.some(
          (basin) =>
            Math.hypot(woodPoint.x - basin.home[0], woodPoint.z - basin.z) <
            basin.radius + 40,
        )
      ) {
        clear = false;
        break;
      }
    }
    // 以整张网格最低的实测离床量校正根脚，斜坡上的树也能扎进泥层，树冠同时避开顶盖和水面。
    const lift = -lowest - radialScale * 0.55;
    if (!clear || Math.abs(lift) > 7 || lift > headroom) continue;
    woodMatrix.elements[13] += lift;
    const collider = {
      type: "capsule",
      kind: oxbow ? "drowned_grove_timber" : "flooded_channel_timber",
      a: new THREE.Vector3(0, 0, -7).applyMatrix4(woodMatrix),
      b: new THREE.Vector3(0, 0, 7).applyMatrix4(woodMatrix),
      radius: (woodRadius + 0.025) * radialScale,
    };
    colliders.push(collider);
    const key = `${oxbow ? "oxbow" : "channel"}:${Math.floor(x / 140)},${Math.floor(z / 140)}`;
    if (!groveGroups.has(key)) groveGroups.set(key, { items: [], x, z, oxbow });
    groveGroups.get(key).items.push({ matrix: woodMatrix.clone(), collider });
  }
  for (const group of groveGroups.values()) {
    const mesh = new THREE.InstancedMesh(
        driftwood.geometry,
        driftwood.material,
        group.items.length,
      ),
      rootGroup = new THREE.Group();
    mesh.name = group.oxbow
      ? "drowned_oxbow_grove_hf"
      : "flooded_channel_grove_hf";
    mesh.userData.contactAxisHalfLength = 7;
    group.items.forEach((item, i) => mesh.setMatrixAt(i, item.matrix));
    mesh.computeBoundingSphere();
    rootGroup.name = "drowned_river_grove";
    rootGroup.add(mesh);
    root.add(rootGroup);
    chunks.push({ group: rootGroup, x: group.x, z: group.z, range: 275 });
  }
  yield "drowned-oxbow-grove";
  // 全部河石生成后再摆放，避免跨分块边缘时漏检相邻石块。
  const fittedContacts = [];
  for (const { mesh, items } of logGroups) {
    const fitted = [];
    for (const [index, item] of items.entries()) {
      if (fitAmazonDriftwood(item, allRocks, driftwood.geometry))
        fitted.push(item);
      else {
        const contactIndex = colliders.indexOf(item.collider);
        if (contactIndex >= 0) colliders.splice(contactIndex, 1);
      }
      // 真实表面贴合属于准备事务；逐批让出，不能让最后一段建图长时间阻塞输入。
      if (index % 4 === 3) yield "driftwood-surface-fit";
    }
    mesh.count = fitted.length;
    if (!fitted.length) {
      mesh.removeFromParent();
      mesh.dispose();
      continue;
    }
    fittedContacts.push(...fitted.map((item) => item.collider));
    fitted.forEach((item, i) => {
      dummy.position.fromArray(item.p);
      dummy.scale.fromArray(item.s);
      dummy.rotation.set(item.pitch || 0, item.yaw, 0, "YXZ");
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  // 空间合批顺序与接触体的可检查实例顺序保持一致。
  for (let i = colliders.length - 1; i >= 0; i--)
    if (colliders[i].kind === "submerged_driftwood") colliders.splice(i, 1);
  colliders.push(...fittedContacts);
  for (const kind of ["drowned_grove_timber", "flooded_channel_timber"]) {
    for (let i = colliders.length - 1; i >= 0; i--)
      if (colliders[i].kind === kind) colliders.splice(i, 1);
    for (const group of groveGroups.values())
      for (const item of group.items)
        if (item.collider.kind === kind) colliders.push(item.collider);
  }
  yield* createAmazonBankRelief(root, resources, chunks, {
    wood: driftwood,
    hanging,
    buttress,
  });
  yield* createAmazonBasinAprons(root, chunks, cobble);
  const surface = yield* createAmazonPlantSurfaceSteps(resources);
  root.userData.rootLandforms = yield* createAmazonRootLandforms(
    root,
    resources,
    chunks,
    colliders,
    { assets: { buttress, hanging }, surface },
  );
  const foliage = yield* createAmazonFoliageHabitat(root, resources, chunks, {
    surface,
    clock,
  });
  const prepareExisting = root.userData.prepareMaterials;
  root.userData.prepareMaterials = async (options) =>
    Promise.all([prepareExisting(options), foliage.prepare(options)]);
  void foliage.prepare();
  root.userData.foliage = foliage.stats;
  return {
    root,
    concealment: foliage.concealment,
    update(t, position) {
      clock.value = t;
      for (const c of chunks) {
        const dx = position.x - c.x,
          dz = position.z - c.z;
        const dy =
          c.y === undefined || position.y === undefined ? 0 : position.y - c.y;
        c.group.visible = dx * dx + dy * dy + dz * dz < c.range * c.range;
      }
      foliage.update(position);
    },
  };
}
