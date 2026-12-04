import * as T from "three";
import { AMAZON_WORLD as W } from "./amazon_config.js";
import { NURSERY, isNursery } from "./nursery_rules.js";
import { bodyOffsets, bodyRadius, isPositionBlocked } from "./collision.js";
import { aquaticHeading } from "./aquatic_reptile_motion.js";
import { createStalkerNavigation } from "./amazon_stalker_navigation.js";
import { createStalkerRecoveryTrail } from "./amazon_stalker_stall_recovery.js";
import {
  createMovementBodyGuard,
  createMovementPoseGuard,
} from "./creature_movement_bodies.js";
import {
  AMAZON_STALKER as C,
  createStalkerState,
  stepStalkerPerception,
  staggerStalker,
  stalkerStaggered,
  stalkerConcealed,
  stalkerMusicActive,
} from "./amazon_stalker_rules.js";

/** 独立环境追猎者：不进入食物或领主名册，因此永远没有击败与奖励结算。 */
export function createAmazonStalker(
  parent,
  {
    createModel,
    concealment,
    random = Math.random,
    createNavigation = createStalkerNavigation,
  },
) {
  const mesh = createModel();
  mesh.scale.setScalar(C.length);
  mesh.name = "amazon_ipupiara_roaming_horror";
  parent.add(mesh);
  const state = createStalkerState();
  const entry = {
    mesh,
    state,
    species: C,
    alive: true,
    invulnerable: true,
    impactOnly: true,
    enabled: true,
    prepared: false,
    recovering: false,
    retracing: false,
    distance: Infinity,
    cover: { covered: false, coverage: 0, clumps: 0 },
  };
  const forward = new T.Vector3(0, 0, -1),
    previousForward = new T.Vector3(0, 0, -1),
    escapeAway = new T.Vector3(),
    wanted = new T.Vector3(),
    nextForward = new T.Vector3(),
    previous = new T.Vector3(),
    next = new T.Vector3(),
    target = new T.Vector3(),
    mouth = new T.Vector3(),
    oldMouth = new T.Vector3(),
    relativeA = new T.Vector3(),
    relativeB = new T.Vector3(),
    closest = new T.Vector3(),
    orientation = new T.Quaternion(),
    nextOrientation = new T.Quaternion(),
    dynamicRotation = new T.Quaternion(),
    avoidGoal = new T.Vector3(),
    approachGoal = new T.Vector3(),
    avoidSide = new T.Vector3(),
    avoidDirection = new T.Vector3(),
    blockedHeading = new T.Vector3(),
    recoveryHeading = new T.Vector3(),
    recoveryPoint = new T.Vector3(),
    trailOrigin = new T.Vector3(),
    recoveryDirection = new T.Vector3(),
    recoveryRotation = new T.Quaternion(),
    recoveryWanted = new T.Quaternion();
  const unitBounds = mesh.userData.stalkerBounds;
  const radius = Math.max(
      7.8,
      (unitBounds?.radius ??
        (unitBounds
          ? Math.max(
              Math.abs(unitBounds.min.x),
              Math.abs(unitBounds.max.x),
              Math.abs(unitBounds.min.y),
              Math.abs(unitBounds.max.y),
            ) + 0.045
          : 0.2)) * C.length,
    ),
    halfLength = C.length * 0.52;
  const body = (
    mesh.userData.stalkerBody || [
      { center: [0, 0.02, -0.04], axes: [0.16, 0.17, 0.28] },
      { center: [0, 0.015, -0.34], axes: [0.085, 0.09, 0.15] },
    ]
  ).map((section) => ({
    center: section.center.isVector3
      ? section.center.clone()
      : new T.Vector3().fromArray(section.center),
    axes: section.axes.isVector3 ? section.axes.toArray() : section.axes,
    bone: section.bone,
    collider: {
      type: "ellipsoid",
      kind: "ipupiara_body",
      x: 0,
      y: 0,
      z: 0,
      axes: { x: 1, y: 1, z: 1 },
      rotation: new T.Quaternion(),
    },
  }));
  const cue = new T.Group();
  cue.name = "ipupiara_locked_strike_cue";
  parent.add(cue);
  const material = new T.MeshBasicMaterial({
    color: 0xe1c593,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  const geometry = new T.RingGeometry(
    0.84,
    1,
    36,
    1,
    -Math.PI * 0.34,
    Math.PI * 0.68,
  );
  for (let i = 0; i < 2; i++) {
    // 口缘两侧的水压弧贴合真实咬击位置，不能伪装成更远的伤害范围。
    const pressure = new T.Mesh(geometry, material);
    pressure.rotation.z = i * Math.PI;
    pressure.scale.set(4.3, 3.5, 1);
    cue.add(pressure);
  }
  let navigation,
    spawn,
    legalStarts = [],
    route = [],
    goal = null,
    directPursuitGoal = false,
    repathAt = 0,
    failedRouteUntil = 0,
    stuckFor = 0,
    bite = 0,
    biteCooldown = 0,
    strikeHit = false,
    speed = 0,
    disposed = false,
    initialized = false,
    pendingDamage = null,
    pendingContext = null,
    lockedAimPitch = 0,
    avoidUntil = 0,
    approachUntil = 0,
    approachReadyAt = 0,
    recoveryLeft = 0,
    recoverySign = -1,
    recoveryUntil = 0,
    recoveryNextAt = 0,
    trailRetryAt = 0,
    blockedHeadingValid = false,
    spawnMovementBodies;
  const movementGuard = createMovementBodyGuard(mesh, C.length, bodyColliders);
  const poseGuard = createMovementPoseGuard(mesh, C.length, bodyColliders);
  const recoveryTrail = createStalkerRecoveryTrail({ clear: clearRetrace });
  escapeAway.set(0, 0, 0);
  const safeMaxZ = NURSERY.predatorShoreLimit - halfLength - radius;
  const mouthLocal = mesh.userData.mouthAnchor?.isVector3
    ? mesh.userData.mouthAnchor.clone()
    : new T.Vector3().fromArray(mesh.userData.mouthAnchor || [0, 0, -0.48]);
  function mouthAt(out) {
    return out
      .copy(mouthLocal)
      .multiplyScalar(C.length)
      .applyQuaternion(mesh.quaternion)
      .add(mesh.position);
  }
  const playerPoints = Array.from({ length: 13 }, () => new T.Vector3()),
    oldPlayerPoints = Array.from({ length: 13 }, () => new T.Vector3()),
    playerDirection = new T.Vector3(),
    oldPlayerDirection = new T.Vector3();
  let contactLength = -1,
    contactOffsets = [];
  function preparePlayerPoints(player, position, previous, facing, oldFacing) {
    if (contactLength !== player.length) {
      contactLength = player.length;
      contactOffsets = bodyOffsets({
        length: player.length,
        radius: bodyRadius(player.length),
      }).map((offset) => -offset.z);
    }
    playerDirection.copy(facing || { x: 0, y: 0, z: -1 }).normalize();
    oldPlayerDirection.copy(oldFacing || playerDirection).normalize();
    for (let i = 0; i < contactOffsets.length; i++) {
      playerPoints[i]
        .copy(position)
        .addScaledVector(playerDirection, contactOffsets[i]);
      oldPlayerPoints[i]
        .copy(previous)
        .addScaledVector(oldPlayerDirection, contactOffsets[i]);
    }
  }
  const oldAnchors = [new T.Vector3(), new T.Vector3(), new T.Vector3()],
    anchors = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  function attackAnchors(out) {
    if (mesh.userData.getAttackAnchors) {
      mesh.userData.getAttackAnchors(out);
      return out;
    }
    mouthAt(out[0]);
    out[1].copy(out[0]);
    out[2].copy(out[0]);
    return out;
  }
  function poseClear(point, heading) {
    if (!navigation) return false;
    if (
      point.z > safeMaxZ ||
      point.y > -C.surfaceCentreDepth ||
      point.x < W.minX + halfLength + radius ||
      point.x > W.maxX - halfLength - radius ||
      point.z < W.minZ + halfLength + radius
    )
      return false;
    return navigation.clearPose
      ? navigation.clearPose(point, heading)
      : navigation.clearSegment(point, point, heading);
  }
  function clearTurn(from, to, oldDirection, direction) {
    // 每一步的旋转包络与平移同时采样，不能先拧身再把身体推出墙面。
    for (let i = 1; i <= 3; i++) {
      const fraction = i / 3;
      next.copy(from).lerp(to, fraction);
      wanted.copy(oldDirection).lerp(direction, fraction).normalize();
      if (!poseClear(next, wanted)) return false;
    }
    if (!navigation.clearSegment(from, to, direction)) return false;
    aquaticHeading(dynamicRotation, direction, 0, 0.62);
    return movementGuard.clear(from, to, dynamicRotation);
  }
  function finishRecovery(retryDelay) {
    recoveryTrail.stop();
    recoveryLeft = 0;
    recoveryNextAt = state.clock + retryDelay;
    entry.recovering = false;
    entry.retracing = false;
  }
  function clearRetrace(from, to, oldRotation, rotation) {
    if (navigation.clearPoseTransition)
      return (
        navigation.clearPoseTransition(from, to, oldRotation, rotation) &&
        movementGuard.clear(from, to, rotation, oldRotation)
      );
    recoveryDirection.set(0, 0, -1).applyQuaternion(oldRotation);
    recoveryHeading.set(0, 0, -1).applyQuaternion(rotation);
    for (let i = 1; i <= 3; i++) {
      const fraction = i / 3;
      next.copy(from).lerp(to, fraction);
      wanted
        .copy(recoveryDirection)
        .lerp(recoveryHeading, fraction)
        .normalize();
      if (!poseClear(next, wanted)) return false;
    }
    // 简单作者航图没有姿态航段接口时，保留原固定末朝向的保守限制。
    return (
      navigation.clearSegment(from, to, recoveryHeading) &&
      movementGuard.clear(from, to, rotation, oldRotation)
    );
  }
  function beginRecovery(retryDelay) {
    if (
      recoveryLeft > 0 ||
      state.clock < recoveryNextAt ||
      !blockedHeadingValid ||
      !poseClear(mesh.position, forward)
    )
      return false;
    if (
      state.clock >= trailRetryAt &&
      recoveryTrail.begin(mesh.position, mesh.quaternion, 12)
    ) {
      // 退够半个身体以上才重连航图，不能刚退出几米就驶回同一弯角。
      trailOrigin.copy(mesh.position);
      recoveryLeft = C.length * 0.6;
      recoveryUntil = state.clock + 16;
      entry.recovering = true;
      entry.retracing = true;
      approachUntil = 0;
      bite = 0;
      pendingDamage = null;
      pendingContext = null;
      return true;
    }
    // 直线连接假定瞬间改朝向，合法的斜身姿态也可能失去所有航点连接。
    // 先在真实水域缓退留出转身空间，避免没有目标后永远等待或原地旋转。
    // 尾部互相靠近时倒退未必合法；实体挡路才尝试有限直前划水，不强拧尾部。
    const strokes = movementGuard.blocker
      ? [-6, -3, -1.2, 6, 3, 1.2]
      : [-6, -3, -1.2];
    for (const stroke of strokes) {
      recoveryPoint.copy(mesh.position).addScaledVector(forward, stroke);
      if (!clearTurn(mesh.position, recoveryPoint, forward, forward)) continue;
      recoveryHeading.copy(blockedHeading);
      recoveryLeft = Math.abs(stroke);
      recoverySign = Math.sign(stroke);
      recoveryUntil = state.clock + 2.6;
      entry.recovering = true;
      approachUntil = 0;
      bite = 0;
      pendingDamage = null;
      pendingContext = null;
      return true;
    }
    recoveryNextAt = state.clock + retryDelay;
    return false;
  }
  function recoverLocally(dt, retryDelay) {
    if (!(recoveryLeft > 0)) return false;
    if (state.clock >= recoveryUntil) {
      finishRecovery(retryDelay);
      return false;
    }
    if (recoveryTrail.active) {
      const accepted = recoveryTrail.step(dt, mesh.position, mesh.quaternion);
      forward.set(0, 0, -1).applyQuaternion(mesh.quaternion).normalize();
      speed = Math.min(speed, 3);
      if (!accepted) trailRetryAt = state.clock + retryDelay * 2;
      if (
        !recoveryTrail.active ||
        mesh.position.distanceToSquared(trailOrigin) >= (C.length * 0.6) ** 2
      )
        finishRecovery(retryDelay);
      return accepted;
    }
    const step = Math.min(recoveryLeft, 3 * dt);
    aquaticHeading(recoveryWanted, recoveryHeading, 0, 0.62);
    recoveryRotation
      .copy(mesh.quaternion)
      .rotateTowards(recoveryWanted, dt * 0.22);
    recoveryDirection
      .set(0, 0, -1)
      .applyQuaternion(recoveryRotation)
      .normalize();
    recoveryPoint
      .copy(mesh.position)
      .addScaledVector(recoveryDirection, recoverySign * step);
    if (!clearTurn(mesh.position, recoveryPoint, forward, recoveryDirection)) {
      // 不强行转入其他身体；保持原朝向短暂倒游，也能留出空间而无需改变模型。
      recoveryRotation.copy(mesh.quaternion);
      recoveryDirection.copy(forward);
      recoveryPoint
        .copy(mesh.position)
        .addScaledVector(forward, recoverySign * step);
      if (!clearTurn(mesh.position, recoveryPoint, forward, forward)) {
        finishRecovery(retryDelay);
        return false;
      }
    }
    mesh.position.copy(recoveryPoint);
    mesh.quaternion.copy(recoveryRotation);
    forward.copy(recoveryDirection);
    recoveryLeft = Math.max(0, recoveryLeft - step);
    speed = Math.min(speed, 3);
    if (recoveryLeft < 1e-8) finishRecovery(retryDelay);
    return true;
  }
  function chooseCreatureDetour() {
    const blocker = movementGuard.blocker;
    if (!blocker) return false;
    avoidSide.set(-forward.z, 0, forward.x).normalize();
    const side =
      avoidSide.dot(
        avoidDirection.set(
          blocker.x - mesh.position.x,
          0,
          blocker.z - mesh.position.z,
        ),
      ) > 0
        ? -1
        : 1;
    const span =
      C.length * 0.85 +
      Math.max(
        blocker.axes?.x || 0,
        blocker.axes?.y || 0,
        blocker.axes?.z || 0,
      );
    for (let i = 0; i < 6; i++) {
      avoidDirection.copy(forward).multiplyScalar(i < 4 ? 0.3 : 0.8);
      if (i < 4)
        avoidDirection.addScaledVector(avoidSide, side * (i % 2 ? -1 : 1));
      if (i >= 2) avoidDirection.y += i % 2 ? -0.35 : 0.35;
      avoidDirection.normalize();
      avoidGoal.copy(mesh.position).addScaledVector(avoidDirection, span);
      if (
        !poseClear(avoidGoal, avoidDirection) ||
        !navigation.clearSegment(mesh.position, avoidGoal, avoidDirection)
      )
        continue;
      aquaticHeading(dynamicRotation, avoidDirection, 0, 0.62);
      if (!movementGuard.clear(mesh.position, avoidGoal, dynamicRotation))
        continue;
      goal = avoidGoal;
      approachUntil = 0;
      directPursuitGoal = false;
      route = [];
      avoidUntil = state.clock + 6;
      repathAt = avoidUntil;
      // 换一个绕行目标不等于已脱困；只有真实前进才清除连续受阻时间。
      bite = 0;
      pendingDamage = null;
      pendingContext = null;
      return true;
    }
    return false;
  }
  function reset() {
    recoveryTrail.reset();
    initialized = false;
    mesh.visible = true;
    Object.assign(state, createStalkerState());
    route = [];
    goal = null;
    directPursuitGoal = false;
    repathAt = 0;
    failedRouteUntil = 0;
    stuckFor = 0;
    bite = biteCooldown = speed = 0;
    strikeHit = false;
    pendingDamage = null;
    pendingContext = null;
    lockedAimPitch = 0;
    avoidUntil = approachUntil = approachReadyAt = 0;
    recoveryLeft = recoveryUntil = recoveryNextAt = 0;
    trailRetryAt = 0;
    blockedHeadingValid = false;
    entry.avoidingCreature = false;
    entry.recovering = false;
    entry.retracing = false;
    // 重开在下一帧前就须清除公开派生状态，不能留下旧咬击或隐蔽显示。
    entry.bite = entry.speed = 0;
    entry.staggered = entry.coverAvailable = false;
    entry.distance = Infinity;
    Object.assign(entry.cover, { covered: false, coverage: 0, clumps: 0 });
    cue.visible = false;
    if (legalStarts.length) {
      const draw = random();
      const index = Math.floor(
        T.MathUtils.clamp(
          Number.isFinite(draw) ? draw : 0,
          0,
          1 - Number.EPSILON,
        ) * legalStarts.length,
      );
      spawn = null;
      forward.set(0, 0, -1);
      aquaticHeading(mesh.quaternion, forward);
      mesh.userData.resetMotion?.();
      for (let attempt = 0; attempt < legalStarts.length; attempt++) {
        const candidate = legalStarts[(index + attempt) % legalStarts.length];
        mesh.position.copy(candidate);
        movementGuard.beginFrame(spawnMovementBodies, entry);
        if (movementGuard.clear(candidate, candidate, mesh.quaternion)) {
          spawn = candidate;
          break;
        }
      }
      if (!spawn) {
        entry.prepared = false;
        mesh.visible = false;
        throw Error("Ipupiara has no unoccupied legal roaming start");
      }
    }
    if (spawn) mesh.position.copy(spawn);
    forward.set(0, 0, -1);
    aquaticHeading(mesh.quaternion, forward);
    mesh.userData.resetMotion?.();
    recoveryTrail.record(mesh.position, mesh.quaternion);
    initialized = true;
  }
  async function prepare({
    heightAt,
    blocked,
    terrainRoot,
    colliders,
    movementBodies,
    yieldFrame = () => new Promise(requestAnimationFrame),
  }) {
    spawnMovementBodies = movementBodies;
    navigation = createNavigation({
      length: C.length,
      radius,
      heightAt,
      blocked,
      surfaceCentreDepth: C.surfaceCentreDepth,
    });
    await navigation.prepareBaked?.({ terrainRoot, colliders });
    let sliceStarted = performance.now();
    for (const _ of navigation.prepareSteps()) {
      if (disposed) return false;
      void _;
      if (performance.now() - sliceStarted > 7) {
        await yieldFrame();
        sliceStarted = performance.now();
      }
    }
    if (disposed) return false;
    legalStarts = navigation.points.filter((point) =>
      poseClear(point, forward),
    );
    if (!legalStarts.length)
      throw Error("Ipupiara has no legal full-body roaming start");
    entry.prepared = true;
    entry.navigation = navigation;
    reset();
    await mesh.userData.prepareMaterials?.({ priority: 10 });
    return true;
  }
  function departureRoute() {
    // 冲刺脱战后的暂时离开沿冻结方向选真实航路，不重新读取逃跑角色的位置。
    const candidates = navigation.points.filter((point) => {
      wanted.copy(point).sub(mesh.position);
      return wanted.lengthSq() >= 180 ** 2 && wanted.dot(escapeAway) > 90;
    });
    const draw = random();
    const offset = Math.floor(
      T.MathUtils.clamp(
        Number.isFinite(draw) ? draw : 0,
        0,
        1 - Number.EPSILON,
      ) * candidates.length,
    );
    for (let i = 0; i < Math.min(6, candidates.length); i++) {
      const destination = candidates[(offset + i) % candidates.length];
      const path = navigation.route(mesh.position, destination);
      const first = path.find((point) => point.distanceTo(mesh.position) >= 14);
      if (first && wanted.copy(first).sub(mesh.position).dot(escapeAway) > 0)
        return path;
    }
    return [];
  }
  function update(
    dt,
    {
      player,
      position,
      movementStart = position,
      playerForward,
      previousPlayerForward = playerForward,
      speed: playerSpeed,
      boosting,
      ink,
      blocked,
      heightAt,
      damage,
      notify,
      audio,
      reducedMotion = false,
      deferDamage = false,
      movementBodies,
    },
  ) {
    if (
      !initialized ||
      !entry.prepared ||
      disposed ||
      player.dead ||
      player.won ||
      player.timedOut ||
      !(dt > 0)
    ) {
      cue.visible = false;
      return;
    }
    dt = Math.max(0, Math.min(0.1, dt));
    const wasRetracing = recoveryTrail.active;
    movementGuard.beginFrame(movementBodies, entry);
    pendingDamage = null;
    pendingContext = null;
    entry.distance = mesh.position.distanceTo(position);
    concealment?.query(position, player.length, {
      forward: playerForward,
      out: entry.cover,
    });
    entry.coverAvailable = entry.cover.covered;
    const toPlayer = wanted.copy(position).sub(mesh.position).normalize();
    let sight =
      entry.distance < C.sightRange && !blocked(mesh.position, position);
    if (sight) {
      const steps = Math.max(1, Math.ceil(entry.distance / 6));
      for (let i = 1; i < steps; i++) {
        next.copy(mesh.position).lerp(position, i / steps);
        if (next.y <= heightAt(next.x, next.z) + 0.3) {
          sight = false;
          break;
        }
      }
    }
    const phaseBefore = state.phase;
    attackAnchors(oldAnchors);
    oldMouth.copy(oldAnchors[0]);
    const reach = bodyRadius(player.length) + 4.5;
    preparePlayerPoints(
      player,
      position,
      movementStart,
      playerForward,
      previousPlayerForward,
    );
    // 使用玩家实际鱼身多球，长鱼的头尾接触不能只看中心点。
    let nearestPlayerPoint = playerPoints[0],
      nearestMouthDistance = Infinity;
    for (let j = 0; j < contactOffsets.length; j++) {
      for (const anchor of oldAnchors) {
        const distance = anchor.distanceTo(playerPoints[j]);
        if (distance < nearestMouthDistance) {
          nearestMouthDistance = distance;
          nearestPlayerPoint = playerPoints[j];
        }
      }
    }
    let bodyNear = false;
    if (entry.distance <= C.length + player.length + C.closeContactRange) {
      const colliders = bodyColliders(),
        probeRadius = bodyRadius(player.length) + C.closeContactRange;
      // 只扩大感知探针；真实鱼身中心点已按原半径生成，不重新缩短长身多球。
      for (let j = 0; j < contactOffsets.length && !bodyNear; j++)
        bodyNear = isPositionBlocked(playerPoints[j], {
          colliders,
          radius: probeRadius,
          length: 0,
        });
    }
    const actualPlayerSpeed = position.distanceTo(movementStart) / dt;
    const mouthForwardGap = relativeA
      .copy(nearestPlayerPoint)
      .sub(oldMouth)
      .dot(forward);
    const rootForwardAlignment = relativeB
      .copy(position)
      .sub(mesh.position)
      .normalize()
      .dot(forward);
    // 缓游指令不能掩盖洋流造成的快速位移；撞墙也不能把普通巡航伪装成缓游。
    const concealmentSpeed = Math.max(playerSpeed, actualPlayerSpeed);
    stepStalkerPerception(state, dt, {
      position,
      speed: concealmentSpeed,
      boosting,
      sprintEffective: boosting && actualPlayerSpeed > C.chaseSpeed,
      playerLength: player.length,
      attackClearance: nearestMouthDistance - reach,
      bodyNear,
      cover: entry.cover.covered,
      lineOfSight: sight,
      inView: forward.dot(toPlayer) > Math.cos(C.sightHalfAngle),
      distance: entry.distance,
      ink: ink > 0.2,
    });
    if (phaseBefore !== state.phase) {
      recoveryTrail.stop();
      goal = null;
      directPursuitGoal = false;
      route = [];
      repathAt = 0;
      failedRouteUntil = 0;
      avoidUntil = approachUntil = approachReadyAt = 0;
      recoveryLeft = recoveryUntil = recoveryNextAt = 0;
      trailRetryAt = 0;
      blockedHeadingValid = false;
      entry.recovering = false;
      if (state.phase === "chase")
        notify?.("伊皮乌拉发现了你 · 冲刺脱离，或藏入高密植被缓游", 5);
      if (state.phase === "search") {
        if (state.searchReason === "outpaced" && state.escapeFrom) {
          escapeAway.copy(mesh.position).sub(state.escapeFrom);
          if (escapeAway.lengthSq() < 1) escapeAway.copy(forward).negate();
          escapeAway.normalize();
          notify?.("已甩开追击 · 它会搜索最后位置，再暂时离开", 4);
        } else notify?.("它失去了视线 · 保持隐蔽，等待它离开", 4);
      }
    }
    const staggered = stalkerStaggered(state);
    let aimPitch = 0;
    if (state.lastSeen) {
      wanted.copy(state.lastSeen).sub(mesh.position);
      aimPitch = T.MathUtils.clamp(
        Math.atan2(wanted.y, Math.hypot(wanted.x, wanted.z)),
        -0.32,
        0.32,
      );
    }
    biteCooldown = Math.max(0, biteCooldown - dt);
    if (state.phase !== "chase" || state.safe || state.concealed || staggered) {
      bite = 0;
      pendingDamage = null;
      pendingContext = null;
    }
    if (
      !bite &&
      !biteCooldown &&
      state.phase === "chase" &&
      !state.concealed &&
      mouthForwardGap >= -1.5 &&
      nearestMouthDistance < reach + 6 &&
      sight &&
      !staggered
    ) {
      bite = C.biteWarning + C.biteDuration;
      strikeHit = false;
      lockedAimPitch = aimPitch;
      biteCooldown = C.biteCooldown;
      notify?.("巨颚蓄势 · 冲刺侧闪", 2);
      audio?.bossAbility?.("ipupiara", "breath", {
        owner: entry,
        distance: entry.distance,
      });
    }
    const trackingBite = bite > C.biteDuration + C.biteLock;
    if (trackingBite) lockedAimPitch = aimPitch;
    // 目标处在长吻后、最小转弯圆内时，纯追中心会形成永远够不到的绕圈。
    // 只对仍可见的近身目标沿当前航向有限拉开，再重新接近；不追踪草中的位置。
    if (
      bite ||
      staggered ||
      state.phase !== "chase" ||
      state.concealed ||
      !sight
    )
      approachUntil = 0;
    if (
      !bite &&
      !staggered &&
      state.phase === "chase" &&
      !state.concealed &&
      sight &&
      state.clock >= approachReadyAt &&
      state.clock >= approachUntil &&
      state.clock >= avoidUntil &&
      !(recoveryLeft > 0) &&
      entry.distance < C.length * 0.5 &&
      mouthForwardGap < -1.5 &&
      nearestMouthDistance > reach + 6
    ) {
      // 没有可用拉开空间也要退避，不能在近墙位置每帧重复长段查询。
      approachReadyAt = state.clock + 1;
      const approachDistance = C.length * C.approachBodyLengths;
      approachGoal
        .copy(mesh.position)
        .addScaledVector(forward, approachDistance);
      if (
        poseClear(approachGoal, forward) &&
        navigation.clearSegment(mesh.position, approachGoal, forward)
      ) {
        // 大体型需要真正游出吻长与转弯弧，固定短计时会在嘴仍越过目标时反复折返。
        approachUntil =
          state.clock +
          Math.max(C.approachMinDuration, approachDistance / C.approachSpeed);
        approachReadyAt = state.clock + 6;
        goal = approachGoal;
        directPursuitGoal = false;
        route = [];
      }
    }
    if (
      state.clock < approachUntil &&
      mesh.position.distanceTo(approachGoal) < Math.max(3, speed * 0.2)
    )
      approachUntil = 0;
    const approaching = state.clock < approachUntil;
    if (goal === approachGoal && !approaching) {
      goal = null;
      repathAt = 0;
    }
    const wasStriking = bite > 0 && bite <= C.biteDuration;
    if (bite > 0) bite = Math.max(0, bite - dt);
    const striking = bite > 0 && bite <= C.biteDuration;
    if (striking && !wasStriking)
      audio?.bossAbility?.("ipupiara", "water", {
        owner: entry,
        distance: entry.distance,
      });
    let desiredSpeed = staggered
      ? 0
      : bite > 0
        ? C.attackSpeed
        : state.phase === "chase"
          ? C.chaseSpeed
          : state.phase === "search"
            ? C.searchSpeed
            : C.cruiseSpeed;
    if (
      (!bite || bite > C.biteDuration) &&
      !staggered &&
      state.phase === "chase" &&
      rootForwardAlignment > 0.2
    ) {
      // 接近与张口时按嘴部余量制动，不能在闭合前越过目标；收颚阶段才推进。
      const pace = Math.max(
        Number.isFinite(playerSpeed) ? playerSpeed : 0,
        actualPlayerSpeed,
      );
      desiredSpeed = Math.min(
        desiredSpeed,
        bite > C.biteDuration
          ? Math.max(2, pace + mouthForwardGap * 4)
          : Math.max(10, pace + (mouthForwardGap - reach - 3) * 2),
      );
    }
    if (goal && !staggered && !bite) {
      wanted.copy(goal).sub(mesh.position).normalize();
      const alignment = Math.max(0, forward.dot(wanted));
      desiredSpeed = Math.min(
        desiredSpeed,
        state.phase === "chase"
          ? 10 + 12 * alignment * alignment
          : 7 + 15 * alignment * alignment,
      );
    }
    if (approaching) desiredSpeed = Math.min(C.chaseSpeed, C.approachSpeed);
    speed = T.MathUtils.damp(speed, desiredSpeed, staggered ? 12 : 2.2, dt);
    previous.copy(mesh.position);
    previousForward.copy(forward);
    const reached =
      goal &&
      !directPursuitGoal &&
      !approaching &&
      mesh.position.distanceTo(goal) <
        (state.phase === "roam" ? 0.05 : Math.max(14, speed * 0.85));
    if (reached) {
      if (goal === avoidGoal) avoidUntil = 0;
      goal = route.shift() || null;
    }
    const avoiding = state.clock < avoidUntil;
    if (avoiding) {
      goal = avoidGoal;
      directPursuitGoal = false;
    }
    entry.avoidingCreature = avoiding;
    const departing =
      state.phase === "roam" &&
      state.escapeFrom &&
      state.clock < state.reacquireUntil;
    const retryDelay =
      state.phase === "chase" ? 0.8 : state.phase === "search" ? 0.55 : 2;
    if (recoveryLeft > 0 && state.clock >= recoveryUntil)
      finishRecovery(retryDelay);
    // 失败的航路单独退避；可直达目标的近身追击仍及时更新，不能影响咬合。
    if (
      !avoiding &&
      !approaching &&
      !(recoveryLeft > 0) &&
      state.clock >= failedRouteUntil &&
      ((!goal && (!departing || state.clock >= repathAt)) ||
        (state.phase !== "roam" && state.clock >= repathAt))
    ) {
      let directPath = false;
      if (state.phase === "roam") {
        if (!route.length || stuckFor > 1) {
          if (state.escapeFrom && state.clock < state.reacquireUntil) {
            blockedHeading.copy(escapeAway);
            blockedHeadingValid = blockedHeading.lengthSq() > 1e-8;
            route = departureRoute();
          }
          if (!route.length) {
            const far = navigation.roamTarget(mesh.position, random);
            if (far) {
              blockedHeading.copy(far).sub(mesh.position);
              blockedHeadingValid = blockedHeading.lengthSq() > 1e-8;
              if (blockedHeadingValid) blockedHeading.normalize();
            }
            route = far ? navigation.route(mesh.position, far) : [];
          }
        }
      } else if (state.lastSeen) {
        target.copy(state.lastSeen);
        target.y = Math.min(target.y, -C.surfaceCentreDepth);
        if (state.phase === "search") {
          const angle = state.phaseTime * 0.4;
          target.x += Math.cos(angle) * 18;
          target.z += Math.sin(angle) * 18;
        }
        blockedHeading.copy(target).sub(mesh.position);
        blockedHeadingValid = blockedHeading.lengthSq() > 1e-8;
        if (blockedHeadingValid) blockedHeading.normalize();
        directPath = navigation.clearSegment(mesh.position, target);
        route = directPath
          ? [target.clone()]
          : navigation.route(mesh.position, target);
        if (!route.length) {
          // 小鱼可躲进巨兽无法容纳的地形；巨兽从合法水域接近，不将玩家点投进自己身体。
          const nearest = navigation.points.reduce(
            (best, point) =>
              !best ||
              point.distanceToSquared(target) < best.distanceToSquared(target)
                ? point
                : best,
            null,
          );
          if (nearest) route = navigation.route(mesh.position, nearest);
        }
      }
      repathAt = state.clock + retryDelay;
      directPursuitGoal = directPath && state.phase === "chase";
      while (
        route.length &&
        route[0].distanceTo(mesh.position) <
          (state.phase === "roam" ? 0.05 : 14) &&
        !(directPursuitGoal && route.length === 1)
      )
        route.shift();
      goal = route.shift() || null;
      directPursuitGoal &&= !!goal;
      // 最近合法节点也可能已在脚下；空的有效航段不能被当作寻路成功。
      failedRouteUntil = !goal && !directPath ? repathAt : 0;
      if (
        !goal &&
        !bite &&
        !staggered &&
        (!directPath || state.phase === "chase")
      )
        beginRecovery(retryDelay);
    }
    if ((goal || bite > 0) && !staggered && !(recoveryLeft > 0)) {
      // 前摇早段以真实弧线对准最后目击点，末段及收颚锁向，保留明确侧闪窗口。
      if (bite > 0 && !trackingBite) wanted.copy(forward);
      else if (bite > 0 && state.lastSeen) {
        wanted.copy(state.lastSeen);
        wanted.y = Math.min(wanted.y, -C.surfaceCentreDepth);
        wanted.sub(mesh.position).normalize();
      } else wanted.copy(goal).sub(mesh.position).normalize();
      blockedHeading.copy(wanted);
      blockedHeadingValid = true;
      const pitchLimit = state.phase === "roam" ? Math.sin(0.62) : 0.58;
      const pitch = Math.asin(
        T.MathUtils.clamp(wanted.y, -pitchLimit, pitchLimit),
      );
      const yaw = Math.atan2(-wanted.x, -wanted.z);
      nextForward.set(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      );
      // 航图验证的是沿航段行进；巡游须在实际图点对准下一段，不能提前切弯。
      const aligningRoute =
        state.phase === "roam" &&
        !bite &&
        forward.dot(nextForward) < Math.cos(0.001);
      aquaticHeading(orientation, forward, 0, 0.62);
      aquaticHeading(nextOrientation, nextForward, 0, 0.62);
      orientation.rotateTowards(
        nextOrientation,
        dt *
          (aligningRoute
            ? C.turnRate
            : state.phase === "chase"
              ? Math.min(C.chaseTurnRate, speed / C.chaseTurnRadius)
              : C.turnRate * Math.min(1, speed / 9)),
      );
      nextForward.set(0, 0, -1).applyQuaternion(orientation).normalize();
      target
        .copy(mesh.position)
        .addScaledVector(
          nextForward,
          aligningRoute
            ? 0
            : state.phase === "roam" && goal
              ? Math.min(speed * dt, mesh.position.distanceTo(goal))
              : speed * dt,
        );
      if (clearTurn(mesh.position, target, forward, nextForward)) {
        mesh.position.copy(target);
        mesh.quaternion.copy(orientation);
        forward.copy(nextForward);
        stuckFor = 0;
      } else {
        stuckFor += dt;
        if (movementGuard.blocker && (!avoiding || stuckFor > 0.5))
          chooseCreatureDetour();
        // 贴障后先制动，再用缓慢划水检查每个转向姿态；不把身体投影到墙外。
        speed = T.MathUtils.damp(speed, 0, 8, dt);
        aquaticHeading(orientation, forward, 0, 0.62);
        orientation.rotateTowards(nextOrientation, dt * 0.22);
        nextForward.set(0, 0, -1).applyQuaternion(orientation).normalize();
        if (clearTurn(mesh.position, mesh.position, forward, nextForward)) {
          mesh.quaternion.copy(orientation);
          forward.copy(nextForward);
        }
        if (stuckFor > 0.65 && goal) {
          goal = null;
          directPursuitGoal = false;
          approachUntil = 0;
          route = [];
          // 只在放弃受阻目标时安排重试，不能每帧清零或向后推迟期限。
          failedRouteUntil = Math.max(repathAt, state.clock + retryDelay);
          beginRecovery(retryDelay);
        }
      }
    }
    if (!staggered && recoveryLeft > 0) recoverLocally(dt, retryDelay);
    const attack =
      bite > 0
        ? (C.biteWarning + C.biteDuration - bite) /
          (C.biteWarning + C.biteDuration)
        : 0;
    const resolvedSpeed = mesh.position.distanceTo(previous) / dt;
    // 蒙皮只跟随真实位移与转向，贴墙或停顿时不能继续表演高速推进。
    const oldYaw = Math.atan2(-previousForward.x, -previousForward.z);
    const newYaw = Math.atan2(-forward.x, -forward.z);
    const yawDelta = Math.atan2(
      Math.sin(newYaw - oldYaw),
      Math.cos(newYaw - oldYaw),
    );
    // 根运动合法之后，尾部弯曲也须扫掠领主等实体，避免先穿入再互相卡住。
    poseGuard.capture(movementBodies, entry);
    mesh.userData.animate?.(state.clock, resolvedSpeed / C.chaseSpeed, {
      attack,
      striking,
      warning: bite > C.biteDuration,
      stagger: staggered,
      phase: state.phase,
      phaseTime: state.phaseTime,
      aimPitch: bite > 0 ? lockedAimPitch : aimPitch,
      turn: T.MathUtils.clamp(yawDelta / (dt * C.turnRate), -1, 1),
      pitch: Math.asin(T.MathUtils.clamp(forward.y, -1, 1)),
    });
    poseGuard.constrain();
    if (!wasRetracing && !recoveryTrail.active)
      recoveryTrail.record(mesh.position, mesh.quaternion);
    attackAnchors(anchors);
    mouth.copy(anchors[0]);
    if (
      striking &&
      !strikeHit &&
      !state.safe &&
      !state.concealed &&
      !isNursery(position)
    ) {
      for (let i = 0; i < anchors.length && !strikeHit; i++) {
        for (let j = 0; j < contactOffsets.length && !strikeHit; j++) {
          relativeA.copy(oldAnchors[i]).sub(oldPlayerPoints[j]);
          relativeB.copy(anchors[i]).sub(playerPoints[j]);
          closest.copy(relativeB).sub(relativeA);
          const u = closest.lengthSq()
            ? T.MathUtils.clamp(
                -relativeA.dot(closest) / closest.lengthSq(),
                0,
                1,
              )
            : 0;
          closest.multiplyScalar(u).add(relativeA);
          if (
            closest.length() <= reach &&
            !blocked(anchors[i], playerPoints[j])
          ) {
            strikeHit = true;
            if (deferDamage) {
              pendingDamage = () => damage?.(C.biteDamage);
              pendingContext = {
                player,
                position,
                playerForward,
                boosting,
                speed: concealmentSpeed,
              };
            } else damage?.(C.biteDamage);
          }
        }
      }
    }
    cue.visible = bite > 0;
    cue.position.copy(mouth);
    if (mesh.userData.getMouthQuaternion)
      mesh.userData.getMouthQuaternion(cue.quaternion);
    else cue.quaternion.copy(mesh.quaternion);
    cue.scale.setScalar(reducedMotion ? 1 : 0.75 + attack * 0.25);
    material.color.setHex(striking ? 0x8fcfe1 : 0xd78b4b);
    material.opacity = reducedMotion
      ? 0.3
      : striking
        ? 0.8
        : 0.18 + attack * 0.28;
    entry.speed = resolvedSpeed;
    entry.bite = bite;
    entry.staggered = staggered;
  }
  function bodyColliders() {
    if (!entry.prepared || !mesh.visible || disposed) return [];
    mesh.updateWorldMatrix(true, true);
    return body.map(({ center, axes, collider, bone }) => {
      if (bone) next.copy(center).applyMatrix4(bone.matrixWorld);
      else
        next
          .copy(center)
          .multiplyScalar(C.length)
          .applyQuaternion(mesh.quaternion)
          .add(mesh.position);
      Object.assign(collider, { x: next.x, y: next.y, z: next.z });
      ["x", "y", "z"].forEach(
        (axis, i) => (collider.axes[axis] = axes[i] * C.length),
      );
      if (bone) bone.getWorldQuaternion(collider.rotation);
      else collider.rotation.copy(mesh.quaternion);
      return collider;
    });
  }
  function impact(owner, source) {
    if (!entry.prepared || owner.dead || owner.won || owner.timedOut)
      return false;
    const applied = staggerStalker(state, source);
    if (applied) {
      bite = 0;
      pendingDamage = null;
      pendingContext = null;
      cue.visible = false;
      entry.staggered = true;
    }
    return applied;
  }
  Object.assign(entry, {
    prepare,
    update,
    reset,
    bodyColliders,
    impact,
    settleAttack() {
      const hit = pendingDamage,
        contact = pendingContext;
      pendingDamage = null;
      pendingContext = null;
      if (
        !hit ||
        !contact ||
        disposed ||
        contact.player.dead ||
        contact.player.won ||
        contact.player.timedOut ||
        state.safe ||
        isNursery(contact.position) ||
        stalkerStaggered(state)
      )
        return;
      // 玩家实体约束和捕食结算会在排队后改变最终姿态；扣血前重查真实水草。
      // 速度仍取本帧玩家/洋流的已解析运动，不能把巨兽推挤校正当成玩家冲刺。
      concealment?.query(contact.position, contact.player.length, {
        forward: contact.playerForward,
        out: entry.cover,
      });
      entry.coverAvailable = entry.cover.covered;
      if (
        stalkerConcealed({
          cover: entry.cover.covered,
          speed: contact.speed,
          boosting: contact.boosting,
        })
      ) {
        state.concealed = true;
        bite = 0;
        cue.visible = false;
        entry.bite = 0;
        return;
      }
      if (!state.concealed) hit();
    },
    impactTargets: () => (entry.prepared && !disposed ? [entry] : []),
    getMusicActive: () => stalkerMusicActive(state, entry.distance),
    dispose() {
      if (disposed) return;
      disposed = true;
      pendingDamage = null;
      pendingContext = null;
      entry.enabled = false;
      recoveryLeft = 0;
      entry.recovering = false;
      spawnMovementBodies = null;
      movementGuard.beginFrame(null, null);
      poseGuard.capture(null, null);
      mesh.userData.dispose?.();
      mesh.removeFromParent();
      cue.removeFromParent();
      geometry.dispose();
      material.dispose();
      route = [];
      legalStarts = [];
      navigation?.dispose?.();
    },
  });
  mesh.visible = true;
  return entry;
}
