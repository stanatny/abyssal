import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
const ocean = createEuropaOcean(new THREE.Group());
const rescue = ocean.rescue;
test.after(() => ocean.dispose());
const player = { length: 25, dead: false, timedOut: false, won: false };
const guardian = { state: { validatedHits: 0, defeated: false } };
const options = (extra = {}) => ({
  player,
  position: rescue.sites.beacon,
  guardian,
  slow: true,
  blocked: () => false,
  ...extra,
});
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

test("The real wreck beacon requires adult deliberate input; presentation and inactive observations never consume rescue time", () => {
  player.length = 24.99;
  rescue.step(10, options());
  assert.equal(rescue.state.phase, "idle");
  player.length = 25;
  rescue.step(0.79, options());
  assert.equal(rescue.state.phase, "idle");
  rescue.step(0.02, options());
  assert.equal(rescue.state.phase, "defend");
  const before = structuredClone(rescue.state);
  for (let i = 0; i < 30; i++) ocean.update(i, rescue.sites.beacon, 0.04);
  assert.deepEqual(rescue.state, before);
  guardian.state.validatedHits = 1;
  const events = rescue.step(0.1, options({ slow: false }));
  assert.ok(events.some((e) => e.kind === "rescue_extension"));
  assert.ok(Math.abs(rescue.state.remaining - 129.88) < 1e-6);
  player.dead = true;
  rescue.step(200, options());
  assert.equal(rescue.state.phase, "defend");
});

test("Only actual guardian counters start combat rescue; defeating the guardian automatically opens clamps and physically departs without console input", () => {
  guardian.state.validatedHits = 1;
  let events = rescue.step(0.04, options({ slow: false }));
  assert.ok(events.some((e) => e.kind === "rescue_started"));
  assert.equal(rescue.state.extensions, 1);
  rescue.step(1, options({ slow: false }));
  assert.equal(rescue.state.phase, "defend");
  guardian.state.defeated = true;
  guardian.state.validatedHits = 3;
  events = rescue.step(0, options({ slow: false }));
  assert.equal(rescue.state.phase, "escort");
  assert.equal(rescue.status.transportStage, "departing");
  assert.ok(
    events.some(
      (event) => event.kind === "rescue_phase" && event.phase === "escort",
    ),
  );
  assert.ok(rescue.escort.position.distanceTo(rescue.sites.capsuleDock) < 1e-8);
  assert.equal(rescue.status.rescued, false);
  const move = (dt) =>
    rescue.beforeEntities(dt, {
      player,
      position: rescue.sites.beacon,
      forward: new THREE.Vector3(-1, 0, 0),
      entities: [],
      blocked: () => false,
    });
  move(0.4);
  assert.ok(rescue.escort.position.distanceTo(rescue.sites.capsuleDock) < 1e-8);
  move(0.4);
  assert.ok(rescue.escort.position.distanceTo(rescue.sites.capsuleDock) < 1e-8);
  for (let i = 0; i < 125; i++) {
    const previous = rescue.escort.position.clone();
    move(0.04);
    assert.ok(rescue.escort.position.distanceTo(previous) <= 16 * 0.04 + 0.01);
  }
  const distance = rescue.escort.position.distanceTo(rescue.sites.capsuleDock);
  assert.ok(distance > 1, JSON.stringify(rescue.escort.snapshot()));
  assert.equal(rescue.status.rescued, false);
});

test("A failed crew cannot be restored by a late guardian death, cabin contact or remote destination; reset restores authored pose", () => {
  rescue.step(1, options());
  rescue.step(121, options());
  assert.equal(rescue.status.failed, true);
  guardian.state.defeated = true;
  guardian.state.validatedHits = 3;
  rescue.step(
    10,
    options({
      position: rescue.sites.rendezvous,
      capturePoints: [rescue.sites.releaseConsole],
    }),
  );
  assert.equal(rescue.status.rescued, false);
  rescue.reset();
  rescue.update(100);
  assert.equal(rescue.state.phase, "idle");
  assert.equal(rescue.state.integrity, 100);
  assert.ok(
    rescue.art.capsuleGroup.quaternion.angleTo(rescue.art.dockQuaternion) <
      1e-7,
  );
  assert.equal(rescue.selected.size, 0);
});
