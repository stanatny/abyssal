import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createOdysseyOcean } from "../src/odyssey_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { ODYSSEY_BOSS_INSTANCES } from "../src/odyssey_lords.js";
import { POLYPHEMUS_COMBAT } from "../src/polyphemus_combat.js";
import { createPlayer } from "../src/simulation.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";

// 仅替换文字贴图；领主、转向、飞石、谜题实体和视线采用正式实现。
function fixture(t) {
  const noop = () => {};
  const context = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (object, key) => object[key] ?? noop },
  );
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new THREE.Scene();
  const ocean = createOdysseyOcean(scene);
  const blocked = (from, to, radius = 0) =>
    castIndexedSegment(from, to, {
      staticColliders: ocean.colliders,
      dynamicColliders: [
        ...(ocean.barriers || []),
        ...(ocean.dynamicContacts?.(from, to, { radius }) || []),
      ],
      radius,
    }) !== null;
  const encounters = createEncounters(scene, {
    seabedHeight: ocean.heightAt,
    groundHeightAt: ocean.contactHeightAt ?? ocean.heightAt,
    navigationBlocked: blocked,
    audio: { bitten: noop, biteLord: noop, bossAttack: noop },
    notify: noop,
    onDamage: noop,
    onBite: noop,
  });
  t.after(() => {
    encounters.dispose();
    ocean.dispose();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  return { ocean, encounters, blocked };
}

function observe(f, target, duration = 16) {
  f.encounters.reset(
    ODYSSEY_BOSS_INSTANCES.map((instance) => instance.kind),
    {},
    ODYSSEY_BOSS_INSTANCES,
  );
  const player = createPlayer();
  player.invulnerable = 999;
  const forward = new THREE.Vector3(0, 0, -1);
  const phases = new Map(
    f.encounters.bosses
      .filter((boss) => boss.enabled)
      .map((boss) => [boss.id, new Set()]),
  );
  assert.ok(
    target.y >=
      (f.ocean.contactHeightAt ?? f.ocean.heightAt)(target.x, target.z) + 6,
    "the observed route point is legal open water",
  );
  for (let frame = 0; frame < duration * 30; frame++) {
    f.encounters.update(1 / 30, frame / 30, player, target, forward, {
      blockedBetween: f.blocked,
      movementStart: target,
    });
    for (const boss of f.encounters.bosses.filter((entry) => entry.enabled))
      phases.get(boss.id).add(boss.state.phase);
  }
  return phases;
}

test("the western cliff guardian leaves the actual return current, its adult-width edge and the deep connector free of combat", (t) => {
  const f = fixture(t);
  for (const point of [
    [-260, -130, -950],
    [-274, -130, -950],
    [-260, -144, -950],
    [-80, -430, -1100],
  ]) {
    const phases = observe(f, new THREE.Vector3(...point));
    const giant = phases.get("odyssey_polyphemus");
    assert.ok(
      !giant.has("windup") && !giant.has("attack"),
      `a transit stop at ${point.join(",")} must not start the giant's attack: ${[...giant]}`,
    );
  }
});

test("entering the real crab arena no longer also starts the western giant", (t) => {
  const f = fixture(t);
  const phases = observe(f, new THREE.Vector3(90, -360, -840), 20);
  const crab = phases.get("odyssey_karkinos");
  const giant = phases.get("odyssey_polyphemus");
  assert.ok(crab.has("attack") && crab.has("recover"));
  assert.ok(!giant.has("windup") && !giant.has("attack"));
});

test("the cliff guardian retains its real long-range stone attack along the western water corridor", (t) => {
  const f = fixture(t);
  const site = ODYSSEY_BOSS_INSTANCES.find(
    (instance) => instance.kind === "polyphemus",
  );
  const target = new THREE.Vector3(
    site.home[0],
    site.home[1],
    site.home[2] - 560,
  );
  const phases = observe(f, target, 20).get("odyssey_polyphemus");
  assert.equal(POLYPHEMUS_COMBAT.engageRange, 600);
  assert.equal(POLYPHEMUS_COMBAT.projectileSpeed, 240);
  assert.ok(
    phases.has("windup") && phases.has("attack") && phases.has("recover"),
  );
});
