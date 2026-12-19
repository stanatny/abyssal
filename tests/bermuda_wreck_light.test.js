import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createBermudaTitanColossus } from "../src/bermuda_titan_colossus.js";
import { TITAN_MATS } from "../src/bermuda_titan_colossus_sculpt.js";
import { createWreckLight } from "../src/bermuda_wreck_light.js";

test("passing giant fades independently and returns the shared material intact", () => {
  const root = new THREE.Group(),
    shared = new THREE.MeshPhysicalMaterial({ vertexColors: true }),
    mesh = new THREE.Mesh(undefined, shared),
    pass = {
      model: { userData: { hfRig: { mesh } } },
      state: { visibility: 0.6 },
    };
  const resources = new Set(),
    light = createWreckLight(root, pass, (x) => {
      resources.add(x);
      return x;
    });
  const p = new THREE.Vector3(-65, -240, -650);
  const tex = new THREE.Texture();
  shared.map = tex;
  shared.vertexColors = false;
  light.update(1, p, false);
  assert.notEqual(mesh.material, shared);
  assert.equal(mesh.material.opacity, 0.6);
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.passTime.value, 1);
  assert.match(shader.fragmentShader, /outgoingLight\s*\+=passTint/);
  assert.equal(shared.opacity, 1);
  assert.equal(mesh.material.map, tex);
  assert.equal(mesh.material.vertexColors, false);
  assert.equal(root.children[0].visible, true);
  pass.state.visibility = 0;
  light.update(2, p, true, 0.4);
  assert.equal(mesh.material.opacity, 0);
  assert.equal(root.children[0].visible, false);
  light.update(3, new THREE.Vector3(0, 10, 0), false);
  assert.equal(root.children[0].visible, false);
  light.dispose();
  assert.equal(mesh.material, shared);
  assert.equal(root.children.length, 0);
  assert.ok(!resources.has(shared) && !resources.has(tex));
  for (const x of resources) x.dispose();
  tex.dispose();
  shared.dispose();
  mesh.geometry.dispose();
});

test("the swimming colossus keeps its scan shaders and late maps independent of the cave", () => {
  const root = new THREE.Group(),
    actor = createBermudaTitanColossus(root, { width: 1 }),
    mesh = actor.near,
    shared = mesh.material,
    pass = {
      model: { userData: { hfRig: { mesh } } },
      state: { visibility: 0.42 },
    },
    resources = new Set(),
    atlas = new THREE.Texture(),
    grain = new THREE.Texture(),
    p = new THREE.Vector3(-65, -240, -650);
  mesh.renderOrder = 3;
  const light = createWreckLight(root, pass, (r) => {
    resources.add(r);
    return r;
  });
  try {
    const skins = mesh.material;
    assert.notEqual(skins, shared);
    assert.equal(shared.length, 10);
    assert.equal(actor.far.material, shared);
    const used = new Set(mesh.geometry.groups.map((g) => g.materialIndex));
    const { body, head, palatal } = TITAN_MATS;
    shared[body].map = atlas;
    shared[body].roughnessMap = grain;
    shared[palatal].emissiveIntensity = 0.31;
    light.update(4, p, false);
    assert.equal(skins[body].map, atlas);
    assert.equal(skins[body].roughnessMap, grain);
    assert.equal(skins[palatal].emissiveIntensity, 0.31);
    const programs = skins.map((m, i) => {
      if (!used.has(i)) {
        assert.equal(m, shared[i]);
        return null;
      }
      assert.notEqual(m, shared[i]);
      assert.equal(shared[i].opacity, 1);
      assert.equal(m.opacity, 0.42);
      assert.equal(m.transparent, true);
      assert.equal(m.forceSinglePass, true);
      assert.ok(
        m.customProgramCacheKey().startsWith(shared[i].customProgramCacheKey()),
      );
      assert.notEqual(
        m.customProgramCacheKey(),
        shared[i].customProgramCacheKey(),
      );
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
      m.onBeforeCompile(shader);
      assert.equal(shader.uniforms.passTime.value, 4);
      assert.equal(
        shader.fragmentShader.match(/#include <opaque_fragment>/g)?.length,
        1,
      );
      assert.match(shader.fragmentShader, /outgoingLight\s*\+=passTint/);
      return shader;
    });
    assert.match(programs[body].fragmentShader, /readPlate/);
    assert.match(programs[body].fragmentShader, /USE_ROUGHNESSMAP/);
    assert.match(programs[head].fragmentShader, /titanEyeOpen/);
    assert.match(programs[palatal].fragmentShader, /tissueNoise/);
    const version = skins[body].version;
    pass.state.visibility = 0;
    light.update(6, p, true);
    assert.equal(mesh.material, skins);
    assert.equal(skins[body].version, version);
    for (const i of used) {
      assert.equal(skins[i].opacity, 0);
      assert.equal(programs[i].uniforms.passTime.value, 0);
    }
    assert.ok(!resources.has(atlas) && !resources.has(grain));
    assert.ok(shared.every((m) => !resources.has(m)));
  } finally {
    light.dispose();
    assert.equal(mesh.material, shared);
    assert.equal(mesh.renderOrder, 3);
    for (const r of resources) r.dispose();
    actor.dispose();
    atlas.dispose();
    grain.dispose();
  }
});
