import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEncounters } from "../src/encounters.js";
import { createPlayer } from "../src/simulation.js";

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const context = new Proxy(
  { createRadialGradient: gradient, createLinearGradient: gradient },
  { get: (object, key) => object[key] ?? noop },
);
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function encounter(t) {
  const encounters = createEncounters(new T.Scene(), {
    seabedHeight: () => -900,
    notify: noop,
    audio: { bitten: noop, biteLord: noop, bossAttack: noop },
    onDamage: noop,
    onBite: noop,
  });
  encounters.reset(["yacumama"], { yacumama: [0, -400, 0] });
  t.after(() => encounters.dispose());
  const boss = encounters.bosses.find((e) => e.enabled);
  const player = createPlayer();
  player.length = 25;
  player.invulnerable = 0;
  const position = boss.home.clone();
  const forward = new T.Vector3(0, 0, -1);
  let time = 0;
  const step = () => {
    time += 1 / 30;
    encounters.update(1 / 30, time, player, position, forward, {
      blockedBetween: () => false,
    });
  };
  return { boss, player, position, forward, step };
}

test("river mother follows a crossing swimmer through two casts while the released rings stay put", (t) => {
  const { boss, player, position, step } = encounter(t);
  player.invulnerable = 100;
  let anchor,
    lastPhase,
    casts = 0;
  for (let i = 0; i < 30 * 26; i++) {
    const time = i / 30;
    position.x = 64;
    // Cross the first lock, double back past the serpent, then stop on the far flank.
    const travel = Math.max(0, time - 2.25);
    position.z =
      travel < 4 ? travel * 17 : Math.max(-75, 68 - (travel - 4) * 17);
    step();
    const { phase, timer, phaseDuration, species } = boss.state;
    if (phase === "windup") {
      if (lastPhase !== phase) anchor = null;
      if (timer >= phaseDuration - species.lockWindow)
        anchor ??= boss.attackOrigin.clone();
    }
    if (phase === "attack") {
      assert.ok(anchor && boss.attackOrigin.distanceTo(anchor) < 1e-6);
      if (phase !== lastPhase) casts++;
    }
    if (phase === "recover" && lastPhase === "attack") {
      const distance = boss.mesh.position.distanceTo(position);
      assert.ok(
        distance < species.abilityRadius,
        `cast ${casts} ended ${distance} from the swimmer`,
      );
      if (casts === 2) break;
    }
    lastPhase = phase;
  }
  assert.equal(casts, 2);
});

test("a swimmer stopping behind the tail provokes a swimming turn and a return to the near flank", (t) => {
  const { boss, player, position, step } = encounter(t);
  player.invulnerable = 100;
  position.addScaledVector(boss.heading, -18);
  const toPlayer = new T.Vector3(),
    old = boss.mesh.position.clone();
  let facedAgain = Infinity;
  for (let i = 0; i < 30 * 10; i++) {
    step();
    const distance = old.distanceTo(boss.mesh.position);
    assert.ok(distance > 0.5 / 30 && distance < 45 / 30);
    toPlayer.subVectors(position, boss.mesh.position).normalize();
    if (boss.heading.dot(toPlayer) > 0.55)
      facedAgain = Math.min(facedAgain, i / 30);
    old.copy(boss.mesh.position);
  }
  assert.ok(facedAgain < 6, `head returned after ${facedAgain} seconds`);
  assert.ok(position.distanceTo(boss.mesh.position) < 42);
});

test("river mother contact bites come from the posed mouth against the swimmer's body", (t) => {
  const { boss, player, position, forward, step } = encounter(t);
  const hp = player.health;
  position.addScaledVector(boss.heading, -15);
  step();
  assert.equal(
    player.health,
    hp,
    "brushing the rear body cannot count as a bite",
  );
  const mouth = boss.mesh.userData.mouthAnchors[0];
  mouth.getWorldPosition(position);
  // Only the rear of the player's actual collision body is within reach of the mouth.
  position.addScaledVector(forward, player.length * 0.32);
  step();
  assert.equal(player.health, hp - boss.state.species.damage * 0.6);
});
