import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import * as ordinary from "../src/ordinary_body.js";
import { createCreature } from "../src/creatures.js";

// 缺少新入口时直接执行原判断，使基线因真实蒙皮读取而失败，而不只是缺少导出。
const presence =
  ordinary.hasNearbyOrdinaryBodies ??
  ((...args) => ordinary.nearbyOrdinaryBodies(...args).length > 0);
const origin = new THREE.Vector3();

function entity(t, length = 28, kind = "ichthyotitan") {
  const mesh = createCreature(kind, length, 91);
  t.after(() => mesh.userData.disposeLocalMotion?.());
  return { mesh, species: { length }, hiddenFor: 0 };
}

function expected(entities, position, length, previous = position) {
  return (
    ordinary.nearbyOrdinaryBodies(entities, position, length, previous).length >
    0
  );
}

test("presence-only queries do not evaluate or change posed collision bodies; exact queries still do", (t) => {
  const e = entity(t);
  const skin = e.mesh.userData.hfRig.mesh;
  const oldVertex = skin.getVertexPosition;
  const oldWorld = e.mesh.updateWorldMatrix;
  let vertexReads = 0;
  let worldUpdates = 0;
  skin.getVertexPosition = function (...args) {
    vertexReads++;
    return oldVertex.apply(this, args);
  };
  e.mesh.updateWorldMatrix = function (...args) {
    worldUpdates++;
    return oldWorld.apply(this, args);
  };
  const colliders = e.mesh.userData.ordinaryBody.colliders;
  const before = colliders.map((c) => ({
    x: c.x,
    y: c.y,
    z: c.z,
    axes: { ...c.axes },
    rotation: c.rotation.toArray(),
  }));
  assert.equal(presence([e], origin, 3), true);
  t.diagnostic(JSON.stringify({ vertexReads, worldUpdates }));
  assert.equal(vertexReads, 0, "a Boolean decision must not reskin the body");
  assert.equal(
    worldUpdates,
    0,
    "the decision must not traverse world matrices",
  );
  assert.deepEqual(
    colliders.map((c) => ({
      x: c.x,
      y: c.y,
      z: c.z,
      axes: { ...c.axes },
      rotation: c.rotation.toArray(),
    })),
    before,
  );
  assert.ok(ordinary.nearbyOrdinaryBodies([e], origin, 3).length > 0);
  assert.ok(vertexReads > 0 && worldUpdates > 0);
  assert.equal(e.mesh.userData.ordinaryBody.colliders, colliders);
});

test("presence preserves empty-body, hidden, edible, equal-size and visibility eligibility", (t) => {
  const e = entity(t);
  const empty = {
    mesh: new THREE.Group(),
    species: { length: 28 },
    hiddenFor: 0,
  };
  empty.mesh.userData.ordinaryBody = {
    sections: [],
    skins: [],
    colliders: [],
  };
  const absent = {
    mesh: new THREE.Group(),
    species: { length: 28 },
    hiddenFor: 0,
  };
  for (const entities of [[], [empty], [absent], [empty, absent]]) {
    assert.equal(presence(entities, origin, 3), false);
    assert.equal(presence(entities, origin, 3), expected(entities, origin, 3));
  }
  for (const [hiddenFor, creatureLength, playerLength, visible, answer] of [
    [1, 28, 3, true, false],
    [Infinity, 28, 3, true, false],
    [0, 7.99, 3, true, false],
    [0, 28, 30, true, false],
    [0, 28, 28, true, true],
    [-1, 28, 3, true, true],
    [0, 28, 3, false, true],
  ]) {
    e.hiddenFor = hiddenFor;
    e.species.length = creatureLength;
    e.mesh.visible = visible;
    assert.equal(presence([empty, absent, e], origin, playerLength), answer);
    assert.equal(
      presence([empty, absent, e], origin, playerLength),
      expected([empty, absent, e], origin, playerLength),
    );
  }
});

test("presence retains swept-path and inclusive broad-phase boundaries", (t) => {
  const e = entity(t);
  const range = e.species.length * 0.85 + 3 + 2;
  for (const offset of [-1e-7, 0, 1e-7]) {
    const point = new THREE.Vector3(range + offset, 0, 0);
    assert.equal(presence([e], point, 3), offset <= 0);
    assert.equal(presence([e], point, 3), expected([e], point, 3));
  }
  const from = new THREE.Vector3(-200, 0, 0);
  const to = new THREE.Vector3(200, 0, 0);
  assert.equal(presence([e], from, 3), false);
  assert.equal(presence([e], to, 3), false);
  assert.equal(presence([e], to, 3, from), true);
  assert.equal(presence([e], to, 3, from), expected([e], to, 3, from));
  from.z = to.z = range + 1;
  assert.equal(presence([e], to, 3, from), false);
  assert.equal(presence([e], to, 3, from), expected([e], to, 3, from));
});

test("presence reads each instance's current location and eligibility without stale caches", (t) => {
  const a = entity(t);
  const b = entity(t, 20, "megalodon");
  a.mesh.position.set(500, -20, 0);
  b.mesh.position.set(2, 0, 0);
  assert.equal(presence([a, b], origin, 3), true);
  b.mesh.position.set(-500, -20, 0);
  assert.equal(presence([a, b], origin, 3), false);
  a.mesh.position.set(0, 0, 0);
  assert.equal(presence([a, b], origin, 3), true);
  a.hiddenFor = 10;
  assert.equal(presence([a, b], origin, 3), false);
  b.hiddenFor = 0;
  b.mesh.position.copy(origin);
  assert.equal(presence([a, b], origin, 3), true);
  assert.equal(presence([a, b], origin, 3), expected([a, b], origin, 3));
  assert.notEqual(
    a.mesh.userData.ordinaryBody.colliders,
    b.mesh.userData.ordinaryBody.colliders,
  );
});
