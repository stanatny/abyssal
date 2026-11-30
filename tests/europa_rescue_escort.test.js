import test from "node:test";
import assert from "node:assert/strict";
import {
  EUROPA_ESCORT_BODY,
  createEuropaRescueEscort,
  eligibleEuropaEscortHunter,
  selectEuropaEscortHunters,
  europaEscortBiteContact,
} from "../src/europa_rescue_escort.js";
import { isPositionBlocked } from "../src/collision.js";

const p = (x, y = -100, z = -500) => ({ x, y, z });
const forward = p(1, 0, 0);
const wall = (x, z, hx, hz) => ({
  type: "box",
  x,
  y: -100,
  z,
  halfSize: { x: hx, y: 25, z: hz },
});
function follow(escort, points, frames = 80) {
  for (const playerPosition of points) {
    for (let i = 0; i < frames; i++)
      escort.step(0.04, {
        playerPosition,
        playerForward: forward,
        playerLength: 25,
      });
  }
}

test("docked pod waits for actual player clearance and never jumps behind the player", () => {
  const escort = createEuropaRescueEscort();
  escort.reset(p(0), forward);
  escort.start(p(12));
  follow(escort, [p(20)], 100);
  assert.equal(escort.position.x, 0);
  follow(escort, [p(70)], 1);
  assert.ok(escort.position.x > 0 && escort.position.x <= 16 * 0.04 + 1e-6);
  assert.equal(escort.snapshot().waiting, false);
});

test("resolved breadcrumbs round an actual wall corner rather than cutting through it", () => {
  const colliders = [wall(0, -500, 1, 10)];
  const escort = createEuropaRescueEscort({ colliders, trailDistance: 8 });
  escort.reset(p(-15, -100, -500), p(0, 0, 1));
  escort.start(p(-15, -100, -495));
  for (const playerPosition of [
    p(-15, -100, -480),
    p(15, -100, -480),
    p(15, -100, -520),
  ]) {
    for (let i = 0; i < 130; i++) {
      const before = escort.position.clone();
      escort.step(0.04, { playerPosition, playerLength: 0 });
      assert.ok(before.distanceTo(escort.position) <= 16 * 0.04 + 1e-6);
      assert.equal(
        isPositionBlocked(escort.position, {
          colliders,
          ...EUROPA_ESCORT_BODY,
          forward: escort.forward,
        }),
        false,
      );
    }
  }
  assert.ok(
    escort.position.x > 10 && escort.position.z < -500,
    JSON.stringify(escort.snapshot()),
  );
});

test("a blocked dock connection waits unless an authored clear route joins the real player trail", () => {
  const colliders = [wall(0, -500, 1, 10)];
  const blocked = createEuropaRescueEscort({ colliders, trailDistance: 8 });
  blocked.reset(p(-15), p(0, 0, 1));
  blocked.start(p(30));
  follow(blocked, [p(30)], 100);
  assert.ok(blocked.position.x < -3);
  const routed = createEuropaRescueEscort({
    colliders,
    trailDistance: 8,
    route: [p(-15), p(-15, -100, -480), p(30, -100, -480), p(30)],
  });
  routed.reset(p(-15), p(0, 0, 1));
  routed.start(p(30));
  follow(routed, [p(30)], 300);
  assert.ok(routed.position.x > 20, JSON.stringify(routed.snapshot()));
});

test("blocked motion cannot skip its waypoint, and pause/stop/reset retain bounded state", () => {
  const escort = createEuropaRescueEscort({
    maxBreadcrumbs: 32,
    trailDistance: 8,
  });
  escort.reset(p(0), forward);
  escort.start(p(10));
  for (let i = 1; i < 4000; i++) {
    escort.step(0.001, {
      playerPosition: p(
        i,
        -100 + Math.sin(i * 0.1),
        -500 + Math.sin(i * 0.4) * 8,
      ),
    });
    assert.ok(escort.snapshot().breadcrumbCount <= 32);
  }
  const stopped = escort.position.clone();
  escort.step(1, { active: false, playerPosition: p(20000) });
  assert.ok(escort.position.equals(stopped));
  escort.stop();
  follow(escort, [p(22000)], 30);
  assert.ok(escort.position.equals(stopped));
  escort.reset(p(5), forward);
  assert.equal(escort.snapshot().breadcrumbCount, 0);
  assert.equal(escort.snapshot().active, false);
  assert.ok(escort.position.equals(escort.previous));
});

test("capsule solver preserves supplied ground/ceiling and refuses recovery teleports", () => {
  const escort = createEuropaRescueEscort({
    bounds: { minY: -105, maxY: -95 },
    floorHeight: () => -102,
  });
  escort.reset(p(0), forward);
  escort.start(p(10));
  follow(escort, [p(80, -130)], 180);
  assert.ok(escort.position.y >= -102 && escort.position.y <= -95);
  const invalidRecovery = createEuropaRescueEscort({
    resolveBodyMotion: () => ({ position: p(999), recovered: true }),
  });
  invalidRecovery.reset(p(0), forward);
  invalidRecovery.start(p(50));
  follow(invalidRecovery, [p(100)], 30);
  assert.equal(invalidRecovery.position.x, 0);
});

test("physical final approach consumes the last trail slack only after the player reaches the beacon", () => {
  const escort = createEuropaRescueEscort();
  escort.reset(p(-100), forward);
  escort.start(p(-80));
  assert.equal(escort.approach(p(0)), false);
  follow(escort, [p(24)], 180);
  assert.ok(escort.position.x < 0);
  assert.ok(escort.approach(p(0)));
  for (let i = 0; i < 100; i++) {
    const before = escort.position.clone();
    escort.step(0.04, {
      playerPosition: p(24),
      playerForward: forward,
      playerLength: 25,
    });
    assert.ok(before.distanceTo(escort.position) <= 16 * 0.04 + 1e-6);
  }
  assert.ok(escort.position.distanceTo(p(0)) < 0.03);
  escort.reset(p(-100), forward);
  assert.equal(escort.snapshot().approaching, false);
});

test("final approach preserves blocked corners and never crosses the current player body", () => {
  const escort = createEuropaRescueEscort();
  escort.reset(p(-70), forward);
  escort.start(p(-50));
  follow(escort, [p(0)], 200);
  assert.ok(escort.approach(p(0)));
  follow(escort, [p(0)], 200);
  assert.ok(escort.position.x < -10);
  follow(escort, [p(24)], 200);
  assert.ok(escort.position.distanceTo(p(0)) <= 12);
});

const species = (overrides = {}) => ({
  kind: "rift_reaver",
  predator: true,
  hunterAbility: "shark",
  length: 29,
  depthMin: 80,
  depthMax: 180,
  hunterTerritory: { minX: -500, maxX: 500, minZ: -900, maxZ: -200 },
  worldBounds: { minX: -550, maxX: 550, minZ: -1000, maxZ: 0 },
  ...overrides,
});
const hunter = (x, overrides = {}) => ({
  species: species(),
  mesh: { position: p(x), visible: true },
  populationIndex: 0,
  hiddenFor: 0,
  ...overrides,
});

test("escort selection uses only two actual live nearby eligible hunters and retains bounded pursuit", () => {
  const a = hunter(30),
    b = hunter(40),
    c = hunter(50);
  const excluded = [
    hunter(10, { hiddenFor: 1 }),
    hunter(11, { disabled: true }),
    hunter(12, { dead: true }),
    hunter(13, {
      species: species({ kind: "electric_eel", hunterAbility: "river_shock" }),
    }),
    hunter(14, { species: species({ depthMin: 150 }) }),
  ];
  const selected = selectEuropaEscortHunters([c, ...excluded, b, a], {
    position: p(0),
  });
  assert.equal(selected.size, 2);
  assert.ok(selected.has(a) && selected.has(b));
  a.mesh.position.x = 220;
  assert.ok(
    selectEuropaEscortHunters(
      [a, b, c],
      { position: p(0) },
      { previous: selected },
    ).has(a),
  );
  a.mesh.position.x = 241;
  assert.equal(
    selectEuropaEscortHunters(
      [a, b, c],
      { position: p(0) },
      { previous: selected },
    ).has(a),
    false,
  );
  assert.equal(eligibleEuropaEscortHunter(b, { position: p(0, -250) }), false);
  assert.equal(
    eligibleEuropaEscortHunter(b, { position: p(0, -100, -50) }),
    false,
  );
  assert.equal(
    eligibleEuropaEscortHunter(hunter(0, { mesh: { position: p(600) } }), {
      position: p(0),
    }),
    false,
  );
  const hiddenByDistanceOnly = hunter(20, {
    mesh: { position: p(20), visible: false },
  });
  assert.equal(
    eligibleEuropaEscortHunter(hiddenByDistanceOnly, { position: p(0) }),
    true,
  );
});

function bite(overrides = {}) {
  return europaEscortBiteContact({
    previousPredator: p(-30),
    predator: p(-4),
    previousPredatorForward: forward,
    predatorForward: forward,
    predatorLength: 20,
    capsule: {
      position: p(0),
      previous: p(0),
      forward,
      previousForward: forward,
      ...EUROPA_ESCORT_BODY,
    },
    ...overrides,
  });
}

test("capsule contacts require actual swept forward mouth contact, not attack range", () => {
  assert.equal(bite().kind, "capsule");
  assert.equal(
    bite({
      predatorForward: p(-1, 0, 0),
      previousPredatorForward: p(-1, 0, 0),
    }),
    null,
  );
  assert.equal(bite({ previousPredator: p(-60), predator: p(-50) }), null);
  assert.equal(
    bite({ previousPredator: p(-30, -80), predator: p(-4, -80) }),
    null,
  );
  assert.equal(bite({ colliders: [wall(-8, -500, 0.5, 30)] }), null);
});

test("an actually intervening player body consumes the bite before the capsule, but a later body does not", () => {
  const player = {
    position: p(-13),
    previous: p(-13),
    forward: p(0, 0, 1),
    length: 25,
  };
  assert.equal(bite({ player }).kind, "player");
  assert.equal(
    bite({ player: { ...player, position: p(15), previous: p(15) } }).kind,
    "capsule",
  );
  assert.equal(
    bite({
      player: { ...player, position: p(-13, -60), previous: p(-13, -60) },
    }).kind,
    "capsule",
  );
});

test("actual sloped Europa wreck route physically escorts25/30/32m players and borrows only legally placed deep hunters", async () => {
  const THREE = await import("three");
  const { createEuropaOcean } = await import("../src/europa_ocean.js");
  const { resolveMotion, castBodySegment } = await import(
    "../src/collision.js"
  );
  const { bodyTerrainFloor } = await import("../src/terrain_contact.js");
  const { getRegionSpecies } = await import("../src/region_ecology.js");
  const { habitatPosition, initialSpeciesAnchor } = await import(
    "../src/ecosystem_population.js"
  );
  const ocean = createEuropaOcean(new THREE.Group());
  try {
    const route = ocean.rescue.art.route;
    const options = (forward, body) => ({
      ...body,
      forward,
      colliders: ocean.colliders,
      floorHeight: (x, z) =>
        bodyTerrainFloor(x, z, {
          ...body,
          forward,
          heightAt: ocean.heightAt,
          margin: 0.4,
        }),
    });
    const hunters = [];
    let seed = 28403;
    const random = () =>
      (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (const species of getRegionSpecies("europa").filter((s) =>
      ["rift_reaver", "void_siphon"].includes(s.kind),
    )) {
      const occupied = [];
      for (let i = 0; i < species.population; i++) {
        const position = habitatPosition(species, {
          heightAt: ocean.heightAt,
          colliders: ocean.colliders,
          populationIndex: i,
          anchor: initialSpeciesAnchor(species, i),
          occupied,
          random,
        });
        assert.ok(
          position,
          `${species.kind}:${i} must have its original legal habitat`,
        );
        occupied.push(position);
        hunters.push({
          species,
          populationIndex: i,
          hiddenFor: 0,
          mesh: { position },
        });
      }
    }
    for (const playerLength of [25, 30, 32]) {
      const escort = createEuropaRescueEscort({
        colliders: ocean.colliders,
        route,
        resolveBodyMotion: (a, b, heading, body) =>
          resolveMotion(a, b, options(heading, body)),
        castBodyMotion: (a, b, heading, body) =>
          castBodySegment(a, b, options(heading, body)),
      });
      escort.reset(route[0], route[1].clone().sub(route[0]).normalize());
      escort.start(route[1]);
      const playerPosition = route[1].clone(),
        playerForward = new THREE.Vector3();
      let selected = new Set(),
        encountered = new Set();
      const frame = () => {
        const before = escort.position.clone();
        escort.step(0.04, { playerPosition, playerForward, playerLength });
        assert.ok(before.distanceTo(escort.position) <= 0.640001);
        assert.equal(
          isPositionBlocked(escort.position, options(escort.forward, escort)),
          false,
        );
        selected = selectEuropaEscortHunters(hunters, escort, {
          previous: selected,
        });
        assert.ok(selected.size <= 2);
        for (const entity of selected) {
          assert.ok(
            eligibleEuropaEscortHunter(entity, escort, { radius: 240 }),
          );
          encountered.add(entity);
        }
      };
      for (const point of route.slice(2)) {
        playerForward.subVectors(point, playerPosition).normalize();
        for (
          let i = 0;
          i < 2000 && playerPosition.distanceTo(point) > 0.001;
          i++
        ) {
          playerPosition.lerp(
            point,
            Math.min(1, 0.4 / playerPosition.distanceTo(point)),
          );
          frame();
        }
      }
      const beacon = route.at(-1),
        aside = beacon.clone().add(new THREE.Vector3(0, 0, -12));
      playerForward.set(1, 0, 0);
      for (let i = 0; i < 100; i++) {
        if (playerPosition.distanceTo(aside) > 0.001)
          playerPosition.lerp(
            aside,
            Math.min(1, 0.4 / playerPosition.distanceTo(aside)),
          );
        frame();
      }
      assert.ok(escort.approach(beacon));
      for (
        let i = 0;
        i < 1000 && escort.position.distanceTo(beacon) > 0.03;
        i++
      )
        frame();
      assert.ok(
        escort.position.distanceTo(beacon) < 0.03,
        `${playerLength}m player must be able to guide physical arrival`,
      );
      assert.ok(
        [...encountered].some((e) => e.species.kind === "void_siphon"),
        "the real route must enter an original deep hunter's legal acquisition area",
      );
    }
  } finally {
    ocean.dispose();
  }
});
