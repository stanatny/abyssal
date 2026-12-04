import test from "node:test";
import assert from "node:assert/strict";
import { Box3, Matrix4, Quaternion, Euler, Vector3 } from "three";
import {
  createAmazonConcealmentField,
  amazonStalkerWaypointCandidates,
  selectAmazonStalkerWaypoint,
} from "../src/amazon_stalker_habitat.js";
import { NURSERY, isNursery } from "../src/nursery_rules.js";
import { AMAZON_STALKER } from "../src/amazon_stalker_rules.js";
import {
  AMAZON_WORLD,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
} from "../src/amazon_config.js";

function fit({
  position = new Vector3(),
  scale = new Vector3(20, 30, 20),
  rotation = new Euler(),
  layer = "high",
} = {}) {
  const localBounds = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 1, 1)),
    matrix = new Matrix4().compose(
      position,
      new Quaternion().setFromEuler(rotation),
      scale,
    );
  return {
    localBounds,
    matrix,
    bounds: localBounds.clone().applyMatrix4(matrix),
    layer,
    height: scale.y,
  };
}

test("cover uses only tall accepted canopy interiors, with meaningful vertical and corner gaps", () => {
  const field = createAmazonConcealmentField();
  assert.equal(field.addFit(fit({ layer: "low" })), false);
  assert.equal(field.addFit({ ...fit(), height: 7.9 }), false);
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 3).covered, false);
  assert.equal(field.addFit(fit()), true);
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 3).covered, true);
  assert.equal(
    field.query({ x: 10, y: 12, z: 10 }, 3).covered,
    false,
    "a batch/plant bounding-box corner is not dense canopy",
  );
  assert.equal(
    field.query({ x: 0, y: 29, z: 0 }, 3).covered,
    false,
    "the actual top has insufficient overhead foliage",
  );
  assert.equal(field.query({ x: 0, y: 0, z: 0 }, 3).covered, false);
  assert.equal(field.query({ x: 100, y: 12, z: 0 }, 3).covered, false);
  assert.equal(field.stats.fits, 1);
});

test("large bodies need distributed real cover along their heading, not only a hidden centre", () => {
  const field = createAmazonConcealmentField();
  field.addFit(fit({ scale: new Vector3(12, 30, 12) }));
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 3).covered, true);
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 30).covered, false);
  assert.equal(
    field.query({ x: 0, y: 12, z: 0 }, 30, { forward: { x: 0, y: 0, z: 0 } })
      .covered,
    false,
    "a zero heading cannot collapse the large body into its hidden centre",
  );
  assert.equal(
    field.query({ x: 0, y: 12, z: 0 }, 30, {
      forward: { x: 1.7e308, y: 1.7e308, z: 1.7e308 },
    }).covered,
    false,
    "finite components whose raw magnitude overflows still keep full body extent",
  );
  field.addFit(
    fit({ position: new Vector3(0, 0, -10), scale: new Vector3(16, 30, 16) }),
  );
  field.addFit(
    fit({ position: new Vector3(0, 0, 10), scale: new Vector3(16, 30, 16) }),
  );
  const result = field.query({ x: 0, y: 12, z: 0 }, 30);
  assert.equal(result.covered, true);
  assert.equal(result.coverage, 1);
  assert.equal(result.clumps, 3);
  assert.equal(
    field.query({ x: 0, y: 12, z: 0 }, 30, { forward: { x: 1, y: 0, z: 0 } })
      .covered,
    false,
    "turning exposes the long body beyond these narrow clumps",
  );
});

test("cover honors the actual translated, rotated and tilted fit and can reuse an output object", () => {
  const field = createAmazonConcealmentField(),
    placed = fit({
      position: new Vector3(-140, -300, -550),
      rotation: new Euler(0.3, 0.7, -0.2),
    }),
    point = new Vector3(0, 0.4, 0).applyMatrix4(placed.matrix),
    forward = new Vector3(0, 0, -1).transformDirection(placed.matrix),
    output = {};
  field.addFit(placed);
  assert.equal(field.query(point, 3, { forward, out: output }), output);
  assert.equal(output.covered, true);
  assert.equal(field.query({ x: NaN, y: 0, z: 0 }, 3, { out: output }), output);
  assert.deepEqual(output, { covered: false, coverage: 0, clumps: 0 });
  assert.equal(field.query(point, Infinity).covered, false);
});

test("cover field seals immutable fit copies and idempotent disposal clears its CPU grid", () => {
  const field = createAmazonConcealmentField(),
    accepted = fit();
  field.addFit(accepted);
  accepted.matrix.makeTranslation(1000, 1000, 1000);
  accepted.localBounds.makeEmpty();
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 3).covered, true);
  assert.equal(field.seal(), field);
  assert.equal(field.addFit(fit()), false);
  assert.ok(field.stats.cells > 0);
  field.dispose();
  field.dispose();
  assert.deepEqual(field.stats, {
    fits: 0,
    cells: 0,
    sealed: true,
    disposed: true,
  });
  assert.equal(field.query({ x: 0, y: 12, z: 0 }, 3).covered, false);
});

test("invalid geometry and runaway grid dimensions fail without partial insertion", () => {
  const field = createAmazonConcealmentField({ maxFits: 1 });
  assert.throws(
    () => createAmazonConcealmentField({ cellSize: 0 }),
    /positive/,
  );
  assert.throws(
    () =>
      field.addFit({
        ...fit(),
        bounds: { min: { x: NaN, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
      }),
    /finite/,
  );
  assert.throws(
    () => field.addFit(fit({ scale: new Vector3(0, 30, 20) })),
    /invertible/,
  );
  assert.throws(
    () => field.addFit(fit({ scale: new Vector3(10000, 10000, 10000) })),
    /too many cells/,
  );
  assert.equal(field.stats.fits, 0);
  field.addFit(fit());
  assert.throws(() => field.addFit(fit()), /capacity/);
});

test("roaming candidates span both river arms, root galleries, oxbows and three depths outside safe shallows", () => {
  const length = 50,
    radius = length * 0.13,
    points = amazonStalkerWaypointCandidates({ length, radius }),
    expected = [
      "west_main",
      "east_main",
      "root_gallery",
      "west_oxbow",
      "east_blackwater_loop",
    ];
  assert.ok(points.length > 200);
  assert.equal(new Set(points.map((point) => point.id)).size, points.length);
  assert.deepEqual(
    [...new Set(points.map((point) => point.depthBand))].sort(),
    ["bed", "middle", "upper"],
  );
  for (const waterway of expected)
    assert.ok(
      points.some((point) => point.waterway === waterway),
      waterway,
    );
  assert.ok(Math.min(...points.map((point) => point.z)) <= -2250);
  for (const point of points) {
    assert.equal(isNursery(point), false);
    assert.ok(point.z + length * 0.52 + 8 <= NURSERY.predatorShoreLimit + 1e-8);
    assert.ok(point.z - length * 0.52 >= AMAZON_WORLD.minZ);
    assert.ok(point.y - radius > amazonSeabedHeight(point.x, point.z));
    const island = amazonIslandBounds(point.z),
      ceiling =
        island && point.x > island.left && point.x < island.right
          ? amazonIslandCeiling(point.x, point.z)
          : AMAZON_WORLD.surfaceY;
    if (island && point.x > island.left && point.x < island.right)
      assert.ok(point.y + radius < ceiling);
    else
      assert.ok(
        point.y <= -AMAZON_STALKER.surfaceCentreDepth,
        "open-water centres stay submerged while the body may crest",
      );
    assert.ok(Object.isFrozen(point));
  }
  assert.deepEqual(points, amazonStalkerWaypointCandidates({ length, radius }));
  assert.throws(
    () => amazonStalkerWaypointCandidates({ stationStep: 0 }),
    /positive/,
  );
});

test("waypoint selection accepts only supplied validated points, avoids the previous target and has no home", () => {
  const a = { id: "a", x: -400, y: -70, z: -500 },
    b = { id: "b", x: 400, y: -70, z: -1800 },
    near = { id: "near", x: 0, y: -70, z: -600 },
    position = { x: 0, y: -70, z: -600 };
  assert.equal(
    selectAmazonStalkerWaypoint([a, b, near], position, { random: () => 0 }),
    a,
  );
  assert.equal(
    selectAmazonStalkerWaypoint([a, b, near], position, { random: () => 1 }),
    b,
  );
  assert.equal(
    selectAmazonStalkerWaypoint([a, b], position, {
      previousId: "a",
      random: () => 0,
    }),
    b,
  );
  assert.equal(
    selectAmazonStalkerWaypoint([near], position, { minDistance: 500 }),
    near,
  );
  assert.equal(
    selectAmazonStalkerWaypoint([a], position, { previousId: "a" }),
    null,
  );
  assert.equal(selectAmazonStalkerWaypoint([], position), null);
});
