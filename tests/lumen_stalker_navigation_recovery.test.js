import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEncounters } from "../src/encounters.js";
import { createPlayer, tickVitals } from "../src/simulation.js";
import { castSegment } from "../src/collision.js";
import { lordMoveClear } from "../src/lord_navigation.js";
import { creaturePitchLimit } from "../src/creature_attitude.js";

const noop = () => {};
const context = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (object, key) => object[key] ?? noop },
);

// 平底与两堵有限墙只隔离导航；真实模型、状态、全身扫掠和退让均走生产实现。
function fixture() {
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  };
  const scene = new T.Scene();
  const encounters = createEncounters(scene, {
    seabedHeight: () => -900,
    navigationBlocked: () => false,
    audio: new Proxy({}, { get: () => noop }),
    notify: noop,
    onDamage: noop,
    onBite: noop,
  });
  const home = new T.Vector3(0, -400, -800);
  const box = (x, z, halfX, halfZ) => ({
    type: "box",
    x,
    y: -400,
    z,
    halfSize: { x: halfX, y: 200, z: halfZ },
  });
  const wallX = box(90, -800, 2, 250),
    wallZ = box(0, -890, 250, 2);
  let walls = [wallX, wallZ];
  const blocked = (from, to, radius = 0) =>
    Boolean(castSegment(from, to, walls, radius));
  encounters.reset(["lumen_stalker"], {}, [
    {
      id: "lumen_corner",
      kind: "lumen_stalker",
      home: home.toArray(),
      radius: 180,
    },
  ]);
  const entry = encounters.bosses.find((boss) => boss.enabled);
  const player = createPlayer("mechanical_shark", 24.9);
  // 只测移动，不让玩家死亡或真实25m自动反击门槛截断导航；不作为伤害证据。
  player.invulnerable = 999;
  const position = home.clone().add(new T.Vector3(40, 0, -40));
  const facing = new T.Vector3(-1, 0, 0);
  let time = 0;
  const step = (dt) => {
    const old = entry.mesh.position.clone(),
      rotation = entry.mesh.quaternion.clone();
    time += dt;
    tickVitals(player, dt, { depth: -position.y });
    encounters.update(dt, time, player, position, facing, {
      blockedBetween: blocked,
    });
    assert.ok(
      lordMoveClear(
        entry,
        old,
        entry.mesh.position,
        entry.mesh.quaternion,
        () => -900,
        blocked,
        rotation,
      ),
      "Every accepted translation and turn must retain the actual full-body clearance",
    );
    assert.ok(
      old.distanceTo(entry.mesh.position) <= 35 * dt + 1e-8,
      "Navigation recovery cannot teleport",
    );
    // 退让的rotateTowards限2.4rad/s；原常规游姿按response=2分别平滑yaw/pitch，
    // 其前向变化上界为blend*(pi+2*pitchLimit)，不能把它错当2.4的整体四元数界。
    const oldForward = new T.Vector3(0, 0, -1).applyQuaternion(rotation),
      newForward = new T.Vector3(0, 0, -1).applyQuaternion(
        entry.mesh.quaternion,
      ),
      pitchLimit = creaturePitchLimit(entry.state.species, entry.mesh.userData),
      headingBound = Math.max(
        2.4 * dt,
        Math.min(1, dt * 2) * (Math.PI + 2 * pitchLimit),
      );
    assert.ok(
      oldForward.angleTo(newForward) <= headingBound + 1e-7,
      "The heading keeps the existing finite steering bound",
    );
    assert.ok(
      new T.Vector3(0, 1, 0).applyQuaternion(entry.mesh.quaternion).y > 0,
      "The dorsal side stays above the belly",
    );
    return old.distanceTo(entry.mesh.position);
  };
  assert.ok(entry.navigationReady);
  assert.ok(
    lordMoveClear(
      entry,
      entry.mesh.position,
      entry.mesh.position,
      entry.mesh.quaternion,
      () => -900,
      blocked,
    ),
    "Both walls exist from the beginning and leave a legal initial body pose",
  );
  return {
    home,
    encounters,
    entry,
    player,
    position,
    step,
    blocked,
    openSide() {
      walls = [wallX];
    },
    openAll() {
      walls = [];
    },
    seal() {
      walls = [
        ...walls,
        box(-90, -800, 2, 250),
        box(0, -710, 250, 2),
        {
          type: "box",
          x: 0,
          y: -310,
          z: -800,
          halfSize: { x: 250, y: 2, z: 250 },
        },
        {
          type: "box",
          x: 0,
          y: -490,
          z: -800,
          halfSize: { x: 250, y: 2, z: 250 },
        },
      ];
    },
    dispose() {
      encounters.dispose();
      globalThis.document = previousDocument;
    },
  };
}

for (const fps of [20, 60]) {
  test(`Lumen's legal corner pose can retreat and resume pursuit at ${fps}Hz without crossing the remaining wall`, () => {
    const h = fixture(),
      dt = 1 / fps;
    try {
      for (let frame = 0; frame < 6 * fps; frame++) h.step(dt);
      h.position.copy(h.home).add(new T.Vector3(110, 0, -110));
      for (let frame = 0; frame < 12 * fps; frame++) h.step(dt);
      h.openSide();
      h.position.copy(h.home).add(new T.Vector3(-70, 0, 70));
      const stranded = h.entry.mesh.position.clone();
      const retreat = stranded.clone().add(new T.Vector3(-10, 0, 0));
      assert.ok(
        lordMoveClear(
          h.entry,
          stranded,
          retreat,
          h.entry.mesh.quaternion,
          () => -900,
          h.blocked,
        ),
        "The remaining wall leaves an actual ten-metre retreat, so this is not a sealed-body fixture",
      );
      let travel = 0;
      for (let frame = 0; frame < 12 * fps; frame++) travel += h.step(dt);
      assert.ok(
        travel > 5,
        `A legal open retreat must not leave the hunter frozen: ${travel}m`,
      );
      assert.ok(h.entry.mesh.position.distanceTo(stranded) > 5);
      assert.equal(h.player.dead, false);
      assert.equal(h.entry.state.defeated, false);
    } finally {
      h.dispose();
    }
  });
}

test("Lumen recovery keeps collision checks in a closed corner and pause/reset do not extend a retreat", () => {
  const h = fixture();
  try {
    h.seal();
    for (let frame = 0; frame < 6 * 20; frame++) h.step(1 / 20);
    h.position.copy(h.home).add(new T.Vector3(110, 0, -110));
    for (let frame = 0; frame < 12 * 20; frame++) h.step(1 / 20);
    const position = h.entry.mesh.position.clone(),
      rotation = h.entry.mesh.quaternion.clone(),
      remaining = h.entry.navigation.recovery?.remaining;
    for (let frame = 0; frame < 15; frame++) h.step(0);
    assert.ok(h.entry.mesh.position.equals(position));
    assert.ok(h.entry.mesh.quaternion.equals(rotation));
    assert.equal(h.entry.navigation.recovery?.remaining, remaining);
    h.openAll();
    h.position.copy(h.home).add(new T.Vector3(-70, 0, 70));
    let restoredTravel = 0;
    for (let frame = 0; frame < 12 * 20; frame++)
      restoredTravel += h.step(1 / 20);
    assert.ok(
      restoredTravel > 5,
      "Removing the cage must restore movement without clearing recovery by hand",
    );
    h.encounters.reset(["lumen_stalker"], {}, [
      {
        id: "lumen_corner",
        kind: "lumen_stalker",
        home: h.home.toArray(),
        radius: 180,
      },
    ]);
    assert.equal(h.entry.navigation.recovery?.remaining || 0, 0);
    assert.ok(h.entry.mesh.position.equals(h.home));
  } finally {
    h.dispose();
  }
});
