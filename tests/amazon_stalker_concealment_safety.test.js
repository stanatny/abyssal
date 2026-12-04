import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createAmazonConcealmentField } from "../src/amazon_stalker_habitat.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { createPlayer, takeDamage } from "../src/simulation.js";

// 合成已落成高株体积，但覆盖查询、真实巨颚及延迟结算均为生产入口。
// 定点接触夹具只隔离隐蔽安全，不作为自然追逐或植物视觉验收。
async function fixture({ boundary = false } = {}) {
  const start = new T.Vector3(-200, -100, -600),
    canopy = createAmazonConcealmentField(),
    bounds = new T.Box3(new T.Vector3(-1, 0, -1), new T.Vector3(1, 1, 1)),
    matrix = new T.Matrix4().compose(
      new T.Vector3(boundary ? -187.2 : -200, -120, -630),
      new T.Quaternion(),
      new T.Vector3(boundary ? 20 : 40, 40, 100),
    );
  canopy.addFit({
    localBounds: bounds,
    bounds: bounds.clone().applyMatrix4(matrix),
    matrix,
    layer: "high",
    height: 40,
  });
  canopy.seal();
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    concealment: canopy,
    random: () => 0,
    createNavigation: () => ({
      points: [start],
      *prepareSteps() {},
      clearPose: () => true,
      clearSegment: () => true,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone(),
    }),
  });
  await stalker.prepare({
    heightAt: () => -500,
    blocked: () => false,
    yieldFrame: async () => {},
  });
  const player = createPlayer(),
    hits = [],
    forward = new T.Vector3(0, 0, -1),
    context = {
      player,
      position: start.clone(),
      playerForward: forward,
      previousPlayerForward: forward,
      speed: boundary ? 5 : 12,
      boosting: false,
      ink: 0,
      blocked: () => false,
      heightAt: () => -500,
      deferDamage: true,
      damage(amount) {
        hits.push(amount);
        takeDamage(player, amount);
      },
    };
  const contactStep = () => {
    context.position
      .copy(stalker.mesh.userData.getAttackAnchors()[0])
      .addScaledVector(forward, 1.5);
    context.movementStart = context.position
      .clone()
      .addScaledVector(forward, -(context.flowSpeed || 0) * 0.04);
    stalker.update(0.04, context);
  };
  const queueStrike = () => {
    for (let i = 0; i < 300; i++) {
      contactStep();
      if (stalker.bite > 0 && stalker.bite <= C.biteDuration) return;
      stalker.settleAttack();
    }
    assert.fail("No real contact strike occurred");
  };
  const coverNow = () =>
    canopy.query(context.position, player.length, { forward });
  return {
    stalker,
    player,
    context,
    hits,
    contactStep,
    queueStrike,
    coverNow,
    dispose() {
      stalker.dispose();
      canopy.dispose();
    },
  };
}

test("entering actual slow canopy immediately cancels an already warned bite before the search delay", async () => {
  const h = await fixture();
  try {
    h.contactStep();
    assert.equal(h.coverNow().covered, true);
    assert.ok(h.stalker.bite > C.biteDuration);
    assert.equal(
      h.stalker.state.concealed,
      false,
      "Cruise in plants stays visible",
    );
    h.context.speed = 5;
    h.context.movementStart = h.context.position.clone();
    h.stalker.update(0.04, h.context);
    assert.equal(h.stalker.state.concealed, true);
    assert.equal(
      h.stalker.state.phase,
      "chase",
      "Search still has its original sight-loss delay",
    );
    assert.equal(
      h.stalker.bite,
      0,
      "The obsolete warned attack must not survive true concealment",
    );
    h.stalker.settleAttack();
    assert.deepEqual(h.hits, []);
  } finally {
    h.dispose();
  }
});

test("actual canopy reached by a small final movement cancels deferred damage at settlement", async () => {
  const h = await fixture({ boundary: true });
  try {
    h.queueStrike();
    assert.equal(h.coverNow().covered, false);
    assert.equal(h.player.health, 100);
    h.context.speed = 5;
    h.context.movementStart = h.context.position.clone();
    // 放大后的真实嘴缘沿纵向移动，需跨入椭圆叶冠内部；0.2m仍符合缓游单帧位移。
    h.context.position.x += 0.2;
    assert.equal(
      h.coverNow().covered,
      true,
      "The real body is now inside the same existing canopy",
    );
    h.stalker.settleAttack();
    assert.deepEqual(
      h.hits,
      [],
      "Settlement must recheck final cover and real Slow eligibility",
    );
    assert.equal(h.player.health, 100);
    assert.equal(h.stalker.state.concealed, true);
    assert.equal(h.stalker.coverAvailable, true);
    assert.equal(h.stalker.bite, 0);
    h.stalker.settleAttack();
    assert.deepEqual(h.hits, []);
  } finally {
    h.dispose();
  }
});

test("the same real contact in uncovered water still settles exactly one forty-damage bite", async () => {
  const h = await fixture({ boundary: true });
  try {
    h.queueStrike();
    assert.equal(h.coverNow().covered, false);
    h.stalker.settleAttack();
    h.stalker.settleAttack();
    assert.deepEqual(h.hits, [40]);
    assert.equal(h.player.health, 60);
  } finally {
    h.dispose();
  }
});

for (const [name, observation] of [
  ["ordinary cruise", { speed: 12 }],
  ["held Sprint", { speed: 5, boosting: true }],
  ["current-driven actual travel", { speed: 5, flowSpeed: 10 }],
])
  test(`late canopy contact does not erase ${name} speed eligibility or prevent a genuine strike`, async () => {
    const h = await fixture({ boundary: true });
    try {
      Object.assign(h.context, observation);
      h.queueStrike();
      // 放大后的真实嘴缘沿纵向移动，需跨入椭圆叶冠内部；0.2m仍符合缓游单帧位移。
      h.context.position.x += 0.2;
      assert.equal(h.coverNow().covered, true);
      h.stalker.settleAttack();
      h.stalker.settleAttack();
      assert.deepEqual(h.hits, [40]);
      assert.equal(h.player.health, 60);
      assert.equal(h.stalker.state.concealed, false);
    } finally {
      h.dispose();
    }
  });
