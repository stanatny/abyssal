import test from "node:test";
import assert from "node:assert/strict";
import {
  BOSS_SPECIES,
  bossRequiredHits,
  createBossState,
  hitBoss,
  hitBossWithTorpedo,
  hitBossWithCorpseBlast,
} from "../src/boss_rules.js";
import { createPlayer, vitalLimit } from "../src/simulation.js";

function finalOpening(species, character = "orca", cap = 100) {
  const player = createPlayer(character);
  Object.assign(player, {
    length: 25,
    mass: (25 / 6) ** 3,
    health: 23,
    hunger: 10,
    vitalCap: cap,
    expeditionComplete: false,
  });
  const boss = createBossState(species);
  Object.assign(boss, {
    phase: "recover",
    validatedHits: bossRequiredHits(species) - 1,
    health: 1,
  });
  return { player, boss };
}
const options = { inRange: true, isFlank: true, weakpointHit: true };

for (const species of BOSS_SPECIES)
  test(`${species.kind}: final valid hit restores current maximum health once without replacing nutrition/growth`, () => {
    const { player, boss } = finalOpening(species);
    const result = hitBoss(player, boss, options);
    assert.equal(result.defeated, true);
    assert.equal(player.health, vitalLimit(player));
    assert.equal(result.healthRestored, 77);
    assert.equal(player.mealRecovery, 0);
    assert.equal(player.bossesDefeated, 1);
    assert.ok(player.hunger > 10);
    assert.ok(player.mass > (25 / 6) ** 3);
    const snapshot = structuredClone(player);
    assert.equal(hitBoss(player, boss, options).hit, false);
    assert.deepEqual(player, snapshot);
  });

for (const [character, hit] of [
  ["orca", hitBoss],
  ["mechanical_shark", hitBossWithTorpedo],
  ["zombie_shark", hitBossWithCorpseBlast],
])
  test(`${character}: final bite or explosive uses the same150-health reward limit`, () => {
    const { player, boss } = finalOpening(BOSS_SPECIES[0], character, 150);
    const result = hit(player, boss, options);
    assert.equal(result.defeated, true);
    assert.equal(result.healthRestored, 127);
    assert.equal(player.health, 150);
    assert.equal(player.stamina, 100);
    assert.equal(player.mealRecovery, 0);
  });

test("a nonfinal valid hit grants no full heal and unavailable players cannot be revived by a final hit", () => {
  const { player, boss } = finalOpening(BOSS_SPECIES[0]);
  boss.validatedHits = 0;
  assert.equal(hitBoss(player, boss, options).defeated, false);
  assert.equal(player.health, 23);
  for (const flag of ["dead", "won", "timedOut"]) {
    const h = finalOpening(BOSS_SPECIES[0]);
    h.player[flag] = true;
    h.player.health = 0;
    assert.equal(hitBoss(h.player, h.boss, options).hit, false);
    assert.equal(h.player.health, 0);
    assert.equal(h.player.bossesDefeated, 0);
  }
});
