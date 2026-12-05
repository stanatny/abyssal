import test from "node:test";
import assert from "node:assert/strict";
import {
  createTitanLavaDeposits,
  TITAN_LAVA_DEPOSITS,
} from "../src/bermuda_titan_lava_deposits.js";
import {
  createTitanLavaPool,
  createTitanLavaSheet,
  titanLavaContact,
} from "../src/bermuda_titan_hazards.js";

const floorAt = (x, z) => 0.04 * x - 0.12 * z;
const makeStream = (serial) => {
  const x = 74 + serial * 16,
    z = serial * 3;
  const site = {
    id: "bed" + serial,
    sector: "east",
    impact: { x, y: floorAt(x, z) + 0.12, z },
    floorAt,
  };
  const sheet = createTitanLavaSheet(
    { x: 0, y: 28, z: 0 },
    { x: 1, y: 0, z: 0 },
    site,
    { id: "stream" + serial, seed: serial, width: 32 },
  );
  return { id: sheet.id, sheet, site, blocked: false, stopTime: null };
};

test("Four wet landings remain separate and a fifth only replaces the oldest cooled bed", () => {
  const deposits = createTitanLavaDeposits({
    createGeometry: createTitanLavaPool,
  });
  const streams = Array.from({ length: 5 }, (_, i) => makeStream(i));
  for (const stream of streams.slice(0, 4))
    deposits.land(stream, stream.site, 0);
  const hot = deposits.step(0, 1, "open");
  assert.equal(hot.length, TITAN_LAVA_DEPOSITS.maxPools);
  assert.equal(deposits.roomFor(streams[4].site.id), false);
  deposits.land(streams[4], streams[4].site, 0);
  assert.ok(
    deposits
      .step(0, 1, "open")
      .every(
        (p) =>
          p.harmful && p.stage === "molten" && p.siteId !== streams[4].site.id,
      ),
  );
  streams[0].stopTime = 0;
  const [cooled] = deposits.step(11, 1, "open");
  assert.equal(cooled.age, 10);
  assert.equal(cooled.stage, "basalt");
  assert.equal(cooled.temperature, 0);
  assert.equal(cooled.incandescence, 0);
  assert.ok(cooled.opacity > 0);
  const n = Math.hypot(0.04, 1, 0.12);
  assert.ok(Math.abs(cooled.normal.y - 1 / n) < 1e-8);
  assert.ok(Math.abs(cooled.normal.x + 0.04 / n) < 1e-8);
  assert.ok(Math.abs(cooled.normal.z - 0.12 / n) < 1e-8);
  assert.ok(
    Math.abs(
      cooled.center.y - floorAt(cooled.center.x, cooled.center.z) - 0.12,
    ) < 1e-8,
  );
  assert.equal(deposits.roomFor(streams[4].site.id), true);
  deposits.land(streams[4], streams[4].site, 11);
  const retained = deposits.step(11, 1, "open");
  assert.equal(retained.length, 4);
  assert.ok(
    retained.every((p) => p.harmful && p.siteId !== streams[0].site.id),
  );
  assert.deepEqual(
    retained.slice(0, 3).map((p) => p.id),
    hot.slice(1).map((p) => p.id),
  );
  deposits.reset();
  assert.deepEqual(deposits.step(0, 1, "open"), []);
});

test("Only an arriving stream can reheat the same bed; live walls withhold covered damage", () => {
  let open = true;
  const deposits = createTitanLavaDeposits({
    createGeometry: createTitanLavaPool,
    cellClear: () => open,
  });
  const stream = makeStream(1);
  deposits.land(stream, stream.site, 0);
  stream.stopTime = 0;
  const [hot] = deposits.step(1, 1, 0);
  const [old] = deposits.step(11, 1, 0);
  assert.equal(old.harmful, false);
  const next = makeStream(1);
  next.id = "repeat";
  assert.equal(deposits.roomFor(next.site.id), true);
  assert.equal(deposits.step(12, 1, 0)[0].temperature, 0);
  deposits.land(next, next.site, 12);
  const [reheated] = deposits.step(12, 1, 0);
  assert.equal(reheated.id, hot.id);
  assert.equal(reheated.age, 0);
  assert.equal(reheated.harmful, true);
  assert.equal(reheated.temperature, 1);
  assert.deepEqual(reheated.center, old.center);
  open = false;
  assert.deepEqual(deposits.step(13, 1, 1), []);
  next.blocked = true;
  open = true;
  const [last] = deposits.step(34, 1, 2);
  assert.equal(last.stage, "basalt");
  assert.ok(last.opacity < 0.1);
  assert.deepEqual(deposits.step(36, 1, 2), []);
});

test("The retained pool sits at impact and the broad fleeting wash leaves clear side water", () => {
  for (const width of [18, 48, 64, 153, 180]) {
    const site = {
      id: "impact",
      impact: { x: 100, y: 0.12, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      floorAt: () => 0,
    };
    const sheet = createTitanLavaSheet(
      { x: 0, y: 30, z: 0 },
      { x: 1, y: 0, z: 0 },
      site,
      { width, seed: 1 },
    );
    const bed = createTitanLavaPool(sheet, { floorAt: site.floorAt });
    const across = bed.bounds.max.z - bed.bounds.min.z,
      down = bed.bounds.max.x - bed.bounds.min.x;
    assert.ok(
      across >= 13 && across <= 30,
      `footprint width ${across}, wash ${width}`,
    );
    assert.ok(down > 6 && down < 16, `footprint depth ${down}`);
    assert.ok(
      across / down < 3,
      "retained lava gathers in a pocket rather than a stripe",
    );
    assert.ok(
      Math.abs((bed.bounds.min.z + bed.bounds.max.z) * 0.5 - site.impact.z) < 4,
    );
    const sample =
      bed.vertices[
        Math.floor(bed.rows / 2) * bed.columns + Math.floor(bed.columns / 2)
      ];
    const body = { length: 0, radius: 0.04 };
    assert.ok(titanLavaContact([bed], sample, sample, body));
    if (width < 48) continue;
    const edgeCell = sheet.cells.find((c) => c.row === 13 && c.column === 0);
    const edge = edgeCell.vertices.reduce(
      (sum, p) => ({
        x: sum.x + p.x / 8,
        y: sum.y + p.y / 8,
        z: sum.z + p.z / 8,
      }),
      { x: 0, y: 0, z: 0 },
    );
    assert.ok(
      titanLavaContact([sheet], edge, edge, body),
      "the passing wide surge reaches its warned margin",
    );
    assert.equal(
      titanLavaContact([bed], edge, edge, body),
      false,
      "that margin carries no residual damage",
    );
  }
});
