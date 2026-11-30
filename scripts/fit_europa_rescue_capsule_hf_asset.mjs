/** 从最终低面舱沿采样密封圈；把实际玻璃接缝、地板和承压包围测量烘焙到静态元数据。 */
import * as THREE from "three";
import { readFile, writeFile } from "node:fs/promises";
import { decodeOrganicMesh } from "../src/hf_organic_asset.js";
const path = process.argv[2];
if (!path) throw Error("Usage: prepared-capsule.json");
const data = JSON.parse(await readFile(path, "utf8"));
if (
  data.kind !== "europa_rescue_capsule" ||
  data.sourceSha256 !==
    "54e925c380b54a525cbf4b6254568550abab68baf899b75f1c78897ef918fbb8"
)
  throw Error("Inspect the new capsule source before fitting");
const scale = 6,
  translation = [0, -0.15, -0.25],
  geometry = decodeOrganicMesh(data, null, (x, y, z, c) => c.set(0xffffff));
const mesh = new THREE.Mesh(
  geometry,
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
);
mesh.scale.setScalar(scale);
mesh.position.fromArray(translation);
mesh.updateMatrixWorld(true);
const ray = new THREE.Raycaster(),
  down = new THREE.Vector3(0, -1, 0);
function height(x, z) {
  ray.set(new THREE.Vector3(x, 3, z), down);
  return ray.intersectObject(mesh, false)[0]?.point.y;
}
const centerZ = -0.25,
  rim = [];
for (let i = 0; i < 64; i++) {
  const angle = (i / 64) * Math.PI * 2;
  let best;
  for (let t = 0.87; t <= 1.11; t += 0.004) {
    const x = Math.cos(angle) * 1.37 * t,
      z = centerZ + Math.sin(angle) * 1.96 * t,
      y = height(x, z);
    if (Number.isFinite(y) && (!best || y > best[1])) best = [x, y, z];
  }
  if (!best) throw Error("Missing physical coaming surface");
  rim.push(best);
}
// 相邻采样必须构成同一开口，不能跳上后方推进器。
for (let i = 0; i < rim.length; i++) {
  const a = new THREE.Vector3(...rim[i]),
    b = new THREE.Vector3(...rim[(i + 1) % rim.length]);
  if (a.distanceTo(b) > 0.38) throw Error(`Discontinuous coaming at ${i}`);
}
const seats = [
  [0, -1.05],
  [-0.6, 0.65],
  [0.6, 0.65],
].map(([x, z]) => ({ x, z, floorY: height(x, z) }));
let maximumRadius = 0;
const v = new THREE.Vector3();
for (let i = 0; i < geometry.attributes.position.count; i++) {
  v.fromBufferAttribute(geometry.attributes.position, i).applyMatrix4(
    mesh.matrixWorld,
  );
  maximumRadius = Math.max(
    maximumRadius,
    ...[
      Math.min(
        ...[-0.96, -0.48, 0, 0.48, 0.96].map((z) =>
          Math.hypot(v.x, v.y, v.z - z),
        ),
      ),
    ],
  );
}
if (maximumRadius > 2.39)
  throw Error("Generated shell escapes existing physical envelope");
data.worldFit = {
  revision: "europa-rescue-capsule-hf-20261128",
  scale,
  translation,
  maximumRadius,
  radius: 2.4,
  length: 8,
  rim,
  canopyPeakY: 1.95,
  canopyCenter: [0, centerZ],
  seats,
};
await writeFile(path, JSON.stringify(data) + "\n");
console.log({
  triangles: data.triangles,
  vertices: data.vertices,
  maximumRadius,
  seats,
  rimRange: {
    min: rim.reduce(
      (a, p) => a.map((n, i) => Math.min(n, p[i])),
      [Infinity, Infinity, Infinity],
    ),
    max: rim.reduce(
      (a, p) => a.map((n, i) => Math.max(n, p[i])),
      [-Infinity, -Infinity, -Infinity],
    ),
  },
});
geometry.dispose();
mesh.material.dispose();
