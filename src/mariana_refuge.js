import * as THREE from "three";
import { acquireAtlantisQuestAsset } from "./atlantis_quest_asset.js";
import { createMaterialPreparation } from "./material_loading.js";
import { addCaptainRelics } from "./mariana_treasure_relics.js";

const MATERIAL_PRELOAD_Y = -1800;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** The final gate's original arrival point overlooks the hoard from open water. */
export function createMarianaRefuge(parent, { keep, heightAt }) {
  const root = new THREE.Group();
  root.name = "mariana_bottom_refuge";
  root.position.set(0, heightAt(0, -460), -460);
  parent.add(root);
  const colliders = [];
  const piles = [];
  const floor = (x, z) => heightAt(x, z + root.position.z) - root.position.y;
  const ground = (x, z) =>
    piles.reduce(
      (h, p) => {
        const r = 1 - ((x - p.x) / p.rx) ** 2 - ((z - p.z) / p.rz) ** 2;
        return r > 0 ? Math.max(h, p.y + p.ry * Math.sqrt(r)) : h;
      },
      floor(x, z),
    );
  const material = (name, color, roughness, metalness = 0) => {
    const m = keep(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive: color,
        emissiveIntensity: 0.13,
      }),
    );
    m.name = name;
    return m;
  };
  const mesh = (g, m, p = root) => {
    const obj = new THREE.Mesh(keep(g), m);
    p.add(obj);
    return obj;
  };
  function solid(g, id, axes, center) {
    g.updateWorldMatrix(true, false);
    const point = g.localToWorld(center);
    colliders.push({
      id: "mariana_treasure_" + id,
      type: "ellipsoid",
      ...point,
      axes,
      rotation: g.getWorldQuaternion(new THREE.Quaternion()),
    });
  }
  function capsule(g, id, a, b, radius) {
    colliders.push({
      id: "mariana_treasure_" + id,
      type: "capsule",
      a: g.localToWorld(V(...a)),
      b: g.localToWorld(V(...b)),
      radius,
    });
  }
  const gold = material("hoard_coin_beds", 0xb78137, 0.6, 0.22);
  for (const [x, z, spreadX, rise, spreadZ] of [
    [15, -29, 36, 14, 24],
    [-20, -24, 24, 8, 17],
    [42, -16, 21, 7, 17],
    [-48, -11, 13, 3.6, 10],
    [2, -4, 12, 2.8, 8],
    [50, -43, 14, 4.3, 11],
  ]) {
    // Bury most of each ellipsoid: the exposed caps taper into the silt and the
    // full ellipsoid remains an exact contact even where two coin banks meet.
    const rx = spreadX * 1.155,
      rz = spreadZ * 1.155,
      ry = rise * 1.85;
    const y = floor(x, z) - ry * 0.5;
    const g = new THREE.SphereGeometry(1, 40, 18);
    g.scale(rx, ry, rz);
    const uv = g.attributes.uv,
      pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (pos.getX(i) + x) / 14, (pos.getZ(i) + z) / 14);
    const mound = mesh(g, gold);
    mound.name = "doubloon_bank_" + piles.length;
    mound.position.set(x, y, z);
    solid(mound, "bank_" + piles.length, V(rx, ry, rz), V(0, 0, 0));
    piles.push({ x, y, z, rx, ry, rz });
  }
  const { flagMaterial, pose } = addCaptainRelics({
    root,
    keep,
    material,
    mesh,
    ground,
    solid,
    capsule,
  });
  const chest = acquireAtlantisQuestAsset("chest");
  const crate = new THREE.Group();
  crate.name = "galleon_strongbox";
  root.add(crate);
  crate.position.set(-22, ground(-22, -17) - 2.4 * 2.6, -17);
  crate.scale.setScalar(2.6);
  crate.rotation.y = Math.PI - 0.32;
  crate.add(chest.create());
  const lid = chest.create(1);
  lid.position.set(0, 5.6, 2.35);
  lid.rotation.x = 1.0;
  crate.add(lid);
  const inside = material("hoard_walnut_lining", 0x513324, 0.91);
  const liner = mesh(new THREE.BoxGeometry(6.08, 0.14, 3.65), inside, crate);
  liner.position.y = 5.42;
  const lidLiner = mesh(new THREE.BoxGeometry(6.24, 0.14, 3.7), inside, lid);
  lidLiner.position.set(0, 0.05, -2.35);
  function boxContact(part, id, center, dimensions) {
    const point = part.localToWorld(center),
      scale = part.getWorldScale(V());
    colliders.push({
      id: "mariana_treasure_" + id,
      type: "box",
      ...point,
      halfSize: dimensions.multiply(scale).multiplyScalar(0.5),
      rotation: part.getWorldQuaternion(new THREE.Quaternion()),
    });
  }
  boxContact(crate, "chest", V(0, 4.03, 0), V(6.85, 3.24, 4.52));
  boxContact(lid, "lid", V(0, 0.85, -2.35), V(6.9, 1.75, 4.5));
  const loose = material("hoard_loose_coin", 0xffffff, 0.43, 0.38);
  loose.emissive.setHex(0x9e6b28);
  const coins = new THREE.InstancedMesh(
    keep(new THREE.CylinderGeometry(1, 0.98, 0.15, 12)),
    loose,
    620,
  );
  root.add(coins);
  coins.name = "spilled_pieces_of_eight";
  keep(coins);
  const transform = new THREE.Object3D();
  let seed = 92741;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const coinColors = [
    0xf6c356, 0xcd903a, 0xffda78, 0xbc8642, 0xe4ba72, 0xc3c4ac,
  ];
  for (let i = 0; i < coins.count; i++) {
    const p = piles[i % piles.length];
    const a = random() * Math.PI * 2,
      r = Math.sqrt(random()) * 1.48;
    const x = p.x + Math.cos(a) * p.rx * r,
      z = p.z + Math.sin(a) * p.rz * r;
    const s = 0.44 + random() * 0.53,
      n = i % 13 === 0 ? Math.floor(random() * 5) : 0;
    transform.position.set(x, ground(x, z) + 0.04 + s * 0.12 + n * 0.045, z);
    const dx = (ground(x + 0.3, z) - ground(x - 0.3, z)) / 0.6,
      dz = (ground(x, z + 0.3) - ground(x, z - 0.3)) / 0.6;
    transform.quaternion.setFromUnitVectors(
      V(0, 1, 0),
      V(-dx, 1, -dz).normalize(),
    );
    transform.rotateY(a);
    transform.rotateZ(0.15 * (random() - 0.5));
    transform.scale.set(s, 1 + n * 0.48, s);
    transform.updateMatrix();
    coins.setMatrixAt(i, transform.matrix);
    coins.setColorAt(
      i,
      new THREE.Color(coinColors[Math.floor(random() * coinColors.length)]),
    );
  }
  // Faceted stones share one draw for both the chest lining and the spill under its rim.
  const gemMaterial = material("hoard_cut_stones", 0xffffff, 0.26, 0.14);
  gemMaterial.emissive.setHex(0x91a894);
  gemMaterial.emissiveIntensity = 0.12;
  gemMaterial.flatShading = true;
  const gems = new THREE.InstancedMesh(
    keep(new THREE.OctahedronGeometry(1)),
    gemMaterial,
    49,
  );
  gems.name = "spilled_jewels";
  keep(gems);
  root.add(gems);
  const jewelColors = [0xd92953, 0x1de09e, 0x31b4da, 0x9763d4, 0xffda72];
  for (let i = 0; i < gems.count; i++) {
    if (i < 24) {
      const point = crate.localToWorld(
        V((random() - 0.5) * 5.2, 5.58, (random() - 0.5) * 3.0),
      );
      transform.position.copy(root.worldToLocal(point));
    } else {
      const x = -20 + (random() - 0.5) * 38,
        z = -11 + (random() - 0.5) * 19;
      transform.position.set(x, ground(x, z) + 0.55, z);
    }
    const size = 0.48 + random() * 0.9;
    transform.rotation.set(0.21, random() * 6, 0.23);
    transform.scale.set(size, size * 0.76, size * 0.69);
    transform.updateMatrix();
    gems.setMatrixAt(i, transform.matrix);
    gems.setColorAt(i, new THREE.Color(jewelColors[i % jewelColors.length]));
  }
  const finish = (m, texture) => {
    m.map = texture;
    m.emissiveMap = texture;
    m.color.setHex(0xffffff);
    m.emissive.setHex(0xffffff);
    m.needsUpdate = true;
  };
  const paint = createMaterialPreparation(
    [
      {
        name: "doubloons",
        url: new URL(
          "./assets/textures/mariana_doubloons_hf.webp",
          import.meta.url,
        ),
        colorSpace: THREE.SRGBColorSpace,
        apply(t) {
          t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
          t.anisotropy = 4;
          finish(gold, t);
          gold.color.setHex(0xd1ac6b);
          gold.emissiveIntensity = 0.045;
          gold.bumpMap = t;
          gold.bumpScale = 0.22;
        },
      },
      {
        name: "lining",
        url: new URL(
          "./assets/textures/mariana_strongbox_hf.webp",
          import.meta.url,
        ),
        colorSpace: THREE.SRGBColorSpace,
        apply(t) {
          finish(inside, t);
          inside.emissiveIntensity = 0.08;
        },
      },
      {
        name: "ensign",
        url: new URL(
          "./assets/textures/mariana_ensign_hf.webp",
          import.meta.url,
        ),
        colorSpace: THREE.SRGBColorSpace,
        apply(t) {
          t.repeat.y = -1;
          t.offset.y = 1;
          finish(flagMaterial, t);
          flagMaterial.emissiveIntensity = 0.32;
        },
      },
    ],
    () => {},
  );
  const preparations = [paint, chest.prepare];
  root.userData.treasureMaterials = preparations;
  let requested = false,
    disposed = false,
    previousPose = -1;
  keep({
    dispose() {
      disposed = true;
      paint.dispose();
      chest.release();
    },
  });
  const lightSources = [
    [-16, 26, 10, 0xffdeaa, 205],
    [28, 34, 6, 0xffdc95, 210],
    [4, 54, -50, 0x94cbd1, 155],
  ].map(([x, y, z, color, intensity]) => ({
    position: root.position.clone().add(V(x, y, z)),
    color,
    intensity,
    distance: 170,
  }));
  return {
    root,
    colliders,
    landmarks: [
      {
        id: "mariana_refuge",
        position: root.position.clone().add(V(0, 20, 25)),
      },
    ],
    lightSources,
    update(t, p) {
      if (disposed) return;
      if (!requested && p.y <= MATERIAL_PRELOAD_Y) {
        requested = true;
        for (const prepare of preparations) void prepare();
      }
      root.visible = p.y < -2400;
      if (root.visible) {
        const frame = Math.floor(t * 20);
        if (frame !== previousPose) {
          pose(frame / 20);
          previousPose = frame;
        }
      }
    },
  };
}
