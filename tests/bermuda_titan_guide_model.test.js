import { strict as assert } from "node:assert";
import test from "node:test";
import { createBermudaTitanGuideModel } from "../src/bermuda_titan_guide_model.js";

test("closing before the deferred specimen import does not mount a dead actor", async () => {
  const model = createBermudaTitanGuideModel({
    reducedMotion: true,
    onGeometry: () => assert.fail("Unexpected late attachment"),
  });
  const ready = model.userData.prepareMaterials();
  model.userData.disposeLocalMotion();
  assert.equal(await ready, false);
  assert.equal(model.children.length, 0);
});

test("concurrent Guide loads build one scaled specimen and release the real rig on exit", async () => {
  let count = 0;
  let geometryDisposed = false;
  const model = createBermudaTitanGuideModel({
    reducedMotion: true,
    onGeometry(owner) {
      count++;
      assert.equal(owner, model);
      const skin = owner.getObjectByName("caldera_colossus_sculpt_near");
      assert.ok(skin.isSkinnedMesh);
      assert.ok(skin.geometry.hasAttribute("titanScan"));
      assert.equal(
        skin.material.filter((m) => m.name.startsWith("HF ")).length,
        3,
      );
      assert.ok(
        owner.userData.guideFit.halfWidth > owner.userData.guideFit.halfHeight,
      );
      skin.geometry.addEventListener("dispose", () => {
        geometryDisposed = true;
      });
      owner.userData.disposeLocalMotion();
    },
  });
  const loads = [
    model.userData.prepareMaterials(),
    model.userData.prepareMaterials(),
  ];
  assert.deepEqual(await Promise.all(loads), [false, false]);
  assert.equal(count, 1);
  assert.equal(geometryDisposed, true);
  assert.equal(
    model.getObjectByName("caldera_colossus_sculpt_near"),
    undefined,
  );
  assert.equal(model.userData.prepareMaterials.state, "disposed");
});
