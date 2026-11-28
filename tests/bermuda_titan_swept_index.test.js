import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import contactCache from "../src/assets/models/bermuda_titan_whole_contacts.json" with { type: "json" };
import { createBermudaTitanWhole } from "../src/bermuda_titan_whole.js";
import {
  createBermudaTitanSweptIndex,
  titanWristCoordinateRange,
} from "../src/bermuda_titan_swept_index.js";
import { TITAN_WHOLE_WRIST_PITCH } from "../src/bermuda_titan_whole_asset.js";
import {
  castSegment,
  castBodySegment,
  isPositionBlocked,
  resolveMotion,
} from "../src/collision.js";

const GUARDS = [1, 0.98, 0.875, 0.75, 0.625, 0.5, 0.375, 0.25, 0.125, 0.02, 0];
const AXES = ["x", "y", "z"];
const hitRecord = (hit) =>
  hit
    ? { index: hit.collider.index, time: hit.time, normal: hit.normal }
    : null;
const motionRecord = (motion) => ({
  ...motion,
  contacts: motion.contacts.map(hitRecord),
});

test("Whole wrist intervals include internal extrema rather than only endpoint poses", () => {
  const stationary = TITAN_WHOLE_WRIST_PITCH * 0.43,
    b = Math.cos(stationary),
    d = Math.sin(stationary),
    maximum = titanWristCoordinateRange(2, b, d),
    minimum = titanWristCoordinateRange(2, -b, -d);
  assert.equal(maximum[1], 3);
  assert.equal(minimum[0], 1);
  assert.equal(
    maximum[0],
    Math.min(
      2 + b,
      2 +
        b * Math.cos(TITAN_WHOLE_WRIST_PITCH) +
        d * Math.sin(TITAN_WHOLE_WRIST_PITCH),
    ),
  );
  assert.deepEqual(titanWristCoordinateRange(7, 0, 0), [7, 7]);
});

test("Current whole-wrist swept index contains posed spheres and preserves exact solver outcomes", async (t) => {
  const whole = createBermudaTitanWhole(new THREE.Group(), {
      contactCache,
      position: new THREE.Vector3(-290, -586.2378161544028, -1590),
      rotation: new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        -Math.PI / 2,
      ),
    }),
    index = createBermudaTitanSweptIndex({
      asset: whole.asset,
      near: whole.near,
      skeleton: whole.skeleton,
      contactCache,
      dynamicRestContacts: whole.dynamicRestContacts,
    }),
    boxes = new Map(index.entries.map((entry) => [entry.index, entry]));
  try {
    assert.equal(index.stats.patches, 32298);
    assert.equal(index.stats.parents, 2940);
    assert.equal(index.stats.boundsScalarBytes, 32298 * 6 * 8);

    await t.test(
      "All current moving spheres remain inside the complete-arc index",
      () => {
        for (const guard of GUARDS) {
          whole.setGuard(guard);
          for (const rest of whole.dynamicRestContacts) {
            const sphere = whole.getPosedContact(rest.index),
              box = boxes.get(rest.index);
            for (const axis of AXES)
              assert.ok(
                sphere[axis] - sphere.radius >=
                  box[axis] - box.halfSize[axis] &&
                  sphere[axis] + sphere.radius <=
                    box[axis] + box.halfSize[axis],
                `Guard ${guard}, patch ${rest.index} escaped the ${axis} swept interval`,
              );
          }
        }
      },
    );

    await t.test(
      "Rays, complete bodies, recovery and query semantics match the full current sphere set",
      () => {
        let rayHits = 0,
          bodyHits = 0;
        for (const guard of GUARDS) {
          whole.setGuard(guard);
          const full = whole.dynamicRestContacts.map((rest) =>
              whole.getPosedContact(rest.index),
            ),
            query = (start, end, dimensions = {}) =>
              whole.queryDynamicContacts(start, end, {
                ...dimensions,
                segment: true,
              });
          for (const fraction of [0.1, 0.35, 0.65, 0.9]) {
            const sphere = full[Math.floor((full.length - 1) * fraction)],
              start = new THREE.Vector3(
                sphere.x + 0.06,
                sphere.y + 0.04,
                sphere.z - 0.05,
              ),
              end = new THREE.Vector3(
                sphere.x - 0.03,
                sphere.y - 0.01,
                sphere.z + 0.03,
              ),
              options = {
                radius: 3.9 / 280,
                length: 30 / 280,
                forward: new THREE.Vector3(-1, -0.1, 0.2).normalize(),
              },
              ray = castSegment(start, end, full),
              body = castBodySegment(start, end, {
                ...options,
                colliders: full,
              }),
              selected = query(start, end);
            assert.deepEqual(
              hitRecord(castSegment(start, end, selected)),
              hitRecord(ray),
            );
            assert.deepEqual(
              hitRecord(
                castBodySegment(start, end, { ...options, colliders: query }),
              ),
              hitRecord(body),
            );
            assert.equal(
              isPositionBlocked(start, { ...options, colliders: query }),
              isPositionBlocked(start, { ...options, colliders: full }),
            );
            assert.deepEqual(
              motionRecord(
                resolveMotion(start, end, { radius: 0.0007, colliders: query }),
              ),
              motionRecord(
                resolveMotion(start, end, { radius: 0.0007, colliders: full }),
              ),
            );
            rayHits += Boolean(ray);
            bodyHits += Boolean(body);
            for (let i = 1; i < selected.length; i++)
              assert.ok(selected[i - 1].index < selected[i].index);

            const at = new THREE.Vector3(sphere.x, sphere.y, sphere.z),
              zero = query(at, at),
              missingY = { x: sphere.x, z: sphere.z };
            assert.deepEqual(
              hitRecord(castSegment(at, at, zero)),
              hitRecord(castSegment(at, at, full)),
            );
            assert.ok(
              query(missingY, missingY).some(
                (entry) => entry.index === sphere.index,
              ),
            );
            const min = {
                x: sphere.x - 0.02,
                y: sphere.y - 0.02,
                z: sphere.z - 0.02,
              },
              max = {
                x: sphere.x + 0.02,
                y: sphere.y + 0.02,
                z: sphere.z + 0.02,
              },
              selectedVolume = whole.queryDynamicContacts(min, max, {
                segment: false,
              }),
              expectedVolume = full.filter((entry) =>
                AXES.every(
                  (axis) =>
                    entry[axis] + entry.radius >= min[axis] - 1e-7 &&
                    entry[axis] - entry.radius <= max[axis] + 1e-7,
                ),
              );
            assert.deepEqual(
              selectedVolume.map((entry) => entry.index),
              expectedVolume.map((entry) => entry.index),
            );
          }
        }
        assert.ok(rayHits > 0 && bodyHits > 0);
      },
    );

    await t.test(
      "Guard changes fit local candidates without rebuilding a full moving index",
      () => {
        const stats = whole.dynamicIndexStats,
          staticContact = whole.staticContacts[0];
        whole.setGuard(0.33);
        const snapshot = whole.getPosedContact(
            whole.dynamicRestContacts[16000].index,
          ),
          frozen = { ...snapshot },
          getVertexPosition = whole.near.getVertexPosition;
        whole.setGuard(0.329);
        let vertexReads = 0;
        whole.near.getVertexPosition = function (...args) {
          vertexReads++;
          return getVertexPosition.apply(this, args);
        };
        try {
          const selected = whole.queryDynamicContacts(snapshot, snapshot, {
            radius: 0.001,
          });
          assert.ok(selected.length > 0);
          assert.ok(vertexReads < contactCache.header.counts.movingFaces * 3);
          const reads = vertexReads;
          const again = whole.queryDynamicContacts(snapshot, snapshot, {
            radius: 0.001,
          });
          assert.equal(vertexReads, reads);
          assert.deepEqual(again, selected);
        } finally {
          whole.near.getVertexPosition = getVertexPosition;
        }
        assert.strictEqual(whole.dynamicIndexStats, stats);
        assert.strictEqual(whole.staticContacts[0], staticContact);
        assert.deepEqual(snapshot, frozen);
      },
    );

    await t.test(
      "Placement synchronization rebuilds placement-dependent roundoff bounds and preserves local contacts",
      () => {
        const previousStats = whole.dynamicIndexStats;
        whole.root.position.add(new THREE.Vector3(17, 31, -23));
        whole.root.rotateY(0.17);
        whole.syncPlacement();
        assert.notStrictEqual(whole.dynamicIndexStats, previousStats);
        for (const guard of [1, 0.5, 0]) {
          whole.setGuard(guard);
          const full = whole.dynamicRestContacts.map((rest) =>
              whole.getPosedContact(rest.index),
            ),
            sphere = full[16000],
            min = new THREE.Vector3(
              sphere.x - 0.03,
              sphere.y - 0.03,
              sphere.z - 0.03,
            ),
            max = new THREE.Vector3(
              sphere.x + 0.03,
              sphere.y + 0.03,
              sphere.z + 0.03,
            ),
            expected = full.filter((entry) =>
              AXES.every(
                (axis) =>
                  entry[axis] + entry.radius >= min[axis] - 1e-7 &&
                  entry[axis] - entry.radius <= max[axis] + 1e-7,
              ),
            );
          assert.deepEqual(
            whole.queryDynamicContacts(min, max).map((entry) => entry.index),
            expected.map((entry) => entry.index),
          );
        }
      },
    );
  } finally {
    index.dispose();
    whole.dispose();
  }
  assert.deepEqual(index.query({ x: 0, y: 0, z: 0 }), []);
  assert.equal(index.entries.length, 0);
  assert.deepEqual(whole.queryDynamicContacts({ x: 0, y: 0, z: 0 }), []);
  assert.equal(whole.dynamicIndexStats, null);
});
