import { SHELF_PASS } from "./bermuda_shelf_pass.js";
import { BERMUDA_WRECK } from "./bermuda_sites.js";
import { BERMUDA_WORLD } from "./bermuda_config.js";

export const BERMUDA_WRECK_PASS = Object.freeze({
  kind: "bermuda_caldera_swimmer",
  length: 260,
  duration: 48,
  departurePhase: 0.38,
  triggerDistance: 330,
  minPlayerY: -345,
  maxPlayerY: -135,
  halfLength: 134,
  halfWidth: 56,
  halfHeight: 34,
  floorClearance: 18,
});

const finitePoint = (p) =>
  p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** 必须实际朝沉船接近；背向、深舱和菜单内定位不消耗本轮唯一事件。 */
export function canTriggerBermudaWreckPass(position, previous, forward) {
  const r = BERMUDA_WRECK_PASS;
  if (!finitePoint(position) || !finitePoint(previous) || !finitePoint(forward))
    return false;
  if (position.y < r.minPlayerY || position.y > r.maxPlayerY) return false;
  const dx = BERMUDA_WRECK.center[0] - position.x,
    dz = BERMUDA_WRECK.center[2] - position.z,
    distance = Math.hypot(dx, dz),
    f = Math.hypot(forward.x, forward.z),
    moved = Math.hypot(position.x - previous.x, position.z - previous.z);
  return (
    distance <= r.triggerDistance &&
    distance > 70 &&
    f > 0.001 &&
    moved >= 0.005 &&
    (dx * forward.x + dz * forward.z) / (distance * f) > 0.35 &&
    (position.x - previous.x) * dx + (position.z - previous.z) * dz > 0
  );
}

/** 前段横穿视野，外礁路线出弯后沿末端切线向巢穴下潜；不依赖游戏碰撞或导航。 */
export function sampleBermudaWreckPass(plan, phase, sample = {}) {
  const t = clamp(phase, 0, 1) / (plan.shelf ? SHELF_PASS.turn : 1),
    u = Math.min(1, t),
    v = 1 - u,
    p = (sample.position ??= [0, 0, 0]),
    d = (sample.direction ??= [0, 0, 0]),
    points = plan.points;
  for (let axis = 0; axis < 3; axis++) {
    p[axis] =
      v * v * v * points[0][axis] +
      3 * v * v * u * points[1][axis] +
      3 * v * u * u * points[2][axis] +
      u * u * u * points[3][axis];
    d[axis] =
      3 * v * v * (points[1][axis] - points[0][axis]) +
      6 * v * u * (points[2][axis] - points[1][axis]) +
      3 * u * u * (points[3][axis] - points[2][axis]);
  }
  if (t > 1) for (let i = 0; i < 3; i++) p[i] += (t - 1) * d[i];
  const size = Math.hypot(...d) || 1;
  for (let axis = 0; axis < 3; axis++) d[axis] /= size;
  return sample;
}

/** 对完整姿态包围体沿路线取样，避免北侧浅脊、船体和烟囱穿入鱼腹。 */
export function bermudaWreckPassClear(plan, heightAt) {
  if (typeof heightAt !== "function") return false;
  const r = BERMUDA_WRECK_PASS,
    sample = {};
  for (let step = 0; step <= 48; step++) {
    sampleBermudaWreckPass(plan, step / 48, sample);
    const [x, y, z] = sample.position,
      [dx, , dz] = sample.direction;
    const rise = Math.abs(sample.direction[1]) * r.halfLength;
    if (y + r.halfHeight + rise >= BERMUDA_WORLD.surfaceY - 10) return false;
    for (let along = -1; along <= 1.001; along += 0.125)
      for (let side = -1; side <= 1.001; side += 0.5) {
        const px = x + dx * along * r.halfLength - dz * side * r.halfWidth,
          pz = z + dz * along * r.halfLength + dx * side * r.halfWidth,
          bottom = y - r.halfHeight - rise;
        if (
          plan.shelf &&
          (pz < BERMUDA_WORLD.minZ + 5 || pz > BERMUDA_WORLD.maxZ - 5)
        )
          return false;
        if (px < BERMUDA_WORLD.minX + 5 || px > BERMUDA_WORLD.maxX - 5)
          return false;
        const floor = heightAt(px, pz);
        if (!Number.isFinite(floor) || bottom - floor < r.floorClearance)
          return false;
        if (
          Math.abs(px - BERMUDA_WRECK.center[0]) <
            BERMUDA_WRECK.width / 2 + 18 &&
          Math.abs(pz - BERMUDA_WRECK.center[2]) <
            BERMUDA_WRECK.length / 2 + 35 &&
          bottom < -276 + r.floorClearance
        )
          return false;
      }
  }
  return true;
}

/** 只在玩家前方选择安全横穿方向；没有安全路线时保留机会，稍后再试。 */
export function planBermudaWreckPass(
  position,
  {
    forward,
    cameraPosition,
    playerLength = 6,
    heightAt,
    reducedMotion = false,
  },
) {
  if (!finitePoint(position) || !finitePoint(forward)) return null;
  const horizontal = Math.hypot(forward.x, forward.z);
  if (horizontal < 0.001) return null;
  const fx = forward.x / horizontal,
    fz = forward.z / horizontal,
    camera = finitePoint(cameraPosition) ? cameraPosition : position,
    forwardSize = Math.hypot(forward.x, forward.y, forward.z) || 1;
  const sides = fx < -0.25 ? [-1, 1] : [1, -1];
  // 开场即确定一个高于普通巡游的横穿平面，后续不追踪玩家改变高度。
  const overhead = Math.max(
    -220,
    position.y + Math.max(reducedMotion ? 43 : 53, 41 + playerLength * 0.5),
  );
  // 减少动态效果时不引导镜头，优先让巨影在更远处横穿，避开顶部信息栏。
  const distances = reducedMotion
    ? [280, 330, 375, 235, 215, 190, 170, 155, 425]
    : [155, 170, 190, 215, 235, 280, 330, 375, 425];
  for (const level of [overhead, -190, -155])
    for (const ahead of distances)
      for (const side of sides) {
        const x = position.x + fx * ahead,
          z = position.z + fz * ahead,
          y = Math.max(level, position.y - 45),
          rx = -fz * side,
          rz = fx * side,
          plan = {
            length: BERMUDA_WRECK_PASS.length,
            points: [
              [x + rx * 165, y, z + rz * 165],
              [x - rx * 100, y, z - rz * 100],
              [x - rx * 255, y, z - rz * 255 - 260],
              [x - rx * 280, y, z - rz * 280 - 1050],
            ],
          },
          start = plan.points[0],
          vx = start[0] - camera.x,
          vy = start[1] - camera.y,
          vz = start[2] - camera.z,
          distance = Math.hypot(vx, vy, vz),
          dot =
            (vx * forward.x + vy * forward.y + vz * forward.z) /
            (distance * forwardSize);
        if (dot < 0.48 || distance > 480 || rz < -0.5) continue;
        if (
          !wreckPassVisibleBand(plan, position, camera, forward, playerLength)
        )
          continue;
        if (bermudaWreckPassClear(plan, heightAt)) return plan;
      }
  return null;
}

/** 以正常跟随目标估计垂直视锥；保留鱼头和躯干的可读性，近景允许尾鳍越出画面。 */
function wreckPassVisibleBand(plan, player, camera, forward, playerLength) {
  const ratio = Math.max(0.5, playerLength / 6),
    lookAhead = 9 * clamp(ratio, 0.4, 1) + ratio * 2,
    dx = player.x + forward.x * lookAhead - camera.x,
    dy = player.y + forward.y * lookAhead + 1.1 - camera.y,
    dz = player.z + forward.z * lookAhead - camera.z,
    horizontal = Math.hypot(dx, dz);
  if (horizontal < 0.001) return false;
  const elevation = Math.atan2(dy, horizontal),
    fx = dx / horizontal,
    fz = dz / horizontal,
    r = BERMUDA_WRECK_PASS;
  for (const phase of [0.06, 0.14, 0.22]) {
    const { position: p, direction: d } = sampleBermudaWreckPass(plan, phase);
    for (const along of [0, r.halfLength]) {
      const x = p[0] + d[0] * along,
        z = p[2] + d[2] * along,
        depth = (x - camera.x) * fx + (z - camera.z) * fz;
      if (depth < 40) return false;
      const angle = Math.atan2(p[1] - camera.y, depth) - elevation;
      if (angle > (34 * Math.PI) / 180 || angle < (-22 * Math.PI) / 180)
        return false;
    }
  }
  return true;
}
