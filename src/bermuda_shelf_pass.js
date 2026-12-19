import { BERMUDA_TITAN_NAVIGATION } from "./bermuda_cave_config.js";
import { isNursery, NURSERY } from "./nursery_rules.js";

const gate = BERMUDA_TITAN_NAVIGATION.route.at(-1);
export const SHELF_PASS = Object.freeze({
  turn: 0.61,
  duration: 21,
  depart: 0.78,
  run: 172,
});

// 离开育幼区，向外海看且确实在前进才出场。陡直俯冲、返航或在礁湾里打转时保留机会。
export function leavingShelf(p, before, forward) {
  if (isNursery(p) || p.z < NURSERY.outerSeaLimit || p.y < -185 || p.y > -3)
    return false;
  const horizontal = Math.hypot(forward.x, forward.z);
  return (
    horizontal > 0.84 &&
    forward.y < 0.25 &&
    forward.z < -0.52 * horizontal &&
    p.z < before.z &&
    (p.x - before.x) * forward.x + (p.z - before.z) * forward.z > 0.001
  );
}

// 沿视野横穿，再将曲线末端切线对准真实巢穴北口。转弯后的直线延伸使用同一导数，避免甩尾时跳速。
export function planShelfPass(p, forward, clear) {
  const h = Math.hypot(forward.x, forward.z);
  const fx = forward.x / h,
    fz = forward.z / h;
  const right = (gate[0] - p.x) * -fz + (gate[2] - p.z) * fx;
  const preferred = right > 0 ? -1 : 1;
  const y = Math.max(-155, Math.min(-51, p.y + 19 + forward.y * 145));
  for (const side of [preferred, -preferred]) {
    for (const ahead of [280, 320, 365]) {
      const point = (cross, depth) => [
        p.x + fx * (ahead + depth) - fz * side * cross,
        y,
        p.z + fz * (ahead + depth) + fx * side * cross,
      ];
      const bend = point(-102, 9);
      const dx = gate[0] - bend[0],
        dz = gate[2] - bend[2];
      const run = SHELF_PASS.run / Math.hypot(dx, dz);
      if ((dx * fx + dz * fz) * run < SHELF_PASS.run * 0.4) continue;
      const end = [bend[0] + dx * run, y - 20, bend[2] + dz * run];
      const plan = {
        shelf: true,
        points: [point(164, 0), point(14, -56), bend, end],
      };
      if (clear(plan)) return plan;
    }
  }
  return null;
}
