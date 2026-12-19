import * as THREE from "three";

const view = new THREE.Vector3();
const toward = new THREE.Vector3();
const blended = new THREE.Vector3();

/** 仅对已在前方的巨影轻微引导；每帧从正常目标计算，绝不累积夺取方向。 */
export function frameBermudaWreckPass(
  target,
  cameraPosition,
  focus,
  { reducedMotion = false, aiming = false } = {},
) {
  const weight = Math.max(0, Math.min(1, focus?.weight || 0));
  if (!weight || reducedMotion || aiming || !focus.position) return target;
  view.copy(target).sub(cameraPosition);
  const distance = view.length();
  toward.copy(focus.position).sub(cameraPosition);
  if (distance < 0.001 || toward.lengthSq() < 0.001) return target;
  view.divideScalar(distance);
  toward.normalize();
  // 让有限的视角引导主要用于仰视，避免转向追逐鱼尾。
  const horizontal = toward.dot(view);
  if (horizontal > 0.45 && toward.y > view.y) {
    toward.x = view.x * 0.78 + toward.x * 0.22;
    toward.z = view.z * 0.78 + toward.z * 0.22;
    toward.y += 0.12;
    toward.normalize();
  }
  const dot = Math.max(-1, Math.min(1, view.dot(toward)));
  if (dot < 0.45) return target;
  const angle = Math.acos(dot);
  if (angle < 0.001) return target;
  const fraction =
    Math.min(0.63, Math.PI / 15 / angle) *
    weight *
    THREE.MathUtils.smoothstep(horizontal, 0.45, 0.7);
  const sine = Math.sin(angle);
  blended
    .copy(view)
    .multiplyScalar(Math.sin((1 - fraction) * angle) / sine)
    .addScaledVector(toward, Math.sin(fraction * angle) / sine)
    .normalize();
  return target.copy(cameraPosition).addScaledVector(blended, distance);
}
