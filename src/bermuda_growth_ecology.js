import { BERMUDA_WORLD } from "./bermuda_config.js";

export const BERMUDA_GROWTH_REVISION = "transition_20261206";

// These append-only homes leave the nursery, established residents, ship interiors,
// cave food and lord supply indices intact. Depths use world metres.
export const BERMUDA_GROWTH_RESIDENTS = freeze({
  archelon: [
    [-60, -32, -205],
    [60, -38, -235],
    [-170, -45, -265],
    [170, -52, -290],
    [-60, -60, -330],
    [60, -68, -370],
    [-170, -75, -415],
    [170, -83, -455],
    [-60, -90, -495],
    [60, -98, -535],
    [-170, -105, -575],
    [170, -112, -615],
  ],
  octopus: [
    [-60, -80, -390],
    [60, -88, -420],
    [-170, -100, -450],
    [170, -112, -480],
    [-60, -125, -525],
    [60, -140, -570],
    [-170, -155, -620],
    [170, -170, -670],
    [-60, -190, -725],
    [60, -210, -790],
    [-170, -230, -870],
    [170, -255, -960],
  ],
  tiger_shark: [
    [-60, -75, -405],
    [170, -85, -445],
    [60, -100, -505],
    [-170, -125, -555],
    [60, -145, -635],
    [170, -165, -720],
    [-60, -185, -825],
    [170, -200, -940],
  ],
  shark: [
    [60, -65, -390],
    [-60, -85, -460],
    [170, -95, -425],
    [-170, -110, -465],
    [60, -120, -525],
    [-60, -130, -585],
    [170, -140, -645],
    [-170, -145, -705],
    [60, -150, -775],
    [-60, -150, -845],
    [170, -150, -915],
    [-170, -150, -985],
  ],
  ichthyosaur: [
    [-170, -115, -375],
    [0, -120, -395],
    [170, -130, -455],
    [-170, -155, -495],
    [0, -160, -515],
    [170, -170, -535],
    [-170, -185, -615],
    [0, -195, -635],
    [170, -205, -655],
    [-170, -220, -735],
    [0, -230, -755],
    [170, -240, -775],
    [-170, -255, -855],
    [0, -265, -875],
    [170, -275, -895],
    [-170, -285, -955],
    [0, -290, -975],
    [170, -295, -995],
  ],
});

export const BERMUDA_GROWTH_SCHOOLS = freeze([
  {
    id: "central_outer_shelf",
    kind: "tuna",
    anchor: [0, -42, -165],
    count: 12,
    depthMin: 30,
    depthMax: 54,
  },
  {
    id: "central_slope_entry",
    kind: "tuna",
    anchor: [0, -60, -280],
    count: 12,
    depthMin: 42,
    depthMax: 78,
  },
]);

/** Add a local growth ladder after the established Bermuda habitat adapters. */
export function fitBermudaGrowthEcology(species, allSpecies) {
  const changedKinds = ["tuna", ...Object.keys(BERMUDA_GROWTH_RESIDENTS)];
  if (
    changedKinds.every(
      (kind) =>
        species.find((entry) => entry.kind === kind)?.bermudaGrowthRevision ===
        BERMUDA_GROWTH_REVISION,
    )
  )
    return species;
  const result = species.map((entry) => {
    if (entry.bermudaGrowthRevision === BERMUDA_GROWTH_REVISION) return entry;
    const homes = BERMUDA_GROWTH_RESIDENTS[entry.kind];
    if (homes) return addResidents(entry, homes);
    const additions = BERMUDA_GROWTH_SCHOOLS.filter(
      (school) => school.kind === entry.kind,
    );
    if (!additions.length) return entry;
    const schoolProfiles = [
      ...entry.schoolProfiles,
      ...additions.map(({ id, kind, ...school }) => ({
        ...school,
        fixedHabitat: true,
        nurseryResident: false,
        bermudaGrowthSchool: id,
      })),
    ];
    return freeze({
      ...entry,
      schoolProfiles,
      population: schoolProfiles.reduce(
        (total, school) => total + school.count,
        0,
      ),
      bermudaGrowthRevision: BERMUDA_GROWTH_REVISION,
    });
  });
  for (const kind of ["archelon", "ichthyosaur"]) {
    if (result.some((entry) => entry.kind === kind)) continue;
    const source = allSpecies.find((entry) => entry.kind === kind);
    if (!source) throw new Error(`Missing Bermuda growth species: ${kind}`);
    const configuration =
      kind === "ichthyosaur"
        ? {
            label: "亚成体切齿鱼龙",
            length: 8,
            depthMin: 70,
            depthMax: 320,
            nutrition: 46,
            growth: 0.2 + (8 / 6) ** 2 * 0.25,
            realSize: "本作8米亚成体重建；不是化石确定的生长阶段与精确体长。",
            habitatNote:
              "已灭绝；本作8米亚成体、百慕大复苏水层与主动追猎是幻想设定。",
            counter:
              "长到8米以上后可从侧翼接近，是通往大型远古生物的中层补给。",
          }
        : {
            habitatNote:
              "已灭绝，现实化石来自北美古海；本作百慕大复苏、慢游与非追猎行为为玩法设定。",
            counter: "长到4.5米以上后，沿浅滩外缘和中层上部寻找慢游的古巨龟。",
          };
    const homes = BERMUDA_GROWTH_RESIDENTS[kind];
    result.push(
      freeze({
        ...source,
        ...configuration,
        worldBounds: BERMUDA_WORLD,
        bermudaExpandedHabitat: true,
        bermudaHabitatRevision: "whole_map_20261121",
        edgeTerritory: null,
        spawnAnchors: homes,
        population: homes.length,
        residentRadius: 32,
        scatterPopulation: false,
        bermudaGrowthRevision: BERMUDA_GROWTH_REVISION,
      }),
    );
  }
  return Object.freeze(result);
}

function addResidents(entry, homes) {
  return freeze({
    ...entry,
    spawnAnchors: [...entry.spawnAnchors, ...homes],
    population: entry.population + homes.length,
    bermudaGrowthRevision: BERMUDA_GROWTH_REVISION,
  });
}

function freeze(value) {
  for (const child of Object.values(value))
    if (child && typeof child === "object") freeze(child);
  return Object.freeze(value);
}
