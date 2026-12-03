import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { broadLeafGeometry } from "./amazon_forest.js";
import { addLeafDetail } from "./ocean_visuals.js";
import {
  AMAZON_WORLD as W,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";
import { createAmazonPlantSurfaceSteps } from "./amazon_plant_surface.js";

// 低层真实曲叶交叠成毯；根部在同一株附近，叶中脊、叶缘和尖端保持独立立体轮廓。
export function amazonCarpetGeometry() {
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const length = 4.5 + (i % 4) * 0.46,
      width = length * (i % 3 ? 0.27 : 0.21),
      leaf = broadLeafGeometry(length, width),
      angle = i * 2.39996 + Math.sin(i * 7.1) * 0.14;
    leaf.rotateX(-0.045 - (i % 3) * 0.018);
    leaf.rotateY(angle);
    leaf.translate(Math.sin(angle) * 0.2, 0, Math.cos(angle) * 0.2);
    const colors = new Float32Array(leaf.attributes.position.count * 3);
    colors.fill(0.84 + (i % 4) * 0.045);
    leaf.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(leaf);
  }
  const result = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

function sequence(index, base) {
  let value = 0,
    f = 1 / base;
  while (index > 0) {
    value += f * (index % base);
    index = Math.floor(index / base);
    f /= base;
  }
  return value;
}

/** 河床切面上的实际叶毯；覆盖航道中心和陡岸，软叶不添加实体障碍。 */
export function* createAmazonGroundCover(root, resources, chunks) {
  const keep = (item) => (resources.add(item), item),
    surface = yield* createAmazonPlantSurfaceSteps(resources),
    geometry = keep(amazonCarpetGeometry()),
    material = keep(
      addLeafDetail(
        new THREE.MeshStandardMaterial({
          color: "#ffffff",
          vertexColors: true,
          roughness: 0.94,
          side: THREE.DoubleSide,
        }),
      ),
    );
  surface.decorate(material);
  const cells = new Map(),
    dummy = new THREE.Object3D(),
    normal = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    turn = new THREE.Quaternion(),
    proposedBox = new THREE.Box3(),
    floor = {},
    centerFloor = {};
  const colors = ["#65884a", "#739650", "#4e7941", "#82a159", "#5f8e48"];
  let seed = 0xaba5162,
    placements = 0;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const step = 7.2;
  for (let z = W.minZ + 8; z < Math.min(100, W.maxZ - 8); z += step) {
    for (let x = W.minX + 8; x < W.maxX - 8; x += step) {
      surface.sample(x, z, centerFloor);
      // 地表面积越大的陡岸需要更多根点，而非把它从覆盖分母里删掉。
      const count = Math.max(
        1,
        Math.round(Math.hypot(1, centerFloor.dx, centerFloor.dz)),
      );
      for (let i = 0; i < count; i++) {
        // 先量化实例根点，再采样床面，避免陡壁将 Float32 坐标舍入放大成根部高度误差。
        const px = Math.fround(
            x +
              (count === 1
                ? (random() - 0.5) * 0.35
                : sequence(i + 1, 2) - 0.5) *
                step,
          ),
          pz = Math.fround(
            z +
              (count === 1
                ? (random() - 0.5) * 0.35
                : sequence(i + 1, 3) - 0.5) *
                step,
          );
        surface.sample(px, pz, floor);
        const bounds = amazonIslandBounds(pz),
          ceiling =
            bounds && px > bounds.left && px < bounds.right
              ? amazonIslandCeiling(px, pz)
              : W.surfaceY;
        if (floor.y > -12 || ceiling - floor.y < 1.5) continue;
        normal.set(-floor.dx, 1, -floor.dz).normalize();
        dummy.quaternion.setFromUnitVectors(up, normal);
        turn.setFromAxisAngle(up, random() * Math.PI * 2);
        dummy.quaternion.multiply(turn);
        dummy.position.set(px, floor.y + 0.035, pz);
        dummy.scale.setScalar(0.89 + random() * 0.22);
        dummy.updateMatrix();
        proposedBox.copy(geometry.boundingBox).applyMatrix4(dummy.matrix);
        const residual = surface.bounds(
          proposedBox.min.x,
          proposedBox.min.z,
          proposedBox.max.x,
          proposedBox.max.z,
          { x: px, z: pz, y: floor.y, dx: floor.dx, dz: floor.dz },
        );
        proposedBox.min.y += residual.min.y;
        proposedBox.max.y += residual.max.y;
        const key = [
          Math.floor(px / 80),
          Math.floor(floor.y / 64),
          Math.floor(pz / 80),
        ].join(",");
        if (!cells.has(key))
          cells.set(key, { items: [], bounds: new THREE.Box3() });
        const cell = cells.get(key);
        cell.items.push({
          matrix: dummy.matrix.clone(),
          color: new THREE.Color(colors[Math.floor(random() * colors.length)]),
        });
        cell.bounds.union(proposedBox);
        if (++placements % 96 === 0) yield "continuous-river-leaves";
      }
    }
    yield "continuous-river-bed";
  }
  for (const cell of cells.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, cell.items.length);
    mesh.name = "amazon_leaf_carpet";
    mesh.userData.terrainConforming = true;
    mesh.userData.lowCover = true;
    cell.items.forEach((item, i) => {
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, item.color);
    });
    mesh.boundingBox = cell.bounds.clone().expandByScalar(0.02);
    mesh.boundingSphere = mesh.boundingBox.getBoundingSphere(
      new THREE.Sphere(),
    );
    root.add(mesh);
    const { center, radius } = mesh.boundingSphere;
    chunks.push({
      group: mesh,
      x: center.x,
      y: center.y,
      z: center.z,
      range: 150 + radius,
    });
  }
  yield "continuous-ground-cover";
  return { surface };
}
