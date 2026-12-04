import { AMAZON_STALKER } from "./amazon_stalker_rules.js";

/** 借用同一已验证航图；单只退场不能销毁仍由另一只使用的底图。 */
export function createStalkerNavigationView(navigation) {
  if (!navigation || typeof navigation !== "object")
    throw new TypeError("Stalker navigation must be an object");
  return Object.create(navigation, {
    dispose: { value() {}, enumerable: true },
  });
}

const available = (actor) =>
  actor.prepared && actor.enabled !== false && actor.mesh?.visible !== false;
function finiteDistance(actor, position) {
  const point = actor.mesh?.position;
  if (
    Number.isFinite(position?.x + position?.y + position?.z) &&
    Number.isFinite(point?.x + point?.y + point?.z)
  )
    return Math.hypot(
      point.x - position.x,
      point.y - position.y,
      point.z - position.z,
    );
  return Number.isFinite(actor.distance)
    ? Math.max(0, actor.distance)
    : Infinity;
}

function priority(actor) {
  const state = actor.state;
  if (!available(actor) || !state) return -Infinity;
  if (state.safe) return state.discovered ? 1 : 0;
  const staggered = actor.staggered || state.clock < state.staggerUntil;
  if (staggered) return 2;
  if (actor.bite > 0) return actor.bite <= AMAZON_STALKER.biteDuration ? 6 : 5;
  if (state.phase === "chase") return 4;
  if (state.phase === "search") return 3;
  return state.discovered ? 1 : 0;
}

/** 只聚合调度与展示；每只保留真实武器归属、状态、骨架和动态实体。 */
export function createAmazonStalkerFleet(
  members,
  { navigation = null, selectionHold = 1, distanceMargin = 8 } = {},
) {
  if (
    !Array.isArray(members) ||
    !members.length ||
    new Set(members).size !== members.length ||
    members.some(
      (actor) =>
        !actor ||
        !actor.mesh ||
        !["prepare", "reset", "update", "bodyColliders", "dispose"].every(
          (method) => typeof actor[method] === "function",
        ),
    )
  )
    throw new TypeError("A stalker fleet requires distinct scene actors");
  if (
    ![selectionHold, distanceMargin].every(
      (value) => Number.isFinite(value) && value >= 0,
    )
  )
    throw new RangeError("Stalker fleet selection bounds must be nonnegative");
  const actors = Object.freeze(members.slice()),
    bodies = [],
    targets = [];
  let disposed = false,
    preparedOnce = false,
    preparing = null,
    primary = actors[0],
    closest = actors[0],
    distance = Infinity,
    heldFor = selectionHold;

  function append(result, source, self = null) {
    for (const body of source || [])
      if (body && body.owner !== self && !result.includes(body))
        result.push(body);
  }
  function peerBodies(result, actor, external, from, to, length, owner) {
    result.length = 0;
    append(result, external?.(from, to, length, owner || actor), actor);
    for (const peer of actors) {
      if (peer === actor || !available(peer)) continue;
      for (const body of peer.bodyColliders()) {
        body.owner = peer;
        if (!result.includes(body)) result.push(body);
      }
    }
    return result;
  }
  const slots = actors.map((actor) => {
    const slot = {
      actor,
      spawnExternal: null,
      frameExternal: null,
      spawnBodies: [],
      frameBodies: [],
      context: {},
    };
    slot.spawnQuery = (from, to, length, owner) =>
      peerBodies(
        slot.spawnBodies,
        actor,
        slot.spawnExternal,
        from,
        to,
        length,
        owner,
      );
    slot.frameQuery = (from, to, length, owner) =>
      peerBodies(
        slot.frameBodies,
        actor,
        slot.frameExternal,
        from,
        to,
        length,
        owner,
      );
    return slot;
  });

  function select(dt = 0, position) {
    heldFor += Number.isFinite(dt) ? Math.max(0, dt) : 0;
    closest = null;
    distance = Infinity;
    let best = null,
      bestPriority = -Infinity;
    for (const actor of actors) {
      if (!available(actor)) continue;
      const nextDistance = finiteDistance(actor, position),
        nextPriority = priority(actor);
      if (!closest || nextDistance < distance) {
        closest = actor;
        distance = nextDistance;
      }
      if (
        !best ||
        nextPriority > bestPriority ||
        (nextPriority === bestPriority &&
          nextDistance < finiteDistance(best, position))
      ) {
        best = actor;
        bestPriority = nextPriority;
      }
    }
    if (!best) {
      primary = null;
      return;
    }
    const currentPriority = primary ? priority(primary) : -Infinity;
    if (
      !primary ||
      currentPriority === -Infinity ||
      bestPriority > currentPriority ||
      (best !== primary &&
        heldFor >= selectionHold &&
        finiteDistance(best, position) + distanceMargin <
          finiteDistance(primary, position))
    ) {
      primary = best;
      heldFor = 0;
    }
  }

  function prepare(options = {}) {
    if (disposed) return Promise.resolve(false);
    if (preparing) return preparing;
    if (preparedOnce && actors.every(available)) return Promise.resolve(true);
    preparing = (async () => {
      // 顺序准备让后一只的出生扫掠读到前一只已经就位的真实身体。
      for (const slot of slots) {
        slot.spawnExternal =
          typeof options.movementBodies === "function"
            ? options.movementBodies
            : null;
        const ready = await slot.actor.prepare({
          ...options,
          movementBodies: slot.spawnQuery,
        });
        if (disposed || ready === false) return false;
      }
      select();
      preparedOnce = actors.every(available);
      return preparedOnce;
    })().finally(() => {
      preparing = null;
    });
    return preparing;
  }
  function reset() {
    if (disposed) return;
    for (const actor of actors) actor.reset();
    primary = closest = actors[0];
    distance = Infinity;
    heldFor = selectionHold;
    bodies.length = targets.length = 0;
  }
  function update(dt, context) {
    if (disposed) return;
    for (const slot of slots) {
      // 复用转发对象，并将本帧省略的选项归回默认值，不能遗留上一帧的爆炸/隐蔽输入。
      for (const key in slot.context) slot.context[key] = undefined;
      Object.assign(slot.context, context);
      slot.frameExternal =
        typeof context.movementBodies === "function"
          ? context.movementBodies
          : null;
      slot.context.movementBodies = slot.frameQuery;
      slot.actor.update(dt, slot.context);
    }
    select(dt, context.position);
  }
  function bodyColliders() {
    bodies.length = 0;
    if (disposed) return bodies;
    for (const actor of actors) {
      if (!available(actor)) continue;
      for (const body of actor.bodyColliders()) {
        body.owner = actor;
        if (!bodies.includes(body)) bodies.push(body);
      }
    }
    return bodies;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    bodies.length = targets.length = 0;
    primary = closest = null;
    distance = Infinity;
    let failure;
    for (const actor of actors) {
      try {
        actor.dispose();
      } catch (error) {
        failure ||= error;
      }
    }
    try {
      const shared =
        typeof navigation === "function" ? navigation() : navigation;
      shared?.dispose?.();
    } catch (error) {
      failure ||= error;
    }
    for (const slot of slots) {
      slot.spawnExternal = slot.frameExternal = null;
      slot.spawnBodies.length = slot.frameBodies.length = 0;
    }
    if (failure) throw failure;
  }
  const fleet = {
    actors,
    prepare,
    reset,
    update,
    bodyColliders,
    dispose,
    owns: (actor) =>
      !disposed && actors.includes(actor) && actor.enabled !== false,
    impactTargets() {
      targets.length = 0;
      if (!disposed)
        for (const actor of actors)
          if (available(actor) && actor.impactTargets?.().includes(actor))
            targets.push(actor);
      return targets;
    },
    settleAttack() {
      if (!disposed) for (const actor of actors) actor.settleAttack?.();
    },
    getMusicActive: () =>
      !disposed &&
      actors.some((actor) => available(actor) && actor.getMusicActive?.()),
    get primary() {
      return disposed ? null : primary;
    },
    get closest() {
      return disposed ? null : closest;
    },
    get distance() {
      return distance;
    },
    get prepared() {
      return !disposed && actors.every(available);
    },
    get entry() {
      return fleet.primary;
    },
  };
  // 旧展示/诊断读取真实主实例；武器必须经 owns 和 impactTargets 使用真实所有者。
  for (const key of [
    "mesh",
    "state",
    "species",
    "cover",
    "coverAvailable",
    "navigation",
    "speed",
    "bite",
    "staggered",
    "recovering",
  ])
    Object.defineProperty(fleet, key, {
      enumerable: true,
      get: () => fleet.primary?.[key],
    });
  return fleet;
}
