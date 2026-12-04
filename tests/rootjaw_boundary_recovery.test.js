import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEncounters } from "../src/encounters.js";
import { AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import { createAmazonHeightSampler } from "../src/amazon_config.js";
import { lordMoveClear } from "../src/lord_navigation.js";
import {
  moveLordOnSwimArc,
  resetScyllaNavigation,
} from "../src/scylla_navigation.js";
import { ROOTJAW_SWIM } from "../src/rootjaw_ambush.js";
import { castSegment } from "../src/collision.js";
import { createPlayer, tickVitals } from "../src/simulation.js";
import { hitBossWithTorpedo } from "../src/boss_rules.js";

const noop = () => {};
function fixture(t) {
  const previousDocument = globalThis.document,
    context = new Proxy(
      {
        createRadialGradient: () => ({ addColorStop: noop }),
        createLinearGradient: () => ({ addColorStop: noop }),
      },
      { get: (object, key) => object[key] ?? noop },
    );
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new T.Scene(),
    heightAt = createAmazonHeightSampler(),
    obstacles = [],
    stats = { queries: 0 },
    blocked = (a, b, radius = 0) => (
      stats.queries++,
      Boolean(castSegment(a, b, obstacles, radius))
    ),
    encounters = createEncounters(scene, {
      seabedHeight: heightAt,
      groundHeightAt: heightAt,
      navigationBlocked: blocked,
      audio: { bitten: noop, biteLord: noop, bossAttack: noop },
      notify: noop,
      onDamage: noop,
      onBite: noop,
    });
  encounters.reset(
    ["rootjaw"],
    {},
    AMAZON_BOSS_INSTANCES.filter((entry) => entry.kind === "rootjaw"),
  );
  const entry = encounters.bosses.find((entry) => entry.enabled);
  entry.mesh.position.copy(entry.home).add(new T.Vector3(0, 0, -206.9));
  entry.mesh.quaternion.identity();
  entry.heading.set(0, 0, -1);
  resetScyllaNavigation(entry);
  t.after(() => {
    encounters.dispose();
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  return { entry, encounters, heightAt, blocked, obstacles, stats };
}

test("a real Rootjaw at a legal outward Amazon boundary can retreat without rotating or crossing its body limit", (t) => {
  const f = fixture(t),
    e = f.entry,
    start = e.mesh.position.clone(),
    direction = e.home.clone().sub(start).normalize(),
    initialRotation = e.mesh.quaternion.clone();
  assert.equal(
    lordMoveClear(e, start, start, initialRotation, f.heightAt, f.blocked),
    true,
  );
  for (let i = 0; i < 20; i++)
    moveLordOnSwimArc(e, direction, 3.4, 0.05, f.heightAt, f.blocked);
  assert.ok(
    e.mesh.position.distanceTo(start) > 1,
    "a clear backward exit must break the outward-facing deadlock",
  );
  assert.ok(e.mesh.position.distanceTo(e.home) < start.distanceTo(e.home));
  assert.ok(
    e.mesh.quaternion.angleTo(initialRotation) < 1e-8,
    "straight retreat cannot spin the body",
  );
});

for (const fps of [20, 30, 60]) {
  test(`real Amazon Rootjaw resumes a forward arc after bounded retreat at ${fps} Hz`, (t) => {
    const f = fixture(t),
      e = f.entry,
      dt = 1 / fps,
      before = new T.Vector3(),
      oldQ = new T.Quaternion(),
      forward = new T.Vector3(),
      attitude = new T.Euler(0, 0, 0, "YXZ");
    let retreat = 0,
      forwardTravel = 0;
    for (let frame = 0; frame < 45 * fps; frame++) {
      before.copy(e.mesh.position);
      oldQ.copy(e.mesh.quaternion);
      const wanted = e.home.clone().sub(before).normalize();
      moveLordOnSwimArc(e, wanted, 3.4, dt, f.heightAt, f.blocked);
      const delta = e.mesh.position.clone().sub(before),
        distance = delta.length();
      forward.set(0, 0, -1).applyQuaternion(oldQ);
      assert.ok(distance <= ROOTJAW_SWIM.boundaryRecovery.speed * dt + 1e-7);
      assert.ok(e.mesh.position.distanceTo(e.home) <= e.radius + 22 + 1e-7);
      assert.equal(
        lordMoveClear(
          e,
          before,
          e.mesh.position,
          e.mesh.quaternion,
          f.heightAt,
          f.blocked,
          oldQ,
        ),
        true,
      );
      attitude.setFromQuaternion(e.mesh.quaternion, "YXZ");
      assert.ok(
        Math.abs(attitude.z) < 1e-7 &&
          Math.abs(attitude.x) <= ROOTJAW_SWIM.pitchLimit + 1e-7,
      );
      if (delta.dot(forward) < -1e-8) {
        retreat += distance;
        assert.ok(oldQ.angleTo(e.mesh.quaternion) < 1e-7);
      } else forwardTravel += distance;
    }
    assert.ok(
      retreat > 0 &&
        retreat <=
          e.state.species.length *
            ROOTJAW_SWIM.boundaryRecovery.maxDistanceLengths +
            1e-6,
    );
    assert.ok(
      forwardTravel > 20,
      "a completed backoff must restore ordinary forward swimming",
    );
    assert.ok(e.mesh.position.distanceTo(e.home) < e.radius);
  });
}

test("a newly obstructed retreat stops at the real body sweep and retries after the obstruction leaves", (t) => {
  const f = fixture(t),
    e = f.entry,
    wanted = e.home.clone().sub(e.mesh.position).normalize();
  moveLordOnSwimArc(e, wanted, 3.4, 0.05, f.heightAt, f.blocked);
  const position = e.mesh.position.clone(),
    rotation = e.mesh.quaternion.clone();
  // A later body can enter an already planned escape. All actual movement must be checked again.
  for (let i = 0; i < 10; i++)
    moveLordOnSwimArc(e, wanted, 3.4, 0.05, f.heightAt, () => true);
  assert.deepEqual(e.mesh.position, position);
  assert.deepEqual(e.mesh.quaternion.toArray(), rotation.toArray());
  for (let i = 0; i < 40; i++)
    moveLordOnSwimArc(e, wanted, 3.4, 0.05, f.heightAt, f.blocked);
  assert.ok(e.mesh.position.distanceTo(position) > 1);
});

test("a genuinely sealed legal body cannot tunnel or retry its full planning every frame", (t) => {
  const f = fixture(t),
    e = f.entry,
    box = new T.Box3(),
    centre = new T.Vector3();
  for (const probe of e.navigation.probes) {
    centre
      .set(probe.x, probe.y, probe.z)
      .multiplyScalar(e.state.species.length)
      .add(e.mesh.position);
    box.expandByPoint(centre.clone().addScalar(probe.radius + 0.05));
    box.expandByPoint(centre.clone().addScalar(-probe.radius - 0.05));
  }
  for (const axis of ["x", "y", "z"])
    for (const side of [-1, 1]) {
      const wallCentre = box.getCenter(new T.Vector3()),
        halfSize = box
          .getSize(new T.Vector3())
          .multiplyScalar(0.5)
          .addScalar(5);
      wallCentre[axis] = (side < 0 ? box.min[axis] : box.max[axis]) + side * 2;
      halfSize[axis] = 2;
      f.obstacles.push({
        type: "box",
        x: wallCentre.x,
        y: wallCentre.y,
        z: wallCentre.z,
        halfSize,
      });
    }
  const start = e.mesh.position.clone(),
    rotation = e.mesh.quaternion.clone(),
    wanted = e.home.clone().sub(start).normalize();
  assert.equal(
    lordMoveClear(e, start, start, rotation, f.heightAt, f.blocked),
    true,
  );
  f.stats.queries = 0;
  moveLordOnSwimArc(e, wanted, 3.4, 1 / 60, f.heightAt, f.blocked);
  const firstPlan = f.stats.queries;
  for (let i = 1; i < 600; i++)
    moveLordOnSwimArc(e, wanted, 3.4, 1 / 60, f.heightAt, f.blocked);
  assert.deepEqual(e.mesh.position, start);
  assert.deepEqual(e.mesh.quaternion.toArray(), rotation.toArray());
  assert.ok(
    f.stats.queries <=
      firstPlan *
        (Math.ceil(10 / ROOTJAW_SWIM.boundaryRecovery.retryDelay) + 1),
  );
});

test("pause and expedition reset cannot advance or retain a pending retreat", (t) => {
  const f = fixture(t),
    e = f.entry,
    wanted = e.home.clone().sub(e.mesh.position).normalize();
  moveLordOnSwimArc(e, wanted, 3.4, 0.05, f.heightAt, f.blocked);
  const state = e.navigation.scyllaRoute.boundaryRecovery,
    before = {
      remaining: state.remaining,
      travelled: state.travelled,
      position: e.mesh.position.toArray(),
    };
  moveLordOnSwimArc(e, wanted, 3.4, 0, f.heightAt, f.blocked);
  assert.deepEqual(
    {
      remaining: state.remaining,
      travelled: state.travelled,
      position: e.mesh.position.toArray(),
    },
    before,
  );
  resetScyllaNavigation(e);
  assert.equal(state.remaining, 0);
  assert.equal(state.travelled, 0);
  assert.equal(state.retryIn, 0);
  e.mesh.position.copy(e.home);
  moveLordOnSwimArc(
    e,
    new T.Vector3(0, 0, -1),
    3.4,
    0.05,
    f.heightAt,
    f.blocked,
  );
  assert.ok(
    e.mesh.position.z < e.home.z,
    "a new clear route cannot continue an old reverse command",
  );
});

test("swim profiles without the explicit Rootjaw recovery opt-in retain their existing behavior", (t) => {
  const f = fixture(t),
    e = f.entry,
    start = e.mesh.position.clone();
  e.mesh.userData.swimArcProfile = {
    ...ROOTJAW_SWIM,
    boundaryRecovery: undefined,
  };
  for (let i = 0; i < 20; i++)
    moveLordOnSwimArc(
      e,
      new T.Vector3(0, 0, 1),
      3.4,
      0.05,
      f.heightAt,
      f.blocked,
    );
  assert.deepEqual(e.mesh.position, start);
  assert.equal(e.navigation.scyllaRoute.boundaryRecovery, undefined);
});

test("a spent real Rootjaw can reach another actual attack/recovery opening after escaping the boundary", (t) => {
  const f = fixture(t),
    e = f.entry,
    player = createPlayer("mechanical_shark", 26.9),
    position = e.home.clone().add(new T.Vector3(0, 28, -160)),
    forward = new T.Vector3(0, 0, -1);
  assert.equal(hitBossWithTorpedo(player, e.state).hit, true);
  assert.equal(e.state.openingSpent, true);
  let attack = false,
    reopened = false;
  for (let i = 0; i < 45 * 30 && !player.dead; i++) {
    tickVitals(player, 1 / 30);
    f.encounters.update(1 / 30, player.elapsed, player, position, forward, {
      blockedBetween: f.blocked,
    });
    attack ||= e.state.phase === "attack";
    if (
      attack &&
      (e.state.validatedHits > 1 ||
        (e.state.phase === "recover" && !e.state.openingSpent))
    ) {
      reopened = true;
      break;
    }
  }
  assert.equal(attack, true);
  assert.equal(
    reopened,
    true,
    "recovery must come from a real attack cycle, without clearing the spent flag as a shortcut",
  );
});
