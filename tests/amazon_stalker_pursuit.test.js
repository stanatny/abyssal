import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { createPlayer, tickVitals, takeDamage } from "../src/simulation.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";

test("actual raised mouth repositions and three 40-damage bites kill a normally regenerating 100-health cruiser", async (t) => {
  const start = new T.Vector3(-200, -C.surfaceCentreDepth, -600);
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    createNavigation: () => ({
      points: [start],
      *prepareSteps() {
        yield 1;
      },
      clearSegment: () => true,
      clearPose: () => true,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone(),
    }),
  });
  try {
    await stalker.prepare({
      heightAt: () => -900,
      blocked: () => false,
      yieldFrame: async () => {},
    });
    const player = createPlayer(),
      position = new T.Vector3(-200, 3.55, -645),
      facing = new T.Vector3(0, 0, -1);
    const dt = 1 / 60,
      hits = [],
      warnings = [];
    assert.equal(player.health, 100);
    for (let frame = 0; frame < 20 * 60 && !player.dead; frame++) {
      tickVitals(player, dt, { depth: 0 });
      const previous = position.clone();
      position.addScaledVector(facing, 12 * dt);
      const oldBite = stalker.bite,
        mouths = stalker.mesh.userData.getAttackAnchors().map((p) => p.clone());
      const forward = new T.Vector3(0, 0, -1).applyQuaternion(
        stalker.mesh.quaternion,
      );
      stalker.update(dt, {
        player,
        position,
        movementStart: previous,
        playerForward: facing,
        speed: 12,
        boosting: false,
        ink: 0,
        blocked: () => false,
        heightAt: () => -900,
        deferDamage: true,
        damage(amount) {
          const before = player.health;
          if (takeDamage(player, amount))
            hits.push({
              time: frame * dt,
              amount,
              before,
              after: player.health,
              dead: player.dead,
            });
        },
      });
      stalker.settleAttack();
      if (!(oldBite > 0) && stalker.bite > 0)
        warnings.push({
          time: frame * dt,
          forwardGap: position.clone().sub(mouths[0]).dot(forward),
        });
    }
    assert.ok(
      hits.length >= 2,
      `Cruise must not become permanently safe after one real strike: ${JSON.stringify({ hits, warnings })}`,
    );
    assert.deepEqual(
      hits.map((hit) => hit.amount),
      [40, 40, 40],
    );
    assert.deepEqual(
      hits.map((hit) => hit.dead),
      [false, false, true],
    );
    assert.equal(hits[0].after, 60);
    assert.ok(hits[1].before > hits[0].after, "Normal recovery stays active");
    assert.ok(hits[1].after > 20 && hits[1].after < 40);
    assert.equal(player.health, 0);
    assert.equal(player.dead, true);
    // 冷却从蓄力开始计时；实际接触可以发生在咬合窗口内的不同帧。
    for (let i = 1; i < warnings.length; i++)
      assert.ok(warnings[i].time - warnings[i - 1].time >= C.biteCooldown - dt);
    t.diagnostic(JSON.stringify({ hits }));
    assert.ok(
      warnings.every((w) => w.forwardGap > -2),
      `A committed forward bite cannot start with the target already behind the real mouth: ${JSON.stringify(warnings)}`,
    );
  } finally {
    stalker.dispose();
  }
});
