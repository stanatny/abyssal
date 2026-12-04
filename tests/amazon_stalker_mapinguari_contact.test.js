import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEncounters } from "../src/encounters.js";
import { AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import { amazonSeabedHeight } from "../src/amazon_config.js";
import { createPlayer } from "../src/simulation.js";

const noop = () => {};
const context = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (target, key) => target[key] ?? noop },
);

for (const stage of [0, 1, 2]) {
  test(`Mapinguari authored habitat leg ${stage} pauses at a moving giant body and resumes from the same progress`, (t) => {
    const prior = globalThis.document;
    globalThis.document = {
      createElement: () => ({ getContext: () => context }),
    };
    const scene = new T.Scene();
    const encounters = createEncounters(scene, {
      seabedHeight: amazonSeabedHeight,
      groundHeightAt: amazonSeabedHeight,
      audio: { bitten: noop, bossAttack: noop, biteLord: noop },
      notify: noop,
      onDamage: noop,
      onBite: noop,
    });
    t.after(() => {
      encounters.dispose();
      if (prior === undefined) delete globalThis.document;
      else globalThis.document = prior;
    });
    encounters.reset(
      ["mapinguari"],
      {},
      AMAZON_BOSS_INSTANCES.filter((e) => e.kind === "mapinguari"),
    );
    const entry = encounters.bosses.find((e) => e.enabled);
    assert.equal(entry.state.species.kind, "mapinguari");
    assert.ok(entry.mesh.userData.hfRig.mesh.isSkinnedMesh);
    const player = createPlayer("orca", 25);
    const position = new T.Vector3(-600, -200, -1600),
      forward = new T.Vector3(0, 0, -1),
      dt = 1 / 30;
    let time = 0,
      blocking = false,
      calls = 0,
      blocker;
    const tick = () => {
      encounters.update(dt, (time += dt), player, position, forward, {
        blockedBetween: () => false,
        movementBodies(from, to, length, owner) {
          if (owner !== entry) return [];
          calls++;
          assert.ok(from.isVector3 && to.isVector3);
          assert.equal(length, entry.state.species.length);
          return blocking ? [blocker] : [];
        },
      });
    };
    for (let i = 0; i < 1500; i++) {
      tick();
      if (
        entry.habitatMotion.stage === stage &&
        entry.habitatMotion.transit &&
        entry.habitatMotion.elapsed > 0.1
      )
        break;
    }
    assert.equal(entry.habitatMotion.stage, stage);
    assert.equal(entry.habitatMotion.transit, true);
    const destination = entry.habitatMotion.points[(stage + 1) % 3];
    const direction = destination.clone().sub(entry.mesh.position).normalize();
    const center = entry.mesh.position.clone().addScaledVector(direction, 80);
    blocker = {
      type: "ellipsoid",
      kind: "test_roaming_giant",
      x: center.x,
      y: center.y,
      z: center.z,
      axes: { x: 24, y: 40, z: 24 },
      rotation: new T.Quaternion(),
    };
    blocking = true;
    let stationary = 0;
    for (let i = 0; i < 240 && stationary < 5; i++) {
      const before = entry.mesh.position.clone(),
        elapsed = entry.habitatMotion.elapsed;
      tick();
      stationary =
        entry.mesh.position.distanceTo(before) < 1e-9 &&
        entry.habitatMotion.elapsed === elapsed
          ? stationary + 1
          : 0;
      if (entry.habitatMotion.stage !== stage) break;
    }
    assert.ok(
      calls > 0,
      "The real movement-only body callback must be consumed",
    );
    assert.equal(
      entry.habitatMotion.stage,
      stage,
      "The blocked transition cannot settle its next habitat",
    );
    assert.ok(
      stationary >= 5,
      "A giant on the authored path must pause progression",
    );
    const snapshot = () => ({
      position: entry.mesh.position.toArray(),
      quaternion: entry.mesh.quaternion.toArray(),
      heading: entry.heading.toArray(),
      elapsed: entry.habitatMotion.elapsed,
      stage: entry.habitatMotion.stage,
      transit: entry.habitatMotion.transit,
      from: entry.habitatMotion.from.toArray(),
      landed: entry.habitatMotion.landed,
      splash: entry.habitatMotion.splash,
      plantFeet: entry.habitatMotion.plantFeet,
      habitat: entry.state.habitat,
    });
    const frozen = snapshot();
    for (let i = 0; i < 45; i++) {
      tick();
      const current = snapshot();
      assert.ok(
        Math.hypot(...current.heading.map((v, j) => v - frozen.heading[j])) <
          1e-12,
        "Repeated heading normalization cannot change the blocked direction",
      );
      assert.deepEqual({ ...current, heading: frozen.heading }, frozen);
    }
    blocking = false;
    const beforeResume = entry.mesh.position.clone();
    tick();
    assert.ok(
      entry.mesh.position.distanceTo(beforeResume) > 1e-7,
      "Removing the body must release the actual authored motion",
    );
    assert.ok(
      entry.mesh.position.distanceTo(beforeResume) < 4,
      "A paused leg cannot catch up in one teleport",
    );
    if (entry.habitatMotion.stage === stage)
      assert.ok(
        Math.abs(entry.habitatMotion.elapsed - frozen.elapsed - dt) < 1e-9,
      );
    for (let i = 0; i < 240 && entry.habitatMotion.stage === stage; i++) tick();
    assert.equal(entry.habitatMotion.stage, (stage + 1) % 3);
    assert.equal(entry.habitatMotion.transit, false);
    assert.equal(
      entry.state.habitat,
      ["water", "bank", "branch"][(stage + 1) % 3],
    );
  });
}
