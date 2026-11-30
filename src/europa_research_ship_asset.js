import * as THREE from "three";
import packed from "./assets/models/europa_research_ship_fit_hf_mesh.json" with { type: "json" };
import { decodeOrganicMesh } from "./hf_organic_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import { addSurfaceDetail } from "./ocean_visuals.js";

let cached;

/** 六个舱段复用离线完成的真实 HF 皮肤与 PBR；最后一个所有者释放共享资源。 */
export function acquireEuropaResearchShipSkin() {
  if (!cached) {
    if (!Array.isArray(packed.parts) || !packed.parts.length)
      throw new Error("Research ship skin requires fitted generated parts");
    const source = packed.sourceMaterial || {},
      factor = source.baseColorFactor || [1, 1, 1, 1];
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(...factor.slice(0, 3)),
      opacity: factor[3] ?? 1,
      roughness: source.roughnessFactor ?? 1,
      metalness: source.metallicFactor ?? 1,
      vertexColors: true,
      side: source.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      transparent: source.alphaMode === "BLEND",
      alphaTest: source.alphaMode === "MASK" ? (source.alphaCutoff ?? 0.5) : 0,
    });
    material.name = "trellis_research_ship_fitted_pressure_skin";
    // 沿用已接受的近景金属微表面；原始 PBR 色图与真实几何仍决定主体细节。
    addSurfaceDetail(material, "metal", 0.32);
    const parts = packed.parts.map((part) => {
      const geometry = decodeOrganicMesh(part, null, (x, y, z, color) =>
        color.set(0x889294),
      );
      geometry.deleteAttribute("skinIndex");
      geometry.deleteAttribute("skinWeight");
      return { name: part.name, geometry };
    });
    const prepare = createMaterialPreparation(
      [
        {
          name: "color",
          url: new URL(
            "./assets/models/europa_research_bay_hf_color.webp",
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
            "./assets/models/europa_research_bay_hf_metallic_roughness.webp",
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
    cached = { parts, material, prepare, references: 0 };
  }
  const asset = cached;
  asset.references++;
  const root = new THREE.Group();
  root.name = "trellis_research_ship_generated_pressure_skin";
  root.userData.artRevision = "trellis_research_ship_redraw_20261128";
  root.userData.sourceSha256 = packed.sourceSha256;
  root.userData.fitMetadata = packed.fitMetadata;
  for (const part of asset.parts) {
    const mesh = new THREE.Mesh(part.geometry, asset.material);
    mesh.name = part.name;
    mesh.userData.sharedEuropaScenery = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  let released = false;
  return {
    root,
    data: packed,
    material: asset.material,
    prepare: asset.prepare,
    release() {
      if (released) return;
      released = true;
      root.removeFromParent();
      if (--asset.references > 0) return;
      asset.prepare.dispose();
      asset.parts.forEach((part) => part.geometry.dispose());
      asset.material.dispose();
      if (cached === asset) cached = undefined;
    },
  };
}
