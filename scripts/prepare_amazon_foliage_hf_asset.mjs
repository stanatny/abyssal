/** 离线收集完整 HF 植丛，保留真实形体与源着色；重展开后投回原始颜色。 */
import * as THREE from "three";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { format, resolveConfig } from "prettier";

const rebakeScript = new URL("./rebake_atlantis_hf_asset.mjs", import.meta.url);

const KINDS = new Set([
  "sword",
  "cabomba",
  "mayaca",
  "arrowleaf",
  "sedge",
  "creeping_patch",
]);
const encoded = (a) =>
  Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const hash = (a) => createHash("sha256").update(a).digest("hex");
const finite = (a, label) => {
  if (!a.every(Number.isFinite)) throw Error(`Nonfinite ${label}`);
  return a;
};
const srgbToLinear = (x) =>
  x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
const linearToSrgb = (x) =>
  x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;

/** 位置重合的 UV 接缝仍属于同一实体；不按最大连通体裁去独立叶片。 */
export function foliageComponents(positions, indices) {
  const parents = Int32Array.from(
      { length: positions.length / 3 },
      (_, i) => i,
    ),
    seen = new Uint8Array(parents.length),
    coincident = new Map();
  const find = (i) => {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  };
  const union = (a, b) => (parents[find(b)] = find(a));
  for (const id of indices) {
    if (seen[id]) continue;
    seen[id] = 1;
    const key = [0, 1, 2]
      .map((axis) => Math.round(positions[id * 3 + axis] * 1e7))
      .join(",");
    if (coincident.has(key)) union(id, coincident.get(key));
    else coincident.set(key, id);
  }
  for (let t = 0; t < indices.length; t += 3) {
    union(indices[t], indices[t + 1]);
    union(indices[t], indices[t + 2]);
  }
  const groups = new Map();
  for (let t = 0; t < indices.length; t += 3) {
    const key = find(indices[t]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return [...groups.values()].map((a) => new Uint32Array(a));
}

function materialDefinition(material, materialPolicy) {
  const texture = material?.getBaseColorTexture() ?? null,
    info = material?.getBaseColorTextureInfo() ?? null,
    transform = info?.getExtension("KHR_texture_transform");
  if (material?.getAlphaMode() === "BLEND")
    throw Error("BLEND material requires an explicit runtime material review");
  for (const getter of [
    "getNormalTexture",
    "getEmissiveTexture",
    "getOcclusionTexture",
  ])
    if (material?.[getter]?.())
      throw Error(
        `Preserve ${getter} with a separate reviewed surface pipeline`,
      );
  const metallicRoughnessTexture = material?.getMetallicRoughnessTexture?.();
  if (metallicRoughnessTexture && materialPolicy !== "matte")
    throw Error(
      "Preserve getMetallicRoughnessTexture or explicitly select materialPolicy=matte",
    );
  const factor = finite(
    material?.getBaseColorFactor() ?? [1, 1, 1, 1],
    "base color",
  );
  if (factor.some((value) => value < 0 || value > 1))
    throw Error("HDR base color requires a reviewed texture format");
  return {
    name: material?.getName() || "default-white",
    texture,
    factor,
    metallicRoughnessTexture,
    metallicFactor: material?.getMetallicFactor?.() ?? 1,
    roughnessFactor: material?.getRoughnessFactor?.() ?? 1,
    alphaMode: material?.getAlphaMode() ?? "OPAQUE",
    alphaCutoff: material?.getAlphaCutoff() ?? 0.5,
    texCoord: transform?.getTexCoord() ?? info?.getTexCoord() ?? 0,
    offset: transform?.getOffset() ?? [0, 0],
    scale: transform?.getScale() ?? [1, 1],
    rotation: transform?.getRotation() ?? 0,
  };
}

/** 遍历所有有实体的源节点；同一网格的多个实例分别保留。 */
export function collectFoliageSource(
  document,
  yaw = 0,
  { materialPolicy = "preserve" } = {},
) {
  if (!["preserve", "matte"].includes(materialPolicy))
    throw Error("Unknown foliage material policy");
  const positions = [],
    normals = [],
    uv = [],
    colors = [],
    indices = [],
    materials = [],
    materialIds = new Map(),
    usedMeshes = new Set(),
    primitives = [],
    rotation = new THREE.Matrix4().makeRotationY(yaw),
    world = new THREE.Matrix4(),
    normalMatrix = new THREE.Matrix3(),
    point = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    element = [];
  let hasColors = false,
    computedNormalPrimitives = 0,
    repairedSourceNormals = 0;
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (node.getSkin() || node.getExtension("EXT_mesh_gpu_instancing"))
      throw Error("Skins/GPU source instancing require explicit flattening");
    usedMeshes.add(mesh);
    world.multiplyMatrices(
      rotation,
      new THREE.Matrix4().fromArray(node.getWorldMatrix()),
    );
    finite(world.elements, "node transform");
    const determinant = world.determinant();
    if (Math.abs(determinant) < 1e-12) throw Error("Singular source transform");
    normalMatrix.getNormalMatrix(world);
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMode() !== 4 || primitive.listTargets().length)
        throw Error("Only unmorphed TRIANGLES foliage is supported");
      const material = primitive.getMaterial();
      if (!materialIds.has(material)) {
        materialIds.set(material, materials.length);
        materials.push(materialDefinition(material, materialPolicy));
      }
      const materialIndex = materialIds.get(material),
        definition = materials[materialIndex],
        p = primitive.getAttribute("POSITION"),
        n = primitive.getAttribute("NORMAL"),
        tex = primitive.getAttribute(`TEXCOORD_${definition.texCoord}`),
        color = primitive.getAttribute("COLOR_0"),
        firstVertex = positions.length / 3,
        badNormals = [];
      if (!p || p.getElementSize() !== 3)
        throw Error("Missing source POSITION");
      if (definition.texture && (!tex || tex.getElementSize() !== 2))
        throw Error("Textured primitive has no selected UV accessor");
      for (const attribute of [n, tex, color])
        if (attribute && attribute.getCount() !== p.getCount())
          throw Error("Mismatched source attribute counts");
      const sourceIndex =
        primitive.getIndices()?.getArray() ??
        Uint32Array.from({ length: p.getCount() }, (_, i) => i);
      if (!sourceIndex.length || sourceIndex.length % 3)
        throw Error("Invalid source triangle indices");
      const firstIndex = indices.length;
      for (let v = 0; v < p.getCount(); v++) {
        p.getElement(v, element);
        finite(element, "position");
        point
          .fromArray(element)
          .applyMatrix4(world)
          .toArray(positions, positions.length);
        if (n) {
          n.getElement(v, element);
          normal
            .fromArray(finite(element, "normal"))
            .applyMatrix3(normalMatrix);
          if (normal.lengthSq() < 1e-12) {
            badNormals.push(firstVertex + v);
            normals.push(0, 0, 0);
          } else normal.normalize().toArray(normals, normals.length);
        } else normals.push(0, 0, 0);
        if (tex) tex.getElement(v, element);
        else element.splice(0, element.length, 0.5, 0.5);
        const x = element[0] * definition.scale[0],
          y = element[1] * definition.scale[1],
          c = Math.cos(definition.rotation),
          s = Math.sin(definition.rotation),
          u = x * c - y * s + definition.offset[0],
          vv = x * s + y * c + definition.offset[1];
        finite([u, vv], "UV");
        if (Math.min(u, vv) < -1e-6 || Math.max(u, vv) > 1 + 1e-6)
          throw Error("UV outside [0,1] requires a reviewed tiled atlas");
        uv.push(Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, vv)));
        if (color) {
          color.getElement(v, element);
          if (color.getElementSize() === 4 && Math.abs(element[3] - 1) > 1e-6)
            throw Error("Vertex alpha requires explicit runtime support");
          const rgb = finite(element.slice(0, 3), "vertex color");
          if (rgb.some((value) => value < 0 || value > 1))
            throw Error("HDR vertex color cannot be packed losslessly to RGB8");
          colors.push(...rgb);
          hasColors = true;
        } else colors.push(1, 1, 1);
      }
      for (let t = 0; t < sourceIndex.length; t += 3) {
        const ids = [sourceIndex[t], sourceIndex[t + 1], sourceIndex[t + 2]];
        if (
          ids.some(
            (id) => !Number.isInteger(id) || id < 0 || id >= p.getCount(),
          )
        )
          throw Error("Source index outside primitive");
        if (determinant < 0) [ids[1], ids[2]] = [ids[2], ids[1]];
        indices.push(...ids.map((id) => id + firstVertex));
      }
      if (!n) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(positions.slice(firstVertex * 3), 3),
        );
        geometry.setIndex(
          Array.from(indices.slice(firstIndex), (id) => id - firstVertex),
        );
        geometry.computeVertexNormals();
        for (let i = 0; i < p.getCount() * 3; i++)
          normals[firstVertex * 3 + i] = geometry.attributes.normal.array[i];
        geometry.dispose();
        computedNormalPrimitives++;
      }
      if (badNormals.length) {
        // 仅为源零法线寻找同面有效法线；孤立退化点再取同实体最近的有效源法线。
        const bad = new Set(badNormals),
          best = new Map(),
          a = new THREE.Vector3(),
          b = new THREE.Vector3(),
          c = new THREE.Vector3(),
          candidate = new THREE.Vector3(),
          neighbor = new THREE.Vector3();
        for (let t = firstIndex; t < indices.length; t += 3) {
          const ids = indices.slice(t, t + 3);
          if (!ids.some((id) => bad.has(id))) continue;
          a.fromArray(positions, ids[0] * 3);
          b.fromArray(positions, ids[1] * 3).sub(a);
          c.fromArray(positions, ids[2] * 3).sub(a);
          b.cross(c);
          const areaWeight = b.lengthSq();
          if (areaWeight < 1e-30) continue;
          candidate.set(0, 0, 0);
          for (const id of ids)
            if (!bad.has(id))
              candidate.add(neighbor.fromArray(normals, id * 3));
          if (candidate.lengthSq() < 1e-12) candidate.copy(b);
          candidate.normalize();
          for (const id of ids)
            if (bad.has(id) && areaWeight > (best.get(id)?.weight ?? -1))
              best.set(id, { weight: areaWeight, normal: candidate.clone() });
        }
        for (const id of badNormals) {
          if (best.has(id)) best.get(id).normal.toArray(normals, id * 3);
          else {
            a.fromArray(positions, id * 3);
            let nearest = -1,
              distance = Infinity;
            for (let v = firstVertex; v < firstVertex + p.getCount(); v++) {
              if (bad.has(v)) continue;
              const squared = b
                .fromArray(positions, v * 3)
                .distanceToSquared(a);
              if (squared < distance) {
                distance = squared;
                nearest = v;
              }
            }
            if (nearest < 0)
              throw Error("No valid source face/normal for repair");
            b.fromArray(normals, nearest * 3).toArray(normals, id * 3);
          }
        }
        repairedSourceNormals += badNormals.length;
      }
      primitives.push({
        node: node.getName(),
        mesh: mesh.getName(),
        materialIndex,
        firstVertex,
        vertices: p.getCount(),
        triangles: sourceIndex.length / 3,
        worldMatrix: world.toArray(),
      });
    }
  }
  const uninstanced = document
    .getRoot()
    .listMeshes()
    .filter((m) => !usedMeshes.has(m));
  if (uninstanced.length)
    throw Error(
      `Uninstanced source meshes: ${uninstanced.map((m) => m.getName()).join(",")}`,
    );
  if (!indices.length) throw Error("No foliage source triangles");
  const box = new THREE.Box3();
  for (const id of indices)
    box.expandByPoint(point.fromArray(positions, id * 3));
  const height = box.max.y - box.min.y;
  if (!(height > 1e-8))
    throw Error("Source foliage has no usable vertical extent");
  const base = new THREE.Box3();
  for (const id of indices)
    if (positions[id * 3 + 1] <= box.min.y + height * 0.02)
      base.expandByPoint(point.fromArray(positions, id * 3));
  const root = base.getCenter(new THREE.Vector3());
  root.y = box.min.y;
  for (let i = 0; i < positions.length; i += 3)
    point
      .fromArray(positions, i)
      .sub(root)
      .multiplyScalar(1 / height)
      .toArray(positions, i);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uv: new Float32Array(uv),
    colors: hasColors ? new Float32Array(colors) : null,
    indices: new Uint32Array(indices),
    materials,
    primitives,
    computedNormalPrimitives,
    repairedSourceNormals,
    normalization: {
      center: root.toArray(),
      scale: 1 / height,
      basis: "lowest-2-percent-root-XZ/full-source-minY",
      originalMin: box.min.toArray(),
      originalMax: box.max.toArray(),
    },
  };
}

async function atlasFor(source, size, sharp) {
  const columns = Math.ceil(Math.sqrt(source.materials.length)),
    rows = Math.ceil(source.materials.length / columns),
    tileWidth = Math.floor(size / columns),
    tileHeight = Math.floor(size / rows),
    gutter = source.materials.length > 1 ? 4 : 0,
    innerWidth = tileWidth - 2 * gutter,
    innerHeight = tileHeight - 2 * gutter,
    pixels = new Uint8Array(size * size * 4),
    mappedUV = new Float32Array(source.uv.length),
    metadata = [];
  if (Math.min(innerWidth, innerHeight) < 32)
    throw Error("Too many materials for the requested atlas size");
  const masked = source.materials.filter((m) => m.alphaMode === "MASK");
  if (masked.some((m) => m.alphaCutoff !== masked[0].alphaCutoff))
    throw Error("Different source mask cutoffs require a reviewed atlas");
  for (let slot = 0; slot < source.materials.length; slot++) {
    const m = source.materials[slot],
      image = m.texture?.getImage(),
      left = (slot % columns) * tileWidth,
      top = Math.floor(slot / columns) * tileHeight;
    const decoded = image
      ? await sharp(image)
          .ensureAlpha()
          .resize(innerWidth, innerHeight, { fit: "fill" })
          .raw()
          .toBuffer()
      : Buffer.alloc(innerWidth * innerHeight * 4, 255);
    for (let y = 0; y < tileHeight; y++)
      for (let x = 0; x < tileWidth; x++) {
        const sx = Math.max(0, Math.min(innerWidth - 1, x - gutter)),
          sy = Math.max(0, Math.min(innerHeight - 1, y - gutter)),
          from = (sy * innerWidth + sx) * 4,
          to = ((top + y) * size + left + x) * 4;
        for (let c = 0; c < 3; c++)
          pixels[to + c] = Math.round(
            255 *
              linearToSrgb(srgbToLinear(decoded[from + c] / 255) * m.factor[c]),
          );
        pixels[to + 3] =
          m.alphaMode === "OPAQUE"
            ? 255
            : Math.round(decoded[from + 3] * m.factor[3]);
      }
    for (const p of source.primitives.filter((p) => p.materialIndex === slot))
      for (let v = p.firstVertex; v < p.firstVertex + p.vertices; v++) {
        mappedUV[v * 2] =
          (left + gutter + source.uv[v * 2] * innerWidth) / size;
        mappedUV[v * 2 + 1] =
          (top + gutter + source.uv[v * 2 + 1] * innerHeight) / size;
      }
    const mrImage = m.metallicRoughnessTexture?.getImage(),
      mrStats = mrImage ? await sharp(mrImage).stats() : null;
    metadata.push({
      name: m.name,
      textureSha256: image ? hash(image) : null,
      factor: m.factor,
      alphaMode: m.alphaMode,
      alphaCutoff: m.alphaCutoff,
      metallicFactor: m.metallicFactor,
      roughnessFactor: m.roughnessFactor,
      metallicRoughnessTexture: mrImage
        ? {
            sha256: hash(mrImage),
            bytes: mrImage.byteLength,
            channels: mrStats.channels.map((c) => ({
              min: c.min,
              max: c.max,
              mean: c.mean,
              stdev: c.stdev,
            })),
          }
        : null,
      tile: { left, top, width: tileWidth, height: tileHeight, gutter },
      uvTransform: {
        texCoord: m.texCoord,
        offset: m.offset,
        scale: m.scale,
        rotation: m.rotation,
      },
    });
  }
  return {
    pixels,
    uv: mappedUV,
    metadata,
    alphaMode: masked.length ? "MASK" : "OPAQUE",
    alphaCutoff: masked[0]?.alphaCutoff ?? 0.5,
  };
}

function simplifyTier(source, atlasUV, groups, target, error, simplifier) {
  const sourceTriangles = source.indices.length / 3,
    minimum = groups.map((g) => Math.min(2, g.length / 3)),
    floor = minimum.reduce((a, b) => a + b, 0),
    effectiveTarget = Math.max(target, floor),
    extra = Math.max(0, Math.min(sourceTriangles, effectiveTarget) - floor),
    available = Math.max(1, sourceTriangles - floor),
    output = { positions: [], normals: [], uv: [], colors: [], indices: [] },
    componentStats = [],
    sourceBox = new THREE.Box3(),
    sourcePoint = new THREE.Vector3();
  for (const id of source.indices)
    sourceBox.expandByPoint(sourcePoint.fromArray(source.positions, id * 3));
  for (let g = 0; g < groups.length; g++) {
    const mapping = new Map(),
      ids = [],
      index = [];
    for (const id of groups[g]) {
      if (!mapping.has(id)) {
        mapping.set(id, ids.length);
        ids.push(id);
      }
      index.push(mapping.get(id));
    }
    const positions = new Float32Array(ids.length * 3),
      stride = source.colors ? 8 : 5,
      attrs = new Float32Array(ids.length * stride),
      locks = new Uint8Array(ids.length);
    ids.forEach((id, v) => {
      positions.set(source.positions.subarray(id * 3, id * 3 + 3), v * 3);
      attrs.set(source.normals.subarray(id * 3, id * 3 + 3), v * stride);
      attrs.set(atlasUV.subarray(id * 2, id * 2 + 2), v * stride + 3);
      if (source.colors)
        attrs.set(source.colors.subarray(id * 3, id * 3 + 3), v * stride + 5);
      for (let axis = 0; axis < 3; axis++) {
        const value = source.positions[id * 3 + axis],
          label = ["x", "y", "z"][axis];
        if (
          Math.abs(value - sourceBox.min[label]) < 1e-7 ||
          Math.abs(value - sourceBox.max[label]) < 1e-7
        )
          locks[v] = 1;
      }
    });
    const requested = Math.min(
        index.length / 3,
        minimum[g] +
          Math.floor((extra * (index.length / 3 - minimum[g])) / available),
      ),
      [simplified, achievedError] = simplifier.simplifyWithAttributes(
        new Uint32Array(index),
        positions,
        3,
        attrs,
        stride,
        source.colors
          ? [0.025, 0.025, 0.025, 0, 0, 0.1, 0.1, 0.1]
          : [0.025, 0.025, 0.025, 0, 0],
        locks,
        requested * 3,
        error,
        ["Permissive"],
      );
    // 减面器可将极小的孤立片化为零；保留该源片并报告，不以预算为由删除。
    const retainedSource = !simplified.length,
      reduced = retainedSource ? new Uint32Array(index) : simplified;
    const remap = new Map();
    for (const id of reduced) {
      if (!remap.has(id)) {
        remap.set(id, output.positions.length / 3);
        output.positions.push(...positions.subarray(id * 3, id * 3 + 3));
        output.normals.push(...attrs.subarray(id * stride, id * stride + 3));
        output.uv.push(...attrs.subarray(id * stride + 3, id * stride + 5));
        if (source.colors)
          output.colors.push(
            ...attrs.subarray(id * stride + 5, id * stride + 8),
          );
      }
      output.indices.push(remap.get(id));
    }
    componentStats.push({
      sourceTriangles: index.length / 3,
      requestedTriangles: requested,
      triangles: reduced.length / 3,
      error: achievedError,
      retainedSource,
    });
  }
  const box = new THREE.Box3().setFromArray(output.positions),
    min = box.min.toArray(),
    max = box.max.toArray(),
    q = new Uint16Array(output.positions.length),
    normal = new Int16Array(output.normals.length),
    uv = new Uint16Array(output.uv.length);
  if (output.positions.length / 3 > 65535)
    throw Error("Packed foliage exceeds Uint16 vertex range");
  for (let i = 0; i < q.length; i++) {
    const axis = i % 3,
      span = max[axis] - min[axis];
    q[i] = span
      ? Math.round(((output.positions[i] - min[axis]) / span) * 65535)
      : 0;
    normal[i] = Math.round(
      Math.max(-1, Math.min(1, output.normals[i])) * 32767,
    );
  }
  for (let i = 0; i < uv.length; i++) uv[i] = Math.round(output.uv[i] * 65535);
  return {
    vertices: q.length / 3,
    triangles: output.indices.length / 3,
    min,
    max,
    position: encoded(q),
    normal: encoded(normal),
    uv: encoded(uv),
    index: encoded(new Uint16Array(output.indices)),
    ...(source.colors
      ? {
          color: encoded(
            Uint8Array.from(output.colors, (x) => Math.round(x * 255)),
          ),
        }
      : {}),
    simplification: {
      requestedTriangles: target,
      minimumForComponents: floor,
      achievedTriangles: output.indices.length / 3,
      budgetMet: output.indices.length / 3 <= target,
      targetError: error,
      flags: ["Permissive"],
      attributeWeights: { normal: 0.025, uv: 0, color: 0.1 },
      sourceComponents: groups.length,
      retainedComponents: componentStats.length,
      components: componentStats,
    },
  };
}

/** 仅按实际XYZ焊接；在原源表面保护测地细枝及一圈邻面，不添加合成枝杆。 */
export function planConnectedFoliage(
  source,
  { targetTriangles: target, maxError: error, maxPasses = 3 },
  S,
) {
  if (
    !source?.positions?.length ||
    source.positions.length % 3 ||
    source.normals?.length !== source.positions.length ||
    !source.indices?.length ||
    source.indices.length % 3
  )
    throw Error("Invalid connected foliage source arrays");
  if (
    !source.positions.every(Number.isFinite) ||
    !source.normals.every(Number.isFinite)
  )
    throw Error("Nonfinite connected foliage source");
  if (
    !source.indices.every(
      (i) => Number.isInteger(i) && i >= 0 && i < source.positions.length / 3,
    )
  )
    throw Error("Connected foliage source index outside vertices");
  if (
    !Number.isInteger(target) ||
    target < 1 ||
    !Number.isFinite(error) ||
    error <= 0 ||
    !Number.isInteger(maxPasses) ||
    maxPasses < 0 ||
    maxPasses > 8
  )
    throw Error("Invalid bounded connected foliage options");
  if (
    typeof S?.simplify !== "function" ||
    typeof S?.simplifyWithAttributes !== "function"
  )
    throw Error("Missing connected foliage simplifier");
  if (source.colors)
    throw Error(
      "Connected vertex-color transfer needs an explicit reviewed path",
    );
  const rawP = source.positions,
    rawN = source.normals,
    rawI = source.indices,
    sourceMap = new Map(),
    rawToUnique = new Int32Array(rawP.length / 3).fill(-1),
    pos = [],
    candidates = [],
    wi = [];
  for (const rawId of rawI) {
    if (rawToUnique[rawId] < 0) {
      const key = `${rawP[rawId * 3]}/${rawP[rawId * 3 + 1]}/${rawP[rawId * 3 + 2]}`;
      let id = sourceMap.get(key);
      if (id === undefined) {
        id = pos.length / 3;
        sourceMap.set(key, id);
        pos.push(rawP[rawId * 3], rawP[rawId * 3 + 1], rawP[rawId * 3 + 2]);
        candidates.push([]);
      }
      rawToUnique[rawId] = id;
      candidates[id].push(rawId);
    }
    wi.push(rawToUnique[rawId]);
  }
  const p = new Float32Array(pos),
    n = p.length / 3,
    clean = [],
    faceKeys = new Set(),
    va = new THREE.Vector3(),
    vb = new THREE.Vector3(),
    vc = new THREE.Vector3();
  let removedDuplicates = 0,
    removedDegenerate = 0;
  for (let t = 0; t < wi.length; t += 3) {
    const ids = wi.slice(t, t + 3);
    va.fromArray(p, ids[0] * 3);
    vb.fromArray(p, ids[1] * 3).sub(va);
    vc.fromArray(p, ids[2] * 3).sub(va);
    if (new Set(ids).size < 3 || vb.cross(vc).lengthSq() < 1e-28) {
      removedDegenerate++;
      continue;
    }
    const key = [...ids].sort((a, b) => a - b).join("/");
    if (faceKeys.has(key)) {
      removedDuplicates++;
      continue;
    }
    faceKeys.add(key);
    clean.push(...ids);
  }
  const sourceI = new Uint32Array(clean),
    adj = Array.from({ length: n }, () => []),
    incident = Array.from({ length: n }, () => []),
    zeroAttrs = new Float32Array(n);
  for (let t = 0; t < sourceI.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = sourceI[t + k],
        b = sourceI[t + ((k + 1) % 3)];
      incident[a].push(t / 3);
      va.fromArray(p, a * 3);
      vb.fromArray(p, b * 3);
      const w = va.distanceTo(vb);
      adj[a].push([b, w]);
      adj[b].push([a, w]);
    }
  }
  function components(idx) {
    const parent = Int32Array.from({ length: n }, (_, i) => i),
      find = (i) => {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]];
          i = parent[i];
        }
        return i;
      };
    for (let t = 0; t < idx.length; t += 3) {
      parent[find(idx[t + 1])] = find(idx[t]);
      parent[find(idx[t + 2])] = find(idx[t]);
    }
    const g = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(idx[t]);
      if (!g.has(r)) g.set(r, []);
      g.get(r).push(idx[t], idx[t + 1], idx[t + 2]);
    }
    return [...g.values()].map((a) => new Uint32Array(a));
  }
  class Heap {
    a = [];
    push(v) {
      let i = this.a.length;
      this.a.push(v);
      while (i) {
        let parent = (i - 1) >> 1;
        if (this.a[parent][0] <= v[0]) break;
        this.a[i] = this.a[parent];
        i = parent;
      }
      this.a[i] = v;
    }
    pop() {
      const first = this.a[0],
        last = this.a.pop();
      if (this.a.length) {
        let i = 0;
        while (i * 2 + 1 < this.a.length) {
          let j = i * 2 + 1;
          if (j + 1 < this.a.length && this.a[j + 1][0] < this.a[j][0]) j++;
          if (this.a[j][0] >= last[0]) break;
          this.a[i] = this.a[j];
          i = j;
        }
        this.a[i] = last;
      }
      return first;
    }
  }
  function protectPaths(group, low, locks) {
    const parts = components(low),
      labels = new Int32Array(n).fill(-1),
      prev = new Int32Array(n).fill(-1),
      dist = new Float64Array(n).fill(Infinity),
      heap = new Heap();
    parts.forEach((part, label) => {
      for (const id of new Set(part)) {
        labels[id] = label;
        dist[id] = 0;
        heap.push([0, id]);
      }
    });
    while (heap.a.length) {
      const [cost, v] = heap.pop();
      if (cost !== dist[v]) continue;
      for (const [to, w] of adj[v])
        if (cost + w < dist[to]) {
          dist[to] = cost + w;
          labels[to] = labels[v];
          prev[to] = v;
          heap.push([dist[to], to]);
        }
    }
    const pairEdges = new Map();
    for (const v of new Set(group))
      for (const [to, w] of adj[v])
        if (labels[v] >= 0 && labels[to] >= 0 && labels[v] !== labels[to]) {
          const a = labels[v],
            b = labels[to],
            key = a < b ? a + "/" + b : b + "/" + a,
            cost = dist[v] + w + dist[to];
          if (cost < (pairEdges.get(key)?.cost ?? Infinity))
            pairEdges.set(key, { a, b, v, to, cost });
        }
    const uf = Int32Array.from({ length: parts.length }, (_, i) => i),
      find = (i) => {
        while (uf[i] !== i) {
          uf[i] = uf[uf[i]];
          i = uf[i];
        }
        return i;
      },
      pathVertices = new Set();
    let bridges = 0;
    for (const e of [...pairEdges.values()].sort((a, b) => a.cost - b.cost)) {
      const a = find(e.a),
        b = find(e.b);
      if (a === b) continue;
      uf[b] = a;
      bridges++;
      for (const end of [e.v, e.to])
        for (let at = end; at >= 0; at = prev[at]) pathVertices.add(at);
      if (bridges === parts.length - 1) break;
    }
    const faces = new Set();
    for (const v of pathVertices) for (const f of incident[v]) faces.add(f);
    let addedLocks = 0;
    for (const f of faces)
      for (let k = 0; k < 3; k++) {
        const id = sourceI[f * 3 + k];
        if (!locks[id]) {
          locks[id] = 1;
          addedLocks++;
        }
      }
    return {
      piecesBefore: parts.length,
      geodesicBridges: bridges,
      pathVertices: pathVertices.size,
      protectedSourceFaces: faces.size,
      addedLocks,
      reachable: bridges === parts.length - 1,
    };
  }

  const sourceGroups = components(sourceI),
    sourceCount = sourceI.length / 3,
    minimum = sourceGroups.reduce(
      (sum, g) => sum + Math.min(2, g.length / 3),
      0,
    );
  if (!sourceGroups.length)
    throw Error("Connected foliage has no nondegenerate source faces");
  const all = [],
    stats = [];
  for (let g = 0; g < sourceGroups.length; g++) {
    const group = sourceGroups[g],
      requested = Math.min(
        group.length / 3,
        Math.min(2, group.length / 3) +
          Math.floor(
            (Math.max(0, target - minimum) *
              (group.length / 3 - Math.min(2, group.length / 3))) /
              Math.max(1, sourceCount - minimum),
          ),
      ),
      locks = new Uint8Array(n);
    let [low, e] = S.simplify(group, p, 3, requested * 3, error, []);
    if (!low.length) low = group;
    const baselineTriangles = low.length / 3,
      baselinePieces = components(low).length,
      passes = [];
    for (let pass = 0; pass < maxPasses && components(low).length > 1; pass++) {
      const protectedInfo = protectPaths(group, low, locks);
      passes.push(protectedInfo);
      if (!protectedInfo.reachable) break;
      [low, e] = S.simplifyWithAttributes(
        group,
        p,
        3,
        zeroAttrs,
        1,
        [0],
        locks,
        requested * 3,
        error,
        [],
      );
      if (!low.length) low = group;
    }
    for (const id of low) all.push(id);
    stats.push({
      sourceComponent: g,
      sourceTriangles: group.length / 3,
      requestedTriangles: requested,
      baselineTriangles,
      baselinePieces,
      triangles: low.length / 3,
      pieces: components(low).length,
      lockedVertices: locks.reduce((a, b) => a + b, 0),
      passes,
      error: e,
    });
  }
  const idx = new Uint32Array(all),
    main = stats.reduce((a, b) =>
      a.sourceTriangles > b.sourceTriangles ? a : b,
    ),
    report = {
      target,
      triangles: idx.length / 3,
      baselineTriangles: stats.reduce((sum, g) => sum + g.baselineTriangles, 0),
      additionalTriangles: stats.reduce(
        (sum, g) => sum + g.triangles - g.baselineTriangles,
        0,
      ),
      sourceComponents: sourceGroups.length,
      postComponents: components(idx).length,
      main,
      allSourceComponentsWhole: stats.every((g) => g.pieces === 1),
      stats,
    };
  const pp = [],
    nn = [],
    ind = [],
    cornerMap = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    va.fromArray(p, idx[t] * 3);
    vb.fromArray(p, idx[t + 1] * 3).sub(va);
    vc.fromArray(p, idx[t + 2] * 3).sub(va);
    const face = vb.cross(vc).normalize();
    for (let k = 0; k < 3; k++) {
      const id = idx[t + k];
      let best = candidates[id][0],
        bestDot = -Infinity;
      for (const sourceId of candidates[id]) {
        const dot =
          rawN[sourceId * 3] * face.x +
          rawN[sourceId * 3 + 1] * face.y +
          rawN[sourceId * 3 + 2] * face.z;
        if (dot > bestDot) {
          bestDot = dot;
          best = sourceId;
        }
      }
      const sign = bestDot < 0 ? -1 : 1,
        key = id + "/" + best + "/" + sign;
      if (!cornerMap.has(key)) {
        cornerMap.set(key, pp.length / 3);
        pp.push(...p.subarray(id * 3, id * 3 + 3));
        nn.push(
          rawN[best * 3] * sign,
          rawN[best * 3 + 1] * sign,
          rawN[best * 3 + 2] * sign,
        );
      }
      ind.push(cornerMap.get(key));
    }
  }

  const box = new THREE.Box3().setFromArray(pp),
    min = box.min.toArray(),
    max = box.max.toArray(),
    pq = new Uint16Array(pp.length),
    nq = new Int16Array(nn.length),
    uv = new Uint16Array((pp.length / 3) * 2);
  for (let i = 0; i < pp.length; i++) {
    const axis = i % 3,
      span = max[axis] - min[axis];
    pq[i] = span ? Math.round(((pp[i] - min[axis]) / span) * 65535) : 0;
    nq[i] = Math.round(Math.max(-1, Math.min(1, nn[i])) * 32767);
  }
  if (pp.length / 3 > 65535)
    throw Error(
      "Connected foliage exceeds Uint16 vertex range; requires an explicit format review",
    );
  return {
    vertices: pp.length / 3,
    triangles: ind.length / 3,
    min,
    max,
    position: encoded(pq),
    normal: encoded(nq),
    uv: encoded(uv),
    index: encoded(new Uint16Array(ind)),
    simplification: {
      method: "exact-position welded geometry; no Permissive or Prune",
      requestedTriangles: target,
      maxError: error,
      sourceComponents: sourceGroups.length,
      components: stats,
    },
    structuralRepair: {
      method:
        "Protect original source geodesic connector paths plus one-ring source faces with vertex locks; no fabricated tubes or overlapping source overlays.",
      normalTransfer:
        "Exact original-position source corner normal selected by low-face orientation; opposite normals never averaged.",
      sourceVertices: rawP.length / 3,
      exactWeldedVertices: n,
      sourceTriangles: rawI.length / 3,
      removedDuplicateFaces: removedDuplicates,
      removedZeroAreaFaces: removedDegenerate,
      maxPasses,
      report,
    },
  };
}

/** 两档使用完整同源变换；先合并源材质，再按独立 UV 图集投回原始高模颜色。 */
export async function prepareAmazonFoliage({
  kind,
  input,
  tools,
  outDir,
  yaw = 0,
  nearTriangles = 6000,
  farTriangles = 1800,
  textureSize = 1024,
  materialPolicy = "preserve",
  bakeTools = tools,
  surfaceTransfer = "rebake",
  decimation = "attributes",
  nearMaxError = 0.012,
  farMaxError = 0.025,
  connectorPasses = 3,
  shareConnectedGeometry = false,
  lods = ["near", "far"],
}) {
  if (
    !KINDS.has(kind) ||
    !input ||
    !tools ||
    !outDir ||
    !Number.isFinite(yaw) ||
    ![512, 1024].includes(textureSize) ||
    !["rebake", "source-uv"].includes(surfaceTransfer) ||
    !["attributes", "connected"].includes(decimation) ||
    !Array.isArray(lods) ||
    !lods.length ||
    lods.some((lod) => !["near", "far"].includes(lod)) ||
    ![nearMaxError, farMaxError].every(
      (value) => Number.isFinite(value) && value > 0,
    ) ||
    ![nearTriangles, farTriangles].every((v) => Number.isInteger(v) && v > 0)
  )
    throw Error("Invalid foliage processing arguments");
  if (decimation === "connected" && surfaceTransfer !== "rebake")
    throw Error(
      "Connected source geometry requires source-projection rebaking",
    );
  const require = createRequire(join(resolve(tools), "package.json")),
    load = (name) => import(pathToFileURL(require.resolve(name)).href),
    { Document, NodeIO } = await load("@gltf-transform/core"),
    { ALL_EXTENSIONS } = await load("@gltf-transform/extensions"),
    { MeshoptSimplifier } = await load("meshoptimizer"),
    sharp = require("sharp"),
    raw = await readFile(resolve(input)),
    document = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .read(resolve(input)),
    source = collectFoliageSource(document, yaw, { materialPolicy }),
    groups = foliageComponents(source.positions, source.indices),
    receipts = [];
  await MeshoptSimplifier.ready;
  const workDir = join(resolve(outDir), ".processor"),
    sourceAtlas = await atlasFor(source, textureSize, sharp),
    flattenedPath = join(workDir, "full_normalized_source.glb");
  if (surfaceTransfer === "rebake") {
    if (sourceAtlas.alphaMode !== "OPAQUE")
      throw Error(
        "Source-projection bake requires a reviewed alpha-preserving path for MASK foliage",
      );
    await mkdir(workDir, { recursive: true });
    const flattened = new Document(),
      buffer = flattened.createBuffer(),
      scene = flattened.createScene("full-normalized-source"),
      texture = flattened
        .createTexture("original-combined-albedo")
        .setMimeType("image/png")
        .setImage(
          await sharp(sourceAtlas.pixels, {
            raw: { width: textureSize, height: textureSize, channels: 4 },
          })
            .png()
            .toBuffer(),
        ),
      material = flattened
        .createMaterial("original-albedo")
        .setBaseColorTexture(texture)
        .setMetallicFactor(0)
        .setRoughnessFactor(0.94)
        .setDoubleSided(true),
      attribute = (name, type, values) =>
        flattened.createAccessor(name, buffer).setType(type).setArray(values),
      primitive = flattened
        .createPrimitive()
        .setAttribute(
          "POSITION",
          attribute("source-position", "VEC3", source.positions),
        )
        .setAttribute(
          "NORMAL",
          attribute("source-normal", "VEC3", source.normals),
        )
        .setAttribute(
          "TEXCOORD_0",
          attribute("original-material-uv", "VEC2", sourceAtlas.uv),
        )
        .setIndices(attribute("full-source-indices", "SCALAR", source.indices))
        .setMaterial(material),
      mesh = flattened.createMesh("all-original-parts").addPrimitive(primitive);
    scene.addChild(flattened.createNode("normalized-source").setMesh(mesh));
    flattened.getRoot().setDefaultScene(scene);
    await new NodeIO().write(flattenedPath, flattened);
  }
  const tiers = [],
    configs = [
      ["near", nearTriangles, textureSize, nearMaxError],
      ["far", farTriangles, 512, farMaxError],
    ].filter(([lod]) => lods.includes(lod)),
    connectedPlans = new Map();
  if (decimation === "connected") {
    for (const [lod, target, _size, error] of configs)
      connectedPlans.set(
        lod,
        planConnectedFoliage(
          source,
          {
            targetTriangles: target,
            maxError: error,
            maxPasses: connectorPasses,
          },
          MeshoptSimplifier,
        ),
      );
    if (shareConnectedGeometry) {
      const choice = [...connectedPlans]
        .filter(
          ([, plan]) => plan.structuralRepair.report.allSourceComponentsWhole,
        )
        .sort((a, b) => a[1].triangles - b[1].triangles)[0];
      if (!choice)
        throw Error(
          "No fully connected source candidate is available for shared geometry",
        );
      for (const [lod] of configs)
        connectedPlans.set(lod, {
          ...choice[1],
          structuralRepair: {
            ...choice[1].structuralRepair,
            sharedGeometryAcrossTextureTiers: true,
            geometrySelectedFrom: choice[0],
          },
        });
    }
  }
  for (const [lod, target, size, error] of configs) {
    const atlas =
        surfaceTransfer === "rebake"
          ? sourceAtlas
          : await atlasFor(source, size, sharp),
      packed =
        decimation === "connected"
          ? connectedPlans.get(lod)
          : simplifyTier(
              source,
              atlas.uv,
              groups,
              target,
              error,
              MeshoptSimplifier,
            ),
      stem = `amazon_${kind}_foliage${lod === "far" ? "_far" : ""}_hf`,
      initialAsset = {
        format: 1,
        source: "Microsoft TRELLIS.2-4B",
        sourceSha256: hash(raw),
        kind: `amazon_${kind}_foliage`,
        modelKind: kind,
        lod,
        yaw,
        sourceNormalization: source.normalization,
        sourcePrimitives: source.primitives,
        sourceMaterials: atlas.metadata,
        textureSize: size,
        alphaMode: atlas.alphaMode,
        alphaCutoff: atlas.alphaCutoff,
        vertexColorBakedIntoAlbedo: false,
        materialPolicy,
        surfaceTransfer,
        decimation,
        ...(materialPolicy === "matte"
          ? {
              runtimeSurface: { metalness: 0, roughness: 0.94 },
              surfaceOverrideReason:
                "Approved natural matte foliage; generated metallic-roughness is retained in raw/provenance, not used as leaf metalness.",
            }
          : {}),
        computedNormalPrimitives: source.computedNormalPrimitives,
        repairedSourceNormals: source.repairedSourceNormals,
        ...packed,
      },
      initialTexture =
        surfaceTransfer === "source-uv"
          ? await sharp(atlas.pixels, {
              raw: { width: size, height: size, channels: 4 },
            })
              .webp({ quality: 94, alphaQuality: 100 })
              .toBuffer()
          : null;
    let asset = initialAsset,
      texture = initialTexture;
    if (surfaceTransfer === "rebake") {
      const tierDir = join(workDir, lod),
        temporary = join(tierDir, "low.json"),
        temporaryKind = stem.slice(0, -3);
      await mkdir(tierDir, { recursive: true });
      await writeFile(
        temporary,
        JSON.stringify({
          ...initialAsset,
          kind: temporaryKind,
          yaw: 0,
          sourceRotation: new THREE.Matrix4().toArray(),
          sourceNormalization: { center: [0, 0, 0], scale: 1 },
          albedoProjection: "normal",
        }),
      );
      const log = execFileSync(
        process.execPath,
        [
          fileURLToPath(rebakeScript),
          flattenedPath,
          temporary,
          resolve(tools),
          resolve(bakeTools),
          tierDir,
          "0.05",
        ],
        { maxBuffer: 32 * 1024 * 1024 },
      );
      await writeFile(join(tierDir, "rebake.log"), log);
      const baked = JSON.parse(
        await readFile(join(tierDir, `${stem}_mesh.json`), "utf8"),
      );
      asset = {
        ...initialAsset,
        ...baked,
        kind: initialAsset.kind,
        yaw,
        sourceSha256: initialAsset.sourceSha256,
        sourceNormalization: initialAsset.sourceNormalization,
        textureBake: {
          ...baked.textureBake,
          originalSourceSha256: initialAsset.sourceSha256,
          flattenedSource:
            "All source node instances/primitives/world transforms and material albedos; vertex color remains a separate multiplier.",
        },
        textureSize: size,
      };
      delete asset.sourceRotation;
      const bakedTexture = await readFile(join(tierDir, `${stem}_color.webp`));
      texture =
        size === 1024
          ? bakedTexture
          : await sharp(bakedTexture)
              .resize(size, size)
              .webp({ quality: 94, alphaQuality: 100 })
              .toBuffer();
      asset.bakeReport = JSON.parse(
        await readFile(
          join(tierDir, `${temporaryKind}_bake_report.json`),
          "utf8",
        ),
      );
    }
    tiers.push({ stem, asset, texture });
  }
  // 两档计算均成功后才开始写文件；调用方仍需核对实际文件和写入回执。
  await mkdir(resolve(outDir), { recursive: true });
  for (const { stem, asset, texture } of tiers) {
    const meshPath = join(resolve(outDir), `${stem}_mesh.json`),
      texturePath = join(resolve(outDir), `${stem}_color.webp`);
    await writeFile(
      meshPath,
      await format(JSON.stringify(asset), {
        ...(await resolveConfig(meshPath)),
        parser: "json",
      }),
    );
    await writeFile(texturePath, texture);
    receipts.push({
      lod: asset.lod,
      mesh: meshPath,
      texture: texturePath,
      meshSha256: hash(await readFile(meshPath)),
      textureSha256: hash(texture),
      vertices: asset.vertices,
      triangles: asset.triangles,
      textureBytes: texture.length,
      sourceComponents: groups.length,
      simplification: asset.simplification,
    });
  }
  return {
    kind,
    sourceSha256: hash(raw),
    sourceTriangles: source.indices.length / 3,
    sourcePrimitives: source.primitives.length,
    sourceMaterials: source.materials.length,
    repairedSourceNormals: source.repairedSourceNormals,
    sourceNormalization: source.normalization,
    materialPolicy,
    surfaceTransfer,
    decimation,
    outputs: receipts,
  };
}

const direct =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (direct) {
  const [
    kind,
    input,
    tools,
    outDir,
    yaw = "0",
    near = "6000",
    far = "1800",
    size = "1024",
    materialPolicy = "preserve",
    bakeTools = tools,
    ...flags
  ] = process.argv.slice(2);
  if (!outDir)
    throw Error(
      "Usage: kind raw.glb tools-dir out-dir [yaw=0] [near=6000] [far=1800] [textureSize=1024] [materialPolicy=preserve|matte] [bake-tools=tools-dir] [--decimation attributes|connected] [--near-error .012] [--far-error .025] [--connector-passes 3] [--share-connected] [--lods near,far]",
    );
  const extra = {};
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (flag === "--share-connected") extra.shareConnectedGeometry = true;
    else if (flag === "--decimation") extra.decimation = flags[++i];
    else if (flag === "--near-error") extra.nearMaxError = Number(flags[++i]);
    else if (flag === "--far-error") extra.farMaxError = Number(flags[++i]);
    else if (flag === "--connector-passes")
      extra.connectorPasses = Number(flags[++i]);
    else if (flag === "--lods") extra.lods = flags[++i]?.split(",");
    else throw Error(`Unknown foliage processor option: ${flag}`);
  }
  const receipt = await prepareAmazonFoliage({
    kind,
    input,
    tools,
    outDir,
    yaw: Number(yaw),
    nearTriangles: Number(near),
    farTriangles: Number(far),
    textureSize: Number(size),
    materialPolicy,
    bakeTools,
    ...extra,
  });
  console.log(JSON.stringify(receipt, null, 2));
}
