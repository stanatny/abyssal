const COMBAT_PHASES = new Set(["hunt", "windup", "attack", "recover"]);

function sitePosition(home) {
  const x = Array.isArray(home) ? home[0] : home?.x;
  const y = Array.isArray(home) ? home[1] : home?.y;
  const z = Array.isArray(home) ? home[2] : home?.z;
  return Number.isFinite(x) && Number.isFinite(z)
    ? Object.freeze({ x, y: Number.isFinite(y) ? y : 0, z })
    : null;
}

/** 仅保存本局实际交战过的据点；不把声纳、领地靠近或未交战的喷墨失明当作发现。 */
export function createLordMinimapMemory() {
  const known = new Map();
  let region;
  const markers = () => [...known.values()].map((record) => record.marker);
  return {
    update({ regionId, bosses = [], active = false }) {
      if (region !== regionId) {
        known.clear();
        region = regionId;
      }
      const present = new Set();
      for (const entry of bosses) {
        if (
          !entry.enabled ||
          !entry.state ||
          entry.id === undefined ||
          entry.id === null
        )
          continue;
        const { id, state } = entry;
        present.add(id);
        let record = known.get(id);
        // 场景复用实例池，但新局会替换战斗状态对象；同 id 也不能继承上一局发现。
        if (record && record.state !== state) {
          known.delete(id);
          record = null;
        }
        const triggered =
          !state.locked &&
          (COMBAT_PHASES.has(state.phase) ||
            state.attackCount > 0 ||
            state.validatedHits > 0 ||
            state.defeated);
        if (!record && active && triggered) {
          const position = sitePosition(entry.home);
          if (!position) continue;
          record = {
            state,
            marker: Object.freeze({
              id,
              kind: state.species.kind,
              label: state.species.label,
              position,
              defeated: Boolean(state.defeated),
            }),
          };
          known.set(id, record);
        }
        // 暂停或结算也同步已经发现的击败状态，不在非游玩画面揭示新据点。
        if (record && state.defeated && !record.marker.defeated)
          record.marker = Object.freeze({ ...record.marker, defeated: true });
      }
      for (const id of known.keys()) if (!present.has(id)) known.delete(id);
      return markers();
    },
    reset() {
      known.clear();
      region = undefined;
    },
    get markers() {
      return markers();
    },
  };
}
