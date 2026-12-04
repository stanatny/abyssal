import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createPlayer } from "../src/simulation.js";

const DT = 1 / 60;
const RETRY_PERIOD = { chase: 0.8, search: 0.55, roam: 2 };

// 只用可计数航图隔离重寻路预算；感知、隐蔽转换、局部转向和时钟均走生产场景。
async function fixture(mode) {
  const start = new T.Vector3(-200, -100, -600);
  const points = [
    start.clone(),
    start.clone().add(new T.Vector3(0, 0, -200)),
    start.clone().add(new T.Vector3(-100, 0, -400)),
  ];
  let covered = false,
    obstruction = true,
    stalker;
  const calls = [],
    transitions = [];
  stalker = createAmazonStalker(new T.Group(), {
    createModel: () => new T.Group(),
    random: () => 0,
    concealment: {
      query(_position, _length, { out }) {
        Object.assign(out, {
          covered,
          coverage: covered ? 1 : 0,
          clumps: covered ? 1 : 0,
        });
      },
    },
    createNavigation: () => ({
      points: mode === "nearest_underfoot" ? [start.clone()] : points,
      *prepareSteps() {
        yield "controlled-navigation";
      },
      clearPose: () => true,
      clearSegment(from, to) {
        if (mode === "waypoints") return from.distanceTo(to) < 60;
        return !obstruction;
      },
      route(from, to) {
        calls.push({ time: stalker.state.clock, phase: stalker.state.phase });
        if (mode === "unreachable" && obstruction) return [];
        if (mode === "nearest_underfoot" && obstruction)
          return to.distanceTo(start) < 1e-8 ? [start.clone()] : [];
        if (mode === "waypoints")
          return [from.clone().lerp(to, 0.5), to.clone()];
        return [to.clone()];
      },
      roamTarget: () => points[1].clone(),
    }),
  });
  const context = {
    player: createPlayer("squid", 12),
    position: start.clone().add(new T.Vector3(0, 0, -100)),
    playerForward: new T.Vector3(0, 0, -1),
    speed: 12,
    boosting: false,
    ink: 0,
    blocked: () => false,
    heightAt: () => -900,
  };
  await stalker.prepare({
    heightAt: context.heightAt,
    blocked: context.blocked,
    yieldFrame: async () => {},
  });
  const step = () => {
    const prior = stalker.state.phase;
    stalker.update(DT, context);
    if (prior !== stalker.state.phase)
      transitions.push({
        time: stalker.state.clock,
        phase: stalker.state.phase,
      });
  };
  return {
    stalker,
    start,
    context,
    calls,
    transitions,
    step,
    hide() {
      covered = true;
      context.speed = 5;
    },
    open() {
      obstruction = false;
    },
  };
}

function phaseAttempts(calls, phase) {
  // 一次失败可检查目标及最近合法点；合并同帧调用，但另限制总调用数。
  return [
    ...new Set(calls.filter((call) => call.phase === phase).map((c) => c.time)),
  ];
}

for (const mode of ["unreachable", "nearest_underfoot", "terrain_blocked"]) {
  test(`${mode}: concealment search and later roaming retain a bounded retry budget`, async () => {
    const h = await fixture(mode);
    try {
      for (let frame = 0; frame < 15 * 60; frame++) {
        if (frame === 60) h.hide();
        h.step();
      }
      assert.deepEqual(
        h.transitions.map((entry) => entry.phase),
        ["chase", "search", "roam"],
        "The production perception state must observe a chase before Slow cover loses sight and finishes searching",
      );
      assert.equal(h.stalker.state.concealed, true);
      assert.equal(h.stalker.state.lastSeen, null);
      const budgetViolations = [];
      for (const transition of h.transitions) {
        const attempts = phaseAttempts(h.calls, transition.phase);
        assert.ok(
          attempts.length >= 2,
          "Retrying must remain live after failure",
        );
        assert.ok(
          Math.abs(attempts[0] - transition.time) < 1e-8,
          `${transition.phase} must react immediately on phase entry`,
        );
        const tooEarly = attempts.findIndex(
          (time, index) =>
            index > 0 &&
            time - attempts[index - 1] < RETRY_PERIOD[transition.phase] - 1e-8,
        );
        if (tooEarly >= 0)
          budgetViolations.push({
            phase: transition.phase,
            attempts: attempts.length,
            calls: h.calls.filter((call) => call.phase === transition.phase)
              .length,
            firstEarlyInterval: attempts[tooEarly] - attempts[tooEarly - 1],
            minimumInterval: RETRY_PERIOD[transition.phase],
          });
        const calls = h.calls.filter((call) => call.phase === transition.phase);
        assert.ok(
          calls.length <=
            attempts.length * (mode === "terrain_blocked" ? 1 : 2),
          "A failed target permits at most one nearest-node fallback per attempt",
        );
      }
      const before = h.stalker.mesh.position.clone(),
        callsBefore = h.calls.length;
      h.open();
      for (let frame = 0; frame < 2.2 * 60; frame++) h.step();
      assert.ok(
        h.calls.length > callsBefore ||
          h.stalker.mesh.position.distanceTo(before) > 1,
      );
      assert.ok(
        h.stalker.mesh.position.distanceTo(before) > 1,
        "Removing the obstruction must recover movement after a finite retry, without reset or teleport",
      );
      assert.deepEqual(
        budgetViolations,
        [],
        "Failed path/turn checks must respect their deadline in every phase",
      );
    } finally {
      h.stalker.dispose();
    }
  });
}

test("successful roaming retains and follows its remaining waypoints between retries", async () => {
  const h = await fixture("waypoints");
  try {
    h.hide();
    // 远处玩家不参与本例巡游；只验证生产场景消费真实路径点。
    h.context.position.set(500, -100, -2000);
    for (let frame = 0; frame < 11 * 60; frame++) h.step();
    assert.equal(h.stalker.state.phase, "roam");
    assert.ok(h.stalker.mesh.position.z < h.start.z - 125);
    assert.equal(
      h.calls.length,
      1,
      "A valid retained path must not be recomputed at each waypoint",
    );
    assert.ok(h.stalker.mesh.position.distanceTo(h.start) <= 15 * 11 + 1e-8);
  } finally {
    h.stalker.dispose();
  }
});
