import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalkerObservation } from "../src/amazon_stalker_observation.js";
import {
  AMAZON_STALKER as C,
  createStalkerState,
} from "../src/amazon_stalker_rules.js";
function fixture() {
  const mesh = new T.Group();
  mesh.position.set(0, 0, -40);
  const calls = { anchors: 0, bodies: 0 };
  mesh.userData.getAttackAnchors = (out) => {
    calls.anchors++;
    for (let i = 0; i < 3; i++)
      out[i].copy(mesh.position).add(new T.Vector3(i - 1, 0, -3));
    return out;
  };
  const actor = {
    id: "ipupiara_roaming",
    species: C,
    state: {
      ...createStalkerState(),
      phase: "chase",
      safe: false,
      discovered: true,
    },
    prepared: true,
    enabled: true,
    mesh,
    bodyColliders() {
      calls.bodies++;
      return [{ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }];
    },
  };
  const camera = new T.PerspectiveCamera(60, 1.5, 0.1, 500);
  camera.lookAt(0, 0, -1);
  camera.updateMatrixWorld();
  return { actor, camera, calls };
}
const base = {
  now: 0,
  regionId: "amazon",
  position: new T.Vector3(),
  forward: new T.Vector3(0, 0, -1),
  visualRange: 80,
  blocked: () => false,
};
const echo = (a) => ({
  id: "threat-" + a.id,
  ownerId: a.id,
  kind: C.kind,
  unkillable: true,
  position: { ...a.mesh.position },
});
test("unobserved actor and its private lastSeen player coordinate never create player knowledge", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  f.actor.state.lastSeen = new T.Vector3(99, 88, 77);
  for (let i = 0; i < 10; i++)
    assert.equal(m.update({ ...base, now: i, stalker: f.actor }), null);
  assert.equal(m.snapshot, null);
});
test("sonar uses actual contact point then freezes both point and time after loss despite actor and lastSeen moving", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  let s = m.update({
    ...base,
    now: 2,
    stalker: { actors: [f.actor] },
    sonarActive: true,
    contacts: [echo(f.actor)],
  });
  assert.equal(s.source, "sonar");
  assert.equal(s.live, true);
  assert.equal(s.observedAt, 2);
  assert.equal(s.position.z, -40);
  f.actor.mesh.position.set(50, 30, -90);
  f.actor.state.lastSeen = new T.Vector3(80, 50, 90);
  s = m.update({ ...base, now: 6, stalker: f.actor });
  assert.equal(s.source, "last_known");
  assert.equal(s.live, false);
  assert.equal(s.age, 4);
  assert.equal(s.observedAt, 2);
  assert.deepEqual(s.position, { x: 0, y: 0, z: -40 });
  assert.equal(m.snapshot, s);
});
test("pursuit bearing requires explicit current feedback and stops immediately on concealment or signal loss", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  assert.equal(m.update({ ...base, stalker: f.actor }), null);
  let s = m.update({ ...base, now: 1, stalker: f.actor, pursuitSignal: true });
  assert.equal(s.source, "pursuit");
  assert.equal(s.direction, "前方");
  f.actor.mesh.position.set(30, 20, 0);
  s = m.update({ ...base, now: 2, stalker: f.actor, pursuitSignal: true });
  assert.equal(s.direction, "右侧");
  assert.equal(s.elevation, "上方");
  assert.equal(s.observedAt, 2);
  f.actor.state.concealed = true;
  f.actor.mesh.position.set(-90, -60, -90);
  s = m.update({ ...base, now: 3, stalker: f.actor, pursuitSignal: true });
  assert.equal(s.live, false);
  assert.deepEqual(s.position, { x: 30, y: 20, z: 0 });
  assert.equal(s.observedAt, 2);
  f.actor.state.concealed = false;
  s = m.update({ ...base, now: 4, stalker: f.actor });
  assert.equal(s.live, false);
  assert.deepEqual(s.position, { x: 30, y: 20, z: 0 });
});
test("visual observation requires actual projected anatomical anchor, range and world clearance", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  let blockedCalls = 0;
  assert.equal(
    m.update({
      ...base,
      stalker: f.actor,
      camera: f.camera,
      blocked: () => {
        blockedCalls++;
        return true;
      },
    }),
    null,
  );
  assert.ok(blockedCalls > 0);
  let s = m.update({ ...base, now: 0.3, stalker: f.actor, camera: f.camera });
  assert.equal(s.source, "visual");
  assert.equal(s.position.z, -43);
  const frozen = { ...s.position };
  f.camera.rotation.y = Math.PI;
  f.camera.updateMatrixWorld();
  f.actor.mesh.position.set(5, 0, -60);
  s = m.update({ ...base, now: 0.6, stalker: f.actor, camera: f.camera });
  assert.equal(s.live, false);
  assert.deepEqual(s.position, frozen);
  assert.equal(s.observedAt, 0.3);
  m.reset();
  f.camera.rotation.y = 0;
  f.camera.updateMatrixWorld();
  assert.equal(
    m.update({ ...base, stalker: f.actor, camera: f.camera, visualRange: 10 }),
    null,
  );
});
test("visual geometry queries remain bounded to4Hz and do not run during paused sampling", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  for (let i = 0; i <= 60; i++)
    m.update({ ...base, now: i / 60, stalker: f.actor, camera: f.camera });
  assert.ok(f.calls.anchors <= 5 && f.calls.bodies <= 5);
  const frozen = structuredClone(m.snapshot),
    checks = f.calls.anchors;
  for (let i = 0; i < 60; i++)
    assert.deepEqual(
      m.update({
        ...base,
        now: 20,
        stalker: f.actor,
        camera: f.camera,
        sampling: false,
      }),
      frozen,
    );
  assert.equal(f.calls.anchors, checks);
});
test("reset, terminal round, region change, disposal and rewound game clock clear all remembered knowledge", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  const observe = () =>
    m.update({ ...base, now: 4, stalker: f.actor, pursuitSignal: true });
  observe();
  m.reset();
  assert.equal(m.snapshot, null);
  observe();
  assert.equal(
    m.update({ ...base, now: 5, stalker: f.actor, regionId: "mariana" }),
    null,
  );
  observe();
  assert.equal(
    m.update({ ...base, now: 5, stalker: f.actor, roundActive: false }),
    null,
  );
  observe();
  assert.equal(m.update({ ...base, now: 0, stalker: f.actor }), null);
  observe();
  f.actor.enabled = false;
  assert.equal(m.update({ ...base, now: 5, stalker: f.actor }), null);
  f.actor.enabled = true;
  observe();
  m.dispose();
  assert.equal(m.snapshot, null);
});
test("sonar samples from another owner are rejected and observed directions follow player facing, not hidden actor heading", () => {
  const m = createAmazonStalkerObservation(),
    f = fixture();
  const other = { ...echo(f.actor), id: "other", ownerId: "other" };
  assert.equal(
    m.update({
      ...base,
      stalker: f.actor,
      sonarActive: true,
      contacts: [other],
    }),
    null,
  );
  const s = m.update({
    ...base,
    now: 1,
    stalker: f.actor,
    sonarActive: true,
    contacts: [echo(f.actor)],
    forward: new T.Vector3(1, 0, 0),
  });
  assert.equal(s.direction, "左侧");
  assert.equal(s.elevation, "同层");
  assert.equal(s.distance, 40);
});
