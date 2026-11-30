import * as THREE from "three";
import {
  bodyOffsets,
  bodyRadius,
  castBodySegment,
  castSegment,
  isPositionBlocked,
  resolveMotion,
} from "./collision.js";
import { canPredatorHunt } from "./nursery_rules.js";
import { EUROPA_ESCORT_BODY } from "./europa_rescue_config.js";

export { EUROPA_ESCORT_BODY } from "./europa_rescue_config.js";
const EPSILON = 1e-6;
const DEFAULT_FORWARD = Object.freeze({ x: 0, y: 0, z: -1 });

/** 密封舱逐段扫掠保存的航线；自动驾驶和旧轨迹接口都不能跳过转角或追赶传送。 */
export function createEuropaRescueEscort({
  colliders = [],
  bounds,
  floorHeight,
  route = [],
  resolveBodyMotion,
  castBodyMotion,
  speed = 16,
  trailDistance = 25,
  maxBreadcrumbs = 512,
  turnSpeed = 2.2,
} = {}) {
  const position = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, -1);
  const previousForward = forward.clone();
  const authoredRoute = route.filter(finitePoint).map(vector);
  const trail = [];
  const desired = new THREE.Vector3();
  const heading = new THREE.Vector3();
  const nextHeading = new THREE.Vector3();
  const lastPlayer = new THREE.Vector3();
  let hasPlayer = false,
    destination = null;
  const limit = Number.isFinite(maxBreadcrumbs)
    ? Math.max(4, Math.min(512, Math.floor(maxBreadcrumbs)))
    : 512;
  let active = false,
    autonomous = false,
    waiting = true,
    blocked = false,
    disconnected = false,
    overflow = false;
  const options = (direction) => ({
    ...EUROPA_ESCORT_BODY,
    colliders,
    bounds,
    floorHeight,
    forward: direction,
  });
  const cast = (a, b, direction) =>
    castBodyMotion
      ? castBodyMotion(a, b, direction, EUROPA_ESCORT_BODY)
      : castBodySegment(a, b, options(direction));
  const clear = (a, b) => {
    heading.subVectors(b, a);
    if (heading.lengthSq() < EPSILON) return true;
    heading.normalize();
    return !cast(a, b, heading);
  };
  const solve = (a, b, direction) =>
    resolveBodyMotion
      ? resolveBodyMotion(a, b, direction, EUROPA_ESCORT_BODY)
      : resolveMotion(a, b, options(direction));

  function reset(point = position, direction = DEFAULT_FORWARD) {
    position.copy(point);
    previous.copy(point);
    forward.copy(direction).normalize();
    if (forward.lengthSq() < EPSILON) forward.copy(DEFAULT_FORWARD);
    previousForward.copy(forward);
    trail.length = 0;
    active = false;
    autonomous = false;
    waiting = true;
    blocked = disconnected = overflow = false;
    hasPlayer = false;
    destination = null;
  }

  function connect(point) {
    if (clear(position, point)) {
      trail.push(vector(point));
      disconnected = false;
      return true;
    }
    // 仅使用已经拟合的船内主通路连接泊位，不能把舱体吸到墙另一侧。
    let best = null;
    for (let end = 0; end < authoredRoute.length; end++) {
      if (!clear(authoredRoute[end], point)) continue;
      let start = 0;
      while (start <= end && !clear(position, authoredRoute[start])) start++;
      if (start > end) continue;
      let distance = position.distanceTo(authoredRoute[start]);
      let valid = true;
      for (let i = start; i < end; i++) {
        if (!clear(authoredRoute[i], authoredRoute[i + 1])) {
          valid = false;
          break;
        }
        distance += authoredRoute[i].distanceTo(authoredRoute[i + 1]);
      }
      distance += authoredRoute[end].distanceTo(point);
      if (valid && (!best || distance < best.distance))
        best = { start, end, distance };
    }
    if (best && best.end - best.start + 2 <= limit) {
      for (let i = best.start; i <= best.end; i++) {
        if (position.distanceToSquared(authoredRoute[i]) > EPSILON)
          trail.push(authoredRoute[i].clone());
      }
      trail.push(vector(point));
      disconnected = false;
      return true;
    }
    disconnected = true;
    return false;
  }

  function start(playerPosition) {
    trail.length = 0;
    active = true;
    waiting = true;
    blocked = overflow = false;
    disconnected = true;
    destination = null;
    autonomous = false;
    hasPlayer = finitePoint(playerPosition);
    if (hasPlayer) {
      lastPlayer.copy(playerPosition);
      return connect(playerPosition);
    }
    return false;
  }

  /** 船员自动驾驶仍逐段扫掠既有出舱通路，不等待玩家先拉开尾随距离。 */
  function launch(points = authoredRoute) {
    if (
      !Array.isArray(points) ||
      !points.length ||
      points.length > limit ||
      !points.every(finitePoint)
    )
      return false;
    trail.length = 0;
    let from = position;
    for (const point of points) {
      if (distance(from, point) > 0.03) trail.push(vector(point));
      from = point;
    }
    active = autonomous = true;
    waiting = blocked = disconnected = overflow = false;
    hasPlayer = false;
    destination = vector(points.at(-1));
    return true;
  }

  function append(point) {
    if (!trail.length) return connect(point);
    const last = trail.at(-1);
    if (last.distanceToSquared(point) < 0.01) return true;
    // 连续直线轨迹可以精确合并；弯角只有整条胶囊扫掠无阻挡才允许合并。
    if (trail.length > 1) {
      const before = trail.at(-2);
      const ax = last.x - before.x,
        ay = last.y - before.y,
        az = last.z - before.z;
      const bx = point.x - last.x,
        by = point.y - last.y,
        bz = point.z - last.z;
      const magnitude = Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz);
      if (
        magnitude > EPSILON &&
        (ax * bx + ay * by + az * bz) / magnitude > 0.9998 &&
        clear(before, point)
      ) {
        last.copy(point);
        return true;
      }
    }
    // 若玩家用了受控位移或轨迹已满，先保留旧路线，不能跳过墙角。
    if (!clear(last, point)) {
      disconnected = true;
      return false;
    }
    if (trail.length >= limit) {
      overflow = true;
      return false;
    }
    trail.push(vector(point));
    disconnected = false;
    return true;
  }

  function remainingDistance() {
    let total = 0,
      from = position;
    for (const point of trail) {
      total += distance(from, point);
      from = point;
    }
    return total;
  }

  function turnToward(direction, dt) {
    const angle = forward.angleTo(direction);
    if (angle < EPSILON) return true;
    const step = Math.min(angle, Math.max(0, turnSpeed * dt));
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      forward,
      direction,
    );
    const fraction = step / angle;
    rotation.slerp(new THREE.Quaternion(), 1 - fraction);
    nextHeading.copy(forward).applyQuaternion(rotation).normalize();
    const samples = Math.max(1, Math.ceil(step / 0.08));
    for (let i = 1; i <= samples; i++) {
      const sample = forward
        .clone()
        .lerp(nextHeading, i / samples)
        .normalize();
      if (isPositionBlocked(position, options(sample))) return false;
      // 自定义完整世界求解器也必须验证原地转身，不只检查静态船壳。
      if (resolveBodyMotion) {
        const result = solve(position, position, sample);
        if (
          !result?.position ||
          distance(position, result.position) > 0.03 ||
          result.stuck
        )
          return false;
      }
    }
    forward.copy(nextHeading);
    return angle - step < 0.12;
  }

  function step(
    dt,
    {
      playerPosition,
      playerForward = DEFAULT_FORWARD,
      playerLength = 0,
      active: playing = true,
      speedLimit = speed,
    } = {},
  ) {
    previous.copy(position);
    previousForward.copy(forward);
    if (!active || !playing || !(dt > 0) || !finitePoint(playerPosition))
      return snapshot();
    lastPlayer.copy(playerPosition);
    hasPlayer = true;
    if (destination) {
      if (!trail.length && position.distanceTo(destination) > 0.03)
        append(destination);
    } else append(playerPosition);
    blocked = false;
    if (waiting) {
      if (position.distanceTo(playerPosition) < trailDistance)
        return snapshot();
      waiting = false;
    }
    let budget = Math.min(
      Math.max(
        0,
        Math.min(speed, Number.isFinite(speedLimit) ? speedLimit : speed) * dt,
      ),
      Math.max(0, remainingDistance() - (destination ? 0 : trailDistance)),
    );
    // 每帧最多穿过八个已保存节点，反复停留不会扩大处理量。
    for (
      let iteration = 0;
      iteration < 8 && budget > EPSILON && trail.length;
      iteration++
    ) {
      const target = trail[0];
      const gap = position.distanceTo(target);
      if (gap < 0.03) {
        trail.shift();
        continue;
      }
      heading.subVectors(target, position).divideScalar(gap);
      if (!turnToward(heading, dt)) break;
      const travel = Math.min(budget, gap);
      desired.copy(position).addScaledVector(heading, travel);
      if (playerLength > 0) {
        const r = bodyRadius(playerLength);
        const extent = Math.max(0, playerLength * 0.42 - r);
        const playerCollider = {
          type: "capsule",
          a: vector(playerPosition).addScaledVector(playerForward, -extent),
          b: vector(playerPosition).addScaledVector(playerForward, extent),
          radius: r,
        };
        if (
          castBodySegment(position, desired, {
            ...EUROPA_ESCORT_BODY,
            forward,
            colliders: [playerCollider],
          })
        ) {
          blocked = true;
          break;
        }
      }
      const result = solve(position, desired, forward);
      const moved = result?.position
        ? distance(position, result.position)
        : Infinity;
      if (!result?.position || result.stuck || moved > travel + 0.03) {
        blocked = true;
        break;
      }
      position.copy(result.position);
      budget -= moved;
      if (result.blocked || moved < travel - 0.03) {
        blocked = true;
        break;
      }
      if (position.distanceTo(target) < 0.03) trail.shift();
      else break;
    }
    return snapshot();
  }

  /** 到达会合点附近后才解除尾随留距，仍逐段游完原轨迹且避让玩家身体。 */
  function approach(point) {
    if (
      !active ||
      !hasPlayer ||
      !finitePoint(point) ||
      lastPlayer.distanceTo(point) > 25
    )
      return false;
    if (destination) return destination.distanceTo(point) < 0.03;
    // 仅裁掉能被完整扫掠验证替代的末段；墙后的旧转角必须全部保留。
    let best = clear(position, point)
      ? { index: -1, cost: distance(position, point) }
      : null;
    let prefix = 0,
      from = position;
    for (let i = 0; i < trail.length; i++) {
      prefix += distance(from, trail[i]);
      from = trail[i];
      const cost = prefix + distance(from, point);
      if ((!best || cost < best.cost) && clear(from, point))
        best = { index: i, cost };
    }
    if (!best || best.index + 2 > limit) return false;
    trail.length = best.index + 1;
    trail.push(vector(point));
    destination = vector(point);
    waiting = false;
    return true;
  }

  function stop() {
    active = false;
    destination = null;
    autonomous = false;
    trail.length = 0;
    previous.copy(position);
    previousForward.copy(forward);
  }

  function snapshot() {
    return {
      active,
      waiting,
      blocked,
      disconnected,
      overflow,
      approaching: !!destination,
      autonomous,
      breadcrumbCount: trail.length,
      remainingDistance: remainingDistance(),
    };
  }

  return {
    position,
    previous,
    forward,
    previousForward,
    ...EUROPA_ESCORT_BODY,
    reset,
    start,
    canConnect: (point) => finitePoint(point) && clear(position, point),
    launch,
    step,
    approach,
    stop,
    snapshot,
    nextWaypoint: () => trail[0] || destination,
  };
}

/** 仅借用本来就在附近且仍处于合法水层/领地的现有咬击猎手。 */
export function eligibleEuropaEscortHunter(
  entity,
  capsule,
  { radius = 180 } = {},
) {
  const species = entity?.species;
  const position = entity?.mesh?.position;
  const target = capsule?.position || capsule;
  if (
    !species?.predator ||
    !["rift_reaver", "void_siphon"].includes(species.kind) ||
    species.hunterAbility !== "shark" ||
    species.groundbound ||
    species.flying ||
    entity.enabled === false ||
    entity.disabled ||
    entity.dead ||
    entity.retired ||
    species.enabled === false ||
    entity.hiddenFor > 0 ||
    !finitePoint(position) ||
    !finitePoint(target) ||
    distance(position, target) > radius
  )
    return false;
  const habitat = (point) =>
    -point.y >= species.depthMin && -point.y <= species.depthMax;
  return (
    habitat(position) &&
    habitat(target) &&
    canPredatorHunt(species, entity.populationIndex || 0, position, target)
  );
}

/** 追击身份优先保留，新增者按真实距离补齐；最多两只，不创造额外猎手。 */
export function selectEuropaEscortHunters(
  entities,
  capsule,
  {
    previous = new Set(),
    maxHunters = 2,
    acquireRadius = 180,
    releaseRadius = 240,
  } = {},
) {
  const selected = new Set();
  const cap = Math.max(0, Math.min(2, Math.floor(maxHunters)));
  const residents = new Set(entities);
  for (const entity of previous) {
    if (selected.size >= cap) break;
    if (
      residents.has(entity) &&
      eligibleEuropaEscortHunter(entity, capsule, { radius: releaseRadius })
    )
      selected.add(entity);
  }
  const target = capsule?.position || capsule;
  const candidates = entities.filter(
    (entity) =>
      !selected.has(entity) &&
      eligibleEuropaEscortHunter(entity, capsule, { radius: acquireRadius }),
  );
  candidates.sort(
    (a, b) =>
      distance(a.mesh.position, target) - distance(b.mesh.position, target),
  );
  for (const entity of candidates) {
    if (selected.size >= cap) break;
    selected.add(entity);
  }
  return selected;
}

/** 比较实际嘴部扫掠先撞到玩家还是舱体；攻击记号与共享保护时间由任务状态持有。 */
export function europaEscortBiteContact({
  previousPredator,
  predator,
  predatorForward,
  previousPredatorForward = predatorForward,
  predatorLength,
  capsule,
  player,
  colliders = [],
  worldBlocked,
}) {
  if (
    !finitePoint(previousPredator) ||
    !finitePoint(predator) ||
    !finitePoint(predatorForward) ||
    !finitePoint(previousPredatorForward) ||
    !(predatorLength > 0) ||
    !finitePoint(capsule?.position)
  )
    return null;
  const mouthOffset = predatorLength * 0.36;
  const mouthRadius = Math.max(0.35, predatorLength * 0.07);
  const oldMouth = vector(previousPredator).addScaledVector(
    previousPredatorForward,
    mouthOffset,
  );
  const mouth = vector(predator).addScaledVector(predatorForward, mouthOffset);
  const blocks =
    worldBlocked || ((a, b, radius) => !!castSegment(a, b, colliders, radius));
  const find = (body, kind, requireFacing) => {
    if (!finitePoint(body?.position)) return null;
    const before = body.previous || body.position;
    const direction = body.forward || DEFAULT_FORWARD;
    const oldDirection = body.previousForward || direction;
    const radius = body.radius ?? bodyRadius(body.length || 0);
    const currentOffsets = bodyOffsets({
      radius,
      length: body.length || 0,
      forward: direction,
    });
    const oldOffsets = bodyOffsets({
      radius,
      length: body.length || 0,
      forward: oldDirection,
    });
    let nearest = null;
    for (let i = 0; i < currentOffsets.length; i++) {
      const oldTarget = vector(before).add(oldOffsets[i]);
      const target = vector(body.position).add(currentOffsets[i]);
      const time = entryFraction(
        oldMouth,
        mouth,
        oldTarget,
        target,
        radius + mouthRadius,
      );
      if (time === null || (nearest && time >= nearest.time)) continue;
      const impactMouth = oldMouth.clone().lerp(mouth, time);
      const impactTarget = oldTarget.clone().lerp(target, time);
      if (requireFacing) {
        const facing = vector(previousPredatorForward)
          .lerp(predatorForward, time)
          .normalize();
        const relative = vector(before)
          .lerp(body.position, time)
          .sub(vector(previousPredator).lerp(predator, time))
          .normalize();
        if (facing.dot(relative) < 0.35) continue;
      }
      if (
        blocks(oldMouth, impactMouth, mouthRadius) ||
        blocks(impactMouth, impactTarget, Math.min(mouthRadius, radius))
      )
        continue;
      nearest = { kind, time, point: impactMouth };
    }
    return nearest;
  };
  const pod = find({ ...EUROPA_ESCORT_BODY, ...capsule }, "capsule", true);
  if (!pod) return null;
  const shield = find(player, "player", false);
  return shield && shield.time <= pod.time + EPSILON ? shield : pod;
}

function entryFraction(a, b, c, d, radius) {
  const x = a.x - c.x,
    y = a.y - c.y,
    z = a.z - c.z;
  const dx = b.x - d.x - x,
    dy = b.y - d.y - y,
    dz = b.z - d.z - z;
  const squared = x * x + y * y + z * z - radius * radius;
  if (squared <= 0) return 0;
  const movement = dx * dx + dy * dy + dz * dz;
  if (movement < 1e-12) return null;
  const projected = x * dx + y * dy + z * dz;
  const discriminant = projected * projected - movement * squared;
  if (discriminant < 0) return null;
  const time = (-projected - Math.sqrt(discriminant)) / movement;
  return time >= 0 && time <= 1 ? time : null;
}
function vector(point) {
  return new THREE.Vector3(point.x, point.y, point.z);
}
function finitePoint(point) {
  return point && [point.x, point.y, point.z].every(Number.isFinite);
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
