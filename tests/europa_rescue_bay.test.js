import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import { createRescueHardware } from "../src/europa_rescue_capsule.js";
import { acquireEuropaSceneryAsset } from "../src/europa_scenery_asset.js";
import {
  bodyRadius,
  castBodySegment,
  isPositionBlocked,
} from "../src/collision.js";
import { buildEuropaRescueBay } from "../src/europa_rescue_bay.js";
const ocean = createEuropaOcean(new THREE.Group()),
  art = ocean.rescue.art;
const initialColliderCount = ocean.colliders.length;
const hardware = createRescueHardware();
const bay = buildEuropaRescueBay({
  ocean,
  root: art.root,
  hardware,
  sites: art.sites,
  dockQuaternion: art.dockQuaternion,
  route: art.route,
  adultRoute: art.adultRoute,
});
hardware.flush();
art.root.updateMatrixWorld(true);
test.after(() => {
  bay.dispose();
  hardware.dispose();
  ocean.dispose();
});

test("Rescue service bay is continuously supported by the actual tilted ship deck", () => {
  assert.equal(bay.root.name, "europa_shipboard_rescue_bay");
  assert.equal(ocean.colliders.length, initialColliderCount);
  assert.ok(bay.supports.length >= 12);
  for (const foot of bay.supports) {
    const local = ocean.researchWreck.root.worldToLocal(foot.clone());
    assert.ok(Math.abs(local.y - 0.625) < 1e-8);
    assert.ok(Math.abs(local.x) < 26);
    assert.ok(local.z > 2.4 && local.z < 27.6);
  }
  assert.ok(
    bay.fixtures.some((f) => f.id === "shared_hf_rescue_diagnostic_desk"),
  );
  assert.ok(bay.fixtures.some((f) => f.id === "rescue_pressure_service_wall"));
  assert.ok(bay.fixtures.some((f) => f.id === "rescue_life_support_manifold"));
  const dock = bay.root.getWorldPosition(new THREE.Vector3());
  assert.ok(dock.distanceTo(art.sites.capsuleDock) < 1e-8);
});

test("Every full adult and capsule route and all-yaw approach retain the accepted clearance", () => {
  const colliders = [...ocean.colliders, ...bay.colliders];
  for (const length of [25, 30, 32, 8]) {
    const radius = length === 8 ? 2.4 : bodyRadius(length),
      route = length === 8 ? art.route : art.adultRoute;
    for (let i = 1; i < route.length; i++) {
      const forward = route[i]
        .clone()
        .sub(route[i - 1])
        .normalize();
      assert.equal(
        castBodySegment(route[i - 1], route[i], {
          colliders,
          length,
          radius,
          forward,
        }),
        null,
        `full body route ${length}/${i}`,
      );
    }
    for (const position of route)
      for (let i = 0; i < 24; i++)
        for (const pitch of [-0.4, 0, 0.4]) {
          const a = (i / 24) * Math.PI * 2,
            forward = new THREE.Vector3(
              Math.sin(a) * Math.cos(pitch),
              Math.sin(pitch),
              -Math.cos(a) * Math.cos(pitch),
            );
          assert.equal(
            isPositionBlocked(position, { colliders, length, radius, forward }),
            false,
            `turn ${length}/${i}/${pitch}`,
          );
        }
  }
  const capture = art.sites.boarding
    .clone()
    .add(new THREE.Vector3(-25 * 0.36, 0, 0));
  assert.equal(
    castBodySegment(capture, art.sites.releaseConsole, {
      colliders,
      radius: 0.1,
    }),
    null,
  );
});

test("Visible service fixtures own finite matching contacts while projected paint remains non-solid", () => {
  assert.ok(bay.colliders.length > 15 && bay.colliders.length < 150);
  for (const c of bay.colliders) {
    assert.ok(c.id?.startsWith("rescue_bay_"));
    if (c.type === "box")
      assert.ok(
        [c.x, c.y, c.z, ...Object.values(c.halfSize)].every(Number.isFinite),
      );
    else
      assert.ok(
        [...c.a.toArray(), ...c.b.toArray(), c.radius].every(Number.isFinite),
      );
  }
  const cost = bay.stats();
  assert.ok(cost.triangles < 22000);
  assert.ok(cost.draws <= 9);
  assert.equal(cost.pointLights, 0);
  const desk = bay.root.getObjectByName("shared_hf_rescue_diagnostic_desk");
  assert.ok(desk?.isMesh);
  assert.equal(desk.userData.sharedEuropaScenery, true);
  assert.ok(
    bay.fixtures.filter((f) => f.solid).every((f) => f.colliderIds.length > 0),
  );
});

test("Shared accepted HF desk survives bay disposal and hardware resources remain with their owner", () => {
  const reference = acquireEuropaSceneryAsset("console");
  let disposed = 0;
  reference.geometry.addEventListener("dispose", () => disposed++);
  const h = createRescueHardware(),
    extra = buildEuropaRescueBay({
      ocean,
      root: art.root,
      hardware: h,
      sites: art.sites,
      dockQuaternion: art.dockQuaternion,
      route: art.route,
      adultRoute: art.adultRoute,
    });
  h.flush();
  const count = ocean.colliders.length;
  extra.dispose();
  extra.dispose();
  assert.equal(disposed, 0);
  assert.equal(ocean.colliders.length, count);
  h.dispose();
  assert.equal(disposed, 0);
  reference.release();
  assert.ok(ocean.researchWreck.root.parent);
});

test("Actual accepted desk feet rest on the manufactured walk and every ground support touches the original hull", () => {
  bay.root.updateWorldMatrix(true, true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(art.dockQuaternion);
  for (const foot of bay.supports) {
    const above = foot.clone().addScaledVector(up, 0.06),
      below = foot.clone().addScaledVector(up, -0.06);
    assert.ok(
      castBodySegment(above, below, {
        colliders: ocean.researchWreck.colliders,
      }),
      "support must touch existing visible hull floor",
    );
  }
  const desk = bay.root.getObjectByName("shared_hf_rescue_diagnostic_desk"),
    positions = desk.geometry.attributes.position;
  const sourceBottom = desk.geometry.boundingBox.min.y,
    p = new THREE.Vector3();
  const walks = bay.colliders.filter((c) =>
    c.id.endsWith("rescue_side_maintenance_walks"),
  );
  let contactVertices = 0;
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) > sourceBottom + 1e-5) continue;
    p.fromBufferAttribute(positions, i).applyMatrix4(desk.matrixWorld);
    contactVertices++;
    assert.ok(
      castBodySegment(
        p.clone().addScaledVector(up, 0.04),
        p.clone().addScaledVector(up, -0.04),
        { colliders: walks },
      ),
      "actual lowest desk vertices must rest on its support walk",
    );
  }
  assert.ok(contactVertices >= 3);
});
