import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { getRegionSpecies } from "../src/region_ecology.js";
import { WORLD } from "../src/world_config.js";
import {
  steerWithinHabitat,
  resolveCreatureMotion,
} from "../src/navigation.js";
import {
  createSwimmingSpacing,
  turnSwimmingBody,
} from "../src/swimming_spacing.js";
import { createAerialSpacing } from "../src/aerial_flocks.js";
import { swimmerRecoveryDirection } from "../src/swimmer_recovery.js";
import { swimmingFloorHeight } from "../src/swimming_clearance.js";
import { isPositionBlocked, segmentBlocked } from "../src/collision.js";
import {
  steerGroundTerrain,
  resolveGroundTerrain,
  commitGroundTerrain,
  groundCreatureProfile,
  groundTerrainPose,
} from "../src/ground_navigation.js";
import {
  stepGroundCreature,
  stepGroundHeading,
  trackGroundProgress,
  uprightHeadingQuaternion,
} from "../src/ground_creatures.js";
import {
  updateCreatureAttitude,
  creaturePitchLimit,
} from "../src/creature_attitude.js";
import { createCreature } from "../src/creatures.js";
const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const begin = source.indexOf(
  "    const steered = steerWithinHabitat(",
  source.indexOf("function updateEntities(dt)"),
);
const end = source.indexOf("    mesh.userData.updateRareShimmer?.(", begin);
if (begin < 0 || end < begin) throw Error("Actual movement block absent");
const run = new Function("env", `with (env) { ${source.slice(begin, end)} }`);
const categories = (s) =>
  s.groundbound
    ? "ground"
    : s.benthic
      ? "benthic"
      : s.flying
        ? "air"
        : s.kind === "flying_fish"
          ? "flying_fish"
          : s.swimClearance > 0
            ? "wide_swim"
            : "swim";

function simulate(region, original, scenario, dt = 1 / 30) {
  const s = { ...original };
  const world = s.worldBounds || WORLD;
  const midY = -(s.depthMin + s.depthMax) / 2;
  const center = new THREE.Vector3(
    (world.minX + world.maxX) / 2,
    midY,
    (world.minZ + world.maxZ) / 2,
  );
  let floor = s.benthic
    ? midY - (s.floorOffset || 0)
    : midY - Math.max(40, s.length * 3);
  if (s.groundbound) {
    floor = Math.max(20, s.minimumGroundHeight || 0) + 5;
    Object.assign(
      s,
      groundCreatureProfile(createCreature(s.kind, s.length), s.length),
    );
  }
  const heightAt = () => floor;
  const mesh = [
    "veil_glider",
    "pool_hujiao",
    "ceto_serpent",
    "megalodon",
  ].includes(s.kind)
    ? createCreature(s.kind, s.length)
    : new THREE.Group();
  mesh.userData.aquaticUpright = true;
  mesh.position.copy(center);
  if (s.groundbound)
    mesh.position.y = groundTerrainPose(
      center,
      { x: 0, y: 0, z: -1 },
      s,
      heightAt,
    ).y;
  const skin = mesh.userData.hfRig?.mesh,
    nose = [];
  if (skin) {
    const p = skin.geometry.attributes.position;
    for (let j = 0; j < p.count; j++)
      if (
        p.getZ(j) < -0.42 &&
        Math.abs(p.getX(j)) < 0.08 &&
        Math.abs(p.getY(j)) < 0.12
      )
        nose.push(j);
  }
  let noseOverlaps = 0;
  const nosePoint = new THREE.Vector3();
  const entity = {
    species: s,
    mesh,
    chase: 0,
    populationIndex: 0,
    heading: 0,
    seed: 0,
    hiddenFor: 0,
    velocity: new THREE.Vector3(0, 0, -1),
    hunter: { phase: "idle" },
    groundState: s.groundbound
      ? { phase: "walk", safeDirection: { x: 0, y: 0, z: -1 } }
      : undefined,
  };
  const radius = Math.max(0.45, s.length * (s.swimClearance ?? 0.18));
  const distance = Math.max(s.length * 0.7 + radius + 3, 5),
    wallZ = center.z - distance;
  let colliders = [];
  let dynamic = [];
  const box = (x, z, hx, hz) => ({
    type: "box",
    x,
    y: mesh.position.y,
    z,
    halfSize: { x: hx, y: Math.max(50, s.length * 3), z: hz },
  });
  if (scenario === "front_wall" || scenario === "temporary")
    colliders = [box(center.x, wallZ, Math.max(15, s.length * 1.5), 1)];
  if (scenario === "temporary") {
    dynamic = colliders;
    colliders = [];
  }
  if (scenario === "narrow_channel") {
    const half = radius + Math.max(0.6, s.length * 0.04);
    colliders = [
      box(center.x - half - 1, center.z, 1, 100),
      box(center.x + half + 1, center.z, 1, 100),
    ];
  }
  if (scenario === "corner")
    colliders = [
      box(center.x, wallZ, Math.max(15, s.length * 1.5), 1),
      box(center.x - distance, center.z, 1, Math.max(15, s.length * 1.5)),
    ];
  if (scenario === "world_edge") {
    mesh.position.x = world.maxX - 8.05;
    mesh.position.z = world.minZ + 8.05;
  }
  const blocked = (p, d) =>
    isPositionBlocked(p, {
      radius: Math.max(0.45, s.length * 0.18),
      length: s.length,
      forward: d,
      colliders: [...colliders, ...dynamic],
    });
  entity.groundBlocked = blocked;
  const env = {
    blockedBetween: (a, b, r) =>
      segmentBlocked(a, b, [...colliders, ...dynamic], r),
    layeredSchool: false,
    tailFollowing: false,
    THREE,
    entity,
    mesh,
    species: s,
    habitat: s,
    direction: new THREE.Vector3(),
    dt,
    elapsed: 0,
    activeSeabedHeight: heightAt,
    activeGroundHeight: heightAt,
    hasRocks: false,
    ocean: {
      obstacles: [],
      navigationColliders: colliders,
      dynamicContacts: () => dynamic,
    },
    swimmingSpacing: createSwimmingSpacing(),
    aerialSpacing: createAerialSpacing(),
    moveSpeed: s.speed || 5,
    previousHabitatPosition: new THREE.Vector3(),
    entityUnitVelocity: new THREE.Vector3(),
    predatorFacing: new THREE.Vector3(),
    entityOrientation: new THREE.Quaternion(),
    Clamp: THREE.MathUtils.clamp,
    activeWorld: () => world,
    pushFromRocks: () => {},
    constrainPredatorTerritory: () => {},
    territory: null,
    steerWithinHabitat,
    resolveCreatureMotion,
    turnSwimmingBody,
    swimmingFloorHeight,
    swimmerRecoveryDirection,
    steerGroundTerrain,
    resolveGroundTerrain,
    commitGroundTerrain,
    stepGroundCreature,
    stepGroundHeading,
    trackGroundProgress,
    uprightHeadingQuaternion,
    updateCreatureAttitude,
    creaturePitchLimit,
    effects: { flash() {} },
    notify() {},
    distance: Infinity,
    position: new THREE.Vector3(0, -20, 70),
  };
  const initial = mesh.position.clone(),
    heading = new THREE.Vector3(0, 0, -1);
  if (scenario === "world_edge") heading.set(1, 0, -1).normalize();
  entity.velocity.copy(heading);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), heading);
  const initialQuaternion = mesh.quaternion.toArray();
  let renderedPoseOverlaps = 0;
  let travel = 0,
    postReleaseTravel = 0,
    maxStall = 0,
    stall = 0,
    largestStep = 0;
  const seconds = scenario === "temporary" ? 14 : 12;
  for (let i = 0; i < (dt > 0 ? Math.round(seconds / dt) : 1); i++) {
    env.elapsed = i * dt;
    if (scenario === "temporary" && env.elapsed >= 4) dynamic = [];
    env.direction.copy(heading);
    const previous = mesh.position.clone();
    run(env);
    if (nose.length) {
      mesh.updateMatrixWorld(true);
      skin.skeleton?.update();
      for (const j of nose) {
        skin.getVertexPosition(j, nosePoint);
        nosePoint.applyMatrix4(skin.matrixWorld);
        if (
          [...colliders, ...dynamic].some(
            (c) =>
              c.type === "box" &&
              Math.abs(nosePoint.x - c.x) < c.halfSize.x - 1e-6 &&
              Math.abs(nosePoint.y - c.y) < c.halfSize.y - 1e-6 &&
              Math.abs(nosePoint.z - c.z) < c.halfSize.z - 1e-6,
          )
        )
          noseOverlaps++;
      }
    }
    const moved = mesh.position.distanceTo(previous);
    travel += moved;
    largestStep = Math.max(largestStep, moved);
    if (env.elapsed >= 4) postReleaseTravel += moved;
    stall = moved < 1e-5 ? stall + dt : 0;
    maxStall = Math.max(stall, maxStall);
    if (
      !s.benthic &&
      !s.groundbound &&
      !s.flying &&
      isPositionBlocked(mesh.position, {
        radius,
        length: s.swimClearance > 0 ? s.length : s.length / 0.84,
        forward: new THREE.Vector3(0, 0, -1).applyQuaternion(mesh.quaternion),
        colliders: [...colliders, ...dynamic],
      })
    )
      renderedPoseOverlaps++;
    if (![...mesh.position, ...mesh.quaternion].every(Number.isFinite))
      throw Error("Nonfinite " + s.kind);
  }
  return {
    region,
    kind: s.kind,
    category: categories(s),
    scenario,
    dt,
    length: s.length,
    speed: s.speed,
    travel,
    postReleaseTravel,
    maxStall,
    largestStep,
    noseOverlaps,
    noseVertices: nose.length,
    renderedPoseOverlaps,
    start: initial.toArray(),
    end: mesh.position.toArray(),
    initialQuaternion,
    finalQuaternion: mesh.quaternion.toArray(),
  };
}

// 只抽取真实主循环的运动块；目标意图固定，地形/墙体为有界fixture，不宣称整图原生游玩。
for (const [region, kind] of [
  ["europa", "veil_glider"],
  ["penglai", "pool_hujiao"],
  ["odyssey", "ceto_serpent"],
])
  for (const dt of [1 / 20, 1 / 30, 1 / 60])
    test(`ordinary ${kind} keeps final heading and core nose outside an inner corner at ${1 / dt} Hz`, () => {
      const s = getRegionSpecies(region).find((s) => s.kind === kind);
      const r = simulate(region, s, "corner", dt);
      assert.equal(
        r.renderedPoseOverlaps,
        0,
        "collision must accept the final model heading, including nose envelope",
      );
      assert.ok(r.noseVertices > 0, "real opaque head vertices were sampled");
      assert.equal(
        r.noseOverlaps,
        0,
        "actual core head geometry must remain outside both walls",
      );
      assert.ok(
        r.travel > s.speed * 4,
        "a safe tangent must remain usable instead of freezing the swimmer",
      );
      assert.ok(r.maxStall < 2);
    });
test("bodyLength defaults to legacy contact and extends broad-phase for a real nose", () => {
  const s = { length: 10, speed: 5, depthMin: 10, depthMax: 90 };
  const a = { x: 0, y: -40, z: -74.9 },
    b = { x: 0, y: -40, z: -75.2 },
    d = { x: 0, y: 0, z: -1 };
  const opts = {
    heightAt: () => -100,
    colliders: [
      {
        type: "sphere",
        x: 0,
        y: -40,
        z: -80.55,
        radius: 0.5,
      },
    ],
  };
  const legacy = resolveCreatureMotion(a, b, d, s, opts);
  assert.deepEqual(
    resolveCreatureMotion(a, b, d, s, { ...opts, bodyLength: 10 }),
    legacy,
  );
  assert.equal(legacy, null, "old 0.42L envelope does not reach this wall");
  const extended = resolveCreatureMotion(a, b, d, s, {
    ...opts,
    bodyLength: 10 / 0.84,
  });
  assert.ok(
    extended?.blocked,
    "broad-phase must include a wall reached only by the full nose",
  );
  assert.ok(extended.position.z > b.z);
});
test("all nineteen registered movement representatives resume after a temporary body leaves", () => {
  let count = 0;
  for (const region of [
    "hawaii",
    "atlantis",
    "bermuda",
    "mariana",
    "europa",
    "amazon",
    "penglai",
    "odyssey",
  ]) {
    const reps = new Map();
    for (const s of getRegionSpecies(region)) {
      const c = categories(s);
      if (c === "flying_fish") continue;
      if (!reps.has(c) || s.length > reps.get(c).length) reps.set(c, s);
    }
    for (const s of reps.values()) {
      const r = simulate(region, s, "temporary");
      assert.ok(
        r.postReleaseTravel > s.speed * 5,
        `${region}/${s.kind} must resume`,
      );
      assert.ok(r.maxStall < 2, `${region}/${s.kind} must not deadlock`);
      assert.equal(r.renderedPoseOverlaps, 0);
      count++;
    }
  }
  assert.equal(count, 19);
});
test("paused ordinary motion preserves its position and model orientation", () => {
  const s = getRegionSpecies("odyssey").find((s) => s.kind === "ceto_serpent");
  const r = simulate("odyssey", s, "front_wall", 0);
  assert.equal(r.travel, 0);
  assert.deepEqual(r.end, r.start);
  assert.deepEqual(r.finalQuaternion, r.initialQuaternion);
});
