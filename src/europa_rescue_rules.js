export const EUROPA_RESCUE_RULES = Object.freeze({
  minimumLength: 25,
  breachSeconds: 120,
  counterExtension: 10,
  maxExtensions: 2,
  maxIntegrity: 100,
  predatorDamage: 20,
  hitProtection: 2,
  repairAmount: 35,
  maxRepairUses: 1,
});

const R = EUROPA_RESCUE_RULES,
  ATTACK_HISTORY_LIMIT = 32,
  PROTECTION_ROUNDOFF = 1e-9,
  terminal = (state) => state.phase === "rescued" || state.phase === "failed",
  eligible = ({ active = true, alive = true } = {}) => active && alive,
  validHits = (value) => Number.isInteger(value) && value >= 0 && value <= 3;

function protectionAfter(remaining, dt) {
  const next = Math.max(0, remaining - dt);
  // 消除逐帧减法的亚纳秒残余，不让恰好两秒后的攻击多等一帧。
  return next <= PROTECTION_ROUNDOFF ? 0 : next;
}

export function createEuropaRescueState() {
  return {
    phase: "idle",
    clock: 0,
    remaining: R.breachSeconds,
    integrity: R.maxIntegrity,
    extensions: 0,
    repairUsed: 0,
    hitProtectionRemaining: 0,
    guardianHits: 0,
    guardianDefeated: false,
    failureReason: null,
    attackHighWaterMark: 0,
    attackTokens: [],
  };
}

export function resetEuropaRescue(state) {
  Object.assign(state, createEuropaRescueState());
  return state;
}

function fail(state, reason) {
  state.phase = "failed";
  state.failureReason = reason;
  return { kind: "rescue_failed", reason };
}

export function startEuropaRescue(state, options = {}) {
  const {
    playerLength,
    reason,
    guardianHits = 0,
    guardianDefeated = false,
  } = options;
  if (
    !eligible(options) ||
    state.phase !== "idle" ||
    !Number.isFinite(playerLength) ||
    playerLength < R.minimumLength ||
    !["beacon", "combat"].includes(reason)
  )
    return [];
  state.phase = "defend";
  state.guardianHits = validHits(guardianHits) ? guardianHits : 0;
  state.guardianDefeated = guardianDefeated === true;
  const events = [{ kind: "rescue_started", reason }];
  if (state.guardianDefeated) {
    state.phase = "boarding";
    events.push({ kind: "rescue_phase", phase: "boarding" });
  }
  return events;
}

// 只由实际游玩时钟驱动；菜单、暂停和死亡不补算先前未结算的观察或事件。
export function stepEuropaRescue(state, dt, options = {}) {
  if (
    !eligible(options) ||
    !Number.isFinite(dt) ||
    dt < 0 ||
    state.phase === "idle" ||
    terminal(state)
  )
    return [];
  const events = [],
    guardianDefeated =
      state.guardianDefeated || options.guardianDefeated === true;
  if (state.phase === "defend") {
    // 超过时限的击杀无效；恰好抵达零点时只允许当帧的真实击杀解除威胁。
    if (dt > state.remaining || (dt === state.remaining && !guardianDefeated)) {
      state.clock += state.remaining;
      state.hitProtectionRemaining = protectionAfter(
        state.hitProtectionRemaining,
        state.remaining,
      );
      state.remaining = 0;
      events.push(fail(state, "breach"));
      return events;
    }
    state.remaining -= dt;
  }
  state.clock += dt;
  state.hitProtectionRemaining = protectionAfter(
    state.hitProtectionRemaining,
    dt,
  );

  const previousHits = state.guardianHits,
    observedHits = validHits(options.guardianHits)
      ? Math.max(previousHits, options.guardianHits)
      : previousHits;
  state.guardianHits = observedHits;
  state.guardianDefeated = guardianDefeated;
  if (state.phase === "defend" && state.remaining > 0) {
    const newCounters =
      Math.min(observedHits, R.maxExtensions) -
      Math.min(previousHits, R.maxExtensions);
    for (
      let i = 0;
      i < newCounters && state.extensions < R.maxExtensions;
      i++
    ) {
      state.remaining += R.counterExtension;
      state.extensions++;
      events.push({
        kind: "rescue_extension",
        seconds: R.counterExtension,
        remaining: state.remaining,
        extensions: state.extensions,
      });
    }
  }
  if (state.phase === "defend" && state.guardianDefeated) {
    state.phase = "boarding";
    events.push({ kind: "rescue_phase", phase: "boarding" });
  }
  return events;
}

export function boardEuropaRescueCapsule(state, options = {}) {
  if (
    !eligible(options) ||
    state.phase !== "boarding" ||
    !state.guardianDefeated ||
    state.integrity <= 0
  )
    return [];
  state.phase = "escort";
  return [{ kind: "rescue_phase", phase: "escort" }];
}

// 协调器在每次攻击首次真实接触时才分配递增序号，不能在蓄力开始时预分配。
// 序号随后跟随该次攻击；保护期拒绝的接触也必须消费，以免稍后补咬。
export function hitEuropaRescueCapsule(state, options = {}) {
  const { attackId } = options;
  if (
    !eligible(options) ||
    state.phase !== "escort" ||
    !Number.isSafeInteger(attackId) ||
    attackId <= state.attackHighWaterMark ||
    attackId <= 0
  )
    return [];
  state.attackHighWaterMark = attackId;
  state.attackTokens.push(attackId);
  if (state.attackTokens.length > ATTACK_HISTORY_LIMIT)
    state.attackTokens.shift();
  if (state.hitProtectionRemaining > 0) return [];

  state.integrity = Math.max(0, state.integrity - R.predatorDamage);
  state.hitProtectionRemaining = R.hitProtection;
  const events = [
    {
      kind: "rescue_capsule_hit",
      damage: R.predatorDamage,
      integrity: state.integrity,
    },
  ];
  if (state.integrity === 0) events.push(fail(state, "capsule_destroyed"));
  return events;
}

export function repairEuropaRescueCapsule(state, options = {}) {
  if (
    !eligible(options) ||
    state.phase !== "escort" ||
    state.repairUsed >= R.maxRepairUses ||
    state.integrity <= 0 ||
    state.integrity >= R.maxIntegrity
  )
    return [];
  const before = state.integrity;
  state.integrity = Math.min(R.maxIntegrity, before + R.repairAmount);
  state.repairUsed++;
  return [
    {
      kind: "rescue_repaired",
      amount: state.integrity - before,
      integrity: state.integrity,
      repairUsed: state.repairUsed,
    },
  ];
}

export function completeEuropaRescue(state, options = {}) {
  if (!eligible(options) || state.phase !== "escort" || state.integrity <= 0)
    return [];
  state.phase = "rescued";
  return [{ kind: "rescue_completed" }];
}
