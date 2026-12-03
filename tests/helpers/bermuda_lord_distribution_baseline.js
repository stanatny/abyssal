// 只撤销本轮交通隔离的八个既有槽位与版本标记，保留历史生态摘要的独立意义。
const priorHomes = {
  sperm_whale: {
    0: [-380, -83, -480],
    1: [-190, -93, -520],
    3: [190, -480, -1150],
    4: [120, -500, -1600],
  },
  pliosaur: { 1: [200, -435, -1160] },
  megalodon: { 0: [180, -525, -1080] },
  livyatan: { 2: [180, -470, -1200] },
  ichthyotitan: { 2: [215, -470, -1125] },
};

export function restoreBermudaLordDistributionBaseline(roster) {
  return roster.map((source) => {
    const homes = priorHomes[source.kind];
    if (!homes) return source;
    const copy = {
      ...source,
      spawnAnchors: source.spawnAnchors.slice(),
      bermudaLordSiteRevision: "east_mayan_20261122",
    };
    for (const [index, home] of Object.entries(homes))
      copy.spawnAnchors[index] = home.slice();
    return copy;
  });
}
