import {
  AMAZON_WORLD,
  AMAZON_LAYOUT,
  AMAZON_LORD_SITES,
  amazonAnchor,
  amazonCentralChannel,
  amazonWaterways,
  amazonSeabedHeight,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "./amazon_config.js";

const NURSERY_END = -120;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** 新河道每个水层都有固定居民；只扩库存与栖地，单尾收益和共享捕食规则不变。 */
export function expandAmazonEcology(source) {
  return source.map((entry) => {
    const layout = SCHOOL_LAYOUT[entry.kind];
    if (layout) {
      const retained = entry.schoolProfiles.filter(
        (profile) => profile.anchor[2] >= NURSERY_END,
      );
      const added = Array.from({ length: layout.groups }, (_, index) => {
        if (entry.kind === "flood_arapaima") {
          const site = Object.values(AMAZON_LORD_SITES)[Math.floor(index / 6)];
          const [dx, dy, dz] = BATTLE_FOOD_OFFSETS[index % 6];
          return schoolProfile(
            basinAnchor(site, dx, dy, dz, entry.length),
            layout.count,
          );
        }
        const special = routeSchoolAnchor(entry.kind, index);
        if (special) return schoolProfile(special, layout.count);
        const side = index % 2 ? 1 : -1;
        const pair = Math.floor(index / 2);
        const pairCount = Math.ceil(layout.groups / 2);
        const z =
          -220 -
          (pair / Math.max(1, pairCount - 1)) * 1950 +
          (index % 2 ? -35 : 15) +
          layout.phase;
        const progress = clamp((-z - 180) / 2050, 0, 1);
        const depth = layout.depth + layout.slope * progress;
        return schoolProfile(
          riverAnchor(side, z, depth, ((index % 3) - 1) * 21),
          layout.count,
        );
      });
      const profiles = [...retained, ...added];
      return {
        ...entry,
        amazonHabitatRevision: "expanded_river_20261123",
        population: profiles.reduce((sum, profile) => sum + profile.count, 0),
        schoolProfiles: profiles,
        schoolAnchors: profiles.map((profile) => profile.anchor),
        spawnAnchors: profiles.flatMap((profile) =>
          Array.from({ length: profile.count }, () => profile.anchor),
        ),
        depthMin: Math.min(...profiles.map((profile) => profile.depthMin)),
        depthMax: Math.max(...profiles.map((profile) => profile.depthMax)),
      };
    }
    const independent = INDEPENDENT_LAYOUT[entry.kind];
    if (!independent) return entry;
    const anchors = Array.from(
      { length: independent.population },
      (_, index) => {
        if (
          ["titanoboa", "purussaurus", "stupendemys"].includes(entry.kind) &&
          index < 9
        ) {
          const site = Object.values(AMAZON_LORD_SITES)[Math.floor(index / 3)];
          const slot = index % 3;
          const angle =
            (slot / 3) * Math.PI * 2 +
            (entry.kind === "titanoboa"
              ? 0.4
              : entry.kind === "purussaurus"
                ? 1.2
                : 2);
          const distance = entry.kind === "stupendemys" ? 178 : 198;
          return basinAnchor(
            site,
            Math.cos(angle) * distance,
            18 + (slot - 1) * 24,
            Math.sin(angle) * distance,
            entry.length,
          );
        }
        if (entry.kind === "rootback_colossus") {
          const site = Object.values(AMAZON_LORD_SITES)[Math.floor(index / 2)];
          return basinAnchor(
            site,
            (index % 2 ? 1 : -1) * 187,
            -15,
            index % 2 ? 165 : -175,
            entry.length,
          );
        }
        const ambush = ambushAnchor(entry.kind, index, entry.length);
        if (ambush) return ambush;
        const side = index % 2 ? 1 : -1;
        const pair = Math.floor(index / 2);
        const pairCount = Math.ceil(independent.population / 2);
        const z =
          independent.start -
          (pair / Math.max(1, pairCount - 1)) * independent.span +
          (index % 2 ? -28 : 0);
        const progress = clamp((-z - 180) / 2050, 0, 1);
        return riverAnchor(
          side,
          z,
          independent.depth + independent.slope * progress,
          ((index % 3) - 1) * 28,
          entry.length,
        );
      },
    );
    return {
      ...entry,
      amazonHabitatRevision: "expanded_river_20261123",
      population: independent.population,
      spawnAnchors: anchors,
      depthMin: Math.max(
        12,
        Math.min(...anchors.map((point) => -point[1])) - 22,
      ),
      depthMax: Math.max(...anchors.map((point) => -point[1])) + 45,
      residentRadius: independent.radius ?? entry.residentRadius,
      hunterTerritory: {
        minX: AMAZON_WORLD.minX + 35,
        maxX: AMAZON_WORLD.maxX - 35,
        minZ: AMAZON_WORLD.minZ + 45,
        maxZ: independent.start > -400 ? -165 : -380,
      },
      ...(entry.length >= 12 ? { swimClearance: 0.45 } : {}),
    };
  });
}

function schoolProfile(anchor, count) {
  return {
    anchor,
    count,
    depthMin: Math.max(5, -anchor[1] - 12),
    depthMax: -anchor[1] + 14,
    fixedHabitat: true,
    nurseryResident: false,
    densityLimit: Math.ceil(count * 1.7),
  };
}

/** 水层随真实河床下沉；林岛盖板和岸坡也参与锚点上限，不把鱼放进陆地。 */
function riverAnchor(side, z, depth, lateral = 0, length = 4) {
  const point = amazonAnchor(side, z, depth, lateral);
  return fitPoint(point, length);
}
function basinAnchor(site, dx, dy, dz, length) {
  return fitPoint(
    [site.home[0] + dx, site.home[1] + dy, site.home[2] + dz],
    length,
  );
}
function fitPoint(point, length) {
  const [x, , z] = point;
  const floor = amazonSeabedHeight(x, z);
  const island = amazonIslandBounds(z);
  const roof =
    island && x > island.left && x < island.right
      ? amazonIslandCeiling(x, z)
      : AMAZON_WORLD.surfaceY;
  const margin = Math.max(8, length * 0.65);
  point[1] = clamp(point[1], floor + margin, roof - margin);
  return point;
}
// 岔路中的居民使用真实旁支或根拱中心；主河中的默认群体仍交错保留。
function routeSchoolAnchor(kind, index) {
  const central = CENTRAL_SCHOOLS[kind]?.[index];
  if (central) {
    const [z, depth] = central;
    const channel = amazonCentralChannel(z);
    return fitPoint([channel.center, -depth, z], 4);
  }
  const branch = BRANCH_SCHOOLS[kind]?.[index];
  if (branch !== undefined) {
    const site = AMAZON_LAYOUT.sidePools[branch];
    const [along, lateral, depth] = BRANCH_SCHOOL_OFFSETS[kind];
    const z = site.z + along;
    const channel = amazonWaterways(z).find((way) => way.id === site.id);
    return fitPoint(
      [channel.center + lateral, -Math.min(site.depth - 25, depth), z],
      4,
    );
  }
  return null;
}
function ambushAnchor(kind, index, length) {
  const slots = AMBUSH_SLOTS[kind];
  const branch = slots?.indexOf(index) ?? -1;
  if (branch < 0) return null;
  const site = AMAZON_LAYOUT.sidePools[branch];
  const [along, depth] = AMBUSH_OFFSETS[kind];
  const z = site.z + along;
  const channel = amazonWaterways(z).find((way) => way.id === site.id);
  return fitPoint(
    [channel.center, -Math.min(site.depth - 25, depth), z],
    length,
  );
}
const CENTRAL_SCHOOLS = {
  silver_arowana: { 4: [-370, 75], 11: [-1570, 125] },
  arapaima: { 3: [-650, 100], 10: [-1850, 180] },
  redtail_catfish: { 2: [-970, 155], 9: [-2200, 210] },
  amazon_river_turtle: { 3: [-480, 70], 7: [-1250, 130] },
};
const BRANCH_SCHOOLS = {
  neon_tetra: { 3: 0, 7: 1 },
  amazon_discus: { 2: 0, 6: 1 },
  armored_cory: { 1: 0, 5: 1 },
  amazon_pacu: { 2: 0, 8: 1 },
  silver_hatchet: { 4: 0, 8: 1 },
  silver_arowana: { 2: 0, 9: 1 },
  arapaima: { 4: 0, 12: 1 },
  redtail_catfish: { 6: 0, 13: 1 },
  amazon_river_turtle: { 2: 0, 8: 1 },
};
const BRANCH_SCHOOL_OFFSETS = {
  neon_tetra: [-90, -15, 35],
  amazon_discus: [90, 14, 65],
  armored_cory: [0, -18, 155],
  amazon_pacu: [-40, 16, 75],
  silver_hatchet: [65, -12, 18],
  silver_arowana: [-100, 10, 55],
  arapaima: [120, -8, 120],
  redtail_catfish: [-5, 17, 145],
  amazon_river_turtle: [-120, 0, 36],
};
const AMBUSH_OFFSETS = {
  red_piranha: [-135, 35],
  electric_eel: [130, 90],
  river_stingray: [80, 150],
  black_caiman: [-100, 55],
  green_anaconda: [35, 125],
  saltwater_crocodile: [-50, 85],
};
const AMBUSH_SLOTS = {
  red_piranha: [6, 17],
  electric_eel: [3, 12],
  river_stingray: [2, 9],
  black_caiman: [3, 8],
  green_anaconda: [2, 7],
  saltwater_crocodile: [1, 8],
};
const BATTLE_FOOD_OFFSETS = [
  [-145, -12, -140],
  [145, 15, -140],
  [-150, 30, 130],
  [150, -15, 135],
  [0, -25, -210],
  [0, 25, 210],
];

// 同一支流中的学校交错布置，远行路径每隔一段就有可辨认的补给群。
const SCHOOL_LAYOUT = {
  neon_tetra: { groups: 8, count: 6, depth: 26, slope: 35, phase: 0 },
  amazon_discus: { groups: 8, count: 6, depth: 42, slope: 50, phase: -60 },
  armored_cory: { groups: 8, count: 5, depth: 55, slope: 85, phase: 45 },
  amazon_pacu: { groups: 10, count: 6, depth: 37, slope: 95, phase: -25 },
  silver_hatchet: { groups: 10, count: 7, depth: 16, slope: 15, phase: 25 },
  silver_arowana: { groups: 14, count: 4, depth: 35, slope: 145, phase: 35 },
  arapaima: { groups: 14, count: 4, depth: 58, slope: 215, phase: -40 },
  redtail_catfish: { groups: 14, count: 4, depth: 83, slope: 285, phase: 0 },
  amazon_river_turtle: {
    groups: 10,
    count: 4,
    depth: 35,
    slope: 95,
    phase: -90,
  },
  flood_arapaima: { groups: 18, count: 4, depth: 95, slope: 440, phase: -30 },
};
const INDEPENDENT_LAYOUT = {
  red_piranha: {
    population: 22,
    start: -195,
    span: 1970,
    depth: 24,
    slope: 90,
  },
  electric_eel: {
    population: 16,
    start: -285,
    span: 1870,
    depth: 55,
    slope: 170,
  },
  river_stingray: {
    population: 12,
    start: -335,
    span: 1800,
    depth: 80,
    slope: 265,
  },
  black_caiman: {
    population: 12,
    start: -405,
    span: 1720,
    depth: 45,
    slope: 150,
  },
  green_anaconda: {
    population: 11,
    start: -455,
    span: 1660,
    depth: 88,
    slope: 250,
  },
  saltwater_crocodile: {
    population: 10,
    start: -510,
    span: 1630,
    depth: 65,
    slope: 195,
  },
  titanoboa: {
    population: 11,
    start: -690,
    span: 1470,
    depth: 150,
    slope: 430,
  },
  purussaurus: {
    population: 11,
    start: -790,
    span: 1390,
    depth: 190,
    slope: 430,
  },
  stupendemys: {
    population: 9,
    start: -540,
    span: 1600,
    depth: 130,
    slope: 390,
    radius: 48,
  },
  rootback_colossus: {
    population: 6,
    start: -1050,
    span: 1100,
    depth: 230,
    slope: 440,
    radius: 52,
  },
};
