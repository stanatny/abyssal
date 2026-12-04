import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAreaBlast, createImpactSweepQuery } from "../src/area_blast.js";
import { createMechanicalTorpedoes } from "../src/mechanical_torpedoes.js";
import { createZombieMinion } from "../src/zombie_minion.js";
import { createPlayer } from "../src/simulation.js";
import { castSegment } from "../src/collision.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const origin = new THREE.Vector3(0, -50, 0);
const forward = new THREE.Vector3(0, 0, -1);
function makeTarget(z = -25) {
  const mesh = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(2, 16, 12),
    new THREE.MeshBasicMaterial(),
  );
  mesh.add(body);
  mesh.position.set(0, -50, z);
  return {
    mesh,
    body,
    species: { kind: "test_stalker", label: "Impact-only fixture", length: 52 },
    alive: true,
    invulnerable: true,
    impactOnly: true,
    health: 999,
  };
}
function makeOwner(character = "mechanical_shark", length = 3) {
  const player = createPlayer(character, Math.min(length, 29));
  player.length = length;
  return player;
}
function identity(player, target) {
  return {
    health: player.health,
    hunger: player.hunger,
    stamina: player.stamina,
    mass: player.mass,
    length: player.length,
    eaten: player.eaten,
    bossesDefeated: player.bossesDefeated,
    monsterHealth: target.health,
    monsterAlive: target.alive,
    monsterVisible: target.mesh.visible,
    monsterHits: target.torpedoHits,
    monsterRetirement: target.hiddenFor,
  };
}
function fixture({ length = 3, z = -65, wall = false, accepts = true } = {}) {
  const scene = new THREE.Scene();
  const player = makeOwner("mechanical_shark", length);
  const target = makeTarget(z);
  scene.add(target.mesh);
  const calls = [],
    receipts = [];
  const solids = wall
    ? [{ type: "box", x: 0, y: -50, z: -25, halfSize: { x: 40, y: 40, z: 1 } }]
    : [];
  const weapons = createMechanicalTorpedoes(scene, {
    impactTargets: () => [target],
    hitImpactTarget(target, owner, source, point) {
      calls.push({ target, owner, source, point: point.clone() });
      return accepts;
    },
    castWorld: (a, b, radius) => castSegment(a, b, solids, radius),
    onBlast: (result) => receipts.push(result),
  });
  return { scene, player, target, calls, receipts, weapons, solids };
}
function runMissile(h, frames = 130, move = () => {}) {
  for (let i = 0; i < frames; i++) {
    h.weapons.beforePreyMotion();
    move();
    h.player.elapsed += 1 / 60;
    h.weapons.update(1 / 60, h.player);
  }
}

test("missiles acquire actual impact-only skin at every size, stagger once and never claim a meal or lord kill", () => {
  for (const length of [3, 25, 120]) {
    const h = fixture({ length });
    const aim = h.weapons.previewAim(origin, forward, h.player);
    assert.equal(aim.entity, h.target);
    assert.equal(aim.impactOnly, true);
    assert.equal(aim.boss, false);
    assert.equal(aim.eligible, true);
    assert.ok(aim.point.distanceTo(h.target.mesh.position) > 1.9);
    assert.equal(h.weapons.activate(h.player, origin, forward), true);
    assert.equal(h.weapons.projectiles[0].target.entity, aim.entity);
    const before = identity(h.player, h.target);
    runMissile(h);
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].source, "missile");
    assert.equal(h.calls[0].target, h.target);
    assert.equal(h.calls[0].owner, h.player);
    assert.equal(h.receipts.length, 1);
    assert.equal(h.receipts[0].impactHits, 1);
    assert.equal(h.receipts[0].hits, 0);
    assert.equal(h.receipts[0].bossHits, 0);
    assert.equal(h.receipts[0].defeated, 0);
    assert.equal(h.receipts[0].killed, 0);
    assert.deepEqual(identity(h.player, h.target), before);
    h.weapons.dispose();
  }
});

test("immune impacts are forwarded once without reporting damage or converting immunity into retirement", () => {
  const h = fixture({ accepts: false });
  h.weapons.activate(h.player, origin, forward);
  const before = identity(h.player, h.target);
  runMissile(h);
  assert.equal(h.calls.length, 1);
  assert.equal(h.receipts[0].impactHits, 0);
  assert.deepEqual(identity(h.player, h.target), before);
  h.weapons.dispose();
});

test("cover blocks acquisition and local impact even when the explosion is close to the target", () => {
  const h = fixture({ wall: true, z: -35 });
  assert.equal(h.weapons.previewAim(origin, forward, h.player), null);
  h.weapons.activate(h.player, origin, forward);
  runMissile(h);
  assert.equal(h.receipts.length, 1);
  assert.equal(h.calls.length, 0);
  assert.equal(h.receipts[0].impactHits, 0);
  h.weapons.dispose();
});

test("retired, invisible, out-of-cone and out-of-range impact targets cannot be locked", () => {
  for (const change of [
    (h) => (h.target.alive = false),
    (h) => (h.target.mesh.visible = false),
    (h) => (h.target.invulnerable = false),
    (h) => (h.target.mesh.position.x = 30),
    (h) => (h.target.mesh.position.z = -145),
  ]) {
    const h = fixture();
    change(h);
    assert.equal(h.weapons.previewAim(origin, forward, h.player), null);
    h.weapons.dispose();
  }
  const h = fixture();
  h.weapons.activate(h.player, origin, forward);
  h.target.alive = false;
  runMissile(h);
  assert.equal(h.weapons.projectiles[0].target, null);
  assert.equal(h.calls.length, 0);
  h.weapons.dispose();
});

test("corpse and missile blasts share exact local visible-surface eligibility and separate impact receipts", () => {
  for (const source of ["missile", "corpse"]) {
    for (const length of [3, 120]) {
      const player = makeOwner(
        source === "corpse" ? "zombie_shark" : "mechanical_shark",
        length,
      );
      const target = makeTarget();
      const calls = [];
      const blast = createAreaBlast({
        // 即使被错误重复注册，也不能发放普通捕食收益。
        entities: () => [target],
        impactTargets: () => [target, target],
        impactSource: source,
        hitImpactTarget: (t, p, s, point) => {
          calls.push({ t, p, s, point: point.clone() });
          return true;
        },
      });
      const before = identity(player, target);
      const at = new THREE.Vector3(0, -50, -20);
      const result = blast(at, player);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].s, source);
      assert.ok(calls[0].point.distanceTo(at) <= 14);
      assert.ok(calls[0].point.distanceTo(target.mesh.position) > 1.9);
      assert.equal(result.impactHits, 1);
      assert.equal(result.killed, 0);
      assert.equal(result.defeated, 0);
      assert.equal(result.hits, 0);
      assert.deepEqual(identity(player, target), before);
      player.dead = true;
      assert.equal(blast(at, player).impactHits, 0);
      assert.equal(calls.length, 1);
    }
  }
});

test("blast requires real nearby skin: root-position gaps, hidden parts, excess distance and cover do not stagger", () => {
  for (const mode of ["gap", "hidden", "far", "wall"]) {
    const target = makeTarget();
    let calls = 0;
    const at = new THREE.Vector3(0, -50, -25);
    if (mode === "gap") target.body.position.x = 20;
    if (mode === "hidden") target.body.visible = false;
    if (mode === "far") at.z = -5;
    const blast = createAreaBlast({
      impactTargets: () => [target],
      blocked: () => mode === "wall",
      hitImpactTarget: () => (++calls, true),
    });
    assert.equal(blast(at, makeOwner()).impactHits, 0, mode);
    assert.equal(calls, 0, mode);
  }
  const target = makeTarget();
  let calls = 0;
  const blast = createAreaBlast({
    impactTargets: () => [target],
    hitImpactTarget: () => (++calls, true),
  });
  assert.equal(blast(target.mesh.position, makeOwner()).impactHits, 1);
  assert.equal(calls, 1, "a blast inside the real body still reaches its skin");
});

test("a nearby bent single-mesh body is hit through its live anatomical section, not only the root or axis rays", () => {
  const target = makeTarget();
  const left = new THREE.SphereGeometry(2, 16, 12).translate(-20, 0, 0);
  const right = new THREE.SphereGeometry(2, 16, 12).translate(20, 0, 0);
  target.body.geometry.dispose();
  target.body.geometry = mergeGeometries([left, right]);
  left.dispose();
  right.dispose();
  // 仿真单张弯曲HF蒙皮的两个承重段；截面仅给出方向，仍必须射中真实皮肤。
  target.bodyColliders = () =>
    [-20, 20].map((x) => ({
      x,
      y: -50,
      z: -25,
      axes: { x: 2, y: 2, z: 2 },
    }));
  const at = new THREE.Vector3(-17, -47, -22);
  let calls = 0;
  const walls = [];
  const blast = createAreaBlast({
    impactTargets: () => [target],
    blocked: (a, b) => Boolean(castSegment(a, b, walls, 0)),
    hitImpactTarget: (_target, _owner, _source, point) => {
      calls++;
      assert.ok(point.distanceTo(at) < 4);
      assert.ok(point.distanceTo(new THREE.Vector3(-20, -50, -25)) > 1.9);
      return true;
    },
  });
  assert.equal(blast(at, makeOwner()).impactHits, 1);
  assert.equal(calls, 1);
  walls.push({
    type: "box",
    x: -18,
    y: -48.5,
    z: -23.5,
    halfSize: { x: 0.08, y: 4, z: 4 },
  });
  assert.equal(blast(at, makeOwner()).impactHits, 0);
  assert.equal(calls, 1, "a live body section cannot bypass the actual wall");
  walls.length = 0;
  assert.equal(
    blast(new THREE.Vector3(-10, -40, -15), makeOwner()).impactHits,
    0,
    "nearby section bounds cannot extend the actual14m skin range",
  );
  assert.equal(calls, 1);
  target.body.visible = false;
  assert.equal(blast(at, makeOwner()).impactHits, 0);
  assert.equal(calls, 1, "an anatomical proxy cannot replace hidden skin");
  target.body.visible = true;
  target.bodyColliders = () => [
    {
      x: 0,
      y: -50,
      z: -25,
      axes: { x: 25, y: 25, z: 25 },
    },
  ];
  assert.equal(
    blast(new THREE.Vector3(0, -50, -25), makeOwner()).impactHits,
    0,
    "a posed enclosing ellipsoid is not skin across the empty middle",
  );
  assert.equal(calls, 1);
  target.body.geometry.dispose();
});

test("actual target mesh relative sweep catches crossing translations without substituting a root sphere", () => {
  const target = makeTarget(-30);
  const previous = new THREE.Vector3(-4, -50, -30);
  target.mesh.position.x = 4;
  const from = new THREE.Vector3(0, -50, -20);
  const to = new THREE.Vector3(0, -50, -40);
  const before = [from.toArray(), to.toArray(), previous.toArray()];
  const sweep = createImpactSweepQuery();
  const hit = sweep(from, to, target, previous);
  assert.ok(hit && hit.time > 0 && hit.time < 1);
  assert.equal(hit.point.x, 0);
  assert.deepEqual([from.toArray(), to.toArray(), previous.toArray()], before);
  target.body.position.x = 30;
  assert.equal(sweep(from, to, target, previous), null);
  target.body.position.x = 0;
  target.body.visible = false;
  assert.equal(sweep(from, to, target, previous), null);
});

test("an unguided missile detects a translating impact body crossing its path during the actual weapon step", () => {
  const h = fixture({ z: -14 });
  h.target.mesh.position.x = -4;
  assert.equal(h.weapons.previewAim(origin, forward, h.player), null);
  h.weapons.activate(h.player, origin, forward);
  assert.equal(h.weapons.projectiles[0].target, null);
  h.weapons.beforePreyMotion();
  h.target.mesh.position.x = 4;
  h.player.elapsed += 0.4;
  h.weapons.update(0.4, h.player);
  assert.equal(h.calls.length, 1);
  assert.equal(h.receipts.length, 1);
  assert.equal(h.receipts[0].impactHits, 1);
  assert.equal(h.receipts[0].hits, 0);
  assert.equal(h.player.eaten, 0);
  assert.equal(h.target.health, 999);
  h.weapons.dispose();
});

function minionFixture({ length = 3, wall = false } = {}) {
  const scene = new THREE.Scene();
  const player = makeOwner("zombie_shark", length);
  const target = makeTarget(-24);
  const impacts = [],
    expirations = [];
  const blast = createAreaBlast({
    impactTargets: () => [target],
    blocked: () => wall,
    impactSource: "corpse",
    hitImpactTarget: (t, p, source, point) => {
      impacts.push({ t, p, source, point: point.clone() });
      return true;
    },
  });
  const minion = createZombieMinion(scene, {
    impactTargets: () => [target],
    blockedBetween: () => wall,
    blastBlocked: () => wall,
    effects: { mealMist() {}, minionTransition() {} },
    onExpire: (point, p, reason) =>
      expirations.push({ result: blast(point, p), reason }),
    onConsume: () =>
      assert.fail("An impact-only monster must never become a meal"),
  });
  assert.equal(minion.activate(player, origin, forward), true);
  for (let i = 0; i < 135; i++) {
    player.elapsed += 1 / 60;
    minion.update(1 / 60, player, origin, forward, [target]);
  }
  minion.mesh.position.copy(origin);
  minion.mesh.quaternion.identity();
  return { minion, player, target, impacts, expirations };
}

test("a juvenile minion can explicitly pursue a huge impact target and detonate exactly once without feeding", () => {
  for (const length of [3, 30, 120]) {
    const h = minionFixture({ length });
    assert.equal(h.minion.commandDetonation(h.player), true);
    assert.equal(h.minion.snapshot().blastTarget, h.target.species.kind);
    const before = identity(h.player, h.target);
    for (let i = 0; i < 180; i++) {
      h.minion.beforePreyMotion();
      h.player.elapsed += 1 / 60;
      h.minion.update(1 / 60, h.player, origin, forward, [h.target]);
    }
    assert.equal(h.impacts.length, 1);
    assert.equal(h.impacts[0].source, "corpse");
    assert.equal(h.expirations.length, 1);
    assert.equal(h.expirations[0].result.impactHits, 1);
    assert.equal(h.minion.commandDetonation(h.player), false);
    assert.equal(h.minion.snapshot().meals, 0);
    assert.deepEqual(identity(h.player, h.target), before);
    h.minion.reset();
  }
});

test("minion cover, target retirement, protection and Home cleanup never remotely impact the monster", () => {
  const wall = minionFixture({ wall: true });
  assert.equal(wall.minion.commandDetonation(wall.player), false);
  assert.equal(wall.expirations.length, 0);
  wall.minion.reset();
  for (const action of ["retire", "reset", "protection"]) {
    const h = minionFixture();
    if (action === "protection") {
      h.minion.reset();
      h.minion.activate(h.player, origin, forward);
      assert.equal(h.minion.commandDetonation(h.player), false);
    } else {
      assert.equal(h.minion.commandDetonation(h.player), true);
      if (action === "retire") h.target.alive = false;
      else h.minion.reset();
      h.player.elapsed += 1 / 60;
      h.minion.update(1 / 60, h.player, origin, forward, []);
    }
    assert.equal(h.impacts.length, 0, action);
    h.minion.reset();
  }
});
