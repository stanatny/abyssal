import * as THREE from "three";
import { decodePackedArray } from "./packed_array.js";
import { createMaterialPreparation } from "./material_loading.js";
import sponge from "./assets/models/seabed_cover_hf_sponge.json" with { type: "json" };
import fan from "./assets/models/seabed_cover_hf_fan.json" with { type: "json" };
import siphon from "./assets/models/seabed_cover_hf_siphon.json" with { type: "json" };
import stone from "./assets/models/seabed_cover_hf_stone.json" with { type: "json" };

const definitions = { sponge, fan, siphon, stone };
const atlasUrl = new URL(
  "./assets/models/seabed_cover_hf_color.webp",
  import.meta.url,
);
let shared;

function decodeGeometry(packed, far, kind) {
  const field = (name) =>
      far ? `far${name[0].toUpperCase()}${name.slice(1)}` : name,
    min = packed[field("min")],
    max = packed[field("max")],
    count = packed[field("vertices")],
    quantized = decodePackedArray(packed[field("position")], Uint16Array),
    normals = decodePackedArray(packed[field("normal")], Int16Array),
    uvs = decodePackedArray(packed[field("uv")], Uint16Array),
    colors = decodePackedArray(packed[field("color")], Uint8Array),
    indices = decodePackedArray(packed[field("index")], Uint16Array);
  if (
    !Number.isInteger(count) ||
    count <= 0 ||
    quantized.length !== count * 3 ||
    normals.length !== count * 3 ||
    uvs.length !== count * 2 ||
    colors.length !== count * 3 ||
    indices.length === 0 ||
    indices.length % 3 !== 0 ||
    ![...(min || []), ...(max || [])].every(Number.isFinite) ||
    min?.length !== 3 ||
    max?.length !== 3
  )
    throw new Error(
      `Invalid HF seabed ${kind} ${far ? "far" : "near"} buffers`,
    );
  const positions = new Float32Array(quantized.length);
  for (let i = 0; i < quantized.length; i++) {
    const axis = i % 3;
    positions[i] = min[axis] + (quantized[i] / 65535) * (max[axis] - min[axis]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.name = `seabed_cover_${kind}_hf_${far ? "far" : "near"}`;
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3, true));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2, true));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3, true));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function metricsFor(kind, packed, geometry, farGeometry) {
  let radius = 0,
    footprintRadius = 0,
    bufferBytes = 0;
  const positions = geometry.attributes.position;
  for (const g of [geometry, farGeometry]) {
    for (const a of Object.values(g.attributes))
      bufferBytes += a.array.byteLength;
    bufferBytes += g.index.array.byteLength;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      radius = Math.max(radius, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
      footprintRadius = Math.max(
        footprintRadius,
        Math.hypot(p.getX(i), p.getZ(i)),
      );
    }
  }
  return Object.freeze({
    kind,
    vertices: positions.count,
    nearVertices: positions.count,
    farVertices: farGeometry.attributes.position.count,
    triangles: geometry.index.count / 3,
    nearTriangles: geometry.index.count / 3,
    farTriangles: farGeometry.index.count / 3,
    radius,
    footprintRadius,
    height: geometry.boundingBox.max.y - geometry.boundingBox.min.y,
    bufferBytes,
    root: Object.freeze([0, 0, 0]),
    min: Object.freeze(geometry.boundingBox.min.toArray()),
    max: Object.freeze(geometry.boundingBox.max.toArray()),
    farMin: Object.freeze(farGeometry.boundingBox.min.toArray()),
    farMax: Object.freeze(farGeometry.boundingBox.max.toArray()),
    sourceReused: packed.sourceReused === true,
    newInference: false,
    farTexture: false,
    farVertexColorMode: "hf_albedo_baked_linear",
  });
}

function createShared() {
  const record = {
    references: 0,
    assets: new Map(),
    subscribers: new Set(),
    texture: null,
    disposed: false,
    prepare: null,
  };
  record.prepare = createMaterialPreparation(
    [
      {
        name: "HF seabed cover atlas",
        url: atlasUrl,
        colorSpace: THREE.SRGBColorSpace,
        apply(texture) {
          texture.name = "seabed_cover_hf_atlas";
          texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.generateMipmaps = true;
          texture.anisotropy = 4;
          record.texture = texture;
          for (const material of record.subscribers) {
            material.map = texture;
            material.vertexColors = false;
            material.needsUpdate = true;
          }
        },
      },
    ],
    (ready) => {
      for (const material of record.subscribers)
        material.userData.texturesReady = ready;
    },
  );
  return record;
}

function disposeShared(record) {
  if (record.disposed) return;
  record.disposed = true;
  record.prepare.dispose();
  for (const asset of record.assets.values()) {
    asset.geometry.dispose();
    asset.farGeometry.dispose();
  }
  record.assets.clear();
  record.subscribers.clear();
  record.texture = null;
  if (shared === record) shared = undefined;
}

/** 共用只读 HF 近远形体和一张不透明色图；不在共享几何上缩放或改 UV，材质由各地图独立拥有。 */
export function acquireSeabedCoverHF(kind) {
  if (!Object.hasOwn(definitions, kind))
    throw new Error(`Unknown HF seabed cover kind: ${kind}`);
  const record = (shared ??= createShared());
  if (!record.assets.has(kind)) {
    let geometry, farGeometry;
    try {
      const packed = definitions[kind];
      geometry = decodeGeometry(packed, false, kind);
      farGeometry = decodeGeometry(packed, true, kind);
      record.assets.set(kind, {
        geometry,
        farGeometry,
        metrics: metricsFor(kind, packed, geometry, farGeometry),
      });
    } catch (error) {
      geometry?.dispose();
      farGeometry?.dispose();
      if (!record.references) disposeShared(record);
      throw error;
    }
  }
  record.references++;
  const asset = record.assets.get(kind);
  let released = false;
  return Object.freeze({
    geometry: asset.geometry,
    farGeometry: asset.farGeometry,
    metrics: asset.metrics,
    prepare: record.prepare,
    material(keep, { far = false } = {}) {
      if (released || record.disposed)
        throw new Error("Released HF seabed cover cannot create materials");
      if (typeof keep !== "function")
        throw new TypeError("HF seabed cover material requires an owner");
      const material = new THREE.MeshStandardMaterial({
        name: `seabed_cover_${kind}_hf_surface`,
        color: 0xffffff,
        vertexColors: far || !record.texture,
        map: far ? null : record.texture,
        roughness: 0.9,
        metalness: 0,
      });
      material.userData.texturesReady = far || !!record.texture;
      material.userData.seabedCoverHF = {
        kind,
        tier: far ? "far" : "near",
        sourceReused: asset.metrics.sourceReused,
        newInference: false,
        farTexture: false,
      };
      if (!far) record.subscribers.add(material);
      const dispose = material.dispose.bind(material);
      let disposed = false;
      material.dispose = () => {
        if (disposed) return;
        disposed = true;
        record.subscribers.delete(material);
        dispose();
      };
      try {
        keep(material);
      } catch (error) {
        material.dispose();
        throw error;
      }
      return material;
    },
    release() {
      if (released) return;
      released = true;
      if (--record.references === 0) disposeShared(record);
    },
  });
}
