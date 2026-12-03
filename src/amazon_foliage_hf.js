import * as THREE from "three";
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import sword from "./assets/models/amazon_sword_foliage_hf_mesh.json" with { type: "json" };
import swordFar from "./assets/models/amazon_sword_foliage_far_hf_mesh.json" with { type: "json" };
import cabomba from "./assets/models/amazon_cabomba_foliage_hf_mesh.json" with { type: "json" };
import cabombaFar from "./assets/models/amazon_cabomba_foliage_far_hf_mesh.json" with { type: "json" };
import mayaca from "./assets/models/amazon_mayaca_foliage_hf_mesh.json" with { type: "json" };
import mayacaFar from "./assets/models/amazon_mayaca_foliage_far_hf_mesh.json" with { type: "json" };
import arrowleaf from "./assets/models/amazon_arrowleaf_foliage_hf_mesh.json" with { type: "json" };
import arrowleafFar from "./assets/models/amazon_arrowleaf_foliage_far_hf_mesh.json" with { type: "json" };
import sedge from "./assets/models/amazon_sedge_foliage_hf_mesh.json" with { type: "json" };
import sedgeFar from "./assets/models/amazon_sedge_foliage_far_hf_mesh.json" with { type: "json" };
import creepingPatch from "./assets/models/amazon_creeping_patch_foliage_hf_mesh.json" with { type: "json" };
import creepingPatchFar from "./assets/models/amazon_creeping_patch_foliage_far_hf_mesh.json" with { type: "json" };

export const AMAZON_FOLIAGE_KINDS = Object.freeze([
  "sword",
  "cabomba",
  "mayaca",
  "arrowleaf",
  "sedge",
  "creeping_patch",
]);
const WORLD_SWAY = 0.12;
export const AMAZON_FOLIAGE_LOW_SWAY = 0.025;
// 近远层使用同一源高度、群落相位和低频节奏；幅度随实例尺寸缩小，保留原世界包络。
const MOTION = Object.freeze({
  sword: [17, 41, 0.2, 0.014],
  cabomba: [21, 53, 1.7, 0.018],
  mayaca: [19, 47, 3.1, 0.012],
  arrowleaf: [26, 59, 4.5, 0.01],
  sedge: [23, 43, 5.8, 0.016],
  creeping_patch: [24, 61, 2.4, 0.009],
});
const DEFINITIONS = {
  creeping_patch: {
    near: creepingPatch,
    far: creepingPatchFar,
    nearUrl: new URL(
      "./assets/models/amazon_creeping_patch_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_creeping_patch_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
  sword: {
    near: sword,
    far: swordFar,
    nearUrl: new URL(
      "./assets/models/amazon_sword_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_sword_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
  cabomba: {
    near: cabomba,
    far: cabombaFar,
    nearUrl: new URL(
      "./assets/models/amazon_cabomba_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_cabomba_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
  mayaca: {
    near: mayaca,
    far: mayacaFar,
    nearUrl: new URL(
      "./assets/models/amazon_mayaca_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_mayaca_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
  arrowleaf: {
    near: arrowleaf,
    far: arrowleafFar,
    nearUrl: new URL(
      "./assets/models/amazon_arrowleaf_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_arrowleaf_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
  sedge: {
    near: sedge,
    far: sedgeFar,
    nearUrl: new URL(
      "./assets/models/amazon_sedge_foliage_hf_color.webp",
      import.meta.url,
    ),
    farUrl: new URL(
      "./assets/models/amazon_sedge_foliage_far_hf_color.webp",
      import.meta.url,
    ),
  },
};

function animateMaterial(material, clock, kind, maxSway) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey(),
    [period, secondary, phase, relativeSway] = MOTION[kind] ?? MOTION.sword,
    motion = new THREE.Vector4(
      (Math.PI * 2) / period,
      (Math.PI * 2) / secondary,
      phase,
      relativeSway,
    );
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.amazonFoliageTime = clock;
    shader.uniforms.amazonFoliageMotion = { value: motion };
    shader.uniforms.amazonFoliageSwayLimit = { value: maxSway };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float amazonFoliageTime;\nuniform vec4 amazonFoliageMotion;\nuniform float amazonFoliageSwayLimit;",
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
float amazonFoliageHeight = clamp((position.y - 0.08) / 0.92, 0.0, 1.0);
float amazonFoliageScale = 1.0;
float amazonFoliagePhase = amazonFoliageMotion.z;
#ifdef USE_INSTANCING
amazonFoliageScale = max(length(instanceMatrix[0].xyz), 0.000001);
amazonFoliagePhase += instanceMatrix[3].x * 0.013 + instanceMatrix[3].z * 0.019;
#endif
float amazonFoliageEnvelope = smoothstep(0.0, 4.0, amazonFoliageTime);
float amazonFoliageWave = amazonFoliageEnvelope * (
  0.78 * sin(amazonFoliageTime * amazonFoliageMotion.x + amazonFoliagePhase) +
  0.22 * sin(amazonFoliageTime * amazonFoliageMotion.y + amazonFoliagePhase * 1.37));
float amazonFoliageSway = amazonFoliageWave * min(amazonFoliageSwayLimit, amazonFoliageScale * amazonFoliageMotion.w) / amazonFoliageScale;
float amazonFoliageOffset = amazonFoliageSway * amazonFoliageHeight * amazonFoliageHeight;
objectNormal.y -= 2.0 * amazonFoliageSway * amazonFoliageHeight / 0.92 * objectNormal.x;`,
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.x += amazonFoliageOffset;",
      )
      .replace(
        "(instanceMatrix * vec4(position, 1.0)).xyz",
        "(instanceMatrix * vec4(position + vec3(amazonFoliageOffset, 0.0, 0.0), 1.0)).xyz",
      );
  };
  material.customProgramCacheKey = () => `${key}_amazon_hf_foliage_wind_v2`;
}

/** 共享完整HF近远几何/贴图；依赖注入仅用于未生成资产前的资源生命周期验证。 */
export function createAmazonFoliageRegistry(
  definitions,
  { prepareMaterial = createMaterialPreparation } = {},
) {
  const cache = new Map();
  function build(kind, definition) {
    const tiers = {};
    try {
      for (const tier of ["near", "far"]) {
        const packed = definition[tier];
        const geometry = decodeOrganicMesh(packed, null, (_x, y, _z, color) =>
          color.set(y < 0.08 ? 0x726449 : 0x618443),
        );
        geometry.deleteAttribute("skinIndex");
        geometry.deleteAttribute("skinWeight");
        const sourceColor =
          Boolean(packed.color) &&
          !packed.vertexColorBakedIntoAlbedo &&
          packed.vertexColorMode !== "baked";
        const material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.94,
          metalness: 0,
          side: THREE.DoubleSide,
        });
        material.name = `amazon_${kind}_foliage_${tier}_hf_surface`;
        if (packed.alphaMode === "MASK")
          material.alphaTest = Number.isFinite(packed.alphaCutoff)
            ? packed.alphaCutoff
            : 0.5;
        const subscribers = new Set([material]);
        const entry = { geometry, material, prepare: null, subscribers };
        tiers[tier] = entry;
        entry.prepare = prepareMaterial(
          [
            {
              name: "color",
              url: definition[`${tier}Url`],
              colorSpace: THREE.SRGBColorSpace,
              apply(texture) {
                for (const target of subscribers) {
                  target.map = texture;
                  target.vertexColors = sourceColor;
                  target.needsUpdate = true;
                }
              },
            },
          ],
          (ready) => {
            for (const target of subscribers)
              target.userData.texturesReady = ready;
          },
        );
      }
      const bounds = tiers.near.geometry.boundingBox
        .clone()
        .union(tiers.far.geometry.boundingBox);
      return { kind, tiers, bounds, references: 0, disposed: false };
    } catch (error) {
      for (const tier of Object.values(tiers)) {
        tier.prepare?.dispose();
        tier.geometry.dispose();
        tier.material.dispose();
      }
      throw error;
    }
  }
  function drop(record) {
    if (--record.references !== 0) return;
    record.disposed = true;
    for (const tier of Object.values(record.tiers)) {
      tier.subscribers.clear();
      tier.prepare.dispose();
      tier.geometry.dispose();
      tier.material.dispose();
    }
    if (cache.get(record.kind) === record) cache.delete(record.kind);
  }
  function prepare(record, options) {
    if (record.disposed) return Promise.resolve(false);
    return Promise.all(
      Object.values(record.tiers).map((tier) => tier.prepare(options)),
    ).then((results) => results.every(Boolean));
  }
  return {
    acquire(kind) {
      if (!Object.hasOwn(definitions, kind))
        throw new Error(`Unknown Amazon foliage ${kind}`);
      const definition = definitions[kind];
      if (!definition) throw new Error(`Unknown Amazon foliage ${kind}`);
      let record = cache.get(kind);
      if (!record) {
        record = build(kind, definition);
        cache.set(kind, record);
      }
      record.references++;
      let released = false;
      return {
        kind,
        height: 1,
        geometry: record.tiers.near.geometry,
        farGeometry: record.tiers.far.geometry,
        material: record.tiers.near.material,
        farMaterial: record.tiers.far.material,
        bounds: record.bounds.clone(),
        maxSway: WORLD_SWAY,
        prepare(options) {
          return released ? Promise.resolve(false) : prepare(record, options);
        },
        release() {
          if (released) return;
          released = true;
          drop(record);
        },
        createMaterial(
          clock,
          resources,
          { tier = "near", maxSway = WORLD_SWAY, decorateMaterial } = {},
        ) {
          if (released)
            throw new Error(
              "Cannot create material from a released foliage handle",
            );
          if (tier !== "near" && tier !== "far")
            throw new Error("Unknown Amazon foliage detail tier");
          if (!Number.isFinite(maxSway) || maxSway < 0 || maxSway > WORLD_SWAY)
            throw new Error("Invalid Amazon foliage sway envelope");
          if (decorateMaterial && typeof decorateMaterial !== "function")
            throw new Error("Invalid Amazon foliage material decorator");
          const source = record.tiers[tier],
            material = source.material.clone();
          try {
            decorateMaterial?.(material);
            animateMaterial(material, clock, kind, maxSway);
          } catch (error) {
            material.dispose();
            throw error;
          }
          record.references++;
          source.subscribers.add(material);
          let disposed = false;
          resources.add({
            dispose() {
              if (disposed) return;
              disposed = true;
              source.subscribers.delete(material);
              material.dispose();
              drop(record);
            },
          });
          return {
            material,
            prepare: (options) =>
              disposed ? Promise.resolve(false) : prepare(record, options),
            maxSway,
          };
        },
      };
    },
  };
}

const registry = createAmazonFoliageRegistry(DEFINITIONS);
export function acquireAmazonFoliage(kind) {
  return registry.acquire(kind);
}
export function createAmazonFoliageMaterial(asset, clock, resources, options) {
  return asset.createMaterial(clock, resources, options);
}
