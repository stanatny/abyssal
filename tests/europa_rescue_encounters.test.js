import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  createEuropaRescueEncounters,
  europaEscortInterception,
} from "../src/europa_rescue_encounters.js";
const v = (x, y = -850, z = -990) => new THREE.Vector3(x, y, z);
const species = {
  kind: "rift_reaver",
  length: 29,
  predator: true,
  hunterAbility: "shark",
  depthMin: 500,
  depthMax: 1100,
  worldBounds: { minX: -1000, maxX: 1000, minZ: -2000, maxZ: 100 },
};
function actor() {
  return {
    species,
    populationIndex: 2,
    mesh: { position: v(-300) },
    hiddenFor: 0,
    cooldown: 0,
    hunter: { phase: "idle", triggerCount: 0, cooldown: 12 },
  };
}
const site = {
  id: "rift",
  kind: "rift_reaver",
  populationIndex: 2,
  position: v(0),
  activationProgress: 0,
  approachRoute: [v(-200), v(-70), v(0)],
};

test("route event recruits an existing distant resident physically, never spawns or repositions it", () => {
  const e = actor(),
    before = e.mesh.position.clone(),
    director = createEuropaRescueEncounters({
      sites: [site],
      pathClear: () => true,
    });
  director.step(0.05, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(director.selected.has(e), true);
  assert.ok(e.mesh.position.equals(before));
  assert.ok(director.intent(e).target.distanceTo(v(0)) < 1e-8);
  assert.equal(director.intent(e).canAttack, false);
  assert.equal(director.snapshot().phase, "approaching");
});

test("warning lasts three active seconds before genuine normal hunter attacks are admitted", () => {
  const e = actor();
  e.mesh.position.copy(v(70));
  const d = createEuropaRescueEncounters({
    sites: [site],
    pathClear: () => true,
  });
  d.step(0.05, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(d.snapshot().phase, "warning");
  assert.equal(d.intent(e).canAttack, false);
  d.step(2.94, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(d.intent(e).canAttack, false);
  d.step(0.06, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(d.intent(e).canAttack, true);
  assert.equal(e.hunter.cooldown, 0);
  assert.equal(e.mesh.position.x, 70);
  const snapshot = structuredClone(d.snapshot());
  d.step(4, {
    active: false,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(d.snapshot())), snapshot);
});

test("repelling a live attacker retreats without damage, new food, teleport or repeated wave", () => {
  const e = actor();
  e.mesh.position.copy(v(60));
  e.health = 123;
  const d = createEuropaRescueEncounters({
    sites: [site],
    pathClear: () => true,
  });
  d.step(0.05, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  d.step(3, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  const before = e.mesh.position.clone();
  assert.equal(d.repel(e), true);
  assert.equal(d.intent(e).canAttack, false);
  assert.equal(e.health, 123);
  assert.ok(before.equals(e.mesh.position));
  d.step(6, {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(d.snapshot().phase, "cleared");
  assert.equal(d.selected.size, 0);
  assert.equal(d.reserved.has(e), true);
  d.reset();
  assert.equal(d.reserved.size, 0);
  assert.equal(d.snapshot().index, 1);
});

test("nose interception requires sprint, front contact, real core geometry and clear world sight", () => {
  const colliders = [{ type: "sphere", x: 20, y: -850, z: -990, radius: 2 }];
  const options = {
    sprinting: true,
    speed: 25,
    playerLength: 25,
    playerPosition: v(0),
    forward: v(1, 0, 0),
    noseStart: v(8),
    noseEnd: v(20),
    predatorPrevious: v(20),
    predatorPosition: v(20),
    bodyColliders: colliders,
    blocked: () => false,
  };
  assert.ok(europaEscortInterception(options));
  assert.equal(
    europaEscortInterception({ ...options, sprinting: false }),
    null,
  );
  assert.equal(
    europaEscortInterception({ ...options, forward: v(-1, 0, 0) }),
    null,
  );
  assert.equal(europaEscortInterception({ ...options, noseEnd: v(10) }), null);
  assert.equal(
    europaEscortInterception({ ...options, blocked: () => true }),
    null,
  );
});

test("encounter timeout never clears a still-firing charge before real recovery", () => {
  const e = actor();
  e.mesh.position.copy(v(60));
  const d = createEuropaRescueEncounters({
    sites: [site],
    pathClear: () => true,
  });
  const options = {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  };
  d.step(0.05, options);
  d.step(3, options);
  e.hunter.phase = "active";
  e.hunter.triggerCount = 1;
  d.step(43, options);
  assert.equal(d.snapshot().phase, "active");
  assert.equal(d.intent(e).canAttack, true);
  e.hunter.phase = "recover";
  d.step(0.05, options);
  assert.equal(d.snapshot().phase, "cleared");
});

test("temporary roaming-route obstruction retries instead of reporting a cleared patrol", () => {
  const e = actor(),
    original = e.mesh.position.clone();
  let open = false,
    casts = 0;
  const d = createEuropaRescueEncounters({
    sites: [site],
    pathClear: () => {
      casts++;
      return open;
    },
  });
  const options = {
    active: true,
    entities: [e],
    capsule: { position: v(0) },
    progress: 0,
  };
  d.step(0.05, options);
  assert.equal(d.snapshot().phase, "pending");
  assert.equal(d.snapshot().cleared, 0);
  assert.equal(
    d.events().some((e) => e.kind === "rescue_encounter_cleared"),
    false,
  );
  const firstCasts = casts;
  d.step(0.5, options);
  assert.equal(
    casts,
    firstCasts,
    "Admission search is rate-limited while the original NPC keeps moving normally",
  );
  open = true;
  d.step(0.6, options);
  assert.equal(d.selected.has(e), true);
  assert.equal(d.snapshot().phase, "approaching");
  assert.ok(e.mesh.position.equals(original));
});

test("a blocked preferred resident can use a reachable living same-kind resident without creating or moving either", () => {
  const preferred = actor(),
    fallback = actor();
  fallback.populationIndex = 1;
  fallback.mesh.position.copy(v(-90));
  preferred.health = 123;
  fallback.health = 124;
  const poses = [
    preferred.mesh.position.clone(),
    fallback.mesh.position.clone(),
  ];
  const d = createEuropaRescueEncounters({
    sites: [site],
    pathClear: (_a, _b, e) => e === fallback,
  });
  d.step(0.05, {
    active: true,
    entities: [preferred, fallback],
    capsule: { position: v(0) },
    progress: 0,
  });
  assert.equal(d.selected.has(preferred), false);
  assert.equal(d.selected.has(fallback), true);
  assert.equal(d.snapshot().cleared, 0);
  assert.ok(preferred.mesh.position.equals(poses[0]));
  assert.ok(fallback.mesh.position.equals(poses[1]));
  assert.deepEqual([preferred.health, fallback.health], [123, 124]);
});
