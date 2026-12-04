import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { characterMovement } from "../src/character_rules.js";
import { createPlayer, tickVitals, takeDamage } from "../src/simulation.js";

// 只隔离为真实无遮蔽水域；模型、蒙皮嘴点、追击/咬合、体力和伤害均走生产实现。
async function fixture() {
  const start = new T.Vector3(-200, -C.surfaceCentreDepth, -600);
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    random: () => 0,
    concealment: {
      query(_p, _l, { out }) {
        Object.assign(out, { covered: false, coverage: 0, clumps: 0 });
      },
    },
    createNavigation: () => ({
      points: [start],
      *prepareSteps() {
        yield "clear-test-water";
      },
      clearSegment: () => true,
      clearPose: () => true,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone().add(new T.Vector3(0, 0, 150)),
    }),
  });
  await stalker.prepare({
    heightAt: () => -900,
    blocked: () => false,
    yieldFrame: async () => {},
  });
  return stalker;
}

for (const sprint of [false, true]) {
  test(`actual three-metre surface body ${sprint ? "can escape with Sprint" : "can be bitten while only cruising"}`, async () => {
    const s = await fixture(),
      player = createPlayer("orca");
    const position = new T.Vector3(-200, 3.55, -645),
      forward = new T.Vector3(0, 0, -1),
      dt = 1 / 60;
    const hits = [];
    let speed = 12,
      warnings = 0,
      chased = false;
    try {
      assert.equal(s.mesh.userData.kind, "ipupiara");
      assert.ok(s.mesh.userData.motionRig.mesh.isSkinnedMesh);
      assert.ok(
        C.attackSpeed <= C.chaseSpeed &&
          C.attackSpeed <
            characterMovement(player.characterId, true).sprintSpeed,
      );
      for (let i = 0; i < (sprint ? 9 : 6) * 60 && !player.dead; i++) {
        const previous = position.clone();
        const boosting = tickVitals(player, dt, {
          boosting: sprint,
          depth: 0,
          roundDt: dt,
        }).boosting;
        speed = T.MathUtils.damp(
          speed,
          boosting
            ? characterMovement(player.characterId, true).sprintSpeed
            : 12,
          3,
          dt,
        );
        position.addScaledVector(forward, speed * dt);
        const oldBite = s.bite;
        s.update(dt, {
          player,
          position,
          movementStart: previous,
          playerForward: forward,
          speed,
          boosting,
          ink: 0,
          blocked: () => false,
          heightAt: () => -900,
          deferDamage: true,
          damage(amount) {
            const before = player.health;
            const accepted = takeDamage(player, amount);
            hits.push({
              time: i * dt,
              amount,
              accepted,
              before,
              after: player.health,
            });
          },
        });
        s.settleAttack();
        if (!(oldBite > 0) && s.bite > 0) warnings++;
        if (s.state.phase === "chase") chased = true;
        if (!sprint && hits.some((hit) => hit.accepted)) break;
      }
      assert.equal(chased, true);
      if (sprint) {
        assert.equal(hits.length, 0);
        assert.equal(player.health, 100);
        assert.equal(s.state.searchReason, "outpaced");
        assert.equal(s.state.concealed, false);
      } else {
        assert.ok(warnings > 0);
        assert.equal(hits[0]?.accepted, true);
        assert.equal(hits[0]?.amount, C.biteDamage);
        assert.equal(hits[0]?.before - hits[0]?.after, C.biteDamage);
        assert.ok(hits[0].time < 6);
      }
    } finally {
      s.dispose();
    }
  });
}
