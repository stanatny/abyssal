import { Vector3, Quaternion } from "three";

/** 只沿实际走过的有限姿态日志慢退；不生成位置，也不代替每步身体净空检查。 */
export function createStalkerRecoveryTrail({
  capacity = 4096,
  speed = 3,
  turnRate = 0.22,
  clear,
} = {}) {
  if (
    !Number.isInteger(capacity) ||
    capacity < 2 ||
    capacity > 8192 ||
    !(speed > 0) ||
    !(turnRate > 0) ||
    typeof clear !== "function"
  )
    throw new RangeError("Invalid recovery trail configuration");
  const poses = Array.from({ length: capacity }, () => ({
      position: new Vector3(),
      rotation: new Quaternion(),
    })),
    next = new Vector3(),
    rotation = new Quaternion();
  let head = -1,
    count = 0,
    active = false;
  function record(position, quaternion) {
    if (active) return;
    if (count && poses[head].position.distanceToSquared(position) < 1e-12) {
      const previous = poses[head].rotation,
        sign = previous.dot(quaternion) < 0 ? -1 : 1,
        dx = previous.x - sign * quaternion.x,
        dy = previous.y - sign * quaternion.y,
        dz = previous.z - sign * quaternion.z,
        dw = previous.w - sign * quaternion.w;
      // angleTo对轻微非单位q的自比较也可能非零；分量比较同时识别q与-q。
      if (dx * dx + dy * dy + dz * dz + dw * dw < 2.5e-15) return;
    }
    head = (head + 1) % capacity;
    poses[head].position.copy(position);
    poses[head].rotation.copy(quaternion);
    count = Math.min(capacity, count + 1);
  }
  return {
    get active() {
      return active;
    },
    get count() {
      return count;
    },
    record,
    begin(position, quaternion, minimumTravel = 0) {
      record(position, quaternion);
      active = false;
      for (let i = 1; i < count; i++) {
        const pose = poses[(head + capacity - i) % capacity];
        if (pose.position.distanceToSquared(position) >= minimumTravel ** 2) {
          active = true;
          break;
        }
      }
      return active;
    },
    step(dt, position, quaternion) {
      if (!active || !(dt > 0) || !Number.isFinite(dt)) return false;
      const target = poses[(head + capacity - 1) % capacity],
        distance = position.distanceTo(target.position),
        angle = quaternion.angleTo(target.rotation),
        fraction = Math.min(
          1,
          distance > 1e-10 ? (speed * dt) / distance : 1,
          angle > 1e-7 ? (turnRate * dt) / angle : 1,
        );
      next.copy(position).lerp(target.position, fraction);
      rotation.copy(quaternion).slerp(target.rotation, fraction);
      if (!clear(position, next, quaternion, rotation)) {
        active = false;
        return false;
      }
      position.copy(next);
      quaternion.copy(rotation);
      // 当前日志端点随回放进度缩短，暂停/重试不会把巨兽拉回刚退出的位置。
      poses[head].position.copy(position);
      poses[head].rotation.copy(quaternion);
      if (fraction >= 1 - 1e-10) {
        head = (head + capacity - 1) % capacity;
        count--;
        if (count < 2) active = false;
      }
      return true;
    },
    stop() {
      active = false;
    },
    reset() {
      active = false;
      head = -1;
      count = 0;
    },
    snapshot() {
      return Array.from({ length: count }, (_, i) => {
        const pose = poses[(head + capacity - count + 1 + i) % capacity];
        return {
          position: pose.position.toArray(),
          quaternion: pose.rotation.toArray(),
        };
      });
    },
  };
}
