const QUIET_SPEED = 0.02;
const CRUISE_SPEED = 16;
const stopped = () => ({ speed: 0, thrust: 0 });
const finitePoint = (point) =>
  point !== null &&
  typeof point === "object" &&
  Number.isFinite(point.x) &&
  Number.isFinite(point.y) &&
  Number.isFinite(point.z);

/** 只测量碰撞约束后的真实位移；朝向、排队路程与玩家距离不代表推进。 */
export function measureEuropaRescueMotion(options = {}) {
  const { previous, position, dt, phase, active } = options || {};
  if (
    active !== true ||
    phase !== "escort" ||
    !Number.isFinite(dt) ||
    dt <= 0 ||
    !finitePoint(previous) ||
    !finitePoint(position)
  )
    return stopped();
  const speed =
    Math.hypot(
      position.x - previous.x,
      position.y - previous.y,
      position.z - previous.z,
    ) / dt;
  if (!Number.isFinite(speed) || speed <= QUIET_SPEED) return stopped();
  return { speed, thrust: Math.max(0, Math.min(1, speed / CRUISE_SPEED)) };
}
