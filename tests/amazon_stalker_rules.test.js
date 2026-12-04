import test from "node:test";
import assert from "node:assert/strict";
import {
  AMAZON_STALKER as C,
  createStalkerState,
  stepStalkerPerception,
  staggerStalker,
  stalkerStaggered,
  stalkerMusicActive,
  stalkerConcealed,
} from "../src/amazon_stalker_rules.js";
import {
  PLAYER_MOVEMENT,
  createPlayer,
  tickVitals,
} from "../src/simulation.js";
import { characterMovement } from "../src/character_rules.js";
import { PLAYER_CHARACTERS as CHARACTERS } from "../src/character_rules.js";
import { MathUtils } from "three";

const seen = {
  position: { x: 0, y: -120, z: -600 },
  speed: 12,
  distance: 60,
  lineOfSight: true,
  inView: true,
};

test("all playable characters can outsprint but cannot outcruise the hunter", () => {
  for (const c of CHARACTERS) {
    assert.ok(C.chaseSpeed > PLAYER_MOVEMENT.cruiseSpeed);
    assert.ok(C.chaseSpeed < characterMovement(c.id).sprintSpeed, c.id);
  }
});
test("initial unobstructed sensing is longer than the ordinary 220m lord wake range", () => {
  assert.ok(C.sightRange > 220);
  const s = createStalkerState();
  stepStalkerPerception(s, 0.1, { ...seen, distance: 350 });
  assert.equal(s.phase, "chase");
  assert.equal(stalkerMusicActive(s, 350), true);
  const outside = createStalkerState();
  stepStalkerPerception(outside, 0.1, {
    ...seen,
    distance: C.sightRange + 0.01,
  });
  assert.equal(outside.phase, "roam");
});
test("real slow vegetation cover breaks sight and search remembers only last seen", () => {
  const s = createStalkerState();
  stepStalkerPerception(s, 0.1, seen);
  assert.equal(s.phase, "chase");
  const last = { ...s.lastSeen };
  for (let i = 0; i < 20; i++)
    stepStalkerPerception(s, 0.1, {
      ...seen,
      position: { x: i * 3, y: -120, z: -650 },
      cover: true,
      speed: 5,
    });
  assert.equal(s.phase, "search");
  assert.deepEqual(s.lastSeen, last);
  assert.equal(s.concealed, true);
  for (let i = 0; i < 100; i++)
    stepStalkerPerception(s, 0.1, { ...seen, cover: true, speed: 5 });
  assert.equal(s.phase, "roam");
  assert.equal(s.lastSeen, null);
  assert.equal(stalkerMusicActive(s, 60), false);
});
test("Slow in open water, fast swimming in cover and blocked terrain are distinct", () => {
  for (const observation of [
    { ...seen, speed: 5 },
    { ...seen, cover: true, speed: 12 },
    { ...seen, cover: true, speed: 5, boosting: true },
  ]) {
    const s = createStalkerState();
    stepStalkerPerception(s, 0.1, observation);
    assert.equal(s.phase, "chase");
  }
  const s = createStalkerState();
  stepStalkerPerception(s, 0.1, { ...seen, lineOfSight: false });
  assert.equal(s.phase, "roam");
  assert.equal(s.discovered, false);
});
test("shallow nursery immediately cancels pursuit and its retained music", () => {
  const s = createStalkerState();
  stepStalkerPerception(s, 0.1, seen);
  assert.equal(stalkerMusicActive(s, 60), true);
  stepStalkerPerception(s, 0.1, {
    ...seen,
    position: { x: 0, y: -18, z: 75 },
  });
  assert.equal(s.safe, true);
  assert.equal(s.phase, "roam");
  assert.equal(s.lastSeen, null);
  assert.equal(stalkerMusicActive(s, 60), false);
});
test("missile and corpse impacts share a nonextendable finite stagger", () => {
  const s = createStalkerState();
  assert.equal(staggerStalker(s, "bite"), false);
  assert.equal(staggerStalker(s, "missile"), true);
  const until = s.staggerUntil;
  stepStalkerPerception(s, 1, seen);
  assert.equal(staggerStalker(s, "corpse"), false);
  assert.equal(s.staggerUntil, until);
  assert.equal(stalkerStaggered(s), true);
  stepStalkerPerception(s, 1, seen);
  assert.equal(stalkerStaggered(s), false);
  assert.equal(staggerStalker(s, "corpse"), false);
  stepStalkerPerception(s, 8, seen);
  assert.equal(staggerStalker(s, "corpse"), true);
  assert.equal(stalkerStaggered(s), true);
  assert.equal(s.phase, "chase");
  assert.equal("health" in s, false);
});
test("pause and invalid time leave perception and stagger unchanged", () => {
  const s = createStalkerState();
  staggerStalker(s, "missile");
  const before = { ...s };
  for (const dt of [0, -1, NaN]) stepStalkerPerception(s, dt, seen);
  assert.deepEqual(s, before);
});

function sprintAway(state, overrides = {}) {
  stepStalkerPerception(state, 0.1, seen);
  for (let i = 0; i < 40 && state.phase === "chase"; i++)
    stepStalkerPerception(state, 0.1, {
      ...seen,
      distance: 60 + i,
      sprintEffective: true,
      attackClearance: 40,
      ...overrides,
    });
  return state;
}

test("real sprint separation starts finite last-seen search without pretending plant concealment", () => {
  const s = sprintAway(createStalkerState());
  assert.equal(s.phase, "search");
  assert.equal(s.searchReason, "outpaced");
  assert.equal(s.concealed, false);
  assert.deepEqual(s.escapeFrom, seen.position);
  assert.notEqual(s.escapeFrom, s.lastSeen);
  assert.equal(s.reacquireUntil - s.escapedAt, C.escapeReacquireDelay);
  const frozen = { ...s.escapeFrom };
  const until = s.reacquireUntil;
  for (let i = 0; i < 100; i++)
    stepStalkerPerception(s, 0.1, {
      ...seen,
      position: { x: i * 7, y: -120, z: -900 },
      distance: 140,
      sprintEffective: true,
      attackClearance: 70,
    });
  assert.equal(s.phase, "roam");
  assert.equal(s.lastSeen, null);
  assert.deepEqual(s.escapeFrom, frozen);
  assert.equal(s.reacquireUntil, until);
  assert.equal(stalkerMusicActive(s, 140), false);
});

test("commands, sprint time alone, stale interrupted runs and an unsafe real mouth cannot grant escape", () => {
  for (const overrides of [
    { sprintEffective: false, boosting: true },
    { distance: 90 },
    { attackClearance: 31.99 },
    { attackClearance: Infinity },
  ]) {
    const s = sprintAway(createStalkerState(), overrides);
    assert.equal(s.phase, "chase", JSON.stringify(overrides));
    assert.equal(s.escapedAt, null);
  }
  const s = createStalkerState();
  stepStalkerPerception(s, 0.1, seen);
  for (let i = 0; i < 20; i++)
    stepStalkerPerception(s, 0.1, {
      ...seen,
      distance: 60 + i,
      sprintEffective: true,
      attackClearance: 40,
    });
  stepStalkerPerception(s, 0.1, {
    ...seen,
    distance: 80,
    sprintEffective: false,
  });
  assert.equal(s.sprintFor, 0);
  assert.equal(s.sprintStartDistance, null);
  for (let i = 0; i < 20; i++)
    stepStalkerPerception(s, 0.1, {
      ...seen,
      distance: 80 + i,
      sprintEffective: true,
      attackClearance: 40,
    });
  assert.equal(s.phase, "chase");
  assert.equal(s.escapedAt, null);
  const close = createStalkerState();
  stepStalkerPerception(close, 0.1, { ...seen, distance: 5 });
  for (let i = 0; i < 40; i++)
    stepStalkerPerception(close, 0.1, {
      ...seen,
      distance: 5 + i,
      sprintEffective: true,
      attackClearance: 40,
    });
  assert.equal(close.phase, "chase");
  assert.equal(close.escapedAt, null);
});

test("a genuine near return reacquires immediately, cannot refresh the old escape deadline, and far sensing rearms at expiry", () => {
  const s = sprintAway(createStalkerState());
  const until = s.reacquireUntil;
  stepStalkerPerception(s, 0.1, { ...seen, distance: 34, playerLength: 3 });
  assert.equal(s.phase, "chase");
  assert.equal(s.escapeFrom, null);
  assert.equal(s.searchReason, null);
  assert.equal(s.reacquireUntil, until);
  for (let i = 0; i < 40; i++)
    stepStalkerPerception(s, 0.1, {
      ...seen,
      distance: 60 + i,
      sprintEffective: true,
      attackClearance: 40,
    });
  assert.equal(s.phase, "chase");
  assert.equal(s.reacquireUntil, until);
  const far = sprintAway(createStalkerState());
  const deadline = far.reacquireUntil;
  stepStalkerPerception(far, deadline - far.clock - 0.001, {
    ...seen,
    distance: 250,
  });
  assert.notEqual(far.phase, "chase");
  stepStalkerPerception(far, 0.0011, { ...seen, distance: 250 });
  assert.equal(far.phase, "chase");
  assert.equal(far.escapeFrom, null);
  assert.equal(far.escapedAt, null);
});

test("size-aware near reacquisition retains actual terrain, plant and ink sight requirements", () => {
  for (const observation of [
    { lineOfSight: false },
    { cover: true, speed: 5 },
    { ink: true },
  ]) {
    const s = sprintAway(createStalkerState());
    stepStalkerPerception(s, 0.1, { ...seen, distance: 34, ...observation });
    assert.equal(s.phase, "search", JSON.stringify(observation));
  }
  const adult = sprintAway(createStalkerState());
  stepStalkerPerception(adult, 0.1, {
    ...seen,
    distance: 45,
    playerLength: 30,
  });
  assert.equal(adult.phase, "chase");
  const small = sprintAway(createStalkerState());
  stepStalkerPerception(small, 0.1, { ...seen, distance: 45, playerLength: 3 });
  assert.equal(small.phase, "search");
  stepStalkerPerception(small, 0.1, {
    ...seen,
    position: { x: 0, y: -18, z: 75 },
  });
  assert.equal(small.safe, true);
  assert.equal(small.escapeFrom, null);
  assert.equal(small.escapedAt, null);
  assert.equal(small.reacquireUntil, -Infinity);
});

test("escape and nursery cleanup do not extend or erase the separate explosive immunity", () => {
  const s = createStalkerState();
  staggerStalker(s, "missile");
  const staggerUntil = s.staggerUntil;
  const immuneUntil = s.immuneUntil;
  sprintAway(s);
  assert.equal(s.searchReason, "outpaced");
  assert.equal(s.staggerUntil, staggerUntil);
  assert.equal(s.immuneUntil, immuneUntil);
  assert.equal(staggerStalker(s, "corpse"), false);
  stepStalkerPerception(s, 0.1, {
    ...seen,
    position: { x: 0, y: -18, z: 75 },
  });
  assert.equal(s.escapeFrom, null);
  assert.equal(s.staggerUntil, staggerUntil);
  assert.equal(s.immuneUntil, immuneUntil);
  assert.equal(staggerStalker(s, "corpse"), false);
  assert.equal("health" in s, false);
});

test("all characters can actually break the 360m pursuit before first exhaustion using shared vitals and real acceleration", () => {
  for (const character of CHARACTERS)
    for (const fps of [60, 30, 15]) {
      const p = createPlayer(character.id);
      const s = createStalkerState();
      const wallDt = 1 / fps,
        dt = Math.min(wallDt, 0.04);
      let speed = 12,
        gap = 34,
        previous = 0;
      stepStalkerPerception(s, dt, { ...seen, distance: gap });
      for (let step = 0; step < 8 * fps && s.phase === "chase"; step++) {
        const boosting = tickVitals(p, dt, {
          boosting: true,
          depth: 100,
          roundDt: wallDt,
        }).boosting;
        speed = MathUtils.damp(
          speed,
          boosting ? characterMovement(character.id, true).sprintSpeed : 12,
          3,
          dt,
        );
        gap += (speed - C.chaseSpeed) * dt;
        previous += speed * dt;
        stepStalkerPerception(s, dt, {
          ...seen,
          position: { x: 0, y: -120, z: -600 - previous },
          distance: gap,
          boosting,
          sprintEffective: boosting && speed > C.chaseSpeed,
          attackClearance: gap - 24 - 5.15,
        });
        if (p.exhausted) break;
      }
      assert.equal(s.phase, "search", `${character.id} / ${fps}fps`);
      assert.equal(s.searchReason, "outpaced");
      assert.equal(p.exhausted, false);
      assert.ok(p.stamina > 0);
      assert.ok(gap < C.sightRange);
      const escapedAt = s.escapedAt;
      for (let step = 0; step < (C.escapeReacquireDelay + 0.2) / dt; step++) {
        tickVitals(p, dt, { boosting: false, depth: 100, roundDt: wallDt });
        speed = MathUtils.damp(speed, 12, 3, dt);
        const chaseSearchSpeed =
          s.clock - escapedAt < C.searchDuration ? C.searchSpeed : 0;
        gap += (speed - chaseSearchSpeed) * dt;
        previous += speed * dt;
        stepStalkerPerception(s, dt, {
          ...seen,
          position: { x: 0, y: -120, z: -600 - previous },
          distance: gap,
        });
        assert.notEqual(
          s.phase,
          "chase",
          `${character.id} reentered at ${fps}fps`,
        );
      }
      assert.ok(gap > C.sightRange);
      assert.equal(s.escapeFrom, null);
      assert.equal(s.phase, "roam");
      // 不再依靠跑出360米才脱战；搜索后按冻结位置反向离开，视距届满已在真正范围之外。
      const minimumEndGap =
        C.escapeRootDistance +
        12 * C.escapeReacquireDelay -
        C.searchSpeed * C.searchDuration;
      assert.ok(minimumEndGap > C.sightRange);
    }
});

test("concealment settlement and perception share actual cover and finite nonnegative slow-speed eligibility", () => {
  for (const speed of [0, 5, C.slowLimit]) {
    const observation = { cover: true, speed, boosting: false };
    assert.equal(stalkerConcealed(observation), true);
    const s = createStalkerState();
    stepStalkerPerception(s, 0.04, { ...seen, ...observation });
    assert.equal(s.concealed, true);
    assert.equal(s.lastSeen, null);
  }
  for (const observation of [
    { cover: false, speed: 5 },
    { cover: { covered: true }, speed: 5 },
    { cover: true, speed: C.slowLimit + 0.001 },
    { cover: true, speed: 5, boosting: true },
    { cover: true, speed: -0.1 },
    { cover: true, speed: NaN },
    { cover: true, speed: Infinity },
    { cover: true, speed: -Infinity },
    { cover: true },
  ]) {
    assert.equal(
      stalkerConcealed(observation),
      false,
      JSON.stringify(observation),
    );
    const s = createStalkerState();
    stepStalkerPerception(s, 0.04, {
      ...seen,
      ...observation,
      speed: observation.speed,
    });
    assert.equal(s.concealed, false);
    assert.equal(s.phase, "chase");
  }
  assert.equal(stalkerConcealed(), false);
});
