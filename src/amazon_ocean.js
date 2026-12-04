import * as THREE from "three";
import { createAmazonStalker } from "./amazon_stalker_scene.js";
import {
  createAmazonStalkerFleet,
  createStalkerNavigationView,
} from "./amazon_stalker_fleet.js";
import { createStalkerNavigation } from "./amazon_stalker_navigation.js";
import { createIpupiara } from "./creature_ipupiara_hf.js";
import { createAmazonSiltDrift } from "./amazon_silt_drift.js";
import { createAmazonSeedScene } from "./amazon_seed_scene.js";
import { createAmazonWaterlilies } from "./amazon_waterlilies.js";
import {
  amazonSeabedHeight,
  createAmazonHeightSampler,
  amazonSurfaceHeight,
  amazonIslandBounds,
  amazonChannels,
  AMAZON_WORLD as W,
  AMAZON_BIOMES,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonCentralChannel,
} from "./amazon_config.js";
import { createAmazonFloodPerch } from "./amazon_flood_perch_scene.js";
import { createAmazonForestSteps, broadLeafGeometry } from "./amazon_forest.js";
import { createAmazonIslandSteps } from "./amazon_island.js";
import { createAmazonRiverbedSteps } from "./amazon_riverbed.js";
import { createAmazonSurfaceWood } from "./amazon_surface_wood.js";
import { prepareAmazonBedFinish } from "./amazon_surface_finish.js";
import { createAmazonWaterSurface } from "./amazon_water_surface.js";
import {
  finishScenePreparation,
  prepareScene,
  constructionScope,
} from "./scene_preparation.js";

/** 亚马逊河床、陆地屏障与独立雨林；异步入口逐批让出主线程。 */
export function createAmazonOcean(parent) {
  return finishScenePreparation(createAmazonOceanSteps(parent));
}
export function createAmazonOceanAsync(parent, options) {
  return prepareScene(createAmazonOceanSteps(parent), options);
}
export function* createAmazonOceanSteps(parent) {
  const root = new THREE.Group();
  root.name = "amazon_river_environment";
  parent.add(root);
  const resources = new Set(),
    scope = constructionScope(root, resources),
    keep = (r) => (resources.add(r), r);
  const colliders = [],
    floorChunks = [],
    time = { value: 0 };
  let disposed = false;
  const floorMaterial = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 }),
  );
  try {
    const prepareBed = prepareAmazonBedFinish(floorMaterial);
    keep({ dispose: prepareBed.dispose });
    root.userData.prepareMaterials = prepareBed;
    void prepareBed();
    // 扩图后按横向小片分割河床，远处看不到的岸线不必整行提交渲染。
    for (let z = W.minZ; z < W.maxZ; z += 65) {
      const sizeZ = Math.min(65, W.maxZ - z);
      for (let x = W.minX - 30; x < W.maxX + 30; x += 240) {
        const sizeX = Math.min(240, W.maxX + 30 - x),
          geometry = keep(
            new THREE.PlaneGeometry(
              sizeX,
              sizeZ,
              Math.ceil(sizeX / 4),
              Math.ceil(sizeZ / 3),
            ),
          );
        geometry.rotateX(-Math.PI / 2);
        geometry.translate(x + sizeX / 2, 0, z + sizeZ / 2);
        const p = geometry.attributes.position,
          colors = [],
          sand = new THREE.Color("#a5986e"),
          mud = new THREE.Color("#61563e"),
          land = new THREE.Color("#665b39"),
          c = new THREE.Color();
        for (let i = 0; i < p.count; i++) {
          const px = p.getX(i),
            zz = p.getZ(i),
            y = amazonSeabedHeight(px, zz);
          p.setY(i, y);
          c.copy(y > 4 ? land : sand).lerp(
            mud,
            (Math.sin(px * 0.04 + zz * 0.06) + 1) * 0.18 +
              (y < -170 ? 0.25 : 0),
          );
          if (y > -45 && y < 12)
            c.multiplyScalar(
              0.78 + Math.sin(y * 0.36 + Math.sin(zz * 0.1)) * 0.12,
            );
          c.toArray(colors, colors.length);
        }
        geometry.setAttribute(
          "color",
          new THREE.Float32BufferAttribute(colors, 3),
        );
        geometry.computeVertexNormals();
        const floorMesh = new THREE.Mesh(geometry, floorMaterial);
        floorMesh.userData.terrainContact = true;
        floorMesh.name = "river_lowest_floor";
        root.add(floorMesh);
        floorChunks.push({
          mesh: floorMesh,
          x: x + sizeX / 2,
          z: z + sizeZ / 2,
          radius: Math.hypot(sizeX, sizeZ) / 2,
        });
      }
      yield "riverbed";
    }
    // 外岸保留实心代理；中央岛的顶盖使用独立薄层碰撞，岛下可通行。
    for (let z = W.minZ + 4; z < W.maxZ; z += 8) {
      let start = null;
      for (let x = W.minX - 8; x <= W.maxX + 8; x += 4) {
        const channels = amazonChannels(z);
        const underIsland =
          amazonIslandBounds(z) &&
          x > channels[0].center &&
          x < channels[1].center;
        const solid = !underIsland && amazonSurfaceHeight(x, z) > 2;
        if (solid && start === null) start = x;
        if ((!solid || x === W.maxX + 8) && start !== null) {
          const end = x,
            half = (end - start) * 0.5;
          if (half > 1)
            colliders.push({
              type: "box",
              kind: "river_bank",
              x: start + half,
              y: (34 - W.maxDepth - 30) / 2,
              z,
              halfSize: { x: half, y: (34 + W.maxDepth + 30) / 2, z: 4.1 },
            });
          start = null;
        }
      }
    }
    yield "solid-river-banks";
    yield* createAmazonIslandSteps(root, resources, colliders, floorMaterial);
    const forest = yield* createAmazonForestSteps(root, resources, colliders);
    createAmazonFloodPerch(root, resources, colliders);
    const riverbed = yield* createAmazonRiverbedSteps(
      root,
      resources,
      colliders,
    );
    const floatingWood = createAmazonSurfaceWood(root, resources);
    yield "surface-driftwood";
    const plantMat = keep(
      new THREE.MeshStandardMaterial({
        color: "#587b39",
        roughness: 0.86,
        side: THREE.DoubleSide,
      }),
    );
    const waterSurface = createAmazonWaterSurface(root, resources, time);
    const dummy = new THREE.Object3D(),
      leaf = keep(broadLeafGeometry(1, 0.26));
    const grassCount = Math.ceil(
      (900 * (W.maxX - W.minX) * (W.maxZ - W.minZ)) / (900 * 1490),
    );
    const grasses = new THREE.InstancedMesh(leaf, plantMat, grassCount);
    for (let i = 0; i < grassCount; i++) {
      const z = W.maxZ - 25 - ((i * 73.97) % (W.maxZ - W.minZ - 100)),
        waterways = amazonWaterways(z),
        channel = waterways[i % waterways.length],
        x =
          channel.center +
          (i % 4 < 2 ? -1 : 1) * channel.halfWidth * (0.6 + (i % 9) * 0.017),
        y = amazonSeabedHeight(x, z);
      dummy.position.set(x, y + 0.5, z);
      dummy.rotation.set(-1.05, i * 2.399, 0.25);
      dummy.scale.set(1.5, 1, 3 + (i % 5));
      dummy.updateMatrix();
      grasses.setMatrixAt(i, dummy.matrix);
    }
    grasses.computeBoundingSphere();
    root.add(grasses);
    const waterlilies = createAmazonWaterlilies(root, resources);
    const seeds = createAmazonSeedScene(root, resources);
    const siltDrift = createAmazonSiltDrift(root, resources);
    yield "river-plants";
    const sediment = keep(new THREE.BufferGeometry()),
      points = [];
    for (let i = 0; i < 380; i++)
      points.push(
        Math.sin(i * 27.14) * 80,
        -Math.abs(Math.cos(i * 3.4)) * 90,
        Math.cos(i * 17.8) * 80,
      );
    sediment.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(points, 3),
    );
    const motes = new THREE.Points(
      sediment,
      keep(
        new THREE.PointsMaterial({
          color: "#b0a97b",
          size: 0.14,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        }),
      ),
    );
    root.add(motes);
    const radarPaths = [-1, 1].map((side) => {
      const points = [[0, 75]];
      for (let z = -135; z > AMAZON_LAYOUT.minRouteZ; z -= 20) {
        const ch = amazonChannels(z).find((c) => c.side === side);
        points.push([ch.center, z]);
      }
      points.push([0, -2265]);
      return points;
    });
    const centralPath = [];
    for (let z = -185; z >= AMAZON_LAYOUT.islandMinZ + 35; z -= 20)
      centralPath.push([amazonCentralChannel(z).center, z]);
    radarPaths.push(centralPath);
    for (const z of AMAZON_LAYOUT.crossings) {
      const channels = amazonChannels(z);
      radarPaths.push([
        [channels[0].center, z],
        [amazonCentralChannel(z).center, z],
        [channels[1].center, z],
      ]);
    }
    for (const site of AMAZON_LAYOUT.sidePools) {
      const points = [];
      for (
        let z = site.z - site.halfLength;
        z <= site.z + site.halfLength;
        z += 10
      ) {
        const branch = amazonWaterways(z).find((c) => c.id === site.id);
        const main = amazonChannels(z).find((c) => c.side === site.side);
        points.push([branch?.center ?? main.center, z]);
      }
      radarPaths.push(points);
    }
    let sharedNavigation;
    const borrowNavigation = (options) => {
      sharedNavigation ||= createStalkerNavigation(options);
      return createStalkerNavigationView(sharedNavigation);
    };
    const stalkers = [
      createAmazonStalker(root, {
        createModel: createIpupiara,
        concealment: riverbed.concealment,
        createNavigation: borrowNavigation,
      }),
    ];
    stalkers[0].id = "ipupiara_roaming";
    const stalker = createAmazonStalkerFleet(stalkers, {
      navigation: () => sharedNavigation,
    });
    keep({ dispose: stalker.dispose });
    return scope.finish({
      root,
      stalker,
      stalkers,
      concealment: riverbed.concealment,
      rewardAnchor(random = Math.random) {
        const z = -190 - random() * 2070,
          waterways = amazonWaterways(z),
          channel =
            waterways[
              Math.min(
                waterways.length - 1,
                Math.floor(random() * waterways.length),
              )
            ],
          x =
            channel.center +
            (random() - 0.5) * Math.min(65, channel.halfWidth * 0.5);
        const depth = Math.min(
          -amazonSeabedHeight(x, z) - 12,
          28 + random() * 620,
        );
        return new THREE.Vector3(x, -depth, z);
      },
      colliders,
      navigationColliders: colliders,
      barriers: floatingWood.colliders,
      obstacles: [],
      heightAt: createAmazonHeightSampler(),
      landmarks: AMAZON_BIOMES.map((b) => ({
        name: b.name,
        position: new THREE.Vector3(...b.anchor),
      })),
      radarPaths,
      seedRun: seeds.run,
      siltDrift,
      update(t, position, _dt, _quality, _camera, reducedMotion = false) {
        time.value = reducedMotion ? 0 : t;
        // 仅限制横向地板片的远处提交；实际接触采样和实体不随可见性变化。
        const floorRange = position.y > -8 ? 760 : 420;
        for (const chunk of floorChunks)
          chunk.mesh.visible =
            Math.hypot(chunk.x - position.x, chunk.z - position.z) <
            floorRange + chunk.radius;
        waterSurface.update(position);
        forest.update(t, position, reducedMotion);
        riverbed.update(reducedMotion ? 0 : t, position);
        seeds.update(t, position, reducedMotion);
        floatingWood.update(t, position, reducedMotion);
        waterlilies.update(t, position, reducedMotion);
        motes.position.copy(position);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        root.removeFromParent();
        root.traverse((n) => {
          if (n.isInstancedMesh) n.dispose();
        });
        for (const r of resources) r.dispose();
        resources.clear();
        colliders.length = 0;
        floatingWood.colliders.length = 0;
        root.clear();
      },
    });
  } finally {
    scope.close();
  }
}
