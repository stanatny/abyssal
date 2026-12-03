import { creaturePitchLimit } from "./creature_attitude.js";

/** 地形投影不能把受限游姿锁向几乎竖直的虚假滑动；仍由原有实体求解器验收移动。 */
export function swimmerRecoveryDirection(entity, projected, intended) {
  const species = entity.species;
  if (species.groundbound || species.benthic || species.flying)
    return projected;
  if (["windup", "active"].includes(entity.hunter?.phase)) return projected;
  const limit = creaturePitchLimit(species, entity.mesh.userData),
    planar = Math.hypot(projected.x, projected.z),
    projectedPitch = Math.atan2(projected.y, planar);
  if (Math.abs(projectedPitch) <= limit + 1e-6) return projected;

  let x = intended.x,
    z = intended.z,
    horizontal = Math.hypot(x, z);
  const intendedPitch = Math.atan2(intended.y, horizontal);
  if (Math.abs(intendedPitch) > limit + 1e-6 || horizontal < 1e-8) {
    // 目标在陡岸上方时先沿原投影的反方向爬升，不能反复朝同一坡面垂直投影。
    x = -projected.x;
    z = -projected.z;
    horizontal = Math.hypot(x, z);
    if (horizontal < 1e-8) {
      x = 0;
      z = 1;
      horizontal = 1;
    }
  }
  const pitch = Math.max(-limit, Math.min(limit, intendedPitch)),
    magnitude = Math.cos(pitch);
  return {
    x: (x / horizontal) * magnitude,
    y: Math.sin(pitch),
    z: (z / horizontal) * magnitude,
  };
}
