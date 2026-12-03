import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { broadLeafGeometry } from "./amazon_forest.js";
import { addLeafDetail } from "./ocean_visuals.js";
import {
  AMAZON_WORLD as W,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";

const SWAY = 0.18;

/** 同根长叶向上生长再外弯；保留原叶中脊、叶缘和叶脉UV，不用竖直圆柱冒充草丛。 */
export function amazonThicketGeometry(kind) {
  if (kind !== "ribbon" && kind !== "broad")
    throw new Error("Unknown Amazon thicket kit");
  const parts = [],
    leaves = kind === "ribbon" ? 13 : 11;
  for (let i = 0; i < leaves; i++) {
    const g = broadLeafGeometry(1, 0.19),
      p = g.attributes.position;
    const angle = i * 2.39996 + Math.sin(i * 5.7) * 0.12;
    const height = kind === "ribbon" ? 17 + (i % 5) * 1.6 : 10 + (i % 4) * 2;
    const reach =
      kind === "ribbon" ? 5.8 + (i % 4) * 0.95 : 7.5 + (i % 4) * 0.85;
    const half =
      kind === "ribbon" ? 0.65 + (i % 3) * 0.23 : 1.7 + (i % 3) * 0.32;
    const colors = new Float32Array(p.count * 3),
      color = new THREE.Color();
    for (let v = 0; v < p.count; v++) {
      const t = p.getZ(v),
        across = (p.getX(v) / 0.19) * half;
      const radial = reach * (0.12 * t + 0.88 * t * t);
      const y = height * (t - 0.08 * t * t) + p.getY(v) * half * 1.6;
      p.setXYZ(
        v,
        across * Math.cos(angle) + radial * Math.sin(angle),
        y,
        -across * Math.sin(angle) + radial * Math.cos(angle),
      );
      color
        .setRGB(0.63 + 0.31 * t, 0.68 + 0.3 * t, 0.58 + 0.3 * t)
        .multiplyScalar(0.88 + (i % 4) * 0.035)
        .toArray(colors, v * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  const result = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  result.computeBoundingBox();
  result.computeBoundingSphere();
  result.setAttribute(
    "thicketInvHeight",
    new THREE.Float32BufferAttribute(
      new Float32Array(result.attributes.position.count).fill(
        1 / result.boundingBox.max.y,
      ),
      1,
    ),
  );
  result.userData.thicketKind = kind;
  return result;
}

function materialFor(clock) {
  const material = addLeafDetail(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.93,
      side: THREE.DoubleSide,
    }),
  );
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.amazonThicketTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float amazonThicketTime;
attribute float thicketInvHeight;`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
float amazonThicketSway = sin(amazonThicketTime * 0.65) * ${SWAY};
#ifdef USE_INSTANCING
amazonThicketSway *= cos(instanceMatrix[3].x * 0.031 + instanceMatrix[3].z * 0.019) / max(length(instanceMatrix[0].xyz), 0.000001);
#endif
objectNormal.y -= amazonThicketSway * 2.0 * position.y * thicketInvHeight * thicketInvHeight * objectNormal.x;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed.x += amazonThicketSway * pow(position.y * thicketInvHeight, 2.0);`,
      );
  };
  material.customProgramCacheKey = () => `${key}_amazon_volumetric_thickets_v1`;
  return material;
}

function habitatAt(x, z) {
  if (
    AMAZON_LAYOUT.basins.some(
      (b) =>
        Math.abs(x - b.home[0]) < b.outerHalfWidth &&
        Math.abs(z - b.z) < b.outerHalfLength,
    )
  )
    return "deep_basin";
  if (
    amazonWaterways(z).some(
      (c) => c.tributary && Math.abs(x - c.center) < c.halfWidth,
    )
  )
    return "side_pool";
  const island = amazonIslandBounds(z);
  return island && x > island.left && x < island.right
    ? "root_gallery"
    : "river_arm";
}
function ceilingAt(x, z) {
  const cap = amazonIslandBounds(z);
  return cap && x > cap.left && x < cap.right
    ? amazonIslandCeiling(x, z)
    : W.surfaceY;
}

// 已有近床鱼群的真实活动区；不挪动动物，只让连续植丛与它们的原水道相遇。
const LIVING_GROVES = [
  [-382.6, -369],
  [427.9, -945],
  [36.8, -1270],
  [-326.4, -855],
  [461.2, -1730],
  [-51.7, -680],
];
const DEEP_GROVES = [
  [-78, -932],
  [78, -868],
  [-494.0123414330615, -1532],
  [-338.0123414330615, -1468],
  [357.4795396354455, -1850],
  [377.4795396354455, -2180],
];
function* patches() {
  for (let z = W.minZ + 42; z < 85; z += 44)
    for (let x = W.minX + 30; x < W.maxX - 30; x += 44) {
      const growth =
        Math.sin(x * 0.013 + z * 0.009) * 0.7 +
        Math.sin(z * 0.017 - x * 0.007) * 0.45;
      if (growth > -0.66) yield { x, z, priority: false };
    }
  for (const [x, z] of LIVING_GROVES) yield { x, z, priority: true };
  for (const [x, z] of DEEP_GROVES) yield { x, z, priority: true, crown: true };
}

/** 软植被没有碰撞体；共享现有床面采样/纹理，构造和时钟均由原河床生命周期持有。 */
export function* createAmazonThickets(
  root,
  resources,
  chunks,
  { surface, clock = { value: 0 } },
) {
  const keep = (item) => (resources.add(item), item);
  const kits = {
    ribbon: keep(amazonThicketGeometry("ribbon")),
    broad: keep(amazonThicketGeometry("broad")),
  };
  const material = keep(materialFor(clock));
  const cells = new Map(),
    dummy = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0),
    normal = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    point = new THREE.Vector3(),
    box = new THREE.Box3(),
    size = new THREE.Vector3(),
    floor = {},
    footprint = {};
  let seed = 0x61a6b721,
    attempts = 0;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const patch of patches())
    for (let n = 0; n < 9; n++) {
      if (patch.crown && n >= 4) continue;
      const angle = n * 2.39996 + random() * 0.4,
        r = n === 0 ? 0 : 10 + Math.sqrt(n / 8) * 11;
      // 深盆高冠分立在真实鱼群两侧，中央保留约十余米视觉缺口。
      const x =
          patch.x + (patch.crown ? (n % 2 ? 24 : -24) : Math.cos(angle) * r),
        z = patch.z + (patch.crown ? (n < 2 ? -18 : 18) : Math.sin(angle) * r);
      surface.sample(x, z, floor);
      const slope = Math.hypot(floor.dx, floor.dz),
        nursery = z >= -120;
      if (
        floor.y > -12 ||
        slope > 3.5 ||
        ceilingAt(x, z) - floor.y < 10 ||
        Math.hypot(x, z - 75) < 74
      )
        continue;
      const channel = amazonWaterways(z).find(
          (c) => Math.abs(x - c.center) < c.halfWidth,
        ),
        central = amazonCentralChannel(z);
      if (
        !patch.priority &&
        n % 3 !== 0 &&
        Math.min(
          channel ? Math.abs(x - channel.center) : Infinity,
          Math.abs(x - central.center),
        ) < 11
      )
        continue;
      let kind = patch.priority || random() < 0.55 ? "ribbon" : "broad";
      if (slope > 1.2 || nursery) kind = "broad";
      if (patch.crown && slope > 1.2) continue;
      const geometry = kits[kind],
        desired = patch.crown
          ? 38 + random() * 6
          : nursery
            ? 9.5
            : slope > 1.2
              ? 9.5 + random()
              : kind === "ribbon"
                ? (patch.priority ? 23 : 18) +
                  random() * (patch.priority ? 3 : 8)
                : 10 + random() * 7;
      normal.set(-floor.dx, 1, -floor.dz).normalize();
      dummy.quaternion.setFromUnitVectors(up, normal);
      turn.setFromAxisAngle(up, random() * Math.PI * 2);
      dummy.quaternion.multiply(turn);
      dummy.position.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      box.makeEmpty();
      const raw = geometry.attributes.position;
      for (let vertex = 0; vertex < raw.count; vertex++)
        box.expandByPoint(
          point.fromBufferAttribute(raw, vertex).applyMatrix4(dummy.matrix),
        );
      box.getSize(size);
      let scale = Math.min(
        desired / box.max.y,
        (patch.crown ? 38 : 24) / Math.max(size.x, size.z),
        (ceilingAt(x, z) - floor.y - 1.0) / box.max.y,
      );
      let fitted = false;
      for (let retry = 0; retry < 2 && !fitted; retry++) {
        dummy.position.set(x, floor.y + 0.1, z);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        box.copy(geometry.boundingBox).applyMatrix4(dummy.matrix);
        if (
          box.max.y - dummy.position.y < 8 ||
          Math.max(box.max.x - box.min.x, box.max.z - box.min.z) < 11.5
        )
          break;
        const p = geometry.attributes.position,
          inv = geometry.attributes.thicketInvHeight;
        fitted = true;
        let actualPeak = -Infinity;
        for (let v = 0; v < p.count && fitted; v++)
          for (const sway of [-1, 0, 1]) {
            point.fromBufferAttribute(p, v);
            point.x += ((sway * SWAY) / scale) * (point.y * inv.getX(v)) ** 2;
            point.applyMatrix4(dummy.matrix);
            actualPeak = Math.max(actualPeak, point.y - dummy.position.y);
            if (
              point.y < surface.sample(point.x, point.z, footprint).y - 0.12 ||
              point.y > ceilingAt(point.x, point.z) - 0.5
            ) {
              fitted = false;
              break;
            }
          }
        if (fitted && actualPeak < (patch.crown ? 34 : 8)) {
          fitted = false;
          break;
        }
        if (!fitted) scale *= 0.86;
      }
      if (fitted) {
        const key = `${kind}/${patch.crown ? "canopy" : "regular"}/${Math.floor(x / 96)}/${Math.floor(floor.y / 72)}/${Math.floor(z / 96)}`;
        if (!cells.has(key))
          cells.set(key, {
            kind,
            deepCanopy: Boolean(patch.crown),
            items: [],
            habitats: new Set(),
            bounds: new THREE.Box3(),
          });
        const cell = cells.get(key);
        cell.habitats.add(habitatAt(x, z));
        cell.items.push({
          matrix: dummy.matrix.clone(),
          color: new THREE.Color(
            ["#5e894c", "#739951", "#4c783e", "#869c54"][
              Math.floor(random() * 4)
            ],
          ),
        });
        cell.bounds.union(box.expandByScalar(0.27));
      }
      if (++attempts % 24 === 0) yield "volumetric-river-thickets";
    }
  for (const cell of cells.values()) {
    const mesh = new THREE.InstancedMesh(
      kits[cell.kind],
      material,
      cell.items.length,
    );
    mesh.name = `amazon_thicket_${cell.kind}`;
    mesh.userData.softVegetation = true;
    mesh.userData.deepCanopy = cell.deepCanopy;
    mesh.userData.thicketKind = cell.kind;
    mesh.userData.habitats = [...cell.habitats];
    cell.items.forEach((item, i) => {
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, item.color);
    });
    mesh.boundingBox = cell.bounds;
    mesh.boundingSphere = cell.bounds.getBoundingSphere(new THREE.Sphere());
    root.add(mesh);
    const { center, radius } = mesh.boundingSphere;
    chunks.push({
      group: mesh,
      x: center.x,
      y: center.y,
      z: center.z,
      range: 165 + radius,
    });
  }
  yield "river-thickets-batches";
}
