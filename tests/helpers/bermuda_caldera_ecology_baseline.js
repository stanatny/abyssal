// Reconstruct only the four homes changed by the caldera and its explicit new west boundary
// before comparing an earlier release's full roster SHA. Unexpected coordinates remain visible.
const homes = {
  megalodon: [
    7,
    [-167.37710665932937, -429.6, -1458.6731294796218],
    [-6, 0, 0],
  ],
  sperm_whale: [
    9,
    [-341.33433730337885, -517, -1616.2433383773575],
    [-6, 16, 0],
  ],
  mosasaur: [3, [-398.8476577403979, -435, -1663.4062808613949], [0, 4, -6]],
};
export function beforeBermudaCaldera(roster) {
  return roster.map((source) => {
    const copy = { ...source };
    if (source.worldBounds?.minX === -640)
      copy.worldBounds = { ...source.worldBounds, minX: -500 };
    if (source.schoolProfiles)
      copy.schoolProfiles = source.schoolProfiles.map((p) =>
        p.bermudaDensitySchool === "southern_west_approach" &&
        p.anchor[0] === -240 &&
        p.anchor[1] === -372 &&
        p.anchor[2] === -1580
          ? {
              ...p,
              anchor: [-240, -380, -1580],
              depthMin: p.depthMin + 8,
              depthMax: p.depthMax + 8,
            }
          : p,
      );
    const move = homes[source.kind];
    if (move) {
      const [i, old, delta] = move,
        actual = source.spawnAnchors?.[i];
      if (actual && old.every((v, k) => actual[k] === v + delta[k])) {
        copy.spawnAnchors = source.spawnAnchors.slice();
        copy.spawnAnchors[i] = old.slice();
      }
    }
    return copy;
  });
}
