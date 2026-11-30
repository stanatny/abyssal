import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import {
  createEuropaRescueEscort,
  EUROPA_ESCORT_BODY,
} from "../src/europa_rescue_escort.js";
import { isPositionBlocked } from "../src/collision.js";

const ocean = createEuropaOcean(new THREE.Group());
const rescue = ocean.rescue;
const player = { length: 25, dead: false, timedOut: false, won: false };
const guardian = { state: { validatedHits: 0, defeated: false } };
const options = (extra = {}) => ({
  player,
  guardian,
  position: rescue.sites.beacon,
  slow: false,
  capturePoints: [],
  blocked: () => false,
  ...extra,
});
test.after(() => ocean.dispose());
test.beforeEach(() => {
  Object.assign(player, {
    length: 25,
    dead: false,
    timedOut: false,
    won: false,
  });
  Object.assign(guardian.state, { validatedHits: 0, defeated: false });
  rescue.reset();
});
function defeat() {
  guardian.state.validatedHits = 1;
  rescue.step(0.04, options());
  guardian.state.validatedHits = 3;
  guardian.state.defeated = true;
  return rescue.step(0, options());
}
function frame(position, dt = 0.05) {
  rescue.beforeEntities(dt, {
    player,
    position,
    forward: new THREE.Vector3(0, 0, -1),
    entities: [],
    blocked: () => false,
  });
  return rescue.step(dt, options({ position }));
}

test("Guardian defeat starts a real departure without console contact or Slow, exactly once", () => {
  const events = defeat();
  assert.equal(rescue.state.phase, "escort");
  assert.equal(rescue.status.transportStage, "departing");
  assert.equal(
    events.filter((e) => e.kind === "rescue_phase" && e.phase === "escort")
      .length,
    1,
  );
  const dock = rescue.escort.position.clone();
  for (let i = 0; i < 100; i++) {
    const before = rescue.escort.position.clone();
    const repeated = frame(rescue.sites.beacon);
    assert.ok(before.distanceTo(rescue.escort.position) <= 16 * 0.05 + 0.03);
    assert.equal(
      repeated.some((e) => e.kind === "rescue_phase" && e.phase === "escort"),
      false,
    );
  }
  assert.ok(
    rescue.escort.position.distanceTo(dock) > 1,
    "The pod must physically leave while the player remains outside",
  );
  assert.equal(rescue.status.rescued, false);
});

test("A precleared guardian observed below eligibility still departs after growth, without a new counter", () => {
  player.length = 24.99;
  guardian.state.validatedHits = 3;
  guardian.state.defeated = true;
  rescue.step(0.04, options());
  assert.equal(rescue.state.phase, "idle");
  player.length = 25;
  rescue.step(0, options());
  assert.equal(rescue.status.transportStage, "departing");
  assert.equal(rescue.state.phase, "escort");
});

test("The authored exit reaches an outside waiting point; only a physical nearby meeting starts fixed evacuation", () => {
  defeat();
  for (let i = 0; i < 4000 && rescue.status.transportStage === "departing"; i++)
    frame(rescue.sites.beacon);
  assert.equal(rescue.status.transportStage, "waiting");
  assert.ok(rescue.escort.position.distanceTo(rescue.sites.rally) < 0.15);
  const waiting = rescue.escort.position.clone();
  for (let i = 0; i < 80; i++) frame(rescue.sites.beacon);
  assert.ok(rescue.escort.position.equals(waiting));
  const route = rescue.art.departureRoute;
  const direction = route.at(-1).clone().sub(route.at(-2)).normalize();
  const meeting = rescue.sites.rally.clone().addScaledVector(direction, 45);
  rescue.step(0.1, options({ position: meeting, blocked: () => true }));
  assert.equal(
    rescue.status.transportStage,
    "waiting",
    "A wall must not count as meeting the capsule",
  );
  frame(meeting);
  assert.equal(rescue.status.transportStage, "evacuating");
  assert.equal(rescue.state.phase, "escort");
  assert.equal(rescue.status.rescued, false);
});

test("Pause/reset and terminal crew failure cannot be bypassed by automatic departure", () => {
  defeat();
  const before = rescue.escort.position.clone();
  frame(rescue.sites.beacon, 0);
  rescue.update(100, 0);
  assert.ok(rescue.escort.position.equals(before));
  rescue.reset();
  assert.equal(rescue.status.transportStage, "docked");
  assert.ok(rescue.escort.position.distanceTo(rescue.sites.capsuleDock) < 1e-8);
  guardian.state.validatedHits = 1;
  guardian.state.defeated = false;
  rescue.step(0.04, options());
  rescue.step(200, options());
  assert.equal(rescue.state.phase, "failed");
  guardian.state.validatedHits = 3;
  guardian.state.defeated = true;
  rescue.step(0, options());
  frame(rescue.sites.beacon);
  assert.equal(rescue.state.phase, "failed");
  assert.equal(rescue.escort.snapshot().active, false);
});

test("Autonomous launch preserves every authored wall corner and has bounded swept movement", () => {
  const colliders = [
    { type: "box", x: 0, y: -100, z: -500, halfSize: { x: 1, y: 25, z: 10 } },
  ];
  const escort = createEuropaRescueEscort({ colliders });
  const points = [
    new THREE.Vector3(-15, -100, -500),
    new THREE.Vector3(-15, -100, -480),
    new THREE.Vector3(15, -100, -480),
    new THREE.Vector3(15, -100, -520),
  ];
  escort.reset(points[0], new THREE.Vector3(0, 0, 1));
  assert.equal(escort.launch(points), true);
  for (let i = 0; i < 500; i++) {
    const before = escort.position.clone();
    escort.step(0.04, { playerPosition: new THREE.Vector3(100, -100, -500) });
    assert.ok(before.distanceTo(escort.position) <= 16 * 0.04 + 0.03);
    assert.equal(
      isPositionBlocked(escort.position, {
        ...EUROPA_ESCORT_BODY,
        colliders,
        forward: escort.forward,
      }),
      false,
    );
  }
  assert.ok(escort.position.distanceTo(points.at(-1)) < 0.05);
});
