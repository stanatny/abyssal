import * as THREE from "three";
import { addSurfaceDetail } from "./ocean_visuals.js";

// Curved surfaces remain legible from either side, including a swimmer circling behind the flag.
export function addCaptainRelics({
  root,
  material,
  mesh,
  ground,
  solid,
  capsule,
}) {
  const bronze = material("hoard_weathered_brass", 0xcb8a37, 0.44, 0.3);
  const rim = material("hoard_old_gilt", 0xffcd6c, 0.38, 0.35);
  const leather = material("hoard_plum_leather", 0x34222a, 0.83);
  const wood = material("hoard_waterlogged_timber", 0x55392a, 0.91);
  const iron = material("hoard_tempered_blade", 0x95a8a0, 0.33, 0.4);
  addSurfaceDetail(wood, "wood", 0.4);
  addSurfaceDetail(bronze, "metal", 0.5);
  function pipe(points, radius, mat, parent) {
    const path = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    return mesh(
      new THREE.TubeGeometry(path, Math.max(12, points.length * 2), radius, 7),
      mat,
      parent,
    );
  }
  function group(name, x, z) {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    g.position.set(x, ground(x, z), z);
    return g;
  }
  // A creased tricorn with upturned sides, a depressed crown, sweatband and welt.
  const hat = group("captains_tricorn", 22, -16);
  hat.rotation.y = 0.16;
  hat.rotation.z = -0.1;
  const hatPos = [],
    hatUv = [],
    hatIdx = [],
    edging = [];
  const steps = 72;
  for (let ring = 0; ring <= 6; ring++)
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2,
        peak = (1 + Math.cos(3 * a + 0.28)) / 2;
      const r = [
        0.02,
        2.65,
        3.4,
        3.5,
        4.55,
        5.5 + 2.0 * peak,
        5.7 + 1.9 * peak,
      ][ring];
      const y = [
        3.36,
        4.06,
        3.25,
        0.74,
        0.55,
        1.65 + 1.65 * (1 - peak),
        2.0 + 2.4 * (1 - peak),
      ][ring];
      const xyz = [
        r * Math.cos(a) * 1.18,
        y + Math.sin(2 * a) * 0.13,
        r * Math.sin(a),
      ];
      hatPos.push(...xyz);
      hatUv.push(i / steps, ring / 6);
      if (ring === 6) edging.push(xyz);
      if (ring < 6 && i < steps) {
        const n = ring * (steps + 1) + i;
        hatIdx.push(
          n,
          n + 1,
          n + steps + 1,
          n + 1,
          n + steps + 2,
          n + steps + 1,
        );
      }
    }
  const hatG = new THREE.BufferGeometry();
  hatG.setAttribute("position", new THREE.Float32BufferAttribute(hatPos, 3));
  hatG.setAttribute("uv", new THREE.Float32BufferAttribute(hatUv, 2));
  hatG.setIndex(hatIdx);
  hatG.computeVertexNormals();
  leather.side = THREE.DoubleSide;
  mesh(hatG, leather, hat);
  pipe(edging, 0.19, rim, hat);
  const band = mesh(
    new THREE.CylinderGeometry(3.5, 3.57, 0.57, 48, 1, true),
    bronze,
    hat,
  );
  band.scale.x = 1.18;
  band.position.y = 1.5;
  // A weathered feather and cockade break up the leather brim's silhouette.
  const feather = material("hoard_plume", 0x397773, 0.91);
  feather.side = THREE.DoubleSide;
  const vane = [],
    cells = [];
  const featherPoint = (f, w) => [
    -3.0 - 3.7 * f + 0.75 * f * f,
    2.55 + 7.5 * f,
    1.8 + 1.05 * f + w,
  ];
  for (let i = 0; i <= 20; i++) {
    const f = i / 20,
      width = (0.28 + 1.22 * Math.sin(Math.PI * f)) * (1 - f * 0.92);
    for (let k = -1; k <= 1; k++) {
      const split = k !== 0 && (i % 5 === 1 || i % 7 === 3) ? 0.53 : 1;
      const p = featherPoint(f, k * width * split);
      p[0] += k * width * 0.62;
      p[1] += k === 0 ? 0 : 0.43;
      vane.push(...p);
    }
    if (i < 20)
      for (let j = 0; j < 2; j++) {
        const n = i * 3 + j;
        cells.push(n, n + 1, n + 3, n + 1, n + 4, n + 3);
      }
  }
  const plume = new THREE.BufferGeometry();
  plume.setAttribute("position", new THREE.Float32BufferAttribute(vane, 3));
  plume.setIndex(cells);
  plume.computeVertexNormals();
  mesh(plume, feather, hat);
  pipe(
    [0, 0.25, 0.55, 0.78, 1].map((f) => featherPoint(f, 0)),
    0.07,
    rim,
    hat,
  );
  solid(
    hat,
    "hat",
    new THREE.Vector3(5.9, 2.1, 5.0),
    new THREE.Vector3(0, 1.9, 0),
  );
  // Bevel the curved silhouette so the cutting edge and its central ridge catch different lights.
  const sword = group("buried_cutlass", 39, -17);
  sword.rotation.z = -0.34;
  sword.rotation.y = 0.18;
  const blade = new THREE.Shape();
  blade.moveTo(-1.08, 15.4);
  blade.quadraticCurveTo(-2.35, 9, -1.72, 5);
  blade.quadraticCurveTo(-1.25, 1, 1.48, -2);
  blade.quadraticCurveTo(0.48, 3, 0.72, 6.4);
  blade.quadraticCurveTo(0.9, 11.2, 1.1, 15.4);
  blade.closePath();
  const bladeG = new THREE.ExtrudeGeometry(blade, {
    depth: 0.35,
    bevelEnabled: true,
    bevelThickness: 0.19,
    bevelSize: 0.22,
    bevelSegments: 2,
    curveSegments: 16,
  });
  mesh(bladeG, iron, sword);
  pipe(
    [
      [-0.22, 15.3, 0.56],
      [-0.6, 10, 0.56],
      [-0.71, 6, 0.56],
      [-0.53, 3.7, 0.56],
    ],
    0.095,
    bronze,
    sword,
  );
  const cross = mesh(new THREE.SphereGeometry(1, 20, 10), bronze, sword);
  cross.position.y = 15.8;
  cross.scale.set(3.05, 0.64, 1.05);
  pipe(
    [
      [-2.7, 15.8, 0],
      [-3.65, 16.7, 0],
      [-3.3, 18.9, 0],
      [-1.8, 21.5, 0],
      [-0.22, 21.7, 0],
    ],
    0.4,
    rim,
    sword,
  );
  const grip = mesh(
    new THREE.CylinderGeometry(0.58, 0.72, 5.5, 16),
    leather,
    sword,
  );
  grip.position.y = 18.8;
  const wraps = [];
  for (let i = 0; i <= 70; i++) {
    const f = i / 70,
      a = f * Math.PI * 12;
    wraps.push([
      Math.cos(a) * (0.69 - 0.1 * f),
      16.25 + 5 * f,
      Math.sin(a) * (0.69 - 0.1 * f),
    ]);
  }
  pipe(wraps, 0.11, rim, sword);
  const pommel = mesh(new THREE.SphereGeometry(1, 16, 10), bronze, sword);
  pommel.position.set(0, 21.65, 0);
  pommel.scale.set(1.04, 0.82, 0.82);
  capsule(sword, "cutlass", [0, -0.3, 0], [0, 21.9, 0], 1.05);
  const pole = group("pirate_standard", 1, -32);
  pole.rotation.z = 0.08;
  const spar = mesh(new THREE.CylinderGeometry(0.5, 0.86, 41, 14), wood, pole);
  spar.position.y = 18.65;
  capsule(pole, "staff", [0, -1.85, 0], [0, 39.15, 0], 0.64);
  for (const h of [21.3, 22.2, 37.4, 38.2]) {
    const binding = mesh(
      new THREE.CylinderGeometry(0.74, 0.78, 0.45, 14),
      bronze,
      pole,
    );
    binding.position.y = h;
  }
  const cap = mesh(new THREE.SphereGeometry(0.86, 16, 10), rim, pole);
  cap.position.y = 39.15;
  const flagMaterial = material("hoard_pirate_ensign", 0x392a2b, 0.94);
  flagMaterial.side = THREE.DoubleSide;
  const cols = 40,
    rows = 20;
  const flagGeo = new THREE.PlaneGeometry(1, 1, cols, rows);
  const attr = flagGeo.attributes.position,
    uv = flagGeo.attributes.uv;
  function pose(time) {
    for (let i = 0; i < attr.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        y = 1 - v;
      const torn =
        (1.1 +
          1.45 * Math.pow(Math.sin(v * 21 + 0.55), 4) +
          5.2 * Math.pow(Math.max(0, 1 - Math.abs(v - 0.52) * 4), 1.25)) *
        u ** 5;
      attr.setXYZ(
        i,
        -0.6 - u * 31 + torn,
        37.7 -
          15.6 * y -
          u * (1.5 + 0.5 * Math.sin(5 * u + time)) -
          0.75 * Math.sin(Math.PI * u),
        u *
          (2.4 * Math.sin(9 * u - 1.55 * time) +
            1.12 * Math.sin(14 * u + 4 * v - 0.67 * time)),
      );
    }
    attr.needsUpdate = true;
    flagGeo.computeVertexNormals();
  }
  pose(0);
  // The loader uses ImageBitmap with flipY=false. Orient the UVs in the material rather than flipping its geometry.
  const flag = mesh(flagGeo, flagMaterial, pole);
  flag.name = "torn_pirate_flag";
  flag.geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(-15, 29, 0),
    22,
  );
  return { flagMaterial, pose };
}
