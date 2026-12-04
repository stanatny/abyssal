import test from "node:test";
import assert from "node:assert/strict";
import { AMAZON_SPECIES } from "../src/amazon_species.js";
import {
  createHunterState,
  tickHunter,
  HUNTER_ABILITIES,
} from "../src/hunter_rules.js";

const eel = AMAZON_SPECIES.find((s) => s.kind === "electric_eel");
const nearby = { hunting: true, distance: 7, lineOfSight: true };

test("Eel first nearby charge is staggered within one to two-and-a-half seconds", () => {
  const states = Array.from({ length: 16 }, (_, seed) =>
    createHunterState(eel, seed),
  );
  const waits = states.map((state) => state.cooldown);
  assert.ok(waits.every((value) => value >= 1 && value < 2.5));
  assert.ok(Math.max(...waits) - Math.min(...waits) > 0.5);
  for (const state of states)
    tickHunter(state, 30, { ...nearby, hunting: false });
  assert.deepEqual(
    states.map((state) => state.cooldown),
    waits,
  );
});

test("Eel discharge has a readable warning and finite six-to-nine-second repeat cycle", () => {
  const state = createHunterState(eel, 17),
    releases = [];
  assert.equal(state.ability.windupDuration, 0.9);
  assert.equal(state.ability.recoverDuration, 1.8);
  assert.equal(state.effectRadius, 12);
  assert.equal(state.ability.damage, 18);
  for (let frame = 0; frame < 6000; frame++) {
    tickHunter(state, 1 / 60, nearby);
    if (state.justTriggered) releases.push((frame + 1) / 60);
  }
  assert.ok(
    releases[0] <= 3.4 && releases.length >= 10 && releases.length <= 17,
  );
  for (let i = 1; i < releases.length; i++) {
    const gap = releases[i] - releases[i - 1];
    assert.ok(gap >= 6 - 1 / 60 && gap <= 9 + 1 / 60);
  }
});

test("Other hunters retain their long initial wait and original attack cadence", () => {
  const shark = { kind: "shark", speed: 16 };
  const waits = Array.from(
    { length: 16 },
    (_, seed) => createHunterState(shark, seed).cooldown,
  );
  assert.ok(waits.every((wait) => wait >= 8 && wait < 18));
  assert.equal(HUNTER_ABILITIES.shark.cooldownMin, 16);
  assert.equal(HUNTER_ABILITIES.shark.cooldownMax, 24);
  assert.equal(HUNTER_ABILITIES.octopus.cooldownMin, 22);
});
