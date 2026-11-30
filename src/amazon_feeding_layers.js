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
        const profiles = [...entry.schoolProfiles, ...additions];
        return freeze({
          ...entry,
          ...revision,
          population: entry.population + additions.length * 6,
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

function freeze(value) {
  for (const child of Object.values(value))
    if (child && typeof child === "object" && !Object.isFrozen(child))
      freeze(child);
  return Object.freeze(value);
}
