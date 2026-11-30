import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { addSurfaceDetail } from "../src/ocean_visuals.js";
import {
  applyWreckDamageMaterial,
  createWreckCoverGeometry,
} from "../src/europa_wreck_damage.js";

const shader = () => ({
  vertexShader: THREE.ShaderLib.standard.vertexShader,
  fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  uniforms: { retainedUniform: { value: 7 } },
});
const compile = (material) => {
  const value = shader();
  material.onBeforeCompile(value, {});
  return value;
};
function bounds(geometry) {
  geometry.computeBoundingBox();
  return geometry.boundingBox;
}
function coverMesh(geometry, side = THREE.DoubleSide) {
  const material = new THREE.MeshBasicMaterial({ side }),
    mesh = new THREE.Mesh(geometry, material);
  mesh.updateMatrixWorld(true);
  return mesh;
}
function hitsAt(mesh, x, y, depth, front = true) {
  const ray = new THREE.Raycaster(
    new THREE.Vector3(x, y, depth * (front ? 3 : -3)),
    new THREE.Vector3(0, 0, front ? -1 : 1),
    0,
    depth * 7,
  );
  return ray.intersectObject(mesh, false);
}

test("Manufactured damage chains the prior surface and custom cache hooks after maps without changing lighting or adding live uniforms", () => {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.3 });
  let calls = 0,
    revision = "a";
  addSurfaceDetail(material, "metal", 0.32);
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = function (value, renderer) {
    assert.equal(this, material);
    calls++;
    previous.call(this, value, renderer);
    value.fragmentShader = value.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n// retained_previous_wear\ndiffuseColor.rgb *= .91;",
    );
  };
  material.customProgramCacheKey = () => `existing_${revision}`;
  try {
    assert.equal(
      applyWreckDamageMaterial(material, { role: "paint", scale: 0.4 }),
      material,
    );
    const value = compile(material);
    assert.equal(calls, 1);
    assert.equal(
      (value.vertexShader.match(/varying\s+vec3\s+vSurfaceDetail\s*;/g) || [])
        .length,
      1,
    );
    assert.equal(
      (value.fragmentShader.match(/float\s+detailNoise\s*\(/g) || []).length,
      1,
    );
    assert.ok(
      value.fragmentShader.indexOf("retained_previous_wear") <
        value.fragmentShader.indexOf("wreck_damage_layer"),
    );
    assert.ok(
      value.fragmentShader.indexOf("wreck_damage_layer") <
        value.fragmentShader.indexOf("#include <lights_physical_fragment>"),
    );
    assert.ok(value.fragmentShader.includes("roughnessFactor = max("));
    assert.deepEqual(Object.keys(value.uniforms), ["retainedUniform"]);
    assert.equal(value.uniforms.retainedUniform.value, 7);
    assert.ok(
      !/uniform\s+float\s+(?:time|uTime)|gl_FragCoord/.test(
        value.fragmentShader,
      ),
    );
    const key = material.customProgramCacheKey();
    assert.ok(key.includes("existing_a"));
    revision = "b";
    assert.ok(material.customProgramCacheKey().includes("existing_b"));
    assert.notEqual(material.customProgramCacheKey(), key);
  } finally {
    material.dispose();
  }
});

test("Applying or recompiling the same damage once is idempotent and role changes do not build nested hooks", () => {
  const material = new THREE.MeshStandardMaterial();
  try {
    applyWreckDamageMaterial(material, { role: "paint" });
    const hook = material.onBeforeCompile,
      cache = material.customProgramCacheKey,
      version = material.version;
    applyWreckDamageMaterial(material, { role: "paint" });
    assert.equal(material.onBeforeCompile, hook);
    assert.equal(material.customProgramCacheKey, cache);
    assert.equal(material.version, version);
    const first = compile(material);
    material.onBeforeCompile(first, {});
    assert.equal(
      (first.fragmentShader.match(/wreck_damage_layer/g) || []).length,
      1,
    );
    const oldKey = material.customProgramCacheKey();
    applyWreckDamageMaterial(material, { role: "frame", scale: 2 });
    assert.equal(material.onBeforeCompile, hook);
    assert.equal(material.customProgramCacheKey, cache);
    assert.notEqual(material.customProgramCacheKey(), oldKey);
    assert.equal(
      (compile(material).fragmentShader.match(/wreck_damage_layer/g) || [])
        .length,
      1,
    );
  } finally {
    material.dispose();
  }
});

test("Plain manufactured roles receive matte physical roughness and one static local-space UV channel", () => {
  for (const [role, minimum] of [
    ["paint", 0.88],
    ["frame", 0.8],
    ["foil", 0.84],
    ["markings", 0.88],
    ["dark", 0.9],
    ["equipment", 0.9],
  ]) {
    const material = new THREE.MeshPhysicalMaterial({
      roughness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    try {
      applyWreckDamageMaterial(material, { role });
      assert.ok(material.roughness >= minimum);
      assert.ok(
        material.clearcoat <= 0.05 && material.clearcoatRoughness >= 0.9,
      );
      const value = compile(material);
      assert.ok(value.vertexShader.includes("instanceMatrix"));
      assert.ok(!value.vertexShader.includes("modelMatrix *"));
      assert.equal(
        (value.vertexShader.match(/varying\s+vec2\s+vWreckDamageUv\s*;/g) || [])
          .length,
        1,
      );
      assert.ok(value.vertexShader.includes("vWreckDamageUv = uv"));
      assert.ok(value.fragmentShader.includes("vWreckDamageUv"));
    } finally {
      material.dispose();
    }
  }
});

test("Generated skin retains every PBR factor and atlas reference and never treats watlas UV-island borders as panel edges", () => {
  const textures = Array.from({ length: 6 }, () => new THREE.Texture()),
    material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.23, 0.34, 0.45),
      roughness: 0.37,
      metalness: 0.61,
      opacity: 0.8,
      clearcoat: 0.24,
      clearcoatRoughness: 0.31,
    });
  [
    material.map,
    material.roughnessMap,
    material.metalnessMap,
    material.normalMap,
    material.aoMap,
    material.emissiveMap,
  ] = textures;
  const values = {
      color: material.color.toArray(),
      roughness: material.roughness,
      metalness: material.metalness,
      opacity: material.opacity,
      clearcoat: material.clearcoat,
      clearcoatRoughness: material.clearcoatRoughness,
      side: material.side,
    },
    maps = textures.map((texture) => {
      let disposed = 0;
      texture.addEventListener("dispose", () => disposed++);
      return () => disposed;
    });
  try {
    applyWreckDamageMaterial(material, { role: "generated", scale: 0.3 });
    assert.deepEqual(
      {
        color: material.color.toArray(),
        roughness: material.roughness,
        metalness: material.metalness,
        opacity: material.opacity,
        clearcoat: material.clearcoat,
        clearcoatRoughness: material.clearcoatRoughness,
        side: material.side,
      },
      values,
    );
    assert.deepEqual(
      [
        material.map,
        material.roughnessMap,
        material.metalnessMap,
        material.normalMap,
        material.aoMap,
        material.emissiveMap,
      ],
      textures,
    );
    const value = compile(material);
    assert.ok(value.fragmentShader.includes("roughnessFactor = max("));
    assert.ok(!value.fragmentShader.includes("vWreckDamageUv"));
    assert.ok(!value.vertexShader.includes("vWreckDamageUv"));
    assert.ok(!value.fragmentShader.includes("wreckBareSteel"));
    assert.ok(maps.every((count) => count() === 0));
  } finally {
    material.dispose();
    textures.forEach((texture) => texture.dispose());
  }
});

test("Technical fabric uses nonmetallic worn fibres rather than exposed steel chips and shares no resources with another material", () => {
  const cloth = new THREE.MeshStandardMaterial({
      color: 0x66767d,
      roughness: 0.2,
      metalness: 0.45,
    }),
    paint = new THREE.MeshStandardMaterial({ roughness: 0.2 });
  try {
    applyWreckDamageMaterial(cloth, { role: "fabric" });
    applyWreckDamageMaterial(paint, { role: "unknown-role" });
    assert.ok(cloth.roughness >= 0.97);
    assert.equal(cloth.metalness, 0);
    assert.ok(!compile(cloth).fragmentShader.includes("wreckBareSteel"));
    assert.ok(compile(cloth).fragmentShader.includes("wreckFibre"));
    assert.ok(paint.roughness >= 0.88);
    assert.notEqual(cloth.onBeforeCompile, paint.onBeforeCompile);
    const paintHook = paint.onBeforeCompile;
    cloth.dispose();
    assert.equal(paint.onBeforeCompile, paintHook);
    assert.ok(compile(paint).fragmentShader.includes("wreck_damage_layer"));
  } finally {
    paint.dispose();
  }
});

test("Material input validation rejects invalid scales and unsupported shading models without partially wrapping them", () => {
  const material = new THREE.MeshStandardMaterial(),
    basic = new THREE.MeshBasicMaterial(),
    hook = material.onBeforeCompile;
  try {
    for (const scale of [0, -1, NaN, Infinity, "1"])
      assert.throws(() => applyWreckDamageMaterial(material, { scale }));
    assert.equal(material.onBeforeCompile, hook);
    assert.throws(() => applyWreckDamageMaterial(basic));
    assert.throws(() => applyWreckDamageMaterial(null));
  } finally {
    material.dispose();
    basic.dispose();
  }
});

test("Damaged covers are deterministic independent closed hard-surface pieces with real thickness and bounded low triangle cost", () => {
  for (const options of [
    { width: 8, height: 4, depth: 0.28, seed: 19 },
    { width: 2, height: 7, depth: 0.4, seed: "cabinetA", profile: "cabinet" },
    { width: 0.2, height: 0.15, depth: 0.003, seed: 0 },
  ]) {
    const a = createWreckCoverGeometry(options),
      b = createWreckCoverGeometry(options);
    try {
      assert.notEqual(a, b);
      assert.notEqual(a.attributes.position.array, b.attributes.position.array);
      assert.deepEqual(
        a.attributes.position.array,
        b.attributes.position.array,
      );
      assert.deepEqual(a.index.array, b.index.array);
      const box = bounds(a),
        { width, height, depth } = options;
      for (const [axis, dimension] of [
        ["x", width],
        ["y", height],
        ["z", depth],
      ]) {
        assert.ok(Math.abs(box.min[axis] + dimension / 2) <= dimension * 1e-6);
        assert.ok(Math.abs(box.max[axis] - dimension / 2) <= dimension * 1e-6);
      }
      assert.ok(a.index.count / 3 > 40 && a.index.count / 3 < 500);
      const p = a.attributes.position,
        n = a.attributes.normal,
        uv = a.attributes.uv,
        edges = new Map(),
        pa = new THREE.Vector3(),
        pb = new THREE.Vector3(),
        pc = new THREE.Vector3(),
        cross = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        assert.ok(
          [
            p.getX(i),
            p.getY(i),
            p.getZ(i),
            n.getX(i),
            n.getY(i),
            n.getZ(i),
            uv.getX(i),
            uv.getY(i),
          ].every(Number.isFinite),
        );
        assert.ok(
          Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-5,
        );
        assert.ok(
          uv.getX(i) >= 0 &&
            uv.getX(i) <= 1 &&
            uv.getY(i) >= 0 &&
            uv.getY(i) <= 1,
        );
      }
      const key = (v) =>
        v
          .toArray()
          .map((x) => x.toPrecision(7))
          .join(",");
      for (let i = 0; i < a.index.count; i += 3) {
        pa.fromBufferAttribute(p, a.index.getX(i));
        pb.fromBufferAttribute(p, a.index.getX(i + 1));
        pc.fromBufferAttribute(p, a.index.getX(i + 2));
        cross.subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pc, pa));
        assert.ok(cross.lengthSq() > (width * height * 1e-10) ** 2);
        const normal = new THREE.Vector3(
          n.getX(a.index.getX(i)),
          n.getY(a.index.getX(i)),
          n.getZ(a.index.getX(i)),
        );
        assert.ok(
          cross.normalize().dot(normal) > 0.85,
          "Stored smooth or cut-face normal stays in the outward winding hemisphere",
        );
        for (const [x, y] of [
          [pa, pb],
          [pb, pc],
          [pc, pa],
        ]) {
          const k = [key(x), key(y)].sort().join("|");
          edges.set(k, (edges.get(k) || 0) + 1);
        }
      }
      assert.ok(
        [...edges.values()].every((count) => count === 2),
        "Actual geometric edges form closed thick pieces, without floating open faces",
      );
      a.dispose();
      assert.ok(bounds(b).getSize(new THREE.Vector3()).length() > 0);
    } finally {
      b.dispose();
    }
  }
});

test("A panel hairline widens into one real irregular local opening while an intact lower support and flat back remain", () => {
  const width = 8,
    height = 5,
    depth = 0.3,
    geometry = createWreckCoverGeometry({ width, height, depth, seed: 31 }),
    mesh = coverMesh(geometry),
    front = coverMesh(geometry, THREE.FrontSide),
    widths = [],
    centres = [],
    frontHeights = [];
  try {
    for (const fraction of [0.43, 0.32, 0.18, 0.06, -0.04, -0.14]) {
      const missing = [];
      for (let column = 0; column <= 1200; column++) {
        const x = (-0.18 + (column * 0.36) / 1200) * width;
        if (!hitsAt(mesh, x, fraction * height, depth).length)
          missing.push(column);
      }
      assert.ok(
        missing.length >= 1 && missing.length < 400,
        "A physical slit or peeled opening, not transparency or a missing half-cover",
      );
      assert.equal(
        missing.at(-1) - missing[0] + 1,
        missing.length,
        "Each sampled opening is one actual contiguous fracture",
      );
      widths.push(missing.length);
      centres.push((missing[0] + missing.at(-1)) / 2);
    }
    assert.ok(
      Math.max(...widths) > Math.min(...widths) * 4,
      "A fine crack grows into a local irregular break rather than two parallel chevrons",
    );
    assert.ok(Math.max(...centres) - Math.min(...centres) > 7);
    for (const y of [-0.38 * height, -0.3 * height])
      for (let i = 0; i <= 80; i++)
        assert.ok(
          hitsAt(mesh, (-0.18 + (i * 0.36) / 80) * width, y, depth).length,
          "The lower original sheet is an actual support below the crack tip",
        );
    for (let row = 0; row < 19; row++) {
      const y = (-0.44 + (row * 0.88) / 18) * height;
      for (const x of [-0.34 * width, 0.34 * width]) {
        const back = hitsAt(mesh, x, y, depth, false)[0],
          face = hitsAt(front, x, y, depth)[0];
        assert.ok(back && face);
        assert.ok(Math.abs(back.point.z + depth / 2) < 1e-6);
        assert.ok(
          face.point.z > -depth * 0.25 && face.point.z <= depth / 2 + 1e-6,
        );
        frontHeights.push(face.point.z);
      }
    }
    assert.ok(
      Math.max(...frontHeights) - Math.min(...frontHeights) > depth * 0.12,
      "Broad dents remain actual geometry",
    );
    assert.equal(hitsAt(mesh, width * 0.49, height * 0.49, depth).length, 0);
  } finally {
    mesh.material.dispose();
    front.material.dispose();
    geometry.dispose();
  }
});

test("Cover seeds and profiles change substantial geometry and invalid dimensions never allocate a broken mesh", () => {
  const options = { width: 4, height: 3, depth: 0.2, seed: 1 },
    a = createWreckCoverGeometry(options),
    b = createWreckCoverGeometry({ ...options, seed: 2 }),
    c = createWreckCoverGeometry({ ...options, profile: "cabinet" });
  try {
    assert.notDeepEqual(
      a.attributes.position.array,
      b.attributes.position.array,
    );
    assert.notDeepEqual(
      a.attributes.position.array,
      c.attributes.position.array,
    );
    for (const bad of [0, -1, NaN, Infinity, "2"])
      for (const axis of ["width", "height", "depth"])
        assert.throws(() =>
          createWreckCoverGeometry({ ...options, [axis]: bad }),
        );
    assert.throws(() => createWreckCoverGeometry({ ...options, seed: {} }));
    assert.throws(() =>
      createWreckCoverGeometry({ ...options, profile: "stone" }),
    );
  } finally {
    a.dispose();
    b.dispose();
    c.dispose();
  }
});

test("Cabinet side-band fractures preserve the actual centre and horizontal end handle anchors", () => {
  for (const seed of [0, 1, 2, 31, "cabinetA"]) {
    const width = 8,
      height = 5,
      depth = 0.3,
      geometry = createWreckCoverGeometry({
        width,
        height,
        depth,
        seed,
        profile: "cabinet",
      }),
      mesh = coverMesh(geometry);
    try {
      for (const x of [-0.23 * width, 0, 0.23 * width])
        for (const y of [-0.31 * height, 0, 0.31 * height])
          assert.ok(
            hitsAt(mesh, x, y, depth).length,
            "Retained handle/support anchor lands on real opaque cover",
          );
      for (const y of [
        -0.35 * height,
        -0.1 * height,
        0.2 * height,
        0.35 * height,
      ]) {
        const holes = [];
        for (let i = 0; i <= 240; i++) {
          const x = (-0.4 + (i * 0.8) / 240) * width;
          if (!hitsAt(mesh, x, y, depth).length) holes.push(x);
        }
        assert.ok(holes.length > 0);
        assert.ok(
          holes.every((x) => Math.abs(Math.abs(x / width) - 0.3) < 0.045),
          "Entire irregular slit stays in the side band away from old handle anchors",
        );
      }
    } finally {
      mesh.material.dispose();
      geometry.dispose();
    }
  }
});

test("Front normals agree across triangulation seams and only real cut and rear faces carry authored dark steel", () => {
  for (const profile of ["panel", "cabinet"]) {
    const g = createWreckCoverGeometry({
        width: 8,
        height: 5,
        depth: 0.3,
        seed: 31,
        profile,
      }),
      p = g.attributes.position,
      n = g.attributes.normal,
      color = g.attributes.color,
      seen = new Map();
    let frontCount = 0,
      darkCount = 0,
      repeated = 0;
    try {
      assert.ok(
        color && color.count === p.count,
        "Opaque cut surfaces have actual authored color, not a separate floating overlay",
      );
      for (let i = 0; i < p.count; i++) {
        const rgb = [color.getX(i), color.getY(i), color.getZ(i)];
        if (rgb.every((v) => Math.abs(v - 1) < 1e-6)) {
          const key = [p.getX(i), p.getY(i), p.getZ(i)].join(","),
            normal = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i));
          assert.ok(normal.z > 0.5);
          if (seen.has(key)) {
            assert.ok(
              seen.get(key).dot(normal) > 0.999999,
              "Adjacent front triangles do not create arbitrary fan-shaped normal discontinuities",
            );
            repeated++;
          } else seen.set(key, normal);
          frontCount++;
        } else {
          assert.ok(
            Math.abs(rgb[0] - 0.25) < 1e-6 &&
              Math.abs(rgb[1] - 0.29) < 1e-6 &&
              Math.abs(rgb[2] - 0.3) < 1e-6,
          );
          darkCount++;
        }
      }
      assert.ok(frontCount > 30 && darkCount > 30 && repeated > 20);
    } finally {
      g.dispose();
    }
  }
});
