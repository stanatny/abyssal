import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createOdysseyOcean } from "../src/odyssey_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { ODYSSEY_BOSS_INSTANCES } from "../src/odyssey_lords.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";
import { createPlayer } from "../src/simulation.js";
import { updateLordBody } from "../src/lord_body.js";
import { ODYSSEY_SITES } from "../src/odyssey_config.js";

test("Charybdis keeps its animated armored body outside the real vortex gate pillars", (t) => {
  const noop = () => {};
  const context = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (object, key) => object[key] ?? noop },
  );
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new THREE.Scene();
  const ocean = createOdysseyOcean(scene);
  const blocked = (from, to, radius = 0) =>
    castIndexedSegment(from, to, {
      staticColliders: ocean.colliders,
      radius,
    }) !== null;
  const encounters = createEncounters(scene, {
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
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const instances = ODYSSEY_BOSS_INSTANCES.filter(
    (instance) => instance.kind === "charybdis",
  );
  const player = createPlayer();
  player.length = 30;
  player.invulnerable = 999;
  const point = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, -1);
  const heightAt = ocean.contactHeightAt ?? ocean.heightAt;
  for (const hz of [30, 60]) {
    encounters.reset(["charybdis"], {}, instances);
    const entry = encounters.bosses.find((boss) => boss.enabled);
    assert.equal(
      entry.navigationReady,
      true,
      "the full body spawns clear of the gate",
    );
    const [siteX, siteZ] = ODYSSEY_SITES.charybdis;
    const gateApproach = new THREE.Vector3(
      siteX,
      ocean.heightAt(siteX, siteZ) + 70,
      siteZ,
    );
    const previous = entry.mesh.position.clone();
    const phases = new Set();
    let travel = 0;
    for (let frame = 0; frame < hz * 60; frame++) {
      const offsets = [
        [75, 25, -65],
        [-75, -12, 60],
        [50, 18, -70],
      ];
      const target = gateApproach
        .clone()
        .add(new THREE.Vector3(...offsets[Math.floor(frame / (hz * 20))]));
      target.y = Math.max(target.y, heightAt(target.x, target.z) + 15);
      encounters.update(1 / hz, frame / hz, player, target, forward, {
        blockedBetween: blocked,
      });
      const step = previous.distanceTo(entry.mesh.position);
      assert.ok(step <= entry.state.species.speed / hz + 0.001);
      travel += step;
      previous.copy(entry.mesh.position);
      phases.add(entry.state.phase);
      if (frame % Math.round(hz / 2)) continue;
      updateLordBody(entry.mesh);
      const skin = entry.mesh.userData.hfRig.mesh;
      const ids = new Set(
        entry.mesh.userData.lordBody.sections.flatMap(
          (section) => section.samples ?? [],
        ),
      );
      for (const index of ids) {
        skin.getVertexPosition(index, point).applyMatrix4(skin.matrixWorld);
        const hit = castIndexedSegment(point, point, {
          staticColliders: ocean.colliders,
        });
        assert.equal(
          hit,
          null,
          `Armored skin intersects ${hit?.collider.id} at ${frame / hz}s (${hz}Hz)`,
        );
      }
    }
    assert.ok(travel > 20, "the guardian can still swim and reposition");
    assert.ok(phases.has("attack") && phases.has("recover"));
  }
});
