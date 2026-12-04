import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { AMAZON_STALKER as RULES } from "../src/amazon_stalker_rules.js";

async function fixture() {
  const start = new THREE.Vector3(-200, -100, -600);
  const mesh = new THREE.Group();
  mesh.userData.animate = () => {};
  let hits = 0;
  const stalker = createAmazonStalker(new THREE.Group(), {
    createModel: () => mesh,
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
  const player = { length: 12 };
  const context = {
    player,
    position: start.clone(),
    playerForward: new THREE.Vector3(0, 0, -1),
    speed: 12,
    boosting: false,
    ink: 0,
    blocked: () => false,
    heightAt: () => -500,
    deferDamage: true,
    damage: () => hits++,
  };
  const step = () => {
    // 受击位置是当前真实口部；仅用合成开放水域隔离同帧结算，不模拟整图通关。
    context.position
      .copy(stalker.mesh.position)
      .add(new THREE.Vector3(0, 0, -RULES.length * 0.48));
    context.movementStart = context.position.clone();
    stalker.update(0.04, context);
  };
  const queueStrike = () => {
    for (let i = 0; i < 300; i++) {
      step();
      if (stalker.bite > 0 && stalker.bite <= RULES.biteDuration) return;
      stalker.settleAttack();
    }
    assert.fail(
      "The real scene state machine did not enter its contact strike",
    );
  };
  return { stalker, player, step, queueStrike, hits: () => hits };
}

test("a same-frame successful impact cancels queued strike damage and settlement remains once-only", async () => {
  const h = await fixture();
  try {
    h.queueStrike();
    assert.equal(h.hits(), 0);
    assert.equal(h.stalker.impact(h.player, "missile"), true);
    h.stalker.settleAttack();
    h.stalker.settleAttack();
    assert.equal(h.hits(), 0);
    const cue = h.stalker.mesh.parent.children.find(
      (object) => object !== h.stalker.mesh,
    );
    assert.equal(cue.visible, false);
    assert.equal(h.stalker.staggered, true);
  } finally {
    h.stalker.dispose();
  }
});

test("an immune repeated impact does not cancel or postpone a subsequent genuine strike", async () => {
  const h = await fixture();
  try {
    h.queueStrike();
    assert.equal(h.stalker.impact(h.player, "missile"), true);
    h.stalker.settleAttack();
    const until = h.stalker.state.immuneUntil;
    h.queueStrike();
    assert.ok(h.stalker.state.clock < until);
    assert.equal(h.stalker.impact(h.player, "corpse"), false);
    assert.equal(h.stalker.state.immuneUntil, until);
    h.stalker.settleAttack();
    h.stalker.settleAttack();
    assert.equal(h.hits(), 1);
  } finally {
    h.stalker.dispose();
  }
});

test("reset and disposal clear deferred contact damage instead of attacking after lifecycle closure", async () => {
  for (const action of ["reset", "dispose"]) {
    const h = await fixture();
    h.queueStrike();
    assert.equal(h.hits(), 0);
    h.stalker[action]();
    h.stalker.settleAttack();
    h.stalker.settleAttack();
    assert.equal(h.hits(), 0, action);
    h.stalker.dispose();
  }
});
