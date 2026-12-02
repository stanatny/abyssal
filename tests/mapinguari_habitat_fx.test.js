import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  createMapinguariWaterFx,
  MAPINGUARI_EFFECT_RANGE,
} from "../src/mapinguari_water_fx.js";
import { AMAZON_FLOOD_PERCH } from "../src/amazon_flood_perch.js";
import {
  createMapinguariLeaves,
  updateMapinguariLeaves,
} from "../src/mapinguari_leaf_warning.js";

const site = AMAZON_FLOOD_PERCH;
function fixture() {
  const fx = createMapinguariWaterFx();
  const body = new THREE.Vector3(site.swim[0], -8, site.swim[2]);
  const entry = {
    mesh: { position: body },
    habitatMotion: { stage: 0 },
    motion: { groundStart: body.clone() },
    state: { species: { length: 43 }, timer: 0.1, phaseDuration: 5.2 },
  };
  const viewer = body.clone().add(new THREE.Vector3(-32, -5, 12));
  const update = (
    event,
    {
      dt = 1 / 30,
      time = 1,
      distance = 32,
      counter = false,
      reduced = false,
      viewHeight,
    } = {},
  ) =>
    fx.update(
      entry,
      viewer,
      distance,
      dt,
      time,
      event,
      counter,
      reduced,
      viewHeight,
    );
  const component = (name) => fx.root.getObjectByName("mapinguari_" + name);
  return {
    fx,
    body,
    entry,
    update,
    wake: component("swim_wake"),
    leaves: component("scattered_leaves"),
    foam: component("splash_foam"),
    spray: component("splash_spray"),
    bubbles: component("splash_bubbles"),
    cue: component("water_counter"),
  };
}

test("the wake follows actual water movement and stops clear of the water or when stationary", () => {
  const { fx, body, entry, update, wake } = fixture();
  assert.equal(fx.root.visible, false);
  update();
  assert.equal(wake.visible, false);
  body.x += 1;
  update();
  assert.ok(wake.visible && fx.root.visible);
  assert.ok(Math.abs(wake.rotation.y + Math.PI / 2) < 0.001);
  assert.ok(Math.abs(wake.position.y - site.swim[1]) < 0.3);
  body.y = site.swim[1] + 13;
  update();
  assert.equal(wake.visible, false);
  body.y = -4;
  entry.habitatMotion.stage = 1;
  update();
  assert.equal(wake.visible, false);
  fx.dispose();
});

test("takeoff leaves originate on the bank, then the two branch contacts emit at the actual tree", () => {
  const { fx, entry, update, leaves } = fixture();
  entry.habitatMotion.stage = 1;
  for (const [event, coords] of [
    ["shoreLeap", site.bank],
    ["branchLand", site.branch],
    ["branchDive", site.branch],
  ]) {
    update(event);
    assert.ok(leaves.visible);
    assert.deepEqual(leaves.position.toArray(), [
      coords[0],
      coords[1] + 1.2,
      coords[2],
    ]);
    update(undefined, { dt: 2.3 });
    assert.equal(leaves.visible, false);
  }
  fx.dispose();
});

test("splash stays at the impact; underwater counter brackets indicate only the actual unspent window", () => {
  const { fx, body, entry, update, foam, spray, cue } = fixture();
  update("splashdown", { counter: true });
  assert.ok(foam.visible && spray.visible && cue.visible);
  const origin = foam.position.clone(),
    width = foam.scale.x,
    arc = cue.scale.x;
  const initial = cue.position.clone();
  body.z += 6;
  entry.state.timer += 0.5;
  update(undefined, { dt: 0.5, counter: true });
  assert.ok(foam.scale.x > width && cue.scale.x < arc);
  assert.ok(cue.position.distanceTo(initial) > 0.2);
  assert.deepEqual(foam.position.toArray(), origin.toArray());
  update(undefined, { counter: false });
  assert.equal(cue.visible, false);
  assert.equal(foam.visible, true);
  update(undefined, { dt: 2.1 });
  assert.equal(foam.visible, false);
  assert.equal(spray.visible, false);
  fx.dispose();
});

test("motion preference trims both particle batches and intake while keeping a steady underwater counter", () => {
  const { fx, update, cue, spray, bubbles, leaves } = fixture();
  const intake = createMapinguariLeaves();
  updateMapinguariLeaves(intake, 0.5, 1, true);
  assert.equal(intake.count, 6);
  updateMapinguariLeaves(intake, 0.5, 1, false);
  assert.equal(intake.count, 20);
  for (const reduced of [true, false, true]) {
    update("branchDive", { reduced });
    update("splashdown", { reduced, counter: true });
    assert.equal(leaves.count, reduced ? 6 : 20);
    assert.equal(spray.count + bubbles.count, reduced ? 9 : 36);
    assert.ok(cue.visible);
    const alpha = cue.material.opacity;
    update(undefined, { time: 2, reduced, counter: true });
    assert.equal(cue.material.opacity === alpha, reduced);
  }
  intake.dispose();
  intake.geometry.dispose();
  intake.material.dispose();
  fx.dispose();
});

test("pause, distance culling, region reset and disposal cannot replay impacts or leak GL resources", () => {
  const { fx, update, foam, spray } = fixture();
  new THREE.Scene().add(fx.root);
  update("splashdown");
  const revision = spray.instanceMatrix.version,
    scale = foam.scale.x;
  update(undefined, { dt: 0 });
  assert.equal(spray.instanceMatrix.version, revision);
  assert.equal(foam.scale.x, scale);
  update("splashdown", { distance: MAPINGUARI_EFFECT_RANGE + 30 });
  assert.equal(fx.root.visible, false);
  update(undefined);
  assert.equal(foam.visible, false);
  assert.equal(spray.instanceMatrix.version, revision);
  update("splashdown");
  fx.reset();
  assert.equal(
    fx.root.children.some((m) => m.visible),
    false,
  );
  let freed = 0;
  for (const m of fx.root.children) {
    m.geometry.addEventListener("dispose", () => freed++);
    m.material.addEventListener("dispose", () => freed++);
    if (m.isInstancedMesh) m.addEventListener("dispose", () => freed++);
  }
  fx.dispose();
  fx.dispose();
  assert.equal(freed, 15);
  assert.equal(fx.root.parent, null);
  update("splashdown");
  assert.equal(fx.root.visible, false);
});

test("surface foam stays above the real river transparent layer and subsurface spray is correctly occluded from either side", async () => {
  const { createAmazonWaterSurface } = await import(
    "../src/amazon_water_surface.js"
  );
  const resources = new Set();
  const { water, rings } = createAmazonWaterSurface(
    new THREE.Group(),
    resources,
    { value: 0 },
  );
  const { fx, wake, foam, spray, bubbles, cue, update } = fixture();
  assert.ok(water.material.transparent && !water.material.depthWrite);
  assert.equal(wake.renderOrder, rings.renderOrder);
  assert.equal(foam.renderOrder, rings.renderOrder);
  assert.ok(foam.renderOrder > water.renderOrder);
  for (const above of [true, false, true]) {
    update("splashdown", {
      counter: true,
      viewHeight: site.swim[1] + (above ? 10 : -10),
    });
    assert.equal(spray.renderOrder > water.renderOrder, above);
    assert.equal(bubbles.renderOrder > water.renderOrder, !above);
    assert.equal(cue.renderOrder > water.renderOrder, !above);
    assert.ok(
      [wake, foam, spray, bubbles, cue].every(
        (m) => m.material.depthTest && !m.material.depthWrite,
      ),
    );
    const m = new THREE.Matrix4();
    for (const mesh of [spray, bubbles])
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        assert.equal(
          mesh.position.y + m.elements[13] >= site.swim[1],
          mesh === spray,
        );
      }
  }
  for (const r of resources) r.dispose();
  fx.dispose();
});
