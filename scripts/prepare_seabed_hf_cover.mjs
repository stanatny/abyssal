/** 离线复用已验收 HF 实体，保留源曲面属性并生成独立紧凑 LOD 与单张不透明色图。 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, resolve, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { format } from "prettier";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Map();
for (let i = 2; i < process.argv.length; i += 2)
  args.set(process.argv[i], process.argv[i + 1]);
const tools = args.get("--tools"),
  archive = args.get("--archive-root");
if (!tools || !archive)
  throw Error(
    "Usage: node scripts/prepare_seabed_hf_cover.mjs --tools PATH --archive-root REPOSITORY [--out PATH] [--evidence PATH]",
  );
const output = resolve(
    args.get("--out") || join(repository, "src/assets/models"),
  ),
  evidence = args.get("--evidence"),
  require = createRequire(join(resolve(tools), "package.json")),
  { MeshoptSimplifier } = await import(
    pathToFileURL(require.resolve("meshoptimizer")).href
  ),
  sharp = (await import(pathToFileURL(require.resolve("sharp")).href)).default;
await MeshoptSimplifier.ready;
await mkdir(output, { recursive: true });
const definitions = [
  {
    kind: "sponge",
    source: "reef_sponge",
    raw: ".local/hawaii_reef_life_20261020/sponge_attempt_02/sponge_trellis_raw.glb",
    seed: 743145,
    target: 1000,
    farTarget: 600,
  },
  {
    kind: "fan",
    source: "reef_fan",
    raw: ".local/hawaii_reef_life_20261020/fan_attempt_01/fan_trellis_raw.glb",
    seed: 743042,
    target: 1200,
    farTarget: 850,
  },
  {
    kind: "siphon",
    source: "europa_siphon",
    raw: ".local/europa_rare_colonies_hf_20261026/europa_siphon_attempt_01/europa_siphon_trellis_raw.glb",
    seed: 746062,
    target: 1000,
    farTarget: 476,
  },
  {
    kind: "stone",
    source: "bermuda_rock",
    raw: ".local/bermuda_batch13_20261024/bermuda_rock_attempt_02/bermuda_rock_trellis_raw.glb",
    seed: 744243,
    target: 256,
    farTarget: 80,
  },
];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex"),
  decode = (value, Type) =>
    new Type(Uint8Array.from(Buffer.from(value, "base64")).buffer),
  encode = (array) =>
    Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString(
      "base64",
    );
const atlasSize = 1024,
  tileSize = 512,
  gutter = 8,
  interior = tileSize - gutter * 2,
  atlasPixels = Buffer.alloc(atlasSize * atlasSize * 3),
  assets = [];

function bounds(position) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3], position[i]);
    max[i % 3] = Math.max(max[i % 3], position[i]);
  }
  const center = min.map((value, axis) => (value + max[axis]) / 2);
  let radius = 0,
    rootRadius = 0;
  for (let i = 0; i < position.length; i += 3) {
    radius = Math.max(
      radius,
      Math.hypot(...center.map((value, axis) => position[i + axis] - value)),
    );
    rootRadius = Math.max(
      rootRadius,
      Math.hypot(...position.subarray(i, i + 3)),
    );
  }
  return {
    min,
    max,
    size: min.map((value, axis) => max[axis] - value),
    root: [0, 0, 0],
    rootRadius,
    sphere: { center, radius },
  };
}

function fallbackColors(uv, image) {
  const result = new Uint8Array((uv.length / 2) * 3);
  for (let i = 0; i < uv.length / 2; i++) {
    const x = Math.round((uv[i * 2] / 65535) * (image.info.width - 1)),
      y = Math.round((uv[i * 2 + 1] / 65535) * (image.info.height - 1));
    for (let channel = 0; channel < 3; channel++) {
      const srgb = image.data[(y * image.info.width + x) * 3 + channel] / 255,
        linear =
          srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      result[i * 3 + channel] = Math.round(linear * 255);
    }
  }
  return result;
}

function compact(source, indices) {
  const remap = new Map(),
    ids = [],
    outputIndices = [];
  for (const id of indices) {
    if (!remap.has(id)) {
      remap.set(id, ids.length);
      ids.push(id);
    }
    outputIndices.push(remap.get(id));
  }
  if (ids.length > 65535) throw Error("Compact vertex budget exceeded");
  const position = Float32Array.from(
      ids.flatMap((id) =>
        Array.from(source.position.subarray(id * 3, id * 3 + 3)),
      ),
    ),
    b = bounds(position),
    quantized = Uint16Array.from(position, (value, i) =>
      Math.round(
        ((value - b.min[i % 3]) / (b.max[i % 3] - b.min[i % 3] || 1)) * 65535,
      ),
    ),
    normal = Int16Array.from(
      ids.flatMap((id) =>
        Array.from(source.normal.subarray(id * 3, id * 3 + 3)),
      ),
    ),
    uv = Uint16Array.from(
      ids.flatMap((id) => Array.from(source.uv.subarray(id * 2, id * 2 + 2))),
    ),
    color = Uint8Array.from(
      ids.flatMap((id) =>
        Array.from(source.color.subarray(id * 3, id * 3 + 3)),
      ),
    ),
    index = Uint16Array.from(outputIndices);
  let minimumNormalLength = Infinity;
  for (let i = 0; i < normal.length; i += 3)
    minimumNormalLength = Math.min(
      minimumNormalLength,
      Math.hypot(...normal.subarray(i, i + 3)) / 32767,
    );
  if (minimumNormalLength < 0.98 || !position.every(Number.isFinite))
    throw Error("Invalid retained HF surface attributes");
  const renderedPositions = Float32Array.from(
      quantized,
      (value, i) =>
        b.min[i % 3] + (value / 65535) * (b.max[i % 3] - b.min[i % 3]),
    ),
    renderedBounds = bounds(renderedPositions);
  let maxQuantizationError = 0;
  for (let i = 0; i < position.length; i++)
    maxQuantizationError = Math.max(
      maxQuantizationError,
      Math.abs(renderedPositions[i] - position[i]),
    );
  return {
    vertices: ids.length,
    triangles: index.length / 3,
    min: b.min,
    max: b.max,
    bounds: renderedBounds,
    position: encode(quantized),
    normal: encode(normal),
    uv: encode(uv),
    color: encode(color),
    index: encode(index),
    sourceVertices: encode(
      Uint16Array.from(ids, (id) => source.originIndices?.[id] ?? id),
    ),
    minimumNormalLength,
    maxQuantizationError,
    bufferBytes:
      quantized.byteLength +
      normal.byteLength +
      uv.byteLength +
      color.byteLength +
      index.byteLength,
  };
}

function distantSurface(source, quantized, sourceUv, image, definition) {
  const keys = new Map(),
    weld = new Uint32Array(quantized.length / 3),
    original = [],
    positions = [],
    colors = [],
    counts = [];
  const linear = (value) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  for (let id = 0; id < weld.length; id++) {
    const key = `${quantized[id * 3]}_${quantized[id * 3 + 1]}_${quantized[id * 3 + 2]}`;
    if (!keys.has(key)) {
      keys.set(key, original.length);
      original.push(id);
      positions.push(...source.position.subarray(id * 3, id * 3 + 3));
      colors.push(0, 0, 0);
      counts.push(0);
    }
    const vertex = keys.get(key),
      px = (sourceUv[id * 2] / 65535) * (image.info.width - 1),
      py = (sourceUv[id * 2 + 1] / 65535) * (image.info.height - 1),
      x0 = Math.floor(px),
      y0 = Math.floor(py),
      fx = px - x0,
      fy = py - y0;
    for (let channel = 0; channel < 3; channel++)
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const x = Math.min(image.info.width - 1, x0 + dx),
            y = Math.min(image.info.height - 1, y0 + dy),
            weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
          colors[vertex * 3 + channel] +=
            linear(image.data[(y * image.info.width + x) * 3 + channel]) *
            weight;
        }
    counts[vertex]++;
    weld[id] = vertex;
  }
  const position = Float32Array.from(positions),
    attributes = Float32Array.from(
      colors,
      (value, i) => value / counts[Math.floor(i / 3)],
    ),
    color = Uint8Array.from(attributes, (value) =>
      Math.round(Math.max(0, Math.min(1, value)) * 255),
    ),
    locks = Uint8Array.from(original, (id) =>
      Number(Math.abs(source.position[id * 3 + 1]) < 1e-6),
    ),
    index = Uint32Array.from(source.index, (id) => weld[id]),
    [reduced, error] = MeshoptSimplifier.simplifyWithAttributes(
      index,
      position,
      3,
      attributes,
      3,
      [0.05, 0.05, 0.05],
      locks,
      definition.farTarget * 3,
      0.18,
      ["LockBorder"],
    ),
    sums = new Float64Array(position.length);
  // 远景只用源色顶点色；焊接 UV 接缝后按最终面重算法线，绝不把跨图集三角面贴图。
  for (let i = 0; i < reduced.length; i += 3) {
    const a = reduced[i] * 3,
      b = reduced[i + 1] * 3,
      c = reduced[i + 2] * 3,
      ux = position[b] - position[a],
      uy = position[b + 1] - position[a + 1],
      uz = position[b + 2] - position[a + 2],
      vx = position[c] - position[a],
      vy = position[c + 1] - position[a + 1],
      vz = position[c + 2] - position[a + 2],
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c])
      for (let axis = 0; axis < 3; axis++) sums[v + axis] += n[axis];
  }
  const normal = new Int16Array(position.length),
    uv = new Uint16Array(original.length * 2);
  for (let i = 0; i < original.length; i++) {
    let n = Array.from(sums.subarray(i * 3, i * 3 + 3)),
      length = Math.hypot(...n);
    if (length < 1e-12) {
      n = Array.from(
        source.normal.subarray(original[i] * 3, original[i] * 3 + 3),
      );
      length = Math.hypot(...n);
    }
    for (let axis = 0; axis < 3; axis++)
      normal[i * 3 + axis] = Math.round((n[axis] / length) * 32767);
    uv.set(source.uv.subarray(original[i] * 2, original[i] * 2 + 2), i * 2);
  }
  return {
    packed: compact(
      { position, normal, uv, color, originIndices: original },
      reduced,
    ),
    error,
  };
}

for (const [tile, definition] of definitions.entries()) {
  const sourcePath = join(
      repository,
      "src/assets/models",
      `${definition.source}_hf_mesh.json`,
    ),
    colorPath = join(
      repository,
      "src/assets/models",
      `${definition.source}_hf_color.webp`,
    ),
    packedBytes = await readFile(sourcePath),
    packed = JSON.parse(packedBytes),
    raw = await readFile(join(resolve(archive), definition.raw));
  if (hash(raw) !== packed.sourceSha256)
    throw Error(`Raw HF provenance mismatch: ${definition.kind}`);
  const colorBytes = await readFile(colorPath),
    sourceAlbedo = await sharp(colorBytes)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
    texture = await sharp(colorBytes)
      .removeAlpha()
      .resize(interior, interior, { fit: "fill", kernel: "lanczos3" })
      .raw()
      .toBuffer({ resolveWithObject: true }),
    tx = (tile % 2) * tileSize,
    ty = Math.floor(tile / 2) * tileSize;
  if (texture.info.channels !== 3) throw Error("Expected opaque RGB albedo");
  for (let y = 0; y < tileSize; y++)
    for (let x = 0; x < tileSize; x++) {
      const sx = Math.max(0, Math.min(interior - 1, x - gutter)),
        sy = Math.max(0, Math.min(interior - 1, y - gutter)),
        from = (sy * interior + sx) * 3,
        to = ((ty + y) * atlasSize + tx + x) * 3;
      atlasPixels.set(texture.data.subarray(from, from + 3), to);
    }
  const q = decode(packed.position, Uint16Array),
    normal = decode(packed.normal, Int16Array),
    originalUv = decode(packed.uv, Uint16Array),
    color = packed.color
      ? decode(packed.color, Uint8Array)
      : fallbackColors(originalUv, sourceAlbedo),
    originalPosition = Float32Array.from(
      q,
      (value, i) =>
        packed.min[i % 3] +
        (value / 65535) * (packed.max[i % 3] - packed.min[i % 3]),
    ),
    sourceBounds = bounds(originalPosition),
    extent = sourceBounds.size,
    scale =
      definition.kind === "stone"
        ? Math.min(0.55 / Math.max(extent[0], extent[2]), 0.22 / extent[1])
        : Math.min(1 / extent[1], 1.5 / Math.max(extent[0], extent[2])),
    center = [
      (sourceBounds.min[0] + sourceBounds.max[0]) / 2,
      sourceBounds.min[1],
      (sourceBounds.min[2] + sourceBounds.max[2]) / 2,
    ],
    position = Float32Array.from(
      originalPosition,
      (value, i) => (value - center[i % 3]) * scale,
    ),
    uvRect = [
      (tx + gutter + 0.5) / atlasSize,
      (ty + gutter + 0.5) / atlasSize,
      (tx + tileSize - gutter - 0.5) / atlasSize,
      (ty + tileSize - gutter - 0.5) / atlasSize,
    ],
    uv = Uint16Array.from(originalUv, (value, i) =>
      Math.round(
        (uvRect[i % 2] +
          (value / 65535) * (uvRect[(i % 2) + 2] - uvRect[i % 2])) *
          65535,
      ),
    ),
    attributes = new Float32Array(packed.vertices * 5),
    locks = new Uint8Array(packed.vertices),
    indices = Uint32Array.from(decode(packed.index, Uint16Array));
  for (let i = 0; i < packed.vertices; i++) {
    attributes.set(
      [
        normal[i * 3] / 32767,
        normal[i * 3 + 1] / 32767,
        normal[i * 3 + 2] / 32767,
        originalUv[i * 2] / 65535,
        originalUv[i * 2 + 1] / 65535,
      ],
      i * 5,
    );
    if (Math.abs(originalPosition[i * 3 + 1] - sourceBounds.min[1]) < 1e-6)
      locks[i] = 1;
  }
  // 不跨 UV 不连续边界合并，不改顶点位置或属性；保留实际杯口和网孔的拓扑约束。
  const source = { position, normal, uv, color, index: indices },
    reduce = (target, error) =>
      MeshoptSimplifier.simplifyWithAttributes(
        indices,
        position,
        3,
        attributes,
        5,
        [0.3, 0.3, 0.3, 1, 1],
        locks,
        target * 3,
        error,
        ["LockBorder"],
      ),
    [nearIndices, nearError] = reduce(definition.target, 0.1),
    near = compact(source, nearIndices),
    distant = distantSurface(source, q, originalUv, sourceAlbedo, definition),
    far = distant.packed,
    farError = distant.error,
    data = {
      format: 1,
      kind: definition.kind,
      source: packed.source,
      sourceReused: true,
      newInference: false,
      sourceSha256: packed.sourceSha256,
      derivedFromPackedSha256: hash(packedBytes),
      textureSourceSha256: hash(colorBytes),
      sourceKind: definition.source,
      sourceSeed: definition.seed,
      sourceVertices: packed.vertices,
      sourceTriangles: packed.triangles,
      sourceNormalization: {
        center,
        scale,
        method: "Uniform scale with actual support minimum at Y=0",
      },
      atlas: {
        file: "seabed_cover_hf_color.webp",
        size: atlasSize,
        tile,
        gutter,
        uvRect,
        colorSpace: "srgb",
        opaque: true,
        nearOnly: true,
        vertexColors:
          "Near linear fallback only; disabled after albedo loads. Far always uses linear vertex colors with map=null.",
      },
      reduction: {
        method:
          "Near: UV-aware immutable vertices, locked UV discontinuities and support root. Far: welded position topology and original HF albedo sampled in linear space; area-weighted reduced normals, valid source-normal fallback.",
        nearTarget: definition.target,
        farTarget: definition.farTarget,
        nearError,
        farError,
        weights: [0.3, 0.3, 0.3, 1, 1],
      },
      ...near,
      farVertices: far.vertices,
      farTriangles: far.triangles,
      farMin: far.min,
      farMax: far.max,
      farBounds: far.bounds,
      farPosition: far.position,
      farNormal: far.normal,
      farUv: far.uv,
      farColor: far.color,
      farIndex: far.index,
      farSourceVertices: far.sourceVertices,
      farUsesTexture: false,
      farMinimumNormalLength: far.minimumNormalLength,
      farMaxQuantizationError: far.maxQuantizationError,
      farBufferBytes: far.bufferBytes,
    };
  // sourceVertices 总数保留为数值；近景实际源索引单列，便于独立来源审计。
  data.nearSourceVertices = near.sourceVertices;
  data.sourceVertices = packed.vertices;
  const file = `seabed_cover_hf_${definition.kind}.json`,
    bytes = Buffer.from(await format(JSON.stringify(data), { parser: "json" }));
  await writeFile(join(output, file), bytes);
  assets.push({
    kind: definition.kind,
    file,
    sha256: hash(bytes),
    bytes: bytes.length,
    sourceKind: definition.source,
    rawGlbSha256: packed.sourceSha256,
    rawGlbBytes: raw.length,
    packedSourceSha256: hash(packedBytes),
    sourceAlbedoSha256: hash(colorBytes),
    sourceSeed: definition.seed,
    triangles: near.triangles,
    farTriangles: far.triangles,
    vertices: near.vertices,
    farVertices: far.vertices,
    bufferBytes: near.bufferBytes + far.bufferBytes,
    root: [0, 0, 0],
    bounds: near.bounds,
    farBounds: far.bounds,
    atlasTile: tile,
    uvRect,
  });
  console.log(JSON.stringify(assets.at(-1)));
}
const atlasBytes = await sharp(atlasPixels, {
    raw: { width: atlasSize, height: atlasSize, channels: 3 },
  })
    .webp({ quality: 94, effort: 6 })
    .toBuffer(),
  atlasFile = "seabed_cover_hf_color.webp";
await writeFile(join(output, atlasFile), atlasBytes);
const decoded = await sharp(atlasBytes).metadata();
if (
  decoded.hasAlpha ||
  decoded.width !== atlasSize ||
  decoded.height !== atlasSize
)
  throw Error("Atlas must decode as opaque 1024-square albedo");
const manifest = {
  format: 1,
  source:
    "Accepted Microsoft TRELLIS.2-4B project meshes, offline derivative reuse",
  newInference: false,
  providerJobs: 0,
  modelRevision: "af44b45f2e35a493886929c6d786e563ec68364d",
  spaceRevision: "ebf60b20fc5a4607f90a1c11c0aab0ceeda5429d",
  modelLicense: "MIT",
  geometryMethod:
    "Strict UV-aware textured near reduction; welded color-only far reduction with recomputed normals; original source positions uniformly fitted, independent compact near/far buffers",
  atlas: {
    file: atlasFile,
    sha256: hash(atlasBytes),
    bytes: atlasBytes.length,
    width: decoded.width,
    height: decoded.height,
    channels: decoded.channels,
    hasAlpha: decoded.hasAlpha,
    colorSpace: "srgb",
    premultiplied: false,
    nearOnly: true,
    tileSize,
    interior,
    gutter,
    gutterMethod: "Eight-pixel edge extrusion per tile, sample-center UV inset",
    decodedRgbaBytes: atlasSize * atlasSize * 4,
    estimatedRgbaMipBytes: Math.ceil((atlasSize * atlasSize * 4 * 4) / 3),
  },
  assets,
};
await writeFile(
  join(output, "seabed_cover_hf_sources.json"),
  await format(JSON.stringify(manifest), { parser: "json" }),
);
if (evidence) {
  await mkdir(resolve(evidence), { recursive: true });
  await writeFile(
    join(resolve(evidence), "conversion.json"),
    JSON.stringify(
      { ...manifest, output: relative(repository, output) },
      null,
      2,
    ) + "\n",
  );
}
console.log(
  JSON.stringify({
    atlas: manifest.atlas,
    nearTriangles: assets.reduce((sum, asset) => sum + asset.triangles, 0),
    farTriangles: assets.reduce((sum, asset) => sum + asset.farTriangles, 0),
  }),
);
