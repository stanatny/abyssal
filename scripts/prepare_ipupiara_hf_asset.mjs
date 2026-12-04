/** Offline Ipupiara conversion from the reviewed aquatic HF reconstruction. */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { padTextureIslands } from "./lib/pad_texture_islands.mjs";

const [rawPath, toolPath, outputPath] = process.argv.slice(2);
if (!outputPath)
  throw Error("Usage: raw.glb offline-tools-directory output-directory");
const require = createRequire(join(resolve(toolPath), "package.json"));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { weld, compactPrimitive } = await load("@gltf-transform/functions");
const { MeshoptSimplifier } = await load("meshoptimizer");
const sharp = require("sharp");
const source = await readFile(rawPath);
const sourceSha256 = createHash("sha256").update(source).digest("hex");
if (
  sourceSha256 !==
  "8c3b1ab9fd61d93d0bdd6eee808c8aa251808ed7289248ee3e006d5f1c36e3ba"
)
  throw Error("Inspect the changed aquatic reconstruction before conversion");
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(rawPath);
if (
  doc.getRoot().listMeshes().length !== 1 ||
  doc.getRoot().listMeshes()[0].listPrimitives().length !== 1
)
  throw Error("Inspect changed source composition before conversion");
const sourceTriangles =
  doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
await doc.transform(weld({}));
const primitive = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const p = primitive.getAttribute("POSITION").getArray();
const n = primitive.getAttribute("NORMAL").getArray();
const uv = primitive.getAttribute("TEXCOORD_0").getArray();
// 源头朝 +Z；只作统一刚性定向与缩放，保留这次水生模型的自然尾线。
for (let i = 0; i < p.length; i += 3) {
  p[i] = -p[i];
  p[i + 2] = -p[i + 2];
  n[i] = -n[i];
  n[i + 2] = -n[i + 2];
}
const originalBox = new THREE.Box3().setFromArray(p);
const firstCenter = originalBox.getCenter(new THREE.Vector3());
const firstScale = 1 / (originalBox.max.z - originalBox.min.z);
for (let i = 0; i < p.length; i += 3)
  for (let axis = 0; axis < 3; axis++)
    p[i + axis] = (p[i + axis] - firstCenter.getComponent(axis)) * firstScale;

await MeshoptSimplifier.ready;
const attrs = new Float32Array((p.length / 3) * 5);
for (let i = 0; i < p.length / 3; i++)
  attrs.set(
    [n[i * 3], n[i * 3 + 1], n[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]],
    i * 5,
  );
const [reduced, error] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(primitive.getIndices().getArray()),
  p,
  3,
  attrs,
  5,
  [0.6, 0.6, 0.6, 0.8, 0.8],
  null,
  32000 * 3,
  0.008,
  ["Permissive"],
);
primitive.getIndices().setArray(reduced);
compactPrimitive(primitive);
const positions = primitive.getAttribute("POSITION").getArray();
const normals = primitive.getAttribute("NORMAL").getArray();
const uvs = primitive.getAttribute("TEXCOORD_0").getArray();
const indices = primitive.getIndices().getArray();
// 最终引用顶点再归一化；量化后的真实头尾极值精确落在 -0.5 / +0.5。
const finalBox = new THREE.Box3().setFromArray(positions);
const finalCenter = finalBox.getCenter(new THREE.Vector3());
const finalScale = 1 / (finalBox.max.z - finalBox.min.z);
for (let i = 0; i < positions.length; i += 3)
  for (let axis = 0; axis < 3; axis++)
    positions[i + axis] =
      (positions[i + axis] - finalCenter.getComponent(axis)) * finalScale;
const bounds = new THREE.Box3().setFromArray(positions);
const min = bounds.min.toArray(),
  max = bounds.max.toArray();
min[2] = -0.5;
max[2] = 0.5;
if (positions.length / 3 > 65535)
  throw Error("Runtime vertex-index budget exceeded");
if (![...positions, ...normals, ...uvs].every(Number.isFinite))
  throw Error("Nonfinite source");
const pq = new Uint16Array(positions.length),
  nq = new Int16Array(normals.length),
  uq = new Uint16Array(uvs.length);
for (let i = 0; i < positions.length; i++) {
  pq[i] = Math.round(
    ((positions[i] - min[i % 3]) / (max[i % 3] - min[i % 3])) * 65535,
  );
  nq[i] = Math.round(THREE.MathUtils.clamp(normals[i], -1, 1) * 32767);
}
for (let i = 0; i < uvs.length; i++)
  uq[i] = Math.round(THREE.MathUtils.clamp(uvs[i], 0, 1) * 65535);
const b64 = (a) =>
  Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
// 下颚用表面路径区分，避免按高度裁切时把上颚的獠牙尖误绑到下颚。
const seamMap = new Map(),
  nodeOf = new Uint32Array(positions.length / 3),
  nodes = [];
for (let i = 0; i < nodeOf.length; i++) {
  const key = `${pq[i * 3]},${pq[i * 3 + 1]},${pq[i * 3 + 2]}`;
  if (!seamMap.has(key)) {
    seamMap.set(key, nodes.length);
    nodes.push({
      p: Array.from(positions.slice(i * 3, i * 3 + 3)),
      edges: new Map(),
    });
  }
  nodeOf[i] = seamMap.get(key);
}
for (let i = 0; i < indices.length; i += 3)
  for (let j = 0; j < 3; j++) {
    const a = nodeOf[indices[i + j]],
      b = nodeOf[indices[i + ((j + 1) % 3)]];
    if (a === b || nodes[a].p[2] > -0.36 || nodes[b].p[2] > -0.36) continue;
    const d = Math.hypot(...nodes[a].p.map((v, k) => v - nodes[b].p[k]));
    nodes[a].edges.set(b, d);
    nodes[b].edges.set(a, d);
  }
function distances(seeds) {
  const d = new Float64Array(nodes.length).fill(Infinity),
    queue = [];
  const push = (id, value) => {
    let i = queue.length;
    queue.push([id, value]);
    while (i) {
      const up = (i - 1) >> 1;
      if (queue[up][1] <= value) break;
      queue[i] = queue[up];
      i = up;
    }
    queue[i] = [id, value];
  };
  const pop = () => {
    const first = queue[0],
      last = queue.pop();
    if (queue.length) {
      let i = 0;
      while (i * 2 + 1 < queue.length) {
        let c = i * 2 + 1;
        if (c + 1 < queue.length && queue[c + 1][1] < queue[c][1]) c++;
        if (queue[c][1] >= last[1]) break;
        queue[i] = queue[c];
        i = c;
      }
      queue[i] = last;
    }
    return first;
  };
  if (typeof seeds === "function")
    nodes.forEach((n, i) => {
      if (seeds(...n.p)) {
        d[i] = 0;
        push(i, 0);
      }
    });
  else
    for (const seed of seeds) {
      let closest = -1,
        best = Infinity;
      nodes.forEach((n, i) => {
        const s = n.p.reduce((sum, v, k) => sum + (v - seed[k]) ** 2, 0);
        if (s < best) {
          best = s;
          closest = i;
        }
      });
      d[closest] = 0;
      push(closest, 0);
    }
  while (queue.length) {
    const [a, current] = pop();
    if (current !== d[a]) continue;
    for (const [b, edge] of nodes[a].edges)
      if (current + edge < d[b]) {
        d[b] = current + edge;
        push(b, d[b]);
      }
  }
  return d;
}
const lower = distances(
  (x, y, z) => Math.abs(x) < 0.044 && y < -0.033 && z < -0.432,
);
const upper = distances(
  (x, y, z) => Math.abs(x) < 0.045 && y > 0.022 && z < -0.422,
);
const jaw = new Uint16Array(nodeOf.length);
for (let i = 0; i < jaw.length; i++) {
  const [x, y, z] = nodes[nodeOf[i]].p,
    difference = upper[nodeOf[i]] - lower[nodeOf[i]];
  const region = 1 - THREE.MathUtils.smoothstep(z, -0.423, -0.378);
  const side = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.048, 0.065);
  const role = Number.isFinite(difference)
    ? THREE.MathUtils.smoothstep(difference, -0.012, 0.012)
    : 1 - THREE.MathUtils.smoothstep(y, -0.016, 0.006);
  jaw[i] = Math.round(region * side * role * 65535);
}
const packed = {
  format: 1,
  kind: "ipupiara",
  source: "Microsoft TRELLIS.2-4B",
  sourceSha256,
  sourceNormalization: {
    center: firstCenter
      .clone()
      .addScaledVector(finalCenter, 1 / firstScale)
      .toArray(),
    scale: firstScale * finalScale,
    yaw: Math.PI,
    finalReferencedVertexNormalization: true,
  },
  neutralShapeCorrection: null,
  vertices: positions.length / 3,
  triangles: indices.length / 3,
  min,
  max,
  position: b64(pq),
  normal: b64(nq),
  uv: b64(uq),
  index: b64(new Uint16Array(indices)),
  jawWeight: b64(jaw),
};
const out = resolve(outputPath);
await mkdir(out, { recursive: true });
await writeFile(
  join(out, "ipupiara_hf_mesh.json"),
  JSON.stringify(packed) + "\n",
);
const texture = primitive.getMaterial().getBaseColorTexture().getImage();
const decoded = await sharp(texture)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const padded = padTextureIslands(
  decoded.data,
  decoded.info.width,
  decoded.info.height,
  uvs,
  indices,
);
await sharp(padded.data, {
  raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 },
})
  .webp({ quality: 93 })
  .toFile(join(out, "ipupiara_hf_color.webp"));
const report = {
  sourceSha256,
  sourceTriangles,
  runtimeTriangles: packed.triangles,
  runtimeVertices: packed.vertices,
  simplificationError: error,
  min,
  max,
  normalization: packed.sourceNormalization,
  neutralShapeCorrection: null,
  texturePadding: padded.stats,
  materialPolicy:
    "Original continuous indigo-violet and copper-orange atlas retained; matte nonmetallic skin, no added emission or normal map",
};
await writeFile(
  join(out, "ipupiara_conversion_report.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report));
