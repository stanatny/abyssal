import * as THREE from "three";
import packed from "./assets/models/europa_rescue_capsule_hf_mesh.json" with { type: "json" };
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";

let cached;
/** 舱壳与原始 PBR 图集按最后一个场景引用释放；重开不能销毁另一座仍在使用的救生舱。 */
export function acquireEuropaRescueCapsuleHull() {
  if (!cached) {
    const geometry = decodeOrganicMesh(packed, null, (x, y, z, c) =>
      c.set(0xc9d1d3),
    );
    geometry.deleteAttribute("skinIndex");
    geometry.deleteAttribute("skinWeight");
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 1,
      vertexColors: true,
    });
    material.name = "trellis_europa_rescue_pressure_hull";
    const prepare = createMaterialPreparation(
      [
        {
          name: "color",
          url: new URL(
            "./assets/models/europa_rescue_capsule_hf_color.webp",
            import.meta.url,
          ),
          colorSpace: THREE.SRGBColorSpace,
          apply(texture) {
            material.map = texture;
            material.vertexColors = false;
            material.needsUpdate = true;
          },
        },
        {
          name: "metallic_roughness",
          url: new URL(
            "./assets/models/europa_rescue_capsule_hf_metallic_roughness.webp",
            import.meta.url,
          ),
          colorSpace: THREE.NoColorSpace,
          apply(texture) {
            material.metalnessMap = texture;
            material.roughnessMap = texture;
            material.needsUpdate = true;
          },
        },
      ],
      (ready) => (material.userData.texturesReady = ready),
    );
    cached = { geometry, material, prepare, references: 0 };
  }
  const asset = cached;
  asset.references++;
  const mesh = new THREE.Mesh(asset.geometry, asset.material);
  mesh.name = "trellis_complete_hollow_rescue_hull";
  mesh.scale.setScalar(packed.worldFit.scale);
  mesh.position.fromArray(packed.worldFit.translation);
  mesh.receiveShadow = true;
  let released = false;
  return {
    mesh,
    data: packed,
    prepare: asset.prepare,
    release() {
      if (released) return;
      released = true;
      if (--asset.references > 0) return;
      asset.prepare.dispose();
      asset.geometry.dispose();
      asset.material.dispose();
      if (cached === asset) cached = undefined;
    },
  };
}
