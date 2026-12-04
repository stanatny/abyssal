import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createStalkerNavigation } from "../src/amazon_stalker_navigation.js";
import { selectAmazonStalkerWaypoint } from "../src/amazon_stalker_habitat.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { castSegment } from "../src/collision.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";

const DT = 0.04;

// 保留真实模型与生产胶囊/海床检查；小型作者航图只省去整张雨林的构造。
async function fixture({
  walls = true,
  sealed = false,
  facingAway = false,
  hidden = false,
  wallDistance = C.length * 0.52 + 3.12,
  onPose = null,
} = {}) {
  const start = new T.Vector3(-200, -100, -600);
  const goal = start.clone().add(new T.Vector3(0, 0, facingAway ? -250 : 250));
  const colliders = [
    {
      type: "box",
      x: -200,
      y: -100,
      z: -600 + (facingAway ? wallDistance : -wallDistance),
      halfSize: { x: 170, y: 150, z: 3 },
    },
  ];
  if (sealed) {
    // 保留原44m夹室的鼻尾余量，不能让长大后的初姿先穿墙再被prepare换到别处。
    const halfRoom = C.length * 0.52 + 5.12;
    colliders.length = 0;
    for (const side of [-1, 1]) {
      colliders.push({
        type: "box",
        x: -200 + side * halfRoom,
        y: -100,
        z: -600,
        halfSize: { x: 2, y: 100, z: halfRoom + 2 },
      });
      colliders.push({
        type: "box",
        x: -200,
        y: -100,
        z: -600 + side * halfRoom,
        halfSize: { x: halfRoom + 2, y: 100, z: 2 },
      });
    }
  }
  let enabled = walls;
  const bodies = [];
  const blocked = (a, b, radius = 0) =>
    enabled && castSegment(a, b, colliders, radius) !== null;
  const nav = createStalkerNavigation({
    length: C.length,
    radius: C.length * 0.42,
    heightAt: () => -900,
    blocked,
    baked: null,
  });
  const points = [start.clone(), goal.clone()],
    calls = [];
  let stalker;
  stalker = createAmazonStalker(new T.Group(), {
    createModel() {
      const mesh = createIpupiara();
      mesh.userData.prepareMaterials = async () => true;
      return mesh;
    },
    random: () => 0,
    concealment: {
      query(_p, _l, { out }) {
        Object.assign(out, { covered: hidden });
      },
    },
    createNavigation: () => ({
      points,
      *prepareSteps() {
        yield "controlled-authored-graph";
      },
      clearPose: onPose
        ? (point, direction) => {
            const result = nav.clearPose(point, direction);
            onPose(point, direction, result, stalker);
            return result;
          }
        : nav.clearPose,
      clearSegment: nav.clearSegment,
      clearPoseTransition: nav.clearPoseTransition,
      route(from, to) {
        calls.push(stalker.state.clock);
        return nav.clearSegment(from, to) ? [to.clone()] : [];
      },
      roamTarget: (from, random) =>
        selectAmazonStalkerWaypoint(points, from, { random })?.clone() || null,
    }),
  });
  const context = {
    player: { length: 3 },
    position: new T.Vector3(0, -18, 100),
    movementStart: new T.Vector3(0, -18, 100),
    playerForward: new T.Vector3(0, 0, -1),
    speed: hidden ? 5 : 12,
    boosting: false,
    ink: 0,
    blocked,
    heightAt: () => -900,
    movementBodies: () => bodies,
  };
  assert.equal(
    nav.clearPose(start, new T.Vector3(0, 0, -1)),
    true,
    "The authored starting pose must fit the complete current body",
  );
  await stalker.prepare({
    heightAt: context.heightAt,
    blocked,
    movementBodies: context.movementBodies,
    yieldFrame: async () => {},
  });
  assert.ok(
    stalker.mesh.position.equals(start),
    "Preparation must not replace an invalid fixture with its distant goal",
  );
  let travel = 0,
    reverse = 0;
  function step(seconds) {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const before = stalker.mesh.position.clone(),
        q = stalker.mesh.quaternion.clone(),
        wasRetracing = stalker.retracing;
      stalker.update(DT, context);
      const forward = new T.Vector3(0, 0, -1).applyQuaternion(
        stalker.mesh.quaternion,
      );
      const delta = stalker.mesh.position.clone().sub(before),
        distance = delta.length();
      assert.ok(
        Math.abs(stalker.speed - distance / DT) < 1e-8,
        "The public speed and animation effort must follow resolved movement",
      );
      travel += distance;
      if (delta.dot(forward) < -1e-7) reverse += distance;
      if (distance > 1e-8) {
        assert.ok(
          Math.abs(delta.clone().normalize().dot(forward)) >
            (wasRetracing || stalker.retracing
              ? Math.cos(Math.max(C.turnRate, C.chaseTurnRate) * DT + 1e-5)
              : 0.99999),
          "Forward and checked reverse strokes cannot slide sideways",
        );
        if (stalker.state.phase === "chase" && delta.dot(forward) > 0) {
          const oldForward = new T.Vector3(0, 0, -1).applyQuaternion(q);
          assert.ok(
            distance + 1e-6 >= C.chaseTurnRadius * oldForward.angleTo(forward),
            "Forward pursuit retains the minimum curvature radius",
          );
        }
      }
      assert.ok(
        distance <= C.chaseSpeed * DT + 1e-8,
        "No recovery teleport or speed increase",
      );
      assert.ok(
        q.angleTo(stalker.mesh.quaternion) <=
          Math.max(C.turnRate, C.chaseTurnRate) * DT + 1e-8,
        "No instant body turn",
      );
      assert.equal(
        nav.clearPose(stalker.mesh.position, forward),
        true,
        "The complete posed navigation capsule stays outside the wall",
      );
      for (const obstacle of bodies)
        for (const body of stalker.bodyColliders()) {
          const local = new T.Vector3(
            body.x - obstacle.x,
            body.y - obstacle.y,
            body.z - obstacle.z,
          ).applyQuaternion(obstacle.rotation.clone().invert());
          assert.ok(
            (local.x / obstacle.axes.x) ** 2 +
              (local.y / obstacle.axes.y) ** 2 +
              (local.z / obstacle.axes.z) ** 2 >=
              1,
            "Every recovery step retains the other giant's real ellipsoid",
          );
        }
    }
  }
  return {
    stalker,
    context,
    nav,
    bodies,
    calls,
    start,
    goal,
    step,
    travel: () => travel,
    reverse: () => reverse,
    open: () => {
      enabled = false;
    },
    dispose() {
      stalker.dispose();
      nav.dispose();
    },
  };
}

test("a valid near-wall pose reconnects a legal return route instead of waiting forever without a goal", async () => {
  const h = await fixture();
  try {
    assert.equal(h.nav.clearSegment(h.start, h.goal), true);
    h.step(16);
    assert.ok(
      h.travel() > 12,
      "Local recovery must leave the wall while route retries retain their finite delay",
    );
    assert.ok(
      h.stalker.mesh.position.z > h.start.z + 8,
      "It must resume the authored route after making room to turn",
    );
    assert.ok(
      h.calls.length < 14,
      "Recovery cannot restore per-frame global pathfinding",
    );
    assert.equal(h.stalker.state.phase, "roam");
    assert.equal(h.stalker.staggered, false);
  } finally {
    h.dispose();
  }
});

test("free swimming and a wall already behind the swimmer need no reverse recovery", async () => {
  for (const options of [{ walls: false }, { facingAway: true }]) {
    const h = await fixture(options);
    try {
      h.step(12);
      assert.ok(h.travel() > 100);
      assert.equal(h.reverse(), 0);
    } finally {
      h.dispose();
    }
  }
});

test("a sealed space retains geometry and retry budgets without relocating the giant", async () => {
  const h = await fixture({ sealed: true });
  try {
    h.step(20);
    assert.ok(h.stalker.mesh.position.distanceTo(h.start) < 12);
    assert.ok(
      h.calls.length <= 12,
      "A sealed route keeps the two-second roaming backoff",
    );
    assert.ok(h.stalker.state.clock > 19.9);
    assert.equal(h.stalker.staggered, false);
  } finally {
    h.dispose();
  }
});

test("local recovery respects a real dynamic ellipsoid and resumes after that obstruction leaves", async () => {
  const h = await fixture();
  try {
    const obstacle = {
      type: "ellipsoid",
      x: -200,
      y: -100,
      z: h.start.z + C.length * 0.52 + 13.12,
      axes: { x: 100, y: 100, z: 12 },
      rotation: new T.Quaternion(),
    };
    h.bodies.push(obstacle);
    h.step(6);
    for (const body of h.stalker.bodyColliders()) {
      const d = new T.Vector3(
        body.x - obstacle.x,
        body.y - obstacle.y,
        body.z - obstacle.z,
      );
      assert.ok(
        (d.x / obstacle.axes.x) ** 2 +
          (d.y / obstacle.axes.y) ** 2 +
          (d.z / obstacle.axes.z) ** 2 >=
          1,
        "Recovery may not force the core into the other giant",
      );
    }
    h.bodies.length = 0;
    const before = h.stalker.mesh.position.clone();
    h.step(16);
    assert.ok(
      h.stalker.mesh.position.distanceTo(before) > 8,
      "Removing a dynamic blocker must restore autonomous movement without reset",
    );
  } finally {
    h.dispose();
  }
});

test("pause, finite stagger and reset retain their real lifecycle during recovery", async () => {
  const h = await fixture();
  try {
    h.step(1);
    const at = h.stalker.mesh.position.clone(),
      q = h.stalker.mesh.quaternion.clone(),
      clock = h.stalker.state.clock;
    for (let i = 0; i < 50; i++) h.stalker.update(0, h.context);
    assert.ok(h.stalker.mesh.position.equals(at));
    assert.ok(h.stalker.mesh.quaternion.equals(q));
    assert.equal(h.stalker.state.clock, clock);
    assert.equal(h.stalker.impact(h.context.player, "missile"), true);
    h.step(1.6);
    assert.ok(h.stalker.mesh.position.equals(at));
    assert.equal(h.stalker.staggered, true);
    h.step(5);
    assert.equal(h.stalker.staggered, false);
    assert.ok(h.stalker.mesh.position.distanceTo(at) > 1);
    h.stalker.reset();
    assert.equal(h.stalker.state.clock, 0);
    assert.ok(h.stalker.mesh.position.equals(h.start));
    assert.equal(h.stalker.recovering, false);
    h.open();
    h.step(2);
    assert.ok(h.travel() > 5);
  } finally {
    h.dispose();
  }
});

test("recovery does not steer by an unseen moving player's current position", async () => {
  const a = await fixture({ hidden: true }),
    b = await fixture({ hidden: true });
  try {
    a.context.position.set(-600, -500, -2100);
    a.context.movementStart.copy(a.context.position);
    b.context.position.set(600, -500, -1700);
    b.context.movementStart.copy(b.context.position);
    a.step(10);
    b.step(10);
    assert.ok(
      a.stalker.mesh.position.distanceTo(b.stalker.mesh.position) < 1e-8,
    );
    assert.deepEqual(
      a.stalker.mesh.quaternion.toArray(),
      b.stalker.mesh.quaternion.toArray(),
    );
    assert.ok(
      a.travel() > 4,
      "Both autonomous recoveries need real movement rather than equal freezes",
    );
  } finally {
    a.dispose();
    b.dispose();
  }
});

test("a player beside the shoulder does not leave a nearby consumed waypoint as a permanent stop", async () => {
  const h = await fixture({ walls: false });
  try {
    h.context.position.copy(h.start).add(new T.Vector3(10, 0, -6));
    h.context.movementStart.copy(h.context.position);
    h.step(5);
    assert.ok(
      h.travel() > 5,
      "A legal nearby target behind the long mouth requires physical re-alignment",
    );
    // 较长的拉开动作可暂时越过近身视野，搜索仍记住同一目击点；回转后须真正重新蓄势。
    assert.ok(["chase", "search"].includes(h.stalker.state.phase));
    assert.deepEqual(h.stalker.state.lastSeen, { ...h.context.position });
    let warnedAgain = false;
    const travelled = h.travel();
    for (let i = 0; i < 5 / DT; i++) {
      h.step(DT);
      warnedAgain ||= h.stalker.state.phase === "chase" && h.stalker.bite > 0;
    }
    assert.ok(
      warnedAgain,
      "Natural re-alignment must reacquire and warn an actual bite",
    );
    assert.ok(
      h.travel() > travelled + 10,
      "A search phase must not conceal a permanent stop",
    );
  } finally {
    h.dispose();
  }
});

// 生产模型的完整胶囊能容纳起点和侧面目标，但共享规则的拉开终点撞墙。
// 单独识别这个长候选，避免把每步必要的姿态/平移碰撞误计为全局重试。
test("a wall-rejected pull-away endpoint retains a one-second retry budget", async () => {
  const attempts = [];
  const h = await fixture({
    wallDistance: 45,
    onPose(point, _direction, result, stalker) {
      if (
        stalker &&
        Math.abs(
          point.distanceTo(stalker.mesh.position) -
            C.length * C.approachBodyLengths,
        ) < 1e-6
      )
        attempts.push({ clock: stalker.state.clock, result });
    },
  });
  try {
    const forward = new T.Vector3(0, 0, -1);
    h.context.position.copy(h.start).add(new T.Vector3(13, 0, 0));
    h.context.movementStart.copy(h.context.position);
    h.context.speed = 0;
    assert.equal(
      h.nav.clearPose(h.start, forward),
      true,
      "The original body pose is legal",
    );
    assert.equal(
      h.context.blocked(h.start, h.context.position),
      false,
      "The nearby target remains visible",
    );
    assert.equal(
      h.nav.clearPose(
        h.start
          .clone()
          .addScaledVector(forward, C.length * C.approachBodyLengths),
        forward,
      ),
      false,
      "The real wall must reject the complete pull-away endpoint",
    );
    h.step(6);
    assert.ok(
      attempts.filter((p) => !p.result).length >= 2,
      "Exercise repeated actual endpoint rejection",
    );
    assert.ok(
      attempts.length <= 7,
      `No per-frame approach search: ${attempts.length}`,
    );
    for (let i = 1; i < attempts.length; i++)
      assert.ok(
        attempts[i].clock - attempts[i - 1].clock >=
          (attempts[i - 1].result ? 6 : 1) - 1e-8,
        "Failed pull-away retries wait one second; success retains six seconds",
      );
  } finally {
    h.dispose();
  }
});
