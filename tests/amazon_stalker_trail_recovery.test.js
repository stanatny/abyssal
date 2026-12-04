import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Quaternion, Group } from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { createStalkerRecoveryTrail } from "../src/amazon_stalker_stall_recovery.js";
import { createStalkerNavigation } from "../src/amazon_stalker_navigation.js";
import { castSegment } from "../src/collision.js";

test("a bounded real-pose journal retains more than100m even at120Hz slow recovery speed", () => {
  for (const hz of [60, 120]) {
    const trail = createStalkerRecoveryTrail({ clear: () => true }),
      rotation = new Quaternion();
    for (let frame = 0; frame <= 40 * hz; frame++)
      trail.record(new Vector3(0, -100, (-3 * frame) / hz), rotation);
    const poses = trail.snapshot();
    assert.equal(trail.count, Math.min(4096, 40 * hz + 1));
    assert.ok(poses[0].position[2] - poses.at(-1).position[2] >= 100);
    assert.ok(trail.count <= 4096);
  }
});

test("a slightly nonunit stationary quaternion and its opposite sign cannot evict real movement history", () => {
  const trail = createStalkerRecoveryTrail({ clear: () => true }),
    position = new Vector3(0, -100, 0),
    q = new Quaternion(
      0.05446428908570866,
      -0.8557361891013445,
      0.035817615769901535,
      0.5132896981990325,
    );
  assert.ok(
    q.angleTo(q) > 1e-7,
    "Keep the actual floating-point self-comparison regression",
  );
  trail.record(position, q);
  position.z = -20;
  trail.record(position, q);
  for (let frame = 0; frame < 10000; frame++) {
    const sign = frame % 2 ? -1 : 1;
    trail.record(
      position,
      new Quaternion(q.x * sign, q.y * sign, q.z * sign, q.w * sign),
    );
  }
  assert.equal(trail.count, 2);
  assert.deepEqual(trail.snapshot()[0].position, [0, -100, 0]);
  assert.equal(trail.begin(position, q, 12), true);
  trail.stop();
  trail.record(
    position,
    q
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1e-6)),
  );
  assert.equal(
    trail.count,
    3,
    "Preserve genuine turns above the stated angular tolerance",
  );
});

test("partial replay stops and resumes at the shortened journal endpoint without teleporting or recording its own loop", () => {
  let queries = 0;
  const trail = createStalkerRecoveryTrail({
      clear() {
        queries++;
        return true;
      },
    }),
    position = new Vector3(0, -100, 0),
    rotation = new Quaternion();
  trail.record(position, rotation);
  position.z = -1;
  trail.record(position, rotation);
  assert.equal(trail.begin(position, rotation), true);
  assert.equal(trail.step(0, position, rotation), false);
  assert.equal(queries, 0);
  trail.step(0.05, position, rotation);
  assert.ok(Math.abs(position.z + 0.85) < 1e-9);
  trail.record(new Vector3(100, 0, 0), rotation);
  assert.equal(
    trail.count,
    2,
    "An active replay cannot append a fake forward loop",
  );
  trail.stop();
  assert.equal(trail.begin(position, rotation), true);
  trail.step(0.05, position, rotation);
  assert.ok(Math.abs(position.z + 0.7) < 1e-9);
  for (let i = 0; i < 20; i++) trail.step(0.05, position, rotation);
  assert.equal(trail.active, false);
  assert.ok(position.length() === 100 && position.z === 0);
  assert.equal(trail.count, 1);
  trail.reset();
  assert.equal(trail.count, 0);
  assert.equal(trail.begin(position, rotation), false);
});

test("live obstructions freeze the existing pose and retry remains a caller-controlled bounded operation", () => {
  let blocked = true,
    calls = 0;
  const trail = createStalkerRecoveryTrail({
      clear() {
        calls++;
        return !blocked;
      },
    }),
    position = new Vector3(0, -100, 0),
    rotation = new Quaternion();
  trail.record(position, rotation);
  position.z = -1;
  rotation.setFromAxisAngle(new Vector3(0, 1, 0), 0.1);
  trail.record(position, rotation);
  trail.begin(position, rotation);
  const before = position.clone(),
    q = rotation.clone();
  assert.equal(trail.step(0.05, position, rotation), false);
  assert.ok(position.equals(before) && rotation.equals(q));
  for (let i = 0; i < 100; i++) trail.step(0.05, position, rotation);
  assert.equal(
    calls,
    1,
    "A failed segment does not query again until a new begin",
  );
  blocked = false;
  assert.equal(trail.begin(position, rotation), true);
  trail.step(0.05, position, rotation);
  assert.ok(position.distanceTo(before) <= 0.15 + 1e-10);
  assert.ok(rotation.angleTo(q) <= 0.22 * 0.05 + 1e-10);
});

test("synchronous full-body replay checks the real transition rather than an artificial turn at the previous point", () => {
  const bank = [
      {
        type: "box",
        kind: "river_bank",
        x: 562,
        y: -448,
        z: -1554,
        halfSize: { x: 166, y: 482, z: 4.1 },
      },
    ],
    nav = createStalkerNavigation({
      length: 60,
      radius: 25.2,
      heightAt: () => -900,
      blocked: (a, b, r) => Boolean(castSegment(a, b, bank, r)),
      baked: null,
    }),
    from = new Vector3(
      366.64167213465964,
      -133.22979600577568,
      -1581.9825236386732,
    ),
    to = new Vector3(366.5553123434532, -133.240991755912, -1582.0720004775592),
    oldQ = new Quaternion(
      0.017396107519259824,
      -0.9262896050638544,
      0.04137541179699067,
      0.37412968111666384,
    ),
    q = new Quaternion(
      0.017927232465915557,
      -0.9246550202284839,
      0.041690536948631465,
      0.37809206158197706,
    ),
    direction = new Vector3(0, 0, -1).applyQuaternion(q);
  try {
    assert.equal(
      nav.clearPose(from, new Vector3(0, 0, -1).applyQuaternion(oldQ)),
      true,
    );
    assert.equal(nav.clearPose(to, direction), true);
    assert.equal(
      nav.clearSegment(from, to, direction),
      false,
      "Holding the final heading at the old point invents a different colliding trajectory",
    );
    assert.equal(nav.clearPoseTransition(from, to, oldQ, q), true);
    bank[0].halfSize.x += 0.1;
    assert.equal(
      nav.clearPoseTransition(from, to, oldQ, q),
      false,
      "Do not reuse historical legality after real geometry changes",
    );
  } finally {
    nav.dispose();
  }
});

test("matching legal endpoints cannot conceal an obstacle swept by an intermediate rotated capsule", () => {
  const position = new Vector3(0, -100, -1200),
    walls = [
      {
        type: "box",
        x: 0,
        y: -100,
        z: -1231.1,
        halfSize: { x: 0.05, y: 100, z: 0.01 },
      },
    ],
    oldQ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -0.28),
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.28),
    nav = createStalkerNavigation({
      length: 60,
      radius: 25.2,
      heightAt: () => -900,
      blocked: (a, b, r) => Boolean(castSegment(a, b, walls, r)),
      baked: null,
    });
  try {
    assert.equal(
      nav.clearPose(position, new Vector3(0, 0, -1).applyQuaternion(oldQ)),
      true,
    );
    assert.equal(
      nav.clearPose(position, new Vector3(0, 0, -1).applyQuaternion(q)),
      true,
    );
    assert.equal(nav.clearPoseTransition(position, position, oldQ, q), false);
    assert.equal(
      nav.clearPoseTransition(
        position,
        position,
        oldQ,
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 2),
      ),
      false,
      "Excessive transition work is rejected rather than unbounded",
    );
  } finally {
    nav.dispose();
  }
});

async function followAuthoredRoute(points, colliders = []) {
  const blocked = (a, b, radius = 0) =>
      Boolean(castSegment(a, b, colliders, radius)),
    nav = createStalkerNavigation({
      length: C.length,
      radius: C.length * 0.42,
      heightAt: () => -900,
      blocked,
      baked: null,
    }),
    stalker = createAmazonStalker(new Group(), {
      createModel() {
        const model = createIpupiara();
        model.userData.prepareMaterials = async () => true;
        return model;
      },
      random: () => 0,
      createNavigation: () => ({
        points,
        *prepareSteps() {
          yield "authored-legal-polyline";
        },
        clearPose: nav.clearPose,
        clearSegment: nav.clearSegment,
        clearPoseTransition: nav.clearPoseTransition,
        route: () => points.slice(1).map((p) => p.clone()),
        roamTarget: () => points.at(-1).clone(),
      }),
    });
  try {
    for (let i = 1; i < points.length; i++)
      assert.equal(nav.clearSegment(points[i - 1], points[i]), true);
    await stalker.prepare({
      heightAt: () => -900,
      blocked,
      yieldFrame: async () => {},
    });
    const context = {
        player: { length: 3 },
        position: new Vector3(0, -18, 75),
        playerForward: new Vector3(0, 0, -1),
        speed: 0,
        boosting: false,
        ink: 0,
        blocked,
        heightAt: () => -900,
      },
      nearest = points.map(() => Infinity);
    let stationaryHeadingProgress = 0;
    for (let frame = 0; frame < 800; frame++) {
      const previous = stalker.mesh.position.clone(),
        q = stalker.mesh.quaternion.clone();
      stalker.update(0.05, context);
      const direction = new Vector3(0, 0, -1).applyQuaternion(
          stalker.mesh.quaternion,
        ),
        step = previous.distanceTo(stalker.mesh.position),
        turn = q.angleTo(stalker.mesh.quaternion);
      assert.equal(nav.clearPose(stalker.mesh.position, direction), true);
      assert.ok(step <= C.cruiseSpeed * 0.05 + 1e-7);
      assert.ok(turn <= C.turnRate * 0.05 + 1e-7);
      if (step < 1e-8) stationaryHeadingProgress += turn;
      points.forEach(
        (p, i) =>
          (nearest[i] = Math.min(
            nearest[i],
            p.distanceTo(stalker.mesh.position),
          )),
      );
      if (nearest.at(-1) < 0.05)
        return {
          nearest,
          stationaryHeadingProgress,
          elapsed: stalker.state.clock,
        };
    }
    assert.fail(
      `The actually reachable route did not complete: ${JSON.stringify({ nearest, position: stalker.mesh.position.toArray() })}`,
    );
  } finally {
    stalker.dispose();
    nav.dispose();
  }
}

test("roaming reaches a narrow legal elbow before a guarded bounded turn instead of cutting14m before it", async () => {
  const points = [
      new Vector3(-200, -100, -1000),
      new Vector3(-200, -100, -1200),
      new Vector3(-20, -100, -1200),
    ],
    walls = [
      {
        type: "box",
        x: -245,
        y: -100,
        z: -1200,
        halfSize: { x: 5, y: 150, z: 1000 },
      },
      {
        type: "box",
        x: 0,
        y: -100,
        z: -1245,
        halfSize: { x: 1000, y: 150, z: 5 },
      },
      {
        type: "box",
        x: 420,
        y: -100,
        z: -80,
        halfSize: { x: 580, y: 150, z: 1080 },
      },
    ],
    result = await followAuthoredRoute(points, walls);
  assert.ok(result.nearest[1] < 0.05 && result.nearest[2] < 0.05);
  assert.ok(
    result.stationaryHeadingProgress > 1,
    "A stopped turn must make actual bounded heading progress",
  );
});

test("exact roaming arrival remains reachable at the baked maximum pitch and does not invent vertical graph edges", async () => {
  const start = new Vector3(-200, -200, -1000),
    end = start
      .clone()
      .add(new Vector3(0, Math.sin(0.62) * 100, -Math.cos(0.62) * 100)),
    nav = createStalkerNavigation({
      length: C.length,
      radius: C.length * 0.42,
      heightAt: () => -900,
      baked: null,
    });
  assert.equal(
    nav.clearSegment(start, start.clone().add(new Vector3(0, 60, 0))),
    false,
  );
  nav.dispose();
  const result = await followAuthoredRoute([start, end]);
  assert.ok(result.nearest[1] < 0.05 && result.elapsed < 15);
});
