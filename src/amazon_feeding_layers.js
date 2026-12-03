import {
  amazonCentralChannel,
  amazonWaterways,
  amazonSeabedHeight,
  amazonIslandCeiling,
} from "./amazon_config.js";

// 只追加最终栖地数据；在共享分布与增密之后使用，避免再次乘倍或搬走原有鱼群。
const SCHOOL_HOMES = {
  redtail_catfish: [
    [-462.57116037934696, -32, -320],
    [242.89997131230805, -32, -320],
    [-394.3764666305659, -58, -640],
    [392.7732038896295, -58, -640],
    [-240.77413753819823, -92, -1080],
    [424.6202754764744, -92, -1080],
    [-430.0123414330615, -135, -1740],
    [310.99480018768674, -135, -1740],
  ],
  arapaima: [
    [-395.62294940288393, -45, -460],
    [247.6410218167627, -45, -460],
    [-352.78311166371543, -78, -760],
    [404.11107937402966, -78, -760],
    [-216.9583472494069, -108, -1110],
    [400.22759659015054, -108, -1110],
    [-402.0123414330615, -132, -1420],
    [322.41932694550866, -132, -1420],
    [-402.47603718607013, -155, -1780],
    [338.7750572203156, -155, -1780],
    [-242.32209249548293, -190, -2160],
    [353.4795396354455, -190, -2160],
  ],
  flood_arapaima: [
    [-402.6942704483285, -55, -520],
    [309.47931894295397, -55, -520],
    [-339.17332778069283, -105, -850],
    [426.8880507285903, -105, -850],
    [-277.33439538810575, -130, -1160],
    [429.5390481249591, -130, -1160],
    [-426.0123414330615, -160, -1500],
    [291.12418091316925, -160, -1500],
    [-432.552107205312, -185, -1840],
    [377.4795396354455, -185, -1840],
    [-247.97274041230207, -215, -2200],
    [377.4795396354455, -215, -2200],
    [-78, -265, -932],
    [78, -265, -868],
    [-78, -315, -932],
    [78, -315, -868],
    [-105, -185, -975],
    [105, -235, -825],
    [-494.0123414330615, -545, -1532],
    [-338.0123414330615, -545, -1468],
    [-494.0123414330615, -615, -1532],
    [-338.0123414330615, -615, -1468],
    [-521.0123414330615, -425, -1575],
    [-311.0123414330615, -475, -1425],
    [289.4795396354455, -710, -2082],
    [445.4795396354455, -710, -2018],
    [289.4795396354455, -750, -2082],
    [445.4795396354455, -750, -2018],
    [262.4795396354455, -600, -2125],
    [472.4795396354455, -650, -1975],
    [-419.6046833970026, -120, -1098],
    [-413.87634201813034, -155, -982],
    [460.8155916246417, -185, -1738],
    [424.9867667971603, -225, -1622],
    [9.631149886630261, -107.5605152021983, -2245],
    [61.71790849634159, -210, -2280],
  ],
};

// 大型猎物仅增加在中深层、潭底及领主外缘；它们仍有原来的反击能力。
const RESIDENT_HOMES = {
  titanoboa: [
    [-58, -273, -872],
    [62, -310, -930],
    [-75, -250, -938],
    [-474.0123414330615, -553, -1472],
    [-354.0123414330615, -610, -1530],
    [-491.0123414330615, -480, -1538],
    [309.4795396354455, -718, -2022],
    [429.4795396354455, -745, -2080],
    [292.4795396354455, -655, -2088],
  ],
  purussaurus: [
    [58, -253, -872],
    [-62, -317, -930],
    [75, -260, -862],
    [-358.0123414330615, -533, -1472],
    [-478.0123414330615, -617, -1530],
    [-341.0123414330615, -500, -1462],
    [425.4795396354455, -698, -2022],
    [305.4795396354455, -752, -2080],
    [442.4795396354455, -675, -2012],
  ],
};

const REVISION = "feeding_layers_20261130";

/** 保留原有个体序号与栖地；新增水层沿用固定鱼群及散居居民的共享移动、重生规则。 */
export function addAmazonFeedingLayers(source) {
  return Object.freeze(
    source.map((entry) => {
      if (entry.amazonFeedingLayerRevision === REVISION) return entry;
      const schools = SCHOOL_HOMES[entry.kind];
      const residents = RESIDENT_HOMES[entry.kind];
      if (!schools && !residents) return entry;
      const revision = { amazonFeedingLayerRevision: REVISION };
      if (schools) {
        const additions = schools.map((anchor) => ({
          anchor: [...anchor],
          count: 6,
          depthMin: Math.max(5, -anchor[1] - 12),
          depthMax: -anchor[1] + 14,
          fixedHabitat: true,
          nurseryResident: false,
          densityLimit: 6,
        }));
        return appendSchoolProfiles(entry, additions, revision);
      }
      const anchors = residents.map((anchor) => [...anchor]);
      return freeze({
        ...entry,
        ...revision,
        population: entry.population + anchors.length,
        spawnAnchors: [...entry.spawnAnchors, ...anchors],
        depthMax: Math.max(
          entry.depthMax,
          ...anchors.map((anchor) => -anchor[1] + 45),
        ),
      });
    }),
  );
}

function appendSchoolProfiles(entry, additions, revision) {
  const profiles = [...entry.schoolProfiles, ...additions];
  return freeze({
    ...entry,
    ...revision,
    population:
      entry.population +
      additions.reduce((sum, profile) => sum + profile.count, 0),
    schoolProfiles: profiles,
    schoolAnchors: profiles.map((profile) => profile.anchor),
    spawnAnchors: profiles.flatMap((profile) =>
      Array.from({ length: profile.count }, () => profile.anchor),
    ),
    depthMin: Math.min(
      entry.depthMin,
      ...additions.map((profile) => profile.depthMin),
    ),
    depthMax: Math.max(
      entry.depthMax,
      ...additions.map((profile) => profile.depthMax),
    ),
  });
}

// 上层主河、岛下根道和末端湖的观测空档；给原本没有同层鱼群的河段加小群，保留已有槽位。
const FLOODPLAIN_ROUTES = [
  {
    id: "west_main",
    depth: 46,
    stations: [-750, -990, -1110, -1270, -1380, -1750, -1890, -2010],
  },
  {
    id: "east_main",
    depth: 48,
    stations: [-865, -1090, -1330, -1435, -1805, -1935, -2060],
  },
  {
    id: "root_gallery",
    depth: 77,
    stations: [
      -270, -560, -750, -880, -1010, -1140, -1270, -1400, -1535, -1665, -1795,
      -1925, -2055, -2160,
    ],
  },
  { id: "west_oxbow", depth: 39, stations: [-920, -1060, -1230] },
  { id: "east_blackwater_loop", depth: 53, stations: [-1860] },
  { id: "backwater", depth: 81, stations: [-235, -125, 0, 125, 235] },
];

// 根廊浅段和支流有小型底栖鱼，主河深潭在潭肩与中层各留一群。
// 同一条水道会突然变深，因此按局部河床取深度，避免锚点落在泥脊内。
const CHANNEL_SCHOOLS = [
  {
    route: "root_gallery",
    kind: "armored_cory",
    layer: "bed",
    stations: [-285, -480],
  },
  {
    route: "root_gallery",
    kind: "redtail_catfish",
    layer: "bed",
    stations: [-680, -1055, -1270, -1420, -1560, -1710, -1860, -2010, -2130],
  },
  {
    route: "root_gallery",
    kind: "arapaima",
    layer: "mid",
    stations: [-835, -1100, -1395, -1780, -1930, -2080],
  },
  {
    route: "west_main",
    kind: "flood_arapaima",
    layer: "mid",
    stations: [-1280, -1430, -1585, -1695],
  },
  {
    route: "west_main",
    kind: "flood_arapaima",
    layer: "bed",
    stations: [-1310, -1680],
  },
  {
    route: "west_main",
    kind: "redtail_catfish",
    layer: "bed",
    stations: [-1975],
  },
  {
    route: "east_main",
    kind: "flood_arapaima",
    layer: "mid",
    stations: [-1830, -1990, -2145],
  },
  {
    route: "east_main",
    kind: "redtail_catfish",
    layer: "bed",
    stations: [-1510],
  },
  {
    route: "east_main",
    kind: "flood_arapaima",
    layer: "bed",
    stations: [-1850, -2180],
  },
  {
    route: "west_oxbow",
    kind: "redtail_catfish",
    layer: "bed",
    stations: [-1160],
  },
  {
    route: "east_blackwater_loop",
    kind: "redtail_catfish",
    layer: "bed",
    stations: [-1730],
  },
];

// 扩图后的岸肩离河心鱼群较远；把小群落在支流各自的水柱内。
const BANK_SCHOOLS = [
  ["west_main", -831, 0.55, "shallow"],
  ["east_main", -1545, 0.55, "shallow"],
  ["root_gallery", -369, -0.55, "bed"],
  ["root_gallery", -705, -0.55, "shallow"],
  ["west_oxbow", -957, -0.55, "middle"],
  ["east_blackwater_loop", -1671, -0.55, "shallow"],
  ["east_main", -1839, 0.55, "middle"],
  ["root_gallery", -1923, 0.55, "shallow"],
  ["west_main", -369, 0.55, "bed"],
  ["east_main", -369, -0.55, "bed"],
  ["east_main", -537, 0.55, "shallow"],
  ["root_gallery", -537, -0.55, "bed"],
  ["west_main", -579, -0.55, "shallow"],
  ["east_main", -705, -0.55, "shallow"],
  ["east_main", -957, -0.55, "middle"],
  ["west_main", -1041, 0.55, "middle"],
  ["root_gallery", -1041, 0.55, "shallow"],
  ["east_main", -1125, -0.55, "shallow"],
];

// 两只外围巨龟与分开的亚成年猎物从水面战场进出，同一深潭居民的老编号仍有效。
const FLOOD_FOREST_RESIDENTS = {
  rootback_colossus: [
    [267, -32, -430],
    [396, -32, -675],
  ],
  purussaurus: [[350, -32, -625]],
  titanoboa: [[246, -32, -467]],
};

// 独立横向水域采样后的空档；浅层保留可食中型群，深潭以大型温顺猎物补齐水柱。
// 新学校追加在全部历史群体之后，不把既有食物或猎手搬到新的位置。
const LIVING_BASIN_SCHOOLS = [
  ["silver_arowana", [-576, -25, -1290]],
  ["amazon_pacu", [-576, -25, -1434]],
  ["arapaima", [240, -25, -1674]],
  ["silver_arowana", [192, -25, -1866]],
  ["amazon_pacu", [-240, -25, -2202]],
  ["arapaima", [192, -25, -2202]],
  ["silver_arowana", [384, -25, -954]],
  ["amazon_pacu", [432, -25, -1242]],
  ["arapaima", [-96, -25, -2250]],
  ["silver_arowana", [-288, -25, -2106]],
  ["amazon_pacu", [-384, -75, -378]],
  ["redtail_catfish", [96, -75, -618]],
  ["arapaima", [-192, -75, -714]],
  ["amazon_pacu", [144, -75, -762]],
  ["redtail_catfish", [192, -75, -1002]],
  ["arapaima", [-96, -75, -1146]],
  ["amazon_pacu", [-576, -75, -1290]],
  ["redtail_catfish", [-576, -75, -1434]],
  ["arapaima", [288, -75, -1530]],
  ["amazon_pacu", [96, -75, -1578]],
  ["arapaima", [96, -125, -666]],
  ["flood_arapaima", [-144, -125, -762]],
  ["arapaima", [144, -125, -810]],
  ["flood_arapaima", [-528, -125, -1482]],
  ["arapaima", [-96, -125, -1002]],
  ["flood_arapaima", [144, -125, -1002]],
  ["arapaima", [-432, -125, -1242]],
  ["flood_arapaima", [96, -125, -1578]],
  ["arapaima", [144, -200, -906]],
  ["flood_arapaima", [-432, -200, -1242]],
  ["flood_arapaima", [-576, -200, -1434]],
  ["flood_arapaima", [240, -200, -1770]],
  ["arapaima", [528, -200, -1866]],
  ["flood_arapaima", [96, -200, -1914]],
  ["flood_arapaima", [528, -200, -2202]],
  ["flood_arapaima", [-144, -200, -618]],
  ["flood_arapaima", [-528, -300, -1482]],
  ["flood_arapaima", [-144, -300, -714]],
  ["flood_arapaima", [0, -300, -714]],
  ["flood_arapaima", [144, -300, -714]],
  ["flood_arapaima", [96, -300, -1002]],
  ["flood_arapaima", [-144, -300, -1050]],
  ["flood_arapaima", [240, -300, -1770]],
  ["flood_arapaima", [528, -300, -1818]],
  ["flood_arapaima", [192, -300, -2202]],
  ["flood_arapaima", [-576, -450, -1434]],
  ["flood_arapaima", [192, -450, -1818]],
  ["flood_arapaima", [192, -450, -2202]],
  ["flood_arapaima", [-336, -450, -1242]],
  ["flood_arapaima", [336, -450, -1770]],
  ["flood_arapaima", [-384, -450, -1530]],
  ["flood_arapaima", [480, -450, -1818]],
  ["flood_arapaima", [336, -450, -2202]],
  ["flood_arapaima", [-288, -600, -1290]],
  ["flood_arapaima", [528, -600, -1866]],
  ["flood_arapaima", [384, -600, -2250]],
  ["flood_arapaima", [-288, -600, -1626]],
  ["flood_arapaima", [192, -600, -1770]],
  ["flood_arapaima", [-528, -600, -1386]],
  ["flood_arapaima", [384, -600, -2010]],
  ["flood_arapaima", [192, -750, -1866]],
  ["flood_arapaima", [240, -750, -2202]],
  ["flood_arapaima", [480, -750, -1866]],
  ["flood_arapaima", [480, -750, -2250]],
  ["flood_arapaima", [192, -750, -2010]],
  ["flood_arapaima", [288, -750, -1962]],
];

export function addAmazonFloodplainEcology(source) {
  const additions = new Map();
  function addSchool(kind, anchor, count, range) {
    const depth = -anchor[1];
    if (!additions.has(kind)) additions.set(kind, []);
    additions.get(kind).push({
      anchor,
      count,
      depthMin: depth - range,
      depthMax: depth + range,
      fixedHabitat: true,
      nurseryResident: false,
      densityLimit: count,
    });
  }
  const kinds = [
    "amazon_pacu",
    "silver_arowana",
    "redtail_catfish",
    "arapaima",
  ];
  for (const [routeIndex, route] of FLOODPLAIN_ROUTES.entries()) {
    for (const [index, station] of route.stations.entries()) {
      const kind = kinds[(index + routeIndex) % kinds.length];
      const z = route.id === "backwater" ? -2280 : station;
      const offset = index % 2 ? 9 : -9;
      const x =
        route.id === "backwater"
          ? station
          : (route.id === "root_gallery"
              ? amazonCentralChannel(z)
              : amazonWaterways(z).find((channel) => channel.id === route.id)
            ).center + offset;
      const depth = route.depth + ((index % 3) - 1) * 4;
      addSchool(kind, [x, -depth, z], 4, 9);
    }
  }
  for (const { route, kind, layer, stations } of CHANNEL_SCHOOLS) {
    for (const [index, z] of stations.entries()) {
      const gallery = route === "root_gallery";
      const channel = gallery
        ? amazonCentralChannel(z)
        : amazonWaterways(z).find((part) => part.id === route);
      const x = channel.center + (index % 2 ? 10 : -10);
      const floor = amazonSeabedHeight(x, z);
      const roof = gallery ? amazonIslandCeiling(x, z) : 0;
      const y =
        layer === "mid"
          ? (roof + floor) * 0.5
          : floor + (kind === "flood_arapaima" ? 34 : 16);
      const count = kind === "flood_arapaima" ? 3 : 4;
      addSchool(kind, [x, y, z], count, 8);
    }
  }
  for (const [route, z, fraction, band] of BANK_SCHOOLS) {
    const gallery = route === "root_gallery";
    const channel = gallery
      ? amazonCentralChannel(z)
      : amazonWaterways(z).find((part) => part.id === route);
    const x = channel.center + channel.halfWidth * fraction;
    const floor = amazonSeabedHeight(x, z);
    const roof = gallery ? amazonIslandCeiling(x, z) : 0;
    const y =
      band === "bed"
        ? floor + 21
        : band === "middle"
          ? roof + (floor - roof) * 0.47
          : roof - 19;
    const kind =
      band === "bed"
        ? "redtail_catfish"
        : band === "middle"
          ? "arapaima"
          : gallery
            ? "amazon_pacu"
            : "silver_arowana";
    addSchool(kind, [x, y, z], 4, 8);
  }
  for (const [kind, anchor] of LIVING_BASIN_SCHOOLS)
    addSchool(kind, [...anchor], kind === "flood_arapaima" ? 3 : 4, 9);
  return Object.freeze(
    source.map((entry) => {
      if (entry.amazonFloodplainHabitat) return entry;
      const added = additions.get(entry.kind);
      const revision = { amazonFloodplainHabitat: true };
      if (added) return appendSchoolProfiles(entry, added, revision);
      const homes = FLOOD_FOREST_RESIDENTS[entry.kind];
      if (!homes) return entry;
      return freeze({
        ...entry,
        ...revision,
        population: entry.population + homes.length,
        spawnAnchors: [...entry.spawnAnchors, ...homes],
        depthMin: Math.min(entry.depthMin, 12),
      });
    }),
  );
}

function freeze(value) {
  for (const child of Object.values(value))
    if (child && typeof child === "object" && !Object.isFrozen(child))
      freeze(child);
  return Object.freeze(value);
}
