import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";
import { createPlayer } from "../src/simulation.js";

const noop = () => {};
const context = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (o, key) => o[key] ?? noop },
);

test("Mapinguari's actual posed core, legs and tail clear both repeated bank climbs", (t) => {
  const priorDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new T.Scene(),
    ocean = createAmazonOcean(scene),
    blocked = (a, b, radius = 0) =>
      castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
      null,
    encounters = createEncounters(scene, {
      seabedHeight: ocean.heightAt,
      groundHeightAt: ocean.contactHeightAt ?? ocean.heightAt,
      navigationBlocked: blocked,
      audio: { bitten: noop, bossAttack: noop, biteLord: noop },
      notify: noop,
      onDamage: noop,
      onBite: noop,
    });
  t.after(() => {
    encounters.dispose();
    ocean.dispose();
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  });
  for (const hz of [20, 30, 60]) {
    encounters.reset(
      ["mapinguari"],
      {},
      AMAZON_BOSS_INSTANCES.filter((entry) => entry.kind === "mapinguari"),
    );
    const entry = encounters.bosses.find((boss) => boss.enabled),
      skin = entry.mesh.userData.hfRig.mesh,
      vertices = skin.geometry.attributes.position,
      player = createPlayer("orca", 25),
      target = new T.Vector3(405, -2, -480),
      forward = new T.Vector3(1, 0, 0),
      point = new T.Vector3(),
      indices = [...new Set(skin.userData.lordCoreParts.flat())];
    let samples = 0,
      climbs = 0,
      wasClimbing = false,
      deepest = 0,
      worst,
      largestStep = 0,
      largestStepDetail,
      landingWindow = 0,
      excess = 0;
    for (let frame = 0; frame < 60 * hz; frame++) {
      player.invulnerable = 999;
      const previous = entry.mesh.position.clone();
      encounters.update(1 / hz, frame / hz, player, target, forward, {
        blockedBetween: blocked,
      });
      const step = entry.mesh.position.distanceTo(previous);
      if (step > largestStep) {
        largestStep = step;
        largestStepDetail = {
          frame,
          time: frame / hz,
          stage: entry.habitatMotion.stage,
          transit: entry.habitatMotion.transit,
          elapsed: entry.habitatMotion.elapsed,
          plantFeet: entry.habitatMotion.plantFeet,
          previous: previous.toArray(),
          next: entry.mesh.position.toArray(),
        };
      }
      const climbing =
        entry.habitatMotion.transit && entry.habitatMotion.stage === 0;
      if (climbing && entry.habitatMotion.elapsed === 0)
        assert.ok(
          entry.mesh.position.distanceTo(entry.habitatMotion.from) < 1e-9,
          "starting the climb cannot lift the body without travel",
        );
      if (climbing && !wasClimbing) climbs++;
      if (wasClimbing && !climbing && entry.state.habitat === "bank")
        landingWindow = 0.5;
      else landingWindow = Math.max(0, landingWindow - 1 / hz);
      wasClimbing = climbing;
      if (
        (!climbing && !landingWindow) ||
        frame % Math.max(1, Math.floor(hz / 10))
      )
        continue;
      entry.mesh.updateMatrixWorld(true);
      skin.skeleton.update();
      const feet = { left: Infinity, right: Infinity };
      for (const index of indices) {
        skin.getVertexPosition(index, point).applyMatrix4(skin.matrixWorld);
        const floor = (ocean.contactHeightAt ?? ocean.heightAt)(
          point.x,
          point.z,
        );
        const penetration = floor - point.y;
        const sole =
          vertices.getY(index) < -0.486 && Math.abs(vertices.getX(index)) > 0.1;
        const tolerance = sole ? 0.5 : 0.2;
        excess = Math.max(excess, penetration - tolerance);
        if (sole) {
          const side = vertices.getX(index) < 0 ? "left" : "right";
          feet[side] = Math.min(feet[side], Math.abs(penetration));
        }
        samples++;
        if (penetration > deepest) {
          deepest = penetration;
          worst = {
            frame,
            vertex: index,
            root: entry.mesh.position.toArray(),
            point: point.toArray(),
            floor,
            sole,
          };
        }
      }
      if (landingWindow)
        assert.ok(
          Math.max(feet.left, feet.right) < 0.5,
          `actual soles stay supported after landing at ${hz} Hz frame ${frame}: ${JSON.stringify(feet)}`,
        );
    }
    assert.ok(
      climbs >= 2 && samples > 1000,
      "both native habitat cycles sampled",
    );
    assert.ok(
      largestStep < 72 / hz,
      `bounded climb step at ${hz} Hz: ${largestStep}: ${JSON.stringify(largestStepDetail)}`,
    );
    assert.ok(
      excess <= 0,
      `posed body enters the real bank at ${hz} Hz by ${deepest} m: ${JSON.stringify(worst)}`,
    );
    t.diagnostic(JSON.stringify({ hz, climbs, samples, deepest, largestStep }));
  }
});
