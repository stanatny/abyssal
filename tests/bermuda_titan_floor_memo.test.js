import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createBermudaTitanQuest } from "../src/bermuda_titan_quest.js";

const away = new THREE.Vector3(90, -100, 90);
const layout = () => ({
  seals: [
    { id: "wave", point: [-40, -100, 25] },
    { id: "bone", point: [40, -100, 25] },
    { id: "flame", point: [40, -100, -60] },
  ],
  tablet: [-40, -100, 50],
  relic: [0, -100, -55],
  mouth: [0, -100, 0],
  direction: [0, 0, -1],
  range: 100,
});

function fixture(t, { immutableFloor = false, seed = 1, ...extra } = {}) {
  let reads = 0;
  const floor = extra.floor || (() => -170),
    heightAt = (x, z) => {
      reads++;
      return floor(x, z);
    },
    quest = createBermudaTitanQuest(new THREE.Group(), {
      layout: layout(),
      heightAt,
      immutableFloor,
      hazardSeed: seed,
      hazardSites: [
        {
          id: "test_floor",
          impact: { x: 0, y: -169.8, z: -65 },
          normal: { x: 0, y: 1, z: 0 },
          roof: { x: 0, y: -60, z: -65 },
          sector: "cradle",
          floorAt: floor,
        },
      ],
      ...extra,
    });
  t.after(() => quest.dispose());
  return { quest, reads: () => reads };
}

function step(quest, dt = 0.12, position = away) {
  return quest.step(dt, {
    position,
    previous: position,
    playerLength: 3,
  });
}

test("Immutable floor memo preserves seeded native hazard cycles while avoiding repeated exact terrain reads", (t) => {
  for (const seed of [1, 7, 23]) {
    const live = fixture(t, { seed }),
      memo = fixture(t, { seed, immutableFloor: true }),
      phases = new Set(),
      geometry = new Set();
    charging(live.quest);
    charging(memo.quest);
    let damage = 0;
    for (let i = 0; i < 280; i++) {
      const impact = live.quest.hazards.lava.pools[0]?.geometry.impact,
        position = impact
          ? new THREE.Vector3(impact.x, impact.y + 0.5, impact.z)
          : away,
        a = step(live.quest, 0.12, position),
        b = step(memo.quest, 0.12, position);
      assert.deepEqual(b, a, `${seed}/${i}: original events and damage`);
      assert.deepEqual(memo.quest.state, live.quest.state);
      assert.deepEqual(memo.quest.hazards, live.quest.hazards);
      phases.add(live.quest.state.phase);
      geometry.add(live.quest.hazards.lava.phase);
      damage += a.filter((event) => event.damage).length;
    }
    assert.deepEqual([...phases].sort(), ["breath", "charging", "cooldown"]);
    assert.ok(live.quest.state.cycles >= 2);
    assert.ok(geometry.has("active") && geometry.has("cooling"));
    assert.ok(damage > 0, "Parity includes actual lava damage events");
    assert.ok(
      live.reads() > 10000,
      "The original exact floor path is exercised",
    );
    assert.ok(
      memo.reads() < live.reads() * 0.7,
      `${seed}: ${memo.reads()} memo reads vs ${live.reads()} original reads`,
    );
    t.diagnostic(
      `${seed}: ${memo.reads()} memo / ${live.reads()} live floor reads`,
    );
  }
});

function charging(quest) {
  Object.assign(quest.state, {
    relicHeld: true,
    sleeping: false,
    phase: "charging",
    phaseDuration: 2.5,
    remaining: 2,
  });
}

test("Immutable floor reads never replace current dynamic bodies or changed static cover", (t) => {
  const pairs = [false, true].map((immutableFloor) => {
    let blocked = false,
      bodyQueries = 0;
    const colliders = [],
      solid = {
        type: "box",
        x: 0,
        y: -135,
        z: -40,
        halfSize: new THREE.Vector3(200, 200, 200),
      },
      data = fixture(t, {
        immutableFloor,
        colliders,
        dynamicContacts(a, b, dimensions) {
          if (dimensions.padding === 0.25) bodyQueries++;
          return blocked ? [solid] : [];
        },
      });
    charging(data.quest);
    return {
      ...data,
      colliders,
      solid,
      block: (value) => (blocked = value),
      bodyQueries: () => bodyQueries,
    };
  });
  const [live, memo] = pairs;
  const same = () => {
    const a = step(live.quest),
      b = step(memo.quest);
    assert.deepEqual(b, a);
    assert.deepEqual(memo.quest.hazards, live.quest.hazards);
    assert.equal(memo.bodyQueries(), live.bodyQueries());
  };
  same();
  assert.equal(memo.quest.hazards.lava.warningSheets.length, 1);
  const before = memo.bodyQueries();
  for (const data of pairs) {
    data.block(true);
    data.quest.setBreath({
      mouth: [0.5, -100, 0],
      direction: [0, 0, -1],
      range: 100,
    });
  }
  same();
  assert.ok(
    memo.bodyQueries() > before,
    "The changed pose still queries live bodies",
  );
  assert.equal(memo.quest.hazards.lava.warningSheets.length, 0);
  for (const data of pairs) {
    data.block(false);
    data.colliders.push(data.solid);
  }
  same();
  assert.equal(memo.quest.hazards.lava.warningSheets.length, 0);
  for (const data of pairs) data.colliders.length = 0;
  same();
  assert.equal(memo.quest.hazards.lava.warningSheets.length, 1);
});

test("A generic live floor responds to changed height without the immutable opt-in", (t) => {
  let floor = -170;
  const colliders = [],
    data = fixture(t, { floor: () => floor, colliders });
  charging(data.quest);
  step(data.quest);
  assert.equal(data.quest.hazards.lava.warningSheets.length, 1);
  const reads = data.reads();
  floor = -90;
  colliders.push({ type: "sphere", x: 1000, y: 1000, z: 1000, radius: 1 });
  step(data.quest);
  assert.ok(data.reads() > reads);
  assert.equal(data.quest.hazards.lava.warningSheets.length, 0);
});

test("Reset rereads the same exact floor and disposal cannot restart terrain work", (t) => {
  const data = fixture(t, { immutableFloor: true });
  charging(data.quest);
  step(data.quest, 0);
  const first = structuredClone(data.quest.hazards),
    reads = data.reads();
  assert.ok(reads > 1000);
  data.quest.reset({ seed: 1 });
  charging(data.quest);
  step(data.quest, 0);
  assert.deepEqual(data.quest.hazards, first);
  assert.equal(data.reads() - reads, reads);
  data.quest.dispose();
  const disposedReads = data.reads();
  assert.deepEqual(step(data.quest), []);
  data.quest.update(1, away);
  data.quest.reset({ seed: 1 });
  assert.equal(data.reads(), disposedReads);
});

function translatedFixture(
  t,
  { floor = () => -170, siteFloor = floor, ...options } = {},
) {
  let offset = 0;
  const data = fixture(t, {
    ...options,
    floor,
    hazardSites: () => [
      {
        id: "moving_test_floor",
        impact: { x: offset, y: -169.8, z: -65 },
        normal: { x: 0, y: 1, z: 0 },
        roof: { x: offset, y: -60, z: -65 },
        sector: "cradle",
        floorAt: siteFloor,
      },
    ],
  });
  charging(data.quest);
  return {
    ...data,
    select(x) {
      offset = x;
      data.quest.state.cycles++;
      charging(data.quest);
      data.quest.setBreath({
        mouth: [offset, -100, 0],
        direction: [0, 0, -1],
        range: 100,
      });
      return step(data.quest, 0);
    },
  };
}

test("Exact cell keys keep subnanometre coordinate differences against the same immutable terrain", (t) => {
  const probe = translatedFixture(t);
  probe.select(0);
  const original = probe.quest.hazards.lava.warningSheets[0],
    target = original.cells[0].vertices[0],
    epsilon = 1e-9,
    floor = (x, z) =>
      x > target.x + epsilon * 0.25 &&
      x < target.x + epsilon * 1.75 &&
      Math.abs(z - target.z) < epsilon * 0.25
        ? target.y + 5
        : -170,
    live = translatedFixture(t, { floor, siteFloor: () => -170 }),
    memo = translatedFixture(t, {
      floor,
      siteFloor: () => -170,
      immutableFloor: true,
    });
  live.select(0);
  memo.select(0);
  assert.deepEqual(memo.quest.hazards, live.quest.hazards);
  assert.equal(memo.quest.hazards.lava.warningSheets[0].width, original.width);
  live.select(epsilon);
  memo.select(epsilon);
  assert.deepEqual(memo.quest.hazards, live.quest.hazards);
  assert.ok(
    !live.quest.hazards.lava.warningSheets.length ||
      live.quest.hazards.lava.warningSheets[0].width < original.width,
    "The actual narrow raised point rejects the previous broad sheet",
  );
});

test("FIFO terrain storage evicts old cells after more than 2048 new complete volumes", (t) => {
  const seen = new Map(),
    floor = (x, z) => {
      const key = `${x}/${z}`;
      seen.set(key, (seen.get(key) || 0) + 1);
      return -170;
    },
    data = translatedFixture(t, { floor, immutableFloor: true }),
    cells = new Set(),
    record = () => {
      for (const cell of data.quest.hazards.lava.warningSheets[0].cells)
        cells.add(JSON.stringify([cell.allowLanding, cell.vertices]));
    };
  data.select(0);
  record();
  const target = data.quest.hazards.lava.warningSheets[0].cells[0].vertices[0],
    key = `${target.x}/${target.z}`;
  assert.ok(seen.has(key), "The exact lower triangle vertex was sampled");
  for (let i = 1; i <= 16; i++) {
    data.select(i * 400);
    record();
  }
  assert.ok(cells.size > 2048);
  const before = seen.get(key);
  data.select(0);
  assert.ok(
    seen.get(key) > before,
    "An old cell's true lower triangle is resampled after the bounded FIFO fills",
  );
});
