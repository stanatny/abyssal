import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createCombatEffects } from "../src/combat_effects.js";
const noop = () => {};
const ctx = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (o, k) => o[k] ?? noop },
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
};
test("lord recovery remains separate from rare food, uses a fixed healing palette and clears on reset/disposal", () => {
  const scene = new T.Scene(),
    fx = createCombatEffects(scene),
    effect = fx.victoryRecovery;
  const origin = new T.Vector3(12, -90, -4),
    player = new T.Vector3(0, -90, 0),
    camera = new T.Vector3(0, -80, 8);
  assert.equal(effect.group.children.length, 12);
  const ids = effect.group.children.map((m) => [
    m.geometry.uuid,
    m.material.uuid,
  ]);
  const resources = new Set();
  effect.group.traverse((m) => {
    if (m.isMesh) {
      resources.add(m.geometry);
      resources.add(m.material);
    }
  });
  const colors = effect.group.children.map((m) => m.material.color.getHex());
  assert.ok(colors.includes(new T.Color("#9df5d2").getHex()));
  assert.equal(fx.blessing.active, false);
  fx.lordRecovery(origin, 25);
  fx.update(0.6, camera, player);
  assert.equal(effect.active, true);
  assert.ok(effect.group.position.equals(player));
  assert.equal(fx.blessing.active, false);
  const pose = effect.group.children.map((m) => [
    m.position.toArray(),
    m.material.opacity,
  ]);
  fx.update(0, camera, player);
  assert.deepEqual(
    effect.group.children.map((m) => [
      m.position.toArray(),
      m.material.opacity,
    ]),
    pose,
  );
  fx.update(2.1, camera, player);
  assert.equal(effect.active, false);
  for (let i = 0; i < 12; i++) {
    fx.lordRecovery(origin, 25);
    fx.reset();
    assert.equal(effect.active, false);
  }
  assert.deepEqual(
    effect.group.children.map((m) => [m.geometry.uuid, m.material.uuid]),
    ids,
  );
  const retired = [];
  for (const r of resources)
    r.addEventListener("dispose", () => retired.push(r));
  fx.dispose();
  assert.equal(retired.length, resources.size);
  assert.equal(scene.children.length, 0);
  assert.equal(effect.emit(origin), false);
});
