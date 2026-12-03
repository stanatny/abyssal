/** 领地按真实三维形状触发；西崖长哨区不再用宽球体覆盖交通与邻居。 */
export function lordTerritoryContains(entry, position) {
  const dx = position.x - entry.home.x,
    dy = position.y - entry.home.y,
    dz = position.z - entry.home.z,
    axes = entry.state.species.territoryAxes;
  return axes
    ? Math.hypot(dx / axes[0], dy / axes[1], dz / axes[2]) < 1
    : Math.hypot(dx, dy, dz) < entry.radius;
}
