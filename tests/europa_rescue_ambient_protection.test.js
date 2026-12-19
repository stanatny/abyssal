import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createCreature } from "../src/creatures.js";
import { getRegionSpecies } from "../src/region_ecology.js";
import { createHunterState, tickHunter } from "../src/hunter_rules.js";
import { updateOrdinaryBody } from "../src/ordinary_body.js";
import { bodyRadius, resolveMotion } from "../src/collision.js";
import {
  createEuropaRescueEncounters,
  europaEscortInterception,
  europaEscortRamNose,
} from "../src/europa_rescue_encounters.js";
import { selectEuropaEscortHunters } from "../src/europa_rescue_escort.js";
import { createEuropaOcean } from "../src/europa_ocean.js";
import { europaRescueNavigationPresentation } from "../src/europa_rescue_navigation.js";
import { setLanguage } from "../src/i18n.js";

const forward = new THREE.Vector3(1, 0, 0);
const species = getRegionSpecies("europa");
const fixtures = [];
function resident(kind = "rift_reaver", populationIndex = 0) {
  const profile = species.find((s) => s.kind === kind);
  const mesh = createCreature(kind, profile.length, 17);
  mesh.position.fromArray(profile.spawnAnchors[populationIndex]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), forward);
  mesh.userData.animate(1.2, 4, {
    dt: 1 / 60,
    travelSpeed: profile.speed,
    cruiseSpeed: profile.speed,
  });
  assert.equal(mesh.userData.artRevision, "trellis_europa_hunters_20261026");
  assert.ok(mesh.userData.hfRig.mesh.isSkinnedMesh);
  assert.ok(updateOrdinaryBody(mesh).length > 0);
  const actor = {
    mesh,
    species: profile,
    populationIndex,
    hiddenFor: 0,
    cooldown: 0,
    hunter: createHunterState(profile, 17),
    health: 123,
  };
  fixtures.push(actor);
  return actor;
}
test.afterEach(() => {
  for (const actor of fixtures.splice(0))
    actor.mesh.userData.disposeLocalMotion?.();
});
function setup(actor, { sites = [], pathClear = () => true } = {}) {
  const capsule = {
    position: actor.mesh.position.clone().addScaledVector(forward, 30),
  };
  const director = createEuropaRescueEncounters({ sites, pathClear });
  const options = { active: true, capsule, entities: [actor], progress: 0 };
  director.step(0.05, options);
  director.registerAmbient(selectEuropaEscortHunters([actor], capsule));
  return { director, options };
}
function pose(actor) {
  return {
    position: actor.mesh.position.toArray(),
    quaternion: actor.mesh.quaternion.toArray(),
    scale: actor.mesh.scale.toArray(),
    health: actor.health,
    triggers: actor.hunter.triggerCount,
  };
}

for (const kind of ["rift_reaver", "void_siphon"]) {
  test(`${kind}: real resident receives a timed warning with its normal special cooldown intact`, () => {
    const actor = resident(kind, kind === "rift_reaver" ? 0 : 1);
    const before = pose(actor),
      cooldown = actor.hunter.cooldown;
    const { director, options } = setup(actor);
    assert.equal(director.selected.has(actor), true);
    assert.equal(director.snapshot().ambientCount, 1);
    assert.equal(director.snapshot().phase, "warning");
    assert.equal(director.snapshot().warningRemaining, 3);
    assert.equal(director.intent(actor).canAttack, false);
    assert.ok(director.intent(actor).target.equals(options.capsule.position));
    assert.ok(
      director.snapshot().threats[0].position.equals(actor.mesh.position),
    );
    director.step(2.99, options);
    assert.equal(director.intent(actor).canAttack, false);
    const frozen = JSON.stringify(director.snapshot());
    director.step(100, { ...options, active: false });
    assert.equal(JSON.stringify(director.snapshot()), frozen);
    director.step(0.02, options);
    assert.equal(director.snapshot().phase, "active");
    assert.equal(director.intent(actor).canAttack, true);
    assert.equal(actor.hunter.cooldown, cooldown);
    assert.deepEqual(pose(actor), before);
  });
}

test("actual decoded-core frontal sprint contact repels an ambient hunter for six seconds without damage or teleport", () => {
  const actor = resident("void_siphon", 1);
  actor.mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, -1),
    forward.clone().negate(),
  );
  const { director, options } = setup(actor);
  director.step(3, options);
  const body = updateOrdinaryBody(actor.mesh),
    before = pose(actor);
  let position = actor.mesh.position.clone().addScaledVector(forward, -80),
    realContact = null;
  for (let frame = 0; frame < 200; frame++) {
    const previous = position.clone();
    const motion = resolveMotion(
      previous,
      previous.clone().addScaledVector(forward, 32 / 60),
      {
        length: 25,
        radius: bodyRadius(25),
        forward,
        colliders: body,
      },
    );
    position.copy(motion.position);
    const nose = europaEscortRamNose({
      playerPosition: position,
      previousPlayer: previous,
      forward,
      playerLength: 25,
    });
    const contactOptions = {
      sprinting: true,
      speed: position.distanceTo(previous) * 60,
      playerLength: 25,
      playerPosition: position,
      forward,
      noseStart: nose.start,
      noseEnd: nose.end,
      predatorPrevious: actor.mesh.position,
      predatorPosition: actor.mesh.position,
      bodyColliders: body,
      blocked: () => false,
    };
    realContact = europaEscortInterception(contactOptions);
    if (realContact) {
      assert.equal(
        europaEscortInterception({ ...contactOptions, sprinting: false }),
        null,
      );
      assert.equal(
        europaEscortInterception({ ...contactOptions, speed: 17.99 }),
        null,
      );
      assert.equal(
        europaEscortInterception({ ...contactOptions, blocked: () => true }),
        null,
      );
      break;
    }
    if (motion.blocked) break;
  }
  assert.ok(
    realContact,
    "Actual physical nose must reach a decoded core before the full body stops",
  );
  assert.equal(director.repel(actor), true);
  assert.equal(director.intent(actor).phase, "repelled");
  assert.equal(director.intent(actor).canAttack, false);
  assert.equal(director.snapshot().threatCount, 0);
  assert.equal(director.snapshot().ambientCount, 0);
  assert.deepEqual(director.snapshot().threats, []);
  assert.ok(director.intent(actor).target.distanceTo(actor.mesh.position) > 20);
  assert.deepEqual(pose(actor), before);
  director.step(5.99, options);
  assert.equal(director.selected.has(actor), true);
  const encounter = director.snapshot();
  assert.equal(encounter.threatCount, 0);
  assert.equal(encounter.ambientCount, 0);
  const view = europaRescueNavigationPresentation(
    {
      active: true,
      stage: "evacuating",
      target: options.capsule.position,
      encounter,
    },
    { position: actor.mesh.position, forward },
  );
  assert.doesNotMatch(view.action, /冲刺|Sprint/);
  assert.doesNotMatch(view.encounterText, /周边|incoming|锁定/i);
  director.step(0.02, options);
  assert.equal(director.intent(actor), null);
  assert.equal(director.snapshot().ambientCount, 0);
  assert.ok(actor.hunter.cooldown >= actor.hunter.ability.cooldownMin);
  director.registerAmbient(selectEuropaEscortHunters([actor], options.capsule));
  assert.equal(
    director.selected.has(actor),
    false,
    "Released resident remains reserved for this rescue",
  );
  assert.deepEqual(pose(actor), before);
  director.reset();
  director.step(0.05, options);
  director.registerAmbient(selectEuropaEscortHunters([actor], options.capsule));
  assert.equal(
    director.selected.has(actor),
    true,
    "A new rescue may recruit the same living resident",
  );
});

test("Two live bearings stay separate from route guidance and a repelled hunter drops out immediately", () => {
  const actor = resident("rift_reaver", 0),
    second = resident("rift_reaver", 1),
    { director, options } = setup(actor);
  const origin = options.capsule.position;
  actor.mesh.position.copy(origin).add(new THREE.Vector3(0, 10, -20));
  second.mesh.position.copy(origin).add(new THREE.Vector3(0, -10, 20));
  options.entities.push(second);
  director.registerAmbient([second]);
  const navigation = (heading = forward) =>
    europaRescueNavigationPresentation(
      {
        active: true,
        stage: "evacuating",
        target: origin.clone().addScaledVector(forward, 35),
        encounter: director.snapshot(),
      },
      { position: origin, forward: heading },
    );
  assert.equal(director.snapshot().threatCount, 2);
  try {
    setLanguage("zh-CN");
    const both = navigation();
    assert.equal(both.arrow, "↑");
    assert.match(both.encounterText, /左侧 \/ 上方.*锁定剩余 3秒/);
    assert.match(both.encounterText, /右侧 \/ 下方.*锁定剩余 3秒/);
    assert.equal(director.repel(actor), true);
    assert.equal(director.snapshot().threatCount, 1);
    assert.equal(director.snapshot().phase, "warning");
    assert.equal(director.snapshot().ambientCount, 1);
    assert.equal(director.snapshot().threats.length, 1);
    const remaining = navigation();
    assert.doesNotMatch(remaining.encounterText, /左侧|驱退/);
    assert.match(remaining.encounterText, /右侧 \/ 下方/);
    assert.match(remaining.action, /按住冲刺/);
    setLanguage("en");
    const rotated = navigation(forward.clone().negate());
    assert.match(rotated.encounterText, /Left \/ Below.*Lock in 3s/);
    assert.doesNotMatch(rotated.encounterText, /[\u3400-\u9fff]/u);
    assert.equal(director.repel(second), true);
    assert.equal(director.selected.size, 2);
    assert.equal(director.snapshot().threatCount, 0);
    assert.equal(navigation().encounterText, "");
    assert.doesNotMatch(navigation().action, /Sprint/);
  } finally {
    setLanguage("zh-CN");
  }
});

test("an already committed natural windup or charge is not cancelled by ambient recruitment", () => {
  for (const phase of ["windup", "active"]) {
    const actor = resident();
    actor.hunter.phase = phase;
    actor.hunter.phaseDuration = 1;
    const before = pose(actor);
    const { director } = setup(actor);
    assert.equal(director.intent(actor), null);
    assert.equal(director.reserved.has(actor), false);
    tickHunter(actor.hunter, 0.05, {
      hunting: true,
      distance: 30,
      lineOfSight: true,
      playerAlive: true,
    });
    assert.equal(actor.hunter.phase, phase);
    assert.deepEqual(pose(actor), before);
  }
});

test("planned resident cannot be stolen by ambient selection during a committed natural charge", () => {
  const actor = resident("rift_reaver", 2);
  actor.hunter.phase = "active";
  const site = {
    kind: actor.species.kind,
    populationIndex: 2,
    position: actor.mesh.position.clone(),
  };
  const { director, options } = setup(actor, { sites: [site] });
  assert.equal(director.snapshot().phase, "pending");
  assert.equal(director.selected.has(actor), false);
  actor.hunter.phase = "recover";
  director.registerAmbient([actor]);
  assert.equal(director.snapshot().ambientCount, 0);
  director.step(1.01, options);
  assert.equal(director.selected.has(actor), true);
  assert.equal(director.snapshot().cleared, 0);
  assert.equal(director.intent(actor).index, 1);
});

test("a momentarily blocked authored resident retries; a legal living same-kind alternative can physically join", () => {
  const preferred = resident("rift_reaver", 2),
    fallback = resident("rift_reaver", 1);
  const before = [pose(preferred), pose(fallback)];
  const site = {
    kind: "rift_reaver",
    populationIndex: 2,
    position: preferred.mesh.position.clone(),
  };
  let pass = false;
  const { director, options } = setup(preferred, {
    sites: [site],
    pathClear: () => pass,
  });
  assert.equal(director.snapshot().phase, "pending");
  assert.equal(director.snapshot().cleared, 0);
  assert.equal(director.holdCapsule(), false);
  options.capsule.position.copy(site.position);
  director.step(0.05, options);
  assert.equal(director.holdCapsule(), true);
  pass = true;
  director.step(1.01, options);
  assert.equal(director.selected.has(preferred), true);
  assert.deepEqual(pose(preferred), before[0]);
  director.reset();
  const alternative = createEuropaRescueEncounters({
    sites: [site],
    pathClear: (a, b, actor) => actor === fallback,
  });
  alternative.step(0.05, { ...options, entities: [preferred, fallback] });
  assert.equal(alternative.selected.has(preferred), false);
  assert.equal(alternative.selected.has(fallback), true);
  assert.equal(alternative.snapshot().cleared, 0);
  assert.deepEqual([pose(preferred), pose(fallback)], before);
});

test("ambient retirement and terminal stop release ownership and restore the shared cooldown without changing history", () => {
  const actor = resident(),
    { director, options } = setup(actor);
  actor.hunter.triggerCount = 7;
  actor.hunter.cooldown = 0.1;
  const before = pose(actor);
  director.stop();
  assert.equal(director.intent(actor), null);
  assert.equal(director.snapshot().threatCount, 0);
  assert.equal(director.snapshot().ambientCount, 0);
  assert.ok(actor.hunter.cooldown >= actor.hunter.ability.cooldownMin);
  assert.deepEqual(pose(actor), before);
  director.reset();
  director.step(0.05, options);
  director.registerAmbient([actor]);
  actor.hiddenFor = 1;
  actor.hunter.cooldown = 0.1;
  director.step(0.05, options);
  assert.equal(director.selected.has(actor), false);
  assert.equal(director.snapshot().ambientCount, 0);
  assert.ok(actor.hunter.cooldown >= actor.hunter.ability.cooldownMin);
  assert.deepEqual(pose(actor), before);
});

test("public rescue admits an ambient bite only after warning and a real active attack with actual mouth contact", () => {
  const ocean = createEuropaOcean(new THREE.Group()),
    rescue = ocean.rescue;
  const player = { length: 25, dead: false, timedOut: false, won: false };
  const guardian = { state: { validatedHits: 3, defeated: true } },
    blocked = () => false;
  const frame = (position, entities = [], dt = 0.05) => {
    rescue.beforeEntities(dt, { player, position, forward, entities, blocked });
    rescue.step(dt, { player, position, guardian, blocked });
  };
  try {
    const actor = resident("void_siphon", 1);
    rescue.step(0, {
      player,
      position: rescue.sites.beacon,
      guardian,
      blocked,
    });
    frame(rescue.sites.beacon, [actor]);
    assert.equal(
      rescue.intent(actor),
      null,
      "Departure must not acquire ambient threats",
    );
    for (
      let i = 0;
      i < 2000 && rescue.status.transportStage === "departing";
      i++
    )
      frame(rescue.sites.beacon);
    assert.equal(rescue.status.transportStage, "waiting");
    const arrival = rescue.sites.rally
      .clone()
      .sub(rescue.art.departureRoute.at(-2))
      .normalize();
    frame(rescue.sites.rally.clone().addScaledVector(arrival, 45));
    assert.equal(rescue.status.transportStage, "evacuating");
    // Controlled collision fixture: use the actual resident home and decoded body,
    // keeping the whole-ocean authored route/normal native traversal as separate QA.
    rescue.escort.reset(
      actor.mesh.position.clone().addScaledVector(forward, 16),
      forward,
    );
    const hero = rescue.escort.position
      .clone()
      .add(new THREE.Vector3(0, 65, 0));
    frame(hero);
    frame(hero, [actor]);
    assert.equal(rescue.intent(actor)?.phase, "warning");
    assert.equal(rescue.navigation(hero).encounter.ambientCount, 1);
    assert.equal(rescue.navigation(hero).encounter.phase, "warning");
    assert.equal(rescue.navigation(hero).encounter.warningRemaining, 3);
    const poses = {
      previousPredator: actor.mesh.position,
      predator: actor.mesh.position,
      predatorForward: forward,
      predatorLength: actor.species.length,
    };
    const context = {
      player: { ...player, position: hero, previous: hero, forward },
      blocked,
    };
    assert.equal(rescue.bite(actor, poses, context), null);
    for (let i = 0; i < 61; i++) frame(hero, [actor]);
    assert.equal(rescue.intent(actor)?.canAttack, true);
    assert.equal(
      rescue.bite(actor, poses, context),
      null,
      "Idle hunter cannot damage the pod merely by proximity",
    );
    actor.hunter.phase = "active";
    assert.equal(rescue.bite(actor, poses, context)?.kind, "capsule");
    assert.equal(rescue.state.integrity, 80);
    rescue.bite(actor, poses, context);
    assert.equal(
      rescue.state.integrity,
      80,
      "Shared protection must prevent same-frame repeated loss",
    );
    // 单独验证导航读取与前端扫掠的同帧衔接。真实运动下的冲刺接触由上面的测试覆盖。
    const markers = () =>
      rescue.navigation(hero).markers.filter((m) => m.role === "ambush");
    assert.equal(markers().length, 1);
    const center = actor.mesh.position;
    assert.ok(
      rescue.intercept(actor, {
        sprinting: true,
        speed: 32,
        playerLength: 25,
        forward,
        playerPosition: center.clone().addScaledVector(forward, -16),
        noseStart: center.clone().addScaledVector(forward, -32),
        noseEnd: center,
        predatorPrevious: center,
        predatorPosition: center,
        blocked,
      }),
    );
    assert.equal(rescue.intent(actor).phase, "repelled");
    assert.equal(markers().length, 0);
    assert.equal(rescue.navigation(hero).encounter.threatCount, 0);
    assert.equal(rescue.state.integrity, 80);
    player.dead = true;
    frame(hero, [actor]);
    assert.equal(rescue.intent(actor), null);
    assert.equal(rescue.selected.size, 0);
    assert.ok(actor.hunter.cooldown >= actor.hunter.ability.cooldownMin);
  } finally {
    ocean.dispose();
  }
});
