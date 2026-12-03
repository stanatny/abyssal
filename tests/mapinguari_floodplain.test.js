import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { AMAZON_BOSS_INSTANCES, AMAZON_LORDS } from "../src/amazon_lords.js";
import { createPlayer } from "../src/simulation.js";
import {
  createBossState,
  bossCounterOpen,
  hitBoss,
  hitBossWithTorpedo,
  hitBossWithCorpseBlast,
} from "../src/boss_rules.js";
import {
  castIndexedSegment,
  queryStaticColliders,
} from "../src/static_collider_grid.js";
import { bodyRadius, resolveMotion } from "../src/collision.js";
import { AMAZON_FLOOD_PERCH } from "../src/amazon_flood_perch.js";
import { AMAZON_WORLD } from "../src/amazon_config.js";

const species = AMAZON_LORDS.find((s) => s.kind === "mapinguari");
const instances = AMAZON_BOSS_INSTANCES.filter((s) => s.kind === species.kind);
const noop = () => {};
const context = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (o, k) => o[k] ?? noop },
);

test("each playable and ranged attack shares the water-only, adult-only recovery", () => {
  for (const [character, strike] of [
    ["orca", hitBoss],
    ["squid", hitBoss],
    ["mechanical_shark", hitBossWithTorpedo],
    ["zombie_shark", hitBossWithCorpseBlast],
  ]) {
    const p = createPlayer(character, 25);
    const state = createBossState(species),
      options = { inRange: true, isFlank: true };
    for (const habitat of ["bank", "branch", "crossing", "water"])
      for (const phase of ["hunt", "attack", "recover"]) {
        state.habitat = habitat;
        state.phase = phase;
        p.length = 25;
        if (habitat === "water" && phase === "recover") {
          p.length = 24.99;
          assert.equal(strike(p, state, options).hit, false);
          p.length = 25;
          assert.equal(strike(p, state, options).hit, true, character);
          assert.equal(strike(p, state, options).hit, false);
        } else {
          assert.equal(bossCounterOpen(state), false);
          assert.equal(strike(p, state, options).hit, false, character);
        }
      }
  }
});

test("the real eastern channel guardian swims, climbs, attacks from both perches, dives and can be defeated by physical bites", async (t) => {
  const { createEncounters } = await import("../src/encounters.js");
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new THREE.Scene(),
    ocean = createAmazonOcean(scene),
    blocked = (a, b, radius = 0) =>
      castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
      null;
  const cues = [];
  const enc = createEncounters(scene, {
    seabedHeight: ocean.heightAt,
    navigationBlocked: blocked,
    audio: {
      bitten: noop,
      bossAttack: noop,
      biteLord: noop,
      mapinguariCue: (name, detail) => cues.push({ name, detail }),
    },
    notify: noop,
    onDamage: noop,
    onBite: noop,
  });
  t.after(() => {
    enc.dispose();
    ocean.dispose();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const reset = () => {
    enc.reset([species.kind], {}, instances);
    return enc.bosses.find((e) => e.enabled);
  };
  const player = createPlayer("orca", 25);
  const f = new THREE.Vector3(1, 0, 0),
    dt = 1 / 30;
  const bankFoot = new THREE.Vector3(...AMAZON_FLOOD_PERCH.bank),
    treeFoot = new THREE.Vector3(...AMAZON_FLOOD_PERCH.branch);
  let boss = reset();
  for (const rim of boss.fx.rims) {
    assert.equal(rim.geometry.type, "RingGeometry");
    assert.equal(rim.material.map, null);
    assert.equal(rim.material.blending, THREE.NormalBlending);
    const vertices = rim.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++)
      assert.ok(Math.hypot(vertices.getX(i), vertices.getY(i)) > 0.96);
    assert.ok(rim.geometry.attributes.color.array.some((v) => v === 0));
  }
  assert.equal(boss.fx.warning.material.blending, THREE.NormalBlending);
  ocean.root.updateMatrixWorld(true);
  const boughs = [];
  ocean.root.traverse((o) => {
    if (o.name === "mapinguari_perch_bough_hf") boughs.push(o);
  });
  const skin = boss.mesh.userData.hfRig.mesh;
  const vertices = skin.geometry.attributes.position;
  const v = new THREE.Vector3(),
    down = new THREE.Vector3(0, -1, 0);
  const supportRay = new THREE.Raycaster();
  boss.mesh.updateMatrixWorld(true);
  skin.skeleton.update();
  let forehead = -Infinity,
    back = -Infinity;
  for (let i = 0; i < vertices.count; i++) {
    skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
    if (vertices.getY(i) > 0.3 && vertices.getZ(i) < -0.22)
      forehead = Math.max(forehead, v.y);
    if (vertices.getY(i) > 0.16 && vertices.getZ(i) > -0.08)
      back = Math.max(back, v.y);
  }
  assert.ok(forehead > AMAZON_WORLD.surfaceY && back > AMAZON_WORLD.surfaceY);
  const contacts = {};
  const target = new THREE.Vector3(398, -9, -503),
    old = target.clone();
  const hits = new Set(),
    phases = new Set();
  let largestStep = 0,
    landings = 0,
    sawIntake = false;
  for (let i = 0; i < 1650; i++) {
    const was = boss.mesh.position.clone();
    player.health = 100;
    player.invulnerable = 0;
    enc.update(dt, i * dt, player, target, f, { blockedBetween: blocked });
    const { state, habitatMotion } = boss;
    phases.add(state.habitat);
    if (state.phase === "windup")
      sawIntake ||= boss.fx.leaves.visible && boss.fx.leaves.count > 0;
    largestStep = Math.max(largestStep, boss.mesh.position.distanceTo(was));
    if (habitatMotion.landed) {
      landings++;
      assert.equal(state.phase, "recover");
      assert.equal(bossCounterOpen(state), true);
      assert.equal(boss.ring.visible, !state.openingSpent);
      assert.equal(
        boss.floodFx.root.getObjectByName("mapinguari_water_counter").visible,
        !state.openingSpent,
      );
    }
    if (state.habitat === "bank" || state.habitat === "branch") {
      const feet = boss.mesh.position.clone();
      feet.y -= habitatMotion.foot;
      assert.ok(
        feet.distanceTo(state.habitat === "bank" ? bankFoot : treeFoot) < 0.5,
      );
      if (state.phase === "attack" && !contacts[state.habitat]) {
        const gaps = { left: Infinity, right: Infinity };
        boss.mesh.updateMatrixWorld(true);
        skin.skeleton.update();
        for (let j = 0; j < vertices.count; j++) {
          if (vertices.getY(j) > -0.486 || Math.abs(vertices.getX(j)) < 0.1)
            continue;
          skin.getVertexPosition(j, v).applyMatrix4(skin.matrixWorld);
          let height = ocean.heightAt(v.x, v.z);
          if (state.habitat === "branch") {
            supportRay.set(new THREE.Vector3(v.x, 80, v.z), down);
            height = supportRay.intersectObjects(boughs)[0]?.point.y;
          }
          const side = vertices.getX(j) < 0 ? "left" : "right";
          if (Number.isFinite(height))
            gaps[side] = Math.min(gaps[side], Math.abs(v.y - height));
        }
        contacts[state.habitat] = gaps;
        assert.ok(
          Math.max(gaps.left, gaps.right) < 1,
          JSON.stringify({ habitat: state.habitat, gaps }),
        );
      }
      if (state.habitat === "branch" && state.phase === "attack") {
        const eastWest = new THREE.Vector3(0, 0, -1).applyQuaternion(
          boss.mesh.quaternion,
        );
        assert.ok(
          eastWest.x < -0.99,
          "legs keep their bearing across the two boughs",
        );
      }
    }
    if (player.health < 100 && state.phase === "attack" && boss.phaseHit)
      hits.add(state.habitat);
    if (hits.size >= 3 && landings) break;
  }
  t.diagnostic(
    JSON.stringify({
      hits: [...hits],
      phases: [...phases],
      largestStep,
      landings,
      forehead,
      back,
      contacts,
    }),
  );
  assert.deepEqual([...hits].sort(), ["bank", "branch", "water"]);
  assert.ok(largestStep < 2.4 && landings >= 1 && sawIntake);
  assert.deepEqual(
    cues.filter((c) => c.name !== "inhale").map((c) => c.name),
    ["shoreLeap", "branchDive", "splashdown"],
  );
  assert.ok(cues.filter((c) => c.name === "inhale").length >= 3);
  assert.ok(
    cues.every((c) => c.detail.owner === boss && c.detail.distance < 210),
  );

  // The same first water shot hits a stationary adult above. Move only after the genuine lock.
  boss = reset();
  player.health = 100;
  target.set(398, -9, -503);
  const dodgeStart = target.clone();
  const dodgeHeading = new THREE.Vector3(0, 0, 1);
  let committed = false;
  for (let i = 0; i < 220; i++) {
    old.copy(target);
    committed ||=
      boss.state.phase === "windup" &&
      boss.state.timer >= boss.state.phaseDuration - species.lockWindow;
    if (committed && target.z < dodgeStart.z + 34) {
      const proposed = target.clone().addScaledVector(dodgeHeading, 32 * dt);
      const radius = bodyRadius(player.length);
      target.copy(
        resolveMotion(old, proposed, {
          radius,
          length: player.length,
          forward: dodgeHeading,
          bounds: AMAZON_WORLD,
          floorHeight: (x, z) => ocean.heightAt(x, z) + radius + 0.4,
          colliders: (a, b, opts) => [
            ...queryStaticColliders(ocean.colliders, a, b, opts),
            ...enc.bodyColliders(b, player.length, a),
          ],
        }).position,
      );
    }
    enc.update(dt, i * dt, player, target, dodgeHeading, {
      blockedBetween: blocked,
      movementStart: old,
    });
    if (boss.state.phase === "recover") break;
  }
  assert.equal(boss.state.attackCount, 1);
  assert.equal(boss.phaseHit, false);
  assert.equal(player.health, 100);
  assert.ok(target.distanceTo(dodgeStart) > 15);
  t.diagnostic(
    `Late-lock lateral dodge: ${target.distanceTo(dodgeStart).toFixed(1)} m, ${player.health} HP`,
  );
  boss = reset();
  player.length = 25;
  target.copy(boss.home).add(new THREE.Vector3(-56, 0, 0));
  const breakaway = target.clone(),
    mouthTarget = new THREE.Vector3(),
    direction = new THREE.Vector3();
  for (let i = 0; i < 4800 && !boss.state.defeated; i++) {
    player.health = 100;
    player.invulnerable = 0;
    player.biteCooldown = Math.max(0, player.biteCooldown - dt);
    old.copy(target);
    const counter = bossCounterOpen(boss.state) && !boss.state.openingSpent;
    mouthTarget.copy(counter ? boss.mesh.position : breakaway);
    direction.subVectors(mouthTarget, target);
    if (direction.length() > 0.2) {
      direction.normalize();
      target.addScaledVector(
        direction,
        Math.min(32 * dt, old.distanceTo(mouthTarget)),
      );
      f.copy(direction);
    }
    const radius = bodyRadius(player.length);
    target.copy(
      resolveMotion(old, target, {
        radius,
        length: player.length,
        forward: f,
        bounds: AMAZON_WORLD,
        floorHeight: (x, z) => ocean.heightAt(x, z) + radius + 0.4,
        colliders: (a, b, opts) => [
          ...queryStaticColliders(ocean.colliders, a, b, opts),
          ...enc.bodyColliders(b, player.length, a),
        ],
      }).position,
    );
    enc.update(dt, i * dt, player, target, f, {
      blockedBetween: blocked,
      movementStart: old,
    });
  }
  t.diagnostic(
    JSON.stringify({
      bites: boss.state.validatedHits,
      defeated: boss.state.defeated,
      last: boss.lastBiteResult,
    }),
  );
  assert.equal(
    boss.state.validatedHits,
    3,
    "three naturally opened water windows allow a collider-resolved 25 m approach",
  );
  assert.equal(player.bossesDefeated, 1);
  assert.equal(boss.mesh.visible, false);
  assert.equal(boss.floodFx.root.visible, false);
  boss = reset();
  assert.equal(boss.state.habitat, "water");
  assert.equal(boss.state.validatedHits, 0);
  assert.equal(boss.habitatMotion.splash, 0);
});
