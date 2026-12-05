import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {
  createTitanSleepingBreath,
  TITAN_SLEEP_BREATH as settings,
} from "../src/bermuda_titan_sleeping_breath.js";
import { createTitanSnoreSamples } from "../src/bermuda_titan_snore_audio.js";
import {
  castSegment,
  isPositionBlocked,
  bodyRadius,
} from "../src/collision.js";
import { createBermudaOcean } from "../src/bermuda_ocean.js";

const point = (x, y = 0, z = 0) => new T.Vector3(x, y, z);
function fixture(obstruct) {
  const breath = createTitanSleepingBreath(new T.Group(), { obstruct }),
    state = { sleeping: true };
  breath.reset(5);
  const args = {
    state,
    mouth: point(0),
    direction: point(1),
    position: point(25),
    body: { length: 3, radius: 0.65, forward: point(1) },
    nearLair: true,
  };
  return {
    breath,
    state,
    args,
    step: (dt = 0.1, extra) => breath.step(dt, { ...args, ...extra }),
  };
}
function advanceUntil(f, kind) {
  for (let t = 0; t < 500; t++)
    if (f.step().some((e) => e.kind === kind)) return t;
  assert.fail("Missing " + kind);
}

test("A local snore starts a burst of two or three independently warned stones; distant swimmers hear nothing", () => {
  const f = fixture();
  for (let n = 0; n < 500; n++)
    assert.deepEqual(f.step(0.25, { position: point(250) }), []);
  const warnings = [],
    launches = [],
    snores = [];
  for (let tick = 0; tick < 370; tick++) {
    const events = f.step();
    for (const e of events) {
      if (e.kind === "sleep_snore") {
        assert.ok(e.strength > 0.9);
        snores.push(tick);
      }
      if (e.kind === "sleep_fireball_warning") {
        warnings.push([tick, e.shotIndex, e.volleySize]);
        assert.equal(
          f.breath.root.getObjectByName("titan_sleep_mouth_sparks").visible,
          true,
        );
      }
      if (e.kind === "sleep_fireball_launched") {
        launches.push([tick, e.shotIndex, e.volleySize]);
        assert.ok(f.breath.snapshot.position.distanceTo(f.args.mouth) < 1e-6);
      }
    }
  }
  assert.ok(snores.length >= 4);
  assert.deepEqual(
    warnings.map((x) => x.slice(1)),
    [
      [1, 3],
      [2, 3],
      [3, 3],
      [1, 2],
      [2, 2],
    ],
  );
  assert.deepEqual(
    launches.map((x) => x.slice(1)),
    warnings.map((x) => x.slice(1)),
  );
  for (let i = 0; i < warnings.length; i++) {
    const delay = (launches[i][0] - warnings[i][0]) * 0.1;
    assert.ok(delay >= (warnings[i][1] === 1 ? 2.1 : 1.5));
  }
  assert.ok((launches[3][0] - launches[2][0]) * 0.1 > 9);
  f.breath.dispose();
});

test("Each warning tracks lateral motion, locks long enough to dodge, and later shots reacquire separately", () => {
  const f = fixture(),
    pos = point(26, 0, 11);
  f.args.position = pos;
  advanceUntil(f, "sleep_fireball_warning");
  const startAim = f.breath.snapshot.direction.clone();
  const startAge = f.breath.snapshot.age;
  assert.deepEqual(f.step(8, { active: false }), []);
  assert.equal(f.breath.snapshot.age, startAge);
  while (!f.breath.snapshot.locked) {
    const previous = pos.clone();
    pos.z += 0.38;
    f.step(0.1, { previous });
  }
  const locked = f.breath.snapshot.lockedPoint.clone(),
    lockedAim = f.breath.snapshot.direction.clone();
  assert.ok(locked.z > pos.z + 3);
  assert.ok(lockedAim.angleTo(startAim) > 0.12);
  let launched = false,
    lockedSteps = 0;
  while (!launched) {
    const previous = pos.clone();
    pos.z -= 1.1;
    launched = f
      .step(0.1, { previous })
      .some((e) => e.kind === "sleep_fireball_launched");
    assert.ok(f.breath.snapshot.lockedPoint.distanceTo(locked) < 1e-8);
    assert.ok(f.breath.snapshot.direction.angleTo(lockedAim) < 1e-6);
    lockedSteps++;
  }
  assert.ok(lockedSteps >= 9);
  const events = [];
  for (let i = 0; i < 70; i++) events.push(...f.step(0.1, { previous: pos }));
  assert.deepEqual(
    events.filter((e) => e.damage).map((e) => [e.shotIndex, e.damage]),
    [
      [2, 20],
      [3, 20],
    ],
  );
  f.breath.dispose();
});

test("Real moving body gets one direct hit; solid cover in the flight path or between the surfaces prevents it", () => {
  for (const kind of ["open", "wall", "guard"]) {
    let wallEnabled = false;
    const walls = [{ type: "sphere", center: point(16, 1), radius: 3 }];
    const f = fixture((a, b, radius, options) => {
      if (kind === "guard" && wallEnabled && radius === 0.025) {
        assert.equal(options.originGrace, false);
        return { distance: 0.01 };
      }
      return kind === "wall" && wallEnabled
        ? castSegment(a, b, walls, radius)
        : null;
    });
    advanceUntil(f, "sleep_fireball_launched");
    wallEnabled = true;
    const events = [];
    for (let i = 0; i < 18; i++) events.push(...f.step());
    assert.deepEqual(
      events.filter((e) => e.damage).map((e) => e.damage),
      kind === "open" ? [20] : [],
    );
    f.breath.dispose();
  }
});

test("Paused frames freeze state, zero-time pickup or reset immediately retires both a warning and an in-flight projectile", () => {
  for (const kind of ["sleep_fireball_launched", "sleep_fireball_warning"]) {
    const f = fixture();
    advanceUntil(f, kind);
    const phase = f.breath.snapshot.phase;
    f.state.relicHeld = true;
    f.step(0.1, { active: false });
    assert.equal(f.breath.snapshot.phase, phase);
    f.step(0);
    assert.equal(f.breath.snapshot.phase, "idle");
    assert.equal(f.breath.root.visible, false);
    assert.equal(f.state.sleepCough, 0);
    f.state.relicHeld = false;
    f.breath.reset(5);
    advanceUntil(f, kind);
    f.breath.reset(9);
    assert.equal(f.breath.root.visible, false);
    f.breath.dispose();
  }
});

test("The final partial flight step respects the projectile range before a farther contact", () => {
  const f = fixture();
  f.args.position = point(0, 0, 50);
  advanceUntil(f, "sleep_fireball_launched");
  const s = f.breath.snapshot.shots[0];
  f.args.position = point(-250, 150, 30);
  let traveled = 0;
  for (let n = 0; n < 40; n++) {
    const prev = s.position.clone(),
      jet =
        settings.jetDecay *
        (Math.exp(-s.age / settings.jetDecay) -
          Math.exp(-(s.age + 0.25) / settings.jetDecay)),
      next = prev
        .clone()
        .addScaledVector(s.course, 0.25)
        .addScaledVector(s.jetDelta, jet);
    next.y -= 0.5 * settings.gravity * 0.25 ** 2;
    const length = prev.distanceTo(next);
    if (traveled + length > settings.range) {
      const p = prev
        .clone()
        .addScaledVector(
          next.clone().sub(prev).normalize(),
          settings.range - traveled + settings.radius + 0.03,
        );
      const events = f.step(0.25, {
        position: p,
        previous: p,
        body: { length: 0, radius: 0 },
      });
      assert.ok(events.every((e) => !e.damage));
      assert.equal(s.phase, "impact");
      assert.ok(
        Math.abs(traveled + prev.distanceTo(s.position) - settings.range) <
          1e-6,
      );
      f.breath.dispose();
      return;
    }
    f.step(0.25);
    traveled += prev.distanceTo(s.position);
  }
  assert.fail("Ember never reached its bounded range");
});

test("Actual HF lips reach both near and far sides; individual stones still hit the natural basalt in front of a sheltered swimmer", () => {
  const ocean = createBermudaOcean(new T.Group()),
    quest = ocean.titanQuest;
  try {
    const forward = ocean.titan.direction.clone();
    const cases = [
      ["near front", [-119.43, -605.43, -1589.93], true],
      ["far front", [-61.01, -613.69, -1589.93], true],
      ["near left", [-143.19, -602.07, -1559.93], true],
      ["near right", [-139.23, -602.63, -1614.93], true],
      ["far left", [-104.58, -607.53, -1529.93], true],
      ["far right", [-99.62, -604.23, -1645.93], true],
      ["behind basalt", [-67.46, -603.51, -1603.89], false],
      ["behind guarding arm", ocean.titan.waitPoint.toArray(), false],
    ];
    for (const [name, xyz, exposed] of cases) {
      quest.reset({ seed: 5 });
      const position = new T.Vector3(...xyz),
        hits = [],
        launches = [],
        impacts = [];
      assert.ok(ocean.caves.records[0].contains(position, 0), name);
      const radius = bodyRadius(3);
      const geometry = [
        ...ocean.colliders,
        ...ocean.dynamicContacts(position, position, { radius, padding: 1.5 }),
      ];
      assert.equal(
        isPositionBlocked(position, {
          radius,
          length: 3,
          forward,
          colliders: geometry,
        }),
        false,
        name + " must be swimmable",
      );
      assert.ok(
        position.y >
          ocean.contactSurface.supportHeight(position.x, position.z, radius),
        name + " must clear the floor",
      );
      let concurrent = 0;
      for (let frame = 0; frame < 195; frame++) {
        const events = quest.step(0.1, {
          position,
          previous: position,
          forward,
          playerLength: 3,
        });
        const stones = quest.sleepingBreath.shots;
        concurrent = Math.max(
          concurrent,
          stones.filter((x) => x.phase === "flight").length,
        );
        for (const shot of stones)
          if (shot.phase === "impact" && shot.age === 0)
            impacts.push(shot.position.clone());
        for (const ev of events) {
          if (ev.kind === "sleep_fireball_launched") {
            launches.push(ev.shotIndex);
            assert.ok(
              ocean.titan.mouth.distanceTo(stones[ev.shotIndex - 1].position) <
                1e-4,
            );
          }
          if (ev.kind === "sleep_fireball_hit")
            hits.push([ev.shotIndex, ev.damage]);
        }
      }
      assert.deepEqual(launches, [1, 2, 3], name);
      assert.deepEqual(
        hits,
        exposed
          ? [
              [1, 20],
              [2, 20],
              [3, 20],
            ]
          : [],
        name,
      );
      if (name.startsWith("far")) assert.ok(concurrent >= 2, name);
      if (name === "behind basalt") {
        assert.equal(impacts.length, 3);
        assert.ok(
          impacts.every(
            (x) =>
              x.distanceTo(position) > 7 &&
              x.distanceTo(ocean.titan.mouth) > 55,
          ),
        );
      }
      assert.equal(quest.state.sleeping, true);
      assert.equal(quest.hazards.lava.emitting, false);
    }
  } finally {
    ocean.dispose();
  }
});

test("Waking during a later warning extinguishes all live stones and their scheduled follow-ups", () => {
  const f = fixture();
  f.args.position = point(90);
  for (let tick = 0; tick < 180; tick++) {
    f.step();
    if (
      f.breath.snapshot.shotIndex === 2 &&
      f.breath.snapshot.phase === "warning" &&
      f.breath.snapshot.shots.some((s) => s.phase === "flight")
    )
      break;
  }
  assert.equal(f.breath.snapshot.phase, "warning");
  assert.equal(f.breath.snapshot.shotIndex, 2);
  assert.ok(f.breath.snapshot.shots.some((s) => s.phase === "flight"));
  f.state.sleeping = false;
  f.step(0);
  assert.ok(f.breath.snapshot.shots.every((s) => s.phase === "idle"));
  assert.equal(f.breath.snapshot.volleySize, 0);
  assert.equal(f.breath.root.visible, false);
  for (let i = 0; i < 120; i++) assert.deepEqual(f.step(), []);
  f.breath.dispose();
});
test("Leaving and immediately re-entering does not replace live stones with a new volley", () => {
  const f = fixture();
  f.args.position = point(100);
  advanceUntil(f, "sleep_fireball_launched");
  const first = f.breath.snapshot.shots[0];
  const origin = first.position.clone();
  f.step(0.1, { nearLair: false });
  for (let i = 0; i < 29; i++) {
    assert.ok(f.step().every((e) => e.kind !== "sleep_fireball_launched"));
    assert.equal(first.phase, "flight");
  }
  assert.ok(first.position.distanceTo(origin) > 60);
  f.breath.dispose();
});

test("Underwater snore keeps a voiced first rasp, softer exhale and tapered ends", () => {
  const samples = createTitanSnoreSamples(),
    energy = (a, b) => {
      let sum = 0;
      for (let n = a; n < b; n++) sum += samples[n] ** 2;
      return sum / (b - a);
    };
  assert.ok(samples.every(Number.isFinite));
  assert.equal(samples[0], 0);
  assert.ok(Math.abs(samples.at(-1)) < 1e-5);
  assert.ok(energy(3600, 9400) > energy(11500, 16200));
  assert.ok(energy(11500, 16200) > 0.001);
});
