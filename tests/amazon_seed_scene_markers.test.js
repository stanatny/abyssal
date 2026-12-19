import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonSeedScene } from "../src/amazon_seed_scene.js";
import { SEED_RUN_RULES, seedRunCourse } from "../src/amazon_seed_run.js";
import { amazonSeabedHeight } from "../src/amazon_config.js";

function fixture(t) {
  const parent = new T.Group(),
    resources = new Set(),
    scene = createAmazonSeedScene(parent, resources);
  scene.run.reset();
  t.after(() => {
    for (const resource of resources) resource.dispose();
  });
  return {
    ...scene,
    parent,
    resources,
    group: parent.getObjectByName("amazon_flood_forest_seed_run"),
    marker: (index) =>
      parent.getObjectByName(`amazon_seed_destination_${index + 1}`),
  };
}

test("the first fixed mud-bed destination is visible before the leaf plug is opened", (t) => {
  const f = fixture(t),
    state = f.run.state;
  state.phase = "plant";
  assert.equal(state.plugCleared, false);
  f.update(1, state.beds[0], true);
  assert.equal(f.parent.getObjectByName("seed_cleared_mud_rim").visible, true);
  assert.ok(
    f.marker(0)?.visible,
    "The blocked inlet must not hide the destination",
  );
  assert.equal(state.plugCleared, false, "Presentation cannot open the inlet");
  assert.equal(state.planted, 0);
});

test("the current destination has an actual raised seed shape at middle range and keeps depth and fog", (t) => {
  const f = fixture(t),
    state = f.run.state;
  state.phase = "travel";
  const point = state.beds[0].clone().add(new T.Vector3(0, 0, 245));
  f.update(1, point, true);
  const marker = f.marker(0);
  assert.ok(
    marker?.visible,
    "The raised marker must survive beyond the old185m near-bed limit",
  );
  marker.updateWorldMatrix(true, true);
  const sign = marker.getObjectByName("amazon_seed_destination_kernel"),
    box = new T.Box3().setFromObject(sign);
  assert.ok(
    box.max.y - amazonSeabedHeight(state.beds[0].x, state.beds[0].z) >= 32,
  );
  assert.ok(sign.isMesh);
  marker.traverse((part) => {
    for (const material of part.material ? [part.material].flat() : []) {
      assert.equal(material.depthTest, true);
      assert.equal(material.fog, true);
      assert.equal(material.blending, T.NormalBlending);
    }
  });
  assert.equal(marker.position.x, state.beds[0].x);
  assert.equal(marker.position.z, state.beds[0].z);
});

test("one and two countable seed rings distinguish the destinations without relying on color", (t) => {
  const f = fixture(t),
    state = f.run.state;
  state.phase = "plant";
  state.planted = 1;
  state.plugCleared = true;
  f.update(2, state.beds[1], true);
  for (let i = 0; i < 2; i++) {
    const marker = f.marker(i);
    assert.ok(
      marker,
      "Both fixed destinations must retain their own structure",
    );
    const rings = [];
    marker.traverse((part) => {
      if (part.name === "amazon_seed_destination_number_ring") rings.push(part);
    });
    assert.equal(rings.length, i + 1);
    assert.ok(rings.every((part) => part.isMesh));
  }
});

test("one soft ripple follows each actual sowing, never mere steadiness, and respects pause and reduced motion", (t) => {
  const f = fixture(t),
    state = f.run.state;
  const ripple = f.parent.getObjectByName("seed_sowing_ripple");
  assert.equal(
    ripple.geometry.attributes.color.count,
    ripple.geometry.attributes.position.count,
  );
  state.phase = "plant";
  state.plugCleared = true;
  const [first, final] = state.beds;
  const step = (position, dt, slow) =>
    f.run.step(dt, { position, player: {}, blocked: () => false, slow });
  f.update(0, first, false);
  assert.equal(ripple.visible, false);
  assert.equal(step(first, SEED_RUN_RULES.slowSeconds, true), "planted");
  f.update(1, first, false);
  assert.equal(ripple.visible, true);
  assert.deepEqual(ripple.position, first);
  const start = ripple.scale.x;
  f.update(1.45, first, false);
  const halfway = ripple.scale.x;
  assert.ok(halfway > start);
  f.update(1.45, first, false);
  assert.equal(ripple.scale.x, halfway);
  f.update(2, first, false);
  assert.equal(ripple.visible, false);
  step(final, SEED_RUN_RULES.steadySeconds, true);
  f.update(3, final, false);
  assert.equal(ripple.visible, false);
  step(final, SEED_RUN_RULES.calmStart, true);
  f.update(4, final, false);
  assert.equal(ripple.visible, false);
  assert.equal(step(final, 0.01, false), "restored");
  f.update(5, final, false);
  assert.equal(ripple.visible, true);
  assert.deepEqual(ripple.position, final);
  f.update(5.1, final, true);
  assert.equal(ripple.visible, false);
  f.run.reset();
  f.update(0, first, false);
  assert.equal(ripple.visible, false);
});

test("both completed beds keep a rooted plant, boundary and raised completed form after the short growth effect", (t) => {
  const f = fixture(t),
    state = f.run.state;
  state.phase = "complete";
  state.planted = 2;
  f.update(2, state.beds[0], true);
  for (let i = 0; i < 2; i++) {
    f.update(80, state.beds[i], true);
    assert.ok(f.marker(i)?.visible);
    assert.equal(
      f.marker(i).getObjectByName("amazon_seed_destination_growth").visible,
      true,
    );
    assert.equal(
      f.parent.getObjectByName(
        i ? "seed_eddy_calm_ring" : "seed_cleared_mud_rim",
      ).visible,
      true,
    );
  }
  const sprouts = [];
  f.parent.traverse((part) => {
    if (part.name === "germinating_floodplain_seed") sprouts.push(part);
  });
  assert.equal(sprouts.length, 2);
  assert.ok(sprouts.every((part) => part.visible));
  assert.equal(state.phase, "complete");
  assert.equal(state.planted, 2);
});

test("terrain-fitted mud borders stay inside the real sowing radius on all four authored courses", (t) => {
  const f = fixture(t),
    point = new T.Vector3();
  let time = 0;
  for (const side of [-1, 1])
    for (const variant of [0, 1]) {
      f.run.reset();
      const state = f.run.state;
      Object.assign(state, seedRunCourse(side, variant), {
        phase: "plant",
        planted: 1,
        plugCleared: true,
      });
      f.update(++time, state.beds[1], true);
      for (let i = 0; i < 2; i++) {
        const rim = f.parent.getObjectByName(
            i ? "seed_eddy_calm_ring" : "seed_cleared_mud_rim",
          ),
          vertices = rim.geometry.attributes.position,
          reach = i ? SEED_RUN_RULES.eddyRadius : SEED_RUN_RULES.plantRadius;
        rim.updateWorldMatrix(true, false);
        for (let j = 0; j < vertices.count; j++) {
          point.fromBufferAttribute(vertices, j).applyMatrix4(rim.matrixWorld);
          assert.ok(
            point.distanceTo(state.beds[i]) <= reach + 1e-4,
            `The visible boundary must not promise an unavailable sowing point: side${side}/course${variant}/bed${i + 1}`,
          );
        }
        for (let j = 0; j < vertices.count; j += 2)
          assert.ok(
            Math.hypot(
              vertices.getX(j) - vertices.getX(j + 1),
              vertices.getZ(j) - vertices.getZ(j + 1),
            ) >= 0.8,
            "Clipping the outer edge cannot collapse the visible ribbon width",
          );
        const index = rim.geometry.index;
        for (let j = 0; j < index.count; j += 3) {
          const a = new T.Vector3().fromBufferAttribute(
              vertices,
              index.getX(j),
            ),
            b = new T.Vector3().fromBufferAttribute(
              vertices,
              index.getX(j + 1),
            ),
            c = new T.Vector3().fromBufferAttribute(
              vertices,
              index.getX(j + 2),
            );
          assert.ok(
            b.clone().sub(a).cross(c.clone().sub(a)).length() * 0.5 > 0.01,
            "The terrain-fitted boundary needs real visible triangle area",
          );
          for (const weights of [
            [1 / 3, 1 / 3, 1 / 3],
            [0.5, 0.5, 0],
            [0, 0.5, 0.5],
            [0.5, 0, 0.5],
          ]) {
            point
              .set(0, 0, 0)
              .addScaledVector(a, weights[0])
              .addScaledVector(b, weights[1])
              .addScaledVector(c, weights[2])
              .applyMatrix4(rim.matrixWorld);
            const clearance = point.y - amazonSeabedHeight(point.x, point.z);
            assert.ok(
              clearance > 0.4 && clearance < 1.4,
              "Mud ribbons cannot bridge high above a bank or cut below the bed",
            );
          }
        }
      }
    }
});

test("reduced motion preserves complete marker shapes, reset clears completion, and updates reuse scene resources", (t) => {
  const f = fixture(t),
    state = f.run.state;
  state.phase = "complete";
  state.planted = 2;
  f.update(2, state.beds[0], true);
  const marker = f.marker(0);
  assert.ok(marker);
  const before = [];
  marker.traverse((part) =>
    before.push([
      part,
      part.position.clone(),
      part.quaternion.clone(),
      part.scale.clone(),
      part.geometry,
    ]),
  );
  const resourceCount = f.resources.size;
  for (let i = 0; i < 120; i++) f.update(10 + i / 20, state.beds[0], true);
  for (const [part, position, rotation, scale, geometry] of before) {
    assert.deepEqual(part.position, position);
    assert.deepEqual(part.quaternion.toArray(), rotation.toArray());
    assert.deepEqual(part.scale, scale);
    assert.equal(part.geometry, geometry);
  }
  assert.equal(f.resources.size, resourceCount);
  f.run.reset();
  f.run.state.phase = "travel";
  f.update(0, f.run.state.beds[0], true);
  assert.equal(
    marker.getObjectByName("amazon_seed_destination_growth").visible,
    false,
  );
  assert.equal(f.run.state.planted, 0);
  assert.equal(f.resources.size, resourceCount);
});
