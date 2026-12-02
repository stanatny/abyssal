import * as THREE from "three";
import { AMAZON_LAYOUT } from "./amazon_config.js";
import { createAmazonBedTriangleSampler } from "./amazon_bank_relief.js";

// 三座深潭的岸线有数百米高差。粗砾顺内侧坡脚落积，较高的泥砾透镜嵌入外壁；
// 一个透镜由上游较大的泥块和渐小、分岔的砾尾组成，相邻深度保留横向缺口。
export function* createAmazonBasinAprons(root, chunks, cobble) {
  const floor = createAmazonBedTriangleSampler(),
    beds = new Map(),
    at = {};
  const direction = new THREE.Vector3(),
    across = new THREE.Vector3(),
    normal = new THREE.Vector3();
  const orientation = new THREE.Matrix4(),
    rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(),
    position = new THREE.Vector3(),
    tint = new THREE.Color();
  const tones = ["#e3d5b0", "#ac9c80", "#cec6aa", "#a88968", "#c8b390"];
  let seed = 0xa9f310;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function clast(x, z, size, heading) {
    floor(x, z, at);
    if (at.y > -14) return;
    normal.set(-at.dx, 1, -at.dz).normalize();
    direction
      .set(Math.cos(heading), 0, Math.sin(heading))
      .addScaledVector(
        normal,
        -Math.cos(heading) * normal.x - Math.sin(heading) * normal.z,
      )
      .normalize();
    across.crossVectors(direction, normal).normalize();
    orientation.makeBasis(direction, normal, across);
    rotation.setFromRotationMatrix(orientation);
    // 泥壁只有卵石受蚀的正面露出来；平坦坡脚则留较完整的滚石轮廓。
    const steep = 1 - normal.y,
      height = Math.min(1.18, size * (0.32 - 0.16 * steep));
    scale.set(size, height / 0.3, size * (0.49 + 0.31 * random()));
    position
      .set(x, at.y, z)
      .addScaledVector(normal, -height * (0.32 + 0.33 * steep));
    const key = [
      Math.floor(x / 64),
      Math.floor(at.y / 52),
      Math.floor(z / 65),
    ].join(",");
    if (!beds.has(key)) beds.set(key, { positions: [], colors: [] });
    const batch = beds.get(key);
    batch.positions.push(
      new THREE.Matrix4().compose(position, rotation, scale),
    );
    batch.colors.push(
      tint.set(tones[Math.floor(random() * tones.length)]).clone(),
    );
  }
  function strand(x, z, acrossX, length, large) {
    const parts = 6 + Math.floor(random() * 5);
    for (let j = 0; j < parts; j++) {
      const t = j / (parts - 1),
        fz = z + (t - 0.5) * length + random() * 3;
      const fx =
        x + (t - 0.5) * acrossX + Math.sin(t * Math.PI * 1.4) * acrossX * 0.32;
      floor(fx, fz, at);
      const spread = (1.5 + random() * 4) / Math.hypot(1, at.dx);
      const size = large * (1 - 0.58 * t) * (0.73 + 0.48 * random());
      clast(fx + (random() - 0.5) * spread, fz, size, random() * Math.PI);
      if ((j === 1 || j === parts - 3) && random() > 0.25)
        clast(fx + spread * 1.1, fz + 3.7, size * 0.56, random() * Math.PI);
    }
  }
  for (const basin of AMAZON_LAYOUT.basins) {
    for (const side of [-1, 1]) {
      for (const tier of [0.18, 0.48, 0.78]) {
        let z = basin.z - basin.flatHalfLength + random() * 37;
        while (z < basin.z + basin.flatHalfLength) {
          const width = basin.outerHalfWidth - basin.flatHalfWidth;
          const offset = tier + (random() - 0.5) * 0.14;
          const x =
            basin.home[0] + side * (basin.flatHalfWidth + width * offset);
          strand(
            x,
            z,
            side * width * (random() - 0.5) * 0.16,
            18 + random() * 28,
            3.0 + random() * 2.6,
          );
          z += 56 + random() * 54;
        }
      }
    }
    // 蛇潭东岸的冲槽在长泥台处放缓，两股粗砾尾在这里错开交汇。
    if (basin.kind === "yacumama") {
      strand(-145, -1610, 12, 48, 6.8);
      strand(-138, -1582, -7, 26, 4.6);
    }
    yield "deep-basin-mud-lenses";
  }
  for (const batch of beds.values()) {
    const mesh = new THREE.InstancedMesh(
      cobble.farGeometry,
      cobble.material,
      batch.positions.length,
    );
    for (const [i, m] of batch.positions.entries()) {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, batch.colors[i]);
    }
    mesh.computeBoundingSphere();
    mesh.name = "embedded_bank_cobble_hf";
    root.add(mesh);
    // 河床构造事务统一遍历并释放所有实例缓冲。
    const { center, radius } = mesh.boundingSphere;
    chunks.push({
      group: mesh,
      x: center.x,
      y: center.y,
      z: center.z,
      range: Math.min(150, 92 + radius),
    });
  }
}
