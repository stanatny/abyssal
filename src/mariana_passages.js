import * as THREE from "three";

// 每道岩桥各有一个坍塌侧和一处承重肩。锚点偏离同一平面，轮廓由岩层走向决定。
const PROFILES = [
  [
    [-51, -4, -4],
    [-48, 29, -5],
    [-36, 60, 1],
    [-17, 76, 8],
    [18, 67, 12],
    [43, 42, 4],
    [49, -5, -1],
  ],
  [
    [-51, -5, 6],
    [-43, 37, 12],
    [-23, 58, 8],
    [9, 65, -3],
    [34, 78, -11],
    [48, 47, -7],
    [53, -4, 1],
  ],
  [
    [-52, -5, -3],
    [-55, 26, -6],
    [-41, 53, -9],
    [-16, 69, -6],
    [21, 58, 1],
    [38, 37, 12],
    [47, -4, 14],
  ],
];

/** 岩拱由两端较宽的岩墩和偏斜顶板形成；接触半径逐段读取实际截面。 */
export function addMarianaPassage(parent, keep, material, center, id) {
  const [x, y, z] = center;
  const variant = Number(id.slice(id.lastIndexOf("_") + 1)) - 2;
  const curve = new THREE.CatmullRomCurve3(
    PROFILES[variant].map(
      ([dx, dy, dz]) => new THREE.Vector3(x + dx, y + dy, z + dz),
    ),
  );
  const segments = 56,
    sides = 12;
  const geometry = keep(
    new THREE.TubeGeometry(curve, segments, 1, sides, false),
  );
  const vertices = geometry.attributes.position;
  const points = curve.getSpacedPoints(segments);
  const radii = [],
    colors = [];
  const low = new THREE.Color(0x555f65),
    high = new THREE.Color(0xa2a192),
    tint = new THREE.Color();
  for (let row = 0; row <= segments; row++) {
    const t = row / segments,
      centerline = points[row];
    const footing = Math.pow(2 * Math.abs(t - 0.5), 2);
    const shoulder = Math.exp(
      -Math.pow((t - (variant === 1 ? 0.72 : 0.28)) / 0.15, 2),
    );
    const width = 6 + footing * 8 + shoulder * 3.5;
    let radius = 0;
    for (let j = 0; j <= sides; j++) {
      const i = row * (sides + 1) + j;
      const a = ((j % sides) * Math.PI * 2) / sides;
      const weathering =
        0.85 +
        0.13 * Math.cos(3 * a + variant) +
        0.08 * Math.sin(5 * a - t * 5);
      const dx = (vertices.getX(i) - centerline.x) * width * weathering;
      const dy = (vertices.getY(i) - centerline.y) * width * weathering;
      const dz = (vertices.getZ(i) - centerline.z) * width * weathering * 1.12;
      vertices.setXYZ(
        i,
        centerline.x + dx,
        centerline.y + dy,
        centerline.z + dz,
      );
      radius = Math.max(radius, Math.hypot(dx, dy, dz));
      const exposed =
        0.5 +
        0.5 * Math.sin((centerline.y + dy) * 0.12 + Math.cos(a + variant));
      tint
        .copy(low)
        .lerp(high, exposed * 0.72)
        .toArray(colors, colors.length);
    }
    radii.push(radius);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = id;
  parent.add(mesh);
  return points.slice(1).map((p, i) => ({
    type: "capsule",
    id: `${id}_${i}`,
    a: points[i],
    b: p,
    radius: Math.max(radii[i], radii[i + 1]),
  }));
}
