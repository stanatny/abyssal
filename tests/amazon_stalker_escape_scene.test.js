import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";
import { characterMovement } from "../src/character_rules.js";
import { createPlayer, takeDamage, tickVitals } from "../src/simulation.js";

const reports = [];

// 只替换为宽阔平底航区；模型、朝向/加速度、真实嘴点、感知和体力结算都用生产实现。
async function runEscape({
  name,
  gap = 55,
  angle = 0,
  sprintSeconds = 4.2,
  fps = 60,
  misleadingRoute = false,
  turnBack = false,
}) {
  const roundDt = 1 / fps,
    dt = Math.min(roundDt, 0.04),
    wallPerPhysics = roundDt / dt,
    warmup = 3 * wallPerPhysics,
    start = new T.Vector3(0, -100, -1200);
  const direction = new T.Vector3(Math.sin(angle), 0, -Math.cos(angle));
  const player = createPlayer("squid", 3),
    position = start.clone().addScaledVector(direction, gap);
  const movementStart = position.clone(),
    parent = new T.Group(),
    routes = [],
    transitions = [];
  const nodes = [
    start,
    ...[-450, 0, 450].flatMap((x) =>
      [-450, 0, 450]
        .filter((z) => x || z)
        .map((z) => start.clone().add(new T.Vector3(x, 0, z))),
    ),
  ];
  let stalker,
    speed = 12,
    hits = 0,
    escaped = null,
    firstRoam = null,
    expiry = null,
    wrongPathUsed = false,
    time = 0;
  let frozen = null,
    escapeDirection = null,
    frozenSearch = true,
    frozenDeparture = true,
    noRechase = true,
    yawBounded = true,
    curvatureBounded = true,
    alignedTravel = true,
    maxTurn = 0,
    minPostEscapeDistance = Infinity;
  const forward = new T.Vector3(),
    oldQuaternion = new T.Quaternion(),
    previous = new T.Vector3();
  const navigation = {
    points: nodes,
    *prepareSteps() {
      yield "open-water fixture";
    },
    clearPose: () => true,
    clearSegment: () => true,
    roamTarget: () => start.clone().add(new T.Vector3(0, 0, 450)),
    route(from, to) {
      let path = [to.clone()];
      const departing =
        stalker.state.phase === "roam" && stalker.state.escapeFrom;
      if (departing && misleadingRoute && !wrongPathUsed) {
        wrongPathUsed = true;
        path = [from.clone().addScaledVector(escapeDirection, -40), to.clone()];
      }
      if (departing) {
        const away = from
          .clone()
          .sub(
            new T.Vector3(
              stalker.state.escapeFrom.x,
              stalker.state.escapeFrom.y,
              stalker.state.escapeFrom.z,
            ),
          )
          .normalize();
        routes.push({
          clock: stalker.state.clock,
          from: from.toArray(),
          to: to.toArray(),
          first: path[0].toArray(),
          firstDistance: path[0].distanceTo(from),
          firstAwayDot: path[0].clone().sub(from).dot(away),
          firstFrozenAwayDot: path[0].clone().sub(from).dot(escapeDirection),
        });
      }
      return path;
    },
  };
  stalker = createAmazonStalker(parent, {
    createModel: createIpupiara,
    random: () => 0,
    createNavigation: () => navigation,
    concealment: {
      query(_p, _l, { out }) {
        out.covered = false;
      },
    },
  });
  await stalker.prepare({
    heightAt: () => -500,
    blocked: () => false,
    yieldFrame: async () => {},
  });
  const context = {
    player,
    position,
    movementStart,
    playerForward: direction.clone(),
    ink: 0,
    speed,
    boosting: false,
    blocked: () => false,
    heightAt: () => -500,
    damage(amount) {
      if (takeDamage(player, amount)) hits++;
    },
  };
  let sprintStart = null,
    cruiseAfterSprint = null,
    releasedSpeedAt2s = null,
    maxBoost = 0;
  try {
    const end =
      warmup + sprintSeconds + (C.escapeReacquireDelay + 4) * wallPerPhysics;
    while (time < end && !player.dead) {
      const wantsSprint = time >= warmup && time < warmup + sprintSeconds;
      const boosting = tickVitals(player, dt, {
        boosting: wantsSprint,
        roundDt,
        depth: -position.y,
      }).boosting;
      const movement = characterMovement(player.characterId, boosting);
      speed = T.MathUtils.damp(
        speed,
        boosting ? movement.sprintSpeed : movement.cruiseSpeed,
        3,
        dt,
      );
      if (wantsSprint && !sprintStart)
        sprintStart = {
          time,
          distance: position.distanceTo(stalker.mesh.position),
          monsterSpeed: stalker.speed,
          stamina: player.stamina,
        };
      if (time >= warmup + sprintSeconds && !cruiseAfterSprint)
        cruiseAfterSprint = { time, stamina: player.stamina };
      if (
        time >= warmup + sprintSeconds + 2 * wallPerPhysics &&
        releasedSpeedAt2s === null
      )
        releasedSpeedAt2s = speed;
      movementStart.copy(position);
      // 反例在已脱离后原路靠近，验证宽限不是固定的不可见或无敌时间。
      const moving =
        turnBack && escaped && stalker.state.clock > escaped.clock + 1
          ? direction.clone().negate()
          : direction;
      position.addScaledVector(moving, speed * dt);
      context.playerForward.copy(moving);
      context.speed = speed;
      context.boosting = boosting;
      maxBoost = Math.max(maxBoost, speed);
      previous.copy(stalker.mesh.position);
      oldQuaternion.copy(stalker.mesh.quaternion);
      const beforePhase = stalker.state.phase;
      stalker.update(dt, context);
      const delta = stalker.mesh.position.clone().sub(previous);
      const rotation = oldQuaternion.angleTo(stalker.mesh.quaternion);
      maxTurn = Math.max(maxTurn, rotation / dt);
      if (rotation > Math.max(C.turnRate, C.chaseTurnRate) * dt + 1e-6)
        yawBounded = false;
      forward.set(0, 0, -1).applyQuaternion(stalker.mesh.quaternion);
      const distance = delta.length();
      const oldForward = new T.Vector3(0, 0, -1).applyQuaternion(oldQuaternion);
      const turn = oldForward.angleTo(forward);
      if (
        stalker.state.phase === "chase" &&
        distance > 1e-8 &&
        distance + 1e-6 < C.chaseTurnRadius * turn
      )
        curvatureBounded = false;
      if (distance > 1e-8 && delta.normalize().dot(forward) < 0.99999)
        alignedTravel = false;
      if (beforePhase !== stalker.state.phase)
        transitions.push({
          clock: stalker.state.clock,
          phase: stalker.state.phase,
          reason: stalker.state.searchReason,
          distance: position.distanceTo(stalker.mesh.position),
        });
      if (!escaped && stalker.state.searchReason === "outpaced") {
        frozen = { ...stalker.state.escapeFrom };
        escapeDirection = previous
          .clone()
          .sub(new T.Vector3(frozen.x, frozen.y, frozen.z))
          .normalize();
        const anchors = stalker.mesh.userData.getAttackAnchors();
        escaped = {
          clock: stalker.state.clock,
          distance: position.distanceTo(stalker.mesh.position),
          clearance:
            Math.min(...anchors.map((p) => p.distanceTo(position))) -
            (4.5 + Math.max(0.65, player.length * 0.13)),
          until: stalker.state.reacquireUntil,
          player: position.toArray(),
          monster: stalker.mesh.position.toArray(),
        };
      }
      if (escaped) {
        minPostEscapeDistance = Math.min(
          minPostEscapeDistance,
          position.distanceTo(stalker.mesh.position),
        );
        if (
          stalker.state.clock < escaped.until &&
          stalker.state.phase === "search" &&
          JSON.stringify(stalker.state.lastSeen) !== JSON.stringify(frozen)
        )
          frozenSearch = false;
        if (
          stalker.state.clock < escaped.until &&
          stalker.state.escapeFrom &&
          JSON.stringify(stalker.state.escapeFrom) !== JSON.stringify(frozen)
        )
          frozenDeparture = false;
        if (!firstRoam && stalker.state.phase === "roam")
          firstRoam = {
            clock: stalker.state.clock,
            position: stalker.mesh.position.toArray(),
            distance: position.distanceTo(stalker.mesh.position),
            direction: forward.toArray(),
          };
        if (stalker.state.phase === "chase") noRechase = false;
        if (!expiry && stalker.state.clock >= escaped.until)
          expiry = {
            clock: stalker.state.clock,
            phase: stalker.state.phase,
            distance: position.distanceTo(stalker.mesh.position),
            monster: stalker.mesh.position.toArray(),
            player: position.toArray(),
          };
      }
      time += roundDt;
    }
    const result = {
      name,
      gap,
      angle,
      sprintSeconds,
      fps,
      physicsDt: dt,
      roundDt,
      sceneElapsed: stalker.state.clock,
      playerElapsed: player.elapsed,
      turnBack,
      misleadingRoute,
      elapsed: time,
      sprintStart,
      cruiseAfterSprint,
      releasedSpeedAt2s,
      maxBoost,
      escaped,
      firstRoam,
      expiry,
      frozenSearch,
      frozenDeparture,
      noRechase,
      yawBounded,
      curvatureBounded,
      alignedTravel,
      maxTurn,
      minPostEscapeDistance: Number.isFinite(minPostEscapeDistance)
        ? minPostEscapeDistance
        : null,
      transitions,
      routes,
      hits,
      health: player.health,
      stamina: player.stamina,
      dead: player.dead,
      final: {
        phase: stalker.state.phase,
        distance: position.distanceTo(stalker.mesh.position),
        position: stalker.mesh.position.toArray(),
      },
    };
    reports.push(result);
    return result;
  } finally {
    stalker.dispose();
  }
}

for (const options of [
  { name: "near-head straight escape", gap: 48 },
  { name: "55m lower-bound approach", gap: 55 },
  {
    name: "left-offset escape and adversarial graph prefix",
    gap: 55,
    angle: Math.PI / 3,
    misleadingRoute: true,
  },
  { name: "right-offset escape", gap: 55, angle: -Math.PI / 3 },
  {
    name: "15fps native stamina budget near-head escape",
    gap: 48,
    fps: 15,
    sprintSeconds: 7,
  },
])
  test(`${options.name}: one native Sprint followed by cruise survives expiry without immediate re-chase`, async () => {
    const r = await runEscape(options);
    assert.ok(
      r.escaped,
      `A full native Sprint must create a real escape: ${JSON.stringify(r)}`,
    );
    assert.ok(r.maxBoost < 32.00001 && r.maxBoost > 31.9);
    assert.ok(
      r.cruiseAfterSprint &&
        Math.abs(
          r.cruiseAfterSprint.stamina -
            (100 - (options.sprintSeconds ?? 4.2) * 14),
        ) < 2,
    );
    assert.ok(
      r.releasedSpeedAt2s < 12.06,
      "The escape cannot rely on sustained post-Sprint speed",
    );
    assert.ok(
      Math.abs(r.escaped.until - r.escaped.clock - 33) < 1e-8,
      "Exercise the genuine 33 second expiry contract",
    );
    assert.ok(
      r.yawBounded && r.curvatureBounded && r.alignedTravel,
      "The creature must retain real bounded turns and heading-aligned movement",
    );
    assert.ok(
      r.frozenSearch && r.frozenDeparture,
      "Search and departure must use the frozen last seen location",
    );
    assert.ok(
      r.firstRoam && r.expiry,
      `The fixture must actually traverse search, departure, and expiry: ${JSON.stringify(r)}`,
    );
    assert.equal(
      r.expiry.phase,
      "roam",
      `The genuine 33s endpoint must not recreate the pursuit: ${JSON.stringify(r)}`,
    );
    assert.ok(
      r.noRechase && !r.dead,
      `Released Sprint must leave the escaping player safe through the post-expiry window: ${JSON.stringify(r)}`,
    );
    if (options.misleadingRoute) {
      assert.ok(
        r.routes.length >= 2 &&
          r.routes[0].firstDistance >= 40 - 1e-8 &&
          r.routes[0].firstFrozenAwayDot < 0,
        "The graph counterexample must offer a genuinely long prefix opposing the frozen escape direction",
      );
      assert.equal(
        r.routes[1].clock,
        r.routes[0].clock,
        "Reject the misleading prefix in the same selection, rather than passing after a later repath",
      );
      assert.ok(
        r.routes[1].firstFrozenAwayDot > 0,
        "The accepted alternative route must start along the frozen departure direction",
      );
    }
  });

test("ordinary cruise and a short under-budget Sprint do not grant the same escape", async () => {
  for (const { sprintSeconds, fps } of [
    { sprintSeconds: 0, fps: 60 },
    { sprintSeconds: 1.8, fps: 60 },
    { sprintSeconds: 4.2, fps: 15 },
  ]) {
    const r = await runEscape({
      name: `insufficient sprint ${sprintSeconds} at ${fps}fps`,
      gap: 55,
      sprintSeconds,
      fps,
    });
    assert.equal(r.escaped, null);
    assert.ok(
      r.hits > 0,
      "An ordinary continued chase must remain a real threat",
    );
  }
});

test("returning physically into close range during the escape window permits reacquisition", async () => {
  const r = await runEscape({
    name: "deliberate return",
    gap: 55,
    turnBack: true,
  });
  assert.ok(r.escaped);
  assert.equal(r.noRechase, false);
  assert.ok(
    r.transitions.some(
      (p) =>
        p.phase === "chase" &&
        p.clock > r.escaped.clock &&
        p.clock < r.escaped.until,
    ),
    "The window cannot act as a blanket invisible-player buff",
  );
});

after(async () => {
  if (process.env.ABYSSAL_ESCAPE_REPORT) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      process.env.ABYSSAL_ESCAPE_REPORT,
      JSON.stringify(
        {
          scope:
            "Node production scene, real HF model/anchors, native player acceleration and tickVitals; open legal navigation fixture, no browser or real map terrain",
          reports,
        },
        null,
        2,
      ) + "\n",
    );
  }
});
