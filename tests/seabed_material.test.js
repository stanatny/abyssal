import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { addSeabedSurface } from "../src/seabed_material.js";

function owner() {
  const resources = new Set();
  return {
    resources,
    keep(resource) {
      resources.add(resource);
      return resource;
    },
    dispose() {
      for (const resource of resources) resource.dispose();
      resources.clear();
    },
  };
}

function environment(t) {
  const oldWindow = globalThis.window,
    oldBitmap = globalThis.createImageBitmap,
    bitmaps = [];
  globalThis.window = { addEventListener() {} };
  globalThis.createImageBitmap = async (_blob, decodeOptions) => {
    const bitmap = {
      width: 1024,
      height: 1024,
      decodeOptions,
      closed: 0,
      close() {
        this.closed++;
      },
    };
    bitmaps.push(bitmap);
    return bitmap;
  };
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    blob: async () => ({}),
  }));
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.createImageBitmap = oldBitmap;
  });
  return bitmaps;
}

function apply(ownership, region = "bermuda", options) {
  const material = new T.MeshStandardMaterial({
    color: 0x667788,
    vertexColors: true,
    roughness: 0.94,
  });
  ownership.keep(material);
  addSeabedSurface(material, ownership.keep, region, options);
  return material;
}

test("seabed materials share two downloads within one map and isolate another map", async (t) => {
  const bitmaps = environment(t),
    first = owner(),
    second = owner(),
    requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return { ok: true, blob: async () => ({}) };
  });
  const a = apply(first),
    b = apply(first, "mariana"),
    c = apply(second),
    [aa, bb, cc] = [a, b, c].map((m) => m.userData.seabedSurface);
  t.after(() => {
    first.dispose();
    second.dispose();
  });
  assert.equal(aa.prepare, bb.prepare);
  assert.equal(aa.slots, bb.slots);
  assert.notEqual(aa.prepare, cc.prepare);
  assert.notEqual(aa.slots, cc.slots);
  assert.deepEqual(await Promise.all([aa.prepare(), cc.prepare()]), [
    true,
    true,
  ]);
  assert.equal(requests.length, 4);
  assert.equal(bitmaps.length, 4);
  assert.equal(new Set(aa.slots.map((slot) => slot.value)).size, 2);
  assert.notEqual(aa.slots[0].value, cc.slots[0].value);
  const released = aa.slots.map(({ value }) => {
    const count = { value: 0 };
    value.addEventListener("dispose", () => count.value++);
    return count;
  });
  first.dispose();
  first.dispose();
  assert.ok(released.every((count) => count.value === 1));
  assert.ok(bitmaps.slice(0, 2).every((bitmap) => bitmap.closed === 1));
  assert.equal(await cc.prepare(), true);
  assert.ok(cc.slots.every((slot) => slot.value.image.closed === 0));
  second.dispose();
  assert.ok(bitmaps.every((bitmap) => bitmap.closed === 1));
});

test("loaded seabed samplers filter repeating color and height without turning the floor transparent", async (t) => {
  environment(t);
  const ownership = owner(),
    material = apply(ownership),
    surface = material.userData.seabedSurface,
    oldColor = material.color.clone(),
    oldOpacity = material.opacity;
  t.after(() => ownership.dispose());
  assert.equal(await surface.prepare(), true);
  for (const { value: texture } of surface.slots) {
    assert.equal(texture.colorSpace, T.SRGBColorSpace);
    assert.equal(texture.wrapS, T.RepeatWrapping);
    assert.equal(texture.wrapT, T.RepeatWrapping);
    assert.equal(texture.minFilter, T.LinearMipmapLinearFilter);
    assert.equal(texture.magFilter, T.LinearFilter);
    assert.equal(texture.generateMipmaps, true);
    assert.ok(texture.anisotropy >= 4 && texture.anisotropy <= 8);
    assert.equal(texture.image.width, 1024);
    assert.equal(texture.image.height, 1024);
    assert.deepEqual(texture.image.decodeOptions, {
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
    });
  }
  assert.deepEqual(material.color, oldColor);
  assert.equal(material.opacity, oldOpacity);
  assert.equal(material.transparent, false);
  assert.equal(material.alphaMap, null);
  assert.equal(material.alphaTest, 0);
  assert.equal(material.depthWrite, true);
});

test("failed rock loading retains the sediment and retries only its missing sampler", async (t) => {
  environment(t);
  const ownership = owner(),
    requests = [];
  let failRock = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    if (failRock && String(url).includes("seabed_basalt"))
      throw new Error("Offline");
    return { ok: true, blob: async () => ({}) };
  });
  const material = apply(ownership),
    surface = material.userData.seabedSurface,
    fallbacks = surface.slots.map((slot) => slot.value);
  t.after(() => ownership.dispose());
  assert.equal(await surface.prepare(), false);
  assert.notEqual(surface.slots[0].value, fallbacks[0]);
  assert.equal(surface.slots[1].value, fallbacks[1]);
  assert.deepEqual([...fallbacks[1].image.data], [128, 128, 128, 128]);
  assert.equal(material.color.getHex(), 0x667788);
  assert.equal(material.transparent, false);
  const sediment = surface.slots[0].value;
  failRock = false;
  assert.equal(await surface.prepare({ retry: true }), true);
  assert.equal(surface.slots[0].value, sediment);
  assert.notEqual(surface.slots[1].value, fallbacks[1]);
  assert.equal(requests.filter((url) => url.includes("seabed_silt")).length, 1);
  assert.equal(
    requests.filter((url) => url.includes("seabed_basalt")).length,
    3,
  );
});

test("regional material families load their own two images without borrowing another palette", async (t) => {
  environment(t);
  const ownership = owner(),
    requests = [];
  t.after(() => ownership.dispose());
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return { ok: true, blob: async () => ({}) };
  });
  const warm = apply(ownership, "atlantis").userData.seabedSurface;
  const cold = apply(ownership, "bermuda").userData.seabedSurface;
  await Promise.all([warm.prepare(), cold.prepare()]);
  assert.notEqual(warm.slots, cold.slots);
  assert.deepEqual(
    requests.map((url) => url.match(/seabed_(\w+)_color_height/)[1]).sort(),
    ["basalt", "carbonate", "limestone", "silt"],
  );
  assert.equal(warm.slots.length, 2);
  assert.equal(cold.slots.length, 2);
});

test("disposing a floor during bitmap decoding closes late images without replacing dead samplers", async (t) => {
  environment(t);
  const ownership = owner(),
    finish = [],
    images = [];
  globalThis.createImageBitmap = () =>
    new Promise((resolve) => {
      const image = {
        closed: 0,
        close() {
          this.closed++;
        },
      };
      images.push(image);
      finish.push(() => resolve(image));
    });
  const material = apply(ownership),
    surface = material.userData.seabedSurface,
    fallbacks = surface.slots.map((slot) => slot.value),
    task = surface.prepare();
  t.after(() => ownership.dispose());
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finish.length, 2);
  ownership.dispose();
  finish.forEach((resolve) => resolve());
  assert.equal(await task, false);
  assert.deepEqual(
    surface.slots.map((slot) => slot.value),
    fallbacks,
  );
  assert.ok(images.every((image) => image.closed === 1));
  assert.equal(await surface.prepare({ retry: true }), false);
});

test("all seven floor presets expose shared surface symbols to subsequent regional shader layers", async (t) => {
  environment(t);
  const ownership = owner(),
    time = { value: 12.5 },
    names = new Set();
  t.after(() => ownership.dispose());
  for (const region of [
    "hawaii",
    "atlantis",
    "bermuda",
    "mariana",
    "europa",
    "penglai",
    "odyssey",
  ]) {
    const material = apply(ownership, region, { time }),
      surface = material.userData.seabedSurface,
      before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      // 区域层在基础材质之后加入，继续使用旧版兼容的坐标、噪声和高度变量。
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "relief+=.001*detailNoise(vSurfaceDetail*.1);\n#include <normal_fragment_begin>",
      );
    };
    const shader = {
      uniforms: T.UniformsUtils.clone(T.ShaderLib.standard.uniforms),
      vertexShader: T.ShaderLib.standard.vertexShader,
      fragmentShader: T.ShaderLib.standard.fragmentShader,
    };
    material.onBeforeCompile(shader);
    names.add(material.customProgramCacheKey());
    assert.equal(shader.uniforms.seabedSand, surface.slots[0]);
    assert.equal(shader.uniforms.seabedRock, surface.slots[1]);
    assert.equal(shader.uniforms.seabedTime, time);
    assert.equal(
      shader.fragmentShader.match(/float detailNoise\(/g)?.length,
      1,
    );
    assert.equal(shader.fragmentShader.match(/float relief=/g)?.length, 1);
    assert.ok(
      shader.fragmentShader.indexOf("float relief=") <
        shader.fragmentShader.indexOf("relief+=.001"),
    );
    assert.ok(shader.vertexShader.includes("inverseTransformDirection"));
    assert.ok(shader.fragmentShader.includes("texture2D(atlas,p.xz)"));
    assert.ok(!/\b(?:undefined|NaN|Infinity)\b/.test(shader.fragmentShader));
  }
  assert.equal(names.size, 7);
  assert.equal(await apply(ownership).userData.seabedSurface.prepare(), true);
  assert.throws(() => apply(ownership, "amazon"), /Unknown seabed region/);
});
