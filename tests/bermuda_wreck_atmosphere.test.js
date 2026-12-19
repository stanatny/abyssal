import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { sampleBermudaWreckAtmosphere } from "../src/bermuda_wreck_atmosphere.js";
import { frameBermudaWreckPass } from "../src/bermuda_wreck_framing.js";

test("the camera guide eases in with the skin and never overshoots the angle limit", () => {
  const camera = new THREE.Vector3(0, 4, 15);
  const initial = new THREE.Vector3(0, 1, -10);
  const start = initial.clone().sub(camera);
  let last = 0;
  for (let i = 0; i <= 90; i++) {
    const weight = THREE.MathUtils.smoothstep(i / 30, 0.5, 3);
    const target = initial.clone();
    frameBermudaWreckPass(target, camera, {
      position: new THREE.Vector3(60, 65, -145),
      weight,
    });
    const angle = target.sub(camera).angleTo(start);
    assert.ok(angle >= last - 1e-7 && angle <= Math.PI / 15 + 1e-7);
    assert.ok(angle - last < 0.005);
    last = angle;
  }
  assert.ok(last > 0.1);
});

test("wreck optics remain bounded and leave shallow water, the lair and remote maps unchanged", () => {
  const sample = {};
  assert.equal(
    sampleBermudaWreckAtmosphere({ x: -65, y: -250, z: -650 }, sample),
    sample,
  );
  assert.equal(sample.weight, 1);
  for (const point of [
    { x: 0, y: -20, z: 0 },
    { x: -150, y: -590, z: -1640 },
    { x: -65, y: -1000, z: -650 },
    { x: 1500, y: -250, z: -650 },
  ]) {
    sampleBermudaWreckAtmosphere(point, sample);
    assert.equal(sample.weight, 0);
    assert.equal(sample.fogReduction, 0);
  }
  let previous = 1;
  for (let x = -65; x < 500; x += 2) {
    sampleBermudaWreckAtmosphere({ x, y: -250, z: -650 }, sample);
    assert.ok(sample.weight <= previous + 1e-12);
    assert.ok(sample.weight >= 0 && sample.weight <= 1);
    assert.ok(previous - sample.weight < 0.02);
    previous = sample.weight;
  }
});

test("giant framing is a bounded visual hint with unchanged camera distance", () => {
  const camera = new THREE.Vector3(0, 2, 15);
  const target = new THREE.Vector3(0, 1, -10);
  const before = target.clone();
  const focus = { position: new THREE.Vector3(120, 30, -140), weight: 1 };
  frameBermudaWreckPass(target, camera, focus);
  const originalDirection = before.clone().sub(camera);
  const changedDirection = target.clone().sub(camera);
  assert.ok(originalDirection.angleTo(changedDirection) > 0.001);
  assert.ok(originalDirection.angleTo(changedDirection) <= Math.PI / 15 + 1e-9);
  assert.ok(
    Math.abs(originalDirection.length() - changedDirection.length()) < 1e-9,
  );
  assert.ok(target.toArray().every(Number.isFinite));
});

test("framing respects aim, reduced motion, missing focus and creatures behind the player", () => {
  const camera = new THREE.Vector3(0, 0, 10);
  const original = new THREE.Vector3(0, 0, -10);
  const focus = { position: new THREE.Vector3(30, 0, -100), weight: 1 };
  for (const options of [{ aiming: true }, { reducedMotion: true }]) {
    const target = original.clone();
    frameBermudaWreckPass(target, camera, focus, options);
    assert.deepEqual(target, original);
  }
  for (const absent of [
    undefined,
    { weight: 0 },
    { position: new THREE.Vector3(0, 0, 100), weight: 1 },
  ]) {
    const target = original.clone();
    frameBermudaWreckPass(target, camera, absent);
    assert.deepEqual(target, original);
  }
});
