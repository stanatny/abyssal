import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonConcealmentField } from "../src/amazon_stalker_habitat.js";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { AMAZON_STALKER as RULES } from "../src/amazon_stalker_rules.js";

async function fixture() {
  const parent = new T.Group();
  const start = new T.Vector3(-200, -100, -600);
  const canopy = createAmazonConcealmentField();
  const localBounds = new T.Box3(
    new T.Vector3(-1, 0, -1),
    new T.Vector3(1, 1, 1),
  );
  const matrix = new T.Matrix4().compose(
    new T.Vector3(-200, -120, -680),
    new T.Quaternion(),
    new T.Vector3(30, 40, 60),
  );
  // 真实覆盖查询器读取合成的已落成高株体积；不替代完整地图或新模型视觉验收。
  canopy.addFit({
    localBounds,
    matrix,
    bounds: localBounds.clone().applyMatrix4(matrix),
    layer: "high",
    height: 40,
  });
  canopy.seal();
  const model = new T.Group();
  model.userData.animate = () => {};
  const stalker = createAmazonStalker(parent, {
    createModel: () => model,
    concealment: canopy,
    createNavigation: () => ({
      points: [start],
      *prepareSteps() {},
      clearPose: () => true,
      clearSegment: () => true,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone().add(new T.Vector3(0, 0, -300)),
    }),
  });
  await stalker.prepare({
    heightAt: () => -500,
    blocked: () => false,
    yieldFrame: async () => {},
  });
  const context = {
    player: { length: 12 },
    position: new T.Vector3(-200, -100, -680),
    playerForward: new T.Vector3(0, 0, -1),
    speed: 12,
    boosting: false,
    ink: 0,
    blocked: () => false,
    heightAt: () => -500,
  };
  return { stalker, canopy, context };
}

test("actual canopy query feeds slow concealment and last-seen search without tracing the hidden player's new coordinates", async () => {
  const h = await fixture();
  try {
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.coverAvailable, true);
    assert.equal(
      h.stalker.state.concealed,
      false,
      "fast movement in real plants is visible",
    );
    assert.equal(h.stalker.state.phase, "chase");
    const seen = { ...h.stalker.state.lastSeen };
    h.context.speed = 5;
    h.context.position.x += 5;
    h.context.position.z -= 5;
    for (let i = 0; i < Math.ceil((RULES.lostSightDelay + 0.2) / 0.1); i++)
      h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.cover.coverage, 1);
    assert.equal(h.stalker.state.concealed, true);
    assert.equal(h.stalker.state.phase, "search");
    assert.deepEqual(h.stalker.state.lastSeen, seen);
    for (let i = 0; i < Math.ceil((RULES.searchDuration + 0.2) / 0.1); i++)
      h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.state.phase, "roam");
    assert.equal(h.stalker.state.lastSeen, null);
  } finally {
    h.stalker.dispose();
    h.canopy.dispose();
  }
});

test("slow in bare water, Sprint inside plants, and disposed canopy cannot leave a stale concealment flag", async () => {
  const h = await fixture();
  try {
    h.context.speed = 5;
    h.context.position.x += 60;
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.coverAvailable, false);
    assert.equal(h.stalker.state.concealed, false);
    assert.equal(h.stalker.state.phase, "chase");
    h.context.position.set(-200, -100, -680);
    h.context.boosting = true;
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.coverAvailable, true);
    assert.equal(h.stalker.state.concealed, false);
    h.context.boosting = false;
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.state.concealed, true);
    h.canopy.dispose();
    h.stalker.update(0.1, h.context);
    assert.equal(h.stalker.coverAvailable, false);
    assert.equal(h.stalker.state.concealed, false);
    assert.equal(h.stalker.state.phase, "chase");
  } finally {
    h.stalker.dispose();
    h.canopy.dispose();
  }
});
