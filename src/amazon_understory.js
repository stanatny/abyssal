import * as THREE from "three";
import {
  AMAZON_LAYOUT,
  AMAZON_WORLD,
  amazonCentralChannel,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonWaterways,
} from "./amazon_config.js";
import { createAmazonBedTriangleSampler } from "./amazon_bank_relief.js";
import { broadLeafGeometry } from "./amazon_forest.js";
import { addLeafDetail } from "./ocean_visuals.js";

// 植被独立于石块的陡坡/领地筛选；沿各河臂、顶盖通道和深潭底缘形成连续的植丛。
export function amazonUnderstoryStations() {
  const sites = [];
  for (let z = -95; z > AMAZON_WORLD.minZ + 65; z -= 46) {
    for (const channel of amazonWaterways(z)) {
      for (const fraction of [-0.78, -0.46, 0.46, 0.78])
        sites.push({
          x: channel.center + channel.halfWidth * fraction,
          z: z + Math.sin(z + fraction * 7) * 12,
          habitat: channel.tributary ? "side_pool" : "river_arm",
        });
    }
    if (amazonIslandBounds(z)) {
      const central = amazonCentralChannel(z);
      for (const side of [-1, 1])
        sites.push({
          x: central.center + side * central.halfWidth * 0.69,
          z,
          habitat: "root_gallery",
        });
    }
  }
  for (const basin of AMAZON_LAYOUT.basins)
    for (
      let z = basin.z - basin.flatHalfLength;
      z <= basin.z + basin.flatHalfLength;
      z += 52
    )
      for (const side of [-1, 1])
        for (const band of [0.25, 0.63])
          sites.push({
            x: basin.home[0] + side * basin.flatHalfWidth * band,
            z,
            habitat: "deep_basin",
          });
  return sites;
}

export function* createAmazonUnderstory(root, resources, chunks, clock) {
  const keep = (item) => (resources.add(item), item),
    floor = createAmazonBedTriangleSampler(),
    geometry = keep(broadLeafGeometry(1, 0.19)),
    material = keep(
      addLeafDetail(
        new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 0.92,
          side: THREE.DoubleSide,
        }),
      ),
    );
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.understoryTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float understoryTime;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.x += sin(understoryTime * 0.65 + position.z * 3.0) * 0.018 * position.z * position.z;",
      );
  };
  material.customProgramCacheKey = () => "amazon_living_understory_v1";
  const batches = new Map(),
    dummy = new THREE.Object3D(),
    normal = new THREE.Vector3(),
    rotation = new THREE.Quaternion(),
    turn = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    point = new THREE.Vector3(),
    sample = {};
  let seed = 0x749a620;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let attempted = 0;
  for (const station of amazonUnderstoryStations()) {
    for (let i = 0; i < 28; i++) {
      const angle = rand() * Math.PI * 2,
        radius = Math.sqrt(rand()) * 15,
        x = station.x + Math.cos(angle) * radius,
        z = station.z + Math.sin(angle) * radius;
      floor(x, z, sample);
      if (sample.y > -12 || Math.hypot(sample.dx, sample.dz) > 1.65) continue;
      const length = 3.2 + rand() * 4.5,
        bounds = amazonIslandBounds(z),
        ceiling =
          bounds && x > bounds.left && x < bounds.right
            ? amazonIslandCeiling(x, z)
            : 0;
      if (sample.y + length + 1 > ceiling) continue;
      normal.set(-sample.dx, 1, -sample.dz).normalize();
      rotation.setFromUnitVectors(up, normal);
      turn.setFromEuler(
        new THREE.Euler(-0.78 - rand() * 0.43, angle, 0, "YXZ"),
      );
      dummy.quaternion.copy(rotation).multiply(turn);
      dummy.position.set(x, sample.y + 0.03, z);
      dummy.scale.set((0.65 + rand() * 1.2) * length, length, length);
      dummy.updateMatrix();
      let supported = true;
      // 完整弯叶投影必须在可见三角床面外，不能仅测植株中心。
      for (
        let v = 0;
        v < geometry.attributes.position.count && supported;
        v++
      ) {
        for (const sway of [-1, 0, 1]) {
          point.fromBufferAttribute(geometry.attributes.position, v);
          point.x += sway * 0.018 * point.z * point.z;
          point.applyMatrix4(dummy.matrix);
          if (point.y < floor(point.x, point.z, sample).y - 0.12) {
            supported = false;
            break;
          }
        }
      }
      if (!supported) continue;
      const key = [
        Math.floor(x / 120),
        Math.floor(dummy.position.y / 70),
        Math.floor(z / 120),
      ].join(",");
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push({
        matrix: dummy.matrix.clone(),
        color: new THREE.Color(
          i % 4 === 0 ? "#9d995b" : i % 2 ? "#73914b" : "#3f6e42",
        ),
        habitat: station.habitat,
      });
    }
    if (++attempted % 12 === 0) yield "river-understory-fit";
  }
  for (const values of batches.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, values.length);
    mesh.name = "amazon_living_understory";
    mesh.userData.habitats = [...new Set(values.map((v) => v.habitat))];
    values.forEach((v, i) => {
      mesh.setMatrixAt(i, v.matrix);
      mesh.setColorAt(i, v.color);
    });
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 1;
    root.add(mesh);
    const { center, radius } = mesh.boundingSphere;
    chunks.push({
      group: mesh,
      x: center.x,
      y: center.y,
      z: center.z,
      range: Math.min(260, 150 + radius),
    });
  }
  yield "river-understory-batches";
}
