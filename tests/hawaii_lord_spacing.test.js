import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEncounters } from "../src/encounters.js";
import { BOSS_SPECIES } from "../src/boss_rules.js";
import { seabedHeight } from "../src/ocean.js";
import {
  oceanCurrentRoutes,
  OCEAN_CURRENT_RULES,
} from "../src/ocean_current_rules.js";
import { createPlayer } from "../src/simulation.js";

const kinds = BOSS_SPECIES.filter(
  (species) => !species.alien && !species.freshwater && !species.mythic,
).map((species) => species.kind);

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
  const previousRandom = Math.random;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  let damageEvents = 0;
  const encounters = createEncounters(new THREE.Scene(), {
    seabedHeight,
    audio: { bitten: noop, biteLord: noop, bossAttack: noop },
    notify: noop,
    onDamage: () => damageEvents++,
    onBite: noop,
  });
  t.after(() => {
    encounters.dispose();
    Math.random = previousRandom;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  return {
    encounters,
    get damageEvents() {
      return damageEvents;
    },
  };
}

function assertSeparated(encounters) {
  const active = encounters.bosses.filter((entry) => entry.enabled);
  assert.equal(active.length, 2, "Hawaii still selects exactly two lords");
  assert.notEqual(active[0].state.species.kind, active[1].state.species.kind);
  const neutralGap =
    active[0].home.distanceTo(active[1].home) -
    active[0].radius -
    active[1].radius;
  assert.ok(
    neutralGap >= 60 - 1e-8,
    `independent encounters need at least 60 m of neutral water, got ${neutralGap}`,
  );
  for (const entry of active) {
    assert.ok(Math.abs(entry.home.x) <= 165 + 1e-8);
    assert.ok(Math.abs(entry.home.x) - entry.radius >= 30 - 1e-8);
  }
  return active;
}

test("Hawaii's real random resets retain two distinct lords and adult neutral space at every placement extreme", (t) => {
  const { encounters } = fixture(t);
  for (const a of kinds)
    for (const b of kinds) {
      if (a === b) continue;
      for (const extreme of [0, 0.5, 1 - Number.EPSILON]) {
        Math.random = () => extreme;
        encounters.reset([a, b]);
        assertSeparated(encounters);
      }
    }
  let seed = 3173;
  Math.random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let round = 0; round < 64; round++) {
    encounters.reset(kinds);
    assertSeparated(encounters);
  }
});

test("ordinary Hawaii current transit stays outside lord engagement and never starts an attack", (t) => {
  const f = fixture(t);
  const player = createPlayer();
  const position = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, -1);
  const routes = oceanCurrentRoutes("hawaii");
  for (let a = 0; a < kinds.length; a++)
    for (let b = a + 1; b < kinds.length; b++)
      for (const route of routes) {
        Math.random = () => 0;
        f.encounters.reset([kinds[a], kinds[b]]);
        const active = f.encounters.bosses.filter((entry) => entry.enabled);
        assert.equal(active.length, 2);
        let clock = 0;
        for (let index = 0; index < route.points.length; index++) {
          position.copy(route.points[index]);
          for (const entry of active)
            assert.ok(
              entry.home.distanceTo(position) - OCEAN_CURRENT_RULES.radius >
                entry.radius,
              "the complete current cross-section stays outside the territory",
            );
          if (index + 1 < route.points.length)
            forward.subVectors(route.points[index + 1], position).normalize();
          const dt =
            index > 0
              ? position.distanceTo(route.points[index - 1]) /
                OCEAN_CURRENT_RULES.flowSpeed
              : 0;
          clock += dt;
          f.encounters.update(dt, clock, player, position, forward, {
            blockedBetween: () => false,
          });
          for (const entry of active) {
            assert.equal(entry.state.phase, "dormant");
            assert.equal(entry.state.attackCount, 0);
          }
        }
      }
  assert.equal(f.damageEvents, 0);
  assert.equal(player.health, 100);
});
