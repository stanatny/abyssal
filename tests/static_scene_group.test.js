import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { StaticSceneGroup } from "../src/static_scene_group.js";

function hierarchy(Group = THREE.Group) {
  const root = new Group(),
    branch = new THREE.Group(),
    a = new THREE.Mesh(
      new THREE.BoxGeometry(1, 2, 3),
      new THREE.MeshBasicMaterial(),
    ),
    b = new THREE.Group();
  root.position.set(2, -3, 5);
  root.rotation.set(0.1, -0.2, 0.3);
  root.scale.set(0.9, 1.2, 1.1);
  branch.position.set(7, 4, -2);
  branch.rotation.set(-0.3, 0.2, 0.1);
  a.position.set(-1, 5, 3);
  b.position.set(8, -2, 1);
  b.visible = false;
  branch.add(a);
  root.add(branch, b);
  return root;
}
function pair(t) {
  const actual = hierarchy(StaticSceneGroup),
    reference = hierarchy();
  t.after(() => {
    for (const root of [actual, reference])
      root.traverse((n) => {
        n.geometry?.dispose();
        n.material?.dispose();
      });
  });
  return { actual, reference };
}
function same(a, b) {
  const aa = [],
    bb = [];
  a.traverse((n) => aa.push(n));
  b.traverse((n) => bb.push(n));
  assert.equal(aa.length, bb.length);
  for (let i = 0; i < aa.length; i++) {
    assert.deepEqual(aa[i].matrixWorld.elements, bb[i].matrixWorld.elements);
    assert.deepEqual(aa[i].matrix.elements, bb[i].matrix.elements);
    assert.equal(aa[i].visible, bb[i].visible);
    assert.equal(aa[i].matrixAutoUpdate, bb[i].matrixAutoUpdate);
    assert.equal(aa[i].matrixWorldAutoUpdate, bb[i].matrixWorldAutoUpdate);
  }
}
function counter(root) {
  let count = 0;
  for (const child of root.children)
    child.traverse((n) => {
      const original = n.updateMatrixWorld;
      n.updateMatrixWorld = function (...args) {
        count++;
        return original.apply(this, args);
      };
    });
  return {
    get count() {
      return count;
    },
    reset() {
      count = 0;
    },
  };
}
function update(p, force = true) {
  p.actual.updateMatrixWorld(force);
  p.reference.updateMatrixWorld(force);
  same(p.actual, p.reference);
}

test("static descendants skip unchanged forced ancestor frames including hidden nodes", (t) => {
  const p = pair(t),
    a = counter(p.actual),
    b = counter(p.reference);
  update(p);
  assert.equal(a.count, 3);
  a.reset();
  b.reset();
  for (let i = 0; i < 5; i++) update(p);
  assert.equal(a.count, 0);
  assert.equal(b.count, 15);
  assert.equal(p.actual.matrixWorldNeedsUpdate, false);
});

test("local TRS, manual local matrix, own world tamper and explicit dirty invalidate", (t) => {
  const p = pair(t),
    a = counter(p.actual);
  update(p);
  for (const mutation of [
    (r) => (r.position.x += 3),
    (r) => {
      r.matrixAutoUpdate = false;
      r.matrix.makeRotationY(0.7);
      r.matrix.setPosition(4, 5, 6);
    },
    (r) => r.matrixWorld.makeTranslation(90, 80, 70),
    (r) => (r.matrixWorldNeedsUpdate = true),
  ]) {
    mutation(p.actual);
    mutation(p.reference);
    a.reset();
    update(p);
    assert.equal(a.count, 3);
  }
  for (const root of [p.actual, p.reference]) root.matrixAutoUpdate = true;
  update(p);
  a.reset();
  update(p);
  assert.equal(a.count, 0);
});

test("identity parent attachment, parent TRS changes, same-world remount and detachment propagate", (t) => {
  const p = pair(t),
    a = counter(p.actual);
  update(p);
  let pa = new THREE.Group(),
    pb = new THREE.Group();
  pa.add(p.actual);
  pb.add(p.reference);
  function frame() {
    pa.updateMatrixWorld(true);
    pb.updateMatrixWorld(true);
    same(p.actual, p.reference);
  }
  a.reset();
  frame();
  assert.equal(a.count, 3);
  a.reset();
  frame();
  assert.equal(a.count, 0);
  for (const parent of [pa, pb]) {
    parent.position.set(13, -9, 31);
    parent.rotation.set(0.2, -0.3, 0.4);
    parent.scale.set(1.3, 0.7, 1.1);
  }
  a.reset();
  frame();
  assert.equal(a.count, 3);
  const na = new THREE.Group().copy(pa, false),
    nb = new THREE.Group().copy(pb, false);
  na.add(p.actual);
  nb.add(p.reference);
  pa = na;
  pb = nb;
  a.reset();
  frame();
  assert.equal(a.count, 3);
  a.reset();
  frame();
  assert.equal(a.count, 0);
  pa.remove(p.actual);
  pb.remove(p.reference);
  a.reset();
  update(p);
  assert.equal(a.count, 3);
});

test("same-count direct replacement and explicit nested mutation cannot reuse an old snapshot", (t) => {
  const p = pair(t);
  update(p);
  for (const root of [p.actual, p.reference]) {
    root.remove(root.children[1]);
    const c = new THREE.Group();
    c.position.set(-12, 4, 8);
    root.add(c);
  }
  const a = counter(p.actual);
  update(p);
  assert.equal(a.count, 3);
  a.reset();
  update(p);
  assert.equal(a.count, 0);
  for (const root of [p.actual, p.reference]) {
    const child = new THREE.Group();
    child.position.set(3, 7, -9);
    root.children[0].add(child);
  }
  p.actual.invalidate();
  update(p);
  same(p.actual, p.reference);
  p.actual.children[0].position.x += 8;
  p.reference.children[0].position.x += 8;
  p.actual.invalidate();
  update(p);
  for (const root of [p.actual, p.reference]) root.clear();
  update(p);
  assert.equal(p.actual.children.length, 0);
  for (const root of [p.actual, p.reference]) root.add(new THREE.Group());
  update(p);
});

test("manual world matrices retain original Group semantics and disable caching", (t) => {
  const p = pair(t),
    a = counter(p.actual);
  update(p);
  for (const root of [p.actual, p.reference]) {
    root.matrixWorldAutoUpdate = false;
    root.matrixWorld.makeTranslation(17, 23, 31);
  }
  a.reset();
  update(p);
  assert.equal(a.count, 3);
  a.reset();
  update(p);
  assert.equal(a.count, 3);
  for (const root of [p.actual, p.reference])
    root.matrixWorld.makeRotationX(0.5);
  update(p);
  for (const root of [p.actual, p.reference]) root.matrixWorldAutoUpdate = true;
  a.reset();
  update(p);
  assert.equal(a.count, 3);
  a.reset();
  update(p);
  assert.equal(a.count, 0);
});

test("inherited world queries and Box3 remain equivalent before the next renderer update", (t) => {
  const p = pair(t);
  update(p);
  for (const method of [
    "getWorldPosition",
    "getWorldQuaternion",
    "getWorldScale",
  ]) {
    for (const root of [p.actual, p.reference]) root.position.z += 2;
    const a =
        method === "getWorldQuaternion"
          ? new THREE.Quaternion()
          : new THREE.Vector3(),
      b = a.clone();
    p.actual[method](a);
    p.reference[method](b);
    assert.deepEqual(a.toArray(), b.toArray());
    update(p);
  }
  for (const root of [p.actual, p.reference]) {
    root.position.y -= 4;
    root.updateWorldMatrix(false, true);
  }
  same(p.actual, p.reference);
  update(p);
  const a = new THREE.Box3().setFromObject(p.actual),
    b = new THREE.Box3().setFromObject(p.reference);
  assert.ok(a.equals(b));
  update(p);
  for (const root of [p.actual, p.reference]) {
    root.matrixAutoUpdate = false;
    root.matrix.makeTranslation(2, 4, 8);
    root.updateWorldMatrix(false, true);
  }
  same(p.actual, p.reference);
  update(p);
});

test("clone and copy start with fresh snapshots and an interrupted propagation is retried", (t) => {
  const p = pair(t);
  update(p);
  const a = p.actual.clone(),
    b = p.reference.clone(),
    calls = counter(a);
  a.updateMatrixWorld(true);
  b.updateMatrixWorld(true);
  same(a, b);
  assert.equal(calls.count, 3);
  calls.reset();
  a.updateMatrixWorld(true);
  assert.equal(calls.count, 0);
  a.copy(p.actual, false);
  b.copy(p.reference, false);
  calls.reset();
  a.updateMatrixWorld(true);
  b.updateMatrixWorld(true);
  same(a, b);
  assert.equal(calls.count, 3);
  let fail = true;
  const child = p.actual.children[0],
    original = child.updateMatrixWorld;
  child.updateMatrixWorld = function (...args) {
    if (fail) throw Error("Fixture child propagation failed");
    return original.apply(this, args);
  };
  p.actual.invalidate();
  assert.throws(
    () => p.actual.updateMatrixWorld(true),
    /Fixture child propagation failed/,
  );
  fail = false;
  update(p);
});

test("manual local mode preserves force-false semantics after an independently changed parent", (t) => {
  const p = pair(t),
    pa = new THREE.Group(),
    pb = new THREE.Group();
  pa.add(p.actual);
  pb.add(p.reference);
  for (const root of [p.actual, p.reference]) {
    root.updateMatrix();
    root.matrixAutoUpdate = false;
  }
  pa.updateMatrixWorld(true);
  pb.updateMatrixWorld(true);
  same(p.actual, p.reference);
  const before = p.actual.matrixWorld.clone();
  for (const parent of [pa, pb]) {
    parent.position.set(31, -17, 29);
    parent.updateWorldMatrix(false, false);
  }
  update(p, false);
  assert.deepEqual(p.actual.matrixWorld.elements, before.elements);
  update(p, true);
  assert.notDeepEqual(p.actual.matrixWorld.elements, before.elements);
  const a = counter(p.actual);
  update(p, true);
  assert.equal(a.count, 3);
});
