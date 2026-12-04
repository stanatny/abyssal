import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createStalkerNavigation } from "../src/amazon_stalker_navigation.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { characterMovement } from "../src/character_rules.js";
import { createPlayer, tickVitals, takeDamage } from "../src/simulation.js";
import {
  bodyOffsets,
  bodyRadius,
  resolveMotion,
  isPositionBlocked,
} from "../src/collision.js";

const legalOrbitRadius = (length) =>
  Math.max(25, C.length * 0.52 + length * 0.42 + bodyRadius(length));

// 受控开放水域保留生产胶囊净空、真实蒙皮巨颚，以及主循环在巨兽运动前后的玩家实体约束。
// 只设定一次初始姿态，不强制阶段、改写生命或补给，也不在开始后传送或缩小巨兽碰撞体。
async function encounter({
  length = 3,
  character = "orca",
  surface = false,
  orbit = false,
  sideStep = false,
  stationarySide = false,
  sprintOnWarning = false,
  seconds = 20,
} = {}) {
  const dt = 1 / 60,
    start = new T.Vector3(-200, surface ? -C.surfaceCentreDepth : -200, -800),
    heightAt = () => -900,
    blocked = () => false,
    realNav = createStalkerNavigation({
      length: C.length,
      radius: C.length * 0.42,
      heightAt,
      blocked,
      baked: null,
    });
  const stalker = createAmazonStalker(new T.Group(), {
    createModel: createIpupiara,
    random: () => 0,
    createNavigation: () => ({
      points: [start.clone()],
      *prepareSteps() {
        yield "authored-open-water";
      },
      clearPose: realNav.clearPose,
      clearSegment: realNav.clearSegment,
      route: (_a, b) => [b.clone()],
      roamTarget: () => start.clone().add(new T.Vector3(0, 0, -150)),
    }),
  });
  const result = {
    hits: [],
    warnings: [],
    overlapFrames: 0,
    lockedTurn: 0,
    earlyTurn: 0,
    recoverySeconds: 0,
    strikeFrames: 0,
    minimumStrikeBodyDistance: Infinity,
  };
  try {
    await stalker.prepare({ heightAt, blocked, yieldFrame: async () => {} });
    const player = createPlayer(character, length),
      radius = bodyRadius(length),
      // 环绕起点须在当前完整头尾包络及玩家纵向身体之外，不能沿用44米时的固定25米。
      orbitRadius = legalOrbitRadius(length),
      reach = radius + 4.5,
      forward = new T.Vector3(orbit ? 1 : 0, 0, orbit ? 0 : -1),
      position = start
        .clone()
        .add(
          stationarySide
            ? new T.Vector3(13, 0, 0)
            : sideStep
              ? new T.Vector3(10.65, 0, -23.75)
              : new T.Vector3(0, 0, orbit ? -orbitRadius : -45),
        );
    if (surface) position.y = 4 - length * 0.15;
    const playerOptions = () => ({
      radius,
      length,
      forward,
      colliders: stalker.bodyColliders(),
    });
    assert.equal(isPositionBlocked(position, playerOptions()), false);
    const constrain = (previous) => {
      const resolved = resolveMotion(previous, position, {
        ...playerOptions(),
        floorHeight: () => -880,
        bounds: { minY: -880, maxY: surface ? 4 - length * 0.15 : -20 },
      });
      position.set(
        resolved.position.x,
        resolved.position.y,
        resolved.position.z,
      );
    };
    const anchors = () =>
      stalker.mesh.userData.getAttackAnchors().map((point) => point.clone());
    let commandSpeed = stationarySide ? 0 : 12,
      sideAngle = 0,
      activeContact,
      firstBiteCompleted = false;
    for (let frame = 0; frame < seconds / dt && !player.dead; frame++) {
      const time = (frame + 1) * dt,
        previous = position.clone(),
        previousPlayerForward = forward.clone(),
        reacting = result.warnings.length > 0,
        boosting = tickVitals(player, dt, {
          depth: Math.max(0, -position.y),
          boosting: (sprintOnWarning || sideStep) && reacting,
        }).boosting;
      if (orbit) {
        const angle = ((frame + 0.5) * dt * 12) / orbitRadius;
        forward.set(Math.cos(angle), 0, Math.sin(angle));
      } else if (sideStep && reacting) {
        sideAngle += characterMovement(character, boosting).yawRate * dt;
        forward.set(Math.sin(sideAngle), 0, -Math.cos(sideAngle));
      }
      commandSpeed = T.MathUtils.damp(
        commandSpeed,
        boosting
          ? characterMovement(character, true).sprintSpeed
          : stationarySide
            ? 0
            : 12,
        3,
        dt,
      );
      position.addScaledVector(forward, commandSpeed * dt);
      constrain(previous);
      const beforeStalker = position.clone(),
        oldAnchors = anchors(),
        oldBite = stalker.bite || 0,
        oldHeading = new T.Vector3(0, 0, -1).applyQuaternion(
          stalker.mesh.quaternion,
        );
      stalker.update(dt, {
        player,
        position,
        movementStart: previous,
        playerForward: forward,
        previousPlayerForward,
        speed: commandSpeed,
        boosting,
        ink: 0,
        blocked,
        heightAt,
        deferDamage: true,
        damage(amount) {
          if (takeDamage(player, amount))
            result.hits.push({ time, amount, ...activeContact });
        },
      });
      const nowAnchors = anchors(),
        newHeading = new T.Vector3(0, 0, -1).applyQuaternion(
          stalker.mesh.quaternion,
        ),
        turn = oldHeading.angleTo(newHeading);
      if (oldBite > C.biteDuration + C.biteLock)
        result.earlyTurn = Math.max(result.earlyTurn, turn);
      else if (oldBite > 0 && stalker.bite > 0)
        result.lockedTurn = Math.max(result.lockedTurn, turn);
      const sweep = (oldPoint, newPoint) => {
        let nearest = Infinity;
        for (let i = 0; i < oldAnchors.length; i++) {
          const a = oldAnchors[i].clone().sub(oldPoint),
            delta = nowAnchors[i].clone().sub(newPoint).sub(a),
            u = delta.lengthSq()
              ? T.MathUtils.clamp(-a.dot(delta) / delta.lengthSq(), 0, 1)
              : 0;
          nearest = Math.min(nearest, a.addScaledVector(delta, u).length());
        }
        return nearest;
      };
      let bodyDistance = Infinity;
      for (const offset of bodyOffsets({ radius, length })) {
        const axial = -offset.z;
        bodyDistance = Math.min(
          bodyDistance,
          sweep(
            previous.clone().addScaledVector(previousPlayerForward, axial),
            beforeStalker.clone().addScaledVector(forward, axial),
          ),
        );
      }
      activeContact = {
        bodyDistance,
        rootDistance: sweep(previous, beforeStalker),
        reach,
      };
      if (stalker.bite > 0 && stalker.bite <= C.biteDuration) {
        result.strikeFrames++;
        result.minimumStrikeBodyDistance = Math.min(
          result.minimumStrikeBodyDistance,
          bodyDistance,
        );
      }
      if (!oldBite && stalker.bite > 0) result.warnings.push(time);
      if (oldBite > 0 && !stalker.bite && result.warnings.length)
        firstBiteCompleted = true;
      if (stalker.distance < length + 75) constrain(beforeStalker);
      stalker.settleAttack();
      if (isPositionBlocked(position, playerOptions())) result.overlapFrames++;
      if (stalker.recovering) result.recoverySeconds += dt;
      if (sideStep && firstBiteCompleted) break;
    }
    Object.assign(result, {
      health: player.health,
      dead: player.dead,
      seconds: player.elapsed,
      stamina: player.stamina,
      searchReason: stalker.state.searchReason,
      firstBiteCompleted,
    });
    return result;
  } finally {
    stalker.dispose();
    realNav.dispose();
  }
}

test("actual three-metre normal-speed orbit is threatened without penetration or an early permanently locked warning", async () => {
  // 扩大后的合法半径仍以12米/秒游动，保持原25米/20秒的相同角行程和圈数。
  const seconds = (20 * legalOrbitRadius(3)) / 25,
    r = await encounter({ orbit: true, seconds });
  assert.deepEqual(
    r.hits.map((hit) => hit.amount),
    [40, 40, 40],
  );
  assert.equal(r.dead, true);
  assert.ok(r.seconds < seconds);
  assert.ok(r.earlyTurn > 0.001, "Early warning must turn the actual body");
  assert.ok(r.lockedTurn < 0.00001, "The final warned route stays locked");
  assert.equal(r.overlapFrames, 0);
  assert.equal(
    r.recoverySeconds,
    0,
    "A direct close target is not a failed path",
  );
});

test("a grown surface fish can be bitten at its existing longitudinal body, without expanding root reach", async () => {
  const r = await encounter({ length: 26.9, surface: true });
  assert.deepEqual(
    r.hits.map((hit) => hit.amount),
    [40, 40, 40],
  );
  assert.equal(r.dead, true);
  assert.equal(r.overlapFrames, 0);
  assert.ok(
    r.hits.every((hit) => hit.rootDistance > hit.reach),
    "This must exercise the old root-only false immunity",
  );
  assert.ok(r.hits.every((hit) => hit.bodyDistance <= hit.reach));
});

test("small surface cruising still receives three real bites with the original physiology", async () => {
  const r = await encounter({ surface: true });
  assert.deepEqual(
    r.hits.map((hit) => hit.amount),
    [40, 40, 40],
  );
  assert.equal(r.dead, true);
  assert.equal(r.overlapFrames, 0);
});

test("the slowest Sprint can still react to a real warning and break pursuit on finite stamina", async () => {
  const r = await encounter({
    character: "mechanical_shark",
    sprintOnWarning: true,
    seconds: 9,
  });
  assert.ok(r.warnings.length > 0, "Sprint reacts after an actual warning");
  assert.deepEqual(r.hits, []);
  assert.equal(r.dead, false);
  assert.equal(r.searchReason, "outpaced");
  assert.ok(r.stamina > 0 && r.stamina < 100);
  assert.equal(r.overlapFrames, 0);
});

test("a sprinting side-step can clear the locked bite without a phantom hit", async () => {
  const r = await encounter({ character: "squid", sideStep: true });
  assert.equal(r.warnings.length, 1);
  assert.equal(r.firstBiteCompleted, true);
  assert.ok(r.strikeFrames > 0, "The real strike must actually occur");
  assert.ok(r.minimumStrikeBodyDistance > bodyRadius(3) + 4.5);
  assert.deepEqual(r.hits, []);
  assert.equal(r.health, 100);
  assert.equal(r.overlapFrames, 0);
  assert.ok(r.lockedTurn < 0.00001);
});

test("a legal stationary close side position is not permanently safe inside the turning circle", async () => {
  const r = await encounter({ stationarySide: true, seconds: 30 });
  assert.deepEqual(
    r.hits.map((hit) => hit.amount),
    [40, 40, 40],
  );
  assert.equal(r.dead, true);
  assert.equal(r.overlapFrames, 0);
  assert.equal(
    r.recoverySeconds,
    0,
    "An open-water approach is not wall recovery",
  );
});
