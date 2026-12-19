import * as T from "three";
import { sculptTitan } from "./bermuda_titan_colossus_sculpt.js";
import { createCalderaMaterials } from "./bermuda_titan_colossus.js";
import { prepareColossusSurfaces } from "./bermuda_titan_hf_material.js";

export const CALDERA_SWIMMER = "bermuda_caldera_swimmer";
const tailZ = [-0.07, 0.041, 0.143, 0.235, 0.304, 0.354];
const smooth = T.MathUtils.smoothstep;

// 同一份雕塑在水中让一对长鳍舒展，尾扇共用末节。所有关节都在单位长度下绑定。
export function createCalderaSwimmer(length, owner) {
  const model = new T.Group();
  const bones = [],
    chains = [];
  function bone(name, point, parent) {
    const b = new T.Bone(),
      index = bones.length;
    b.name = name;
    b.position.fromArray(point);
    if (parent != null) {
      b.position.sub(bones[parent].getWorldPosition(new T.Vector3()));
      bones[parent].add(b);
    } else model.add(b);
    bones.push(b);
    return index;
  }
  bone("thorax", [0, 0, 0]);
  const tail = { type: "tail", ids: [] };
  chains.push(tail);
  for (const [i, z] of tailZ.entries())
    tail.ids.push(bone("caudal_" + i, [0, 0, z], i));
  const fins = [];
  for (const side of [-1, 1]) {
    const root = bone("shoulder_" + side, [side * 0.071, -0.023, -0.191], 0);
    const elbow = bone("flipper_" + side, [side * 0.114, -0.032, -0.109], root);
    const tip = bone("tip_" + side, [side * 0.154, -0.032, -0.035], elbow);
    const fin = { type: "fin", side, ids: [root, elbow, tip] };
    chains.push(fin);
    fins.push(fin);
  }
  function weights(ids, w, k, z, x = 0, fin = 0) {
    const pair = fins[x > 0 ? 1 : 0],
      span = Math.abs(x);
    const amount = fin * smooth(span, 0.063, 0.103);
    const section = span > 0.133 ? 1 : 0;
    const flex = section
      ? smooth(span, 0.133, 0.174)
      : smooth(span, 0.098, 0.133);
    let i = 0;
    while (i < tailZ.length && tailZ[i] < z) i++;
    const h =
      i === tailZ.length ? 1 : smooth(z, i ? tailZ[i - 1] : -0.14, tailZ[i]);
    ids[k] = i;
    ids[k + 1] = Math.min(i + 1, 6);
    ids[k + 2] = pair.ids[section];
    ids[k + 3] = pair.ids[section + 1];
    w[k] = (1 - amount) * (1 - h);
    w[k + 1] = (1 - amount) * h;
    w[k + 2] = amount * (1 - flex);
    w[k + 3] = amount * flex;
  }
  const geo = sculptTitan({ distant: true, swimWeights: weights });
  const { materials, open } = createCalderaMaterials();
  open.value = 1;
  const prep = prepareColossusSurfaces(
    materials.slice(7),
    open,
    { value: 0.48 },
    owner,
  );
  const mesh = new T.SkinnedMesh(geo, materials);
  mesh.name = "caldera_colossus_swimming";
  model.add(mesh);
  model.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = geo.boundingSphere.clone();
  mesh.boundingSphere.radius += 0.12;
  model.scale.setScalar(length);
  const mouth = new T.Object3D();
  mouth.position.set(0, -0.055, -0.495);
  bones[0].add(mouth);
  const data = model.userData;
  data.artIdentity = "bermuda_caldera_titan";
  data.hfRig = { kind: CALDERA_SWIMMER, chains, bones, mesh };
  data.mouthAnchors = [mouth];
  data.prepareMaterials = prep;
  let disposed = false;
  data.disposeLocalMotion = () => {
    if (disposed) return;
    disposed = true;
    prep.dispose?.();
    mesh.skeleton.dispose();
    geo.dispose();
    for (const m of materials) m.dispose();
  };
  return model;
}
