import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import {
  bodyRadius,
  castBodySegment,
  isPositionBlocked,
} from "../src/collision.js";
import { bodyTerrainFloor } from "../src/terrain_contact.js";
import { getRegionSpecies } from "../src/region_ecology.js";
import { canPredatorHunt } from "../src/nursery_rules.js";
import { acquireEuropaSceneryAsset } from "../src/europa_scenery_asset.js";
const ocean = createEuropaOcean(new THREE.Group()),
  art = ocean.rescue.art;
test.after(() => ocean.dispose());

test("A fixed evacuation route preserves accepted sites and ends in an actual level reception approach", () => {
  assert.ok(art.evacuationRoute.length >= 9);
  assert.ok(art.evacuationRoute[0].distanceTo(art.sites.rally) < 1e-8);
  assert.ok(
    art.evacuationRoute.some((p) => p.distanceTo(art.sites.refuge) < 1e-8),
  );
  assert.ok(art.evacuationRoute.at(-1).distanceTo(art.sites.rendezvous) < 1e-8);
  assert.deepEqual(art.reception.approachForward.toArray(), [-1, 0, 0]);
  assert.equal(art.encounterSites.length, 2);
  assert.deepEqual(
    art.encounterSites.map((site) => [site.kind, site.populationIndex]),
    [
      ["rift_reaver", 2],
      ["void_siphon", 0],
    ],
  );
});

test("Both existing hunter approaches clear the real arches, receiver and terrain within native habitat contracts", () => {
  for (const encounter of art.encounterSites) {
    const species = getRegionSpecies("europa").find(
        (s) => s.kind === encounter.kind,
      ),
      body = { length: species.length, radius: species.length * 0.54 };
    assert.ok(encounter.populationIndex < species.population);
    assert.ok(
      art.evacuationRoute[encounter.routeIndex].distanceTo(encounter.position) <
        1e-8,
    );
    for (const point of encounter.approachRoute) {
      assert.ok(-point.y >= species.depthMin && -point.y <= species.depthMax);
      assert.equal(
        canPredatorHunt(
          species,
          encounter.populationIndex,
          point,
          encounter.position,
        ),
        true,
      );
    }
    for (let i = 1; i < encounter.approachRoute.length; i++) {
      const a = encounter.approachRoute[i - 1],
        b = encounter.approachRoute[i],
        forward = b.clone().sub(a).normalize();
      assert.equal(
        castBodySegment(a, b, { ...body, forward, colliders: ocean.colliders }),
        null,
        `${encounter.id} actual full-volume approach ${i}`,
      );
      for (let j = 0; j <= 50; j++) {
        const p = a.clone().lerp(b, j / 50);
        assert.ok(
          p.y >=
            bodyTerrainFloor(p.x, p.z, {
              ...body,
              forward,
              heightAt: ocean.heightAt,
              margin: 0.4,
            }) -
              1e-6,
        );
      }
    }
  }
});

test("The recognizable reception retains accepted HF art and rests on its complete actual sloped-bed footprints", () => {
  const receiver = art.reception,
    ray = new THREE.Raycaster(),
    p = new THREE.Vector3(),
    bottom = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  art.root.updateMatrixWorld(true);
  assert.ok(receiver.feet.length >= 14);
  const vertices = new Map();
  for (const foot of receiver.feet) {
    if (!vertices.has(foot.group)) {
      const points = [];
      foot.group.traverse((mesh) => {
        if (!mesh.isMesh) return;
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
          points.push(
            new THREE.Vector3()
              .fromBufferAttribute(mesh.geometry.attributes.position, i)
              .applyMatrix4(mesh.matrixWorld),
          );
      });
      vertices.set(foot.group, points);
    }
    for (const [index, point] of foot.samples.entries()) {
      assert.ok(Math.abs(point.y - ocean.heightAt(point.x, point.z)) < 1e-8);
      assert.ok(
        vertices
          .get(foot.group)
          .some((vertex) => vertex.distanceToSquared(point) < 1e-8),
        "every actual footprint vertex matches the original sampled seabed within Float32 precision",
      );
      // 边缘点在 Float32 上传后可能落在射线外侧；完整边缘查顶点，内部九点另查真实面。
      if (index % 5 === 0 || index % 5 === 4 || index < 5 || index >= 20)
        continue;
      ray.set(point.clone().addScaledVector(up, -0.04), up);
      ray.far = 0.08;
      assert.ok(
        ray
          .intersectObject(foot.group, true)
          .some((hit) => hit.point.distanceTo(point) < 1e-4),
        `actual ${foot.tag} lower surface meets the original seabed`,
      );
    }
  }
  for (const [kind, mesh] of [
    ["bow", receiver.cabin],
    ["console", receiver.console],
  ]) {
    const reference = acquireEuropaSceneryAsset(kind);
    assert.equal(mesh.geometry, reference.geometry);
    assert.equal(mesh.material, reference.material);
    assert.ok(mesh.geometry.index.count / 3 > 10000);
    assert.ok(mesh.geometry.attributes.uv.count > 10000);
    let touching = 0;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      p.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(
        mesh.matrixWorld,
      );
      receiver.root.worldToLocal(bottom.copy(p));
      assert.ok(
        bottom.y >= -6 - 1e-6,
        "accepted HF object cannot penetrate its real side deck",
      );
      if (Math.abs(bottom.y + 6) < 1e-6) touching++;
    }
    assert.ok(
      touching > 0,
      "actual accepted HF lower vertices must meet the side deck",
    );
    reference.release();
  }
  let triangles = 0,
    draws = 0,
    lights = 0;
  for (const root of [receiver.root, receiver.guides])
    root.traverse((node) => {
      if (node.isLight) lights++;
      if (!node.isMesh) return;
      draws++;
      triangles +=
        (node.geometry.index?.count ||
          node.geometry.attributes.position.count) / 3;
      for (let i = 0; i < node.geometry.attributes.normal.count; i++)
        assert.ok(
          Number.isFinite(node.geometry.attributes.normal.getX(i)) &&
            Number.isFinite(node.geometry.attributes.normal.getY(i)) &&
            Number.isFinite(node.geometry.attributes.normal.getZ(i)),
        );
    });
  assert.ok(triangles < 50000, `finite reception geometry cost: ${triangles}`);
  assert.ok(
    draws <= 35,
    `bounded shared-material reception draw count: ${draws}`,
  );
  assert.equal(lights, 0);
  assert.equal(receiver.guideMarkers.length, 6);
});

test("A separate reception owner can dispose without invalidating the existing accepted HF scenery", () => {
  const reference = acquireEuropaSceneryAsset("bow");
  let disposed = 0;
  reference.geometry.addEventListener("dispose", () => disposed++);
  const other = createEuropaOcean(new THREE.Group());
  other.dispose();
  other.dispose();
  assert.equal(disposed, 0);
  assert.ok(art.reception.cabin.geometry.index.count > 0);
  reference.release();
});

test("Every actual fixed route leg and bounded turn clears the full capsule and adult bodies including new receiver solids", () => {
  for (const length of [12, 25, 30]) {
    const body = { length, radius: length === 12 ? 3.6 : bodyRadius(length) },
      route = art.evacuationRoute;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i],
        forward = b.clone().sub(a).normalize();
      assert.equal(
        castBodySegment(a, b, { ...body, forward, colliders: ocean.colliders }),
        null,
        `full ${length}m leg ${i}`,
      );
      for (let j = 0; j <= 50; j++) {
        const p = a.clone().lerp(b, j / 50),
          floor = bodyTerrainFloor(p.x, p.z, {
            ...body,
            forward,
            heightAt: ocean.heightAt,
            margin: 0.4,
          });
        assert.ok(
          p.y >= floor - 1e-6,
          `full ${length}m terrain at leg${i}/${j}`,
        );
      }
    }
    for (let i = 1; i < route.length - 1; i++) {
      const from = route[i]
          .clone()
          .sub(route[i - 1])
          .normalize(),
        to = route[i + 1].clone().sub(route[i]).normalize(),
        q = new THREE.Quaternion().setFromUnitVectors(from, to),
        steps = Math.max(1, Math.ceil(from.angleTo(to) / 0.04));
      for (let j = 0; j <= steps; j++) {
        const forward = from
          .clone()
          .applyQuaternion(new THREE.Quaternion().slerp(q, j / steps));
        assert.equal(
          isPositionBlocked(route[i], {
            ...body,
            forward,
            colliders: ocean.colliders,
          }),
          false,
          `full ${length}m turn${i}/${j}`,
        );
        assert.ok(
          route[i].y >=
            bodyTerrainFloor(route[i].x, route[i].z, {
              ...body,
              forward,
              heightAt: ocean.heightAt,
              margin: 0.4,
            }) -
              1e-6,
        );
      }
    }
  }
});
