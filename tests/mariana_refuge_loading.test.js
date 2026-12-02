import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createMarianaRefuge } from "../src/mariana_refuge.js";

const events = {};
const tick = () => new Promise((resolve) => setImmediate(resolve));
function environment(t, fetcher) {
  const previous = [globalThis.window, globalThis.createImageBitmap];
  globalThis.window = {
    addEventListener(name, callback) {
      events[name] = callback;
    },
  };
  const bitmaps = [];
  globalThis.createImageBitmap = async () => {
    const bitmap = {
      closed: 0,
      close() {
        this.closed++;
      },
    };
    bitmaps.push(bitmap);
    return bitmap;
  };
  t.mock.method(globalThis, "fetch", fetcher);
  t.after(() => {
    [globalThis.window, globalThis.createImageBitmap] = previous;
  });
  return bitmaps;
}
function fixture(t) {
  const owned = new Set(),
    f = createMarianaRefuge(new THREE.Group(), {
      keep: (r) => (owned.add(r), r),
      heightAt: () => -2770,
    });
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const r of owned) r.dispose();
  };
  t.after(dispose);
  return { ...f, dispose, materials: f.root.userData.treasureMaterials };
}
async function settled(f, state) {
  for (let i = 0; i < 35; i++) {
    if (f.materials.every((p) => p.state === state)) return;
    await tick();
  }
  assert.deepEqual(
    f.materials.map((p) => p.state),
    [state, state],
  );
}
const response = () => ({ ok: true, blob: async () => ({}) });
test("Shallow entry defers the flag, coin bed, chest lining and HF chest paint; the final approach prepares all four once", async (t) => {
  const urls = [];
  environment(t, async (u) => (urls.push(String(u)), response()));
  const f = fixture(t);
  f.update(0, { y: -1799 });
  await tick();
  assert.equal(f.root.visible, false);
  assert.deepEqual(urls, []);
  f.update(1, { y: -1800 });
  assert.equal(f.root.visible, false);
  await settled(f, "ready");
  assert.equal(urls.length, 4);
  for (const key of ["mariana_ensign", "mariana_doubloons", "quest_chest"])
    assert.ok(urls.some((x) => x.includes(key)));
  for (const y of [-2500, -100, -2650]) f.update(2, { y });
  assert.equal(f.root.visible, true);
  assert.equal(urls.length, 4);
});
test("Direct deep arrival displays the complete cache during failure and recovers on reconnect", async (t) => {
  let online = false;
  environment(t, async () => {
    if (!online) throw Error("offline");
    return response();
  });
  const f = fixture(t);
  f.update(1, { y: -2740 });
  await settled(f, "error");
  const flag = f.root.getObjectByName("torn_pirate_flag"),
    bank = f.root.getObjectByName("doubloon_bank_0");
  assert.ok(
    f.root.visible && flag.isMesh && bank.isMesh && f.colliders.length > 4,
  );
  assert.equal(flag.material.map, null);
  online = true;
  events.online();
  await settled(f, "ready");
  assert.ok(flag.material.map && bank.material.map);
});
test("Switch away aborts all four pending images and future updates cannot restart them", async (t) => {
  let count = 0,
    aborted = 0;
  environment(
    t,
    (_u, { signal }) =>
      new Promise((_r, reject) => {
        count++;
        signal.addEventListener("abort", () => {
          aborted++;
          reject(Error("abort"));
        });
      }),
  );
  const f = fixture(t);
  f.update(0, { y: -2000 });
  await tick();
  f.dispose();
  await tick();
  f.update(1, { y: -2650 });
  events.online();
  await tick();
  assert.equal(count, 4);
  assert.equal(aborted, 4);
  await settled(f, "disposed");
});
test("Owners share the HF chest until last release; each owner's flag and coin paint close separately", async (t) => {
  const bitmaps = environment(t, async () => response());
  const a = fixture(t),
    b = fixture(t);
  a.update(0, { y: -2000 });
  await settled(a, "ready");
  b.update(1, { y: -2500 });
  await settled(b, "ready");
  assert.equal(bitmaps.length, 7);
  a.dispose();
  assert.equal(bitmaps.filter((b) => b.closed === 1).length, 3);
  b.dispose();
  assert.ok(bitmaps.every((b) => b.closed === 1));
});
