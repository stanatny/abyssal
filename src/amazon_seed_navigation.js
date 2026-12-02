import { amazonChannels, AMAZON_LAYOUT } from "./amazon_config.js";

// 初生湾与北端回水湖都能绕过林岛，弯道的中心线取自当前地形。
const channelPoint = (side, z) => ({
  x: amazonChannels(z)[side < 0 ? 0 : 1].center,
  z,
});

function riverLoop() {
  const points = [];
  function addArm(side) {
    const arm = [];
    for (let z = AMAZON_LAYOUT.minRouteZ; z < -170; z += 55)
      arm.push(channelPoint(side, z));
    arm.push(channelPoint(side, -170), channelPoint(side, -80));
    points.push(...(side < 0 ? arm : arm.reverse()));
  }
  addArm(-1);
  points.push({ x: -180, z: -10 }, { x: 0, z: 30 }, { x: 180, z: -10 });
  addArm(1);
  points.push({ x: 0, z: AMAZON_LAYOUT.minRouteZ });
  let length = 0;
  const segments = points.map((start, i) => {
    const end = points[(i + 1) % points.length];
    const dx = end.x - start.x,
      dz = end.z - start.z;
    const span = Math.hypot(dx, dz);
    const from = length;
    length += span;
    return { start, dx, dz, span, from };
  });
  return { segments, length };
}

const loop = riverLoop();

function riverDistance(x, z) {
  let best = Infinity,
    distance = 0;
  for (const { start, dx, dz, span, from } of loop.segments) {
    const px = x - start.x,
      pz = z - start.z;
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (span * span)));
    const offset = (px - t * dx) ** 2 + (pz - t * dz) ** 2;
    if (offset < best) {
      best = offset;
      distance = from + t * span;
    }
  }
  return distance;
}

export function seedRegionRiverDistance(side, z) {
  return riverDistance(channelPoint(side, z).x, z);
}

/** 航向只取下一个河弯的方向；玩家走捷径或掉头后，从实际所在河道重新计算。 */
export function seedRiverBearing(position, destination, out) {
  const here = riverDistance(position.x, position.z);
  let remaining = destination - here;
  if (remaining > loop.length / 2) remaining -= loop.length;
  if (remaining < -loop.length / 2) remaining += loop.length;
  const ahead =
    (here + Math.max(-82, Math.min(82, remaining)) + loop.length) % loop.length;
  const s =
    loop.segments.find((s) => ahead < s.from + s.span) ?? loop.segments[0];
  const t = (ahead - s.from) / s.span;
  return out
    .set(
      s.start.x + s.dx * t - position.x,
      0,
      s.start.z + s.dz * t - position.z,
    )
    .normalize();
}
