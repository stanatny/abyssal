/** 科考船/船坞 HF 曲面独立减面与 PBR 重烘焙；原始完整 Z 长度归一化，实物适配由调用方测量。 */
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { padTextureIslands } from "./lib/pad_texture_islands.mjs";
import * as THREE from "three";
const usage =
  "Usage: node scripts/prepare_europa_research_ship_hf_asset.mjs ship|bay raw.glb base-tools bake-tools out-dir yaw-radians [target-triangles=20000|12000] [atlas-edge=1024]";
if (process.argv.includes("--help")) {
  console.log(usage);
  process.exit(0);
}
const [
  requestedKind,
  input,
  tools,
  bakeTools,
  outArg,
  yawArg,
  targetArg,
  edgeArg,
] = process.argv.slice(2);
if (
  !["ship", "bay"].includes(requestedKind) ||
  !input ||
  !tools ||
  !bakeTools ||
  !outArg ||
  yawArg === undefined ||
  !Number.isFinite(Number(yawArg))
)
  throw new Error(usage);
const kind = `europa_research_${requestedKind}`;
const targetTriangles =
  targetArg === undefined
    ? requestedKind === "ship"
      ? 20000
      : 12000
    : Number(targetArg);
const atlasEdge = edgeArg === undefined ? 1024 : Number(edgeArg);
if (
  !Number.isInteger(targetTriangles) ||
  targetTriangles < 512 ||
  targetTriangles > 60000
)
  throw new Error("Target triangle count must be an integer from 512 to 60000");
if (
  !Number.isInteger(atlasEdge) ||
  atlasEdge < 256 ||
  atlasEdge > 2048 ||
  atlasEdge & (atlasEdge - 1)
)
  throw new Error("Atlas edge must be a power of two from 256 to 2048");
if (resolve(input) === resolve(outArg))
  throw new Error("Output directory cannot replace the raw source");
const require = createRequire(join(resolve(tools), "package.json")),
  load = (n) => import(pathToFileURL(require.resolve(n)).href);
const { NodeIO } = await load("@gltf-transform/core"),
  { ALL_EXTENSIONS } = await load("@gltf-transform/extensions"),
  { MeshoptSimplifier } = await load("meshoptimizer");
const { mergeVertices } = await import(
  "three/addons/utils/BufferGeometryUtils.js"
);
const doc = await new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .read(resolve(input));
const meshes = doc.getRoot().listMeshes();
if (meshes.length !== 1 || meshes[0].listPrimitives().length !== 1)
  throw new Error(
    "Expected exactly one mesh and one primitive; inspect multi-part source before conversion",
  );
const sourceNodes = doc
  .getRoot()
  .listNodes()
  .filter((node) => node.getMesh() === meshes[0]);
if (
  sourceNodes.length !== 1 ||
  sourceNodes[0]
    .getMatrix()
    .some((value, index) => Math.abs(value - (index % 5 === 0 ? 1 : 0)) > 1e-6)
)
  throw new Error(
    "Inspect instanced or transformed mesh nodes before conversion",
  );
const raw = meshes[0].listPrimitives()[0];
if (
  !raw.getIndices() ||
  !raw.getAttribute("POSITION") ||
  !raw.getAttribute("NORMAL") ||
  !raw.getAttribute("TEXCOORD_0") ||
  !raw.getMaterial()?.getBaseColorTexture()
)
  throw new Error(
    "Source must contain indexed positions, normals, UVs and a base-color texture",
  );
if (raw.getMode() !== 4 || raw.getIndices().getCount() % 3 !== 0)
  throw new Error("Expected indexed triangle geometry");
const material = raw.getMaterial();
if (!material.getMetallicRoughnessTexture())
  throw new Error("Expected generated metallic-roughness texture");
if (
  raw.getAttribute("NORMAL").getCount() !==
    raw.getAttribute("POSITION").getCount() ||
  raw.getAttribute("TEXCOORD_0").getCount() !==
    raw.getAttribute("POSITION").getCount()
)
  throw new Error("Source attribute counts must match");
for (const info of [
  material.getBaseColorTextureInfo(),
  material.getMetallicRoughnessTextureInfo(),
]) {
  if (info.getTexCoord() !== 0 || info.getExtension("KHR_texture_transform"))
    throw new Error(
      "Inspect transformed or alternate source UV set before conversion",
    );
}
for (const semantic of ["POSITION", "NORMAL", "TEXCOORD_0"]) {
  if (![...raw.getAttribute(semantic).getArray()].every(Number.isFinite))
    throw new Error(`Non-finite source ${semantic}`);
}
// 对原始导出中的零面积面明确剔除；仅修补仍被真实面使用的无效法线。
// 有效源法线逐值保留，不跨 UV/法线裂缝平均，不改动原始 GLB。
const sourceNormals = new Float32Array(raw.getAttribute("NORMAL").getArray());
const sourcePositions = raw.getAttribute("POSITION").getArray();
const sourceIndices = raw.getIndices().getArray();
const sourceVertexCount = sourcePositions.length / 3;
if (
  ![...sourceIndices].every(
    (i) => Number.isInteger(i) && i >= 0 && i < sourceVertexCount,
  )
)
  throw new Error("Invalid source triangle index");
const invalidNormals = new Set();
for (let i = 0; i < sourceNormals.length; i += 3)
  if (
    Math.hypot(sourceNormals[i], sourceNormals[i + 1], sourceNormals[i + 2]) <
    0.1
  )
    invalidNormals.add(i / 3);
const filteredSourceIndices = [],
  activeSourceVertices = new Set(),
  normalSums = new Map();
const va = new THREE.Vector3(),
  vb = new THREE.Vector3(),
  vc = new THREE.Vector3(),
  face = new THREE.Vector3();
let removedSourceDegenerateTriangles = 0;
for (let i = 0; i < sourceIndices.length; i += 3) {
  const a = sourceIndices[i],
    b = sourceIndices[i + 1],
    c = sourceIndices[i + 2];
  va.fromArray(sourcePositions, a * 3);
  vb.fromArray(sourcePositions, b * 3).sub(va);
  vc.fromArray(sourcePositions, c * 3).sub(va);
  face.copy(vb).cross(vc);
  if (a === b || a === c || b === c || face.lengthSq() < 1e-14) {
    removedSourceDegenerateTriangles++;
    continue;
  }
  filteredSourceIndices.push(a, b, c);
  for (const id of [a, b, c]) {
    activeSourceVertices.add(id);
    if (invalidNormals.has(id)) {
      if (!normalSums.has(id)) normalSums.set(id, new THREE.Vector3());
      normalSums.get(id).add(face);
    }
  }
}
if (removedSourceDegenerateTriangles > (sourceIndices.length / 3) * 0.01)
  throw new Error("Excessive source degenerate triangles; inspect raw surface");
let repairedSourceNormals = 0;
for (const id of invalidNormals) {
  if (!activeSourceVertices.has(id)) continue;
  const sum = normalSums.get(id);
  if (!sum || sum.lengthSq() < 1e-24)
    throw new Error(
      "Cannot recover invalid source normal from local nondegenerate faces",
    );
  sum.normalize().toArray(sourceNormals, id * 3);
  repairedSourceNormals++;
}
const sourceNormalTreatment = {
  originalInvalidNormals: invalidNormals.size,
  repairedSourceNormals,
  invalidNormalsOnlyOnRemovedFaces: invalidNormals.size - repairedSourceNormals,
  removedSourceDegenerateTriangles,
  method:
    "Retain every valid source normal; remove geometric degenerate faces; recover only active zero normals from area-weighted adjacent triangle winding",
};
console.log("source normal treatment", sourceNormalTreatment);
const rawTriangles = raw.getIndices().getCount() / 3;
// 保存完整原始包围盒输入；焊接和紧凑顶点之后仍以同一原始尺度重烘焙。
const originalPositions = raw.getAttribute("POSITION").getArray().slice();
await MeshoptSimplifier.ready;
// 旧 UV 会重新展开；仅焊接位置和法线相同的顶点，保留真实硬边与薄板两侧。
const sourceGeometry = new THREE.BufferGeometry();
sourceGeometry.setAttribute(
  "position",
  new THREE.BufferAttribute(raw.getAttribute("POSITION").getArray(), 3),
);
sourceGeometry.setAttribute(
  "normal",
  new THREE.BufferAttribute(sourceNormals, 3),
);
sourceGeometry.setIndex(
  new THREE.BufferAttribute(new Uint32Array(filteredSourceIndices), 1),
);
const welded = mergeVertices(sourceGeometry, 1e-5),
  rawP = welded.getAttribute("position").array,
  rawN = welded.getAttribute("normal").array;
// 法线误差直接参与选择；有效源法线不跨属性硬边平均，也不作近点改向。
const [reduced, simplificationError] = MeshoptSimplifier.simplifyWithAttributes(
  new Uint32Array(welded.index.array),
  rawP,
  3,
  rawN,
  3,
  [1, 1, 1],
  null,
  Math.min(targetTriangles * 3, welded.index.count),
  0.024,
  [],
);
const clean = [],
  pa = new THREE.Vector3(),
  pb = new THREE.Vector3(),
  pc = new THREE.Vector3();
for (let t = 0; t < reduced.length; t += 3) {
  const a = reduced[t],
    b = reduced[t + 1],
    c = reduced[t + 2];
  pa.fromArray(rawP, a * 3);
  pb.fromArray(rawP, b * 3).sub(pa);
  pc.fromArray(rawP, c * 3).sub(pa);
  if (a === b || a === c || b === c || pb.cross(pc).lengthSq() < 1e-14)
    continue;
  clean.push(a, b, c);
}
// 紧凑索引仍逐个复制所选源顶点与源法线；旧 UV 不再进入最终几何。
const remap = new Map(),
  compactP = [],
  compactN = [],
  compactI = [];
for (const id of clean) {
  if (!remap.has(id)) {
    remap.set(id, remap.size);
    compactP.push(...rawP.subarray(id * 3, id * 3 + 3));
    compactN.push(...rawN.subarray(id * 3, id * 3 + 3));
  }
  compactI.push(remap.get(id));
}
const p = new Float32Array(compactP),
  norm = new Float32Array(compactN),
  uv = new Float32Array((p.length / 3) * 2),
  idx = new Uint32Array(compactI);
if (p.length / 3 > 65535) throw Error("Vertex budget exceeded");
let positions = new Float32Array(p.length),
  normals = new Float32Array(norm.length);
const v = new THREE.Vector3(),
  n = new THREE.Vector3();
// 根据原始灰模确定朝向，保留刚性变换与统一缩放。
const yaw = Number(yawArg),
  pitch = 0,
  rotation = new THREE.Matrix4()
    .makeRotationY(yaw)
    .multiply(new THREE.Matrix4().makeRotationX(pitch));
for (let i = 0; i < p.length; i += 3) {
  v.fromArray(p, i).applyMatrix4(rotation).toArray(positions, i);
  n.fromArray(norm, i).transformDirection(rotation).toArray(normals, i);
}
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
// 归一化参考完整原始曲面，不能让减面丢失的天线尖端改变比例或重烘焙反投射。
const rawBounds = new THREE.Box3();
for (let i = 0; i < originalPositions.length; i += 3) {
  v.fromArray(originalPositions, i).applyMatrix4(rotation);
  if (![v.x, v.y, v.z].every(Number.isFinite))
    throw new Error("Source contains non-finite positions");
  rawBounds.expandByPoint(v);
}
const center = rawBounds.getCenter(new THREE.Vector3()),
  rawHeight = rawBounds.max.z - rawBounds.min.z;
if (!(rawHeight > 0))
  throw new Error("Source must have a positive full local-Z length");
const scale = 1 / rawHeight;
for (let i = 0; i < positions.length; i += 3) {
  positions[i] = (positions[i] - center.x) * scale;
  positions[i + 1] = (positions[i + 1] - center.y) * scale;
  positions[i + 2] = (positions[i + 2] - center.z) * scale;
}
// 逐个保留源法线方向；只有原始零法线按已记录的邻接三角形恢复。
const repairedNormals = repairedSourceNormals;
for (let i = 0; i < normals.length; i += 3)
  n.fromArray(normals, i).normalize().toArray(normals, i);
geometry.computeBoundingBox();
if (
  ["x", "y", "z"].some(
    (axis) => geometry.boundingBox.max[axis] <= geometry.boundingBox.min[axis],
  )
)
  throw new Error("Expected a three-dimensional source with finite extents");
const min = geometry.boundingBox.min.toArray(),
  max = geometry.boundingBox.max.toArray(),
  q = new Uint16Array(positions.length),
  normal = new Int16Array(normals.length),
  uv16 = new Uint16Array(uv.length);
for (let i = 0; i < q.length; i++) {
  q[i] = Math.round(
    ((positions[i] - min[i % 3]) / (max[i % 3] - min[i % 3])) * 65535,
  );
  normal[i] = Math.round(Math.max(-1, Math.min(1, normals[i])) * 32767);
}
for (let i = 0; i < uv.length; i++) uv16[i] = Math.round(uv[i] * 65535);
const b64 = (a) =>
    Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64"),
  hash = createHash("sha256")
    .update(await readFile(input))
    .digest("hex");
const asset = {
  format: 1,
  source: "Microsoft TRELLIS.2-4B",
  sourceSha256: hash,
  kind,
  yaw,
  pitch,
  sourceNormalization: {
    center: center.toArray(),
    scale,
    originalRotatedMin: rawBounds.min.toArray(),
    originalRotatedMax: rawBounds.max.toArray(),
    axis: "Y up; source rotated about +Y by yaw; original rotated local-Z extent is one unit",
    unitLength: rawHeight,
  },
  sourceNormalTreatment,
  sourceMaterial: {
    baseColorFactor: material.getBaseColorFactor(),
    metallicFactor: material.getMetallicFactor(),
    roughnessFactor: material.getRoughnessFactor(),
    alphaMode: material.getAlphaMode(),
    alphaCutoff: material.getAlphaCutoff(),
    doubleSided: material.getDoubleSided(),
  },
  preparation: { targetTriangles, atlasEdge, maximumProjectionDistance: 0.05 },
  simplification: {
    method:
      "meshopt normal-bound selection after position-and-normal seam-preserving weld",
    sourceAttributes: ["POSITION", "NORMAL"],
    attributeWeights: [1, 1, 1],
    error: simplificationError,
    actualTriangles: idx.length / 3,
  },
  vertices: positions.length / 3,
  triangles: idx.length / 3,
  min,
  max,
  position: b64(q),
  normal: b64(normal),
  uv: b64(uv16),
  index: b64(new Uint16Array(idx)),
};
const out = resolve(outArg);
await mkdir(out, { recursive: true });
await writeFile(
  join(out, `${kind}_hf_mesh.json`),
  JSON.stringify(asset) + "\n",
);
const sharp = require("sharp");
console.log(
  JSON.stringify({
    kind,
    sourceSha256: hash,
    rawTriangles,
    retainedSourceNormals: true,
    simplificationError,
    triangles: asset.triangles,
    vertices: asset.vertices,
    min,
    max,
    repairedNormals,
    out,
  }),
);

await rebake(
  input,
  join(out, `${kind}_hf_mesh.json`),
  tools,
  bakeTools,
  out,
  atlasEdge,
);

// 后备顶点色采样同一图集，网络断载时仍保留原始科考船配色。
const finalPath = join(out, `${kind}_hf_mesh.json`);
const final = JSON.parse(await readFile(finalPath, "utf8"));
if (final.vertices > 65535)
  throw new Error(
    "Atlas vertex budget exceeded; inspect simplification before use",
  );
const atlasPath = join(out, `${kind}_hf_color.webp`);
const resizedAtlas = await sharp(atlasPath)
  .resize(atlasEdge, atlasEdge)
  .webp({ quality: 94 })
  .toBuffer();
await writeFile(atlasPath, resizedAtlas);
const colorPixels = await sharp(atlasPath)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const decode = (value, Type) =>
  new Type(Uint8Array.from(Buffer.from(value, "base64")).buffer);
const coords = decode(final.uv, Uint16Array),
  colors = new Uint8Array(final.vertices * 3);
for (let i = 0; i < final.vertices; i++) {
  const x = Math.min(
    colorPixels.info.width - 1,
    Math.round((coords[i * 2] / 65535) * (colorPixels.info.width - 1)),
  );
  const y = Math.min(
    colorPixels.info.height - 1,
    Math.round((coords[i * 2 + 1] / 65535) * (colorPixels.info.height - 1)),
  );
  const p = (y * colorPixels.info.width + x) * 4;
  for (let c = 0; c < 3; c++) {
    const value = colorPixels.data[p + c] / 255;
    colors[i * 3 + c] = Math.round(
      255 *
        (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4),
    );
  }
}
final.color = b64(colors);
final.normalization =
  "Uniform original full length 1 along local Z; yaw normalizes bow to local -Z; centered at complete original bounds; physical fit is separate";
await writeFile(finalPath, JSON.stringify(final) + "\n");
console.log(
  JSON.stringify({
    kind,
    stage: "research_asset_normalized",
    triangles: final.triangles,
    vertices: final.vertices,
    min: final.min,
    max: final.max,
    sourceNormalization: final.sourceNormalization,
    out,
  }),
);

/** 原始 PBR 图通过同一 BVH 反投影到新图集；不改变几何或原始文件。 */
async function rebake(
  rawPath,
  lowPath,
  baseTools,
  bakeTools,
  outPath,
  atlasEdge,
) {
  const projectionDistance = 0.05;
  const req = createRequire(join(resolve(baseTools), "package.json")),
    req2 = createRequire(join(resolve(bakeTools), "package.json")),
    load = (n) => import(pathToFileURL(req.resolve(n)).href),
    load2 = (n) => import(pathToFileURL(req2.resolve(n)).href);
  const { NodeIO } = await load("@gltf-transform/core"),
    { ALL_EXTENSIONS } = await load("@gltf-transform/extensions"),
    T = await load2("three"),
    watlas = await load2("watlas"),
    { MeshBVH, getTriangleHitPointInfo } = await load2("three-mesh-bvh"),
    sharp = req("sharp");
  const d = JSON.parse(await readFile(lowPath, "utf8")),
    decode = (s, Type) =>
      new Type(Uint8Array.from(Buffer.from(s, "base64")).buffer),
    q = decode(d.position, Uint16Array),
    nq = decode(d.normal, Int16Array),
    index = decode(d.index, Uint16Array),
    positions = new Float32Array(q.length),
    normals = new Float32Array(nq.length);
  for (let i = 0; i < q.length; i++) {
    positions[i] =
      d.min[i % 3] + (q[i] / 65535) * (d.max[i % 3] - d.min[i % 3]);
    normals[i] = nq[i] / 32767;
  }
  await watlas.Initialize();
  const atlas = new watlas.Atlas();
  atlas.addMesh({
    vertexPositionData: positions,
    vertexCount: d.vertices,
    vertexPositionStride: 12,
    vertexNormalData: normals,
    vertexNormalStride: 12,
    indexData: index,
    indexCount: index.length,
  });
  atlas.generate(
    { normalSeamWeight: 2, maxIterations: 4 },
    { resolution: atlasEdge, padding: 4, bilinear: true, rotateCharts: true },
  );
  if (atlas.atlasCount !== 1) throw Error("Expected one atlas");
  const mesh = atlas.getMesh(0),
    uv = new Float32Array(mesh.vertexCount * 2),
    pq = new Uint16Array(mesh.vertexCount * 3),
    nq2 = new Int16Array(mesh.vertexCount * 3),
    chart = new Uint16Array(mesh.vertexCount),
    atlasIndex = new Uint32Array(mesh.indexCount),
    invalidVertices = new Set();
  let dstIndex;
  mesh.getIndexArray(atlasIndex);
  for (let i = 0; i < mesh.vertexCount; i++) {
    const v = mesh.getVertex(i);
    if (v.atlasIndex !== 0) invalidVertices.add(i);
    uv.set([v.uv[0] / atlas.width, v.uv[1] / atlas.height], i * 2);
    pq.set(q.subarray(v.xref * 3, v.xref * 3 + 3), i * 3);
    nq2.set(nq.subarray(v.xref * 3, v.xref * 3 + 3), i * 3);
    chart[i] = v.chartIndex;
  }
  // 量化后的极细帆索可能成为零面积面，展开器会标记为无图集；不让它们污染其他岛。
  const validIndices = [];
  for (let i = 0; i < atlasIndex.length; i += 3) {
    const tri = atlasIndex.subarray(i, i + 3);
    if ([...tri].some((v) => invalidVertices.has(v))) continue;
    validIndices.push(...tri);
  }
  dstIndex = new Uint32Array(validIndices);
  console.log(
    "discarded atlas-degenerate triangles",
    (atlasIndex.length - dstIndex.length) / 3,
  );
  if (dstIndex.length < atlasIndex.length * 0.99)
    throw Error("Excessive invalid atlas surface; inspect source mesh");
  const atlasInfo = {
    width: atlas.width,
    height: atlas.height,
    charts: atlas.chartCount,
    vertices: mesh.vertexCount,
  };
  atlas.delete();
  if (pq.length / 3 > 65535)
    throw Error(
      "Atlas vertex budget exceeded; inspect reduction before packing",
    );
  console.log("atlas", atlasInfo);
  const rawDoc = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .read(resolve(rawPath)),
    prim = rawDoc.getRoot().listMeshes()[0].listPrimitives()[0],
    rawP = prim.getAttribute("POSITION").getArray(),
    rawUV = prim.getAttribute("TEXCOORD_0").getArray(),
    rawIndices = prim.getIndices().getArray(),
    rawI = [];
  for (let i = 0; i < rawIndices.length; i += 3) {
    const [a, b, c] = rawIndices.slice(i, i + 3);
    const area =
      (rawUV[b * 2] - rawUV[a * 2]) * (rawUV[c * 2 + 1] - rawUV[a * 2 + 1]) -
      (rawUV[b * 2 + 1] - rawUV[a * 2 + 1]) * (rawUV[c * 2] - rawUV[a * 2]);
    if (Math.abs(area) > 1e-12) rawI.push(a, b, c);
  }
  console.log(
    "valid source UV triangles",
    rawI.length / 3,
    "of",
    rawIndices.length / 3,
  );
  const rawGeom = new T.BufferGeometry(),
    p = new Float32Array(rawP.length),
    rot = new T.Matrix4()
      .makeRotationY(d.yaw)
      .multiply(new T.Matrix4().makeRotationX(d.pitch || 0)),
    v = new T.Vector3();
  for (let i = 0; i < p.length; i += 3)
    v.fromArray(rawP, i).applyMatrix4(rot).toArray(p, i);
  rawGeom.setAttribute("position", new T.BufferAttribute(p, 3));
  rawGeom.computeBoundingBox();
  const center = new T.Vector3().fromArray(d.sourceNormalization.center),
    scale = d.sourceNormalization.scale;
  for (let i = 0; i < p.length; i += 3)
    v.fromArray(p, i).sub(center).multiplyScalar(scale).toArray(p, i);
  rawGeom.setAttribute("uv", new T.BufferAttribute(rawUV, 2));
  rawGeom.setIndex(new T.BufferAttribute(new Uint32Array(rawI), 1));
  const bvh = new MeshBVH(rawGeom, { indirect: true }),
    image = await sharp(prim.getMaterial().getBaseColorTexture().getImage())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const mrTexture = prim.getMaterial().getMetallicRoughnessTexture();
  if (!mrTexture) throw Error("Expected generated metallic-roughness texture");
  const mrImage = await sharp(mrTexture.getImage())
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const size = atlasEdge,
    pixels = new Uint8Array(size * size * 4),
    mrPixels = new Uint8Array(size * size * 4),
    point = new T.Vector3(),
    hit = { point: new T.Vector3() },
    info = {};
  const dstPositions = new Float32Array(pq.length);
  for (let i = 0; i < pq.length; i++)
    dstPositions[i] =
      d.min[i % 3] + (pq[i] / 65535) * (d.max[i % 3] - d.min[i % 3]);
  let samples = 0,
    maxDistance = 0,
    sumDistance = 0;
  const distances = [];
  for (let t = 0; t < dstIndex.length; t += 3) {
    const ids = [dstIndex[t], dstIndex[t + 1], dstIndex[t + 2]],
      tri = ids.map((i) => [
        uv[2 * i] * size - 0.5,
        uv[2 * i + 1] * size - 0.5,
      ]),
      [[ax, ay], [bx, by], [cx, cy]] = tri,
      den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-10) continue;
    for (
      let y = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
      y <= Math.min(size - 1, Math.floor(Math.max(ay, by, cy)));
      y++
    )
      for (
        let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
        x <= Math.min(size - 1, Math.floor(Math.max(ax, bx, cx)));
        x++
      ) {
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den,
          b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den,
          c = 1 - a - b;
        if (Math.min(a, b, c) < -1e-6) continue;
        point.set(0, 0, 0);
        for (let k = 0; k < 3; k++)
          point.addScaledVector(
            v.fromArray(dstPositions, ids[k] * 3),
            [a, b, c][k],
          );
        const h = bvh.closestPointToPoint(point, hit, 0, projectionDistance);
        if (!h) throw Error("Missing source surface");
        getTriangleHitPointInfo(hit.point, rawGeom, hit.faceIndex, info);
        const sx = Math.max(
            0,
            Math.min(image.info.width - 1, info.uv.x * image.info.width - 0.5),
          ),
          sy = Math.max(
            0,
            Math.min(
              image.info.height - 1,
              info.uv.y * image.info.height - 0.5,
            ),
          ),
          ix = Math.floor(sx),
          iy = Math.floor(sy),
          fx = sx - ix,
          fy = sy - iy,
          o = (y * size + x) * 4;
        for (const [inputImage, outputPixels] of [
          [image, pixels],
          [mrImage, mrPixels],
        ]) {
          const sx2 = Math.max(
            0,
            Math.min(
              inputImage.info.width - 1,
              info.uv.x * inputImage.info.width - 0.5,
            ),
          );
          const sy2 = Math.max(
            0,
            Math.min(
              inputImage.info.height - 1,
              info.uv.y * inputImage.info.height - 0.5,
            ),
          );
          const xx = Math.floor(sx2),
            yy = Math.floor(sy2),
            fx2 = sx2 - xx,
            fy2 = sy2 - yy;
          for (let ch = 0; ch < 4; ch++) {
            let col = 0;
            for (let j = 0; j < 2; j++)
              for (let i = 0; i < 2; i++)
                col +=
                  inputImage.data[
                    (Math.min(inputImage.info.height - 1, yy + j) *
                      inputImage.info.width +
                      Math.min(inputImage.info.width - 1, xx + i)) *
                      4 +
                      ch
                  ] *
                  (i ? fx2 : 1 - fx2) *
                  (j ? fy2 : 1 - fy2);
            outputPixels[o + ch] = Math.round(col);
          }
        }
        samples++;
        sumDistance += hit.distance;
        maxDistance = Math.max(maxDistance, hit.distance);
        distances.push(hit.distance);
      }
    if (t % 1500 === 0)
      console.log("baking", t / 3, "/", dstIndex.length / 3, samples);
  }
  const mrPad = padTextureIslands(mrPixels, size, size, uv, dstIndex);
  const pad = padTextureIslands(pixels, size, size, uv, dstIndex),
    b64 = (a) =>
      Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64"),
    uv16 = new Uint16Array(uv.length);
  for (let i = 0; i < uv.length; i++) uv16[i] = Math.round(uv[i] * 65535);
  const out = {
    ...d,
    vertices: pq.length / 3,
    triangles: dstIndex.length / 3,
    position: b64(pq),
    normal: b64(nq2),
    uv: b64(uv16),
    index: b64(new Uint16Array(dstIndex)),
    uvChart: b64(chart),
    textureBake: {
      method:
        "watlas UV unwrap + same-source albedo/metallic-roughness transfer",
      deliveredTextureSize: [atlasEdge, atlasEdge],
      materialFactors:
        "Preserved in sourceMaterial; maps retain original source values; apply factors once at runtime",
      channels:
        "albedo RGBA in source encoding; MR G=roughness, B=metalness, unchanged source values",
      sourceSha256: createHash("sha256")
        .update(await readFile(rawPath))
        .digest("hex"),
      lowMeshSha256: createHash("sha256")
        .update(await readFile(lowPath))
        .digest("hex"),
      atlas: atlasInfo,
    },
  };
  await mkdir(outPath, { recursive: true });
  await writeFile(
    join(outPath, `${d.kind}_hf_mesh.json`),
    JSON.stringify(out) + "\n",
  );
  await sharp(pad.data, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 94 })
    .toFile(join(outPath, `${d.kind}_hf_color.webp`));
  await sharp(mrPad.data, { raw: { width: size, height: size, channels: 4 } })
    .webp({ lossless: true })
    .toFile(join(outPath, `${d.kind}_hf_metallic_roughness.webp`));
  distances.sort((a, b) => a - b);
  const report = {
    kind: d.kind,
    sourceSha256: d.sourceSha256,
    sourceNormalTreatment: d.sourceNormalTreatment,
    targetTriangles: d.preparation.targetTriangles,
    deliveredTextureSize: [atlasEdge, atlasEdge],
    triangles: dstIndex.length / 3,
    removedDegenerateTriangles: (atlasIndex.length - dstIndex.length) / 3,
    vertices: out.vertices,
    samples,
    meanDistance: sumDistance / samples,
    projectionDistance,
    maxDistance,
    p99Distance: distances[Math.floor(distances.length * 0.99)],
    atlas: atlasInfo,
    padding: pad.stats,
  };
  await writeFile(
    join(outPath, `${d.kind}_hf_bake_report.json`),
    JSON.stringify(report, null, 2),
  );
  console.log(report);
}
