import {
  EUROPA_LAYOUT_HABITATS,
  europaSeabedHeight,
  europaWorldPoint,
} from "./europa_config.js";

const ROCK_MIN = Math.tan((8 * Math.PI) / 180),
  ROCK_MAX = Math.tan((40 * Math.PI) / 180),
  EUROPA_MAX = 1.35;

const profile = (kind, density, stoneDensity, scale) =>
  Object.freeze({ kind, density, stoneDensity, scale });
const NONE = profile(null, 0, 0, 0.5),
  SHALLOW = profile(null, 0, 0.52, 0.6),
  DEEP = profile(null, 0, 0.8, 0.65),
  STEEP = profile(null, 0, 0.22, 0.6),
  EUROPA_STONE = profile(null, 0, 0.64, 0.65),
  EUROPA_SIPHON = profile("siphon", 0.45, 0.48, 0.75);

// 平床保持沉积物占优；坡面只是裸露岩质的保守代理，实体铺装和实际根座仍由调用方排除。
const EARTH = Object.freeze({
  hawaii: Object.freeze({
    flat: profile("sponge", 0.14, 0.7, 0.65),
    rock: profile("sponge", 0.68, 0.36, 0.9),
  }),
  atlantis: Object.freeze({
    flat: profile("sponge", 0.1, 0.72, 0.55),
    rock: profile("sponge", 0.55, 0.42, 0.75),
  }),
  bermuda: Object.freeze({
    flat: profile("sponge", 0.12, 0.76, 0.55),
    rock: profile("sponge", 0.56, 0.4, 0.75),
    deepRock: profile("fan", 0.6, 0.4, 0.85),
    fanDepth: 200,
  }),
  mariana: Object.freeze({
    flat: profile("sponge", 0.1, 0.78, 0.55),
    rock: profile("sponge", 0.5, 0.48, 0.7),
  }),
  penglai: Object.freeze({
    flat: profile("sponge", 0.1, 0.7, 0.5),
    rock: profile("sponge", 0.5, 0.46, 0.65),
    deepRock: profile("fan", 0.55, 0.42, 0.75),
    fanDepth: 300,
  }),
  odyssey: Object.freeze({
    flat: profile("sponge", 0.15, 0.68, 0.6),
    rock: profile("sponge", 0.65, 0.4, 0.85),
  }),
});

// 与 europa_ocean 中十六根既有热泉同源：布局锚点来自配置，坐标先完整转换为世界尺度。
const basin = EUROPA_LAYOUT_HABITATS.find((habitat) => habitat.id === "basin");
const SEEPS = Object.freeze(
  Array.from({ length: 16 }, (_, i) => {
    const x = basin.anchor[0] + Math.cos(i * 2.399) * (70 + (i % 3) * 15),
      candidateZ = basin.anchor[2] + Math.sin(i * 2.399) * (60 + (i % 4) * 10),
      z = x > -145 && candidateZ > -565 ? -565 : candidateZ;
    const point = europaWorldPoint([x, 0, z]);
    return Object.freeze({
      x: point[0],
      y: europaSeabedHeight(point[0], point[2]),
      z: point[2],
    });
  }),
);

/**
 * 新底栖层的保守美术栖地，而非物种的完整生理极限；不增加光合植物、食物或碰撞。
 * y 必须是最终世界海床高度；HUD 深度沿游戏采用 max(0,-y*4)，slope 为升高/水平距离。
 * 平床海绵仍需真实根座验收；扇形动物仅用于 8–40 度的稳定岩质候选，铺装由引擎另行排除。
 * 参考：深水珊瑚/海绵无需日光，Europa 假想生命不能假设光合作用：
 * https://www.fisheries.noaa.gov/national/habitat-conservation/deep-sea-coral-habitat
 * https://science.nasa.gov/mission/europa-clipper/why-europa-ingredients-for-life/
 */
export function selectSeabedCoverHabitat(input) {
  if (!input || typeof input !== "object") return NONE;
  const { region, x, y, z, slope } = input;
  if (
    typeof region !== "string" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    !Number.isFinite(slope) ||
    slope < 0 ||
    z > -160 ||
    y > -18
  )
    return NONE;
  if (region === "europa") {
    // 原热泉岩坡多为 43–53 度；虚构附着体沿既有坡面生长，完整根座仍须通过实际贴地检查。
    if (slope > EUROPA_MAX) return EUROPA_STONE;
    for (const seep of SEEPS)
      if (
        (x - seep.x) ** 2 + (z - seep.z) ** 2 <= 30 ** 2 &&
        Math.abs(y - seep.y) <= 60
      )
        return EUROPA_SIPHON;
    return EUROPA_STONE;
  }
  const settings = Object.hasOwn(EARTH, region) ? EARTH[region] : null;
  if (!settings) return NONE;
  const depth = Math.max(0, -y * 4);
  if (depth < 100) return SHALLOW;
  if (depth > 4000) return DEEP;
  if (slope > ROCK_MAX) return STEEP;
  if (slope < ROCK_MIN) return settings.flat;
  if (settings.deepRock && depth >= settings.fanDepth) return settings.deepRock;
  return settings.rock;
}
