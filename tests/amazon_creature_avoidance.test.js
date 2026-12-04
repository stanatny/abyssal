import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { createCreature } from "../src/creatures.js";
import { updateLordBody } from "../src/lord_body.js";
import { AMAZON_LORDS } from "../src/amazon_lords.js";
import { createEncounters } from "../src/encounters.js";
import { createPlayer } from "../src/simulation.js";
import { createMovementBodyGuard } from "../src/creature_movement_bodies.js";

const noop = () => {};
const drawing = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  },
  { get: (o, key) => o[key] ?? noop },
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => drawing }),
};
const point = new T.Vector3(),
  rotation = new T.Quaternion();
function coresIntersect(stalkerBodies, lordBodies) {
  for (const a of stalkerBodies)
    for (const b of lordBodies) {
      point
        .set(a.x - b.x, a.y - b.y, a.z - b.z)
        .applyQuaternion(rotation.copy(b.rotation).invert());
      if (
        (point.x / b.axes.x) ** 2 +
          (point.y / b.axes.y) ** 2 +
          (point.z / b.axes.z) ** 2 <
        1
      )
        return true;
    }
  return false;
}

for (const species of AMAZON_LORDS)
  test(`real Ipupiara yields and goes around a posed ${species.kind} instead of swimming through its core`, async () => {
    const boss = createCreature(species.kind, species.length, 31);
    // 两个完整模型先保持合法间隙，不能因伊皮乌拉长大而从相交状态开始绕行。
    const separation = (C.length + species.length) * 0.52 + 6;
    boss.position.set(0, -100, -1200 - separation);
    boss.userData.setBossPhase?.("recover");
    boss.userData.animate?.(0, 0.7);
    boss.userData.animate?.(1, 0.7);
    const bodies = updateLordBody(boss),
      start = new T.Vector3(0, -100, -1200);
    const stalker = createAmazonStalker(new T.Group(), {
      createModel: createIpupiara,
      createNavigation: () => ({
        points: [start],
        *prepareSteps() {
          yield 1;
        },
        clearSegment: () => true,
        clearPose: () => true,
        route: (_a, b) => [b.clone()],
        roamTarget: () => new T.Vector3(0, -100, boss.position.z - 150),
      }),
    });
    try {
      await stalker.prepare({
        heightAt: () => -500,
        blocked: () => false,
        yieldFrame: async () => {},
      });
      const guard = createMovementBodyGuard(stalker.mesh, C.length, () =>
        stalker.bodyColliders(),
      );
      guard.beginFrame(() => bodies, stalker);
      assert.equal(
        guard.clear(start, start, stalker.mesh.quaternion),
        true,
        "Both full posed bodies must be legally separated before movement",
      );
      const context = {
        player: { length: 3 },
        position: new T.Vector3(0, -100, boss.position.z - 150),
        playerForward: new T.Vector3(0, 0, -1),
        speed: 12,
        boosting: false,
        ink: 0,
        blocked: () => false,
        heightAt: () => -500,
        movementBodies: () => bodies,
      };
      let crossed = false,
        travel = 0,
        stall = 0,
        longestStall = 0,
        lateral = 0;
      const passedZ = boss.position.z - 40,
        previous = stalker.mesh.position.clone(),
        old = stalker.mesh.quaternion.clone();
      for (let i = 0; i < 1800; i++) {
        stalker.update(1 / 60, context);
        const step = previous.distanceTo(stalker.mesh.position);
        assert.ok(step <= 22 / 60 + 1e-6, "Avoidance must not teleport");
        const beforeForward = new T.Vector3(0, 0, -1).applyQuaternion(old),
          afterForward = new T.Vector3(0, 0, -1).applyQuaternion(
            stalker.mesh.quaternion,
          ),
          turnRate =
            stalker.state.phase === "chase" ? C.chaseTurnRate : C.turnRate;
        assert.ok(
          beforeForward.angleTo(afterForward) <= turnRate / 60 + 1e-6 &&
            old.angleTo(stalker.mesh.quaternion) <= turnRate / 60 + 1e-6,
          "Avoidance must retain bounded yaw",
        );
        travel += step;
        stall =
          step < 0.005 && stalker.mesh.position.z > passedZ
            ? stall + 1 / 60
            : 0;
        longestStall = Math.max(longestStall, stall);
        lateral = Math.max(lateral, Math.abs(stalker.mesh.position.x));
        crossed ||= coresIntersect(stalker.bodyColliders(), bodies);
        previous.copy(stalker.mesh.position);
        old.copy(stalker.mesh.quaternion);
      }
      assert.equal(
        crossed,
        false,
        "A real body section center entered the real lord core",
      );
      assert.ok(
        lateral > 8 && travel > 140 && stalker.mesh.position.z < passedZ,
        `The giant must actually go around instead of stopping forever: ${JSON.stringify({ lateral, travel, longestStall, at: stalker.mesh.position.toArray() })}`,
      );
      assert.ok(
        longestStall < 8,
        "The same blocked route cannot stall indefinitely",
      );
    } finally {
      stalker.dispose();
      boss.userData.disposeLocalMotion?.();
    }
  });

test("new-round placement skips only currently occupied legal points and rechecks on reset", async () => {
  const first = new T.Vector3(0, -100, -1200),
    second = new T.Vector3(110, -100, -1200);
  const nodes = [first, second],
    occupied = {
      type: "ellipsoid",
      x: 0,
      y: -100,
      z: -1200,
      axes: { x: 25, y: 25, z: 25 },
      rotation: new T.Quaternion(),
    };
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    random: () => 0,
    createNavigation: () => ({
      points: nodes,
      *prepareSteps() {
        yield 1;
      },
      clearPose: () => true,
      clearSegment: () => true,
    }),
  });
  try {
    await stalker.prepare({
      heightAt: () => -500,
      blocked: () => false,
      movementBodies: () => [occupied],
      yieldFrame: async () => {},
    });
    assert.ok(stalker.mesh.position.equals(second));
    assert.equal(
      nodes.length,
      2,
      "Do not remove occupied nodes from the static graph",
    );
    occupied.x = 110;
    stalker.reset();
    assert.ok(stalker.mesh.position.equals(first));
  } finally {
    stalker.dispose();
  }
});

test("all occupied initial points fail explicitly instead of spawning overlapping bodies", async () => {
  const point = new T.Vector3(0, -100, -1200),
    stalker = createAmazonStalker(new T.Group(), {
      createModel: createIpupiara,
      createNavigation: () => ({
        points: [point],
        *prepareSteps() {
          yield 1;
        },
        clearPose: () => true,
        clearSegment: () => true,
      }),
    });
  try {
    await assert.rejects(
      stalker.prepare({
        heightAt: () => -500,
        blocked: () => false,
        movementBodies: () => [
          {
            type: "ellipsoid",
            x: 0,
            y: -100,
            z: -1200,
            axes: { x: 50, y: 50, z: 50 },
            rotation: new T.Quaternion(),
          },
        ],
        yieldFrame: async () => {},
      }),
      /no unoccupied legal roaming start/,
    );
    assert.equal(stalker.prepared, false);
    assert.equal(stalker.mesh.visible, false);
  } finally {
    stalker.dispose();
  }
});

for (const [kind, enabled] of [
  ["thunderbarbel", true],
  ["yacumama", true],
  ["rootjaw", true],
  ["thunderbarbel", false],
])
  test(`real ${kind} ${enabled ? "avoids the current Ipupiara body" : "keeps the old environment-only behavior without the optional callback"}`, async () => {
    const scene = new T.Scene(),
      start = new T.Vector3(0, -100, -1270);
    const obstacle = createAmazonStalker(scene, {
      createModel: createIpupiara,
      createNavigation: () => ({
        points: [start],
        *prepareSteps() {
          yield 1;
        },
        clearPose: () => true,
        clearSegment: () => true,
      }),
    });
    const encounters = createEncounters(scene, {
      seabedHeight: () => -500,
      navigationBlocked: () => false,
      audio: { bitten: noop, biteLord: noop, bossAttack: noop },
      notify: noop,
      onDamage: noop,
      onBite: noop,
    });
    try {
      await obstacle.prepare({
        heightAt: () => -500,
        blocked: () => false,
        yieldFrame: async () => {},
      });
      encounters.reset([kind], {}, [
        {
          id: "dynamic-crossing",
          kind,
          home: [0, -100, -1200],
          radius: 240,
          maxCenterY: -5,
        },
      ]);
      const entry = encounters.bosses.find((e) => e.enabled),
        player = createPlayer();
      // 观察者免伤只让完整运动周期持续；不改变任一模型、身体、导航或移动速度。
      player.invulnerable = 999;
      const target = new T.Vector3(0, -100, -1310),
        previous = entry.mesh.position.clone();
      let crossed = false,
        travel = 0,
        lateral = 0,
        calls = 0;
      for (let i = 0; i < 1200; i++) {
        encounters.update(
          1 / 60,
          i / 60,
          player,
          target,
          new T.Vector3(0, 0, -1),
          {
            blockedBetween: () => false,
            movementBodies: enabled
              ? (from, to, length, owner) => {
                  assert.ok(
                    from.isVector3 &&
                      to.isVector3 &&
                      length > 0 &&
                      owner === entry,
                  );
                  calls++;
                  return obstacle.bodyColliders();
                }
              : undefined,
          },
        );
        const step = previous.distanceTo(entry.mesh.position);
        assert.ok(
          step <= 85 / 60 + 1e-6,
          "Body avoidance cannot teleport the lord",
        );
        crossed ||= coresIntersect(
          updateLordBody(entry.mesh),
          obstacle.bodyColliders(),
        );
        travel += step;
        lateral = Math.max(lateral, Math.abs(entry.mesh.position.x));
        previous.copy(entry.mesh.position);
      }
      if (!enabled) {
        assert.equal(calls, 0);
        assert.equal(
          crossed,
          true,
          "The control must reproduce the missing dynamic constraint",
        );
        return;
      }
      assert.ok(calls > 0);
      assert.equal(crossed, false, "The lord's actual core entered Ipupiara");
      assert.ok(
        travel > 15 && lateral > 3,
        `The lord must use its existing side / arc recovery: ${JSON.stringify({ travel, lateral })}`,
      );
    } finally {
      encounters.dispose();
      obstacle.dispose();
    }
  });
