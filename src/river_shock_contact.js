import { Vector3 } from "three";
import { bodyOffsets, bodyRadius } from "./collision.js";
import { getHunterAbility } from "./hunter_rules.js";
import { canPredatorHunt } from "./nursery_rules.js";

/**
 * 查询近距防御电场与玩家真实多球鱼身；尺寸只影响已有身体，不扩大电场。
 * out可逐帧复用；point为最近无遮挡身体表面，distance为到该表面的真实距离。
 */
export function queryRiverShock(
  entity,
  {
    player,
    position,
    forward,
    blocked = () => false,
    captured = false,
    out = {},
  } = {},
) {
  out.point ??= new Vector3();
  out.eligible = out.visible = out.withinTrigger = out.inRange = false;
  out.distance = Infinity;
  const species = entity?.species,
    ability = species && getHunterAbility(species),
    source = entity?.mesh?.position;
  if (
    ability?.type !== "shock" ||
    !ability.defensive ||
    captured ||
    entity.hiddenFor > 0 ||
    entity.dead ||
    !player ||
    player.dead ||
    player.won ||
    player.timedOut ||
    !Number.isFinite(player.length) ||
    player.length <= 0 ||
    !finitePoint(source) ||
    !finitePoint(position) ||
    !canPredatorHunt(species, entity.populationIndex ?? 0, source, position)
  )
    return out;
  out.eligible = true;
  const radius = bodyRadius(player.length),
    extent = Math.max(0, player.length * 0.42 - radius),
    limit = Math.max(ability.effectRadius, ability.triggerDistance * 1.5),
    centreDistance = Math.hypot(
      source.x - position.x,
      source.y - position.y,
      source.z - position.z,
    );
  // 远处电鳗不创建身体采样或进行世界射线；附近最多检查既有多球数。
  if (centreDistance > limit + extent + radius) return out;
  const point = (out._sample ??= new Vector3());
  let closest = Infinity;
  for (const offset of bodyOffsets({
    length: player.length,
    radius,
    forward,
  })) {
    const x = position.x + offset.x,
      y = position.y + offset.y,
      z = position.z + offset.z,
      dx = source.x - x,
      dy = source.y - y,
      dz = source.z - z,
      centreGap = Math.hypot(dx, dy, dz),
      distance = Math.max(0, centreGap - radius);
    closest = Math.min(closest, distance);
    if (distance > limit || distance >= out.distance) continue;
    const fraction = centreGap > 0 ? Math.min(1, radius / centreGap) : 0;
    point.set(x + dx * fraction, y + dy * fraction, z + dz * fraction);
    if (blocked(source, point)) continue;
    out.visible = true;
    out.distance = distance;
    out.point.copy(point);
  }
  if (!out.visible) out.distance = closest;
  out.withinTrigger = out.visible && out.distance <= ability.triggerDistance;
  out.inRange = out.visible && out.distance <= ability.effectRadius;
  return out;
}

/** 真实释放只消费一次；成功捕食及最终遮挡/安全状态优先于电击扣血。 */
export function settleRiverShock(entity, context = {}) {
  const hunter = entity?.hunter;
  if (
    hunter?.type !== "shock" ||
    !hunter.justTriggered ||
    !(hunter.triggerCount > 0) ||
    hunter.shockResolvedTrigger === hunter.triggerCount
  )
    return false;
  hunter.shockResolvedTrigger = hunter.triggerCount;
  const contact = queryRiverShock(entity, context);
  return Boolean(contact.inRange && context.damage?.(hunter.ability.damage));
}

function finitePoint(point) {
  return (
    point &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    Number.isFinite(point.z)
  );
}
