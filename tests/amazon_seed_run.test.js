import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  createAmazonSeedRun,
  SEED_RUN_RULES as rules,
  seedRunCourse,
  SEED_RUN_GUIDE,
} from "../src/amazon_seed_run.js";
import {
  amazonChannels,
  AMAZON_LAYOUT,
  AMAZON_WORLD,
  amazonSeabedHeight,
  amazonSurfaceHeight,
} from "../src/amazon_config.js";
import { t } from "../src/i18n.js";
import { amazonSeedHudPresentation } from "../src/amazon_seed_hud.js";
import {
  seedRiverBearing,
  seedRegionRiverDistance,
} from "../src/amazon_seed_navigation.js";

function setup(values = [0.2, 0.2, 0.1, 0.9]) {
  let n = 0;
  const run = createAmazonSeedRun(() => values[n++ % values.length]);
  run.reset();
  const position = run.state.source.clone();
  const actor = { player: {}, position, blocked: () => false };
  const step = (d, options = {}) => run.step(d, { ...actor, ...options });
  const drift = () => {
    assert.equal(step(0.01), "rustle");
    assert.equal(step(rules.warning), "fall");
  };
  const acquire = () => {
    drift();
    position.copy(run.fruit);
    position.y -= 0.2;
    assert.equal(step(0.01, { mouthEnd: run.fruit.clone() }), "gathered");
  };
  function locate() {
    position.copy(run.state.plug).setY(-8);
    assert.equal(step(0.01), "located");
  }
  return { run, position, actor, step, drift, acquire, locate };
}

test("fruit warns locally, retries a missed fall without rerolling the shore, and reset can choose another bank", () => {
  const { run, position, step, drift } = setup([
    0.1, 0.1, 0.05, 0.8, 0.95, 0.95,
  ]);
  const old = position.clone();
  position.z += 200;
  step(2);
  assert.equal(run.state.phase, "seek");
  position.copy(old);
  drift();
  const drift1 = run.state.driftZ;
  assert.equal(step(rules.drift), "missed");
  drift();
  assert.notEqual(run.state.driftZ, drift1);
  assert.ok(run.state.source.equals(old));
  run.reset();
  assert.equal(run.state.side, 1);
  assert.equal(run.state.planted, 0);
});

test("both moving mouth contact and rear squid arms can catch fruit, but not through rock, above water or while dead", () => {
  const { run, position, step, drift } = setup();
  drift();
  const target = run.fruit.clone(),
    a = target.clone().addScalar(-6),
    b = target.clone().addScalar(6);
  assert.equal(
    step(0.01, { mouthEnd: b, mouthStart: a, blocked: () => true }),
    undefined,
  );
  assert.equal(
    step(0.01, { player: { dead: true }, mouthEnd: target }),
    undefined,
  );
  const y = position.y;
  position.y = 8;
  assert.equal(step(0.01, { armEnd: target }), undefined);
  position.y = y;
  assert.equal(step(0.01, { armStart: a, armEnd: b }), "gathered");
  assert.equal(run.state.phase, "travel");
  assert.equal(run.target, run.state.plug);
  assert.equal(run.state.planted, 0);
});

test("the destination river locks once in water from any approach, without a waypoint or depth requirement", () => {
  for (const depth of [-2, -25, -65]) {
    const { run, position, step, acquire } = setup();
    acquire();
    const { plug, destinationSide } = run.state;
    const x = amazonChannels(plug.z).find(
      (c) => c.side === destinationSide,
    ).center;
    assert.equal(run.target, run.state.plug);
    position.set(-x, depth, plug.z);
    assert.equal(step(0.1), undefined);
    position.set(x, depth, plug.z - 3 * rules.regionReach);
    assert.equal(step(0.1), undefined);
    position.set(x, AMAZON_WORLD.surfaceY + 1, plug.z);
    assert.equal(step(0.1), undefined);
    position.y = amazonSeabedHeight(x, plug.z) - 5;
    assert.equal(step(0.1), undefined);
    position.y = depth;
    for (const key of ["dead", "won", "timedOut"])
      assert.equal(step(0.1, { player: { [key]: true } }), undefined);
    assert.equal(step(0), undefined);
    assert.equal(step(0.1), "located");
    assert.equal(run.target, plug);
    position.copy(run.state.source);
    assert.equal(step(0.1), undefined);
    assert.equal(run.target, plug);
    run.reset();
    assert.equal(run.state.phase, "seek");
  }
});

test("the delivery destination stays fixed across route choices, headings and depth changes", () => {
  for (const bank of [0.1, 0.9]) {
    const { run, position, acquire } = setup([bank, 0.1, 0.1]);
    acquire();
    const target = run.state.plug.clone();
    for (const p of [
      [0, -28, AMAZON_LAYOUT.minRouteZ],
      [-420, -80, -970],
      [420, -28, -170],
    ]) {
      position.set(...p);
      assert.ok(run.target.equals(target));
      assert.equal(run.state.phase, "travel");
    }
    assert.equal(typeof run.bearing, "undefined");
  }
});

test("the upstream leaf plug opens only to a live underwater sprint and stays open when sowing is interrupted", () => {
  const { run, position, step, acquire, locate } = setup();
  acquire();
  locate();
  const { beds, plug } = run.state;
  assert.equal(run.target, plug);
  position.copy(beds[0]);
  step(2, { slow: true, sprint: true });
  assert.equal(run.state.plugCleared, false);
  position.copy(plug);
  step(2, { slow: true });
  step(0.1, { sprint: true, blocked: () => true });
  for (const key of ["dead", "won", "timedOut"])
    step(0.1, { sprint: true, player: { [key]: true } });
  assert.equal(run.state.plugCleared, false);
  assert.equal(step(0.1, { sprint: true }), "opened");
  assert.equal(run.target, beds[0]);
  position.copy(beds[1]);
  step(1, { slow: true });
  assert.equal(run.state.planted, 0);
  position.copy(beds[0]);
  step(0.3, { slow: true });
  assert.ok(run.state.hold > 0);
  step(0.1, { slow: true, sprint: true });
  assert.equal(run.state.hold, 0);
  step(0.25, { slow: true });
  step(0.1, { slow: true, blocked: () => true });
  assert.equal(run.state.hold, 0);
  assert.equal(run.state.plugCleared, true);
  assert.equal(step(rules.slowSeconds, { slow: true }), "planted");
  assert.equal(run.target, beds[1]);
});

function reachEddy(values) {
  const fixture = setup(values);
  const { run, position, step, acquire, locate } = fixture;
  acquire();
  locate();
  position.copy(run.target);
  assert.equal(step(0.01, { sprint: true }), "opened");
  position.copy(run.target);
  assert.equal(step(rules.slowSeconds, { slow: true }), "planted");
  position.copy(run.target);
  return fixture;
}

test("all four second-bed approaches guide the swimmer up and around the bend before giving depth", () => {
  for (const bank of [0.1, 0.9])
    for (const layout of [0.1, 0.9]) {
      const { run, position, step } = reachEddy([bank, layout, 0.1]);
      const [first, final] = run.state.beds;
      const centre = (z) =>
        amazonChannels(z).find((c) => c.side === run.state.destinationSide)
          .center;
      position.copy(first);
      const view = (locale = "zh-CN") =>
        amazonSeedHudPresentation(run, position, AMAZON_WORLD, locale);
      assert.equal(run.target, final);
      assert.equal(view().instruction, run.hint(position));
      assert.equal(view().instruction, run.bendHint(position));
      assert.match(view().instruction, /先上浮到河心，过弯再下潜/);
      assert.match(view("en").instruction, /Rise to midstream/);
      assert.doesNotMatch(view().distance, /目标深度/);
      assert.equal(view().depth, "");
      position.set(centre(first.z), -28, first.z);
      assert.match(view().instruction, /沿河心过弯/);
      assert.match(view("en").instruction, /Stay midstream/);
      assert.equal(view().timing.visible, false);
      position.set(centre(final.z), -28, final.z);
      assert.equal(run.bendHint(position), "");
      assert.match(view().distance, /目标深度/);
      assert.match(view().depth, /下方/);
      assert.equal(view().arrived, false);
      position.copy(final);
      step(0.05);
      assert.equal(view().arrived, true);
      assert.equal(view().timing.ready, false);
      assert.equal(run.target, final);
      position.copy(first);
      run.dropOnHit(position);
      assert.equal(run.bendHint(position), "");
      assert.equal(view().step, "lost");
      run.reset();
      assert.equal(run.bendHint(position), "");
    }
});

test("the eddy keeps the seed on early or mistimed release and accepts exactly one release in a displayed lull", () => {
  for (const bank of [0.1, 0.9])
    for (const layout of [0.1, 0.9]) {
      const { run, position, step } = reachEddy([bank, layout, 0.1]);
      step(rules.steadySeconds, { slow: true });
      // 本帧跨入静水，但上一帧显示急流；提前松手应留下种子。
      assert.equal(step(rules.calmStart, {}), "washed");
      assert.equal(run.state.planted, 1);
      assert.ok(run.state.retryFlash > 0);
      assert.equal(run.calm, true);
      step(0.05, { slow: true });
      assert.equal(step(0.01), "washed");
      // 长按跨过完整周期也不能自动结算。
      step(rules.pulseSeconds, { slow: true });
      assert.equal(run.state.planted, 1);
      assert.equal(run.calm, true);
      assert.equal(step(0.05, { slow: true, blocked: () => true }), undefined);
      assert.equal(step(0.01), undefined);
      step(rules.steadySeconds, { slow: true });
      assert.equal(step(0.01, { sprint: true }), undefined);
      assert.equal(step(0.01), undefined);
      step(rules.steadySeconds, { slow: true });
      position.x += rules.eddyRadius + 1;
      assert.equal(step(0.05), undefined);
      assert.equal(run.state.hold, 0);
      position.copy(run.target);
      step(rules.pulseSeconds + rules.calmStart - run.state.pulse);
      step(rules.calmEnd - rules.calmStart - 0.01, { slow: true });
      // 上一帧仍是静水，恰在边界松手也应成功。
      assert.equal(run.calm, true);
      assert.equal(step(0.02), "restored");
      assert.equal(run.state.planted, 2);
      assert.equal(run.target, null);
      assert.equal(step(0.01), undefined);
    }
});

test("pause, terminal states and cancelled controls do not release a held seed; reset closes the plug", () => {
  const { run, step } = reachEddy();
  step(rules.calmStart + 0.1, { slow: true });
  assert.equal(run.calm, true);
  const pulse = run.state.pulse;
  for (const key of ["dead", "won", "timedOut"])
    assert.equal(step(1, { player: { [key]: true } }), undefined);
  assert.equal(step(0), undefined);
  assert.equal(run.state.pulse, pulse);
  run.cancelSowing();
  assert.equal(run.state.hold, 0);
  assert.equal(run.state.pulse, pulse);
  assert.equal(step(0.01), undefined);
  assert.equal(run.state.planted, 1);
  assert.ok(run.state.plugCleared);
  run.reset();
  assert.equal(run.state.pulse, 0);
  assert.equal(run.state.hold, 0);
  assert.equal(run.state.planted, 0);
  assert.equal(run.state.plugCleared, false);
  assert.equal(run.state.phase, "seek");
});

test("all four forest courses stay in water, use distinct nearby beds and translate both the mission and live hints", () => {
  for (const side of [-1, 1])
    for (const variant of [0, 1]) {
      const { source, plug, beds } = seedRunCourse(side, variant);
      for (const p of [source, plug, ...beds]) {
        assert.ok(amazonSurfaceHeight(p.x, p.z) < -2);
        assert.ok(p.y - amazonSeabedHeight(p.x, p.z) >= 7.99);
        assert.ok(Number.isFinite(p.y));
      }
      assert.ok(
        plug.distanceTo(beds[0]) > rules.plantRadius + rules.plugRadius,
      );
      assert.ok(beds[0].distanceTo(beds[1]) > 80);
      assert.ok(source.x * beds[0].x < 0);
      assert.ok(
        Math.abs(source.x - beds[0].x) >
          0.42 * (AMAZON_WORLD.maxX - AMAZON_WORLD.minX),
      );
    }
  for (const key of ["name", "text", "counter", "habitat", "effect"])
    assert.doesNotMatch(t(SEED_RUN_GUIDE[key], [], "en"), /[\u3400-\u9fff]/u);
  const { run, position, step, acquire, locate } = setup();
  const checkHint = () => {
    assert.ok(run.hint());
    assert.doesNotMatch(t(run.hint(), [], "en"), /[\u3400-\u9fff]/u);
  };
  checkHint();
  acquire();
  checkHint();
  locate();
  checkHint();
  position.copy(run.target);
  step(0.05, { sprint: true });
  checkHint();
  position.copy(run.target);
  step(0.2, { slow: true });
  assert.match(t(run.hint(), [], "en"), /Sowing \d+%/);
  step(rules.slowSeconds, { slow: true });
  checkHint();
  position.copy(run.target);
  step(0.05);
  checkHint();
  step(0.1, { slow: true });
  checkHint();
  step(rules.steadySeconds, { slow: true });
  checkHint();
  assert.equal(step(0.01), "washed");
  checkHint();
  step(rules.calmStart, { slow: true });
  checkHint();
});

test("each fixed destination retains an adult-clear river route to the plug and both silt beds", async () => {
  const { createAmazonOcean } = await import("../src/amazon_ocean.js");
  const { isPositionBlocked, bodyRadius, castBodySegment, resolveMotion } =
    await import("../src/collision.js");
  const { bodyTerrainFloor } = await import("../src/terrain_contact.js");
  const { queryStaticColliders } = await import(
    "../src/static_collider_grid.js"
  );
  const ocean = createAmazonOcean(new THREE.Group());
  try {
    const colliders = [...ocean.navigationColliders, ...ocean.barriers];
    for (const side of [-1, 1])
      for (const variant of [0, 1]) {
        const { source, plug, beds } = seedRunCourse(side, variant);
        function passable(point, forward) {
          const opts = {
            length: (30 * 0.52) / 0.42,
            radius: bodyRadius(30),
            forward,
            colliders,
          };
          const context = JSON.stringify({ side, variant, point, forward });
          assert.equal(isPositionBlocked(point, opts), false, context);
          assert.ok(
            point.y >=
              bodyTerrainFloor(point.x, point.z, {
                ...opts,
                heightAt: ocean.heightAt,
                margin: 0.64,
              }),
            context,
          );
        }
        for (const point of [source, ...beds])
          for (const z of [-1, 1]) passable(point, new THREE.Vector3(0, 0, z));
        for (let i = 0; i < 8; i++) {
          const yaw = (i * Math.PI) / 4;
          passable(plug, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
        }
        const { run, position, step, acquire } = setup([
          side < 0 ? 0.1 : 0.9,
          variant ? 0.9 : 0.1,
          0.2,
        ]);
        acquire();
        position.y = -28;
        let travel = 0,
          southernZ = position.z;
        while (run.state.phase === "travel" && travel < 2300) {
          assert.equal(run.target, run.state.plug);
          const direction = seedRiverBearing(
            position,
            seedRegionRiverDistance(
              run.state.destinationSide,
              run.state.plug.z,
            ),
            new THREE.Vector3(),
          );
          assert.equal(direction.y, 0);
          assert.ok(Math.abs(1 - direction.length()) < 1e-6);
          passable(position, direction);
          position.addScaledVector(direction, 3);
          travel += 3;
          southernZ = Math.max(southernZ, position.z);
          step(0.1);
        }
        assert.equal(run.state.phase, "plant");
        assert.ok(travel > 1000 && southernZ > 0);
        assert.equal(run.target, run.state.plug);
        const downstream = beds[0].clone().sub(plug).setY(0).normalize();
        const samples = Math.ceil(plug.distanceTo(beds[0]) * 4);
        for (let i = 0; i <= samples; i++)
          passable(plug.clone().lerp(beds[0], i / samples), downstream);

        // 两床的直线会穿过弯道泥脊；保留原坐标，实际先入中槽、升到开放上层再缓降。
        const centre = (z) =>
          amazonChannels(z).find((channel) => channel.side === -side).center;
        const [firstBed, finalBed] = beds;
        const finalLeg = [
          firstBed.clone(),
          new THREE.Vector3(centre(firstBed.z), firstBed.y + 12, firstBed.z),
          new THREE.Vector3(centre(firstBed.z), -28, firstBed.z),
        ];
        const bends = Math.ceil(Math.abs(finalBed.z - firstBed.z) / 8);
        for (let i = 1; i <= bends; i++) {
          const z = THREE.MathUtils.lerp(firstBed.z, finalBed.z, i / bends);
          finalLeg.push(new THREE.Vector3(centre(z), -28, z));
        }
        finalLeg.push(
          new THREE.Vector3(centre(finalBed.z), finalBed.y + 12, finalBed.z),
          finalBed.clone(),
        );
        let previousForward = downstream;
        let sweptDistance = 0;
        for (let segment = 1; segment < finalLeg.length; segment++) {
          const from = finalLeg[segment - 1];
          const to = finalLeg[segment];
          const forward = to.clone().sub(from).normalize();
          const fromRotation = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, -1),
            previousForward,
          );
          const toRotation = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, -1),
            forward,
          );
          const turnSteps = Math.max(
            1,
            Math.ceil(fromRotation.angleTo(toRotation) / (Math.PI / 36)),
          );
          // 转向也检查完整身体，不能以窄鼻端射线或到点后瞬间改朝向代替通行。
          for (let i = 0; i <= turnSteps; i++)
            passable(
              from,
              new THREE.Vector3(0, 0, -1).applyQuaternion(
                fromRotation.clone().slerp(toRotation, i / turnSteps),
              ),
            );
          const dimensions = {
            length: (30 * 0.52) / 0.42,
            radius: bodyRadius(30),
            forward,
          };
          const options = {
            ...dimensions,
            colliders: (a, b, queryDimensions) =>
              queryStaticColliders(colliders, a, b, queryDimensions),
            floorHeight: (x, z) =>
              bodyTerrainFloor(x, z, {
                ...dimensions,
                heightAt: ocean.heightAt,
                margin: 0.64,
              }),
            bounds: { ...AMAZON_WORLD, maxY: AMAZON_WORLD.surfaceY - 0.5 },
          };
          const steps = Math.ceil(from.distanceTo(to) / 0.75);
          let previous = from;
          for (let i = 1; i <= steps; i++) {
            const point = from.clone().lerp(to, i / steps);
            const context = JSON.stringify({ side, variant, segment, i });
            passable(point, forward);
            assert.equal(
              castBodySegment(previous, point, options),
              null,
              context,
            );
            const resolved = resolveMotion(previous, point, options);
            assert.equal(resolved.stuck, false, context);
            assert.ok(
              new THREE.Vector3(
                resolved.position.x,
                resolved.position.y,
                resolved.position.z,
              ).distanceTo(point) < 1e-5,
              `${context}: route must not rely on terrain projection or collision recovery`,
            );
            sweptDistance += previous.distanceTo(point);
            previous = point;
          }
          previousForward = forward;
        }
        assert.ok(sweptDistance > 350 && sweptDistance < 450);
        assert.ok(finalLeg.at(-1).equals(finalBed));
      }
  } finally {
    ocean.dispose();
  }
});

test("a hit drops cargo only while carrying, emits one event, and permits returning to a marker without a timer", () => {
  const { run, position, acquire, step } = setup();
  assert.equal(run.dropOnHit(position), undefined);
  acquire();
  const origin = position.clone();
  // 沿果岸直游，在水中留下真实的掉落候选点。
  for (let i = 0; i < 6; i++) {
    position.z += 3;
    step(0.1);
  }
  assert.equal(run.dropOnHit(position), "dropped");
  const marker = run.target.clone();
  assert.ok(
    position.distanceTo(marker) >= 12 && position.distanceTo(marker) <= 24,
  );
  assert.equal(marker.x, origin.x);
  assert.equal(marker.y, origin.y);
  assert.equal(run.state.phase, "dropped");
  assert.match(run.hint(), /掉落/);
  assert.equal(run.dropOnHit(origin), undefined);
  assert.ok(run.target.equals(marker));
  assert.equal(step(0), undefined);
  for (const key of ["dead", "won", "timedOut"]) {
    assert.equal(step(1, { player: { [key]: true } }), undefined);
  }
  assert.equal(step(2, { mouthEnd: marker }), "dropped");
  assert.equal(step(300, { armEnd: marker }), undefined);
  position.z += 5;
  assert.equal(step(5, { armEnd: marker }), undefined);
  position.copy(marker);
  assert.equal(step(0.01, { blocked: () => true }), undefined);
  assert.equal(step(0.01), "recovered");
  assert.equal(run.target, run.state.plug);
  assert.equal(step(0.01), undefined);
  assert.equal(run.state.planted, 0);
});

test("stationary hits require a real return; every species can recover by body, mouth or squid arm", () => {
  for (const part of ["body", "mouth", "arm"]) {
    const { run, position, acquire, step } = setup();
    acquire();
    run.dropOnHit(position);
    const marker = run.target.clone();
    assert.ok(marker.equals(position));
    assert.equal(step(0.02), "dropped");
    assert.equal(step(10), undefined);
    position.z -= 14;
    assert.equal(step(0.02, { mouthEnd: marker, armEnd: marker }), undefined);
    if (part === "body") {
      position.z += 10;
      assert.equal(step(0.02), "recovered");
    } else {
      position.z += 4;
      const a = marker.clone();
      const b = marker.clone();
      a.x -= rules.pickup + 2;
      b.x += rules.pickup + 2;
      assert.equal(
        step(0.02, { [part + "Start"]: a, [part + "End"]: b }),
        "recovered",
      );
    }
    assert.equal(run.state.phase, "travel");
  }
});

test("drops while breaching, under terrain, in an island, or outside the river stay on the recent water trail", () => {
  for (const bad of [
    new THREE.Vector3(0, 12, -400),
    new THREE.Vector3(0, -4, -500),
    new THREE.Vector3(0, -600, -500),
    new THREE.Vector3(999, -10, -500),
    new THREE.Vector3(0, -10, Infinity),
  ]) {
    const { run, position, acquire, step } = setup();
    acquire();
    const valid = position.clone();
    position.copy(bad);
    step(0.1);
    assert.equal(run.dropOnHit(position), "dropped");
    assert.ok(run.target.equals(valid));
    assert.equal(step(0.01), "dropped");
    run.reset();
    assert.equal(run.state.phase, "seek");
    assert.ok(run.target.equals(run.state.source));
    assert.equal(run.dropOnHit(position), undefined);
  }
});

test("a hit interrupts sowing, then restores the unlocked bed and only the seeds still unplanted", () => {
  const { run, position, step } = reachEddy();
  step(rules.calmStart + 0.1, { slow: true });
  assert.ok(run.state.hold > 0);
  const bed = position.clone();
  assert.equal(run.dropOnHit(position), "dropped");
  assert.equal(run.state.planted, 1);
  assert.equal(run.state.plugCleared, true);
  assert.equal(run.state.hold, 0);
  assert.equal(run.calm, false);
  assert.equal(step(0.01), "dropped");
  position.copy(run.target);
  position.z -= 8;
  step(0.01);
  position.copy(run.target);
  assert.equal(step(0.01), undefined);
  assert.equal(step(2), "recovered");
  assert.equal(run.state.phase, "plant");
  assert.ok(run.target.equals(bed));
  assert.equal(run.state.planted, 1);
  assert.equal(step(rules.steadySeconds, { slow: true }), undefined);
  assert.equal(step(0.01), "restored");
  assert.equal(run.dropOnHit(position), undefined);
});
