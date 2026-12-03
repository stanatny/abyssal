import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { createPenglaiSkyIslands } from "../src/penglai_sky_islands.js";
import { createPenglaiGroundMaterials } from "../src/penglai_ground_materials.js";
import { constructionScope } from "../src/scene_preparation.js";

const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

// 固定于表面改动前的真实字节；不以重写几何公式充当独立基线。
function geometryDigest(root) {
  const hash = createHash("sha256");
  root.traverse((node) => {
    if (!node.isMesh) return;
    hash.update(node.name);
    for (const key of Object.keys(node.geometry.attributes).sort()) {
      const array = node.geometry.attributes[key].array;
      hash.update(key);
      hash.update(array.constructor.name);
      hash.update(
        new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      );
    }
    if (node.geometry.index) {
      const array = node.geometry.index.array;
      hash.update(array.constructor.name);
      hash.update(
        new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      );
    }
    for (const transform of [node.position, node.quaternion, node.scale])
      hash.update(JSON.stringify(transform.toArray()));
  });
  return hash.digest("hex");
}

function environment(t, { decode } = {}) {
  const previousWindow = globalThis.window;
  const previousBitmap = globalThis.createImageBitmap;
  const requests = [],
    bitmaps = [];
  globalThis.window = { addEventListener() {} };
  globalThis.createImageBitmap = async () => {
    if (decode) return decode();
    const bitmap = {
      width: 1024,
      height: 1024,
      closes: 0,
      close() {
        this.closes++;
      },
    };
    bitmaps.push(bitmap);
    return bitmap;
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return { ok: true, blob: async () => ({}) };
  });
  t.after(() => {
    globalThis.window = previousWindow;
    globalThis.createImageBitmap = previousBitmap;
  });
  return { requests, bitmaps };
}

function islandMaterial(sky) {
  return sky.root.getObjectByName("floating_island_0").material;
}

function compileContract(material) {
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader, null);
  return shader;
}

test("sky surface preparation preserves every original mesh byte, transform, contact and tree anchor", () => {
  const colliders = [],
    sky = createPenglaiSkyIslands(new THREE.Group(), colliders);
  try {
    assert.equal(
      geometryDigest(sky.root),
      "2b113c3fb02b967b0facf293e95ff97ba296ca0e984eca04bb42417993cb8ae9",
    );
    assert.equal(
      digest(colliders),
      "1286198c29c485185921ab46f18666a443c49617ed4faeadaef88c750e706ffb",
    );
    assert.equal(
      digest(sky.treeAnchors),
      "d08e934603fbd2e340d966c558370f5d32f29163a39d4fb5c50aca1e89b33263",
    );
    assert.equal(colliders.length, 24);
    assert.equal(sky.treeAnchors.length, 30);
    assert.equal(typeof sky.root.userData.prepareMaterials, "function");
    const material = islandMaterial(sky),
      shader = compileContract(material);
    assert.equal(material.type, "MeshStandardMaterial");
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    assert.equal(material.side, THREE.FrontSide);
    assert.equal(material.userData.penglaiGroundSurface, "terrain");
    assert.ok(shader.uniforms.penglaiRock.value.isDataTexture);
    assert.ok(shader.uniforms.penglaiGrass.value.isDataTexture);
    assert.match(shader.fragmentShader, /pgGrowth/);
    assert.match(shader.fragmentShader, /mix\(pgCliff,pgMeadow,pgGrowth\)/);
    assert.doesNotMatch(shader.vertexShader, /transformed\.[xyz]\s*[-+*]?=/);
  } finally {
    sky.dispose();
  }
});

test("ground texture URL overrides are optional and leave the existing main-terrain defaults intact", async (t) => {
  const { requests, bitmaps } = environment(t),
    owned = new Set(),
    keep = (r) => (owned.add(r), r),
    normal = createPenglaiGroundMaterials(keep),
    override = createPenglaiGroundMaterials(keep, {
      rock: new URL("https://example.invalid/sky-rock.webp"),
      grass: "https://example.invalid/sky-meadow.webp",
    });
  try {
    assert.deepEqual(
      await Promise.all([normal.prepare(), override.prepare()]),
      [true, true],
    );
    assert.deepEqual(
      requests.map((url) => new URL(url).pathname).sort(),
      [
        "/sky-meadow.webp",
        "/sky-rock.webp",
        new URL("../src/assets/textures/penglai_grass.webp", import.meta.url)
          .pathname,
        new URL("../src/assets/textures/penglai_rock.webp", import.meta.url)
          .pathname,
      ].sort(),
    );
    for (const slot of [
      normal.rock,
      normal.grass,
      override.rock,
      override.grass,
    ]) {
      assert.equal(slot.value.colorSpace, THREE.SRGBColorSpace);
      assert.equal(slot.value.wrapS, THREE.RepeatWrapping);
      assert.equal(slot.value.wrapT, THREE.RepeatWrapping);
      assert.equal(slot.value.anisotropy, 4);
      assert.equal(slot.value.image.width, 1024);
    }
  } finally {
    owned.forEach((r) => r.dispose());
  }
  assert.ok(bitmaps.every((bitmap) => bitmap.closes === 1));
});

test("all six islands share one independent sky kit, whose loaded and fallback resources retire once through both owners", async (t) => {
  const { requests, bitmaps } = environment(t),
    parent = new THREE.Group(),
    scope = constructionScope(parent),
    sky = scope.own(createPenglaiSkyIslands(parent, [])),
    material = islandMaterial(sky),
    shader = compileContract(material),
    fallback = [
      shader.uniforms.penglaiRock.value,
      shader.uniforms.penglaiGrass.value,
    ],
    resources = new Set(fallback),
    disposed = new Map();
  sky.root.traverse((node) => {
    if (!node.isMesh) return;
    resources.add(node.geometry);
    resources.add(node.material);
    if (node.name.startsWith("floating_island_"))
      assert.equal(node.material, material);
  });
  const before = geometryDigest(sky.root);
  assert.equal(await sky.root.userData.prepareMaterials(), true);
  assert.equal(requests.length, 2);
  assert.ok(requests.some((url) => url.endsWith("penglai_sky_rock_hf.webp")));
  assert.ok(requests.some((url) => url.endsWith("penglai_sky_meadow_hf.webp")));
  resources.add(shader.uniforms.penglaiRock.value);
  resources.add(shader.uniforms.penglaiGrass.value);
  for (const resource of resources) {
    disposed.set(resource, 0);
    resource.addEventListener("dispose", () =>
      disposed.set(resource, disposed.get(resource) + 1),
    );
  }
  assert.equal(geometryDigest(sky.root), before);
  sky.dispose();
  scope.close();
  sky.dispose();
  assert.equal(parent.children.length, 0);
  assert.equal(sky.root.children.length, 0);
  assert.ok([...disposed.values()].every((count) => count === 1));
  assert.ok(bitmaps.every((bitmap) => bitmap.closes === 1));
  assert.equal(await sky.root.userData.prepareMaterials(), false);
});

test("cancelling island construction closes late decodes without installing textures on disposed surfaces", async (t) => {
  const pending = [],
    closed = [];
  environment(t, {
    decode: () =>
      new Promise((resolve) => {
        const item = { width: 1024, height: 1024, closes: 0 };
        item.close = () => item.closes++;
        closed.push(item);
        pending.push(() => resolve(item));
      }),
  });
  const parent = new THREE.Group(),
    scope = constructionScope(parent),
    sky = scope.own(createPenglaiSkyIslands(parent, [])),
    shader = compileContract(islandMaterial(sky)),
    rock = shader.uniforms.penglaiRock.value,
    grass = shader.uniforms.penglaiGrass.value;
  const task = sky.root.userData.prepareMaterials();
  await new Promise(setImmediate);
  assert.equal(pending.length, 2);
  scope.close();
  sky.dispose();
  pending.forEach((finish) => finish());
  assert.equal(await task, false);
  assert.equal(await sky.root.userData.prepareMaterials(), false);
  assert.equal(shader.uniforms.penglaiRock.value, rock);
  assert.equal(shader.uniforms.penglaiGrass.value, grass);
  assert.ok(closed.every((bitmap) => bitmap.closes === 1));
  assert.equal(parent.children.length, 0);
});

test("a failed sky texture keeps opaque colored fallback and retries through ordinary scene preparation", async (t) => {
  environment(t);
  let failRock = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("penglai_sky_rock_hf.webp") && failRock)
      return { ok: false };
    return { ok: true, blob: async () => ({}) };
  });
  const sky = createPenglaiSkyIslands(new THREE.Group(), []),
    material = islandMaterial(sky),
    shader = compileContract(material);
  try {
    assert.equal(await sky.root.userData.prepareMaterials(), false);
    assert.ok(shader.uniforms.penglaiRock.value.isDataTexture);
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    failRock = false;
    assert.equal(
      await sky.root.userData.prepareMaterials({ retry: true }),
      true,
    );
    assert.equal(shader.uniforms.penglaiRock.value.isDataTexture, undefined);
    assert.equal(shader.uniforms.penglaiRock.value.image.width, 1024);
  } finally {
    sky.dispose();
  }
});
