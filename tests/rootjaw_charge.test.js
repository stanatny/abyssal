import * as T from "three";
import test from "node:test";
import assert from "node:assert/strict";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";
import { createPlayer } from "../src/simulation.js";
import { resolveMotion, bodyRadius } from "../src/collision.js";
const noop = () => {},
  ctx = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (o, k) => o[k] ?? noop },
  );
test("Rootjaw charge uses the physical player/core contact, can be dodged and obeys occlusion", async (t) => {
  const priorDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const scene = new T.Scene(),
    ocean = createAmazonOcean(scene),
    blocked = (a, b, radius = 0) =>
      castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
      null,
    enc = createEncounters(scene, {
      seabedHeight: ocean.heightAt,
      navigationBlocked: blocked,
      audio: { bitten: noop, biteLord: noop, bossAttack: noop },
      notify: noop,
      onDamage: noop,
      onBite: noop,
    });
  t.after(() => {
    enc.dispose();
    ocean.dispose();
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  });
  const results = [];
  for (const scenario of ["stand", "evade", "covered"])
    for (const fps of [20, 60]) {
      enc.reset(
        ["rootjaw"],
        {},
        AMAZON_BOSS_INSTANCES.filter((s) => s.kind === "rootjaw"),
      );
      const e = enc.bosses.find((e) => e.enabled),
        p = createPlayer(),
        pos = e.home.clone().add(new T.Vector3(0, 0, -65)),
        f = new T.Vector3(0, 0, 1);
      p.length = 30;
      p.invulnerable = 0;
      let hits = [],
        phases = [],
        dodge = false,
        maxHitCycle = 0;
      const dt = 1 / fps;
      for (let i = 0; i < fps * 24; i++) {
        p.invulnerable = Math.max(0, p.invulnerable - dt);
        const old = pos.clone();
        if (
          scenario === "evade" &&
          e.state.attackCount === 0 &&
          e.state.phase === "windup" &&
          e.state.timer >=
            e.state.phaseDuration - e.state.species.lockWindow + 0.05
        )
          dodge = true;
        if (dodge && e.state.attackCount <= 1) pos.x += 32 * dt;
        const opts = {
          radius: bodyRadius(p.length),
          length: p.length,
          forward: f,
        };
        pos.copy(
          resolveMotion(old, pos, {
            ...opts,
            colliders: [
              ...ocean.colliders,
              ...enc.bodyColliders(pos, p.length, old),
            ],
            floorHeight: (x, z) => ocean.heightAt(x, z) + 12,
          }).position,
        );
        const before = p.health;
        enc.update(dt, i * dt, p, pos, f, {
          blockedBetween: scenario === "covered" ? () => true : blocked,
          movementStart: old,
        });
        if (p.health < before)
          hits.push({
            t: i * dt,
            amount: before - p.health,
            phase: e.state.phase,
            cycle: e.state.attackCount,
            phaseHit: e.phaseHit,
          });
        pos.copy(
          resolveMotion(pos, pos, {
            ...opts,
            colliders: enc.bodyColliders(pos, p.length),
            floorHeight: (x, z) => ocean.heightAt(x, z) + 12,
          }).position,
        );
        if (phases.at(-1) !== e.state.phase) phases.push(e.state.phase);
        if (e.state.attackCount >= 2 && e.state.phase === "recover") break;
        if (p.dead) break;
      }
      results.push({ scenario, fps, health: p.health, hits, phases });
      if (scenario === "stand") {
        const chargeHits = hits.filter((h) => h.phase === "attack");
        // The expanded basin admits both complete charges. Each attack may
        // settle only one physical hit, even after invulnerability expires.
        assert.equal(chargeHits.length, 2);
        for (const cycle of [1, 2]) {
          const cycleHits = chargeHits.filter((hit) => hit.cycle === cycle);
          assert.equal(cycleHits.length, 1);
          assert.equal(cycleHits[0].amount, 42);
          assert.equal(cycleHits[0].phaseHit, true);
        }
        assert.equal(p.health, 16);
        assert.equal(phases.filter((s) => s === "attack").length, 2);
        assert.equal(phases.filter((s) => s === "recover").length, 2);
      } else {
        assert.deepEqual(hits, []);
        assert.equal(p.health, 100);
      }
    }
  await t.test(
    "Elevated prey stays reachable through two charges and the returning body keeps its shallow attitude",
    () => {
      enc.reset(
        ["rootjaw"],
        {},
        AMAZON_BOSS_INSTANCES.filter((s) => s.kind === "rootjaw"),
      );
      const e = enc.bosses.find((b) => b.enabled),
        player = createPlayer();
      const pos = e.home.clone().add(new T.Vector3(0, 32, -70)),
        forward = new T.Vector3(0, 0, -1);
      const facing = new T.Vector3(),
        last = e.mesh.position.clone();
      const phases = new Set();
      let cycles = 0,
        prev = "";
      player.length = 25;
      player.invulnerable = 100;
      for (let i = 0; i < 32 * 30; i++) {
        if (i === 22 * 30) pos.copy(e.home).addScaledVector(forward, -400);
        enc.update(1 / 30, i / 30, player, pos, forward, {
          blockedBetween: blocked,
          movementStart: pos,
        });
        const phase = e.state.phase;
        phases.add(phase);
        if (phase === "recover" && prev !== phase) cycles++;
        prev = phase;
        facing.copy(forward).applyQuaternion(e.mesh.quaternion);
        assert.ok(Math.abs(Math.asin(facing.y)) <= 0.32 + 1e-6);
        if (last.distanceToSquared(e.mesh.position) > 1e-8)
          assert.ok(
            last.sub(e.mesh.position).normalize().dot(facing) < -0.99999,
          );
        last.copy(e.mesh.position);
      }
      assert.ok(cycles >= 2);
      assert.ok(phases.has("return") && phases.has("dormant"));
    },
  );
});

test("Rootjaw's amber jaw marks follow its locked axis and the lunge brakes at the same distance at 20/60 Hz", async () => {
  const { createRootjawAmbushFx, rootjawRushDistance } = await import(
    "../src/rootjaw_ambush.js"
  );
  const scene = new T.Scene(),
    fx = createRootjawAmbushFx(scene);
  const e = {
    state: {
      species: {
        length: 49,
        chargeSpeed: 85,
        attackDuration: 1.65,
        lockWindow: 0.7,
      },
      phaseDuration: 2,
      timer: 0.4,
    },
    attackOrigin: new T.Vector3(8, -360, 50),
    heading: new T.Vector3(0.44, 0.12, -0.87).normalize(),
    mesh: new T.Group(),
  };
  e.lockTarget = e.attackOrigin.clone().addScaledVector(e.heading, 76);
  fx.update(e, true, false, 0.4, false);
  scene.updateMatrixWorld(true);
  const [rails, teeth, silt] = fx.group.children;
  const trackedColor = teeth.material.color.getHex();
  e.state.timer = 1.4;
  fx.update(e, true, false, 1.4, false);
  scene.updateMatrixWorld(true);
  assert.notEqual(teeth.material.color.getHex(), trackedColor);
  const p = rails.geometry.attributes.position,
    v = new T.Vector3();
  for (const i of [24, 25, 50, 51]) {
    v.fromBufferAttribute(p, i);
    rails.localToWorld(v);
    assert.ok(Math.abs(v.sub(e.attackOrigin).dot(e.heading) - 76) < 0.001);
  }
  fx.update(e, false, true, 2, false);
  assert.ok(!rails.visible && !teeth.visible && silt.visible);
  assert.equal(silt.count, 34);
  fx.update(e, false, true, 2, true);
  assert.ok(silt.count < 34);
  fx.update(e, false, false, 3, true);
  assert.equal(fx.group.visible, false);
  const distances = [];
  for (const fps of [20, 60]) {
    e.state.phaseDuration = 1.65;
    let length = 0,
      brake = 0,
      full = 0;
    for (let frame = 1; frame <= Math.ceil(1.65 * fps); frame++) {
      const start = Math.min((frame - 1) / fps, 1.65),
        end = Math.min(frame / fps, 1.65);
      e.state.timer = end;
      const step = rootjawRushDistance(e.state, end - start);
      if (end < 0.85 && start > 0.4)
        full = Math.max(full, step / (end - start));
      if (start > 1.55) brake = Math.max(brake, step / (end - start));
      length += step;
    }
    assert.ok(brake < full * 0.4);
    distances.push(length);
  }
  assert.ok(Math.abs(distances[0] - distances[1]) < 1e-6);
  for (const node of [rails, teeth, silt]) {
    node.geometry.dispose();
    node.material.dispose();
  }
});

test("Rootjaw settles its tail when the locked ambush stops, then thrusts again on real travel", async () => {
  const { createCreature } = await import("../src/creatures.js");
  for (const fps of [20, 60]) {
    const dt = 1 / fps;
    const mesh = createCreature("rootjaw", 49, 9);
    const { bones } = mesh.userData.hfRig;
    const tip = bones.find((b) => b.name === "rootjaw_axis_5");
    const head = mesh.userData.mouthAnchors[0];
    const headAtRest = head.getWorldPosition(new T.Vector3());
    let elapsed = 0;
    function sample(duration, swimSpeed, phase, effort) {
      mesh.userData.setBossPhase(phase);
      const points = [];
      for (let i = 0; i < Math.round(duration * fps); i++) {
        elapsed += dt;
        mesh.userData.setSwimTravel(swimSpeed * dt, dt);
        mesh.userData.animate(elapsed, effort);
        mesh.updateMatrixWorld(true);
        points.push(tip.getWorldPosition(new T.Vector3()).x);
        assert.ok(
          head.getWorldPosition(new T.Vector3()).distanceTo(headAtRest) < 1e-8,
        );
      }
      return Math.max(...points) - Math.min(...points);
    }
    assert.ok(sample(2, 35, "hunt", 1.2) > 2);
    sample(1.3, 10, "windup", 1.2);
    assert.ok(sample(0.7, 0, "windup", 1.2) < 1);
    const settled = tip.getWorldPosition(new T.Vector3());
    mesh.userData.setSwimTravel(0, 0);
    mesh.userData.animate(elapsed, 2.5);
    assert.ok(tip.getWorldPosition(new T.Vector3()).distanceTo(settled) < 1e-8);
    assert.ok(sample(1.4, 85, "attack", 2.5) > 4);
    mesh.userData.resetSwimTravel();
    mesh.userData.disposeLocalMotion();
  }
});

test("Rootjaw marks the reachable muzzle line while an out-of-plane target remains above", async () => {
  const { alignRootjawCharge, rootjawFacesTarget } = await import(
    "../src/rootjaw_ambush.js"
  );
  const mesh = new T.Group();
  mesh.position.set(7, -200, 33);
  mesh.rotation.x = 0.14;
  const e = {
    mesh,
    heading: new T.Vector3(),
    attackOrigin: new T.Vector3(),
    lockTarget: mesh.position.clone().add(new T.Vector3(0, 60, -22)),
    motion: { target: new T.Vector3(), candidate: new T.Vector3() },
  };
  const straightAhead = new T.Vector3(0, 0, -1).applyQuaternion(
    mesh.quaternion,
  );
  assert.equal(rootjawFacesTarget(e, e.lockTarget), false);
  const distance = mesh.position.distanceTo(e.lockTarget);
  alignRootjawCharge(e);
  assert.ok(e.heading.distanceTo(straightAhead) < 1e-8);
  assert.ok(e.attackOrigin.distanceTo(mesh.position) < 1e-8);
  assert.ok(Math.abs(e.lockTarget.distanceTo(mesh.position) - distance) < 1e-8);
  assert.ok(rootjawFacesTarget(e, e.lockTarget));
});
