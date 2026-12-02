import test from "node:test";
import { createCreature } from "../src/creatures.js";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  chooseCoilSide,
  coilTouches,
  createRiverCoilFx,
  steerCoilPass,
} from "../src/yacumama_coil.js";

test("river coil leaves an open exit, clear water above and a swept damaging crest", () => {
  const origin = new THREE.Vector3(),
    location = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [x, y, z, hit] of [
    [0, 0, 29, false],
    [29, 0, 0, true],
    [29, 16, 0, false],
    [0, 0, 0, false],
  ]) {
    const p = location(x, y, z);
    assert.equal(coilTouches(p, p, origin, 0, 54, 0.37, 0.58, 1), hit);
  }
  assert.ok(
    coilTouches(
      location(-60, 0, 0),
      location(-3, 0, 0),
      origin,
      0,
      54,
      0.48,
      0.51,
      1,
    ),
  );
  assert.ok(coilTouches(origin, origin, origin, 0, 54, 0.9, 1, 1));
  const right = steerCoilPass(
    new THREE.Vector3(),
    location(50, 0, 0),
    origin,
    1,
  );
  const left = steerCoilPass(
    new THREE.Vector3(),
    location(50, 0, 0),
    origin,
    -1,
  );
  assert.ok(right.z * left.z < 0 && right.x < -0.65);
});
test("both amber tips point into the actual safe gap when the center is off axis", () => {
  const scene = new THREE.Group(),
    fx = createRiverCoilFx(scene);
  const entry = {
    attackOrigin: new THREE.Vector3(2, 1, 7),
    coilYaw: 1.2,
    state: { species: { abilityRadius: 54 }, timer: 1, phaseDuration: 2 },
  };
  fx.update(entry, false, true);
  fx.group.updateMatrixWorld(true);
  const tips = fx.group.children
    .slice(-2)
    .map((o) => o.getWorldPosition(new THREE.Vector3()));
  const p = tips[0].add(tips[1]).multiplyScalar(0.5);
  assert.equal(
    coilTouches(p, p, entry.attackOrigin, entry.coilYaw, 54, 0.45, 0.55, 2),
    false,
  );
  fx.update(entry, false, false);
  assert.equal(fx.group.visible, false);
});

test("the hunting pass chooses the near flank and advances toward the swimmer", () => {
  const origin = new THREE.Vector3(5, 0, 3),
    target = new THREE.Vector3(25, 1, 3);
  for (const sign of [-1, 1]) {
    const forward = new THREE.Vector3(0, 0, sign);
    const side = chooseCoilSide(origin, target, forward);
    const heading = steerCoilPass(new THREE.Vector3(), origin, target, side);
    assert.ok(heading.dot(forward) > 0.45 && heading.x > 0.7);
  }
});

test("posed body and tail swim through earlier head positions on both bends and freeze at rest", () => {
  const root = createCreature("yacumama", 57, 17);
  const skin = root.userData.hfRig.mesh,
    pos = skin.geometry.attributes.position;
  const sections = [-0.46, -0.04, 0.45].map((z) => {
    const ids = [];
    for (let i = 0; i < pos.count; i += 3)
      if (Math.abs(pos.getZ(i) - z) < 0.005) ids.push(i);
    assert.ok(ids.length);
    return { ids, z: ids.reduce((s, i) => s + pos.getZ(i), 0) / ids.length };
  });
  const vertex = new THREE.Vector3();
  const sectionCenter = (section) => {
    const center = new THREE.Vector3();
    for (const id of section.ids)
      center.add(skin.getVertexPosition(id, vertex));
    return center
      .divideScalar(section.ids.length)
      .applyMatrix4(skin.matrixWorld);
  };
  root.userData.resetSwimTravel();
  const forward = new THREE.Vector3(0, 0, -1),
    history = [];
  let distance = 0;
  for (let frame = 0; frame < 320; frame++) {
    const pace = frame > 130 && frame < 180 ? 0.1 : 0.65;
    root.rotation.y += (Math.sin(frame / 65) * pace) / 48;
    root.position.addScaledVector(
      vertex.copy(forward).applyQuaternion(root.quaternion),
      pace,
    );
    root.userData.setSwimTravel(pace, 1 / 60);
    root.userData.animate(frame / 60, 1);
    root.updateMatrixWorld(true);
    skin.skeleton.update();
    const head = sectionCenter(sections[0]);
    if (history.length) distance += history.at(-1).head.distanceTo(head);
    history.push({ head, distance });
    for (const section of sections.slice(1)) {
      const back = distance - 57 * (section.z - sections[0].z);
      if (back <= 0) continue;
      const i = history.findIndex((h) => h.distance >= back);
      const a = history[i - 1],
        b = history[i];
      const old = new THREE.Vector3().lerpVectors(
        a.head,
        b.head,
        (back - a.distance) / (b.distance - a.distance),
      );
      assert.ok(
        old.distanceTo(sectionCenter(section)) < 1,
        "section strays from the head's actual track",
      );
    }
  }
  const frozen = Float32Array.from(skin.skeleton.boneMatrices);
  root.userData.setSwimTravel(0, 0);
  root.userData.animate(319 / 60, 1);
  root.updateMatrixWorld(true);
  skin.skeleton.update();
  assert.deepEqual(skin.skeleton.boneMatrices, frozen);
  root.userData.resetSwimTravel();
  root.updateMatrixWorld(true);
  skin.skeleton.update();
  assert.ok(
    root
      .worldToLocal(sectionCenter(sections[2]))
      .distanceTo(new THREE.Vector3(0, 0, 0.45)) < 0.045,
    "restart clears the previous route",
  );
  root.userData.disposeLocalMotion();
});
