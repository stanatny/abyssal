/**
 * 将已获授权导出的 TRELLIS GLB 减面并量化；工具依赖仅装在单独临时目录。
 * 用法：node scripts/prepare_orca_hf_asset.mjs raw.glb tools-dir [output-dir]
 */
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { padTextureIslands } from "./lib/pad_texture_islands.mjs";

const [input, toolDirectory, outputDirectory] = process.argv.slice(2);
if (!input || !toolDirectory) {
  throw new Error(
    "Usage: node scripts/prepare_orca_hf_asset.mjs raw.glb tools-dir [output-dir]",
  );
}
const require = createRequire(join(resolve(toolDirectory), "package.json"));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { weld, simplify } = await load("@gltf-transform/functions");
const { MeshoptSimplifier } = await load("meshoptimizer");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(resolve(input));
// 该导出含一层完整外皮、相近的内部重建壳及腹内碎片。先剔除内层，避免减面后穿出外皮闪烁。
const raw = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const rawPosition = raw.getAttribute("POSITION").getArray(),
  rawIndex = raw.getIndices().getArray();
const parent = Array.from({ length: rawPosition.length / 3 }, (_, i) => i),
  seen = new Map();
const find = (i) => {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]];
    i = parent[i];
  }
  return i;
};
const union = (a, b) => {
  parent[find(a)] = find(b);
};
for (let i = 0; i < parent.length; i++) {
  const key = [0, 1, 2]
    .map((j) => Math.round(rawPosition[i * 3 + j] * 100000))
    .join(",");
  if (seen.has(key)) union(i, seen.get(key));
  else seen.set(key, i);
}
for (let i = 0; i < rawIndex.length; i += 3) {
  union(rawIndex[i], rawIndex[i + 1]);
  union(rawIndex[i + 1], rawIndex[i + 2]);
}
const components = new Map();
for (let i = 0; i < parent.length; i++) {
  const id = find(i);
  if (!components.has(id))
    components.set(id, {
      id,
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    });
  const c = components.get(id);
  for (let j = 0; j < 3; j++) {
    c.min[j] = Math.min(c.min[j], rawPosition[i * 3 + j]);
    c.max[j] = Math.max(c.max[j], rawPosition[i * 3 + j]);
  }
}
const shell = [...components.values()]
  .filter((c) => c.max[2] - c.min[2] > 0.95)
  .sort((a, b) => b.max[0] - b.min[0] - (a.max[0] - a.min[0]))[0];
if (!shell) throw new Error("Complete outer shell not found");
const cleaned = [];
for (let i = 0; i < rawIndex.length; i += 3)
  if (find(rawIndex[i]) === shell.id)
    cleaned.push(rawIndex[i], rawIndex[i + 1], rawIndex[i + 2]);
raw.getIndices().setArray(new Uint32Array(cleaned));

await MeshoptSimplifier.ready;
const outerTris = cleaned.length / 3;
const targetRatio = outerTris <= 17800 ? 1 : Math.min(0.72, 17400 / outerTris);
if (targetRatio < 0.999) {
  await doc.transform(
    weld({}),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: targetRatio,
      error: 0.0015,
    }),
  );
} else {
  await doc.transform(weld({}));
}
const meshes = doc.getRoot().listMeshes();
if (meshes.length !== 1 || meshes[0].listPrimitives().length !== 1)
  throw new Error("Expected one opaque primitive");
const mesh = meshes[0].listPrimitives()[0];
const p = mesh.getAttribute("POSITION").getArray(),
  n = mesh.getAttribute("NORMAL").getArray(),
  uv = mesh.getAttribute("TEXCOORD_0").getArray(),
  idx = mesh.getIndices().getArray();
if (p.length / 3 > 65535 || mesh.getMaterial().getAlphaMode() !== "OPAQUE")
  throw new Error("Unexpected mesh budget/material");
const pos = new Float32Array(p.length),
  normal = new Int16Array(n.length),
  uv16 = new Uint16Array(uv.length),
  index = new Uint16Array(idx);
const lo = [Infinity, Infinity, Infinity],
  hi = [-Infinity, -Infinity, -Infinity];
// 该导出头朝+Z、Y向上；统一旋转为游戏头朝-Z，等比保留胸鳍/水平尾鳍。
// 顶视与躯干截面已核实为直尾，不能套用另一模型的校直曲线。
let zMin = Infinity,
  zMax = -Infinity;
for (let i = 2; i < p.length; i += 3) {
  zMin = Math.min(zMin, p[i]);
  zMax = Math.max(zMax, p[i]);
}
const scale = 0.99 / (zMax - zMin),
  centerZ = (zMin + zMax) / 2;

// 统一 UV 接缝处重合顶点的法线，避免高分辨率网格减面后在接缝出现明暗断层。
const seamNormals = new Map();
for (let i = 0; i < p.length; i += 3) {
  pos[i] = -p[i] * scale;
  pos[i + 1] = p[i + 1] * scale;
  pos[i + 2] = -(p[i + 2] - centerZ) * scale;
  for (let j = 0; j < 3; j++) {
    lo[j] = Math.min(lo[j], pos[i + j]);
    hi[j] = Math.max(hi[j], pos[i + j]);
  }
  const key = [pos[i], pos[i + 1], pos[i + 2]]
    .map((v) => v.toFixed(6))
    .join(",");
  const acc = seamNormals.get(key) || [0, 0, 0];
  acc[0] += -n[i];
  acc[1] += n[i + 1];
  acc[2] += -n[i + 2];
  seamNormals.set(key, acc);
}
for (let i = 0; i < p.length; i += 3) {
  const key = [pos[i], pos[i + 1], pos[i + 2]]
    .map((v) => v.toFixed(6))
    .join(",");
  const [x, y, z] = seamNormals.get(key);
  const s = Math.hypot(x, y, z) || 1;
  normal[i] = Math.round((x / s) * 32767);
  normal[i + 1] = Math.round((y / s) * 32767);
  normal[i + 2] = Math.round((z / s) * 32767);
}
const q = new Uint16Array(pos.length);
for (let i = 0; i < q.length; i++)
  q[i] = Math.round(((pos[i] - lo[i % 3]) / (hi[i % 3] - lo[i % 3])) * 65535);
for (let i = 0; i < uv.length; i++) uv16[i] = Math.round(uv[i] * 65535);
const base64 = (a) =>
  Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const asset = {
  format: 1,
  source: "Microsoft TRELLIS.2-4B",
  vertices: p.length / 3,
  triangles: idx.length / 3,
  min: lo,
  max: hi,
  position: base64(q),
  normal: base64(normal),
  uv: base64(uv16),
  index: base64(index),
};
const out = outputDirectory
  ? resolve(outputDirectory)
  : fileURLToPath(new URL("../src/assets/models/", import.meta.url));
await mkdir(out, { recursive: true });
await writeFile(join(out, "orca_mesh.json"), JSON.stringify(asset) + "\n");
// 消除 TRELLIS 烘焙在背鳍前方的头顶高光白带及鞍斑竖向划痕，并在背鳍正后方保留柔和自然的暗灰鞍斑。
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function cleanOrcaDorsalTexture(rgba, width, height, pos, uv, indices) {
  let cleanedTexels = 0;
  let saddleTexels = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i],
      i1 = indices[i + 1],
      i2 = indices[i + 2];
    const ax = uv[i0 * 2] * width - 0.5,
      ay = uv[i0 * 2 + 1] * height - 0.5;
    const bx = uv[i1 * 2] * width - 0.5,
      by = uv[i1 * 2 + 1] * height - 0.5;
    const cx = uv[i2 * 2] * width - 0.5,
      cy = uv[i2 * 2 + 1] * height - 0.5;
    const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denom) < 1e-10) continue;
    const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
    const maxX = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
    const maxY = Math.min(height - 1, Math.floor(Math.max(ay, by, cy)));
    const x0 = pos[i0 * 3],
      y0 = pos[i0 * 3 + 1],
      z0 = pos[i0 * 3 + 2];
    const x1 = pos[i1 * 3],
      y1 = pos[i1 * 3 + 1],
      z1 = pos[i1 * 3 + 2];
    const x2 = pos[i2 * 3],
      y2 = pos[i2 * 3 + 1],
      z2 = pos[i2 * 3 + 2];
    // 快速剔除完全不在背部区域的三角形（严避眼斑 z<-0.28 与腹侧白斑 y<-0.04）。
    if (
      Math.max(y0, y1, y2) < 0.004 ||
      Math.max(z0, z1, z2) < -0.28 ||
      Math.min(z0, z1, z2) > 0.2
    )
      continue;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const wa = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom;
        const wb = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom;
        const wc = 1 - wa - wb;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
        const x = wa * x0 + wb * x1 + wc * x2;
        const y = wa * y0 + wb * y1 + wc * y2;
        const z = wa * z0 + wb * z1 + wc * z2;
        const dorsalMask =
          smoothstep(0.005, 0.022, y) *
          smoothstep(-0.275, -0.235, z) *
          (1 - smoothstep(0.145, 0.195, z));
        if (dorsalMask <= 0) continue;
        const off = (py * width + px) * 4;
        let r = rgba[off],
          g = rgba[off + 1],
          b = rgba[off + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // 1) 清除背脊与背鳍根部附近烘焙进贴图的亮白反光条与竖向划痕。
        if (luma > 16) {
          const cleanMix = dorsalMask * smoothstep(14, 28, luma);
          r = r + (9 - r) * cleanMix;
          g = g + (10 - g) * cleanMix;
          b = b + (11 - b) * cleanMix;
          if (cleanMix > 0.1) cleanedTexels++;
        }
        // 2) 在背鳍后缘正后方绘制柔和、对称、无划痕的虎鲸自然暗灰鞍斑。
        const axAbs = Math.abs(x);
        const zCenter = 0.064 - 0.16 * Math.max(0, 0.068 - y);
        const dz = (z - zCenter) / 0.054;
        const dy = (y - 0.054) / 0.025;
        const dist = Math.hypot(dz, dy);
        const finCut = 1 - smoothstep(0.068, 0.084, y);
        const frontCut = smoothstep(0.008, 0.036, z + axAbs * 0.14);
        const lowCut = smoothstep(0.024, 0.042, y);
        const saddle =
          (1 - smoothstep(0.28, 1.05, dist)) * finCut * frontCut * lowCut;
        if (saddle > 0.005) {
          // 柔和板岩灰（sRGB 约 77,84,91，线性约 0.08），在深海光下清晰自然且不刺白。
          const targetR = 9 + saddle * 68;
          const targetG = 10 + saddle * 74;
          const targetB = 11 + saddle * 80;
          r = Math.max(r, targetR);
          g = Math.max(g, targetG);
          b = Math.max(b, targetB);
          saddleTexels++;
        }
        rgba[off] = Math.round(Math.max(0, Math.min(255, r)));
        rgba[off + 1] = Math.round(Math.max(0, Math.min(255, g)));
        rgba[off + 2] = Math.round(Math.max(0, Math.min(255, b)));
      }
    }
  }
  return { cleanedTexels, saddleTexels };
}

// 原图集空白区带亮色重建碎片，会在mipmap缩小时渗入接缝；只替换UV岛外像素。
const sharp = require("sharp");
const tex = mesh.getMaterial().getBaseColorTexture();
if (tex.getMimeType() !== "image/webp") throw new Error("Expected WebP image");
const texMeta = await sharp(tex.getImage()).metadata();
const targetTex = Math.min(texMeta.width || 2048, 2048);
const decoded = await sharp(tex.getImage())
  .resize(targetTex, targetTex, { kernel: "lanczos3" })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const uvFloat = Float64Array.from(uv16, (v) => v / 65535);
const dorsalCleanup = cleanOrcaDorsalTexture(
  decoded.data,
  decoded.info.width,
  decoded.info.height,
  pos,
  uvFloat,
  index,
);
const padded = padTextureIslands(
  decoded.data,
  decoded.info.width,
  decoded.info.height,
  uvFloat,
  index,
);
await sharp(padded.data, {
  raw: { width: decoded.info.width, height: decoded.info.height, channels: 4 },
})
  .removeAlpha()
  .webp({ quality: 92 })
  .toFile(join(out, "orca_color.webp"));

console.log(
  JSON.stringify({
    sourceSha256: createHash("sha256")
      .update(await readFile(input))
      .digest("hex"),
    rawTriangles: rawIndex.length / 3,
    outerShellTriangles: cleaned.length / 3,
    vertices: asset.vertices,
    triangles: asset.triangles,
    min: lo,
    max: hi,
    dorsalCleanup,
    texturePadding: padded.stats,
    out,
  }),
);
