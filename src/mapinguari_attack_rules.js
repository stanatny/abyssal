import * as THREE from "three";
import { guardianRoarContact } from "./penglai_guardian_rules.js";

export const BANK_ECHO_TIME = 0.53;
export const POD_IMPACT = Object.freeze({
  flight: 0.83,
  bloom: 0.68,
  radius: 26,
});
const swept = new THREE.Line3(),
  closest = new THREE.Vector3();

export function floodRoarRule(state) {
  return state.habitat === "bank" ? state.species.bankRoar : state.species.roar;
}

export function podBloomRadius(time) {
  if (time < POD_IMPACT.flight) return -1;
  const t = (time - POD_IMPACT.flight) / POD_IMPACT.bloom;
  return t > 1 + 1e-9 ? -1 : POD_IMPACT.radius * Math.min(t, 1);
}

export function floodPodPosition(entry, time, out) {
  const flight = THREE.MathUtils.clamp(time / POD_IMPACT.flight, 0, 1);
  out.lerpVectors(entry.attackOrigin, entry.lockTarget, flight);
  out.y += Math.sin(Math.PI * flight) * 16;
  return out;
}
/** 从树叉落下的果核在锁定点爆开。只检查波壳真正经过的时间段，逐帧扫掠游动者。 */
function podContact(a, b, target, start, end, padding) {
  const from = Math.max(start, POD_IMPACT.flight),
    to = Math.min(end, POD_IMPACT.flight + POD_IMPACT.bloom);
  if (from > to || end === start) return false;
  swept.start.lerpVectors(a, b, (from - start) / (end - start));
  swept.end.lerpVectors(a, b, (to - start) / (end - start));
  const r0 = podBloomRadius(from),
    r1 = podBloomRadius(to);
  const a0 = swept.start.distanceTo(target),
    a1 = swept.end.distanceTo(target);
  if (a0 < r0 - padding && a1 < r1 - padding) return false;
  const delta = swept.delta(closest),
    rel = swept.start.sub(target);
  const dr = r1 - r0,
    r = r0 + padding;
  const aa = delta.lengthSq() - dr * dr,
    bb = 2 * (rel.dot(delta) - r * dr),
    cc = rel.lengthSq() - r * r;
  const sample = (t) => (aa * t + bb) * t + cc;
  return (
    Math.min(
      cc,
      sample(1),
      aa > 0 ? sample(THREE.MathUtils.clamp(-bb / (2 * aa), 0, 1)) : Infinity,
    ) <= 0
  );
}

export function floodAttackContact(
  entry,
  a,
  b,
  previousTime,
  time,
  padding,
  blocked,
) {
  const { habitat } = entry.state;
  if (habitat === "branch") {
    return (
      podContact(a, b, entry.lockTarget, previousTime, time, padding + 1.3) &&
      !entry.canopyPodBlocked &&
      !blocked(entry.lockTarget, b)
    );
  }
  const rule = floodRoarRule(entry.state);
  const contact = (delay) =>
    time >= delay &&
    guardianRoarContact(
      a,
      b,
      entry.attackOrigin,
      entry.roarHeading,
      Math.max(0, previousTime - delay),
      time - delay,
      rule,
      padding,
    );
  return (
    (contact(0) || (habitat === "bank" && contact(BANK_ECHO_TIME))) &&
    !blocked(entry.attackOrigin, b)
  );
}
