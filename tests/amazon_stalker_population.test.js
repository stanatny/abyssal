import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { createTerrainSurface } from "../src/terrain_surface.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";

// 检查实际海域装配、身体与武器归属，不能用隐藏第二个模型冒充单只。
test("Amazon prepares and resets one global giant with a single anatomical body set and weapon owner", async (t) => {
  const parent = new T.Group(),
    ocean = createAmazonOcean(parent);
  t.after(() => ocean.dispose());
  const fleet = ocean.stalker,
    actor = ocean.stalkers[0];
  assert.equal(ocean.stalkers.length, 1);
  assert.deepEqual(fleet.actors, [actor]);
  assert.equal(actor.species.length, 60);
  assert.ok(C.length > 57, "Longer than the 57m Amazon river serpent");
  assert.equal(actor.id, "ipupiara_roaming");
  assert.equal(actor.mesh.scale.x, C.length);
  assert.equal(actor.patrolDomain, undefined);
  assert.equal(actor.patrol, undefined);
  const heightAt = createTerrainSurface(ocean.root, {
    fallback: ocean.heightAt,
  });
  const blocked = (from, to, radius) =>
    castIndexedSegment(from, to, {
      staticColliders: ocean.colliders,
      dynamicColliders: ocean.barriers,
      radius,
    }) !== null;
  assert.equal(
    await fleet.prepare({
      heightAt,
      blocked,
      terrainRoot: ocean.root,
      colliders: ocean.colliders,
      yieldFrame: async () => {},
    }),
    true,
  );
  assert.equal(actor.navigation.diagnostics.backend, "baked");
  assert.equal(actor.navigation.diagnostics.length, 60);
  assert.equal(actor.navigation.diagnostics.radius, 0.42 * C.length);
  assert.equal(fleet.bodyColliders().length, 10);
  assert.deepEqual(fleet.impactTargets(), [actor]);
  assert.equal(fleet.owns(actor), true);
  const water = new Set(actor.navigation.points.map((p) => p.waterway));
  for (const name of [
    "west_main",
    "east_main",
    "root_gallery",
    "west_oxbow",
    "east_blackwater_loop",
  ])
    assert.ok(water.has(name), name);
  const actualModels = [];
  ocean.root.traverse((object) => {
    if (object.name === "amazon_ipupiara_roaming_horror")
      actualModels.push(object);
  });
  assert.deepEqual(actualModels, [actor.mesh]);
  fleet.reset();
  assert.equal(fleet.actors.length, 1);
  assert.equal(fleet.bodyColliders().length, 10);
  assert.deepEqual(fleet.impactTargets(), [actor]);
  assert.equal(actor.state.phase, "roam");
  assert.equal(actor.state.discovered, false);
  assert.equal(actor.state.lastSeen, null);
  assert.equal(actor.returning, undefined);
  assert.equal(actor.patrol, undefined);
  assert.equal(C.biteDamage, 40);
});
