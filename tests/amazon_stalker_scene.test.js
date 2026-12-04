import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";

async function fixture({ random = () => 0.25, starts = null } = {}) {
  let cover = false,
    blocked = false,
    disposed = 0,
    hits = 0;
  const parent = new T.Group(),
    start = new T.Vector3(-200, -100, -600),
    model = new T.Group(),
    animation = [];
  model.userData.animate = (time, effort, state) =>
    animation.push({ time, effort, state: { ...state } });
  model.userData.dispose = () => disposed++;
  const stalker = createAmazonStalker(parent, {
    createModel: () => model,
    concealment: {
      query(_p, _l, { out }) {
        Object.assign(out, { covered: cover });
      },
    },
    random,
    createNavigation: () => ({
      points: starts || [start],
      *prepareSteps() {
        yield "point";
      },
      clearSegment: () => !blocked,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone().add(new T.Vector3(0, 0, -300)),
    }),
  });
  const context = {
    player: { length: 12 },
    position: start.clone().add(new T.Vector3(0, 0, -70)),
    playerForward: new T.Vector3(0, 0, -1),
    speed: 12,
    boosting: false,
    ink: 0,
    blocked: () => blocked,
    heightAt: () => -500,
    damage: () => hits++,
  };
  await stalker.prepare({
    heightAt: context.heightAt,
    blocked: context.blocked,
    yieldFrame: async () => {},
  });
  return {
    stalker,
    context,
    parent,
    animation,
    cover: (v) => (cover = v),
    blocked: (v) => (blocked = v),
    disposed: () => disposed,
    hits: () => hits,
  };
}

test("new rounds sample legal starting regions and depths instead of returning to one lair", async () => {
  let draw = 0;
  const first = new T.Vector3(-200, -100, -600);
  const other = new T.Vector3(-120, -210, -1050);
  const h = await fixture({ random: () => draw, starts: [first, other] });
  try {
    assert.ok(h.stalker.mesh.position.equals(first));
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.state.phase, "chase");
    draw = 0.99;
    h.stalker.reset();
    assert.ok(h.stalker.mesh.position.equals(other));
    assert.equal(h.stalker.state.phase, "roam");
    assert.equal(h.stalker.state.lastSeen, null);
    draw = 0;
    h.stalker.reset();
    assert.ok(h.stalker.mesh.position.equals(first));
  } finally {
    h.stalker.dispose();
  }
});

test("resolved travel remains along the visible heading through turns, without side-sliding or roll", async () => {
  const { stalker: s, context: c } = await fixture();
  const previous = new T.Vector3(),
    oldRotation = new T.Quaternion(),
    heading = new T.Vector3();
  for (let i = 0; i < 150; i++) {
    c.position.set(-130 + Math.sin(i * 0.01) * 25, -115, -730);
    previous.copy(s.mesh.position);
    oldRotation.copy(s.mesh.quaternion);
    s.update(0.04, c);
    const delta = s.mesh.position.clone().sub(previous);
    assert.ok(delta.length() <= C.chaseSpeed * 0.04 + 1e-6);
    assert.ok(
      oldRotation.angleTo(s.mesh.quaternion) <=
        Math.max(C.turnRate, C.chaseTurnRate) * 0.04 + 1e-6,
    );
    heading.set(0, 0, -1).applyQuaternion(s.mesh.quaternion);
    if (delta.length() > 1e-8)
      assert.ok(delta.normalize().dot(heading) > 0.99999);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(s.mesh.quaternion);
    assert.ok(up.y > 0.8);
  }
  assert.equal(s.state.phase, "chase");
});

// 追击提速仍受真实路程/转角约束；不以放宽最大角速度代替自然曲率。
for (const fps of [20, 30, 60])
  test(`chase keeps a ten-metre minimum turning radius and real forward propulsion at ${fps} Hz`, async () => {
    for (const side of [-1, 1]) {
      const h = await fixture();
      const dt = 1 / fps;
      let minimumRadius = Infinity,
        turningFrames = 0;
      try {
        h.context.position
          .copy(h.stalker.mesh.position)
          .add(new T.Vector3(side * 70, 0, -100));
        for (let i = 0; i < fps * 2; i++) {
          const before = h.stalker.mesh.position.clone();
          const oldForward = new T.Vector3(0, 0, -1).applyQuaternion(
            h.stalker.mesh.quaternion,
          );
          h.stalker.update(dt, h.context);
          const forward = new T.Vector3(0, 0, -1).applyQuaternion(
            h.stalker.mesh.quaternion,
          );
          const delta = h.stalker.mesh.position.clone().sub(before),
            distance = delta.length();
          const turn = oldForward.angleTo(forward);
          assert.equal(h.stalker.state.phase, "chase");
          assert.ok(Math.abs(h.stalker.speed - distance / dt) < 1e-8);
          assert.ok(turn <= C.chaseTurnRate * dt + 1e-6);
          if (distance > 1e-8)
            assert.ok(delta.clone().normalize().dot(forward) > 0.99999);
          if (turn > 1e-6) {
            turningFrames++;
            const radius = distance / turn;
            minimumRadius = Math.min(minimumRadius, radius);
            assert.ok(radius >= C.chaseTurnRadius - 1e-5, `radius ${radius}`);
          }
        }
        assert.ok(
          turningFrames > fps / 2,
          "Exercise a sustained turn in both directions",
        );
        assert.ok(
          minimumRadius < C.chaseTurnRadius + 0.01,
          "Actually exercise the curvature limiter",
        );
      } finally {
        h.stalker.dispose();
      }
    }
  });

test("animation propulsion stops on actual blocked motion and stagger rather than following the desired swim speed", async () => {
  const h = await fixture();
  try {
    h.stalker.update(0.04, h.context);
    assert.ok(h.animation.at(-1).effort > 0);
    h.blocked(true);
    const at = h.stalker.mesh.position.clone();
    for (let i = 0; i < 8; i++) {
      h.stalker.update(0.04, h.context);
      assert.ok(h.stalker.mesh.position.equals(at));
      assert.equal(h.animation.at(-1).effort, 0);
    }
    h.blocked(false);
    assert.equal(h.stalker.impact(h.context.player, "missile"), true);
    for (let i = 0; i < 8; i++) {
      h.stalker.update(0.04, h.context);
      assert.ok(h.stalker.mesh.position.equals(at));
      assert.equal(h.animation.at(-1).effort, 0);
      assert.equal(h.animation.at(-1).state.stagger, true);
    }
  } finally {
    h.stalker.dispose();
  }
});

test("animation steering agrees with actual signed yaw and pitch, remains bounded, and covers both turn directions", async () => {
  const signs = new Set();
  for (const side of [-1, 1]) {
    const h = await fixture();
    try {
      h.context.position
        .copy(h.stalker.mesh.position)
        .add(new T.Vector3(side * 70, -15, -100));
      for (let i = 0; i < 40; i++) {
        const before = new T.Vector3(0, 0, -1).applyQuaternion(
          h.stalker.mesh.quaternion,
        );
        h.stalker.update(0.04, h.context);
        const after = new T.Vector3(0, 0, -1).applyQuaternion(
          h.stalker.mesh.quaternion,
        );
        const motion = h.animation.at(-1);
        assert.ok(Number.isFinite(motion.state.turn));
        assert.ok(Math.abs(motion.state.turn) <= 1);
        assert.ok(Math.abs(Math.sin(motion.state.pitch) - after.y) < 1e-9);
        const signedRotation = before.clone().cross(after).y;
        if (Math.abs(signedRotation) > 1e-8) {
          assert.equal(Math.sign(motion.state.turn), Math.sign(signedRotation));
          signs.add(Math.sign(motion.state.turn));
        }
      }
    } finally {
      h.stalker.dispose();
    }
  }
  assert.deepEqual([...signs].sort(), [-1, 1]);
});
test("stagger stops displacement, never grants a kill, and uses one shared immunity", async () => {
  const { stalker: s, context: c } = await fixture();
  s.update(0.1, c);
  assert.equal(s.impact(c.player, "missile"), true);
  const at = s.mesh.position.clone();
  for (let i = 0; i < 15; i++) s.update(0.1, c);
  assert.ok(s.mesh.position.equals(at));
  assert.equal(s.impact(c.player, "corpse"), false);
  for (let i = 0; i < 10; i++) s.update(0.1, c);
  assert.ok(s.mesh.position.distanceTo(at) > 0);
  assert.equal(s.alive, true);
  assert.equal(s.invulnerable, true);
  assert.equal("health" in s.state, false);
  assert.equal("won" in c.player, false);
});
test("losing sight in true cover searches last seen, then leaves without tracking the hidden player", async () => {
  const { stalker: s, context: c, cover } = await fixture();
  s.update(0.1, c);
  const seen = { ...s.state.lastSeen };
  cover(true);
  c.speed = 5;
  for (let i = 0; i < 20; i++) {
    c.position.x += 1;
    s.update(0.1, c);
  }
  assert.equal(s.state.phase, "search");
  assert.deepEqual(s.state.lastSeen, seen);
  assert.equal(s.coverAvailable, true);
  for (let i = 0; i < 100; i++) s.update(0.1, c);
  assert.equal(s.state.phase, "roam");
  assert.equal(s.state.lastSeen, null);
});
test("current-driven fast travel through plants is not concealed by a slow-swim command", async () => {
  const h = await fixture();
  try {
    h.cover(true);
    h.context.speed = 5;
    h.context.movementStart = h.context.position
      .clone()
      .add(new T.Vector3(0, 0, 2));
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.state.concealed, false);
    assert.equal(h.stalker.state.phase, "chase");
    h.context.movementStart
      .copy(h.context.position)
      .add(new T.Vector3(0, 0, 0.5));
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.state.concealed, true);
  } finally {
    h.stalker.dispose();
  }
});
test("a blocked giant cannot be pushed through a wall or teleported to a navigation node", async () => {
  const { stalker: s, context: c, blocked } = await fixture();
  s.update(0.1, c);
  blocked(true);
  const at = s.mesh.position.clone();
  for (let i = 0; i < 80; i++) s.update(0.1, c);
  assert.ok(s.mesh.position.equals(at));
});
test("nursery, pause, terminal and disposal stop attacks and preserve/reset owned lifecycle", async () => {
  const { stalker: s, context: c, disposed, hits } = await fixture();
  s.update(0.1, c);
  const clock = s.state.clock,
    at = s.mesh.position.clone();
  s.update(0, c);
  assert.equal(s.state.clock, clock);
  assert.ok(s.mesh.position.equals(at));
  c.position.set(0, -18, 75);
  s.update(0.1, c);
  assert.equal(s.state.safe, true);
  assert.equal(s.state.phase, "roam");
  assert.equal(s.getMusicActive(), false);
  assert.equal(hits(), 0);
  c.player.dead = true;
  s.update(0.1, c);
  assert.equal(hits(), 0);
  s.reset();
  assert.equal(s.state.clock, 0);
  assert.equal(s.state.discovered, false);
  assert.ok(s.bodyColliders().length > 0);
  s.dispose();
  s.dispose();
  assert.equal(s.bodyColliders().length, 0);
  assert.equal(s.impactTargets().length, 0);
  assert.equal(disposed(), 1);
});

test("a straight normal cruise can be caught through a warned strike, while sustained Sprint escapes", async () => {
  const normal = await fixture();
  for (let i = 0; i < 360; i++) {
    normal.context.movementStart = normal.context.position.clone();
    normal.context.position.z -= 12 * 0.04;
    normal.stalker.update(0.04, normal.context);
  }
  assert.ok(
    normal.hits() > 0,
    "braking the entire windup must not make cruise permanently safe",
  );
  const sprint = await fixture();
  sprint.context.speed = 32;
  sprint.context.boosting = true;
  const initialDistance = sprint.stalker.mesh.position.distanceTo(
    sprint.context.position,
  );
  for (let i = 0; i < 150; i++) {
    sprint.context.movementStart = sprint.context.position.clone();
    sprint.context.position.z -= 32 * 0.04;
    sprint.stalker.update(0.04, sprint.context);
  }
  assert.equal(sprint.hits(), 0);
  assert.ok(
    sprint.stalker.mesh.position.distanceTo(sprint.context.position) >
      initialDistance + 35,
  );
});

test("reset immediately clears published bite, motion and cover metadata before the next update", async () => {
  const h = await fixture();
  const { stalker: s, context: c } = h;
  const assertClean = () => {
    assert.equal(s.bite, 0);
    assert.equal(s.speed, 0);
    assert.equal(s.staggered, false);
    assert.equal(s.distance, Infinity);
    assert.equal(s.coverAvailable, false);
    assert.deepEqual(s.cover, { covered: false, coverage: 0, clumps: 0 });
    assert.equal(s.state.phase, "roam");
    assert.equal(s.state.discovered, false);
    assert.equal(s.state.clock, 0);
    assert.equal(s.getMusicActive(), false);
  };
  try {
    c.position
      .copy(s.mesh.position)
      .add(new T.Vector3(0, 0, -C.length * 0.48 - 12));
    s.update(0.04, c);
    assert.ok(s.bite > 0);
    assert.ok(s.speed > 0);
    s.reset();
    assertClean();
    h.cover(true);
    c.speed = 5;
    c.position.copy(s.mesh.position).add(new T.Vector3(0, 0, -70));
    s.update(0.04, c);
    assert.equal(s.coverAvailable, true);
    assert.equal(s.impact(c.player, "missile"), true);
    assert.equal(s.staggered, true);
    s.reset();
    assertClean();
  } finally {
    s.dispose();
  }
});
