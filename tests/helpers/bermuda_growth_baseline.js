import assert from "node:assert/strict";

// Only the appended 2026-12-06 growth habitats are removed. All earlier slots,
// traits, nursery data, cave meals and source order still enter historical SHAs.
const priorResidents = { octopus: 18, tiger_shark: 10, shark: 8 };
const addedKinds = new Set(["archelon", "ichthyosaur"]);
export function restoreBermudaGrowthBaseline(roster) {
  return roster
    .filter(
      (source) =>
        !(
          source.bermudaGrowthRevision === "transition_20261206" &&
          addedKinds.has(source.kind)
        ),
    )
    .map((source) => {
      if (source.bermudaGrowthRevision !== "transition_20261206") return source;
      const copy = { ...source };
      delete copy.bermudaGrowthRevision;
      if (source.kind === "tuna") {
        assert.equal(source.schoolProfiles.length, 33);
        copy.schoolProfiles = source.schoolProfiles.slice(0, 31);
        copy.population = copy.schoolProfiles.reduce(
          (total, profile) => total + profile.count,
          0,
        );
        assert.equal(copy.population, 344);
      } else {
        const population = priorResidents[source.kind];
        assert.ok(population, "Only approved growth records can be normalized");
        copy.spawnAnchors = source.spawnAnchors.slice(0, population);
        copy.population = population;
      }
      return freeze(copy);
    });
}

function freeze(value) {
  for (const child of Object.values(value))
    if (child && typeof child === "object") freeze(child);
  return Object.freeze(value);
}
