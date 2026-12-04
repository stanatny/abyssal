import { isNursery } from "./nursery_rules.js";

export const AMAZON_STALKER = Object.freeze({
  kind: "ipupiara",
  label: "伊皮乌拉",
  length: 60,
  cruiseSpeed: 15,
  chaseSpeed: 22,
  attackSpeed: 22,
  surfaceCentreDepth: 5,
  searchSpeed: 9,
  turnRate: 0.62,
  chaseTurnRate: 1,
  chaseTurnRadius: 10,
  approachBodyLengths: 0.8,
  approachSpeed: 14,
  approachMinDuration: 2.8,
  sightRange: 360,
  closeSightRange: 36,
  closeContactRange: 24,
  sightHalfAngle: 1.36,
  slowLimit: 6.2,
  lostSightDelay: 1.1,
  searchDuration: 9,
  escapeSprintDuration: 3,
  escapeGapGain: 30,
  escapeRootDistance: 55,
  escapeAttackClearance: 32,
  escapeReacquireDelay: 33,
  escapeNearPadding: 12,
  staggerDuration: 1.7,
  impactImmunity: 9,
  biteWarning: 0.85,
  biteLock: 0.3,
  biteDuration: 0.22,
  biteCooldown: 3.4,
  biteDamage: 40,
});

/** 更新感知和延迟伤害共享同一资格；真实覆盖和实际低速缺一不可。 */
export function stalkerConcealed({
  cover = false,
  speed = Infinity,
  boosting = false,
} = {}) {
  return (
    cover === true &&
    !boosting &&
    Number.isFinite(speed) &&
    speed >= 0 &&
    speed <= AMAZON_STALKER.slowLimit
  );
}

export function createStalkerState() {
  return {
    clock: 0,
    phase: "roam",
    phaseTime: 0,
    lostFor: 0,
    lastSeen: null,
    sprintStartDistance: null,
    sprintFor: 0,
    searchReason: null,
    escapedAt: null,
    reacquireUntil: -Infinity,
    escapeFrom: null,
    staggerUntil: -Infinity,
    immuneUntil: -Infinity,
    discovered: false,
    concealed: false,
    safe: true,
    transition: 0,
  };
}

/** 炸药只争取一次有限停顿；鱼雷和尸爆共用免控时间，不能轮流刷新。 */
export function staggerStalker(state, source) {
  if (!["missile", "corpse"].includes(source)) return false;
  if (state.clock < state.immuneUntil) return false;
  state.staggerUntil = state.clock + AMAZON_STALKER.staggerDuration;
  state.immuneUntil = state.clock + AMAZON_STALKER.impactImmunity;
  return true;
}

export function stalkerStaggered(state) {
  return state.clock < state.staggerUntil;
}

/** 丢失视线后只保存最后目击点；搜索状态不得继续读取隐蔽玩家的坐标。 */
export function stepStalkerPerception(
  state,
  dt,
  {
    position,
    speed = Infinity,
    boosting = false,
    cover = false,
    lineOfSight = false,
    inView = false,
    distance = Infinity,
    ink = false,
    sprintEffective = false,
    attackClearance = -Infinity,
    bodyNear = false,
    playerLength = 3,
  },
) {
  if (!Number.isFinite(dt) || dt <= 0) return state;
  state.clock += dt;
  state.phaseTime += dt;
  const resetSprint = () => {
    state.sprintStartDistance = null;
    state.sprintFor = 0;
  };
  const clearEscape = () => {
    state.escapedAt = null;
    state.reacquireUntil = -Infinity;
    state.escapeFrom = null;
    if (state.searchReason === "outpaced") state.searchReason = null;
  };
  if (state.clock >= state.reacquireUntil) clearEscape();
  state.safe = isNursery(position);
  state.concealed = stalkerConcealed({ cover, speed, boosting });
  const nearReacquireDistance =
    AMAZON_STALKER.length * 0.52 +
    Math.max(3, Number.isFinite(playerLength) ? playerLength : 3) * 0.42 +
    AMAZON_STALKER.escapeNearPadding;
  const escapeHysteresis =
    state.escapeFrom !== null && state.clock < state.reacquireUntil;
  const closeContact =
    bodyNear === true ||
    (Number.isFinite(attackClearance) &&
      attackClearance <= AMAZON_STALKER.closeContactRange);
  const visible =
    !state.safe &&
    !state.concealed &&
    !ink &&
    lineOfSight &&
    (inView || distance <= AMAZON_STALKER.closeSightRange || closeContact) &&
    distance <= AMAZON_STALKER.sightRange &&
    (!escapeHysteresis || distance <= nearReacquireDistance || closeContact);
  const change = (phase) => {
    if (state.phase === phase) return;
    state.phase = phase;
    state.phaseTime = 0;
    state.transition++;
  };
  if (state.safe) {
    state.lostFor = 0;
    state.lastSeen = null;
    state.searchReason = null;
    resetSprint();
    clearEscape();
    change("roam");
  } else if (visible) {
    if (state.phase !== "chase") {
      resetSprint();
      state.searchReason = null;
      // 真正重新接近会恢复追击，但原33秒期限保留，不能反复延长脱离窗口。
      state.escapeFrom = null;
    }
    state.discovered = true;
    state.lostFor = 0;
    state.lastSeen = { x: position.x, y: position.y, z: position.z };
    change("chase");
    if (
      sprintEffective &&
      Number.isFinite(distance) &&
      state.clock >= state.reacquireUntil
    ) {
      if (state.sprintStartDistance === null)
        state.sprintStartDistance = distance;
      state.sprintFor += dt;
      if (
        state.sprintFor + 1e-8 >= AMAZON_STALKER.escapeSprintDuration &&
        distance - state.sprintStartDistance >= AMAZON_STALKER.escapeGapGain &&
        distance >= AMAZON_STALKER.escapeRootDistance &&
        Number.isFinite(attackClearance) &&
        attackClearance >= AMAZON_STALKER.escapeAttackClearance
      ) {
        state.searchReason = "outpaced";
        state.escapedAt = state.clock;
        state.reacquireUntil =
          state.clock + AMAZON_STALKER.escapeReacquireDelay;
        state.escapeFrom = { ...state.lastSeen };
        resetSprint();
        change("search");
      }
    } else resetSprint();
  } else if (state.phase === "chase") {
    resetSprint();
    state.lostFor += dt;
    if (state.lostFor >= AMAZON_STALKER.lostSightDelay) {
      state.searchReason = "lost_sight";
      change("search");
    }
  } else if (
    state.phase === "search" &&
    state.phaseTime >= AMAZON_STALKER.searchDuration
  ) {
    state.lastSeen = null;
    state.lostFor = 0;
    change("roam");
  }
  if (state.phase !== "chase") resetSprint();
  return state;
}

export function stalkerMusicActive(state, distance) {
  return (
    state.discovered &&
    !state.safe &&
    distance < AMAZON_STALKER.sightRange + 75 &&
    (state.phase === "chase" || state.phase === "search")
  );
}
