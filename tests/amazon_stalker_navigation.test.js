import test from "node:test";
import assert from "node:assert/strict";
import { Group, Vector3 } from "three";
import { createStalkerNavigation } from "../src/amazon_stalker_navigation.js";
import { createTerrainSurface } from "../src/terrain_surface.js";
import { castSegment } from "../src/collision.js";
import {
  castIndexedSegment,
  resolveIndexedMotion,
} from "../src/static_collider_grid.js";
import { bodyTerrainFloor } from "../src/terrain_contact.js";
import { NURSERY } from "../src/nursery_rules.js";
import { AMAZON_STALKER } from "../src/amazon_stalker_rules.js";

test("continuous clearance checks terrain between endpoints, full head/tail and safe-boundary extent", () => {
  const length = 52,
    radius = 10.4,
    floorNav = createStalkerNavigation({
      length,
      radius,
      heightAt: (x) => (Math.abs(x) < 10 ? -20 : -100),
    }),
    a = new Vector3(-70, -55, -700),
    b = new Vector3(70, -55, -700);
  assert.equal(
    floorNav.clearSegment(a, b),
    false,
    "a solid bed ridge cannot be crossed despite clear endpoints",
  );
  const wall = {
      type: "box",
      x: 27,
      y: -55,
      z: -700,
      halfSize: { x: 1, y: 20, z: 20 },
    },
    nav = createStalkerNavigation({
      length,
      radius,
      heightAt: () => -100,
      blocked: (a, b, r) => !!castSegment(a, b, [wall], r),
    });
  assert.equal(
    nav.clearSegment(new Vector3(0, -55, -700), new Vector3(1, -55, -700)),
    false,
    "the leading body reaches a wall beyond the root",
  );
  assert.equal(
    nav.clearSegment(new Vector3(-80, -55, -700), new Vector3(-70, -55, -700)),
    true,
  );
  assert.equal(nav.clearPose(new Vector3(-80, -55, -700)), true);
  assert.equal(
    nav.clearPose(new Vector3(0, -55, -700), new Vector3(1, 0, 0)),
    false,
  );
  assert.equal(
    nav.clearSegment(new Vector3(0, -55, -160), new Vector3(0, -55, -159)),
    false,
  );
  assert.equal(
    nav.clearSegment(new Vector3(0, -55, -700), new Vector3(0, -5, -700)),
    false,
    "vertical goals exceed the stated pitch limit",
  );
  assert.equal(nav.clearSegment({ x: NaN, y: -55, z: -700 }, b), false);
});

test("navigation preparation is cooperative, deterministic and releases its graph idempotently", () => {
  const nav = createStalkerNavigation({ radius: 10.4 }),
    iterator = nav.prepareSteps();
  assert.equal(nav.points.length, 0);
  assert.equal(iterator.next().done, false);
  assert.equal(nav.diagnostics.prepared, false);
  let yields = 1;
  for (const _ of iterator) yields++;
  assert.ok(yields > 10);
  assert.ok(nav.points.length > 100);
  assert.ok(nav.edges.length > nav.points.length);
  assert.equal(nav.diagnostics.prepared, true);
  assert.equal(nav.prepareSteps().next().done, true);
  const chosen = nav.roamTarget(nav.points[0], () => 0.5);
  assert.ok(chosen?.isVector3);
  assert.ok(chosen.distanceTo(nav.points[0]) >= 180);
  assert.notEqual(
    chosen,
    nav.points.find((point) => point.equals(chosen)),
  );
  nav.dispose();
  nav.dispose();
  assert.equal(nav.points.length, 0);
  assert.equal(nav.edges.length, 0);
  assert.equal(nav.roamTarget(new Vector3()), null);
  assert.deepEqual(nav.route(new Vector3(), new Vector3()), []);
  assert.equal(nav.clearSegment(new Vector3(), new Vector3()), false);
  assert.equal(nav.clearPose(new Vector3(0, -60, -500)), false);
});

test("open water permits a submerged centre with cresting head while real roofs and banks still block", () => {
  const radius = 15.6,
    centre = new Vector3(-350, -6, -700),
    heading = new Vector3(0, Math.sin(0.62), -Math.cos(0.62)),
    nav = createStalkerNavigation({
      radius,
      surfaceCentreDepth: 6,
      heightAt: () => -150,
    });
  assert.ok(
    centre.y + radius > 4,
    "the conservative body envelope deliberately crosses the waterline",
  );
  assert.equal(nav.clearPose(centre, heading), true);
  assert.equal(
    nav.clearPose(new Vector3(-350, -5.99, -700), heading),
    false,
    "the monster cannot fly its centre above the submerged limit",
  );
  assert.equal(nav.clearSegment(new Vector3(-350, -25, -640), centre), true);
  const roof = {
      type: "box",
      x: -350,
      y: -4.5,
      z: -700,
      halfSize: { x: 80, y: 24.5, z: 80 },
    },
    roofNav = createStalkerNavigation({
      radius,
      surfaceCentreDepth: 6,
      heightAt: () => -150,
      blocked: (a, b, r) => !!castSegment(a, b, [roof], r),
    });
  assert.equal(
    roofNav.clearPose(centre, heading),
    false,
    "solid terrain caps keep their full-body collision",
  );
  assert.equal(
    nav.clearPose(new Vector3(-350, -145, -700), heading),
    false,
    "the bed remains a physical boundary",
  );
});

test("default navigation uses the current shared body length and submerged-centre setting", () => {
  const nav = createStalkerNavigation({ radius: 18.48, heightAt: () => -150 }),
    centre = new Vector3(-350, -AMAZON_STALKER.surfaceCentreDepth, -700);
  assert.equal(nav.diagnostics.length, AMAZON_STALKER.length);
  assert.equal(
    nav.diagnostics.surfaceCentreDepth,
    AMAZON_STALKER.surfaceCentreDepth,
  );
  assert.equal(nav.clearPose(centre), true);
  centre.y += 0.01;
  assert.equal(nav.clearPose(centre), false);
});

test("native-populated Amazon provides a connected giant route through both arms, galleries and oxbows", async (t) => {
  const { createAmazonOcean } = await import("../src/amazon_ocean.js");
  const ocean = createAmazonOcean(new Group()),
    originalContacts = [...ocean.colliders],
    surface = createTerrainSurface(ocean.root, { fallback: ocean.heightAt }),
    blocked = (a, b, radius) =>
      castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
      null,
    length = AMAZON_STALKER.length,
    actual = ocean.stalker.mesh.userData.stalkerBounds,
    radius =
      (actual.radius ??
        Math.max(
          Math.abs(actual.min.x),
          Math.abs(actual.max.x),
          Math.abs(actual.min.y),
          Math.abs(actual.max.y),
        ) + 0.045) * length,
    physicalLength = (length * 0.52) / 0.42,
    nav = createStalkerNavigation({
      length,
      radius,
      heightAt: surface,
      blocked,
    });
  t.after(() => {
    nav.dispose();
    surface.dispose();
    ocean.dispose();
  });
  const started = performance.now();
  assert.equal(
    await nav.prepareBaked({
      terrainRoot: ocean.root,
      colliders: ocean.colliders,
    }),
    true,
    "the packaged graph must conservatively fit the current model and exact world",
  );
  let yields = 0;
  for (const _ of nav.prepareSteps()) yields++;
  t.diagnostic(
    JSON.stringify({
      contacts: ocean.colliders.length,
      prepareMs: performance.now() - started,
      yields,
      edges: nav.edges.length,
      ...nav.diagnostics,
    }),
  );
  assert.ok(
    nav.points.length > 60,
    "the actual body retains substantial navigable water",
  );
  for (const waterway of [
    "west_main",
    "east_main",
    "root_gallery",
    "west_oxbow",
    "east_blackwater_loop",
  ])
    assert.ok(
      nav.points.some((point) => point.waterway === waterway),
      waterway,
    );
  assert.ok(Math.min(...nav.points.map((point) => point.z)) < -2200);
  assert.ok(Math.min(...nav.points.map((point) => point.y)) < -500);
  for (const point of nav.points)
    assert.ok(point.z + length * 0.52 < NURSERY.predatorShoreLimit);

  const select = (waterway, target) =>
      nav.points
        .filter((point) => point.waterway === waterway)
        .reduce((best, point) =>
          point.distanceTo(target) < best.distanceTo(target) ? point : best,
        ),
    west = select("west_main", new Vector3(-330, -70, -500)),
    east = select("east_blackwater_loop", new Vector3(450, -180, -1680)),
    root = select("root_gallery", new Vector3(0, -150, -900)),
    deep = select("east_main", new Vector3(360, -600, -2050));
  let checked = 0;
  for (const [from, to] of [
    [west, east],
    [east, root],
    [root, deep],
    [deep, west],
  ]) {
    const path = nav.route(from, to);
    assert.ok(
      path.length,
      `connected route ${from.waterway} -> ${to.waterway}`,
    );
    let previous = from.clone();
    for (const end of path) {
      if (previous.distanceTo(end) < 1e-6) continue;
      const forward = end.clone().sub(previous).normalize(),
        steps = Math.ceil(previous.distanceTo(end) / 3),
        start = previous.clone();
      for (let i = 1; i <= steps; i++) {
        const desired = start.clone().lerp(end, i / steps),
          result = resolveIndexedMotion(previous, desired, {
            staticColliders: ocean.colliders,
            radius,
            length: physicalLength,
            forward,
            floorHeight: (x, z) =>
              bodyTerrainFloor(x, z, {
                heightAt: surface,
                radius,
                length: physicalLength,
                forward,
                margin: 0.8,
              }),
          });
        assert.ok(
          desired.distanceTo(
            new Vector3(
              result.position.x,
              result.position.y,
              result.position.z,
            ),
          ) < 1e-6,
          "independent exact motion solver preserves every route sample",
        );
        assert.equal(result.stuck, false);
        previous.copy(desired);
        checked++;
      }
    }
  }
  assert.ok(checked > 500);
  assert.deepEqual(
    ocean.colliders,
    originalContacts,
    "navigation preserves every physical obstacle and its order",
  );
});
