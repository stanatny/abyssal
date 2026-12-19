import * as THREE from "three";
import { castSegment, bodyOffsets, bodyRadius } from "./collision.js";
import { eligibleEuropaEscortHunter } from "./europa_rescue_escort.js";
import { EUROPA_EVACUATION_RULES as R } from "./europa_rescue_config.js";

/** 护航只征用沿线原有居民；路线、预警、退却都不改写生物位置或生成额外食物。 */
export function createEuropaRescueEncounters({
  sites = [],
  pathClear = () => true,
} = {}) {
  const slots = sites.map((site, i) => ({
    site,
    index: i,
    phase: "pending",
    entity: null,
    path: [],
    timer: 0,
    triggerStart: 0,
    lastPhase: "idle",
    pendingSeconds: 0,
    nextAttempt: 0,
  }));
  const selected = new Set(),
    reserved = new Set(),
    events = [],
    ambient = new Map();
  let clock = 0,
    capsulePosition = new THREE.Vector3(),
    active = false;
  const vector = (p) => new THREE.Vector3(p.x, p.y, p.z);
  const live = (e) =>
    e &&
    !(e.hiddenFor > 0) &&
    !e.dead &&
    !e.retired &&
    !e.disabled &&
    e.enabled !== false;
  function release(entity) {
    // 任务征用结束时恢复共享特殊攻击冷却，不改姿态、血量或既有攻击记录。
    if (entity?.hunter)
      entity.hunter.cooldown = Math.max(
        entity.hunter.cooldown || 0,
        entity.hunter.ability?.cooldownMin || 0,
      );
    selected.delete(entity);
  }
  function stop() {
    for (const entity of selected) release(entity);
    ambient.clear();
    active = false;
  }
  function reset() {
    stop();
    clock = 0;
    active = false;
    selected.clear();
    reserved.clear();
    events.length = 0;
    for (const slot of slots)
      Object.assign(slot, {
        phase: "pending",
        entity: null,
        path: [],
        timer: 0,
        triggerStart: 0,
        lastPhase: "idle",
        pendingSeconds: 0,
        nextAttempt: 0,
      });
  }
  function finish(slot, reason = "passed") {
    slot.phase = "cleared";
    release(slot.entity);
    events.push({
      kind: "rescue_encounter_cleared",
      index: slot.index + 1,
      reason,
    });
  }
  function acquire(slot, entities) {
    if (selected.size >= 2 || clock < slot.nextAttempt) return;
    slot.nextAttempt = clock + 1;
    const matching = entities.filter(
      (e) =>
        e.species?.kind === slot.site.kind &&
        live(e) &&
        eligibleEuropaEscortHunter(e, slot.site.position, { radius: Infinity }),
    );
    if (!matching.length) {
      finish(slot, "resident_cleared");
      return;
    }
    // 首选原巡逻居民；真实巡游暂时受阻时，尝试能完整游到的现有同类。
    matching.sort(
      (a, b) =>
        Number(b.populationIndex === slot.site.populationIndex) -
          Number(a.populationIndex === slot.site.populationIndex) ||
        a.mesh.position.distanceToSquared(slot.site.position) -
          b.mesh.position.distanceToSquared(slot.site.position),
    );
    const points = [...(slot.site.approachRoute || []), slot.site.position].map(
      vector,
    );
    for (const candidate of matching) {
      if (
        reserved.has(candidate) ||
        ["windup", "active"].includes(candidate.hunter?.phase)
      )
        continue;
      let first = -1;
      for (let i = points.length - 1; i >= 0; i--)
        if (pathClear(candidate.mesh.position, points[i], candidate)) {
          first = i;
          break;
        }
      if (first < 0) continue;
      if (
        points
          .slice(first, -1)
          .some((p, i) => !pathClear(p, points[first + i + 1], candidate))
      )
        continue;
      slot.entity = candidate;
      slot.path = points.slice(first);
      slot.phase = "approaching";
      slot.timer = 0;
      slot.triggerStart = candidate.hunter?.triggerCount || 0;
      reserved.add(candidate);
      selected.add(candidate);
      events.push({
        kind: "rescue_encounter_approach",
        index: slot.index + 1,
        entity: candidate,
      });
      return;
    }
    // 单次通路受阻不代表伏击已完成；保留居民正常游动并限频重试。
    if (slot.pendingSeconds >= 60) finish(slot, "passage_unavailable");
  }
  function step(dt, options = {}) {
    if (!options.active || !(dt > 0) || !Number.isFinite(dt)) return;
    active = true;
    clock += dt;
    capsulePosition.copy(options.capsule.position);
    for (const [entity, entry] of ambient) {
      if (!live(entity) || !(options.entities || []).includes(entity)) {
        release(entity);
        ambient.delete(entity);
        continue;
      }
      entry.timer += dt;
      if (entry.phase === "repelled") {
        if (entry.timer >= R.repelSeconds) {
          release(entity);
          ambient.delete(entity);
        }
      } else if (
        !eligibleEuropaEscortHunter(entity, capsulePosition, { radius: 240 }) &&
        !["windup", "active"].includes(entity.hunter?.phase)
      ) {
        release(entity);
        ambient.delete(entity);
      } else if (entry.phase === "warning" && entry.timer >= R.warningSeconds) {
        entry.phase = "active";
        entry.timer = 0;
      }
    }
    for (const slot of slots) {
      if (
        slot.phase === "pending" &&
        options.progress >=
          (slot.site.activationProgress ?? (slot.index ? 0.48 : 0))
      ) {
        slot.pendingSeconds += dt;
        acquire(slot, options.entities || []);
      }
      if (["pending", "cleared"].includes(slot.phase)) continue;
      const e = slot.entity;
      if (!live(e) || !(options.entities || []).includes(e)) {
        finish(slot, "resident_cleared");
        continue;
      }
      slot.timer += dt;
      while (slot.path.length && e.mesh.position.distanceTo(slot.path[0]) < 16)
        slot.path.shift();
      const legalTarget = eligibleEuropaEscortHunter(e, capsulePosition, {
        radius: Infinity,
      });
      if (
        slot.phase === "approaching" &&
        legalTarget &&
        e.mesh.position.distanceTo(capsulePosition) < 110 &&
        capsulePosition.distanceTo(slot.site.position) < 125
      ) {
        slot.phase = "warning";
        slot.timer = 0;
        events.push({
          kind: "rescue_encounter_warning",
          index: slot.index + 1,
          seconds: R.warningSeconds,
          entity: e,
        });
      }
      if (slot.phase === "warning" && slot.timer + 1e-9 >= R.warningSeconds) {
        slot.phase = "active";
        slot.timer = 0;
        if (e.hunter) e.hunter.cooldown = 0;
        e.cooldown = Math.min(e.cooldown || 0, 0);
      }
      if (slot.phase === "active") {
        if (e.hunter && e.hunter.phase === "idle")
          e.hunter.cooldown = Math.min(e.hunter.cooldown, 2);
        const charges = (e.hunter?.triggerCount || 0) - slot.triggerStart;
        if (
          charges >= R.maxCharges &&
          ["recover", "idle"].includes(e.hunter?.phase)
        )
          finish(slot);
        else if (
          (!legalTarget || slot.timer > 42) &&
          !["windup", "active"].includes(e.hunter?.phase)
        )
          finish(slot, "left_territory");
      }
      if (slot.phase === "repelled" && slot.timer >= R.repelSeconds)
        finish(slot, "intercepted");
      if (slot.phase === "approaching" && slot.timer > 60)
        finish(slot, "passage_unavailable");
      slot.lastPhase = e.hunter?.phase;
    }
  }
  function isPlannedResident(entity) {
    return slots.some(
      ({ site }) =>
        entity.species?.kind === site.kind &&
        (site.populationIndex === undefined ||
          entity.populationIndex === site.populationIndex),
    );
  }
  function registerAmbient(entities) {
    if (!active) return;
    for (const entity of entities) {
      if (selected.size >= 2) break;
      if (
        !live(entity) ||
        reserved.has(entity) ||
        isPlannedResident(entity) ||
        ["windup", "active"].includes(entity.hunter?.phase)
      )
        continue;
      reserved.add(entity);
      selected.add(entity);
      ambient.set(entity, { entity, phase: "warning", timer: 0, index: -1 });
      events.push({ kind: "rescue_encounter_warning", ambient: true, entity });
    }
  }
  function intent(entity) {
    if (!active || !selected.has(entity)) return null;
    const slot =
      slots.find((s) => s.entity === entity && s.phase !== "cleared") ||
      ambient.get(entity);
    if (!slot) return null;
    let target;
    if (slot.phase === "repelled") target = slot.retreat;
    else if (slot.phase === "approaching")
      target = slot.path[0] || slot.site.position;
    else target = capsulePosition;
    return {
      target,
      range: R.hunterReach,
      canAttack: slot.phase === "active",
      hold:
        slot.phase === "warning" &&
        entity.mesh.position.distanceTo(capsulePosition) < 58,
      phase: slot.phase,
      index: slot.index + 1,
    };
  }
  function repel(entity) {
    const slot =
      slots.find(
        (s) =>
          s.entity === entity &&
          ["approaching", "warning", "active"].includes(s.phase),
      ) || ambient.get(entity);
    if (slot && !["approaching", "warning", "active"].includes(slot.phase))
      return false;
    if (!slot) return false;
    const away = entity.mesh.position.clone().sub(capsulePosition);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    away.normalize();
    const desired = entity.mesh.position.clone().addScaledVector(away, 80);
    slot.retreat = pathClear(entity.mesh.position, desired, entity)
      ? desired
      : (slot.site?.approachRoute?.at(-2) || entity.mesh.position).clone();
    slot.phase = "repelled";
    slot.timer = 0;
    if (entity.hunter)
      Object.assign(entity.hunter, {
        phase: "recover",
        timer: 0,
        phaseDuration: 2.8,
        cooldown: 2,
        speedMultiplier: 0.6,
        damageMultiplier: 1,
        justTriggered: false,
      });
    events.push({ kind: "rescue_intercepted", index: slot.index + 1, entity });
    return true;
  }
  function snapshot() {
    // 征用集合还负责六秒退场动作。雷达和拦截提示只跟踪正在锁定或攻击的猎手。
    const slot = slots.find(
      (s) =>
        selected.has(s.entity) &&
        live(s.entity) &&
        !["pending", "cleared"].includes(s.phase),
    );
    const threats = [];
    let ambientCount = 0;
    for (const entity of selected) {
      const entry =
        ambient.get(entity) || slots.find((s) => s.entity === entity);
      if (!live(entity) || !["warning", "active"].includes(entry?.phase))
        continue;
      if (entry.index < 0) ambientCount++;
      threats.push({
        position: entity.mesh.position.clone(),
        name: entity.species.label || entity.species.kind,
        phase: entry.phase,
        index: entry.index + 1,
        warningRemaining:
          entry.phase === "warning"
            ? Math.max(0, R.warningSeconds - entry.timer)
            : 0,
      });
    }
    // 先显示已进入进攻状态的目标；其余按锁定余时排序，余时相同保留征用顺序。
    if (threats.length > 1)
      threats.sort((a, b) => a.warningRemaining - b.warningRemaining);
    const visible = threats[0];
    return {
      index:
        visible?.index ||
        (slot
          ? slot.index + 1
          : (slots.find((s) => s.phase === "pending")?.index ??
              slots.length - 1) + 1),
      total: slots.length,
      phase:
        visible?.phase ||
        slot?.phase ||
        (slots.length && slots.every((s) => s.phase === "cleared")
          ? "cleared"
          : "pending"),
      threatCount: threats.length,
      ambientCount,
      warningRemaining: visible?.warningRemaining ?? 0,
      threats,
      cleared: slots.filter((s) => s.phase === "cleared").length,
    };
  }
  return {
    reset,
    stop,
    registerAmbient,
    isPlannedResident,
    step,
    selected,
    reserved,
    intent,
    repel,
    snapshot,
    events: () => events.splice(0),
    holdCapsule: () =>
      slots.some(
        (s) =>
          (["approaching", "warning", "active", "repelled"].includes(s.phase) ||
            (s.phase === "pending" && s.pendingSeconds > 0)) &&
          capsulePosition.distanceTo(s.site.position) < 14,
      ),
  };
}

/** 冲刺头部必须扫到真实躯干截面，不能隔墙、背身或仅凭靠近就拦截。 */
export function europaEscortInterception({
  sprinting,
  speed,
  playerLength,
  playerPosition,
  forward,
  noseStart,
  noseEnd,
  predatorPrevious,
  predatorPosition,
  bodyColliders,
  blocked = () => false,
}) {
  if (
    !sprinting ||
    !(speed >= 18) ||
    !(playerLength >= 25) ||
    !bodyColliders?.length ||
    !noseStart ||
    !noseEnd
  )
    return null;
  const toward = new THREE.Vector3().subVectors(
    predatorPosition,
    playerPosition,
  );
  if (toward.lengthSq() < 1e-9 || toward.normalize().dot(forward) < 0.35)
    return null;
  const start = new THREE.Vector3(noseStart.x, noseStart.y, noseStart.z).add(
    new THREE.Vector3().subVectors(predatorPosition, predatorPrevious),
  );
  const radius = Math.max(0.35, playerLength * 0.035);
  if (
    blocked(noseStart, noseEnd, radius) ||
    blocked(noseEnd, predatorPosition, 0.1)
  )
    return null;
  return castSegment(start, noseEnd, bodyColliders, radius);
}

/** 沿共享完整身体的前端取冲撞点；进食入口（尤其乌贼后口）不能替代物理前端。 */
export function europaEscortRamNose({
  playerPosition,
  previousPlayer,
  forward,
  previousForward = forward,
  playerLength,
}) {
  if (
    !(playerLength > 0) ||
    ![playerPosition, previousPlayer, forward, previousForward].every(
      (p) => p && ["x", "y", "z"].every((k) => Number.isFinite(p[k])),
    )
  )
    return null;
  const radius = bodyRadius(playerLength);
  const offset = bodyOffsets({ length: playerLength, radius, forward }).at(-1);
  const leading = Math.hypot(offset.x, offset.y, offset.z) + radius;
  const a = new THREE.Vector3(
      previousForward.x,
      previousForward.y,
      previousForward.z,
    ),
    b = new THREE.Vector3(forward.x, forward.y, forward.z);
  if (a.lengthSq() < 1e-9 || b.lengthSq() < 1e-9) return null;
  return {
    start: new THREE.Vector3(
      previousPlayer.x,
      previousPlayer.y,
      previousPlayer.z,
    ).addScaledVector(a.normalize(), leading),
    end: new THREE.Vector3(
      playerPosition.x,
      playerPosition.y,
      playerPosition.z,
    ).addScaledVector(b.normalize(), leading),
  };
}
