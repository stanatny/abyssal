import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import {
  EUROPA_CAPSULE_SCALE,
  EUROPA_ESCORT_BODY,
} from "../src/europa_rescue_config.js";
import {
  bodyOffsets,
  castBodySegment,
  isPositionBlocked,
} from "../src/collision.js";

const ocean = createEuropaOcean(new THREE.Group()),
  art = ocean.rescue.art;
test.after(() => ocean.dispose());

test("The complete accepted HF capsule and three fitted occupants scale together inside the real collision body", () => {
  assert.deepEqual(art.capsuleBody, EUROPA_ESCORT_BODY);
  assert.deepEqual(
    art.capsuleGroup.scale.toArray(),
    Array(3).fill(EUROPA_CAPSULE_SCALE),
  );
  assert.equal(art.crew.length, 3);
  art.update(
    { phase: "escort", integrity: 100, clock: 0, remaining: 120 },
    {
      time: 0,
      dt: 0,
      active: false,
      capsulePosition: new THREE.Vector3(),
      capsuleQuaternion: new THREE.Quaternion(),
    },
  );
  art.root.updateMatrixWorld(true);
  const p = new THREE.Vector3(),
    bounds = new THREE.Box3(),
    offsets = bodyOffsets({
      ...EUROPA_ESCORT_BODY,
      forward: { x: 0, y: 0, z: -1 },
    });
  let vertices = 0;
  art.capsuleGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    for (let node = mesh; node && node !== art.capsuleGroup; node = node.parent)
      if (node.userData.visualOnly) return;
    mesh.skeleton?.update();
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      bounds.expandByPoint(p);
      vertices++;
      assert.ok(
        offsets.some(
          (offset) =>
            p.distanceToSquared(offset) <=
            EUROPA_ESCORT_BODY.radius ** 2 + 1e-4,
        ),
        `visible surface escapes full collision body: ${mesh.name}`,
      );
    }
  });
  assert.ok(vertices > 60000);
  const size = bounds.getSize(new THREE.Vector3());
  assert.ok(
    size.x > 5.4 && size.y > 4.8 && size.z > 8.9,
    `whole-art enlargement is too small: ${size.toArray()}`,
  );
  assert.ok(size.z < 9.1, "raw HF hull proportions remain intact");
});

test("The enlarged body clears every authored departure/follow segment and bounded actual 3D turn", () => {
  assert.ok(art.departureRoute.length >= 10);
  assert.ok(art.departureRoute.at(-1).distanceTo(art.sites.rally) < 1e-8);
  assert.ok(art.departureRoute[0].distanceTo(art.sites.capsuleDock) < 1e-8);
  const colliders = ocean.colliders;
  for (let i = 1; i < art.route.length; i++) {
    const from = art.route[i - 1],
      to = art.route[i],
      forward = to.clone().sub(from).normalize();
    assert.equal(
      castBodySegment(from, to, { ...EUROPA_ESCORT_BODY, forward, colliders }),
      null,
      `full-volume segment ${i}`,
    );
  }
  for (let i = 0; i < art.route.length - 1; i++) {
    const incoming = i
        ? art.route[i]
            .clone()
            .sub(art.route[i - 1])
            .normalize()
        : art.dockForward.clone(),
      outgoing = art.route[i + 1].clone().sub(art.route[i]).normalize(),
      rotation = new THREE.Quaternion().setFromUnitVectors(incoming, outgoing),
      steps = Math.max(1, Math.ceil(incoming.angleTo(outgoing) / 0.04));
    for (let n = 0; n <= steps; n++) {
      const forward = incoming
        .clone()
        .applyQuaternion(new THREE.Quaternion().slerp(rotation, n / steps));
      assert.equal(
        isPositionBlocked(art.route[i], {
          ...EUROPA_ESCORT_BODY,
          forward,
          colliders,
        }),
        false,
        `actual turn ${i}/${n}`,
      );
    }
  }
});

test("The enlarged berth touches the actual HF hull and actual ship deck, then retracts before departure", () => {
  art.reset();
  const cradle = art.root.getObjectByName("crew_pressure_berth_and_release"),
    contacts = cradle.userData.hullContacts,
    deckUp = new THREE.Vector3(0, 1, 0).applyQuaternion(art.dockQuaternion),
    ray = new THREE.Raycaster();
  assert.equal(
    contacts.filter((contact) => contact.kind === "bottom").length,
    4,
  );
  assert.equal(contacts.filter((contact) => contact.kind === "side").length, 6);
  art.root.updateMatrixWorld(true);
  for (const foot of cradle.userData.deckFeet) {
    const world = cradle.localToWorld(foot.clone()),
      local = ocean.researchWreck.root.worldToLocal(world.clone());
    assert.ok(Math.abs(local.y - 0.625) < 1e-8);
    assert.ok(
      castBodySegment(
        world.clone().addScaledVector(deckUp, 0.04),
        world.clone().addScaledVector(deckUp, -0.04),
        { colliders: ocean.researchWreck.colliders },
      ),
    );
  }
  const p = new THREE.Vector3();
  let restingVertices = 0;
  cradle.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      p.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(
        mesh.matrixWorld,
      );
      const local = ocean.researchWreck.root.worldToLocal(p.clone());
      assert.ok(
        local.y >= 0.625 - 1e-6,
        "fitted berth must not sink into existing floor",
      );
      if (Math.abs(local.y - 0.625) < 1e-6) restingVertices++;
    }
  });
  assert.ok(
    restingVertices >= 40,
    "actual manufactured foot surfaces rest on the existing floor",
  );
  for (const contact of contacts) {
    const world = cradle.localToWorld(contact.point.clone()),
      normal = contact.normal.clone().applyQuaternion(art.dockQuaternion);
    ray.set(world.clone().addScaledVector(normal, -0.04), normal);
    ray.far = 0.08;
    const hits = ray.intersectObject(cradle, true);
    assert.ok(
      hits.some((hit) => hit.point.distanceTo(world) < 0.008),
      `actual ${contact.kind} bearing must touch the real hull surface`,
    );
  }
  for (const progress of [0, 0.5, 1]) {
    art.update(
      { phase: "escort", integrity: 100, remaining: 100 },
      { releaseProgress: progress, dt: 0 },
    );
    assert.equal(art.root.userData.releaseClear, progress === 1);
    assert.equal(art.root.userData.releaseProgress, progress);
  }
  art.root.updateMatrixWorld(true);
  for (const contact of contacts.filter((entry) => entry.kind === "side")) {
    const world = cradle.localToWorld(contact.point.clone()),
      normal = contact.normal.clone().applyQuaternion(art.dockQuaternion);
    ray.set(world.clone().addScaledVector(normal, -0.04), normal);
    ray.far = 0.25;
    assert.equal(
      ray.intersectObject(cradle, true).length,
      0,
      "all six actual clamp pads clear the capsule before translation",
    );
  }
});

test("Enlarged lamp and propulsion emissions remain on their actual capsule ports without extending beam range", () => {
  art.update(
    { phase: "escort", integrity: 100, clock: 1, remaining: 100 },
    {
      time: 1,
      dt: 1 / 60,
      active: true,
      motion: { speed: 5, thrust: 0.8 },
      capsulePosition: art.sites.rally.clone(),
      capsuleQuaternion: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0.23, -0.8, 0.1),
      ),
    },
  );
  art.root.updateMatrixWorld(true);
  const headlamps = art.capsuleGroup.userData.headlamps;
  for (let i = 0; i < 2; i++) {
    const expected = art.capsuleGroup.localToWorld(
        new THREE.Vector3(...headlamps[i]),
      ),
      actual = art.feedback.beams[i].getWorldPosition(new THREE.Vector3());
    assert.ok(expected.distanceTo(actual) < 1e-8);
    assert.ok(art.feedback.snapshot().beamLengths[i] <= 36);
  }
  for (const [index, sign] of [-1, 1].entries()) {
    const expected = art.capsuleGroup.localToWorld(
        new THREE.Vector3(sign * 1.34, 0.43, 2.56),
      ),
      actual = art.feedback.jets[index].getWorldPosition(new THREE.Vector3());
    assert.ok(expected.distanceTo(actual) < 1e-8);
  }
  assert.equal(art.feedback.bubbles.geometry.attributes.position.count, 24);
  assert.equal(art.feedback.bubbles.material.size, 0.11 * EUROPA_CAPSULE_SCALE);
  assert.equal(
    art.feedback.root.children.filter((node) => node.isLight).length,
    1,
  );
  assert.equal(art.feedback.lamp.castShadow, false);
  assert.ok(art.rallyMarker);
  for (const foot of art.rallyMarker.userData.groundSupports)
    assert.ok(Math.abs(foot.y - ocean.heightAt(foot.x, foot.z)) < 1e-8);
});
