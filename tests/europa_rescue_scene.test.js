import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import {
  bodyOffsets,
  bodyRadius,
  castBodySegment,
  isPositionBlocked,
} from "../src/collision.js";
import { createArticulatedHuman } from "../src/human_models.js";
import {
  createRescueHardware,
  createEuropaCrewCapsule,
} from "../src/europa_rescue_capsule.js";
import { createEuropaRescueScene } from "../src/europa_rescue_scene.js";

const ocean = createEuropaOcean(new THREE.Group());
const scene = createEuropaRescueScene(ocean);
test.after(() => {
  scene.dispose();
  ocean.dispose();
});

test("Rescue sites follow the real sloped wreck transform and preserve existing world contacts", () => {
  const boarding = ocean.researchWreck.root.localToWorld(
    new THREE.Vector3(-10, 8, 14.4),
  );
  assert.ok(boarding.distanceTo(scene.sites.boarding) < 1e-8);
  assert.ok(scene.sites.capsuleDock.distanceTo(scene.sites.boarding) > 25);
  for (const key of ["refuge", "rendezvous"]) {
    const p = scene.sites[key];
    assert.ok(Math.abs(p.y - ocean.heightAt(p.x, p.z) - 18) < 1e-6);
  }
  assert.notEqual(scene.colliders, ocean.colliders);
  const capture = scene.sites.boarding
    .clone()
    .add(new THREE.Vector3(-25 * 0.36, 0, 0));
  assert.ok(capture.distanceTo(scene.sites.releaseConsole) <= 6);
  assert.equal(
    castBodySegment(capture, scene.sites.releaseConsole, {
      colliders: [...ocean.colliders, ...scene.colliders],
      radius: 0.1,
    }),
    null,
  );
  for (const collider of scene.colliders) {
    const values =
      collider.type === "capsule"
        ? [...collider.a.toArray(), ...collider.b.toArray(), collider.radius]
        : [
            collider.x,
            collider.y,
            collider.z,
            ...Object.values(collider.halfSize),
          ];
    assert.ok(values.every(Number.isFinite));
  }
  for (const name of [
    "one_use_crew_repair_refuge",
    "protected_crew_rescue_rendezvous",
  ])
    for (const support of scene.root.getObjectByName(name).userData
      .groundSupports) {
      assert.ok(
        Math.abs(support.y - ocean.heightAt(support.x, support.z)) < 1e-8,
      );
    }
  assert.ok(scene.capsuleGroup.parent === scene.root);
});

test("Authored escape route admits the whole capsule and the independent adult approach", () => {
  for (const [route, length, radius] of [
    [scene.route, 8, 2.4],
    [scene.adultRoute, 32, bodyRadius(32)],
  ]) {
    for (let i = 1; i < route.length; i++) {
      const forward = route[i]
        .clone()
        .sub(route[i - 1])
        .normalize();
      assert.equal(
        castBodySegment(route[i - 1], route[i], {
          colliders: [...ocean.colliders, ...scene.colliders],
          length,
          radius,
          forward,
        }),
        null,
        `route ${length} leg ${i}`,
      );
    }
    for (const p of route)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        assert.equal(
          isPositionBlocked(p, {
            colliders: [...ocean.colliders, ...scene.colliders],
            length,
            radius,
            forward: new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)),
          }),
          false,
          `route ${length} turn ${i}`,
        );
      }
  }
});

// 仅用于测试：把真实舱壳/玻璃三角面按 XZ 分桶，独立求当前点的上下表面，不假定旧椭球。
function surfaceHeightSampler(mesh, root) {
  const matrix = new THREE.Matrix4()
      .copy(root.matrixWorld)
      .invert()
      .multiply(mesh.matrixWorld),
    g = mesh.geometry;
  const v = [],
    a = new THREE.Vector3();
  for (let i = 0; i < g.attributes.position.count; i++)
    v.push(
      a
        .fromBufferAttribute(g.attributes.position, i)
        .applyMatrix4(matrix)
        .clone(),
    );
  const bins = new Map(),
    cell = 0.16,
    index = g.index;
  for (let i = 0; i < (index?.count || v.length); i += 3) {
    const p = [0, 1, 2].map((k) => v[index ? index.getX(i + k) : i + k]),
      [a, b, c] = p;
    const den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(den) < 1e-12) continue;
    const triangle = { p, den };
    for (
      let x = Math.floor(Math.min(...p.map((p) => p.x)) / cell);
      x <= Math.floor(Math.max(...p.map((p) => p.x)) / cell);
      x++
    )
      for (
        let z = Math.floor(Math.min(...p.map((p) => p.z)) / cell);
        z <= Math.floor(Math.max(...p.map((p) => p.z)) / cell);
        z++
      ) {
        const key = x + ":" + z;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(triangle);
      }
  }
  return (x, z) => {
    let height = -Infinity;
    for (const {
      p: [a, b, c],
      den,
    } of bins.get(Math.floor(x / cell) + ":" + Math.floor(z / cell)) || []) {
      const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den,
        w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den,
        t = 1 - u - w;
      if (Math.min(u, w, t) >= -1e-6)
        height = Math.max(height, u * a.y + w * b.y + t * c.y);
    }
    return height;
  };
}

test("All three new pressure-suit crew remain inside the actual sealed cabin through breathing", () => {
  assert.equal(scene.crew.length, 3);
  assert.equal(
    new Set(scene.crew.map((c) => c.userData.poseBones.pelvis)).size,
    3,
  );
  scene.root.updateMatrixWorld(true);
  const floor = surfaceHeightSampler(
    scene.capsuleGroup.getObjectByName("trellis_complete_hollow_rescue_hull"),
    scene.capsuleGroup,
  );
  const roof = surfaceHeightSampler(
    scene.capsuleGroup.getObjectByName("single_sealed_canopy"),
    scene.capsuleGroup,
  );
  const p = new THREE.Vector3();
  for (const time of [0, 1.2, 2.4, 4.8]) {
    scene.update(
      {
        phase: "escort",
        integrity: 100,
        clock: time,
        remaining: 120,
        hitProtectionRemaining: 0,
      },
      {
        time,
        capsulePosition: new THREE.Vector3(),
        capsuleQuaternion: new THREE.Quaternion(),
      },
    );
    scene.root.updateMatrixWorld(true);
    for (const crew of scene.crew) {
      assert.equal(crew.userData.artRevision, "trellis_europa_rescue_20261128");
      crew.traverse((mesh) => {
        if (!mesh.isSkinnedMesh) return;
        mesh.skeleton.update();
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
          scene.capsuleGroup.worldToLocal(p);
          const lower = floor(p.x, p.z),
            upper = roof(p.x, p.z);
          assert.ok(
            Number.isFinite(lower) && Number.isFinite(upper),
            `crew outside sealed opening: ${p.toArray()}`,
          );
          assert.ok(
            p.y >= lower - 1e-3,
            `crew penetrates actual hull floor: ${p.toArray()} vs ${lower}`,
          );
          assert.ok(
            p.y <= upper - 0.01,
            `crew penetrates actual canopy: ${p.toArray()} vs ${upper}`,
          );
          assert.ok(
            bodyOffsets({
              length: 8,
              radius: 2.4,
              forward: { x: 0, y: 0, z: -1 },
            }).some((o) => p.distanceToSquared(o) <= 2.4 ** 2),
            `crew escapes unchanged contact: ${p.toArray()}`,
          );
        }
      });
    }
  }
});

test("Actual capsule surfaces stay inside the full moving-body collision envelope", () => {
  scene.root.updateMatrixWorld(true);
  const offsets = bodyOffsets({
    ...scene.capsuleBody,
    forward: { x: 0, y: 0, z: -1 },
  });
  const p = new THREE.Vector3();
  scene.capsuleGroup.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      p.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(
        mesh.matrixWorld,
      );
      scene.capsuleGroup.worldToLocal(p);
      assert.ok(
        offsets.some(
          (o) => p.distanceToSquared(o) <= scene.capsuleBody.radius ** 2 + 1e-4,
        ),
        `surface escapes contact: ${mesh.name} ${p.toArray()}`,
      );
    }
  });
});

test("Breach stages, release, integrity and repair presentation are repeatable and disposal is private", () => {
  const point = scene.sites.capsuleDock;
  scene.update(
    {
      phase: "failed",
      failureReason: "capsule_destroyed",
      integrity: 0,
      remaining: 20,
    },
    { time: 200 },
  );
  assert.equal(scene.root.userData.breachStage, 0);

  for (const [remaining, stage] of [
    [120, 0],
    [75, 1],
    [35, 2],
    [0, 3],
  ]) {
    scene.update(
      {
        phase: remaining === 0 ? "failed" : "defend",
        failureReason: remaining === 0 ? "breach" : null,
        integrity: 100,
        clock: 120 - remaining,
        remaining,
      },
      { time: 120 - remaining, capsulePosition: point },
    );
    assert.equal(scene.root.userData.breachStage, stage);
  }
  scene.update(
    { phase: "escort", integrity: 40, clock: 50, remaining: 10, repairUsed: 1 },
    { time: 50, capsulePosition: point },
  );
  assert.equal(scene.root.userData.repairAvailable, false);
  const first = scene.crew[0].userData.poseBones.chest.quaternion.toArray();
  scene.update(
    { phase: "escort", integrity: 40, clock: 50, remaining: 10, repairUsed: 1 },
    { time: 50, capsulePosition: point },
  );
  assert.deepEqual(
    scene.crew[0].userData.poseBones.chest.quaternion.toArray(),
    first,
  );
  scene.reset();
  assert.ok(scene.capsuleGroup.position.distanceTo(point) < 1e-8);
  const survivor = createArticulatedHuman("diver", 2, "male");
  let sharedDisposed = 0;
  survivor.traverse((m) => {
    if (m.isMesh)
      m.geometry.addEventListener("dispose", () => sharedDisposed++);
  });
  const extra = createEuropaRescueScene(ocean);
  const oldCount = ocean.colliders.length;
  extra.dispose();
  extra.dispose();
  assert.equal(sharedDisposed, 0);
  assert.equal(ocean.colliders.length, oldCount);
  assert.ok(ocean.researchWreck.root.parent);
  survivor.userData.dispose();
});

test("Actual release lugs progress during the nose hold and do not open the sealed canopy", () => {
  const lugs = scene.root.getObjectsByProperty(
    "name",
    "crew_capsule_release_lug",
  );
  assert.equal(lugs.length, 6);
  for (const progress of [0, 0.5, 1]) {
    scene.update(
      { phase: "boarding", integrity: 100, clock: 42, remaining: 50 },
      { boardingProgress: progress, time: 42 },
    );
    for (const lug of lugs)
      assert.ok(
        Math.abs(
          Math.abs(lug.rotation.z) -
            1.15 * (0.5 - Math.cos(progress * Math.PI) * 0.5),
        ) < 1e-9,
      );
  }
  assert.equal(
    scene.capsuleGroup.getObjectByName("single_sealed_canopy").visible,
    true,
  );
});

test("Private pressure hardware is bounded and released exactly once while HF references remain independent", () => {
  const hardware = createRescueHardware(),
    capsule = createEuropaCrewCapsule(hardware);
  hardware.flush();
  let triangles = 0,
    draws = 0,
    lights = 0,
    transparent = 0;
  capsule.root.traverse((mesh) => {
    if (mesh.isPointLight) lights++;
    if (!mesh.isMesh) return;
    draws++;
    triangles +=
      (mesh.geometry.index?.count || mesh.geometry.attributes.position.count) /
      3;
    if (mesh.material.transparent) transparent++;
  });
  assert.ok(triangles < 45000);
  assert.ok(draws <= 26);
  assert.equal(lights, 0);
  // 既有人物面镜也保留自身材质；救生舱只额外增加一个正面单层罩。
  assert.equal(
    capsule.root.getObjectByName("single_sealed_canopy").material.side,
    THREE.FrontSide,
  );
  assert.ok(transparent <= 4);
  const total = hardware.resources.size;
  let disposed = 0;
  for (const resource of hardware.resources)
    resource.addEventListener("dispose", () => disposed++);
  capsule.dispose();
  hardware.dispose();
  hardware.dispose();
  assert.equal(disposed, total);
  assert.equal(hardware.resources.size, 0);
});

test("Visible distress response coincides with the unchanged adult beacon station and has continuous real deck support", () => {
  scene.root.updateMatrixWorld(true);
  const response = scene.root.getObjectByName("crew_distress_response_surface");
  assert.ok(
    response,
    "a visible response surface identifies the actual hold station",
  );
  assert.ok(
    response
      .getWorldPosition(new THREE.Vector3())
      .distanceTo(scene.sites.beacon) < 0.01,
  );
  const mount = scene.root.getObjectByName("crew_distress_beacon_mount");
  assert.equal(mount.userData.deckSupports.length, 4);
  for (const foot of mount.userData.deckSupports) {
    const local = ocean.researchWreck.root.worldToLocal(foot.clone());
    assert.ok(Math.abs(local.y - 0.625) < 1e-8);
    assert.ok(local.z > -81.6 && local.z < 81.6);
    const a = foot.clone().add(new THREE.Vector3(0, 0.2, 0)),
      b = foot.clone().sub(new THREE.Vector3(0, 0.2, 0));
    assert.ok(
      castBodySegment(a, b, { colliders: ocean.colliders }),
      "each foot rests on the real hull floor",
    );
  }
  const contacts = [...ocean.colliders, ...scene.colliders];
  for (const length of [25, 30, 32]) {
    const radius = bodyRadius(length);
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2,
        forward = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
      assert.equal(
        isPositionBlocked(scene.sites.beacon, {
          colliders: contacts,
          length,
          radius,
          forward,
        }),
        false,
      );
    }
    const a = scene.sites.beacon.clone().add(new THREE.Vector3(-30, 0, 0));
    const b = ocean.researchWreck.root.localToWorld(
      new THREE.Vector3(0, 21, -66),
    );
    const forward = b.clone().sub(a).normalize();
    assert.equal(
      castBodySegment(a, b, { colliders: contacts, length, radius, forward }),
      null,
    );
  }
});
