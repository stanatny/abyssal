import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { decodePackedArray } from "../src/packed_array.js";
import { acquireSeabedCoverHF } from "../src/seabed_cover_hf_asset.js";
import sponge from "../src/assets/models/seabed_cover_hf_sponge.json" with { type: "json" };
import fan from "../src/assets/models/seabed_cover_hf_fan.json" with { type: "json" };
import siphon from "../src/assets/models/seabed_cover_hf_siphon.json" with { type: "json" };
import stone from "../src/assets/models/seabed_cover_hf_stone.json" with { type: "json" };

const definitions = { sponge, fan, siphon, stone };
function owner() {
  const resources = new Set();
  return {
    keep(resource) {
      resources.add(resource);
      return resource;
    },
    dispose() {
      for (const r of resources) r.dispose();
      resources.clear();
    },
  };
}
function environment(t) {
  const previousWindow = globalThis.window,
    previousBitmap = globalThis.createImageBitmap,
    bitmaps = [],
    requests = [];
  globalThis.window = { addEventListener() {} };
  globalThis.createImageBitmap = async (_blob, options) => {
    const bitmap = {
      width: 1024,
      height: 1024,
      options,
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
  return { bitmaps, requests };
}
function later() {
  return new Promise((resolve) => setImmediate(resolve));
}

test("all four actual HF prototypes retain independent compact near/far positions, normals, UVs and linear colors", () => {
  for (const [kind, packed] of Object.entries(definitions)) {
    const a = acquireSeabedCoverHF(kind),
      b = acquireSeabedCoverHF(kind),
      before = a.geometry.attributes.position.array.slice();
    try {
      assert.equal(a.geometry, b.geometry);
      assert.equal(a.farGeometry, b.farGeometry);
      assert.notEqual(a.geometry, a.farGeometry);
      assert.notEqual(
        a.geometry.attributes.position.array.buffer,
        a.farGeometry.attributes.position.array.buffer,
      );
      for (const [geometry, far] of [
        [a.geometry, false],
        [a.farGeometry, true],
      ]) {
        const field = (name) =>
            far ? `far${name[0].toUpperCase()}${name.slice(1)}` : name,
          position = geometry.attributes.position,
          normal = geometry.attributes.normal,
          uv = geometry.attributes.uv,
          color = geometry.attributes.color;
        assert.equal(position.count, packed[field("vertices")]);
        assert.equal(geometry.index.count, packed[field("triangles")] * 3);
        assert.ok(position.count > 0 && geometry.index.count > 0);
        assert.deepEqual(
          normal.array,
          decodePackedArray(packed[field("normal")], Int16Array),
        );
        assert.deepEqual(
          uv.array,
          decodePackedArray(packed[field("uv")], Uint16Array),
        );
        assert.deepEqual(
          color.array,
          decodePackedArray(packed[field("color")], Uint8Array),
        );
        assert.equal(normal.normalized, true);
        assert.equal(uv.normalized, true);
        assert.equal(color.normalized, true);
        assert.equal(geometry.attributes.skinIndex, undefined);
        assert.equal(geometry.attributes.skinWeight, undefined);
        for (let i = 0; i < position.count; i++) {
          assert.ok(
            Number.isFinite(
              position.getX(i) + position.getY(i) + position.getZ(i),
            ),
          );
          const length = Math.hypot(
            normal.getX(i),
            normal.getY(i),
            normal.getZ(i),
          );
          assert.ok(
            Math.abs(length - 1) < 0.002,
            `${kind} valid ${far ? "far" : "near"} normal ${i}`,
          );
          assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
          assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
        }
        for (const index of geometry.index.array)
          assert.ok(index < position.count);
        assert.ok(geometry.boundingSphere.radius > 0);
      }
      assert.ok(
        a.farGeometry.attributes.position.count <
          a.geometry.attributes.position.count,
      );
      assert.ok(a.metrics.farTriangles < a.metrics.nearTriangles);
      assert.equal(a.metrics.nearTriangles, a.geometry.index.count / 3);
      assert.equal(a.metrics.farTexture, false);
      assert.equal(a.metrics.sourceReused, true);
      assert.equal(a.metrics.newInference, false);
      assert.ok(a.metrics.bufferBytes > 0 && a.metrics.radius > 0);
      assert.ok(Object.isFrozen(a.metrics));
      assert.deepEqual(a.geometry.attributes.position.array, before);
    } finally {
      a.release();
      b.release();
    }
  }
});

test("different families share one decoded opaque SRGB atlas while materials remain independently owned", async (t) => {
  const { bitmaps, requests } = environment(t),
    a = acquireSeabedCoverHF("sponge"),
    b = acquireSeabedCoverHF("fan"),
    c = acquireSeabedCoverHF("sponge"),
    first = owner(),
    second = owner(),
    m = a.material(first.keep),
    n = b.material(second.keep);
  t.after(() => {
    first.dispose();
    second.dispose();
    a.release();
    b.release();
    c.release();
  });
  assert.equal(a.prepare, b.prepare);
  assert.notEqual(m, n);
  assert.equal(m.vertexColors, true);
  assert.equal(m.map, null);
  assert.equal(m.roughness, 0.9);
  assert.equal(m.transparent, false);
  assert.equal(m.alphaMap, null);
  assert.equal(m.alphaTest, 0);
  assert.equal(m.bumpMap, null);
  assert.equal(m.displacementMap, null);
  assert.deepEqual(await Promise.all([a.prepare(), b.prepare(), c.prepare()]), [
    true,
    true,
    true,
  ]);
  assert.equal(requests.length, 1);
  assert.equal(bitmaps.length, 1);
  assert.ok(requests[0].endsWith("seabed_cover_hf_color.webp"));
  assert.equal(
    bitmaps[0].options,
    undefined,
    "Ordinary opaque albedo uses the default bitmap path",
  );
  assert.equal(m.map, n.map);
  assert.equal(m.vertexColors, false);
  assert.equal(n.vertexColors, false);
  assert.equal(m.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(m.map.flipY, false);
  assert.equal(m.map.wrapS, THREE.ClampToEdgeWrapping);
  assert.equal(m.map.wrapT, THREE.ClampToEdgeWrapping);
  assert.equal(m.map.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(m.map.magFilter, THREE.LinearFilter);
  assert.equal(m.userData.texturesReady, true);
  const texture = m.map;
  let textureDisposals = 0,
    materialDisposals = 0;
  texture.addEventListener("dispose", () => textureDisposals++);
  m.addEventListener("dispose", () => materialDisposals++);
  first.dispose();
  first.dispose();
  assert.equal(materialDisposals, 1);
  assert.equal(textureDisposals, 0);
  a.release();
  a.release();
  assert.equal(textureDisposals, 0);
  b.release();
  assert.equal(textureDisposals, 0);
  c.release();
  c.release();
  assert.equal(textureDisposals, 1);
  assert.equal(bitmaps[0].closes, 1);
  assert.equal(await a.prepare({ retry: true }), false);
});

test("far materials always use baked linear source colors and never subscribe to the near atlas", async (t) => {
  environment(t);
  const a = acquireSeabedCoverHF("fan"),
    ownership = owner(),
    far = a.material(ownership.keep, { far: true }),
    near = a.material(ownership.keep);
  t.after(() => {
    ownership.dispose();
    a.release();
  });
  assert.equal(far.map, null);
  assert.equal(far.vertexColors, true);
  assert.equal(far.userData.texturesReady, true);
  assert.equal(far.userData.seabedCoverHF.tier, "far");
  assert.equal(await a.prepare(), true);
  assert.ok(near.map);
  assert.equal(near.vertexColors, false);
  assert.equal(far.map, null);
  assert.equal(far.vertexColors, true);
  const late = a.material(ownership.keep, { far: true });
  assert.equal(late.map, null);
  assert.equal(late.vertexColors, true);
  assert.equal(late.userData.texturesReady, true);
});

test("disposing a scene material during decoding removes its subscription without releasing another scene", async (t) => {
  const { bitmaps } = environment(t),
    a = acquireSeabedCoverHF("siphon"),
    ownership = owner(),
    alive = a.material(ownership.keep),
    gone = a.material(ownership.keep);
  let finish;
  globalThis.createImageBitmap = () =>
    new Promise((resolve) => {
      const bitmap = {
        width: 1024,
        height: 1024,
        closes: 0,
        close() {
          this.closes++;
        },
      };
      bitmaps.push(bitmap);
      finish = () => resolve(bitmap);
    });
  t.after(() => {
    ownership.dispose();
    a.release();
  });
  const pending = a.prepare();
  await later();
  assert.equal(typeof finish, "function");
  gone.dispose();
  const disposedVersion = gone.version;
  finish();
  assert.equal(await pending, true);
  assert.ok(alive.map);
  assert.equal(gone.map, null);
  assert.equal(gone.vertexColors, true);
  assert.equal(gone.userData.texturesReady, false);
  assert.equal(gone.version, disposedVersion);
  const late = a.material(ownership.keep);
  assert.equal(late.map, alive.map);
  assert.equal(late.vertexColors, false);
  assert.equal(late.userData.texturesReady, true);
});

test("last global release disposes shared geometries once and closes a late bitmap without reviving dead materials", async (t) => {
  environment(t);
  const a = acquireSeabedCoverHF("sponge"),
    b = acquireSeabedCoverHF("stone"),
    ownership = owner(),
    material = a.material(ownership.keep),
    geometries = [a.geometry, a.farGeometry, b.geometry, b.farGeometry],
    counts = new Map();
  for (const g of geometries)
    g.addEventListener("dispose", () =>
      counts.set(g, (counts.get(g) || 0) + 1),
    );
  let finish,
    closes = 0,
    aborted = 0,
    materialDisposals = 0;
  t.after(() => {
    a.release();
    b.release();
    ownership.dispose();
    finish?.();
  });
  material.addEventListener("dispose", () => materialDisposals++);
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
    signal.addEventListener("abort", () => aborted++);
    return { ok: true, blob: async () => ({}) };
  });
  globalThis.createImageBitmap = () =>
    new Promise((resolve) => {
      finish = () =>
        resolve({
          close() {
            closes++;
          },
        });
    });
  const pending = a.prepare();
  await later();
  a.release();
  a.release();
  assert.equal(counts.size, 0);
  b.release();
  b.release();
  assert.equal(counts.size, 4);
  assert.ok([...counts.values()].every((n) => n === 1));
  assert.equal(
    materialDisposals,
    0,
    "Asset release does not dispose a map-owned material",
  );
  assert.equal(aborted, 1);
  finish();
  assert.equal(await pending, false);
  assert.equal(closes, 1);
  assert.equal(material.map, null);
  assert.equal(await b.prepare({ retry: true }), false);
  assert.throws(() => a.material(ownership.keep), /Released/);
  ownership.dispose();
  assert.equal(materialDisposals, 1);
});

test("load failure retains source-color fallback and a shared retry fetches only the missing atlas", async (t) => {
  const { bitmaps } = environment(t),
    a = acquireSeabedCoverHF("sponge"),
    b = acquireSeabedCoverHF("fan"),
    ownership = owner(),
    near = a.material(ownership.keep),
    far = b.material(ownership.keep, { far: true });
  let failing = true,
    requests = 0;
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    if (failing) throw Error("offline");
    return { ok: true, blob: async () => ({}) };
  });
  t.after(() => {
    ownership.dispose();
    a.release();
    b.release();
  });
  assert.equal(await a.prepare(), false);
  assert.equal(requests, 2);
  assert.equal(near.map, null);
  assert.equal(near.vertexColors, true);
  assert.equal(far.userData.texturesReady, true);
  assert.equal(await b.prepare(), false);
  assert.equal(requests, 2);
  failing = false;
  assert.equal(await b.prepare({ retry: true }), true);
  assert.equal(requests, 3);
  assert.equal(bitmaps.length, 1);
  assert.ok(near.map);
  assert.equal(near.vertexColors, false);
  assert.equal(far.map, null);
  assert.equal(far.vertexColors, true);
  assert.equal(await a.prepare(), true);
  assert.equal(requests, 3);
});

test("released global caches are rebuilt cleanly without borrowing a closed atlas or decoded buffers", async (t) => {
  const { bitmaps, requests } = environment(t),
    ownership = owner(),
    a = acquireSeabedCoverHF("stone"),
    oldGeometry = a.geometry,
    first = a.material(ownership.keep);
  t.after(() => {
    a.release();
    ownership.dispose();
  });
  assert.equal(await a.prepare(), true);
  const oldTexture = first.map;
  a.release();
  ownership.dispose();
  const b = acquireSeabedCoverHF("stone"),
    second = b.material(ownership.keep);
  t.after(() => {
    ownership.dispose();
    b.release();
  });
  assert.notEqual(b.geometry, oldGeometry);
  assert.equal(second.map, null);
  assert.equal(second.vertexColors, true);
  assert.equal(await b.prepare(), true);
  assert.notEqual(second.map, oldTexture);
  assert.equal(requests.length, 2);
  assert.equal(bitmaps[0].closes, 1);
  assert.equal(bitmaps[1].closes, 0);
});
