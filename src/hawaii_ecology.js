/**
 * 夏威夷外礁与过渡带的食物分布；保留原中央路线，补齐东西两侧。
 * @param {readonly object[]} species 基础物种目录，不会被修改。
 * @returns {readonly object[]} 独立区域配置；尺寸、营养、成长和育幼区规则保持不变。
 */
export function hawaiiEcology(species) {
  return Object.freeze(
    species.map((entry) => {
      const override = OVERRIDES[entry.kind];
      return override ? freezeRecord({ ...entry, ...override }) : entry;
    }),
  );
}

// 中型鱼群沿外礁两翼分布，新增个体属于普通生态库存，捕食后正常刷新。
const OVERRIDES = {
  flying_fish: {
    // 进入共享增密流程前共20尾；四处表层鱼群固定水层与中心，最终库存30尾。
    population: 20,
    schoolSize: 6,
    schoolProfiles: [
      { anchor: [7, -8, 57], count: 6 },
      { anchor: [-9, -6, 10], count: 6 },
      { anchor: [12, -5, -60], count: 4 },
      { anchor: [-16, -5, -138], count: 4 },
    ].map((profile) => ({
      ...profile,
      depthMin: 2,
      depthMax: 10,
      fixedHabitat: true,
      nurseryResident: false,
    })),
  },
  sunfish: {
    population: 14,
    schoolAnchors: [
      [12, -27, -100],
      [-24, -35, -157],
      [-15, -42, -208],
      [16, -53, -290],
      [-12, -70, -340],
      [-155, -62, -300],
      [155, -65, -310],
    ],
  },
  tuna: {
    population: 54,
    schoolAnchors: [
      [-15, -32, -106],
      [16, -53, -216],
      [24, -70, -258],
      [-18, -83, -300],
      [14, -96, -398],
      [-155, -68, -295],
      [155, -68, -295],
      [-155, -94, -435],
      [155, -94, -435],
    ],
  },
  ray: {
    population: 20,
    schoolAnchors: [
      [-14, -41, -188],
      [17, -61, -264],
      [-18, -82, -348],
      [-28, -92, -372],
      [14, -102, -398],
      [-12, -116, -470],
      [-155, -84, -325],
      [155, -84, -325],
      [-155, -113, -455],
      [155, -113, -455],
    ],
  },
  archelon: {
    spawnAnchors: [
      [-30, -38, -160],
      [36, -65, -245],
      [-150, -78, -340],
      [150, -78, -340],
      [-150, -115, -460],
      [150, -115, -460],
    ],
  },
  dunkleosteus: {
    population: 7,
    spawnAnchors: [
      [-20, -186, -430],
      [32, -221, -540],
      [-44, -256, -640],
      [20, -291, -730],
      [-32, -326, -810],
      [-150, -193, -540],
      [150, -193, -540],
    ],
  },
  basilosaurus: {
    residentRadius: 70,
    spawnAnchors: [
      [140, -340, -590],
      [-145, -430, -730],
      [145, -545, -880],
      [-145, -560, -920],
    ],
  },
  megalodon: {
    residentRadius: 70,
    spawnAnchors: [
      [-150, -380, -640],
      [145, -450, -735],
      [-150, -550, -875],
      [145, -590, -950],
    ],
  },
};

function freezeRecord(value) {
  for (const child of Object.values(value))
    if (child && typeof child === "object") freezeRecord(child);
  return Object.freeze(value);
}
export const HAWAII_LAGOON_ARCH = Object.freeze({
  x: -3,
  z: 9,
  radius: 15,
  tube: 3.3,
  angle: -0.12,
});

// 第一群沙丁鱼从右侧浅滩斜向拱门入口，随后回到原栖息点。只改游动目标，
// 不搬动鱼体，仍由正常的觅食、避障和受惊逃逸逻辑决定实际位置。
export function guideLagoonSchool(target, time) {
  if (time <= 0 || time >= 26) return;
  const t = Math.min(1, time / 7, (26 - time) / 12);
  const blend = t * t * (3 - 2 * t);
  target.x += (HAWAII_LAGOON_ARCH.x - target.x) * blend;
  target.y += (-23 - target.y) * blend;
  target.z += (HAWAII_LAGOON_ARCH.z + 7 - target.z) * blend;
}
