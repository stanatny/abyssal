import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  europaRescueCapsuleColliders,
  resolveEuropaRescueOrdinaryContact,
} from "../src/europa_rescue_contacts.js";
import { createCreature } from "../src/creatures.js";
import { updateOrdinaryBody } from "../src/ordinary_body.js";
import {
  resolveMotion,
  isPositionBlocked,
  castBodySegment,
} from "../src/collision.js";
import { EUROPA_ESCORT_BODY } from "../src/europa_rescue_config.js";

const point = (x, y = -100, z = -500) => new THREE.Vector3(x, y, z);
const forward = new THREE.Vector3(1, 0, 0);
// 真实 HF 躯干取样表明：此距离旧姿态与完整放大舱体分离，转身后碰撞且嘴部仍可达。
const POSE_REJECTION_HUNTER_X = -16.5;
const capsule = (position = point(0), previous = position) => ({
  position,
  previous: previous.clone(),
  forward,
  ...EUROPA_ESCORT_BODY,
});
function hunter() {
  const mesh = createCreature("void_siphon", 32, 17);
  assert.equal(mesh.userData.artRevision, "trellis_europa_hunters_20261026");
  assert.ok(mesh.userData.hfRig.mesh.isSkinnedMesh);
  assert.ok(mesh.userData.hfRig.mesh.geometry.attributes.position.count > 6000);
  assert.ok(mesh.userData.ordinaryBody.sections.length > 0);
  assert.ok(
    mesh.userData.ordinaryBody.sections.every(
      (section) => section.skin === mesh.userData.hfRig.mesh,
    ),
    "ordinary contacts must sample the actual decoded HF skin",
  );
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), forward);
  const entity = {
    mesh,
    species: { kind: "void_siphon", length: 32 },
    hiddenFor: 0,
    cooldown: 999,
  };
  return { entity, dispose: () => mesh.userData.disposeLocalMotion?.() };
}

test("actual posed ordinary core stops before stationary sealed capsule even during bite cooldown", () => {
  const { entity, dispose } = hunter();
  try {
    const before = point(-80);
    entity.mesh.position.copy(point(80));
    const result = resolveEuropaRescueOrdinaryContact(
      entity,
      before,
      capsule(),
    );
    assert.equal(result.blocked, true);
    assert.equal(result.requiresCapsuleStop, false);
    assert.ok(result.position.x > -80 && result.position.x < 0);
    assert.equal(
      entity.mesh.position.x,
      80,
      "helper must not mutate actor before caller validates world",
    );
    entity.mesh.position.copy(result.position);
    assert.equal(
      isPositionBlocked(point(0), {
        ...EUROPA_ESCORT_BODY,
        forward,
        colliders: updateOrdinaryBody(entity.mesh),
      }),
      false,
    );
    assert.equal(
      entity.cooldown,
      999,
      "physical contact cannot consume or reset combat cooldown",
    );
  } finally {
    dispose();
  }
});

test("relative moving capsule contact stops at real contact, never at the old target or final-overlap only", () => {
  const { entity, dispose } = hunter();
  try {
    const before = point(-80);
    entity.mesh.position.copy(point(80));
    const result = resolveEuropaRescueOrdinaryContact(
      entity,
      before,
      capsule(point(-10), point(10)),
    );
    assert.equal(result.blocked, true);
    assert.equal(result.requiresCapsuleStop, false);
    entity.mesh.position.copy(result.position);
    assert.equal(
      isPositionBlocked(point(-10), {
        ...EUROPA_ESCORT_BODY,
        forward,
        colliders: updateOrdinaryBody(entity.mesh),
      }),
      false,
    );
    assert.ok(result.position.distanceTo(before) <= 160);
  } finally {
    dispose();
  }
});

test("capsule cannot push a stationary NPC or repair deep overlap by teleporting it", () => {
  const { entity, dispose } = hunter();
  try {
    entity.mesh.position.copy(point(0));
    const moving = resolveEuropaRescueOrdinaryContact(
      entity,
      point(0),
      capsule(point(80), point(-80)),
    );
    assert.equal(moving.blocked, true);
    assert.equal(moving.requiresCapsuleStop, true);
    assert.ok(moving.position.equals(point(0)));
    const overlapping = resolveEuropaRescueOrdinaryContact(
      entity,
      point(0),
      capsule(),
    );
    assert.equal(overlapping.initialOverlap, true);
    assert.equal(overlapping.requiresCapsuleStop, true);
    assert.ok(overlapping.position.equals(point(0)));
  } finally {
    dispose();
  }
});

test("returned correction stays provisional until the caller's actual world validation accepts it", () => {
  const { entity, dispose } = hunter();
  try {
    const before = point(-80);
    entity.mesh.position.copy(point(80));
    const result = resolveEuropaRescueOrdinaryContact(
      entity,
      before,
      capsule(),
      { validatePosition: () => false },
    );
    assert.equal(result.blocked, true);
    assert.equal(result.worldRejected, true);
    assert.ok(result.position.equals(before));
  } finally {
    dispose();
  }
});

test("fixed multi-sphere capsule hull blocks high-speed full player bodies and persists after delivery", () => {
  const pod = capsule();
  for (const phase of [
    "idle",
    "defend",
    "boarding",
    "escort",
    "rescued",
    "failed",
  ]) {
    const colliders = europaRescueCapsuleColliders(pod, {
      phase,
      includeDocked: true,
    });
    assert.ok(colliders.length >= 1 && colliders.length <= 13);
    const result = resolveMotion(point(-80), point(80), {
      colliders,
      radius: 3.9,
      length: 30,
      forward,
    });
    assert.ok(result.blocked, phase);
    assert.ok(result.position.x < 0, phase);
  }
  assert.deepEqual(europaRescueCapsuleColliders(pod, { phase: "rescued" }), []);
  assert.deepEqual(
    europaRescueCapsuleColliders(pod, { phase: "reset", includeDocked: true }),
    [],
  );
  assert.deepEqual(
    europaRescueCapsuleColliders(
      { ...pod, enabled: false },
      { phase: "escort" },
    ),
    [],
  );
});

test("retired, disabled, small or distant ordinary bodies never receive a capsule correction", () => {
  const { entity, dispose } = hunter();
  try {
    entity.mesh.position.copy(point(80));
    for (const override of [
      { hiddenFor: 1 },
      { disabled: true },
      { enabled: false },
      { species: { length: 2 } },
    ]) {
      assert.equal(
        resolveEuropaRescueOrdinaryContact(
          { ...entity, ...override },
          point(-80),
          capsule(),
        ).blocked,
        false,
      );
    }
    assert.equal(
      resolveEuropaRescueOrdinaryContact(
        entity,
        point(-80, -100, -800),
        capsule(),
      ).blocked,
      false,
    );
  } finally {
    dispose();
  }
});

test("actual Void Siphon mouth reaches the sealed hull before core contact at60Hz without widening or tunnelling", async () => {
  const { europaEscortBiteContact } = await import(
    "../src/europa_rescue_escort.js"
  );
  for (const podForward of [
    forward,
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, 1, 0),
  ]) {
    const { entity, dispose } = hunter();
    try {
      const mesh = entity.mesh;
      mesh.position.copy(point(-80));
      const pod = { ...capsule(), forward: podForward };
      const currentForward = new THREE.Vector3(),
        previousForward = new THREE.Vector3();
      let firstBite = null,
        firstCoreStop = null;
      for (let frame = 0; frame < 300; frame++) {
        const previous = mesh.position.clone();
        if (mesh.userData.getPredatorForward)
          mesh.userData.getPredatorForward(previousForward);
        else previousForward.set(0, 0, -1).applyQuaternion(mesh.quaternion);
        mesh.position.x += 0.5;
        mesh.userData.animate(frame / 60, 4, {
          dt: 1 / 60,
          travelSpeed: 30,
          cruiseSpeed: 25,
        });
        mesh.updateMatrixWorld(true);
        if (mesh.userData.getPredatorForward)
          mesh.userData.getPredatorForward(currentForward);
        else currentForward.set(0, 0, -1).applyQuaternion(mesh.quaternion);
        const bite = europaEscortBiteContact({
          previousPredator: previous,
          predator: mesh.position,
          previousPredatorForward: previousForward,
          predatorForward: currentForward,
          predatorLength: 32,
          capsule: pod,
        });
        if (bite && firstBite === null) firstBite = frame;
        const contact = resolveEuropaRescueOrdinaryContact(
          entity,
          previous,
          pod,
        );
        if (contact.blocked) {
          if (firstCoreStop === null) firstCoreStop = frame;
          assert.equal(contact.initialOverlap, false);
          assert.equal(contact.requiresCapsuleStop, false);
          mesh.position.copy(contact.position);
        }
        assert.ok(mesh.position.distanceTo(previous) <= 0.500001);
        assert.equal(
          isPositionBlocked(pod.position, {
            ...EUROPA_ESCORT_BODY,
            forward: podForward,
            colliders: updateOrdinaryBody(mesh),
          }),
          false,
        );
      }
      assert.notEqual(
        firstBite,
        null,
        "the real0.36-length mouth must remain able to bite",
      );
      assert.notEqual(firstCoreStop, null, "the real solid core must stop");
      assert.ok(
        firstBite <= firstCoreStop,
        `bite${firstBite} must be reachable before core stop${firstCoreStop}`,
      );
    } finally {
      dispose();
    }
  }
});

test("near-pair guard restores exact old animated NPC pose while a clear moving-away capsule continues", async () => {
  const { createEuropaRescueContactGuard } = await import(
    "../src/europa_rescue_contacts.js"
  );
  const { europaEscortBiteContact } = await import(
    "../src/europa_rescue_escort.js"
  );
  const { entity, dispose } = hunter();
  try {
    const mesh = entity.mesh;
    mesh.position.copy(point(POSE_REJECTION_HUNTER_X));
    mesh.userData.animate(1.2, 4, {
      dt: 1 / 60,
      travelSpeed: 30,
      cruiseSpeed: 25,
    });
    const pod = capsule(point(0.5), point(0));
    const options = () => ({
      ...EUROPA_ESCORT_BODY,
      forward,
      colliders: updateOrdinaryBody(mesh),
    });
    assert.equal(isPositionBlocked(pod.position, options()), false);
    assert.equal(isPositionBlocked(pod.previous, options()), false);
    assert.equal(castBodySegment(pod.previous, pod.position, options()), null);
    const expected = [];
    mesh.traverse((node) =>
      expected.push({
        node,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        scale: node.scale.clone(),
        matrix: node.matrix.clone(),
        morph: node.morphTargetInfluences?.slice(),
      }),
    );
    const guard = createEuropaRescueContactGuard();
    assert.ok(guard.begin(entity, pod));
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(-1, 0, 0),
    );
    mesh.userData.animate(2.8, 4, {
      dt: 1 / 60,
      travelSpeed: 30,
      cruiseSpeed: 25,
    });
    assert.equal(
      isPositionBlocked(pod.position, options()),
      true,
      "the new actual tail/body pose must reproduce a collision",
    );
    const result = guard.resolve(entity, pod);
    assert.equal(result.blocked, true);
    assert.equal(result.poseRestored, true);
    assert.equal(result.requiresCapsuleStop, false);
    for (const p of expected) {
      assert.ok(p.node.position.equals(p.position), p.node.name);
      assert.ok(p.node.quaternion.equals(p.quaternion), p.node.name);
      assert.ok(p.node.scale.equals(p.scale), p.node.name);
      assert.ok(p.node.matrix.equals(p.matrix), p.node.name);
      assert.deepEqual(p.node.morphTargetInfluences, p.morph, p.node.name);
    }
    assert.equal(isPositionBlocked(pod.position, options()), false);
    assert.ok(
      pod.position.equals(point(0.5)),
      "the already clear capsule must keep its real movement",
    );
    const bite = europaEscortBiteContact({
      previousPredator: mesh.position,
      predator: mesh.position,
      predatorForward: forward,
      predatorLength: 32,
      capsule: pod,
    });
    assert.equal(
      bite?.kind,
      "capsule",
      "holding the solid pose must not disable real reachable mouth contact",
    );
    guard.reset();
    assert.equal(guard.trackedCount, 0);
  } finally {
    dispose();
  }
});

test("near-pair guard rolls back capsule only when its sweep also hits the restored old physical NPC", async () => {
  const { createEuropaRescueContactGuard } = await import(
    "../src/europa_rescue_contacts.js"
  );
  const { entity, dispose } = hunter();
  try {
    entity.mesh.position.copy(point(0));
    const pod = capsule(point(80), point(-80));
    const guard = createEuropaRescueContactGuard();
    assert.ok(guard.begin(entity, pod));
    const result = guard.resolve(entity, pod);
    assert.equal(result.blocked, true);
    assert.equal(result.poseRestored, true);
    assert.equal(result.requiresCapsuleStop, true);
    assert.ok(
      entity.mesh.position.equals(point(0)),
      "stationary NPC is never pushed or teleported",
    );
    guard.release(entity);
    assert.equal(guard.trackedCount, 0);
  } finally {
    dispose();
  }
});

test("near-pair pose records stay bounded and are released on retirement, leaving range and reset", async () => {
  const { createEuropaRescueContactGuard } = await import(
    "../src/europa_rescue_contacts.js"
  );
  const { entity, dispose } = hunter();
  try {
    entity.mesh.position.copy(point(-30));
    const guard = createEuropaRescueContactGuard({ maxTracked: 2 });
    for (let i = 0; i < 8; i++) guard.begin({ ...entity }, capsule());
    assert.ok(guard.trackedCount <= 2);
    guard.reset();
    guard.begin(entity, capsule());
    assert.equal(guard.trackedCount, 1);
    entity.hiddenFor = 2;
    guard.begin(entity, capsule());
    assert.equal(guard.trackedCount, 0);
    entity.hiddenFor = 0;
    guard.begin(entity, capsule());
    entity.mesh.position.copy(point(-1000));
    guard.begin(entity, capsule());
    assert.equal(guard.trackedCount, 0);
  } finally {
    dispose();
  }
});

test("rejected turning poses cannot freeze a moving-away pod; the NPC resumes posing after physical clearance", async () => {
  const { createEuropaRescueContactGuard } = await import(
    "../src/europa_rescue_contacts.js"
  );
  const { entity, dispose } = hunter();
  try {
    entity.mesh.position.copy(point(POSE_REJECTION_HUNTER_X));
    const guard = createEuropaRescueContactGuard(),
      pod = capsule();
    let restored = 0,
      clear = 0,
      resumedAfterRestore = false,
      lastRestored = false;
    for (let frame = 0; frame < 240; frame++) {
      pod.previous.copy(pod.position);
      pod.position.x += 0.1;
      assert.notEqual(pod.previous, pod.position);
      assert.ok(Math.abs(pod.position.distanceTo(pod.previous) - 0.1) < 1e-8);
      guard.begin(entity, pod);
      entity.mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, -1),
        new THREE.Vector3(-1, 0, 0),
      );
      entity.mesh.userData.animate(frame / 60, 4, {
        dt: 1 / 60,
        travelSpeed: 25,
        cruiseSpeed: 25,
      });
      const result = guard.resolve(entity, pod);
      if (result.poseRestored) restored++;
      else {
        clear++;
        if (restored > 0) resumedAfterRestore = true;
      }
      lastRestored = result.poseRestored;
      assert.equal(
        result.requiresCapsuleStop,
        false,
        `frame${frame} must keep the already clear retreat`,
      );
      assert.equal(
        isPositionBlocked(pod.position, {
          ...EUROPA_ESCORT_BODY,
          forward,
          colliders: updateOrdinaryBody(entity.mesh),
        }),
        false,
      );
      assert.equal(
        castBodySegment(pod.previous, pod.position, {
          ...EUROPA_ESCORT_BODY,
          forward,
          colliders: updateOrdinaryBody(entity.mesh),
        }),
        null,
        `frame${frame} retains the complete clear physical sweep`,
      );
    }
    assert.ok(restored > 0, "close turning poses must actually be rejected");
    assert.ok(
      clear > 0,
      "NPC pose must be released once the pod is safely farther away",
    );
    assert.equal(resumedAfterRestore, true);
    assert.equal(
      lastRestored,
      false,
      "the final distant NPC can pose normally",
    );
    assert.ok(Math.abs(pod.position.x - 24) < 1e-8);
  } finally {
    dispose();
  }
});
