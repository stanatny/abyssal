import * as THREE from "three";
import sword from "./assets/models/amazon_sword_foliage_hf_mesh.json" with { type: "json" };
import swordFar from "./assets/models/amazon_sword_foliage_far_hf_mesh.json" with { type: "json" };
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import { guardianLandmarkReserved } from "./penglai_landmark_sites.js";
import { besideSummitPath } from "./penglai_routes.js";
import {
  PENGLAI_WORLD as W,
  PENGLAI_BIXI,
  PENGLAI_BOSS_INSTANCES,
} from "./penglai_config.js";

const SWAY = 0.045;
const LIMIT = 80;
const CHUNK = 120;

/** 从既有莲床分布选三个水下侧袋，不绑定某张截图的世界坐标。 */
export function penglaiLotusPondweedSeeds(anchors) {
  if (!anchors.length) return [];
  const xs = anchors.map((a) => a.x),
    zs = anchors.map((a) => a.z),
    minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs),
    used = new Set();
  return [
    [0.68, 0.77],
    [0.23, 0.55],
    [0.83, 0.32],
  ].map(([u, v]) => {
    const x = minX + (maxX - minX) * u,
      z = minZ + (maxZ - minZ) * v;
    const source = anchors
      .filter((a) => !used.has(a.j))
      .reduce((a, b) =>
        Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b,
      );
    used.add(source.j);
    return { ...source, j: 1000 + source.j, sx: 0, sz: 0, lotus: true };
  });
}

/** 复用完整HF剑叶两档；只在原沉石旁形成有限软叶群落，不改变地图实体或随机序列。 */
export function createPenglaiPondweed(parent, keep, options) {
  const steps = createPenglaiPondweedSteps(parent, keep, options);
  let step;
  do step = steps.next();
  while (!step.done);
  return step.value;
}

/** 逐原群落让出主线程；取消时归还已经取得的几何和实例资源。 */
export function* createPenglaiPondweedSteps(
  parent,
  keep,
  { sites, stones, groundAt, prepareMaterial = createMaterialPreparation },
) {
  const root = new THREE.Group(),
    owned = [],
    preparations = [],
    meshes = [],
    batches = [],
    clock = { value: 0 };
  root.name = "penglai_pondweed_pockets";
  parent.add(root);
  let disposed = false,
    complete = false;
  const owner = keep({
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const mesh of meshes) mesh.dispose();
      for (const prepare of preparations) prepare.dispose();
      for (const resource of owned) resource.dispose();
      owned.length = 0;
      preparations.length = 0;
      meshes.length = 0;
      root.clear();
      batches.length = 0;
    },
  });
  const stats = {
    candidates: sites.length,
    count: 0,
    pockets: 0,
    lotusPockets: 0,
    batches: 0,
    rejected: 0,
    maxSway: SWAY,
    nearTriangles: sword.triangles,
    farTriangles: swordFar.triangles,
    geometryBytes: 0,
    textureSlots: 0,
    placements: [],
  };
  try {
    if (typeof groundAt !== "function")
      throw Error("Penglai pondweed requires rendered ground");
    const tiers = [sword, swordFar].map((packed) => {
      const geometry = decodeOrganicMesh(packed, null, (_x, y, _z, c) =>
        c.set(y < 0.08 ? 0x655b3c : 0x58783e),
      );
      geometry.deleteAttribute("skinIndex");
      geometry.deleteAttribute("skinWeight");
      owned.push(geometry);
      stats.geometryBytes +=
        geometry.index.array.byteLength +
        Object.values(geometry.attributes).reduce(
          (n, a) => n + a.array.byteLength,
          0,
        );
      return geometry;
    });
    const bounds = tiers[0].boundingBox.clone().union(tiers[1].boundingBox);
    const points = [],
      roots = [],
      vector = new THREE.Vector3(),
      sample = new THREE.Vector3(),
      matrix = new THREE.Matrix4(),
      rotation = new THREE.Quaternion();
    for (const geometry of tiers) {
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i);
        points.push(v);
        if (v.y <= bounds.min.y + 0.04)
          roots.push({ point: v, tier: geometry === tiers[0] ? 0 : 1 });
      }
      const idx = geometry.index.array;
      for (let t = 0; t < idx.length; t += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(p, idx[t]),
          b = new THREE.Vector3().fromBufferAttribute(p, idx[t + 1]),
          c = new THREE.Vector3().fromBufferAttribute(p, idx[t + 2]);
        points.push(
          a
            .clone()
            .add(b)
            .add(c)
            .multiplyScalar(1 / 3),
          a.clone().add(b).multiplyScalar(0.5),
          b.clone().add(c).multiplyScalar(0.5),
          c.clone().add(a).multiplyScalar(0.5),
        );
      }
    }
    const cells = new Map();
    function fit(x, z, yaw, scale) {
      const dx = groundAt(x + 0.5, z) - groundAt(x - 0.5, z),
        dz = groundAt(x, z + 0.5) - groundAt(x, z - 0.5);
      if (!Number.isFinite(dx + dz) || Math.hypot(dx, dz) > 0.5) return null;
      rotation
        .setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(-dx, 1, -dz).normalize(),
        )
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            yaw,
          ),
        );
      matrix.compose(
        new THREE.Vector3(x, 0, z),
        rotation,
        new THREE.Vector3(scale, scale, scale),
      );
      for (let i = 0; i < 16; i++)
        matrix.elements[i] = Math.fround(matrix.elements[i]);
      let y = -Infinity;
      // 完整近远顶点及三角内点支撑；风振也参与真实床面的同源采样。
      for (const point of points)
        for (const phase of [-1, 0, 1]) {
          sample.copy(point);
          sample.x +=
            ((phase * SWAY) / scale) *
            THREE.MathUtils.clamp((sample.y - 0.08) / 0.92, 0, 1) ** 2;
          sample.applyMatrix4(matrix);
          const floor = groundAt(sample.x, sample.z);
          if (!Number.isFinite(floor)) return null;
          y = Math.max(y, floor - sample.y);
        }
      y += 0.025;
      matrix.elements[13] = Math.fround(y);
      const box = bounds
        .clone()
        .applyMatrix4(matrix)
        .expandByScalar(SWAY + 0.002);
      if (
        box.min.x < W.minX ||
        box.max.x > W.maxX ||
        box.min.z < W.minZ ||
        box.max.z > W.maxZ ||
        box.max.y > W.surfaceY - 0.65
      )
        return null;
      const center = box.getCenter(new THREE.Vector3()),
        radius = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
      if (
        guardianLandmarkReserved(center.x, center.z, radius + 12) ||
        besideSummitPath(center.x, center.z, radius + 10) ||
        Math.hypot(center.x - PENGLAI_BIXI.x, center.z - PENGLAI_BIXI.z) <
          78 + radius
      )
        return null;
      if (Math.abs(center.x) < 20 + radius && center.z < 40 && center.z > -750)
        return null;
      for (const lord of PENGLAI_BOSS_INSTANCES) {
        vector.fromArray(lord.home);
        if (box.distanceToPoint(vector) < lord.radius + 12) return null;
      }
      for (const stone of stones)
        if (
          Math.hypot(center.x - stone.x, center.z - stone.z) <
          radius + Math.max(stone.sx, stone.sz) + 0.6
        )
          return null;
      const rootMinimums = [Infinity, Infinity];
      for (const { point, tier } of roots) {
        sample.copy(point).applyMatrix4(matrix);
        const gap = sample.y - groundAt(sample.x, sample.z);
        if (gap > 0.28 || gap < 0.002) return null;
        rootMinimums[tier] = Math.min(rootMinimums[tier], gap);
      }
      if (rootMinimums.some((gap) => gap > 0.08)) return null;
      return { matrix: matrix.clone(), bounds: box };
    }
    for (const site of sites) {
      const ground = groundAt(site.x, site.z);
      if (!Number.isFinite(ground) || ground < -85 || ground > W.surfaceY - 6) {
        stats.rejected++;
        continue;
      }
      let planted = false;
      for (
        let member = 0;
        member < (site.lotus ? 4 : 2) && stats.count < LIMIT;
        member++
      ) {
        const yaw = site.j * 2.399 + member * 0.69,
          height = 2.8 + ((site.j + member) % 7) * 0.4,
          reach =
            (Math.hypot(
              bounds.max.x - bounds.min.x,
              bounds.max.z - bounds.min.z,
            ) *
              height) /
            2;
        for (let direction = 0; direction < 2; direction++) {
          const a = yaw + direction * Math.PI,
            offset = site.lotus
              ? 2.6 + member * 0.4
              : Math.max(site.sx, site.sz) + reach + 1.4,
            x = Math.fround(site.x + Math.cos(a) * offset),
            z = Math.fround(site.z + Math.sin(a) * offset);
          let accepted;
          for (const shrink of [1, 0.86, 0.74]) {
            accepted = fit(x, z, a, height * shrink);
            if (accepted) break;
          }
          if (!accepted) continue;
          const key = `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
          if (!cells.has(key))
            cells.set(key, { matrices: [], bounds: new THREE.Box3() });
          const cell = cells.get(key);
          cell.matrices.push(accepted.matrix);
          cell.bounds.union(accepted.bounds);
          stats.count++;
          planted = true;
          stats.placements.push({
            site: site.j,
            origin: site.lotus ? "lotus_bed" : "old_rock",
            matrix: accepted.matrix.toArray(),
            bounds: [
              accepted.bounds.min.toArray(),
              accepted.bounds.max.toArray(),
            ],
          });
          break;
        }
      }
      if (planted) {
        stats.pockets++;
        if (site.lotus) stats.lotusPockets++;
      } else stats.rejected++;
      yield "pondweed-fit";
    }
    const subscribers = [new Set(), new Set()];
    function material(tier, fade) {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0,
      });
      m.name = `penglai_pondweed_${tier ? "far" : "near"}_hf_surface`;
      owned.push(m);
      subscribers[tier].add(m);
      m.onBeforeCompile = (s) => {
        s.uniforms.penglaiPondweedTime = clock;
        s.uniforms.penglaiPondweedFade = fade;
        s.uniforms.penglaiPondweedTier = { value: tier };
        s.vertexShader = s.vertexShader
          .replace(
            "#include <common>",
            "#include <common>\nuniform float penglaiPondweedTime;",
          )
          .replace(
            "#include <beginnormal_vertex>",
            `#include <beginnormal_vertex>
float pwHeight=clamp((position.y-.08)/.92,0.,1.);
float pwScale=max(length(instanceMatrix[0].xyz),.000001);
float pwPhase=instanceMatrix[3].x*.019+instanceMatrix[3].z*.013;
float pwWind=smoothstep(0.,4.,penglaiPondweedTime)*(.8*sin(penglaiPondweedTime*.285599332+pwPhase)+.2*sin(penglaiPondweedTime*.128228271+pwPhase*1.3))*min(.045,pwScale*.012)/pwScale;
objectNormal.y-=2.*pwWind*pwHeight/.92*objectNormal.x;`,
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\ntransformed.x+=pwWind*pwHeight*pwHeight;",
          );
        s.fragmentShader =
          "uniform float penglaiPondweedFade;uniform float penglaiPondweedTier;\n" +
          s.fragmentShader;
        s.fragmentShader = s.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
float pwDither=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
if(penglaiPondweedTier<.5 ? pwDither>=penglaiPondweedFade : pwDither<penglaiPondweedFade) discard;`,
        );
      };
      m.customProgramCacheKey = () => "penglai_pondweed_sword_wind_lod_v1";
      return m;
    }
    for (const cell of cells.values()) {
      const group = new THREE.Group(),
        fade = { value: 0 },
        sphere = cell.bounds.getBoundingSphere(new THREE.Sphere()),
        pair = [];
      group.name = "penglai_pondweed_pocket";
      root.add(group);
      for (let tier = 0; tier < 2; tier++) {
        const mesh = new THREE.InstancedMesh(
          tiers[tier],
          material(tier, fade),
          cell.matrices.length,
        );
        mesh.name = `penglai_pondweed_${tier ? "far" : "near"}`;
        mesh.userData.softVegetation = true;
        cell.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.boundingBox = cell.bounds.clone();
        mesh.boundingSphere = sphere.clone();
        mesh.visible = tier === 1;
        let released = false;
        const original = mesh.dispose.bind(mesh);
        mesh.dispose = () => {
          if (!released) {
            released = true;
            original();
          }
        };
        meshes.push(mesh);
        pair.push(mesh);
        group.add(mesh);
      }
      batches.push({ group, near: pair[0], far: pair[1], fade, sphere });
      yield "pondweed-batch";
    }
    stats.batches = batches.length;
    if (stats.count)
      for (let tier = 0; tier < 2; tier++) {
        const prepare = prepareMaterial(
          [
            {
              name: "color",
              url: new URL(
                `./assets/models/amazon_sword_foliage${tier ? "_far" : ""}_hf_color.webp`,
                import.meta.url,
              ),
              colorSpace: THREE.SRGBColorSpace,
              apply(texture) {
                for (const m of subscribers[tier]) {
                  m.map = texture;
                  m.vertexColors = false;
                  m.needsUpdate = true;
                }
              },
            },
          ],
          (ready) => {
            for (const m of subscribers[tier]) m.userData.texturesReady = ready;
          },
        );
        preparations.push(prepare);
        stats.textureSlots++;
      }
    const prepare = (options) =>
      disposed
        ? Promise.resolve(false)
        : Promise.all(preparations.map((p) => p(options))).then((all) =>
            all.every(Boolean),
          );
    void prepare();
    complete = true;
    return {
      root,
      stats,
      prepare,
      update(t, position, highQuality = true, reducedMotion = false) {
        if (disposed) return;
        clock.value = reducedMotion ? 0 : t;
        for (const batch of batches) {
          const d = Math.max(
            0,
            batch.sphere.center.distanceTo(position) - batch.sphere.radius,
          );
          batch.group.visible = d < (highQuality ? 400 : 280);
          const start = highQuality ? 48 : 30,
            end = highQuality ? 78 : 52;
          batch.fade.value = 1 - THREE.MathUtils.smoothstep(d, start, end);
          batch.near.visible = batch.fade.value > 0;
          batch.far.visible = batch.fade.value < 1;
        }
      },
      dispose: () => owner.dispose(),
    };
  } finally {
    if (!complete) owner.dispose();
  }
}
