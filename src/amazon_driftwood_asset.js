import * as THREE from "three";
import packed from "./assets/models/river_driftwood_hf_mesh.json" with { type: "json" };
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
let cached;
/** 沉木共用实体网格和色图；场景持有引用，最后一个所有者回收完整资源。 */
export function acquireAmazonDriftwood() {
  if (!cached) {
    const geometry = decodeOrganicMesh(packed, null, (_x, _y, _z, c) =>
      c.set(0x796143),
    );
    geometry.deleteAttribute("skinIndex");
    geometry.deleteAttribute("skinWeight");
    geometry.scale(14, 14, 14);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0,
    });
    material.name = "amazon_driftwood_hf_surface";
    const standingMaterial = material.clone();
    standingMaterial.name = "amazon_kapok_bough_hf_surface";
    standingMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float barkLight = sqrt(max(dot(diffuseColor.rgb, vec3(0.24, 0.62, 0.14)), 0.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.39, 0.32, 0.23) * (0.19 + 2.7 * barkLight), 0.86);`,
      );
    };
    const prepare = createMaterialPreparation(
      [
        {
          name: "color",
          url: new URL(
            "./assets/models/river_driftwood_hf_color.webp",
            import.meta.url,
          ),
          colorSpace: THREE.SRGBColorSpace,
          apply(texture) {
            for (const bark of [material, standingMaterial]) {
              bark.map = texture;
              bark.vertexColors = false;
              bark.needsUpdate = true;
            }
          },
        },
      ],
      (ready) => {
        material.userData.texturesReady =
          standingMaterial.userData.texturesReady = ready;
      },
    );
    cached = { geometry, material, standingMaterial, prepare, references: 0 };
  }
  const asset = cached;
  asset.references++;
  let released = false;
  return {
    geometry: asset.geometry,
    material: asset.material,
    standingMaterial: asset.standingMaterial,
    prepare: asset.prepare,
    release() {
      if (released) return;
      released = true;
      if (--asset.references) return;
      asset.prepare.dispose();
      asset.geometry.dispose();
      asset.material.dispose();
      asset.standingMaterial.dispose();
      if (cached === asset) cached = undefined;
    },
  };
}
