import test from "node:test";
import assert from "node:assert/strict";
import { createTitanLavaFlood } from "../src/bermuda_titan_flood.js";

import { BERMUDA_TITAN_RULES } from "../src/bermuda_titan_rules.js";

const duration = BERMUDA_TITAN_RULES.escapeDuration;
const at = (fraction) => duration * fraction;
const site = (id, x, z) => ({ id, impact: { x, y: 0.12, z } });
const floorAt = () => 0;
const contains = (p) =>
  p.x > -100 && p.x < 105 && Math.abs(p.z) < 72 && p.y > 0 && p.y < 200;
const wall = (a, b) => (a.x < 15 && b.x > 15) || (b.x < 15 && a.x > 15);
const advance = (f, start, end) => {
  for (let t = start; t < end; t += 0.5) f.step(t);
  return f.step(end);
};
test("The same world-space bed persists between salvos, backs up against rock and climbs in stages beneath the player", () => {
  const f = createTitanLavaFlood({ floorAt, contains, blocked: wall });
  assert.equal(advance(f, 0, at(1 / 6)).wetArea, 0);
  f.land(site("south", -18, 0), at(1 / 6));
  const shallow = advance(f, at(1 / 6), at(1 / 3)),
    middle = advance(f, at(1 / 3), at(0.5));
  assert.ok(middle.wetArea > shallow.wetArea * 1.5);
  assert.ok(middle.level > shallow.level && middle.level < 12);
  assert.equal(middle.sources, 1);
  const point = { x: -18, y: 3, z: 0 },
    opposite = { x: 45, y: 3, z: 0 },
    high = { x: -18, y: 35, z: 0 };
  assert.ok(f.depthAt(point) > 0 && f.depthAt(high) < 0);
  assert.equal(f.depthAt(opposite), null);
  assert.ok(f.contact(point, point, { radius: 0.5 }));
  assert.equal(f.contact(opposite, opposite, { radius: 1 }), false);
  assert.equal(f.contact(high, high, { length: 30, radius: 3 }), false);
  assert.ok(
    middle.patches.every((tri) => tri.every((i) => middle.nodes[i].x < 15)),
  );
  assert.doesNotThrow(() => JSON.stringify(middle));
  f.land(site("south", -18, 0), at(8 / 15));
  f.land(site("north", 46, 0), at(8 / 15));
  const late = advance(f, at(8 / 15), at(0.9));
  assert.equal(late.sources, 2);
  assert.ok(late.wetArea > middle.wetArea && late.level > middle.level + 40);
  assert.ok(f.contact(high, high, { radius: 0.5 }));
  assert.ok(f.contact(opposite, opposite, { radius: 0.5 }));
  const deadline = advance(f, at(0.9), duration),
    first = f.step(duration, 0.25),
    last = f.step(duration, 1);
  assert.ok(first.level > deadline.level && last.level > first.level);
  assert.equal(f.step(duration, 1), last);
  assert.ok(
    last.nodes.every((n) => n.height <= n.roof && Number.isFinite(n.height)),
  );
  const outside = { x: 120, y: 2, z: 0 };
  assert.equal(f.contact(outside, outside, { radius: 0.5 }), false);
  f.reset();
  assert.equal(f.snapshot.patches.length, 0);
  assert.equal(f.contact(point, point, { radius: 1 }), false);
});
test("A low basin stays dry behind a tall sill until the upstream bed overtops it", () => {
  const f = createTitanLavaFlood({
    contains: (p) =>
      Math.abs(p.z) < 35 && p.x > -85 && p.x < 85 && p.y > 0 && p.y < 150,
    floorAt: (x) => (Math.abs(x) < 9.01 ? 55 : 0),
  });
  f.land(site("inlet", -35, 0), at(1 / 6));
  advance(f, at(1 / 6), at(0.6));
  assert.equal(
    f.contact({ x: 45, y: 1, z: 0 }, { x: 45, y: 1, z: 0 }, { radius: 0.4 }),
    false,
  );
  const end = advance(f, at(0.6), at(0.997));
  assert.ok(end.level > 55);
  assert.equal(
    f.contact({ x: 45, y: 1, z: 0 }, { x: 45, y: 1, z: 0 }, { radius: 0.4 }),
    true,
  );
});
