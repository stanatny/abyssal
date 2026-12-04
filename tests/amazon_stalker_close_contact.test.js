import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  AMAZON_STALKER as C,
  createStalkerState,
  stepStalkerPerception,
} from "../src/amazon_stalker_rules.js";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createStalkerNavigation } from "../src/amazon_stalker_navigation.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { createPlayer } from "../src/simulation.js";
import {
  bodyOffsets,
  bodyRadius,
  isPositionBlocked,
} from "../src/collision.js";

const seen = {
  position: { x: -200, y: -200, z: -900 },
  speed: 12,
  distance: 60,
  inView: true,
  lineOfSight: true,
  attackClearance: 40,
};
function escaped(state = createStalkerState()) {
  stepStalkerPerception(state, 0.1, seen);
  for (let i = 0; i < 40 && state.phase === "chase"; i++)
    stepStalkerPerception(state, 0.1, {
      ...seen,
      distance: 60 + i,
      sprintEffective: true,
    });
  assert.equal(state.searchReason, "outpaced");
  assert.ok(state.escapeFrom && state.reacquireUntil > state.clock);
  return state;
}
const behind = {
  ...seen,
  position: { x: -195, y: -200, z: -955 },
  distance: 55,
  inView: false,
  attackClearance: Infinity,
};

for (const contact of [{ attackClearance: 24 }, { bodyNear: true }]) {
  test(`A real close contact breaks rear-facing escape hysteresis: ${JSON.stringify(contact)}`, () => {
    const state = escaped(),
      until = state.reacquireUntil;
    stepStalkerPerception(state, 0.1, { ...behind, ...contact });
    assert.equal(state.phase, "chase");
    assert.equal(state.escapeFrom, null);
    assert.equal(
      state.reacquireUntil,
      until,
      "Reacquisition does not refresh the 33-second deadline",
    );
  });
}

test("Far bodies and non-finite or just-outside mouth values retain the finite escape buffer", () => {
  for (const attackClearance of [undefined, Infinity, -Infinity, NaN, 24.001]) {
    const state = escaped(),
      frozen = { ...state.escapeFrom },
      until = state.reacquireUntil;
    stepStalkerPerception(state, 0.1, {
      ...behind,
      inView: true,
      attackClearance,
      bodyNear: false,
    });
    assert.notEqual(state.phase, "chase");
    assert.deepEqual(state.escapeFrom, frozen);
    assert.equal(state.reacquireUntil, until);
  }
});

for (const limitation of [
  { lineOfSight: false },
  { cover: true, speed: 5 },
  { ink: true },
  { distance: 360.001 },
  { position: { x: 0, y: -18, z: 75 } },
]) {
  test(`Close contact cannot override a real perception restriction: ${JSON.stringify(limitation)}`, () => {
    const state = escaped(),
      frozen = { ...state.lastSeen };
    stepStalkerPerception(state, 0.1, {
      ...behind,
      bodyNear: true,
      attackClearance: 0,
      ...limitation,
    });
    assert.notEqual(state.phase, "chase");
    assert.deepEqual(state.lastSeen, state.safe ? null : frozen);
  });
}

async function sceneFixture(length = 3) {
  const start = new T.Vector3(-200, -200, -800),
    heightAt = () => -900,
    blocked = () => false,
    realNav = createStalkerNavigation({
      length: C.length,
      radius: C.length * 0.42,
      heightAt,
      blocked,
      baked: null,
    });
  let covered = false;
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    random: () => 0,
    concealment: {
      query(_p, _l, { out }) {
        out.covered = covered;
      },
    },
    createNavigation: () => ({
      points: [start.clone()],
      *prepareSteps() {
        yield "authored-open-water";
      },
      clearPose: realNav.clearPose,
      clearSegment: realNav.clearSegment,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone().add(new T.Vector3(0, 0, -150)),
    }),
  });
  await stalker.prepare({ heightAt, blocked, yieldFrame: async () => {} });
  const player = createPlayer("orca", Math.min(length, 29.9)),
    context = {
      player,
      position: start.clone().add(new T.Vector3(10, 0, 52)),
      playerForward: new T.Vector3(0, 0, -1),
      speed: 12,
      boosting: false,
      ink: 0,
      heightAt,
      blocked,
      deferDamage: true,
      damage: () =>
        assert.fail("Sensing the tail does not create a damage hit"),
    };
  if (length === 30) player.length = 30;
  return {
    stalker,
    context,
    start,
    realNav,
    cover: (value) => {
      covered = value;
    },
    dispose() {
      stalker.dispose();
      realNav.dispose();
    },
  };
}

test("The actual posed tail senses a legal nearby body beyond root wake and hysteresis distances without inflating bite reach", async () => {
  const h = await sceneFixture(),
    { stalker: s, context: c } = h;
  try {
    const radius = bodyRadius(c.player.length),
      colliders = s.bodyColliders(),
      rootDistance = s.mesh.position.distanceTo(c.position),
      nearReacquire =
        C.length * 0.52 + c.player.length * 0.42 + C.escapeNearPadding,
      mouthDistance = Math.min(
        ...s.mesh.userData
          .getAttackAnchors()
          .map((a) => a.distanceTo(c.position)),
      );
    assert.equal(colliders.length, 10);
    assert.ok(rootDistance > C.closeSightRange && rootDistance > nearReacquire);
    assert.ok(
      mouthDistance - radius - 4.5 > 24,
      "This must exercise actual tail sensing, not the mouth shortcut",
    );
    assert.equal(
      isPositionBlocked(c.position, { radius, length: 0, colliders }),
      false,
    );
    assert.equal(
      isPositionBlocked(c.position, {
        radius: radius + 24,
        length: 0,
        colliders,
      }),
      true,
    );
    escaped(s.state);
    s.update(1 / 60, c);
    s.settleAttack();
    assert.equal(s.state.phase, "chase");
    assert.equal(s.bite, 0);
    assert.equal(c.player.health, 100);
    assert.equal(C.biteDamage, 40);
  } finally {
    h.dispose();
  }
});

test("Long-player close sensing keeps original longitudinal body points instead of collapsing the body with the probe radius", async () => {
  const h = await sceneFixture(30),
    { stalker: s, context: c } = h;
  try {
    c.position.copy(h.start).add(new T.Vector3(10, 0, 64));
    const radius = bodyRadius(c.player.length),
      colliders = s.bodyColliders(),
      probeRadius = radius + 24,
      nearReacquire =
        C.length * 0.52 + c.player.length * 0.42 + C.escapeNearPadding;
    assert.ok(c.position.distanceTo(s.mesh.position) > nearReacquire);
    assert.equal(
      isPositionBlocked(c.position, {
        colliders,
        radius: probeRadius,
        length: 0,
      }),
      false,
    );
    const points = bodyOffsets({
      radius,
      length: c.player.length,
      forward: c.playerForward,
    }).map((offset) =>
      c.position.clone().add(new T.Vector3(offset.x, offset.y, offset.z)),
    );
    assert.ok(
      points.some((point) =>
        isPositionBlocked(point, { colliders, radius: probeRadius, length: 0 }),
      ),
    );
    assert.ok(
      points.every(
        (point) => !isPositionBlocked(point, { colliders, radius, length: 0 }),
      ),
    );
    escaped(s.state);
    s.update(1 / 60, c);
    assert.equal(s.state.phase, "chase");
    assert.equal(s.bite, 0);
    assert.equal(c.player.health, 100);
  } finally {
    h.dispose();
  }
});

test("Actual tail proximity still respects cover, ink and blocked world sight", async () => {
  for (const restriction of ["cover", "ink", "wall"]) {
    const h = await sceneFixture(),
      { stalker: s, context: c } = h;
    try {
      escaped(s.state);
      if (restriction === "cover") {
        h.cover(true);
        c.speed = 5;
      }
      if (restriction === "ink") c.ink = 1;
      if (restriction === "wall") c.blocked = () => true;
      s.update(1 / 60, c);
      assert.notEqual(s.state.phase, "chase", restriction);
      assert.equal(s.bite, 0);
    } finally {
      h.dispose();
    }
  }
});

test("Distant actual bodies perform zero expanded-body perception collider queries", async () => {
  const h = await sceneFixture(),
    { stalker: s, context: c } = h;
  try {
    let reads = 0;
    for (const collider of s.bodyColliders()) {
      const type = collider.type;
      Object.defineProperty(collider, "type", {
        get() {
          reads++;
          return type;
        },
      });
    }
    c.position.copy(h.start).add(new T.Vector3(0, 0, 500));
    escaped(s.state);
    s.update(1 / 60, c);
    assert.equal(reads, 0);
    c.position.copy(h.start).add(new T.Vector3(10, 0, 52));
    s.update(1 / 60, c);
    assert.ok(
      reads > 0,
      "The same real collider instrumentation must observe a near query",
    );
  } finally {
    h.dispose();
  }
});
