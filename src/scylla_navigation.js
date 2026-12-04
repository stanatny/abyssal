import * as T from "three";
import { steerScyllaSwim } from "./scylla_swim.js";
import { lordMoveClear, lordHeadingQuaternion } from "./lord_navigation.js";

const forward = new T.Vector3(0, 0, -1);

function routeState(entry) {
  return (entry.navigation.scyllaRoute ??= {
    replanIn: 0,
    hold: 0,
    side: 1,
    phase: null,
    detouring: false,
    goal: new T.Vector3(),
    requested: new T.Vector3(),
    bestGoal: new T.Vector3(),
    clearDistance: 0,
    planDistance: 0,
    candidate: new T.Vector3(),
    direction: new T.Vector3(),
    next: new T.Vector3(),
    rotation: new T.Quaternion(),
    predicted: new T.Vector3(),
    checked: new T.Vector3(),
    predictedRotation: new T.Quaternion(),
    checkedRotation: new T.Quaternion(),
    bodyForward: new T.Vector3(),
  });
}

export function resetScyllaNavigation(entry) {
  const state = entry.navigation?.scyllaRoute;
  if (!state) return;
  state.replanIn = state.hold = 0;
  state.phase = null;
  state.detouring = false;
  state.side = 1;
  if (state.boundaryRecovery) {
    state.boundaryRecovery.remaining = 0;
    state.boundaryRecovery.travelled = 0;
    state.boundaryRecovery.retryIn = 0;
  }
}

/** 先检查真实转弯弧线并向前绕柱；明确启用恢复的河鳄受阻后可短暂倒游。 */
export function moveLordOnSwimArc(
  entry,
  wanted,
  speed,
  dt,
  heightAt,
  blocked,
  turnRate,
) {
  if (!entry.navigation || !(dt > 0 && speed > 0)) return false;
  const profile = entry.mesh.userData.swimArcProfile;
  if (turnRate === 0) {
    if (!profile) return false;
    const next = entry.motion.next
      .copy(entry.mesh.position)
      .addScaledVector(wanted, speed * dt);
    if (
      blocked(entry.mesh.position, next) ||
      !lordMoveClear(
        entry,
        entry.mesh.position,
        next,
        entry.mesh.quaternion,
        heightAt,
        blocked,
      )
    )
      return false;
    entry.mesh.position.copy(next);
    entry.navigation.recoveredThisFrame = true;
    return true;
  }
  const state = routeState(entry),
    position = entry.mesh.position,
    rotation = entry.mesh.quaternion,
    length = entry.state.species.length;
  const recoveryRules = profile?.boundaryRecovery,
    recovery = recoveryRules
      ? (state.boundaryRecovery ??= {
          remaining: 0,
          travelled: 0,
          retryIn: 0,
          direction: new T.Vector3(),
          checked: new T.Vector3(),
          next: new T.Vector3(),
        })
      : null;
  if (state.phase !== entry.state.phase) {
    state.phase = entry.state.phase;
    state.replanIn = state.hold = 0;
    state.detouring = false;
    if (recovery) {
      recovery.remaining = recovery.travelled = recovery.retryIn = 0;
    }
  }
  state.replanIn = Math.max(0, state.replanIn - dt);
  state.hold = Math.max(0, state.hold - dt);

  const advance = (from, q, goal, stepDt, out, outQ) => {
    steerScyllaSwim(
      state.direction,
      q,
      goal,
      stepDt,
      turnRate,
      speed * stepDt,
      length,
      profile,
    );
    lordHeadingQuaternion(
      outQ,
      state.direction,
      false,
      entry.navigation.pitchLimit,
    );
    out.copy(from).addScaledVector(state.direction, speed * stepDt);
  };
  const clear = (from, to, q, previousQ) =>
    !blocked(from, to) &&
    lordMoveClear(entry, from, to, q, heightAt, blocked, previousQ);
  // 仅明确启用的河鳄可在前进弧无解时短暂倒游。保持完整身体、原朝向和
  // 领地边界，每段都经过原扫掠；受封闭障碍阻挡时定时重试，不能穿墙回家。
  const retreat = () => {
    const travel = Math.min(recovery.remaining, recoveryRules.speed * dt);
    recovery.next.copy(position).addScaledVector(recovery.direction, -travel);
    if (!clear(position, recovery.next, rotation, rotation)) {
      recovery.remaining = 0;
      recovery.retryIn = recoveryRules.retryDelay;
      return false;
    }
    position.copy(recovery.next);
    recovery.remaining = Math.max(0, recovery.remaining - travel);
    recovery.travelled += travel;
    entry.heading.copy(forward).applyQuaternion(rotation);
    entry.navigation.recoveredThisFrame = true;
    return true;
  };
  const startRetreat = () => {
    const budget = Math.max(
      0,
      length * recoveryRules.maxDistanceLengths - recovery.travelled,
    );
    recovery.direction.copy(forward).applyQuaternion(rotation);
    for (const fraction of [recoveryRules.distanceLengths, 0.4, 0.2, 0.08]) {
      const distance = Math.min(budget, length * fraction);
      if (distance < 0.1) break;
      const steps = Math.ceil(distance / 4);
      recovery.checked.copy(position);
      let clearPath = true;
      for (let step = 1; step <= steps; step++) {
        recovery.next
          .copy(position)
          .addScaledVector(recovery.direction, (-distance * step) / steps);
        if (!clear(recovery.checked, recovery.next, rotation, rotation)) {
          clearPath = false;
          break;
        }
        recovery.checked.copy(recovery.next);
      }
      if (clearPath) {
        recovery.remaining = distance;
        return true;
      }
    }
    recovery.retryIn = recoveryRules.retryDelay;
    return false;
  };
  if (recovery?.remaining > 1e-6) return retreat();
  if (recovery?.retryIn > 0) {
    recovery.retryIn = Math.max(0, recovery.retryIn - dt);
    if (recovery.retryIn > 1e-8) return false;
  }
  const routeClear = (goal) => {
    state.clearDistance = 0;
    state.predicted.copy(position);
    state.checked.copy(position);
    state.predictedRotation.copy(rotation);
    state.checkedRotation.copy(rotation);
    let distance = 0,
      sinceCheck = 0;
    const horizon = length * 0.8;
    while (distance < horizon - 1e-6) {
      const stepDt = Math.min(0.12, (horizon - distance) / speed),
        travel = speed * stepDt;
      advance(
        state.predicted,
        state.predictedRotation,
        goal,
        stepDt,
        state.predicted,
        state.predictedRotation,
      );
      distance += travel;
      sinceCheck += travel;
      if (sinceCheck < 4 && distance < horizon - 1e-6) continue;
      if (
        !clear(
          state.checked,
          state.predicted,
          state.predictedRotation,
          state.checkedRotation,
        )
      )
        return false;
      state.checked.copy(state.predicted);
      state.checkedRotation.copy(state.predictedRotation);
      state.clearDistance = distance;
      sinceCheck = 0;
    }
    return true;
  };
  const plan = () => {
    state.requested.copy(wanted);
    state.bodyForward.copy(forward).applyQuaternion(rotation);
    state.next.copy(position).addScaledVector(state.bodyForward, length * 0.8);
    // 在硬边界前开始向领地内部走弧线，仍用原来的完整领地检查净空。
    if (
      !entry.state.pursuitStarted &&
      position.distanceTo(entry.home) > entry.radius * 0.6 &&
      state.next.distanceTo(entry.home) > entry.radius + 22 - length * 0.5
    ) {
      state.requested.copy(entry.home).sub(position).normalize();
      state.hold = 0;
    }
    if (state.detouring && state.hold > 0 && routeClear(state.goal)) {
      state.planDistance = state.clearDistance;
      return true;
    }
    if (routeClear(state.requested)) {
      state.goal.copy(state.requested);
      state.detouring = false;
      state.hold = 0;
      state.planDistance = state.clearDistance;
      return true;
    }
    state.bodyForward.copy(forward).applyQuaternion(rotation);
    const yaw = Math.atan2(-state.bodyForward.x, -state.bodyForward.z);
    let bestDistance = 0,
      bestSide = state.side;
    // 固定绕行侧一小段时间，避免每帧左右换向；候选均为可执行的前进弧线。
    for (let i = 0; i < 11; i++) {
      const side = i % 2 ? -state.side : state.side,
        turn = i >= 8 ? 0 : i >= 6 ? Math.PI : Math.PI / 2,
        pitch =
          i === 10
            ? 0
            : i >= 8
              ? i === 8
                ? 0.35
                : -0.35
              : i < 2 || i >= 6
                ? 0
                : i < 4
                  ? 0.35
                  : -0.35;
      state.candidate.set(
        -Math.sin(yaw + side * turn) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw + side * turn) * Math.cos(pitch),
      );
      if (!routeClear(state.candidate)) {
        if (state.clearDistance > bestDistance) {
          bestDistance = state.clearDistance;
          bestSide = side;
          state.bestGoal.copy(state.candidate);
        }
        continue;
      }
      state.goal.copy(state.candidate);
      state.side = side;
      state.detouring = true;
      state.hold = 1.6;
      state.planDistance = state.clearDistance;
      return true;
    }
    // 窄路可分段前进再规划，不能要求一条固定目标弧线走完全部远景距离。
    if (bestDistance >= length * 0.2) {
      state.goal.copy(state.bestGoal);
      state.side = bestSide;
      state.detouring = true;
      state.hold = 0.8;
      state.planDistance = bestDistance;
      return true;
    }
    return false;
  };
  if (state.replanIn === 0) {
    if (!plan()) return recovery && startRetreat() ? retreat() : false;
    state.replanIn = Math.min(0.45, state.planDistance / (speed * 3));
  }
  advance(position, rotation, state.goal, dt, state.next, state.rotation);
  if (!clear(position, state.next, state.rotation, rotation)) {
    state.replanIn = 0;
    state.hold = 0;
    if (!plan()) return recovery && startRetreat() ? retreat() : false;
    state.replanIn = Math.min(0.45, state.planDistance / (speed * 3));
    advance(position, rotation, state.goal, dt, state.next, state.rotation);
    if (!clear(position, state.next, state.rotation, rotation)) return false;
  }
  position.copy(state.next);
  rotation.copy(state.rotation);
  entry.heading.copy(state.direction);
  entry.navigation.recoveredThisFrame = true;
  if (recovery) recovery.travelled = 0;
  return true;
}

export { moveLordOnSwimArc as moveScyllaWithClearance };
