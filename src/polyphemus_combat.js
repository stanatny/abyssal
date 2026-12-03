/** 独眼巨人的提速配置由真实战斗、飞石、落点预警与水环共同读取。 */
export const POLYPHEMUS_COMBAT = Object.freeze({
  hunt: 0.6,
  windup: 1.8,
  attack: 1.4,
  recover: 3,
  lockWindow: 0.6,
  projectileSpeed: 240,
  minFlightTime: 0.16,
  maxFlightTime: 3,
  engageRange: 600,
  wakeRange: 600,
  territoryRadius: 620,
  territoryAxes: Object.freeze([110, 500, 620]),
  waveRadius: 38,
  waveDuration: 1.4,
  waveWidth: 4,
});
