import { bodyOffsets } from "./collision.js";
import { BERMUDA_TITAN_RULES } from "./bermuda_titan_rules.js";

const STEP = 4.5,
  STRIDE = 4096,
  MAX_SURFACE_NODES = 4096,
  MAX_SAMPLED_NODES = MAX_SURFACE_NODES * 4;
const key = (i, j) => i + j * STRIDE;
const clamp = (v) => Math.max(0, Math.min(1, v));
const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
const ESCAPE = BERMUDA_TITAN_RULES.escapeDuration;
const AFTERSHOCK = 2;
const TERMINAL_RISE = 64;
const travel = (elapsed) => {
  const t = elapsed / ESCAPE;
  return 98 * t + 120 * t * t + 405 * t * t * t;
};
const empty = () => ({
  cellSize: STEP,
  sampledNodes: 0,
  eligibleNodes: 0,
  patches: [],
  nodes: [],
  wetArea: 0,
  level: null,
  progress: 0,
  sources: 0,
});

/** A floor-connected front in world metres. Each landed stream opens a new inlet
 * into the same basin. Static rock blocks both propagation and surface triangles. */
export function createTitanLavaFlood(domain) {
  if (!domain?.contains || !domain?.floorAt) return null;
  const nodes = new Map(),
    frontier = [],
    sources = new Set();
  let eligibleNodes = 0,
    datum = null,
    previousSample = -Infinity,
    result = empty();
  // The north sill sets the final head for all inlet elevations. The late
  // pressure rise reaches it while the earlier water column stays swimmable.
  function rise(elapsed) {
    const t = clamp(elapsed / ESCAPE);
    const crest = Number.isFinite(domain.targetLevel)
      ? Math.max(85, domain.targetLevel + 12 - datum)
      : 150;
    const surge = clamp((t - 0.43) / 0.57);
    return 1.8 + 5 * t + 6 * t * t + (crest - 12.8) * surge * surge;
  }
  function sample(i, j) {
    const id = key(i, j);
    if (nodes.has(id)) return nodes.get(id);
    if (eligibleNodes >= MAX_SURFACE_NODES || nodes.size >= MAX_SAMPLED_NODES)
      return null;
    const x = i * STEP,
      z = j * STEP,
      floor = domain.floorAt(x, z),
      y = floor + 1;
    if (!Number.isFinite(floor) || !domain.contains({ x, y, z })) {
      nodes.set(id, null);
      return null;
    }
    let low = y,
      high = floor + 320;
    for (let step = 0; step < 9; step++) {
      const mid = (low + high) * 0.5;
      if (domain.contains({ x, y: mid, z })) low = mid;
      else high = mid;
    }
    const obstacle = domain.blocked?.({ x, y, z }, { x, y: low, z });
    const roof = Math.min(low, obstacle?.point?.y ?? low) - 0.3;
    if (roof < y) {
      nodes.set(id, null);
      return null;
    }
    const node = {
      i,
      j,
      id,
      x,
      z,
      floor,
      roof,
      arrival: Infinity,
      links: [],
      wet: 0,
      height: floor - 0.06,
      variation:
        Math.sin(x * 0.073 + Math.sin(z * 0.083)) * 0.52 +
        Math.sin(z * 0.16 - x * 0.045) * 0.29,
    };
    nodes.set(id, node);
    eligibleNodes++;
    return node;
  }
  function spillDistance(n) {
    if (n.spill !== undefined) return n.spill;
    const threshold = n.floor + 0.12 - datum;
    if (threshold <= rise(0)) return (n.spill = 0);
    if (threshold > rise(ESCAPE) + TERMINAL_RISE) return (n.spill = Infinity);
    let low = 0,
      high = ESCAPE + AFTERSHOCK;
    for (let i = 0; i < 12; i++) {
      const t = (low + high) * 0.5;
      if (
        rise(Math.min(t, ESCAPE)) +
          (TERMINAL_RISE * Math.max(0, t - ESCAPE)) / AFTERSHOCK <
        threshold
      )
        low = t;
      else high = t;
    }
    return (n.spill = travel(high));
  }
  function connect(a, d) {
    if (a.links[d] !== undefined) return a.links[d];
    const [di, dj] = directions[d],
      b = sample(a.i + di, a.j + dj);
    let open = b;
    if (b) {
      const x = (a.x + b.x) * 0.5,
        z = (a.z + b.z) * 0.5,
        mid = { x, y: domain.floorAt(x, z) + 1.2, z };
      if (
        !domain.contains(mid) ||
        domain.blocked?.({ x: a.x, y: a.floor + 1.2, z: a.z }, mid) ||
        domain.blocked?.(mid, { x: b.x, y: b.floor + 1.2, z: b.z })
      )
        open = null;
      b.links[(d + 2) % 4] = open ? a : null;
    }
    a.links[d] = open;
    return open;
  }
  // Bounded binary heap ordered by front distance; neighbouring sources share
  // edges and improve an existing arrival without duplicating wet surfaces.
  function enqueue(n, at) {
    if (at >= n.arrival) return;
    n.arrival = at;
    const entry = { n, at };
    let i = frontier.length;
    frontier.push(entry);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (frontier[p].at <= at) break;
      frontier[i] = frontier[p];
      i = p;
    }
    frontier[i] = entry;
  }
  function take() {
    const first = frontier[0],
      end = frontier.pop();
    if (frontier.length) {
      let i = 0;
      while (i * 2 + 1 < frontier.length) {
        let j = i * 2 + 1;
        if (j + 1 < frontier.length && frontier[j + 1].at < frontier[j].at) j++;
        if (frontier[j].at >= end.at) break;
        frontier[i] = frontier[j];
        i = j;
      }
      frontier[i] = end;
    }
    return first;
  }
  function land(site, elapsed) {
    const p = site?.impact;
    if (!p || sources.has(site.id)) return;
    let placed = false;
    const i = Math.floor(p.x / STEP),
      j = Math.floor(p.z / STEP);
    for (const [di, dj] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const n = sample(i + di, j + dj);
      if (!n) continue;
      const target = { x: n.x, y: n.floor + 1.2, z: n.z };
      if (
        domain.blocked?.(
          { x: p.x, y: domain.floorAt(p.x, p.z) + 1.2, z: p.z },
          target,
        )
      )
        continue;
      datum ??= domain.floorAt(p.x, p.z);
      placed = true;
      enqueue(
        n,
        travel(elapsed) + Math.hypot(n.x - p.x, n.z - p.z) - STEP * 0.9,
      );
    }
    if (placed) {
      sources.add(site.id);
      previousSample = -Infinity;
    }
  }
  function step(elapsed, terminal = 0) {
    if (datum === null) return result;
    const now = elapsed + terminal * AFTERSHOCK;
    if (
      now === previousSample ||
      (now - previousSample < 0.15 && terminal !== 1 && now !== ESCAPE)
    )
      return result;
    previousSample = now;
    const reach = travel(now),
      level = datum + rise(elapsed) + terminal * TERMINAL_RISE;
    while (frontier.length && frontier[0].at <= reach + STEP * 2) {
      const { n, at } = take();
      if (n.arrival !== at) continue;
      for (let d = 0; d < 4; d++) {
        const b = connect(n, d);
        if (!b) continue;
        const slope = Math.max(0, b.floor - n.floor);
        // The front cannot cross a high sill while the head is below it.
        const crossing =
          Math.max(at + slope * 1.8, spillDistance(n), spillDistance(b)) +
          STEP * (1 + 0.14 * (n.variation + b.variation));
        enqueue(b, crossing);
      }
    }
    const active = [];
    for (const n of nodes.values()) {
      if (!n || !Number.isFinite(n.arrival)) continue;
      const depth = Math.min(level - n.floor, n.roof - n.floor);
      n.wet = clamp((reach - n.arrival + STEP * 0.25) / (STEP * 1.35));
      n.height = n.floor - 0.06 + Math.max(0, depth) * n.wet;
      if (depth <= 0.12) n.wet = 0;
      n.slot = active.length;
      active.push({
        x: n.x,
        z: n.z,
        floor: n.floor,
        roof: n.roof,
        height: n.height,
        wet: n.wet,
        variation: n.variation,
      });
    }
    const patches = [];
    let wetArea = 0;
    for (const a of nodes.values()) {
      if (!a || !Number.isFinite(a.arrival)) continue;
      const b = a.links[0],
        c = a.links[1],
        d = b?.links[1];
      if (
        !b ||
        !c ||
        !d ||
        c.links[0] !== d ||
        ![b, c, d].every((n) => Number.isFinite(n.arrival)) ||
        ![a, b, c, d].some((n) => n.wet > 0)
      )
        continue;
      patches.push([a.slot, c.slot, b.slot], [b.slot, c.slot, d.slot]);
      wetArea += (STEP * STEP * (a.wet + b.wet * 2 + c.wet * 2 + d.wet)) / 6;
    }
    result = {
      cellSize: STEP,
      sampledNodes: nodes.size,
      eligibleNodes,
      nodes: active,
      patches,
      wetArea,
      level,
      progress: clamp(elapsed / BERMUDA_TITAN_RULES.escapeDuration),
      sources: sources.size,
    };
    return result;
  }
  function depthAt(point) {
    const i = Math.floor(point.x / STEP),
      j = Math.floor(point.z / STEP),
      a = nodes.get(key(i, j));
    const b = a?.links[0],
      c = a?.links[1],
      d = b?.links[1];
    if (
      !a ||
      !b ||
      !c ||
      !d ||
      c.links[0] !== d ||
      !Number.isFinite(a.arrival) ||
      !Number.isFinite(b.arrival) ||
      !Number.isFinite(c.arrival) ||
      !Number.isFinite(d.arrival)
    )
      return null;
    const u = point.x / STEP - i,
      v = point.z / STEP - j,
      tri = u + v <= 1 ? [a, b, c] : [d, c, b];
    const first = u + v <= 1 ? u : 1 - u,
      second = u + v <= 1 ? v : 1 - v;
    const interpolate = (field) =>
      tri[0][field] * (1 - first - second) +
      tri[1][field] * first +
      tri[2][field] * second;
    if (interpolate("wet") <= 0.12 || !domain.contains(point)) return null;
    return interpolate("height") - point.y;
  }
  function contact(before, position, body) {
    if (!result.wetArea) return false;
    const radius = body.radius ?? Math.max(0.65, (body.length || 0) * 0.13);
    const old = bodyOffsets({
      ...body,
      radius,
      forward: body.previousForward || body.forward,
    });
    const offsets = bodyOffsets({ ...body, radius });
    const distance = Math.hypot(
      position.x - before.x,
      position.y - before.y,
      position.z - before.z,
    );
    const count = Math.max(1, Math.min(40, Math.ceil(distance / (STEP * 0.5))));
    return offsets.some((b, index) => {
      const a = old[index] || b;
      for (let k = 0; k <= count; k++) {
        const t = k / count,
          s = 1 - t;
        const depth = depthAt({
          x: (before.x + a.x) * s + (position.x + b.x) * t,
          y: (before.y + a.y) * s + (position.y + b.y) * t,
          z: (before.z + a.z) * s + (position.z + b.z) * t,
        });
        if (depth !== null && depth > -radius) return true;
      }
      return false;
    });
  }
  function reset() {
    nodes.clear();
    eligibleNodes = 0;
    frontier.length = 0;
    sources.clear();
    datum = null;
    previousSample = -Infinity;
    result = empty();
  }
  return {
    land,
    step,
    contact,
    depthAt,
    reset,
    get snapshot() {
      return result;
    },
  };
}
