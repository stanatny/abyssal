import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { AMAZON_SPECIES } from "../src/amazon_species.js";
import { createHunterState, tickHunter } from "../src/hunter_rules.js";
import {
  queryRiverShock,
  settleRiverShock,
} from "../src/river_shock_contact.js";
import { createPlayer, takeDamage, tickVitals } from "../src/simulation.js";
import { bodyRadius } from "../src/collision.js";
import {
  canPredatorRetaliate,
  canSpeciesHarmPlayer,
} from "../src/predator_combat.js";
import { preyFeedingSound } from "../src/combat_audio_events.js";

const species = AMAZON_SPECIES.find((s) => s.kind === "electric_eel"),
  origin = new T.Vector3(...species.spawnAnchors[0]),
  dt = 1 / 60;
function fixture(length = 12, character = "orca") {
  const player = createPlayer(character, Math.min(length, 29.9));
  if (length === 30) player.length = 30;
  const entity = {
      species,
      populationIndex: 0,
      mesh: { position: origin.clone() },
      hunter: createHunterState(species, 17),
      hiddenFor: 0,
    },
    context = {
      player,
      position: origin.clone().add(new T.Vector3(7, 0, 0)),
      forward: new T.Vector3(0, 0, -1),
      blocked: () => false,
      damage: (amount) => takeDamage(player, amount),
      out: {},
    };
  return { player, entity, context };
}
function release(entity, player) {
  for (let i = 0; i < 10 / dt; i++) {
    tickVitals(player, dt, { depth: -origin.y, boosting: false, roundDt: dt });
    tickHunter(entity.hunter, dt, {
      hunting: true,
      distance: 7,
      lineOfSight: true,
    });
    if (entity.hunter.justTriggered) return;
  }
  assert.fail("The real finite charge must release without forcing its phase");
}

for (const length of [3, 7.49, 7.5, 12, 30]) {
  test(`Actual defensive electricity can hit a ${length}m body without granting an oversized ordinary bite`, () => {
    const { entity, player, context } = fixture(length),
      contact = queryRiverShock(entity, context);
    assert.equal(contact.eligible, true);
    assert.equal(contact.visible, true);
    assert.equal(contact.withinTrigger, true);
    assert.equal(contact.inRange, true);
    assert.equal(contact, context.out);
    release(entity, player);
    const before = player.health;
    assert.equal(settleRiverShock(entity, context), true);
    assert.equal(before - player.health, 18);
    assert.equal(settleRiverShock(entity, context), false);
    assert.equal(canPredatorRetaliate(length, species.length), length < 7.5);
    assert.equal(canSpeciesHarmPlayer(length, species), true);
    if (length > species.length)
      assert.equal(preyFeedingSound(player, species), "yellow");
  });
}

test("The field uses existing long-fish body spheres and never enlarges its twelve-metre radius", () => {
  const { entity, context } = fixture(30),
    extent = context.player.length * 0.42,
    radius = bodyRadius(30);
  context.position.copy(origin).add(new T.Vector3(0, 0, -(12 + extent - 0.1)));
  let c = queryRiverShock(entity, context);
  assert.ok(context.position.distanceTo(origin) > 12);
  assert.ok(Math.abs(c.distance - 11.9) < 1e-8 && c.inRange);
  context.position.z -= 0.2;
  c = queryRiverShock(entity, context);
  assert.ok(Math.abs(c.distance - 12.1) < 1e-8);
  assert.equal(c.inRange, false);
  context.position.copy(origin).add(new T.Vector3(12 + radius + 0.1, 0, 0));
  c = queryRiverShock(entity, context);
  assert.equal(
    c.inRange,
    false,
    "A broad body bound cannot replace real sphere contact",
  );
});

test("Actual wall cover is checked at the contacting body surface and distant eels do no rays", () => {
  const { entity, context } = fixture(30);
  let rays = 0;
  context.blocked = (source, point) => {
    rays++;
    assert.equal(source, entity.mesh.position);
    assert.ok(point.isVector3 && point.distanceTo(source) < 27.01);
    return true;
  };
  assert.equal(queryRiverShock(entity, context).visible, false);
  assert.ok(rays > 0 && rays <= 5);
  rays = 0;
  context.position.x += 1000;
  assert.equal(queryRiverShock(entity, context).inRange, false);
  assert.equal(rays, 0);
});

test("One exposed body section can conduct even while a different section is behind a root", () => {
  const { entity, context } = fixture(30);
  context.blocked = (_source, point) => point.z >= origin.z;
  const c = queryRiverShock(entity, context);
  assert.equal(c.visible, true);
  assert.equal(c.inRange, true);
  assert.ok(c.point.z < origin.z);
});

for (const character of ["orca", "squid", "zombie_shark", "mechanical_shark"]) {
  test(`Real ${character} armor and shared physiological protection settle one pulse`, () => {
    const a = fixture(12, character),
      b = fixture(12, character);
    release(a.entity, a.player);
    release(b.entity, b.player);
    const before = a.player.health;
    assert.equal(settleRiverShock(a.entity, a.context), true);
    assert.equal(
      before - a.player.health,
      character === "mechanical_shark" ? 12 : 18,
    );
    b.context.player = a.player;
    b.context.damage = (amount) => takeDamage(a.player, amount);
    assert.equal(settleRiverShock(b.entity, b.context), false);
    assert.equal(a.player.invulnerable, 1.5);
  });
}

test("Captured, hidden, terminal, nursery and covered victims cannot receive queued electricity", () => {
  for (const reason of [
    "captured",
    "hidden",
    "dead",
    "won",
    "timedOut",
    "nursery",
    "wall",
  ]) {
    const { entity, player, context } = fixture();
    release(entity, player);
    if (reason === "captured") context.captured = true;
    else if (reason === "hidden") entity.hiddenFor = 1;
    else if (reason === "nursery") context.position.set(0, -20, 70);
    else if (reason === "wall") context.blocked = () => true;
    else player[reason] = true;
    assert.equal(settleRiverShock(entity, context), false, reason);
    assert.equal(player.health, 100, reason);
    context.captured = false;
    entity.hiddenFor = 0;
    player.dead = player.won = player.timedOut = false;
    context.position.copy(origin).add(new T.Vector3(7, 0, 0));
    context.blocked = () => false;
    assert.equal(
      settleRiverShock(entity, context),
      false,
      "A consumed pulse cannot retry after a miss",
    );
  }
});

test("Subsequent natural pulses recover their latch while harmless profiles remain unchanged", () => {
  const { entity, player, context } = fixture();
  release(entity, player);
  assert.equal(settleRiverShock(entity, context), true);
  tickHunter(entity.hunter, dt, {
    hunting: true,
    distance: 7,
    lineOfSight: true,
  });
  assert.equal(settleRiverShock(entity, context), false);
  release(entity, player);
  const before = player.health;
  assert.equal(settleRiverShock(entity, context), true);
  assert.equal(before - player.health, 18);
  const normal = { kind: "shark", length: 2.5, predator: true };
  assert.equal(canSpeciesHarmPlayer(12, normal), false);
  assert.equal(
    canSpeciesHarmPlayer(12, { ...species, predator: false }),
    false,
  );
  assert.equal(canSpeciesHarmPlayer(NaN, species), false);
  assert.equal(
    queryRiverShock({ ...entity, species: normal }, context).eligible,
    false,
  );
});
