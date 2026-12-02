import * as THREE from "three";
import { amazonSeabedHeight } from "./amazon_config.js";
import { acquireAmazonCanopy } from "./amazon_canopy_asset.js";
import { acquireAmazonDriftwood } from "./amazon_driftwood_asset.js";

const TREE_X = 519,
  TREE_Z = -526;
const FORK_START = [521, 47, -526];
const FORK_ENDS = [
  [465, 44, -511],
  [465, 44, -541],
];

/** 岸生巨木与伸向水面的树叉均使用真实 HF 网格；雨林着力点与脚下树皮相合。 */
export function createAmazonFloodPerch(parent, resources, colliders) {
  const tree = acquireAmazonCanopy("kapok");
  const far = acquireAmazonCanopy("kapokFar");
  const wood = acquireAmazonDriftwood();
  for (const asset of [tree, far, wood])
    resources.add({ dispose: asset.release });
  const root = new THREE.Group();
  root.name = "flood_forest_perch_tree";
  parent.add(root);
  root.userData.prepareMaterials = (options) =>
    Promise.all([
      tree.prepare(options),
      far.prepare(options),
      wood.prepare(options),
    ]);
  void root.userData.prepareMaterials();

  const lod = new THREE.LOD();
  lod.name = "mapinguari_kapok_hf";
  for (const [asset, distance] of [
    [tree, 0],
    [far, 265],
  ]) {
    const mesh = new THREE.Mesh(asset.geometry, asset.material);
    mesh.name = distance ? "perch_kapok_far_hf" : "perch_kapok_near_hf";
    lod.addLevel(mesh, distance, 0.1);
  }
  lod.position.set(TREE_X, amazonSeabedHeight(TREE_X, TREE_Z) - 2.875, TREE_Z);
  lod.scale.set(2.7, 2.5, 2.7);
  root.add(lod);
  const bottom = lod.position.clone(),
    trunkTop = bottom.clone().add(new THREE.Vector3(0, 36, 0));
  colliders.push({
    type: "capsule",
    kind: "perch_kapok_trunk",
    a: bottom,
    b: trunkTop,
    radius: 4.5,
  });

  function addBranch(start, end, name, width, thickness, radius) {
    const a = new THREE.Vector3(...start),
      b = new THREE.Vector3(...end);
    const fork = new THREE.Mesh(wood.geometry, wood.standingMaterial);
    fork.name = `mapinguari_perch_${name}_hf`;
    fork.position.copy(a).lerp(b, 0.5);
    fork.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      b.clone().sub(a).normalize(),
    );
    fork.scale.set(width, thickness, a.distanceTo(b) / 14);
    root.add(fork);
    colliders.push({
      type: "capsule",
      kind: `perch_kapok_${name}`,
      a,
      b,
      radius,
    });
  }
  // 主枝斜生于树干基部，在两臂分叉前承托树冠，水面仰视时可见着力方向。
  addBranch([520, 20, -526], [490, 43, -526], "limb", 5.4, 5.0, 3.2);
  for (const end of FORK_ENDS) addBranch(FORK_START, end, "bough", 9, 5, 4.6);
  return root;
}
