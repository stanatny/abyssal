import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAtlantisWeatheringRegistry } from "../src/atlantis_weathering.js";

function fixture() {
  let specification,
    disposed = 0;
  const registry = createAtlantisWeatheringRegistry((spec) => {
    specification = spec;
    const prepare = async () => {
      specification[0].apply(texture);
      return true;
    };
    prepare.dispose = () => disposed++;
    return prepare;
  });
  const texture = new THREE.Texture();
  return {
    registry,
    texture,
    complete: () => specification[0].apply(texture),
    disposed: () => disposed,
  };
}

test("同图所有静态石材共用纹理，保留原HF色图与不透明设置", async () => {
  const f = fixture();
  const albedo = new THREE.Texture();
  const a = new THREE.MeshStandardMaterial({ map: albedo });
  const b = new THREE.MeshStandardMaterial({ map: albedo });
  f.registry.apply(a);
  f.registry.apply(b);
  f.registry.apply(a);
  assert.equal(f.registry.subscriberCount, 2);
  assert.equal(await f.registry.prepare(), true);
  const shaders = [a, b].map((m) => {
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    m.onBeforeCompile(shader);
    return shader;
  });
  assert.equal(
    shaders[0].uniforms.atlWeatherMap,
    shaders[1].uniforms.atlWeatherMap,
  );
  assert.equal(shaders[0].uniforms.atlWeatherMap.value, f.texture);
  assert.equal(f.texture.wrapS, THREE.MirroredRepeatWrapping);
  assert.equal(f.texture.wrapT, THREE.MirroredRepeatWrapping);
  for (const m of [a, b]) {
    assert.equal(m.map, albedo);
    assert.equal(m.transparent, false);
    assert.equal(m.depthWrite, true);
    assert.equal(m.opacity, 1);
  }
  a.dispose();
  a.dispose();
  assert.equal(f.registry.subscriberCount, 1);
  b.dispose();
  assert.equal(f.registry.subscriberCount, 0);
  assert.equal(f.disposed(), 0, "一个构件退场不能销毁仍共享的跨图纹理");
  f.registry.dispose();
  assert.equal(f.disposed(), 1);
  assert.equal(shaders[0].uniforms.atlWeatherMap.value, null);
  assert.equal(shaders[0].uniforms.atlWeatherReady.value, 0);
});

test("原有距离/雾shader钩子与key保留，风化层不写顶点或原UV", () => {
  const f = fixture();
  const m = new THREE.MeshStandardMaterial();
  let called = 0;
  m.onBeforeCompile = (s) => {
    called++;
    s.uniforms.existing = { value: 7 };
  };
  m.customProgramCacheKey = () => "original_fog_distance_key";
  f.registry.apply(m);
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  m.onBeforeCompile(shader);
  assert.equal(called, 1);
  assert.equal(shader.uniforms.existing.value, 7);
  assert.match(m.customProgramCacheKey(), /^original_fog_distance_key_/);
  assert.ok(shader.vertexShader.includes("#include <begin_vertex>"));
  assert.ok(shader.vertexShader.includes("#include <skinning_vertex>"));
  assert.ok(shader.fragmentShader.includes("#include <map_fragment>"));
  assert.equal(shader.uniforms.atlWeatherReady.value, 0);
  m.dispose();
  assert.equal(f.registry.subscriberCount, 0);
  f.registry.dispose();
});

test("销毁幂等且迟到贴图完成不重新绑定旧uniform", async () => {
  const f = fixture();
  const m = new THREE.MeshStandardMaterial();
  f.registry.apply(m);
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  m.onBeforeCompile(shader);
  f.registry.dispose();
  f.registry.dispose();
  assert.equal(f.disposed(), 1);
  assert.equal(f.registry.subscriberCount, 0);
  f.complete();
  assert.equal(shader.uniforms.atlWeatherReady.value, 0);
  assert.equal(shader.uniforms.atlWeatherMap.value, null);
  assert.equal(await f.registry.prepare(), false);
  m.dispose();
});

test("真实材质队列完成后可等待成功，而不是只通过mock准备器", async () => {
  const saved = {
    window: globalThis.window,
    fetch: globalThis.fetch,
    createImageBitmap: globalThis.createImageBitmap,
  };
  globalThis.window = { addEventListener() {} };
  globalThis.fetch = async () => new Response(new Blob([new Uint8Array([0])]));
  globalThis.createImageBitmap = async () => ({
    width: 2,
    height: 2,
    close() {},
  });
  const registry = createAtlantisWeatheringRegistry();
  const material = new THREE.MeshStandardMaterial();
  registry.apply(material);
  try {
    assert.equal(await registry.prepare(), true);
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.atlWeatherReady.value, 1);
    assert.ok(shader.uniforms.atlWeatherMap.value.isTexture);
  } finally {
    material.dispose();
    registry.dispose();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
