import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createOdysseyOcean } from "../src/odyssey_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { ODYSSEY_BOSS_INSTANCES } from "../src/odyssey_lords.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";
import { createPlayer } from "../src/simulation.js";
import { lordMoveClear } from "../src/lord_navigation.js";
import { SCYLLA_SWIM } from "../src/scylla_swim.js";
import { moveScyllaWithClearance } from "../src/scylla_navigation.js";

const noop = () => {};
const context = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (o, k) => o[k] ?? noop },
);

test("Scylla can leave the real Echo Gate beam and columns after pursuit", (t) => {
  const priorDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new T.Scene(),
    ocean = createOdysseyOcean(scene),
    blocked = (a, b, radius = 0) =>
      castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
      null,
    encounters = createEncounters(scene, {
      seabedHeight: ocean.heightAt,
      groundHeightAt: ocean.contactHeightAt ?? ocean.heightAt,
      navigationBlocked: blocked,
      audio: { bitten: noop, biteLord: noop, bossAttack: noop },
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
  const instances = ODYSSEY_BOSS_INSTANCES.filter((b) => b.kind === "scylla");
  for (const hz of [20, 30, 60])
    for (const offset of [
      [60, 60, -70],
      [80, 0, -70],
    ]) {
      encounters.reset(["scylla"], {}, instances);
      const e = encounters.bosses.find((b) => b.enabled),
        player = createPlayer(),
        target = new T.Vector3(...instances[0].home).add(
          new T.Vector3(...offset),
        ),
        forward = new T.Vector3(0, 0, -1),
        previous = e.mesh.position.clone(),
        rotation = e.mesh.quaternion.clone();
      assert.equal(
        e.navigationReady,
        true,
        "whole model has a legal starting pose",
      );
      player.length = 30;
      player.invulnerable = 999;
      let stall = 0,
        maxStall = 0,
        returnTravel = 0,
        previousDirection = null,
        previousPhase = null;
      for (let frame = 0; frame < hz * 75; frame++) {
        if (frame === hz * 45) target.set(0, -20, 75);
        encounters.update(1 / hz, frame / hz, player, target, forward, {
          blockedBetween: blocked,
        });
        const displacement = e.mesh.position.clone().sub(previous),
          step = displacement.length();
        if (step > 1e-5) {
          const bodyForward = new T.Vector3(0, 0, -1).applyQuaternion(
            e.mesh.quaternion,
          );
          displacement.normalize();
          if (previousDirection && previousPhase === e.state.phase)
            assert.ok(
              previousDirection.angleTo(displacement) <=
                rotation.angleTo(e.mesh.quaternion) + 1e-5,
              "same-phase velocity cannot flip independently of the body",
            );
          previousDirection = displacement.clone();
          previousPhase = e.state.phase;
          assert.ok(
            displacement.dot(bodyForward) > 0.9999,
            `travel must follow the actual body, without sideways/backward sliding at ${hz}Hz frame ${frame}`,
          );
        } else {
          previousDirection = previousPhase = null;
        }
        assert.ok(step <= 26 / hz + 1e-6, "no escape teleport");
        assert.ok(
          rotation.angleTo(e.mesh.quaternion) <=
            (Math.SQRT2 * step) / (54 * SCYLLA_SWIM.turnRadiusLengths) + 1e-6,
          `body-sized turning arc at frame ${frame}`,
        );
        if (e.navigation)
          assert.ok(
            lordMoveClear(
              e,
              previous,
              e.mesh.position,
              e.mesh.quaternion,
              ocean.contactHeightAt ?? ocean.heightAt,
              blocked,
              rotation,
            ),
            `whole-body sweep at frame ${frame}`,
          );
        if (frame >= hz * 45) {
          returnTravel += step;
          stall = step < 1e-5 ? stall + 1 / hz : 0;
          maxStall = Math.max(maxStall, stall);
        }
        previous.copy(e.mesh.position);
        rotation.copy(e.mesh.quaternion);
        if (frame % hz === hz - 1) {
          e.mesh.updateMatrixWorld(true);
          const skin = e.mesh.userData.hfRig.mesh,
            point = new T.Vector3();
          skin.skeleton.update();
          for (
            let vertex = 0;
            vertex < skin.geometry.attributes.position.count;
            vertex += 16
          ) {
            skin
              .getVertexPosition(vertex, point)
              .applyMatrix4(skin.matrixWorld);
            const hit = castIndexedSegment(point, point, {
              staticColliders: ocean.colliders,
            });
            assert.equal(
              hit,
              null,
              `skin vertex ${vertex} enters ${hit?.collider?.id} at frame ${frame}`,
            );
          }
        }
      }
      const atRest = e.mesh.position.toArray(),
        pose = e.mesh.quaternion.toArray();
      const routeBeforePause = JSON.stringify(e.navigation.scyllaRoute);
      encounters.update(0, 75, player, target, forward, {
        blockedBetween: blocked,
      });
      assert.deepEqual(
        e.mesh.position.toArray(),
        atRest,
        "pause freezes navigation",
      );
      assert.deepEqual(e.mesh.quaternion.toArray(), pose, "pause freezes pose");
      assert.equal(
        JSON.stringify(e.navigation.scyllaRoute),
        routeBeforePause,
        "pause freezes the held route",
      );
      for (const [dt, turnRate, obstruction] of [
        [0, 1, blocked],
        [1 / hz, 0, blocked],
        [1 / hz, 1, () => true],
      ]) {
        assert.equal(
          moveScyllaWithClearance(
            e,
            forward,
            26,
            dt,
            ocean.heightAt,
            obstruction,
            turnRate,
          ),
          false,
        );
        assert.deepEqual(
          e.mesh.position.toArray(),
          atRest,
          "route cannot bypass pause, a locked attack or solid obstruction",
        );
        assert.deepEqual(e.mesh.quaternion.toArray(), pose);
      }
      const mesh = e.mesh;
      encounters.reset(["scylla"], {}, instances);
      assert.equal(e.mesh, mesh, "restart reuses the existing model");
      assert.equal(
        e.navigation.recovery?.remaining ?? 0,
        0,
        "restart clears retreat",
      );
      assert.equal(e.navigationReady, true);
      assert.equal(
        e.navigation.scyllaRoute.phase,
        null,
        "restart clears the old phase and detour",
      );
      assert.equal(e.navigation.scyllaRoute.hold, 0);
      assert.equal(e.navigation.scyllaRoute.replanIn, 0);
      assert.equal(e.navigation.scyllaRoute.detouring, false);
      assert.ok(returnTravel > 40, `${offset}: return travel ${returnTravel}m`);
      assert.ok(maxStall < 8, `${offset}: stalled for ${maxStall}s`);
    }
});
