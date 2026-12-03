import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as THREE from "three";
import { createAmazonPlantSurface } from "../src/amazon_plant_surface.js";

const b64 = (array) =>
  Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString(
    "base64",
  );
function packed(color = false, far = false) {
  const count = far ? 3 : 4;
  const positions = new Uint16Array(
    [32767, 0, 32767, 0, 35000, 0, 65535, 65535, 65535, 0, 65535, 65535].slice(
      0,
      count * 3,
    ),
  );
  return {
    vertices: count,
    min: [-0.5, 0, -0.5],
    max: [0.5, 1, 0.5],
    position: b64(positions),
    normal: b64(
      new Int16Array(Array.from({ length: count }, () => [0, 32767, 0]).flat()),
    ),
    uv: b64(
      new Uint16Array(
        [0, 0, 65535, 0, 65535, 65535, 0, 65535].slice(0, count * 2),
      ),
    ),
    index: b64(new Uint16Array(far ? [0, 1, 2] : [0, 1, 2, 0, 2, 3])),
    ...(color ? { color: b64(new Uint8Array(count * 3).fill(200)) } : {}),
  };
}
// 生产文件只引用真实HF资产；在生成期间仅本测试进程显式注入内存打包夹具。
const assetPattern =
  /amazon_(sword|cabomba|mayaca|arrowleaf|sedge|creeping_patch)_foliage(_far)?_hf_mesh\.json$/;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (assetPattern.test(specifier))
      return {
        url: new URL(specifier, context.parentURL).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (assetPattern.test(url))
      return {
        format: "json",
        source: JSON.stringify(packed(false, url.includes("_far_"))),
        shortCircuit: true,
      };
    return next(url, context);
  },
});
const {
  createAmazonFoliageRegistry,
  acquireAmazonFoliage,
  createAmazonFoliageMaterial,
  AMAZON_FOLIAGE_KINDS,
} = await import("../src/amazon_foliage_hf.js");
hooks.deregister();
function loading() {
  const jobs = [];
  return {
    jobs,
    factory(slots, onReady) {
      const job = { disposed: false, texture: null, closes: 0, disposals: 0 };
      jobs.push(job);
      let task, resolve;
      const prepare = () => {
        if (job.disposed) return Promise.resolve(false);
        if (job.texture) return Promise.resolve(true);
        return (task ??= new Promise((r) => {
          resolve = r;
        }));
      };
      job.complete = () => {
        if (job.disposed) return;
        job.texture = new THREE.Texture({
          close() {
            job.closes++;
          },
        });
        job.texture.addEventListener("dispose", () => job.disposals++);
        slots[0].apply(job.texture);
        onReady(true);
        resolve?.(true);
      };
      prepare.dispose = () => {
        if (job.disposed) return;
        job.disposed = true;
        if (job.texture) {
          job.texture.dispose();
          job.texture.image.close();
        }
        resolve?.(false);
      };
      job.slot = slots[0];
      return prepare;
    },
  };
}
function setup(options = {}) {
  const loader = loading();
  const definition = {
    near: packed(Boolean(options.color)),
    far: packed(Boolean(options.color), true),
    nearUrl: "memory:near",
    farUrl: "memory:far",
  };
  if (options.baked) definition.far.vertexColorBakedIntoAlbedo = true;
  if (options.mask) {
    definition.near.alphaMode = "MASK";
    definition.near.alphaCutoff = 0.23;
  }
  const registry = createAmazonFoliageRegistry(
    { [options.kind ?? "sword"]: definition },
    { prepareMaterial: loader.factory },
  );
  return { loader, registry, definition };
}
function dispose(resources) {
  for (const resource of resources) resource.dispose();
  resources.clear();
}
function shader(material) {
  const s = {
    uniforms: {},
    vertexShader:
      "#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>",
  };
  material.onBeforeCompile(s, {});
  return s;
}

test("all six production definitions are present while tiers retain source UVs, normals and immutable geometry", () => {
  assert.deepEqual(AMAZON_FOLIAGE_KINDS, [
    "sword",
    "cabomba",
    "mayaca",
    "arrowleaf",
    "sedge",
    "creeping_patch",
  ]);
  for (const kind of AMAZON_FOLIAGE_KINDS) {
    const handle = acquireAmazonFoliage(kind);
    assert.ok(handle.geometry && handle.farGeometry);
    handle.release();
  }
  const { registry } = setup(),
    a = registry.acquire("sword"),
    b = registry.acquire("sword");
  const g = a.geometry,
    before = g.attributes.position.array.slice(),
    uv = g.attributes.uv.array.slice(),
    normals = g.attributes.normal.array.slice();
  assert.equal(a.geometry, b.geometry);
  assert.notEqual(a.geometry, a.farGeometry);
  assert.equal(g.attributes.skinIndex, undefined);
  assert.equal(g.attributes.skinWeight, undefined);
  assert.deepEqual([...uv], [0, 0, 65535, 0, 65535, 65535, 0, 65535]);
  const resources = new Set(),
    near = a.createMaterial({ value: 0 }, resources),
    far = a.createMaterial({ value: 0 }, resources, { tier: "far" });
  shader(near.material);
  shader(far.material);
  assert.deepEqual(g.attributes.position.array, before);
  assert.deepEqual(g.attributes.uv.array, uv);
  assert.deepEqual(g.attributes.normal.array, normals);
  const otherBounds = b.bounds.clone();
  a.bounds.min.x = -999;
  assert.deepEqual(b.bounds, otherBounds);
  a.release();
  b.release();
  dispose(resources);
});

test("late real map binding updates every surviving scene clone and preserves explicit source vertex colors", async () => {
  for (const options of [
    {},
    { color: true },
    { color: true, baked: true },
    { mask: true },
  ]) {
    const { loader, registry } = setup(options),
      asset = registry.acquire("sword"),
      resources = new Set();
    const a = asset.createMaterial({ value: 1 }, resources),
      p = asset.prepare({ priority: 4 });
    const b = asset.createMaterial({ value: 2 }, resources),
      far = asset.createMaterial({ value: 3 }, resources, { tier: "far" });
    loader.jobs.forEach((job) => {
      assert.equal(job.slot.colorSpace, THREE.SRGBColorSpace);
      job.complete();
    });
    assert.equal(await p, true);
    assert.equal(a.material.map, loader.jobs[0].texture);
    assert.equal(b.material.map, a.material.map);
    assert.equal(far.material.map, loader.jobs[1].texture);
    assert.equal(a.material.vertexColors, Boolean(options.color));
    assert.equal(
      far.material.vertexColors,
      Boolean(options.color) && !options.baked,
    );
    assert.equal(a.material.transparent, false);
    assert.equal(a.material.side, THREE.DoubleSide);
    assert.equal(a.material.alphaTest, options.mask ? 0.23 : 0);
    const late = asset.createMaterial({ value: 4 }, resources);
    assert.equal(late.material.map, a.material.map);
    assert.equal(late.material.userData.texturesReady, true);
    asset.release();
    dispose(resources);
    assert.ok(
      loader.jobs.every((job) => job.disposals === 1 && job.closes === 1),
    );
  }
});

test("private material references keep shared resources alive after handles release and last cleanup disposes once", async () => {
  const { loader, registry } = setup(),
    asset = registry.acquire("sword"),
    resourcesA = new Set(),
    resourcesB = new Set();
  const clockA = { value: 0 },
    clockB = { value: 7 };
  const a = createAmazonFoliageMaterial(asset, clockA, resourcesA),
    b = createAmazonFoliageMaterial(asset, clockB, resourcesB, { tier: "far" });
  let geometryDisposals = 0,
    baseDisposals = 0;
  for (const g of [asset.geometry, asset.farGeometry])
    g.addEventListener("dispose", () => geometryDisposals++);
  for (const m of [asset.material, asset.farMaterial])
    m.addEventListener("dispose", () => baseDisposals++);
  const pending = asset.prepare();
  asset.release();
  asset.release();
  assert.equal(geometryDisposals, 0);
  assert.equal(baseDisposals, 0);
  loader.jobs.forEach((job) => job.complete());
  assert.equal(await pending, true);
  assert.equal(shader(a.material).uniforms.amazonFoliageTime, clockA);
  assert.equal(shader(b.material).uniforms.amazonFoliageTime, clockB);
  dispose(resourcesA);
  assert.equal(geometryDisposals, 0);
  const afterHandle = registry.acquire("sword");
  assert.equal(afterHandle.geometry, asset.geometry);
  afterHandle.release();
  const cleanup = [...resourcesB][0];
  cleanup.dispose();
  cleanup.dispose();
  dispose(resourcesB);
  assert.equal(geometryDisposals, 2);
  assert.equal(baseDisposals, 2);
  assert.ok(loader.jobs.every((j) => j.disposals === 1 && j.closes === 1));
  const rebuilt = registry.acquire("sword");
  assert.notEqual(rebuilt.geometry, asset.geometry);
  rebuilt.release();
});

test("cancelled pending preparation cannot install or leak a late texture", async () => {
  const { loader, registry } = setup(),
    asset = registry.acquire("sword"),
    pending = asset.prepare();
  asset.release();
  assert.equal(await pending, false);
  loader.jobs.forEach((job) => job.complete());
  assert.ok(loader.jobs.every((job) => job.disposed && job.texture === null));
  assert.equal(await asset.prepare(), false);
  assert.throws(
    () => asset.createMaterial({ value: 0 }, new Set()),
    /released/,
  );
  assert.throws(() => registry.acquire("unknown"), /Unknown Amazon foliage/);
  assert.throws(
    () => registry.acquire("constructor"),
    /Unknown Amazon foliage/,
  );
});

test("a partial tier build releases both the completed and current tier and can be retried", () => {
  const definition = {
    near: packed(),
    far: packed(false, true),
    nearUrl: "memory:near",
    farUrl: "memory:far",
  };
  let jobs = 0,
    preparedDisposals = 0,
    geometryDisposals = 0,
    materialDisposals = 0;
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose,
    originalMaterialDispose = THREE.Material.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function () {
    geometryDisposals++;
    originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    materialDisposals++;
    originalMaterialDispose.call(this);
  };
  try {
    const registry = createAmazonFoliageRegistry(
      { sword: definition },
      {
        prepareMaterial() {
          if (++jobs === 2) throw new Error("Fixture tier construction failed");
          const prepare = () => Promise.resolve(true);
          prepare.dispose = () => preparedDisposals++;
          return prepare;
        },
      },
    );
    assert.throws(() => registry.acquire("sword"), /Fixture tier construction/);
    assert.equal(preparedDisposals, 1);
    assert.equal(geometryDisposals, 2);
    assert.equal(materialDisposals, 2);
    const retried = registry.acquire("sword");
    retried.release();
    assert.equal(preparedDisposals, 3);
    assert.equal(geometryDisposals, 4);
    assert.equal(materialDisposals, 4);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
  }
});

// 直接执行实际注入的标量GLSL，不用另一套手写风摆公式冒充shader行为。
function windEvaluator(material) {
  const compiled = shader(material);
  const body = compiled.vertexShader
    .replace(/#include <[^>]+>/g, "")
    .replace(/uniform (?:float|vec4) \w+;/g, "")
    .replace(/^#(?:ifdef|endif).*$/gm, "")
    .replace(/length\(instanceMatrix\[0\]\.xyz\)/g, "scale")
    .replace(/instanceMatrix\[3\]\.([xz])/g, "origin.$1")
    .replace(/\bfloat (\w+)/g, "let $1");
  const run = new Function(
    "position",
    "objectNormal",
    "transformed",
    "scale",
    "origin",
    "amazonFoliageTime",
    "amazonFoliageMotion",
    "amazonFoliageSwayLimit",
    "sin",
    "min",
    "max",
    "clamp",
    "smoothstep",
    body + ";return {position:transformed, normal:objectNormal};",
  );
  return {
    compiled,
    sample(position, scale, origin, normal = { x: 1, y: 0, z: 0 }) {
      return run(
        { ...position },
        { ...normal },
        { ...position },
        scale,
        origin,
        compiled.uniforms.amazonFoliageTime.value,
        compiled.uniforms.amazonFoliageMotion.value,
        compiled.uniforms.amazonFoliageSwayLimit.value,
        Math.sin,
        Math.min,
        Math.max,
        THREE.MathUtils.clamp,
        (a, b, x) => THREE.MathUtils.smoothstep(x, a, b),
      );
    },
  };
}

test("actual HF wind fixes the bottom and sizes slow distinct motion inside both world envelopes", () => {
  const primaryRates = new Set();
  for (const kind of AMAZON_FOLIAGE_KINDS) {
    const { registry } = setup({ kind }),
      asset = registry.acquire(kind),
      resources = new Set(),
      clock = { value: 0 };
    const near = asset.createMaterial(clock, resources),
      far = asset.createMaterial(clock, resources, { tier: "far" }),
      low = asset.createMaterial(clock, resources, { maxSway: 0.025 });
    const active = windEvaluator(near.material),
      distant = windEvaluator(far.material),
      carpet = windEvaluator(low.material);
    assert.equal(near.maxSway, 0.12);
    assert.equal(asset.maxSway, 0.12);
    assert.equal(low.maxSway, 0.025);
    assert.equal(active.compiled.uniforms.amazonFoliageTime, clock);
    assert.equal(distant.compiled.uniforms.amazonFoliageTime, clock);
    assert.deepEqual(
      active.compiled.uniforms.amazonFoliageMotion.value,
      distant.compiled.uniforms.amazonFoliageMotion.value,
    );
    const motion = active.compiled.uniforms.amazonFoliageMotion.value;
    primaryRates.add(motion.x);
    assert.ok((2 * Math.PI) / motion.x >= 15 && (2 * Math.PI) / motion.x <= 27);
    assert.ok(motion.y < motion.x);
    assert.doesNotMatch(
      active.compiled.fragmentShader,
      /vLeafDetail|midrib|veins/,
    );
    for (const scale of [0.5, 3, 8, 26, 44])
      for (const origin of [
        { x: 0, z: 0 },
        { x: 500, z: -932 },
        { x: -300, z: -1800 },
      ]) {
        let min = Infinity,
          max = -Infinity;
        for (let time = 0; time <= 120; time += 1.5) {
          clock.value = time;
          for (const y of [0, 0.04, 0.08, 0.3, 0.7, 1]) {
            const point = { x: 0.3, y, z: -0.2 },
              actual = active.sample(point, scale, origin),
              distantPoint = distant.sample(point, scale, origin),
              lowPoint = carpet.sample(point, scale, origin);
            const world = (actual.position.x - point.x) * scale,
              micro = (lowPoint.position.x - point.x) * scale;
            assert.ok(
              Math.abs(world) <= Math.min(0.12, scale * motion.w) + 1e-10,
            );
            assert.ok(
              Math.abs(micro) <= Math.min(0.025, scale * motion.w) + 1e-10,
            );
            assert.deepEqual(
              distantPoint,
              actual,
              "both tiers use the same source-space motion at the same point",
            );
            assert.equal(actual.position.y, y);
            assert.equal(actual.position.z, point.z);
            if (y <= 0.08) {
              assert.equal(world, 0);
              assert.deepEqual(actual.normal, { x: 1, y: 0, z: 0 });
            }
            if (time === 0)
              assert.equal(world, 0, "reset starts from the real source pose");
            if (y === 1) {
              min = Math.min(min, world);
              max = Math.max(max, world);
            }
          }
        }
        if (scale >= 26)
          assert.ok(
            max - min > 0.13,
            "a whole stand cannot be attenuated almost still by its origin",
          );
      }
    clock.value = 32;
    const point = { x: 0.3, y: 0.8, z: -0.2 },
      origin = { x: 10, z: -800 },
      paused = active.sample(point, 8, origin);
    for (let frame = 0; frame < 4; frame++)
      assert.deepEqual(active.sample(point, 8, origin), paused);
    clock.value = 32.5;
    assert.notDeepEqual(active.sample(point, 8, origin), paused);
    for (const maxSway of [-1, NaN, Infinity, 0.121])
      assert.throws(
        () => asset.createMaterial(clock, resources, { maxSway }),
        /sway envelope/,
      );
    asset.release();
    dispose(resources);
  }
  assert.equal(primaryRates.size, AMAZON_FOLIAGE_KINDS.length);
});

test("actual HF wind changes gently and its normal remains orthogonal to the deformed stalk", () => {
  const { registry } = setup({ kind: "cabomba" }),
    asset = registry.acquire("cabomba"),
    resources = new Set(),
    clock = { value: 0 },
    active = windEvaluator(asset.createMaterial(clock, resources).material),
    origin = { x: 170, z: -1200 },
    scale = 12;
  let previous;
  for (let i = 0; i <= 2400; i++) {
    clock.value = i / 60;
    const point =
      active.sample({ x: 0, y: 1, z: 0 }, scale, origin).position.x * scale;
    if (previous !== undefined)
      assert.ok(
        Math.abs(point - previous) < 0.12 / 60,
        "world tip speed stays below12cm/s including gentle startup",
      );
    previous = point;
  }
  for (const time of [1, 4, 9, 27]) {
    clock.value = time;
    const point = { x: 0, y: 0.55, z: 0 },
      epsilon = 1e-5,
      actual = active.sample(point, scale, origin),
      lower = active.sample({ ...point, y: point.y - epsilon }, scale, origin),
      upper = active.sample({ ...point, y: point.y + epsilon }, scale, origin),
      derivative = (upper.position.x - lower.position.x) / (2 * epsilon);
    assert.ok(Math.abs(actual.normal.x * derivative + actual.normal.y) < 1e-8);
  }
  asset.release();
  dispose(resources);
});

test("actual bed conformance samples the swayed leaf before correcting its height and normal", () => {
  const { registry } = setup(),
    asset = registry.acquire("sword"),
    resources = new Set(),
    surfaceResources = new Set(),
    surface = createAmazonPlantSurface(surfaceResources),
    clock = { value: 8 };
  const item = asset.createMaterial(clock, resources, {
      maxSway: 0.025,
      decorateMaterial: (m) => surface.decorate(m),
    }),
    s = shader(item.material);
  assert.equal(s.uniforms.amazonPlantHeightfield.value, surface.texture);
  assert.equal(s.uniforms.amazonFoliageTime, clock);
  assert.match(
    s.vertexShader,
    /vec4\(position \+ vec3\(amazonFoliageOffset, 0\.0, 0\.0\), 1\.0\)/,
  );
  assert.ok(
    s.vertexShader.indexOf("float amazonFoliageOffset") <
      s.vertexShader.indexOf("vec3 amazonPlantVertexWorld"),
  );
  assert.ok(
    s.vertexShader.indexOf("transformed.x += amazonFoliageOffset") <
      s.vertexShader.indexOf("float amazonPlantScaleSquared"),
  );
  const size = resources.size;
  assert.throws(
    () =>
      asset.createMaterial(clock, resources, {
        decorateMaterial() {
          throw Error("Fixture decorator failure");
        },
      }),
    /Fixture decorator failure/,
  );
  assert.equal(
    resources.size,
    size,
    "a failed decorator cannot retain another material owner",
  );
  asset.release();
  dispose(resources);
  dispose(surfaceResources);
});
