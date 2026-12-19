import { BERMUDA_WRECK } from "./bermuda_sites.js";

const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 邮轮上方冷水层稍清，保留远处暗水与墨汁；不会影响洞穴和浅海。 */
export function sampleBermudaWreckAtmosphere(position, out = {}) {
  const distance = Math.hypot(
    (position.x - BERMUDA_WRECK.center[0]) / 340,
    (position.z - BERMUDA_WRECK.center[2]) / 460,
  );
  const horizontal = 1 - smooth(0.55, 1.35, distance);
  const vertical =
    smooth(-555, -455, position.y) * (1 - smooth(-170, -95, position.y));
  out.weight = horizontal * vertical;
  out.fogReduction = out.weight * 0.00125;
  out.sunBoost = out.weight * 0.68;
  out.rimBoost = out.weight * 0.48;
  return out;
}
