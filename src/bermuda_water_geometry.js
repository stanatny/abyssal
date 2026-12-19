import * as THREE from "three";

export const STORM_WATER_MESH = Object.freeze({
  coreHalfSize: 160,
  highSegments: 128,
  smoothSegments: 64,
  snap: 2.5,
  maximumDisplacement: 3.34,
  ringRadii: Object.freeze([
    200, 240, 320, 440, 600, 800, 1040, 1320, 1640, 2048,
  ]),
});

/** 单张连续水面：核心共享四条边，十圈梯形带只追加新外缘，无叠面和T接缝。 */
export function createStormWaterGeometry(highQuality = true) {
  const segments = highQuality
      ? STORM_WATER_MESH.highSegments
      : STORM_WATER_MESH.smoothSegments,
    half = STORM_WATER_MESH.coreHalfSize,
    positions = [],
    indices = [],
    boundary = [];
  for (let y = 0; y <= segments; y++)
    for (let x = 0; x <= segments; x++)
      positions.push(
        -half + (x * half * 2) / segments,
        -half + (y * half * 2) / segments,
        0,
      );
  const vertex = (x, y) => y * (segments + 1) + x;
  for (let y = 0; y < segments; y++)
    for (let x = 0; x < segments; x++) {
      const a = vertex(x, y),
        b = vertex(x + 1, y),
        c = vertex(x + 1, y + 1),
        d = vertex(x, y + 1);
      indices.push(a, b, d, b, c, d);
    }
  for (let i = 0; i < segments; i++) boundary.push(vertex(i, 0));
  for (let i = 0; i < segments; i++) boundary.push(vertex(segments, i));
  for (let i = 0; i < segments; i++)
    boundary.push(vertex(segments - i, segments));
  for (let i = 0; i < segments; i++) boundary.push(vertex(0, segments - i));
  let inner = boundary;
  for (const radius of STORM_WATER_MESH.ringRadii) {
    const outer = [];
    for (let side = 0; side < 4; side++)
      for (let i = 0; i < segments; i++) {
        const along = -radius + (i * radius * 2) / segments;
        outer.push(positions.length / 3);
        if (side === 0) positions.push(along, -radius, 0);
        else if (side === 1) positions.push(radius, along, 0);
        else if (side === 2) positions.push(-along, radius, 0);
        else positions.push(-radius, -along, 0);
      }
    for (let i = 0; i < outer.length; i++) {
      const next = (i + 1) % outer.length;
      indices.push(
        inner[i],
        outer[i],
        outer[next],
        inner[i],
        outer[next],
        inner[next],
      );
    }
    inner = outer;
  }
  const count = positions.length / 3,
    normals = new Float32Array(count * 3),
    uvs = new Float32Array(count * 2),
    extent = STORM_WATER_MESH.ringRadii.at(-1);
  for (let i = 0; i < count; i++) {
    normals[i * 3 + 2] = 1;
    uvs[i * 2] = positions[i * 3] / (extent * 2) + 0.5;
    uvs[i * 2 + 1] = positions[i * 3 + 1] / (extent * 2) + 0.5;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.name = highQuality
    ? "bermuda_storm_water_high_rings"
    : "bermuda_storm_water_smooth_rings";
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(-extent, -extent, -STORM_WATER_MESH.maximumDisplacement),
    new THREE.Vector3(extent, extent, STORM_WATER_MESH.maximumDisplacement),
  );
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(),
    Math.hypot(extent, extent, STORM_WATER_MESH.maximumDisplacement),
  );
  return geometry;
}
