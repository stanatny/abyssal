import * as THREE from "three";

const applied = new WeakMap();
const roles = Object.freeze({
  paint: 0.9,
  frame: 0.82,
  foil: 0.86,
  markings: 0.91,
  equipment: 0.94,
  fabric: 0.97,
  generated: 0.9,
});
const marker = "// wreck_damage_layer";
const noiseDefinition = `
float wreckDamageHash(vec3 p) { p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float wreckDamageNoise(vec3 p) {
 vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(wreckDamageHash(i),wreckDamageHash(i+vec3(1,0,0)),f.x),mix(wreckDamageHash(i+vec3(0,1,0)),wreckDamageHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(wreckDamageHash(i+vec3(0,0,1)),wreckDamageHash(i+vec3(1,0,1)),f.x),mix(wreckDamageHash(i+vec3(0,1,1)),wreckDamageHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

function materialLayer(role, scale, coordinate, noise) {
  const prefix = `${marker}
vec3 wreckSurface = ${coordinate} * ${scale.toFixed(6)};
float wreckBroad = ${noise}(wreckSurface * .17);
roughnessFactor = max(roughnessFactor, ${roles[role].toFixed(3)} + wreckBroad * .025);
`;
  if (role === "generated")
    return (
      prefix +
      `
float wreckDeposit = (1.0-smoothstep(.1,3.5,wreckSurface.y)) * (.3+.7*wreckBroad);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.78,.81,.72)+vec3(.006,.008,.006), wreckDeposit*.2);
`
    );
  const uv = `vec2 wreckUv = clamp(vWreckDamageUv,0.0,1.0);
float wreckLower = 1.0-smoothstep(.025,.35,wreckUv.y);
`;
  if (role === "fabric")
    return (
      prefix +
      uv +
      `
float wreckFibreFade = 1.0-smoothstep(.2,.8,length(fwidth(wreckUv))*140.0);
float wreckFibre = (.5+.5*sin(wreckUv.x*140.0+wreckBroad*.6))*wreckFibreFade;
float wreckScuff = smoothstep(.38,.76,wreckBroad);
diffuseColor.rgb *= .88 + wreckFibre*.055 + wreckScuff*.11;
diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.75,.78,.71),wreckLower*.3);
metalnessFactor = min(metalnessFactor,.02);
`
    );
  const strength =
    role === "frame"
      ? 0.38
      : role === "equipment"
        ? 0.26
        : role === "foil"
          ? 0.32
          : 0.62;
  return (
    prefix +
    uv +
    `
float wreckEdgeDistance = min(min(wreckUv.x,1.0-wreckUv.x),min(wreckUv.y,1.0-wreckUv.y));
float wreckEdge = 1.0-smoothstep(.012,.075,wreckEdgeDistance);
float wreckSeam = 1.0-smoothstep(.003,.024,wreckEdgeDistance);
float wreckWear = ${noise}(wreckSurface*.73+vec3(8.1,2.7,4.3));
float wreckScratchDistance = abs(fract(wreckUv.x*9.0+sin(wreckUv.y*5.0)*.035)-.5);
float wreckScratch = (1.0-smoothstep(.002,.012,wreckScratchDistance))*smoothstep(.45,.8,wreckWear);
float wreckChip = clamp(wreckEdge*smoothstep(.27,.72,wreckWear)+wreckScratch*.36,0.0,1.0);
vec3 wreckBareSteel = mix(vec3(.085,.112,.12),vec3(.34,.37,.35),wreckEdge*.5);
diffuseColor.rgb = mix(diffuseColor.rgb,wreckBareSteel,wreckChip*${strength.toFixed(3)});
diffuseColor.rgb *= 1.0-wreckSeam*.19;
diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.75,.64),wreckLower*(.15+.3*wreckBroad));
`
  );
}

/** 在现有材质链之后加静态船体损伤；生成网格不借图集岛边界伪造板边。 */
export function applyWreckDamageMaterial(
  material,
  { role = "paint", scale = 1 } = {},
) {
  if (!material?.isMeshStandardMaterial)
    throw new TypeError(
      "Wreck damage requires a standard or physical material",
    );
  if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0)
    throw new TypeError("Wreck damage scale must be positive and finite");
  role =
    role === "dark" ? "equipment" : Object.hasOwn(roles, role) ? role : "paint";
  let state = applied.get(material);
  if (state && state.role === role && state.scale === scale) return material;
  if (!state) {
    state = {
      previous: material.onBeforeCompile,
      previousKey: material.customProgramCacheKey,
      role,
      scale,
    };
    applied.set(material, state);
    material.onBeforeCompile = function (shader, renderer) {
      if (shader.fragmentShader.includes(marker)) return;
      state.previous.call(material, shader, renderer);
      const hasSurface =
        /varying\s+vec3\s+vSurfaceDetail\s*;/.test(shader.vertexShader) &&
        /varying\s+vec3\s+vSurfaceDetail\s*;/.test(shader.fragmentShader);
      const coordinate = hasSurface ? "vSurfaceDetail" : "vWreckDamageSurface";
      let vertexCommon = "",
        fragmentCommon = "",
        vertexAssignment = "";
      if (!hasSurface) {
        vertexCommon += "\nvarying vec3 vWreckDamageSurface;";
        fragmentCommon += "\nvarying vec3 vWreckDamageSurface;";
        vertexAssignment += `
vec4 wreckDamagePosition=vec4(position,1.0);
#ifdef USE_INSTANCING
wreckDamagePosition=instanceMatrix*wreckDamagePosition;
#endif
vWreckDamageSurface=wreckDamagePosition.xyz;
`;
      }
      if (state.role !== "generated") {
        vertexCommon += "\nvarying vec2 vWreckDamageUv;";
        fragmentCommon += "\nvarying vec2 vWreckDamageUv;";
        vertexAssignment += "\nvWreckDamageUv = uv;\n";
      }
      const noise = /float\s+detailNoise\s*\(/.test(shader.fragmentShader)
        ? "detailNoise"
        : "wreckDamageNoise";
      if (noise === "wreckDamageNoise") fragmentCommon += noiseDefinition;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>" + vertexCommon)
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>" + vertexAssignment,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>" + fragmentCommon)
        .replace(
          "#include <lights_physical_fragment>",
          materialLayer(state.role, state.scale, coordinate, noise) +
            "\n#include <lights_physical_fragment>",
        );
    };
    material.customProgramCacheKey = function () {
      return `${state.previousKey.call(material)}|wreck_damage_v1_${state.role}_${state.scale}`;
    };
  }
  state.role = role;
  state.scale = scale;
  if (role !== "generated") {
    material.roughness = Math.max(material.roughness, roles[role]);
    if ("clearcoat" in material) {
      material.clearcoat = Math.min(material.clearcoat, 0.05);
      material.clearcoatRoughness = Math.max(material.clearcoatRoughness, 0.94);
    }
    if (role === "fabric") material.metalness = 0;
  }
  material.userData.wreckDamageRole = role;
  material.needsUpdate = true;
  return material;
}

function randomFor(seed) {
  if (
    !(
      (typeof seed === "number" && Number.isFinite(seed)) ||
      typeof seed === "string"
    )
  )
    throw new TypeError("Wreck cover seed must be a finite number or string");
  let value = 2166136261;
  for (const char of String(seed))
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value += 0x6d2b79f5;
    let n = value;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** 局部剥裂与宽面凹折均为真实厚度；背面固定贴附，前表面法线不受任意三角扇分割影响。 */
export function createWreckCoverGeometry({
  width,
  height,
  depth,
  seed = 1,
  profile = "panel",
} = {}) {
  if (
    ![width, height, depth].every(
      (n) =>
        typeof n === "number" &&
        Number.isFinite(n) &&
        n > 0 &&
        Number.isFinite(Math.fround(n)) &&
        Math.fround(n) > 0,
    )
  )
    throw new TypeError(
      "Wreck cover dimensions must be positive finite representable numbers",
    );
  if (!["panel", "cabinet"].includes(profile))
    throw new TypeError("Wreck cover profile must be panel or cabinet");
  const random = randomFor(seed),
    w = width / 2,
    h = height / 2,
    cut = (0.065 + random() * 0.035) * width,
    cutH = (0.055 + random() * 0.035) * height,
    outerLeft = [
      [-w + cut * 1.35, h],
      [-w, h - cutH * 1.4],
      [-w, height * 0.27],
      [-w + width * 0.037, height * 0.19],
      [-w, height * 0.12],
      [-w, -h + cutH],
    ],
    outerRight = [
      [w - cut * 0.8, -h],
      [w, -h + cutH * 1.2],
      [w, height * 0.13],
      [w - width * 0.035, height * 0.22],
      [w, height * 0.29],
      [w, h - cutH],
      [w - cut * 1.5, h],
    ];
  let contours;
  if (profile === "panel") {
    // 两条断口独立变化：细发裂伸入局部掉漆开口，尖端以下仍有完整承托钢板。
    const offset = (random() - 0.5) * 0.09,
      ys = [0.5, 0.36, 0.21, 0.1, -0.015, -0.13, -0.2],
      lx = [0.014, 0.012, 0.035, -0.004, -0.047, -0.01, 0.012],
      rx = [0.016, 0.016, 0.038, 0.032, 0.035, 0.014, 0.015],
      left = ys.map((y, i) => [
        (offset + lx[i] + (random() - 0.5) * 0.0007) * width,
        y * height,
      ]),
      right = ys.map((y, i) => [
        (offset + rx[i] + (random() - 0.5) * 0.0007) * width,
        y * height,
      ]),
      tip = [(offset + 0.017) * width, -0.255 * height];
    contours = [
      [
        [-w + cut, -h],
        ...outerRight,
        ...right,
        tip,
        ...left.reverse(),
        ...outerLeft,
      ],
    ];
  } else {
    // 柜门原中心和水平端锚保持完整；裂缝只占远离把手的单侧窄带。
    const side = random() < 0.5 ? -1 : 1,
      ys = [-0.5, -0.29, -0.08, 0.16, 0.34, 0.5],
      bend = [-0.003, 0.01, -0.006, 0.008, -0.004, 0.002],
      leftWidth = [0.004, 0.007, 0.013, 0.005, 0.006, 0.004],
      rightWidth = [0.005, 0.004, 0.016, 0.009, 0.004, 0.005],
      left = ys.map((y, i) => [
        (side * 0.3 + bend[i] - leftWidth[i] - (random() - 0.5) * 0.001) *
          width,
        y * height,
      ]),
      right = ys.map((y, i) => [
        (side * 0.3 + bend[i] + rightWidth[i] + (random() - 0.5) * 0.001) *
          width,
        y * height,
      ]);
    contours = [
      [[-w + cut, -h], ...left, ...outerLeft],
      [[...right[0]], ...outerRight, ...right.slice(1).reverse()],
    ];
  }
  const dentX = (random() - 0.5) * 0.1,
    dentY = (random() - 0.5) * 0.12,
    slope = 0.28 + random() * 0.18,
    positions = [],
    normals = [],
    colors = [],
    uvs = [],
    indices = [],
    frontSums = new Map(),
    frontVertices = [];
  const frontZ = (x, y) => {
    const nx = x / width,
      ny = y / height,
      edge = Math.max(
        0,
        Math.min(1, (0.5 - Math.abs(nx)) * 8, (0.5 - Math.abs(ny)) * 8),
      ),
      bowl = Math.max(
        0,
        1 - ((nx - dentX) / 0.45) ** 2 - ((ny - dentY) / 0.42) ** 2,
      ),
      fold = Math.max(0, 1 - Math.abs(ny + slope * nx - dentY) / 0.28),
      amount =
        profile === "cabinet"
          ? 0.23 * bowl + 0.16 * fold
          : 0.3 * bowl + 0.2 * fold;
    return depth * (0.5 - amount * edge);
  };
  const triangle = (a, b, c, smoothFront = false) => {
    const ab = new THREE.Vector3().subVectors(
        new THREE.Vector3(...b),
        new THREE.Vector3(...a),
      ),
      ac = new THREE.Vector3().subVectors(
        new THREE.Vector3(...c),
        new THREE.Vector3(...a),
      ),
      face = ab.cross(ac);
    if (!Number.isFinite(face.lengthSq()) || face.lengthSq() === 0)
      throw new Error("Wreck cover generated a degenerate face");
    const areaNormal = face.clone();
    face.normalize();
    for (const p of [a, b, c]) {
      const n = face;
      if (smoothFront) {
        const key = p.map(Math.fround).join(",");
        if (!frontSums.has(key)) frontSums.set(key, new THREE.Vector3());
        frontSums.get(key).add(areaNormal);
        frontVertices.push([positions.length / 3, key]);
      }
      indices.push(positions.length / 3);
      positions.push(...p);
      normals.push(n.x, n.y, n.z);
      colors.push(...(smoothFront ? [1, 1, 1] : [0.25, 0.29, 0.3]));
      uvs.push(
        Math.max(0, Math.min(1, p[0] / width + 0.5)),
        Math.max(0, Math.min(1, p[1] / height + 0.5)),
      );
    }
  };
  for (const contour of contours) {
    let shape = contour.map(([x, y]) => new THREE.Vector2(x, y));
    if (THREE.ShapeUtils.isClockWise(shape)) shape = shape.reverse();
    const front = shape.map((p) => [p.x, p.y, depth / 2]),
      back = shape.map((p) => [p.x, p.y, -depth / 2]);
    for (const ids of THREE.ShapeUtils.triangulateShape(shape, [])) {
      let [a, b, c] = ids;
      if (
        (shape[b].x - shape[a].x) * (shape[c].y - shape[a].y) -
          (shape[b].y - shape[a].y) * (shape[c].x - shape[a].x) <
        0
      )
        [b, c] = [c, b];
      const x = (shape[a].x + shape[b].x + shape[c].x) / 3,
        y = (shape[a].y + shape[b].y + shape[c].y) / 3,
        edge1 = shape[a].distanceToSquared(shape[b]),
        edge2 = shape[b].distanceToSquared(shape[c]),
        edge3 = shape[c].distanceToSquared(shape[a]),
        twiceArea = Math.abs(
          (shape[b].x - shape[a].x) * (shape[c].y - shape[a].y) -
            (shape[b].y - shape[a].y) * (shape[c].x - shape[a].x),
        ),
        quality = twiceArea / Math.max(edge1, edge2, edge3),
        // 细长断口三角形只承接边缘，不生成突兀的深三角扇折片。
        dent = Math.min(
          (depth / 2 - frontZ(x, y)) * Math.min(1, quality * 2.5),
          // 中心离每条真实边都有足够距离：限制实际坡度，不能仅用平滑法线遮住纸片折角。
          (twiceArea / Math.sqrt(Math.max(edge1, edge2, edge3))) * 0.085,
        ),
        centre = [x, y, depth / 2 - dent];
      triangle(front[a], front[b], centre, true);
      triangle(front[b], front[c], centre, true);
      triangle(front[c], front[a], centre, true);
      triangle(back[c], back[b], back[a]);
    }
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length;
      triangle(back[i], back[j], front[j]);
      triangle(back[i], front[j], front[i]);
    }
  }
  for (const [index, key] of frontVertices) {
    const n = frontSums.get(key).clone().normalize();
    normals[index * 3] = n.x;
    normals[index * 3 + 1] = n.y;
    normals[index * 3 + 2] = n.z;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.wreckCover = {
    width,
    height,
    depth,
    seed,
    profile,
    revision: "local_peel_smooth_v2",
    attachmentZ: -depth / 2,
    triangles: indices.length / 3,
    frontNormalMethod:
      "Compatible area-weighted front-only normals; broad real dents limit thin-cap deflection; sharp cut and rear faces remain separate",
    fracture:
      profile === "panel"
        ? "Hairline from upper edge to local peeled opening above intact lower support"
        : "Irregular narrow side band preserving centre and horizontal handle anchors",
  };
  return geometry;
}
