import { acquireSeabedCoverHF } from "./seabed_cover_hf_asset.js";

/** 只获取当前海域需要的同源 HF 体积原型；相机材质独立，几何与图集按引用共享。 */
export function createSeabedCoverKit(keep, region) {
  const kinds =
    region === "europa"
      ? ["siphon", "stone"]
      : [
          "sponge",
          ...(["bermuda", "penglai"].includes(region) ? ["fan"] : []),
          "stone",
        ];
  const families = new Map();
  let disposed = false;
  for (const kind of kinds) {
    const asset = acquireSeabedCoverHF(kind);
    keep({ dispose: asset.release });
    const geometry = asset.geometry,
      farGeometry = asset.farGeometry;
    const bounds = geometry.boundingBox.clone().union(farGeometry.boundingBox);
    let radius = 0;
    const support = [];
    for (const g of [geometry, farGeometry]) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        radius = Math.max(radius, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
        if (p.getY(i) < bounds.min.y + 0.025)
          support.push(p.getX(i), p.getY(i), p.getZ(i));
      }
    }
    families.set(kind, {
      kind,
      asset,
      geometry,
      farGeometry,
      material: asset.material(keep),
      farMaterial: asset.material(keep, { far: true }),
      nearTriangles: geometry.index.count / 3,
      farTriangles: farGeometry.index.count / 3,
      radius,
      height: bounds.max.y - bounds.min.y,
      support: new Float32Array(support),
    });
  }
  keep({
    dispose() {
      disposed = true;
    },
  });
  const prepare = (options) =>
    disposed
      ? Promise.resolve(false)
      : Promise.all(
          [...families.values()].map((f) => f.asset.prepare(options)),
        );
  return { families, prepare };
}
