import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { restoreStalkerPhysicalWorld } from "../scripts/amazon_stalker_world_snapshot.mjs";
import {
  stalkerTerrainSignature,
  stalkerColliderSignature,
} from "../src/amazon_stalker_terrain_signature.js";
import { castSegment } from "../src/collision.js";

const encoded = (array) => ({
  type: array.constructor.name,
  bytesBase64: Buffer.from(
    array.buffer,
    array.byteOffset,
    array.byteLength,
  ).toString("base64"),
});

function fixture() {
  const positions = new Float32Array([
      -0, -100, -500, 10, -100, -500, 0, -100, -510,
    ]),
    index = new Uint16Array([0, 1, 2]),
    matrix = new T.Matrix4();
  matrix.elements[1] = -0;
  return {
    terrain: [
      {
        order: 0,
        name: "snapshot_exact_floor",
        position: {
          ...encoded(positions),
          itemSize: 3,
          count: 3,
          normalized: false,
          offset: 0,
          stride: 3,
        },
        index: {
          ...encoded(index),
          itemSize: 1,
          count: 3,
          normalized: false,
          offset: 0,
          stride: 1,
        },
        matrixWorld: encoded(new Float64Array(matrix.elements)),
      },
    ],
    colliders: [
      { type: "box", x: 10, y: -50, z: -500, halfSize: { x: 2, y: 4, z: 8 } },
    ],
  };
}

test("physical snapshot restoration retains exact typed bytes and world matrices without art construction", async (t) => {
  const snapshot = fixture(),
    world = restoreStalkerPhysicalWorld(snapshot);
  t.after(world.dispose);
  const clone = restoreStalkerPhysicalWorld(structuredClone(snapshot));
  t.after(clone.dispose);
  assert.equal(
    await stalkerTerrainSignature(world.root),
    await stalkerTerrainSignature(clone.root),
  );
  assert.equal(
    Object.is(world.root.children[0].geometry.attributes.position.array[0], -0),
    true,
  );
  assert.equal(
    Object.is(world.root.children[0].matrixWorld.elements[1], -0),
    true,
  );
  assert.equal(
    await stalkerColliderSignature(world.colliders),
    await stalkerColliderSignature(snapshot.colliders),
  );
  world.colliders[0].halfSize.x = 99;
  assert.equal(
    snapshot.colliders[0].halfSize.x,
    2,
    "restoration owns independent shape values",
  );
});

test("normalized collider snapshots restore missing optional fields and preserve exact solver semantics", async (t) => {
  const snapshot = fixture(),
    original = snapshot.colliders;
  snapshot.colliders = [
    {
      type: "box",
      position: [10, -50, -500],
      radius: null,
      thickness: null,
      boundsRadius: null,
      halfSize: [2, 4, 8],
      axes: null,
      rotation: null,
      a: null,
      b: null,
    },
  ];
  const world = restoreStalkerPhysicalWorld(snapshot);
  t.after(world.dispose);
  assert.equal(world.colliders[0].boundsRadius, undefined);
  assert.equal(
    await stalkerColliderSignature(world.colliders),
    await stalkerColliderSignature(original),
  );
  const from = { x: 0, y: -50, z: -500 },
    to = { x: 20, y: -50, z: -500 };
  for (const radius of [0, 3.9, 18.48])
    assert.equal(
      castSegment(from, to, world.colliders, radius)?.time,
      castSegment(from, to, original, radius)?.time,
    );
});

test("physical snapshot parsing rejects invalid view dimensions, traversal order and nonfinite transforms", () => {
  for (const mutate of [
    (snapshot) => {
      snapshot.terrain[0].position.count = 4;
    },
    (snapshot) => {
      snapshot.terrain[0].order = 1;
    },
    (snapshot) => {
      snapshot.terrain[0].index.count = 4;
    },
    (snapshot) => {
      snapshot.terrain[0].matrixWorld = encoded(new Float64Array(16).fill(NaN));
    },
    (snapshot) => {
      snapshot.terrain[0].position.type = "BigInt64Array";
    },
  ]) {
    const snapshot = fixture();
    mutate(snapshot);
    assert.throws(() => restoreStalkerPhysicalWorld(snapshot));
  }
});
