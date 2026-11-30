import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import { createEuropaRescueEscort } from "../src/europa_rescue_escort.js";

const ocean = createEuropaOcean(new THREE.Group());
const r = ocean.rescue;
const player = { length: 25, dead: false, timedOut: false, won: false };
const guardian = { state: { validatedHits: 3, defeated: true } };
const blocked = () => false;
test.after(() => ocean.dispose());
const frame = (position, dt = 0.05) => {
  r.beforeEntities(dt, {
    player,
    position,
    forward: new THREE.Vector3(0, 0, -1),
    entities: [],
    blocked,
  });
  r.step(dt, { player, position, guardian, blocked });
};
function launch() {
  r.reset();
  r.step(0, { player, position: r.sites.beacon, guardian, blocked });
  for (let i = 0; i < 2000 && r.status.transportStage === "departing"; i++)
    frame(r.sites.beacon);
  assert.equal(r.status.transportStage, "waiting");
  const direction = r.sites.rally
    .clone()
    .sub(r.art.departureRoute.at(-2))
    .normalize();
  frame(r.sites.rally.clone().addScaledVector(direction, 45));
}

test("meeting starts fixed evacuation instead of following the player's arbitrary trail", () => {
  launch();
  assert.equal(r.status.transportStage, "evacuating");
  const before = r.escort.position.clone();
  const direction = r.art.evacuationRoute[1].clone().sub(before).normalize();
  const lateral = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
  const playerPoint = before.clone().addScaledVector(lateral, 60);
  for (let i = 0; i < 80; i++) frame(playerPoint);
  const motion = r.escort.position.clone().sub(before);
  assert.ok(
    motion.dot(direction) > 5,
    "Pod must progress toward authored route",
  );
  assert.ok(motion.dot(lateral) < 3, "Player detour must not redirect the pod");
});

test("a distant escort waits without losing route and resumes on return; target never names nursery spawn", () => {
  launch();
  const before = r.escort.position.clone(),
    far = before.clone().add(new THREE.Vector3(250, 0, 0));
  for (let i = 0; i < 60; i++) frame(far);
  assert.ok(r.escort.position.distanceTo(before) < 1e-8);
  assert.equal(r.navigation(far).pausedForEscort, true);
  assert.ok(
    r.navigation(far).destination.distanceTo(r.sites.rendezvous) < 1e-8,
  );
  assert.equal(
    r.navigation(far).markers.some((m) => m.role === "destination"),
    true,
  );
  const near = before.clone().add(new THREE.Vector3(60, 0, 0));
  for (let i = 0; i < 80; i++) frame(near);
  assert.ok(r.escort.position.distanceTo(before) > 1);
});

test("autopilot zero speed is a physical hold and restoring speed retains every authored node", () => {
  const e = createEuropaRescueEscort();
  e.reset(new THREE.Vector3(0, -100, -500), new THREE.Vector3(1, 0, 0));
  e.launch([
    new THREE.Vector3(0, -100, -500),
    new THREE.Vector3(60, -100, -500),
  ]);
  const hero = new THREE.Vector3(0, -80, -500);
  for (let i = 0; i < 100; i++)
    e.step(0.05, { playerPosition: hero, speedLimit: 0 });
  assert.equal(e.position.x, 0);
  for (let i = 0; i < 20; i++)
    e.step(0.05, { playerPosition: hero, speedLimit: 8 });
  assert.ok(e.position.x > 0 && e.position.x <= 8.00001);
  assert.equal(e.snapshot().autonomous, true);
});
