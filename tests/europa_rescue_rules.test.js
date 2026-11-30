import test from "node:test";
import assert from "node:assert/strict";
import {
  EUROPA_RESCUE_RULES as R,
  createEuropaRescueState,
  resetEuropaRescue,
  startEuropaRescue,
  stepEuropaRescue,
  hitEuropaRescueCapsule,
  boardEuropaRescueCapsule,
  repairEuropaRescueCapsule,
  completeEuropaRescue,
} from "../src/europa_rescue_rules.js";

function start(options = {}) {
  const state = createEuropaRescueState();
  startEuropaRescue(state, {
    playerLength: 25,
    reason: "beacon",
    ...options,
  });
  return state;
}

function escort() {
  const state = start();
  stepEuropaRescue(state, 0, { guardianDefeated: true, guardianHits: 3 });
  boardEuropaRescueCapsule(state);
  assert.equal(state.phase, "escort");
  return state;
}

test("Rescue starts only from an eligible deliberate local interaction or combat", () => {
  const idle = createEuropaRescueState(),
    before = structuredClone(idle);
  assert.deepEqual(stepEuropaRescue(idle, 500, { guardianDefeated: true }), []);
  assert.deepEqual(idle, before);
  for (const options of [
    {},
    { playerLength: 25 },
    { playerLength: 24.999, reason: "beacon" },
    { playerLength: Infinity, reason: "combat" },
    { playerLength: 25, reason: "nearby" },
    { playerLength: 25, reason: "combat", active: false },
    { playerLength: 25, reason: "beacon", alive: false },
  ]) {
    assert.deepEqual(startEuropaRescue(idle, options), []);
    assert.deepEqual(idle, before);
  }
  for (const reason of ["beacon", "combat"]) {
    const state = createEuropaRescueState();
    assert.deepEqual(startEuropaRescue(state, { playerLength: 25, reason }), [
      { kind: "rescue_started", reason },
    ]);
    assert.equal(state.phase, "defend");
    assert.equal(state.remaining, 120);
    stepEuropaRescue(state, 3);
    assert.equal(state.remaining, 117);
    assert.deepEqual(
      startEuropaRescue(state, { playerLength: 30, reason }),
      [],
    );
    assert.equal(state.remaining, 117);
  }
});

test("The first two new guardian counters each buy time once without replay or unbounded extensions", () => {
  const state = start({ reason: "combat" });
  assert.deepEqual(stepEuropaRescue(state, 20, { guardianHits: 1 }), [
    { kind: "rescue_extension", seconds: 10, remaining: 110, extensions: 1 },
  ]);
  assert.equal(state.clock, 20);
  assert.deepEqual(stepEuropaRescue(state, 0, { guardianHits: 1 }), []);
  assert.deepEqual(stepEuropaRescue(state, 0, { guardianHits: 0 }), []);
  assert.deepEqual(stepEuropaRescue(state, 0, { guardianHits: NaN }), []);
  assert.deepEqual(stepEuropaRescue(state, 0, { guardianHits: 1.5 }), []);
  assert.deepEqual(stepEuropaRescue(state, 5, { guardianHits: 2 }), [
    { kind: "rescue_extension", seconds: 10, remaining: 115, extensions: 2 },
  ]);
  assert.deepEqual(stepEuropaRescue(state, 5, { guardianHits: 3 }), []);
  assert.equal(state.remaining, 110);
  assert.equal(state.extensions, 2);
  assert.equal(state.guardianHits, 3);
  assert.deepEqual(stepEuropaRescue(state, 0, { guardianHits: 100 }), []);
  assert.equal(state.guardianHits, 3);
});

test("Already observed counters do not grant retrospective time when a beacon starts rescue", () => {
  const state = start({ guardianHits: 2 });
  stepEuropaRescue(state, 1, { guardianHits: 2 });
  assert.equal(state.remaining, 119);
  assert.equal(state.extensions, 0);
  stepEuropaRescue(state, 1, { guardianHits: 3 });
  assert.equal(state.remaining, 118);
  assert.equal(state.extensions, 0);
});

test("Pause, dead players and invalid elapsed time freeze both clocks and guardian observations", () => {
  const state = start(),
    before = structuredClone(state);
  for (const [dt, options] of [
    [10, { active: false, guardianHits: 3, guardianDefeated: true }],
    [10, { alive: false, guardianHits: 3, guardianDefeated: true }],
    [-1, { guardianDefeated: true }],
    [NaN, { guardianDefeated: true }],
    [Infinity, { guardianDefeated: true }],
  ]) {
    assert.deepEqual(stepEuropaRescue(state, dt, options), []);
    assert.deepEqual(state, before);
  }
});

test("A guardian defeat stops the breach clock but cannot count as the physical rescue", () => {
  const state = start();
  stepEuropaRescue(state, 35, { guardianHits: 3, guardianDefeated: true });
  assert.equal(state.phase, "boarding");
  assert.equal(state.guardianDefeated, true);
  assert.deepEqual(completeEuropaRescue(state), []);
  const safeTime = state.remaining;
  stepEuropaRescue(state, 200, { guardianHits: 0, guardianDefeated: false });
  assert.equal(state.phase, "boarding");
  assert.equal(state.remaining, safeTime);
  assert.equal(state.guardianDefeated, true);
  assert.deepEqual(boardEuropaRescueCapsule(state), [
    { kind: "rescue_phase", phase: "escort" },
  ]);
  assert.deepEqual(boardEuropaRescueCapsule(state), []);
  stepEuropaRescue(state, 200);
  assert.equal(state.phase, "escort");
  assert.equal(state.remaining, safeTime);
  assert.deepEqual(completeEuropaRescue(state), [{ kind: "rescue_completed" }]);
  assert.equal(state.phase, "rescued");
  const terminal = structuredClone(state);
  assert.deepEqual(completeEuropaRescue(state), []);
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 1 }), []);
  assert.deepEqual(stepEuropaRescue(state, 999), []);
  assert.deepEqual(state, terminal);
});

test("A pre-cleared guardian is never respawned and still requires capsule boarding and delivery", () => {
  const state = start({ guardianHits: 3, guardianDefeated: true });
  assert.equal(state.phase, "boarding");
  assert.equal(state.remaining, 120);
  assert.equal(state.extensions, 0);
  assert.deepEqual(completeEuropaRescue(state), []);
  boardEuropaRescueCapsule(state);
  completeEuropaRescue(state);
  assert.equal(state.phase, "rescued");
});

test("Only a defeat exactly on the deadline wins its boundary; late counters cannot revive lost crew", () => {
  const onTime = start();
  stepEuropaRescue(onTime, 120, { guardianDefeated: true, guardianHits: 3 });
  assert.equal(onTime.phase, "boarding");
  assert.equal(onTime.remaining, 0);
  for (const [dt, input] of [
    [120, { guardianHits: 1 }],
    [120, {}],
    [120.000001, { guardianDefeated: true, guardianHits: 3 }],
    [1000, { guardianDefeated: true }],
  ]) {
    const state = start();
    assert.deepEqual(stepEuropaRescue(state, dt, input), [
      { kind: "rescue_failed", reason: "breach" },
    ]);
    assert.equal(state.phase, "failed");
    assert.equal(state.failureReason, "breach");
    assert.equal(state.remaining, 0);
    assert.equal(state.clock, 120);
    const failed = structuredClone(state);
    assert.deepEqual(
      stepEuropaRescue(state, 0, { guardianDefeated: true }),
      [],
    );
    assert.deepEqual(boardEuropaRescueCapsule(state), []);
    assert.deepEqual(repairEuropaRescueCapsule(state), []);
    assert.deepEqual(completeEuropaRescue(state), []);
    assert.deepEqual(state, failed);
  }
});

test("Capsule integrity tolerates four ordinary hits and fails only on the fifth unprotected attack", () => {
  const state = escort();
  for (let attackId = 1; attackId <= 4; attackId++) {
    const events = hitEuropaRescueCapsule(state, { attackId });
    assert.deepEqual(events, [
      {
        kind: "rescue_capsule_hit",
        damage: 20,
        integrity: 100 - attackId * 20,
      },
    ]);
    assert.equal(state.phase, "escort");
    stepEuropaRescue(state, 2);
  }
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 5 }), [
    { kind: "rescue_capsule_hit", damage: 20, integrity: 0 },
    { kind: "rescue_failed", reason: "capsule_destroyed" },
  ]);
  assert.equal(state.phase, "failed");
  assert.deepEqual(repairEuropaRescueCapsule(state), []);
  assert.deepEqual(completeEuropaRescue(state), []);
});

test("Protection is shared, consumes blocked contact tokens and cannot delay-repeat an old attack", () => {
  const state = escort();
  hitEuropaRescueCapsule(state, { attackId: 1 });
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 2 }), []);
  assert.equal(state.integrity, 80);
  assert.equal(state.attackHighWaterMark, 2);
  stepEuropaRescue(state, 1.999);
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 3 }), []);
  stepEuropaRescue(state, 0.001);
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 1 }), []);
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 2 }), []);
  assert.deepEqual(hitEuropaRescueCapsule(state, { attackId: 3 }), []);
  assert.equal(state.integrity, 80);
  assert.equal(hitEuropaRescueCapsule(state, { attackId: 4 }).length, 1);
  assert.equal(state.integrity, 60);
});

test("Attack history is bounded and numeric first-contact ordering rejects replay after eviction", () => {
  const state = escort();
  hitEuropaRescueCapsule(state, { attackId: 1 });
  for (let attackId = 2; attackId <= 100; attackId++)
    assert.deepEqual(hitEuropaRescueCapsule(state, { attackId }), []);
  assert.equal(state.attackTokens.length, 32);
  assert.deepEqual(
    state.attackTokens,
    Array.from({ length: 32 }, (_, i) => i + 69),
  );
  stepEuropaRescue(state, 2);
  for (const attackId of [
    undefined,
    null,
    "new",
    0,
    -1,
    1.2,
    Infinity,
    2 ** 53,
    1,
    68,
    99,
  ])
    assert.deepEqual(hitEuropaRescueCapsule(state, { attackId }), []);
  assert.equal(state.integrity, 80);
  assert.equal(state.attackHighWaterMark, 100);
  hitEuropaRescueCapsule(state, { attackId: 101 });
  assert.equal(state.integrity, 60);
});

test("Two-second protection expires consistently after 20/30/60/120 Hz frame subdivisions", () => {
  for (const hz of [20, 30, 60, 120]) {
    const state = escort();
    hitEuropaRescueCapsule(state, { attackId: 1 });
    for (let i = 0; i < hz * 2; i++) stepEuropaRescue(state, 1 / hz);
    assert.equal(state.hitProtectionRemaining, 0, `${hz} Hz protection`);
    assert.equal(hitEuropaRescueCapsule(state, { attackId: 2 }).length, 1);
    assert.equal(state.integrity, 60);
  }
});

test("One partial repair is available only after real damage and cannot revive or be farmed", () => {
  const state = escort();
  assert.deepEqual(repairEuropaRescueCapsule(state), []);
  assert.equal(state.repairUsed, 0);
  hitEuropaRescueCapsule(state, { attackId: 1 });
  stepEuropaRescue(state, 2);
  hitEuropaRescueCapsule(state, { attackId: 2 });
  assert.equal(state.integrity, 60);
  assert.deepEqual(repairEuropaRescueCapsule(state), [
    { kind: "rescue_repaired", amount: 35, integrity: 95, repairUsed: 1 },
  ]);
  assert.deepEqual(repairEuropaRescueCapsule(state), []);
  assert.equal(state.integrity, 95);
  const nearFull = escort();
  hitEuropaRescueCapsule(nearFull, { attackId: 1 });
  assert.deepEqual(repairEuropaRescueCapsule(nearFull), [
    { kind: "rescue_repaired", amount: 20, integrity: 100, repairUsed: 1 },
  ]);
});

test("Every active transition rejects paused/dead calls without consuming interactions or protection", () => {
  for (const options of [{ active: false }, { alive: false }]) {
    const state = escort(),
      before = structuredClone(state);
    assert.deepEqual(
      hitEuropaRescueCapsule(state, { attackId: 1, ...options }),
      [],
    );
    assert.deepEqual(repairEuropaRescueCapsule(state, options), []);
    assert.deepEqual(completeEuropaRescue(state, options), []);
    assert.deepEqual(state, before);
  }
});

test("Reset restores an independent round and never shares attack history or terminal state", () => {
  const a = escort(),
    b = escort();
  hitEuropaRescueCapsule(a, { attackId: 1 });
  assert.equal(b.integrity, 100);
  assert.deepEqual(b.attackTokens, []);
  stepEuropaRescue(a, 2);
  repairEuropaRescueCapsule(a);
  completeEuropaRescue(a);
  assert.strictEqual(resetEuropaRescue(a), a);
  assert.deepEqual(a, createEuropaRescueState());
  assert.notStrictEqual(a.attackTokens, b.attackTokens);
  assert.equal(Object.isFrozen(R), true);
});
