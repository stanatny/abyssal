import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  createMovementPoseGuard,
  movementSegmentHit,
} from "../src/creature_movement_bodies.js";

function fixture(t, offset = new T.Vector3()) {
  const root = new T.Group(),
    chest = new T.Bone(),
    bone = new T.Bone();
  root.add(chest);
  chest.add(bone);
  const geometry = new T.SphereGeometry(0.2, 6, 4),
    count = geometry.attributes.position.count,
    indices = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    indices[i * 4] = 1;
    weights[i * 4] = 1;
  }
  geometry.setAttribute("skinIndex", new T.BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
  const material = new T.MeshBasicMaterial(),
    skin = new T.SkinnedMesh(geometry, material),
    skeleton = new T.Skeleton([chest, bone]);
  root.add(skin);
  root.updateMatrixWorld(true);
  skin.bind(skeleton);
  const owner = {},
    point = new T.Vector3(),
    body = {
      type: "ellipsoid",
      owner,
      x: 0,
      y: 0,
      z: 0,
      axes: { x: 0.25, y: 0.25, z: 0.25 },
      rotation: new T.Quaternion(),
    },
    bodies = [body];
  let reads = 0,
    skeletonUpdates = 0,
    disposals = 0;
  const originalUpdate = skeleton.update.bind(skeleton);
  skeleton.update = () => {
    skeletonUpdates++;
    originalUpdate();
  };
  for (const resource of [geometry, material])
    resource.addEventListener("dispose", () => disposals++);
  const getBodies = () => {
    reads++;
    point.copy(offset).applyMatrix4(bone.matrixWorld);
    body.x = point.x;
    body.y = point.y;
    body.z = point.z;
    bone.getWorldQuaternion(body.rotation);
    return bodies;
  };
  const guard = createMovementPoseGuard(root, 10, getBodies);
  t.after(() => {
    skeleton.dispose();
    geometry.dispose();
    material.dispose();
  });
  return {
    root,
    bone,
    chest,
    skin,
    skeleton,
    geometry,
    material,
    owner,
    body,
    bodies,
    getBodies,
    guard,
    reads: () => reads,
    updates: () => skeletonUpdates,
    disposals: () => disposals,
  };
}
const peer = (x, y = 0, z = 0, radius = 0.5) => ({
  type: "ellipsoid",
  owner: {},
  x,
  y,
  z,
  axes: { x: radius, y: radius, z: radius },
  rotation: new T.Quaternion(),
});
const center = (body) => new T.Vector3(body.x, body.y, body.z);

test("animated bone translation is clipped at a bounded safe fraction without moving root or shrinking hitboxes", (t) => {
  const f = fixture(t),
    obstacle = peer(5),
    rootBefore = [
      f.root.position.toArray(),
      f.root.quaternion.toArray(),
      f.root.scale.toArray(),
    ];
  f.root.userData.phase = "chase";
  assert.equal(
    f.guard.capture(() => [obstacle], f.owner),
    true,
  );
  const start = center(f.body);
  f.bone.position.x = 8;
  f.bone.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), 0.4);
  f.bone.scale.setScalar(1.5);
  const fraction = f.guard.constrain();
  assert.equal(fraction, 7 / 16);
  assert.equal(f.bone.position.x, 8 * fraction);
  assert.ok(Math.abs(f.bone.scale.x - (1 + 0.5 * fraction)) < 1e-12);
  assert.ok(
    f.bone.quaternion.angleTo(
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(0, 1, 0),
        0.4 * fraction,
      ),
    ) < 1e-7,
  );
  assert.equal(f.guard.blocker, obstacle);
  assert.deepEqual(
    [
      f.root.position.toArray(),
      f.root.quaternion.toArray(),
      f.root.scale.toArray(),
    ],
    rootBefore,
  );
  assert.deepEqual(f.body.axes, { x: 0.25, y: 0.25, z: 0.25 });
  assert.equal(f.root.userData.phase, "chase");
  assert.ok(
    f.reads() <= 6,
    "Capture + full check + at most four binary trials",
  );
  assert.ok(f.updates() <= 7);
  assert.equal(
    movementSegmentHit(start, center(f.getBodies()[0]), [obstacle], 0.55),
    null,
  );
  assert.equal(f.disposals(), 0);
});

test("rotation clipping slerps the same old-to-full pose and recomputes real bone-driven centers", (t) => {
  const f = fixture(t, new T.Vector3(3, 0, 0)),
    obstacle = peer(0, 0, -3, 0.35);
  assert.equal(
    f.guard.capture(() => [obstacle], f.owner),
    true,
  );
  const start = center(f.body),
    target = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      Math.PI / 2,
    );
  f.bone.quaternion.copy(target);
  const fraction = f.guard.constrain();
  assert.ok(fraction > 0 && fraction < 1);
  const expected = new T.Quaternion().slerp(target, fraction);
  assert.ok(
    f.bone.quaternion.angleTo(expected) < 1e-7,
    "Binary candidates cannot compound earlier interpolation",
  );
  const result = center(f.getBodies()[0]);
  assert.ok(
    result.distanceTo(new T.Vector3(3, 0, 0).applyQuaternion(expected)) < 1e-7,
  );
  assert.equal(movementSegmentHit(start, result, [obstacle], 0.55), null);
});

test("no nearby foreign body takes the fast path without body snapshots or skeleton work", (t) => {
  const f = fixture(t),
    far = peer(1000),
    invalid = { x: NaN, y: 0, z: 0 };
  f.body.owner = f.owner;
  let calls = 0;
  assert.equal(
    f.guard.capture((from, to, length, owner) => {
      calls++;
      assert.ok(from.equals(to));
      assert.equal(length, 10);
      assert.equal(owner, f.owner);
      return [far, invalid, f.body];
    }, f.owner),
    false,
  );
  f.bone.position.set(1, 2, 3);
  f.bone.rotation.y = 0.7;
  assert.equal(f.guard.constrain(), 1);
  assert.equal(f.reads(), 0);
  assert.equal(f.updates(), 0);
  assert.equal(calls, 1);
  assert.deepEqual(f.bone.position.toArray(), [1, 2, 3]);
  assert.ok(Math.abs(f.bone.rotation.y - 0.7) < 1e-12);
});

test("near but clear animation remains exact and the guard does not own model or GPU disposal", (t) => {
  const f = fixture(t),
    obstacle = peer(0, 6);
  assert.equal(
    f.guard.capture(() => [obstacle], f.owner),
    true,
  );
  f.bone.position.set(2, 0, 0);
  f.bone.rotation.set(0.1, 0.2, 0.3);
  f.bone.scale.set(1.1, 0.9, 1);
  const target = [
    f.bone.position.toArray(),
    f.bone.quaternion.toArray(),
    f.bone.scale.toArray(),
  ];
  assert.equal(f.guard.constrain(), 1);
  assert.deepEqual(
    [
      f.bone.position.toArray(),
      f.bone.quaternion.toArray(),
      f.bone.scale.toArray(),
    ],
    target,
  );
  assert.equal(f.reads(), 2);
  assert.equal(f.guard.blocker, null);
  assert.equal(f.disposals(), 0);
});

test("existing overlap can animate outward but a deeper inward pose is rejected without projection", (t) => {
  const f = fixture(t),
    obstacle = peer(0.4, 0, 0, 0.3);
  f.guard.capture(() => [obstacle], f.owner);
  f.bone.position.x = -2;
  assert.equal(f.guard.constrain(), 1);
  f.bone.position.x = 0;
  f.root.updateMatrixWorld(true);
  f.guard.capture(() => [obstacle], f.owner);
  f.bone.position.x = 0.2;
  assert.equal(f.guard.constrain(), 0);
  assert.equal(f.bone.position.x, 0);
  assert.equal(
    f.guard.constrain(),
    0,
    "A repeated constrain cannot creep toward a rejected pose",
  );
  assert.equal(f.bone.position.x, 0);
});

test("capture after root movement uses the current world pose and a later empty capture releases old blockers", (t) => {
  const f = fixture(t);
  f.root.position.set(10, -20, -50);
  f.root.rotation.y = Math.PI / 2;
  f.root.scale.setScalar(2);
  const obstacle = peer(10, -20, -54, 0.5);
  let queryPoint;
  f.guard.capture((from) => {
    queryPoint = from.clone();
    return [obstacle];
  }, f.owner);
  assert.ok(queryPoint.equals(f.root.position));
  const rootBefore = [
    f.root.position.toArray(),
    f.root.quaternion.toArray(),
    f.root.scale.toArray(),
  ];
  f.bone.position.x = 4;
  assert.ok(f.guard.constrain() < 1);
  assert.deepEqual(
    [
      f.root.position.toArray(),
      f.root.quaternion.toArray(),
      f.root.scale.toArray(),
    ],
    rootBefore,
  );
  assert.equal(f.guard.capture(null, null), false);
  assert.equal(f.guard.blocker, null);
  f.bone.position.y = 3;
  assert.equal(f.guard.constrain(), 1);
  assert.equal(f.bone.position.y, 3);
});
