import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { getRegionSpecies } from "../src/region_ecology.js";
import { amazonSeabedHeight } from "../src/amazon_config.js";
import {
  steerWithinHabitat,
  resolveCreatureMotion,
} from "../src/navigation.js";
import {
  turnSwimmingBody,
  createSwimmingSpacing,
} from "../src/swimming_spacing.js";
import { swimmingFloorHeight } from "../src/swimming_clearance.js";
import { swimmerRecoveryDirection } from "../src/swimmer_recovery.js";
import { isPositionBlocked } from "../src/collision.js";
import {
  canPredatorRetaliate,
  predatorBiteContact,
} from "../src/predator_combat.js";
import {
  constrainPredatorTerritory,
  predatorTerritory,
} from "../src/nursery_rules.js";

const species = getRegionSpecies("amazon").find(
  (entry) => entry.kind === "rootback_colossus",
);
const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8"),
  begin = source.indexOf(
    "    const steered = steerWithinHabitat(",
    source.indexOf("function updateEntities(dt)"),
  ),
  end = source.indexOf(
    "    if (species.benthic) {\n      const floorPoint",
    begin,
  );
assert.ok(
  begin > 0 && end > begin,
  "The actual ordinary movement block exists",
);
const execute = new Function(
  "environment",
  `let {${[
    "THREE",
    "entity",
    "mesh",
    "species",
    "habitat",
    "direction",
    "dt",
    "elapsed",
    "activeSeabedHeight",
    "hasRocks",
    "ocean",
    "swimmingSpacing",
    "moveSpeed",
    "previousHabitatPosition",
    "entityUnitVelocity",
    "predatorFacing",
    "Clamp",
    "activeWorld",
    "pushFromRocks",
    "constrainPredatorTerritory",
    "territory",
    "steerWithinHabitat",
    "resolveCreatureMotion",
    "turnSwimmingBody",
    "swimmingFloorHeight",
    "swimmerRecoveryDirection",
  ].join(",")}} = environment;
  const layeredSchool = false;
  ${source.slice(begin, end)}`,
);

const margin = Math.max(
  species.length * 0.28 + 2,
  species.length * species.swimClearance + 0.15,
);
const floorAt = (x, z) =>
  swimmingFloorHeight(x, z, species, amazonSeabedHeight, margin);

// 直接执行main的有界回转、真实河底/水层约束及最终朝向回退，没有复制另一套移动算法。
function simulate(
  dt,
  start,
  target,
  initialDirection,
  seconds = 6,
  options = {},
) {
  const profile = options.species || species,
    heightAt = options.heightAt || amazonSeabedHeight,
    colliders = options.colliders || [],
    mesh = options.mesh || new THREE.Group();
  mesh.userData.aquaticUpright = true;
  mesh.position.copy(start);
  mesh.rotation.set(
    0,
    Math.atan2(-initialDirection.x, -initialDirection.z),
    0,
    "YXZ",
  );
  const entity = {
    species: profile,
    mesh,
    chase: 4,
    populationIndex: 2,
    velocity: new THREE.Vector3(),
    hunter: { phase: "idle" },
  };
  const environment = {
    THREE,
    entity,
    mesh,
    species: profile,
    habitat: profile,
    direction: new THREE.Vector3(),
    dt,
    elapsed: 0,
    activeSeabedHeight: heightAt,
    hasRocks: false,
    ocean: { obstacles: [], navigationColliders: colliders, colliders },
    swimmingSpacing: createSwimmingSpacing(),
    moveSpeed: 25,
    previousHabitatPosition: new THREE.Vector3(),
    entityUnitVelocity: new THREE.Vector3(),
    predatorFacing: new THREE.Vector3(),
    Clamp: THREE.MathUtils.clamp,
    activeWorld: () => profile.worldBounds,
    pushFromRocks: () => {},
    constrainPredatorTerritory,
    territory: predatorTerritory(profile, 2),
    steerWithinHabitat,
    resolveCreatureMotion,
    turnSwimmingBody,
    swimmingFloorHeight,
    swimmerRecoveryDirection,
  };
  let closest = start.distanceTo(target),
    largestStep = 0,
    bites = 0;
  const positions = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    environment.elapsed = i * dt;
    environment.direction.copy(target).sub(mesh.position).normalize();
    const previous = mesh.position.clone(),
      previousForward = new THREE.Vector3(0, 0, -1).applyQuaternion(
        mesh.quaternion,
      );
    execute(environment);
    closest = Math.min(closest, mesh.position.distanceTo(target));
    largestStep = Math.max(largestStep, mesh.position.distanceTo(previous));
    assert.ok(
      mesh.position.y >=
        swimmingFloorHeight(
          mesh.position.x,
          mesh.position.z,
          profile,
          heightAt,
          Math.max(
            profile.length * 0.28 + 2,
            profile.length * profile.swimClearance + 0.15,
          ),
        ) -
          1e-8,
    );
    assert.ok(mesh.position.y <= -4);
    assert.equal(
      isPositionBlocked(mesh.position, {
        radius: Math.max(0.45, profile.length * profile.swimClearance),
        forward: entity.velocity,
        length: profile.length,
        colliders,
      }),
      false,
    );
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      mesh.quaternion,
    );
    if (
      canPredatorRetaliate(30, profile.length) &&
      predatorBiteContact({
        previousPredator: previous,
        predator: mesh.position,
        previousPredatorForward: previousForward,
        predatorForward: forward,
        predatorLength: profile.length,
        previousPlayer: target,
        player: target,
        playerForward: new THREE.Vector3(1, 0, 0),
        playerLength: 30,
        edible: true,
      })
    )
      bites++;
    options.onFrame?.(entity, previous, i);
    positions.push(mesh.position.clone());
  }
  return { entity, positions, closest, largestStep, bites };
}

for (const dt of [1 / 20, 1 / 30, 1 / 60])
  test(`Actual ordinary Rootback reverses away from a real Serpent Pool slope at ${1 / dt} Hz`, () => {
    const start = new THREE.Vector3(-620, floorAt(-620, -1490) + 0.05, -1490),
      target = start.clone().add(new THREE.Vector3(60, 12, 0)),
      playerFloor = swimmingFloorHeight(
        target.x,
        target.z,
        { ...species, length: 30 },
        amazonSeabedHeight,
        13.65,
      );
    assert.ok(
      target.y > playerFloor,
      "The thirty-metre player's target is valid water",
    );
    const result = simulate(dt, start, target, new THREE.Vector3(-1, 0, 0));
    assert.ok(
      result.closest < 25,
      `The real ordinary chain must close a legal sixty-metre pursuit: ${result.closest}`,
    );
    assert.ok(result.largestStep <= 25 * dt + 1e-5);
    assert.ok(
      result.bites > 0,
      "Normal swept retaliation can reach the thirty-metre player",
    );
  });

test("An overhead quarry does not keep the Rootback burrowing into an unachievable slope", () => {
  const start = new THREE.Vector3(-620, floorAt(-620, -1490) + 0.05, -1490),
    target = start.clone().add(new THREE.Vector3(0, 90, 0)),
    result = simulate(1 / 30, start, target, new THREE.Vector3(-1, 0, 0));
  assert.ok(result.entity.mesh.position.distanceTo(start) > 15);
  assert.ok(result.largestStep <= 25 / 30 + 1e-5);
});

test("A genuinely enclosed ordinary hunter retains every complete wall and makes no escape teleport", () => {
  const centre = new THREE.Vector3(0, -60, -1490),
    colliders = [
      {
        type: "box",
        x: -22,
        y: -60,
        z: -1490,
        halfSize: { x: 1, y: 60, z: 40 },
      },
      {
        type: "box",
        x: 22,
        y: -60,
        z: -1490,
        halfSize: { x: 1, y: 60, z: 40 },
      },
      { type: "box", x: 0, y: -60, z: -1512, halfSize: { x: 40, y: 60, z: 1 } },
      { type: "box", x: 0, y: -60, z: -1468, halfSize: { x: 40, y: 60, z: 1 } },
    ],
    result = simulate(
      1 / 30,
      centre,
      new THREE.Vector3(-70, -60, -1560),
      new THREE.Vector3(-1, 0, 0),
      6,
      { heightAt: () => -100, colliders },
    );
  assert.ok(
    result.positions.every(
      (p) => Math.abs(p.x) < 10 && Math.abs(p.z + 1490) < 10,
    ),
  );
  assert.ok(result.largestStep <= 25 / 30 + 1e-5);
  assert.ok(result.closest > 60);
});

for (const kind of ["purussaurus", "titanoboa"])
  test(`The same slope recovery remains reachable for upright ordinary ${kind}`, () => {
    const profile = getRegionSpecies("amazon").find(
        (entry) => entry.kind === kind,
      ),
      ownFloor = swimmingFloorHeight(
        -620,
        -1490,
        profile,
        amazonSeabedHeight,
        Math.max(
          profile.length * 0.28 + 2,
          profile.length * profile.swimClearance + 0.15,
        ),
      ),
      start = new THREE.Vector3(-620, ownFloor + 0.05, -1490),
      target = start.clone().add(new THREE.Vector3(60, 12, 0)),
      result = simulate(1 / 30, start, target, new THREE.Vector3(-1, 0, 0), 6, {
        species: profile,
      });
    assert.ok(result.closest < 25);
    assert.ok(result.largestStep <= 25 / 30 + 1e-5);
  });

test("Ordinary projection recovery preserves reachable tangents and committed attacks", () => {
  const entity = {
      species,
      mesh: { userData: { aquaticUpright: true } },
      hunter: { phase: "idle" },
    },
    projected = { x: 0.02, y: 0.9996, z: 0.02 },
    intended = { x: 1, y: 0.1, z: 0 };
  assert.notStrictEqual(
    swimmerRecoveryDirection(entity, projected, intended),
    projected,
  );
  for (const phase of ["windup", "active"]) {
    entity.hunter.phase = phase;
    assert.strictEqual(
      swimmerRecoveryDirection(entity, projected, intended),
      projected,
    );
  }
  entity.hunter.phase = "idle";
  const tangent = { x: 1, y: 0.1, z: 0 };
  assert.strictEqual(
    swimmerRecoveryDirection(entity, tangent, intended),
    tangent,
  );
});
