import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  AMAZON_LAYOUT,
  AMAZON_WORLD,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonSeabedHeight,
  amazonWaterways,
} from "./amazon_config.js";

// 与可见河床共用网格三角形的插值方式。凸岸顶不能用两顶点间的解析高度摆木头。
export function createAmazonBedTriangleSampler() {
  const heights = new Map();
  const x0 = AMAZON_WORLD.minX - 30,
    z0 = AMAZON_WORLD.minZ,
    dz = 65 / 22;
  function vertex(i, j) {
    const key = i + j * 512;
    if (!heights.has(key))
      heights.set(key, amazonSeabedHeight(x0 + i * 4, z0 + j * dz));
    return heights.get(key);
  }
  return (x, z, sample) => {
    const u = (x - x0) / 4,
      v = (z - z0) / dz;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j;
    const east = vertex(i + 1, j),
      south = vertex(i, j + 1);
    if (a + b <= 1) {
      const corner = vertex(i, j);
      sample.dx = (east - corner) / 4;
      sample.dz = (south - corner) / dz;
      sample.y = corner + a * (east - corner) + b * (south - corner);
    } else {
      const corner = vertex(i + 1, j + 1);
      sample.dx = (corner - south) / 4;
      sample.dz = (corner - east) / dz;
      sample.y =
        corner + (1 - a) * (south - corner) + (1 - b) * (east - corner);
    }
    return sample;
  };
}

// 成束露根从同一处坡肩伸出；内弯沉木随缓流沉在低处，各占特定地貌。
export function amazonBankStations() {
  const sites = [];
  function site(habitat, form, x, z, sign = 1) {
    sites.push({ habitat, form, x, z, sign });
  }
  for (const [x, z, form, sign] of [
    [-183, -309, "fan", -1],
    [-114, -309, "wrack", 1],
    [-207, -432, "fan", 1],
    [-153, -435, "drift", -1],
    [-113, -455, "fan", -1],
    [-138, -491, "wrack", 1],
    [-151, -533, "fan", 1],
    [-185, -574, "drift", -1],
    [45, -442, "fan", 1],
    [10, -511, "drift", -1],
  ])
    site("root_gallery", form, x, z, sign);
  for (const [z, side, form] of [
    [-735, -1, "fan"],
    [-1035, 1, "wrack"],
    [-1275, -1, "fan"],
    [-1510, 1, "drift"],
    [-1690, -1, "fan"],
    [-1870, 1, "wrack"],
    [-2045, -1, "drift"],
    [-2145, 1, "fan"],
  ]) {
    const c = amazonCentralChannel(z);
    site("root_gallery", form, c.center + side * (c.halfWidth + 22), z, side);
  }
  for (const [z, side, bank, form] of [
    [-108, -1, -1, "wrack"],
    [-181, 1, 1, "drift"],
    [-255, -1, -1, "fan"],
    [-360, 1, 1, "fan"],
    [-552, 1, 1, "wrack"],
    [-618, -1, -1, "drift"],
    [-788, 1, 1, "wrack"],
    [-895, -1, -1, "fan"],
    [-1145, 1, 1, "drift"],
    [-1280, -1, -1, "wrack"],
    [-1450, 1, 1, "fan"],
    [-1560, -1, -1, "drift"],
    [-1790, -1, -1, "fan"],
    [-1930, 1, 1, "wrack"],
    [-2080, -1, -1, "wrack"],
    [-2248, 1, 1, "drift"],
  ]) {
    const c = amazonWaterways(z).find((ch) => ch.side === side);
    site(
      "main_bend",
      form,
      c.center + bank * c.halfWidth * (form === "fan" ? 0.91 : 0.77),
      z,
      bank,
    );
  }
  for (const pool of AMAZON_LAYOUT.sidePools) {
    for (const [offset, bank, form] of [
      [-88, 1, "drift"],
      [0, 1, "fan"],
      [68, -1, "wrack"],
    ]) {
      const z = pool.z + offset;
      const c = amazonWaterways(z).find((ch) => ch.id === pool.id);
      site(
        "side_pool",
        form,
        c.center + pool.side * bank * c.halfWidth * 0.86,
        z,
        pool.side * bank,
      );
    }
  }
  for (const basin of AMAZON_LAYOUT.basins) {
    for (const [bank, along, form] of [
      [-1, -0.59, "fan"],
      [1, 0.32, "drift"],
      [-1, 0.81, "wrack"],
    ]) {
      const x =
        basin.home[0] +
        bank *
          (basin.flatHalfWidth +
            (basin.outerHalfWidth - basin.flatHalfWidth) * 0.49);
      site("lord_bank", form, x, basin.z + along * basin.flatHalfLength, bank);
    }
  }
  // 扩图后的两侧河臂和深潭坡脚增加交错根团，不让中段长距离只有裸泥。
  for (
    let z = -285, index = 0;
    z > AMAZON_WORLD.minZ + 100;
    z -= 126, index++
  ) {
    for (const channel of amazonWaterways(z)) {
      if (channel.tributary) continue;
      const bank = index % 2 ? -1 : 1;
      site(
        "main_bend",
        index % 3 ? "fan" : "wrack",
        channel.center + bank * channel.halfWidth * 0.84,
        z,
        bank,
      );
    }
  }
  for (const basin of AMAZON_LAYOUT.basins)
    for (const side of [-1, 1])
      for (const along of [-0.72, -0.15, 0.56])
        for (const band of [0.43, 0.83])
          site(
            "lord_bank",
            "fan",
            basin.home[0] + side * basin.flatHalfWidth * band,
            basin.z + along * basin.flatHalfLength,
            side,
          );
  // 林岛下方的高泥壁也有露根，不把生态细节只铺在远处平底或外岸。
  const bed = createAmazonBedTriangleSampler();
  for (let z = -250; z > AMAZON_LAYOUT.islandMinZ; z -= 98) {
    const bounds = amazonIslandBounds(z);
    if (!bounds) continue;
    for (let x = bounds.left - 10; x < bounds.right + 10; x += 48) {
      const at = bed(x, z, {}),
        slope = Math.hypot(at.dx, at.dz);
      if (at.y < -18 && slope > 0.9 && slope < 18)
        site(
          "root_gallery",
          "curtain",
          x,
          z,
          x < amazonCentralChannel(z).center ? -1 : 1,
        );
    }
  }
  return sites;
}

const groupForms = {
  curtain: [
    ["hanging", -13, 0, 1.3, 52, 1.2],
    ["hanging", 0, 2, 1.65, 41, 0.9],
    ["hanging", 12, -2, 1.1, 30, 0.65],
  ],
  // 模型、顺岸及下坡偏移（米）、转角、长度及半宽。
  fan: [
    ["buttress", 0, 0, 0.43, 36, 3.0],
    ["hanging", 3, 1, 1.35, 28, 1.95],
    ["hanging", -2, 2, 2.07, 22, 1.3],
    ["buttress", 10, 4, 0.82, 16, 1.2],
  ],
  drift: [
    ["wood", -9, 0, 0.19, 34, 2.35],
    ["wood", 17, 4, -0.65, 18, 1.35],
    ["hanging", 11, -2, 0.65, 15, 0.95],
  ],
  wrack: [
    ["wood", -12, 0, 0.16, 23, 1.6],
    ["hanging", -5, 4, -0.29, 28, 1.2],
    ["hanging", 6, 2, 0.27, 13, 0.85],
  ],
};

const normal = new THREE.Vector3(),
  across = new THREE.Vector3(),
  tangent = new THREE.Vector3();
const point = new THREE.Vector3(),
  scratch = {};
function frame(floor, x, z, direction, next) {
  floor(x, z, scratch);
  normal.set(-scratch.dx, 1, -scratch.dz).normalize();
  tangent
    .set(
      direction.x,
      direction.x * scratch.dx + direction.y * scratch.dz,
      direction.y,
    )
    .normalize();
  across.crossVectors(normal, tangent).normalize();
  return {
    x,
    z,
    ax: across.x,
    az: across.z,
    nx: normal.x,
    ny: normal.y,
    nz: normal.z,
    nextX: x + tangent.x * next,
    nextZ: z + tangent.z * next,
  };
}

// 保留 HF 根叉轮廓与 UV；长轴沿真实坡面弯曲，两端嵌入泥层。
function reliefGeometry(asset, floor, site, path, length, width, raised, curl) {
  const source = asset.geometry,
    p = source.attributes.position,
    box = source.boundingBox;
  const extentX = Math.max(box.max.x, -box.min.x),
    extentY = Math.max(box.max.y, -box.min.y);
  const centerZ = box.min.z,
    spanZ = box.max.z - centerZ;
  const frames = [],
    steps = 16,
    direction = new THREE.Vector2(),
    pos = new Float32Array(3 * p.count);
  let x = site.x,
    z = site.z;
  for (let j = 0; j <= steps; j++) {
    const angle = path.turn + curl * Math.sin((j / steps) * Math.PI);
    // 在实际坡面的切平面测量扇角；俯视角在陡壁上会把整束压成一排竖条。
    direction
      .copy(path.along)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(path.down, Math.sin(angle) * path.flat)
      .normalize();
    const f = frame(floor, x, z, direction, length / steps);
    frames.push(f);
    x = f.nextX;
    z = f.nextZ;
  }
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getZ(i) - centerZ) / spanZ, 0, 1);
    const j = Math.min(steps - 1, Math.floor(t * steps)),
      blend = t * steps - j;
    const a = frames[j],
      b = frames[j + 1],
      s = (p.getX(i) / extentX) * width;
    const px = THREE.MathUtils.lerp(a.x + a.ax * s, b.x + b.ax * s, blend);
    const pz = THREE.MathUtils.lerp(a.z + a.az * s, b.z + b.az * s, blend);
    const y = floor(px, pz, scratch).y;
    normal
      .set(
        THREE.MathUtils.lerp(a.nx, b.nx, blend),
        THREE.MathUtils.lerp(a.ny, b.ny, blend),
        THREE.MathUtils.lerp(a.nz, b.nz, blend),
      )
      .normalize();
    const exposed = THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0.025, 0.2);
    const lift =
      THREE.MathUtils.lerp(
        -0.46,
        0.18 + (0.78 * p.getY(i)) / extentY,
        exposed,
      ) * raised;
    point
      .set(px, y, pz)
      .addScaledVector(normal, lift)
      .toArray(pos, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(source.index);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", source.attributes.uv);
  geo.setAttribute("color", source.attributes.color);
  geo.computeVertexNormals();
  return geo;
}

export function* createAmazonBankRelief(root, resources, chunks, assets) {
  const floor = createAmazonBedTriangleSampler();
  for (const [index, station] of amazonBankStations().entries()) {
    const { x, z, sign, habitat, form } = station;
    const bed = floor(x, z, {});
    if (bed.y > -12) continue;
    const slope = Math.hypot(bed.dx, bed.dz);
    // 陡壁按实际坡向附着；平缓沉积带的长轴顺着河流走向。
    const downhill =
      slope > 0.3 ? Math.atan2(-bed.dz, -bed.dx) : sign * Math.PI * 0.08;
    const angle = downhill - (sign * Math.PI) / 2;
    const along = new THREE.Vector2(Math.cos(angle), Math.sin(angle));
    const down = new THREE.Vector2(Math.cos(downhill), Math.sin(downhill));
    const group = new THREE.Group();
    group.name = "amazon_bank_" + form;
    const pieces = new Map();
    for (const [kind, offset, drop, turn, len, width] of groupForms[form]) {
      const offset3 = frame(floor, x, z, along, offset);
      const base = frame(floor, offset3.nextX, offset3.nextZ, down, drop);
      const length = len * (0.83 + 0.29 * (0.5 + 0.5 * Math.sin(index * 2.37)));
      const geometry = reliefGeometry(
        assets[kind],
        floor,
        { x: base.nextX, z: base.nextZ },
        { along, down, turn, flat: 1 / Math.hypot(1, slope) },
        length,
        width,
        Math.min(1.3, width * 0.68),
        sign * 0.29,
      );
      if (!pieces.has(kind)) pieces.set(kind, []);
      pieces.get(kind).push(geometry);
    }
    for (const [kind, parts] of pieces) {
      const geometry = mergeGeometries(parts);
      resources.add(geometry);
      const mesh = new THREE.Mesh(geometry, assets[kind].material);
      mesh.name = "embedded_bank_" + kind + "_hf";
      group.add(mesh);
      for (const part of parts) part.dispose();
    }
    group.userData.habitat = habitat;
    group.userData.bedAnchor = [x, bed.y, z];
    root.add(group);
    chunks.push({ group, x, y: bed.y, z, range: 150 });
    yield "flood-scoured-banks";
  }
}
