import {
  nearestWorldBoundary,
  BOUNDARY_NOTICE_DISTANCE,
} from "./world_boundary.js";
import { t, tr, setMarkup, message } from "./i18n.js";
import { WORLD } from "./world_config.js";
import { isNursery } from "./nursery_rules.js";
import {
  getMinimapState,
  projectMinimapPosition,
  projectMinimapRadius,
  lordMinimapMarker,
} from "./minimap_rules.js";
import { createLordMinimapMemory } from "./lord_minimap_memory.js";
import { getRareClueDirection } from "./regional_rare_discovery.js";
import { getSwimmingAttitude } from "./steering_rules.js";
import { rareMarkerPalette } from "./regional_rare_palette.js";
import { atlantisKeyNavigation } from "./atlantis_key_guidance.js";
import {
  europaRescueNavigationPresentation,
  europaRescueMarkerPath,
} from "./europa_rescue_navigation.js";
import "./minimap.css";

let nextMapId = 0;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

// 风门没有固定解谜顺序。在当前石盘附近保留当地提示，远处先找已解锁的石盘。
function nextWaypoint(waypoints, position) {
  let next,
    bestRank = Infinity,
    bestDistance = Infinity;
  for (const w of waypoints) {
    if (w.open) continue;
    if (!w.windGate) return w;
    const d = Math.hypot(w.x - position.x, w.y - position.y, w.z - position.z);
    const rank = w.nearby ? 0 : w.ready ? 1 : 2;
    if (rank < bestRank || (rank === bestRank && d < bestDistance)) {
      next = w;
      bestRank = rank;
      bestDistance = d;
    }
  }
  return next;
}

function waypointDepth(next, position, world) {
  const dy = next.y - position.y;
  // 开启的岩台仍需向下穿过，不能让玩家在洞内逆向回游。
  if (next.passage && dy >= -3) return tr`${next.name} · 继续下潜`;
  const gap = Math.round(Math.abs(dy) * world.displayDepthScale);
  return Math.abs(dy) <= 3
    ? tr`${next.name} · 同层`
    : dy > 0
      ? tr`${next.name} ↑ ${gap}m`
      : tr`${next.name} ↓ ${gap}m`;
}

/**
 * 创建固定北向的海域雷达，主循环负责更新，不创建计时器或独立动画循环。
 * @param {HTMLElement} container 容器；外部HUD负责位置及宽度。
 * @returns {object} update、reset、dispose接口和最近一次方位快照。
 */
export function createMinimap(container) {
  const mapId = tr`minimap-depth-${nextMapId++}`;
  const rareGradientId = `${mapId}-rare`;
  const northWest = projectMinimapPosition({ x: WORLD.minX, z: WORLD.minZ });
  const southEast = projectMinimapPosition({ x: WORLD.maxX, z: WORLD.maxZ });
  const width = southEast.x - northWest.x;
  const height = southEast.y - northWest.y;
  let snapshot = null;
  let disposed = false;
  const dots = new Map();
  const lordMemory = createLordMinimapMemory();
  const lordMarkers = new Map();
  let previousRareArea = null;
  let previousRareWorld = null;
  let previousRiverPaths = null;
  let previousCurrentRoutes = null;
  let previousContourWorld = null;
  let previousContourDepth = null;
  let rescueMarkers = false;
  let seedMemoryState = null,
    seedSitesDiscovered = false;
  container.classList.add("minimap");
  container.setAttribute("role", "img");
  container.setAttribute(
    "aria-label",
    t("海域雷达，北向固定，下方为浅海，菱形为出生点"),
  );
  setMarkup(
    container,
    tr`<svg class="minimap-chart" viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="${mapId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e172c"/><stop offset="0.66" stop-color="#123e50"/><stop offset="1" stop-color="#246861"/></linearGradient>
    <linearGradient id="${rareGradientId}" x1="0" y1="0" x2="1" y2="1">${rareMarkerPalette()
      .map((color, i) => `<stop offset="${i / 4}" stop-color="${color}"/>`)
      .join("")}</linearGradient></defs>
    <circle class="minimap-frame" cx="50" cy="50" r="48"/>
    <rect class="minimap-basin" x="${northWest.x}" y="${northWest.y}" width="${width}" height="${height}" rx="5" fill="url(#${mapId})"/>
    <path class="minimap-terrain" fill="#071c2f" fill-opacity=".65" stroke="#a8d0ca" stroke-opacity=".6" stroke-width=".75"/>
    <g class="minimap-contours">
      ${[-850, -500, -200, 0]
        .map((z) => {
          const p = projectMinimapPosition({ x: 0, z });
          return tr`<path d="M ${northWest.x} ${p.y - 2} Q 50 ${p.y + 5} ${southEast.x} ${p.y - 2}"/>`;
        })
        .join("")}
      <path d="M 50 ${northWest.y + 2} L 50 ${southEast.y - 2}" class="minimap-meridian"/>
    </g>
    <text class="minimap-north" x="16" y="19">N ↑</text>
    <text class="minimap-zone" x="15" y="37">深</text>
    <text class="minimap-zone" x="77" y="81">浅</text>
    <path class="minimap-rescue-route"/><path class="minimap-home-route"/><path class="minimap-boundary"/>
    <g class="minimap-rivers"></g><g class="minimap-currents"></g>
    <circle class="minimap-rare-area" visibility="hidden"/>
    <g class="minimap-waypoints"></g><g class="minimap-seed-beds"></g><g class="minimap-contacts"></g><g class="minimap-lords"></g><g class="minimap-stalker" visibility="hidden"><circle r="4.3"/><path d="M0-2.8L2.8 0L0 2.8L-2.8 0Z"/><title/></g>
    <path class="minimap-key-marker" visibility="hidden" d="M -2 -3 a 2 2 0 1 0 0 4 a 2 2 0 1 0 0 -4 M -.6 .5 L 3.4 4.5 M 2 3.1 L 3.5 1.6 M 3.3 4.4 L 4.8 2.9"/>
    <path class="minimap-home" d="M 0 -2.7 L 2.7 0 L 0 2.7 L -2.7 0 Z"/>
    <g class="minimap-player"><circle r="4.8"/><path d="M 0 -4.5 L 3 3.5 L 0 2 L -3 3.5 Z"/></g>
    <g class="minimap-attitude">
      <path class="minimap-pitch-scale" d="M 86 33 V 65 M 83 33 H 89 M 84 41 H 88 M 82 49 H 90 M 84 57 H 88 M 83 65 H 89"/>
      <text class="minimap-pitch-axis" x="86" y="29">仰</text>
      <path class="minimap-pitch-marker" d="M -6 -2.1 L -1 0 L -6 2.1 Z"/>
    </g>
  </svg><span class="minimap-rare-hint" hidden></span><span class="minimap-pitch-label" aria-hidden="true"></span><div class="minimap-caption"><span class="minimap-home-label"></span><span class="minimap-depth-label"></span></div>`,
  );
  const rareRange = container.querySelector(".minimap-rare-area");
  const keyMarker = container.querySelector(".minimap-key-marker");
  const keyHint = document.createElement("div");
  keyHint.className = "minimap-key-guidance";
  keyHint.hidden = true;
  const keyLines = Array.from({ length: 4 }, () =>
    document.createElement("span"),
  );
  keyHint.append(...keyLines);
  container.append(keyHint);
  const rescueLegend = document.createElement("div");
  rescueLegend.className = "minimap-rescue-legend";
  rescueLegend.hidden = true;
  container.append(rescueLegend);
  container.style.setProperty("--rare-map-spectrum", `url(#${rareGradientId})`);
  const rareHint = container.querySelector(".minimap-rare-hint");
  const boundary = container.querySelector(".minimap-boundary");
  const route = container.querySelector(".minimap-home-route");
  const playerMarker = container.querySelector(".minimap-player");
  const homeMarker = container.querySelector(".minimap-home");
  const contactLayer = container.querySelector(".minimap-contacts");
  const lordLayer = container.querySelector(".minimap-lords");
  const stalkerMarker = container.querySelector(".minimap-stalker");
  const stalkerHint = document.createElement("span");
  stalkerHint.className = "minimap-stalker-hint";
  stalkerHint.hidden = true;
  container.append(stalkerHint);
  const seedLayer = container.querySelector(".minimap-seed-beds");
  const seedSites = [0, 1].map((index) => {
    const group = document.createElementNS(SVG_NAMESPACE, "g");
    group.setAttribute("class", "minimap-seed-site");
    const offset = index ? 5 : -5;
    const link = document.createElementNS(SVG_NAMESPACE, "path");
    link.setAttribute("d", `M0 0H${offset * 0.36}`);
    const ring = document.createElementNS(SVG_NAMESPACE, "circle");
    ring.setAttribute("cx", String(offset));
    ring.setAttribute("r", "3.2");
    const label = document.createElementNS(SVG_NAMESPACE, "text");
    label.setAttribute("x", String(offset));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("y", "1.5");
    const title = document.createElementNS(SVG_NAMESPACE, "title");
    group.append(ring, label, title, link);
    seedLayer.append(group);
    return { group, label, title, index };
  });
  const homeLabel = container.querySelector(".minimap-home-label");
  const depthLabel = container.querySelector(".minimap-depth-label");
  const pitchMarker = container.querySelector(".minimap-pitch-marker");
  const pitchLabel = container.querySelector(".minimap-pitch-label");

  function reset() {
    stalkerMarker.setAttribute("visibility", "hidden");
    stalkerHint.hidden = true;
    stalkerHint.textContent = "";
    delete container.dataset.stalkerKnown;
    delete container.dataset.stalkerLive;
    seedMemoryState = null;
    seedSitesDiscovered = false;
    seedLayer.setAttribute("visibility", "hidden");
    delete container.dataset.seedPlanted;
    lordMemory.reset();
    lordMarkers.clear();
    lordLayer.replaceChildren();
    container.dataset.discoveredLords = "0";
    container.dataset.defeatedLords = "0";
    keyHint.hidden = true;
    rescueLegend.hidden = true;
    delete container.dataset.rescueNavigation;
    container.querySelector(".minimap-rescue-route").setAttribute("d", "");
    keyMarker.setAttribute("visibility", "hidden");
    snapshot = null;
    previousRareArea = previousRareWorld = null;
    rareRange.setAttribute("visibility", "hidden");
    rareHint.hidden = true;
    rareHint.textContent = "";
    delete container.dataset.rareNearby;
    delete container.dataset.rarePhase;
    previousContourWorld = null;
    previousContourDepth = null;
    container.querySelector(".minimap-terrain").setAttribute("d", "");
    boundary.setAttribute("d", "");
    delete container.dataset.boundary;
    dots.clear();
    contactLayer.replaceChildren();
    container.dataset.sonarActive = "false";
    container.dataset.contacts = "0";
    for (const key of [
      "routeCaption",
      "heading",
      "homeBearing",
      "homeRelativeBearing",
      "ascent",
      "homeElevation",
      "pitch",
      "attitude",
    ])
      delete container.dataset[key];
    playerMarker.setAttribute("visibility", "hidden");
    homeMarker.setAttribute("visibility", "hidden");
    homeMarker.classList.remove("is-dropped-seed");
    route.setAttribute("d", "");
    container.setAttribute(
      "aria-label",
      t("海域雷达，北向固定，下方为浅海，菱形为出生点"),
    );
    homeLabel.textContent = t("浅滩出生点 ◇");
    depthLabel.textContent = t("北向固定");
    pitchMarker.setAttribute("transform", "translate(86 49)");
    pitchLabel.textContent = t("平游 0°");
  }

  reset();
  return {
    update({
      position,
      forward,
      spawn,
      contacts = [],
      sonarActive = false,
      world = WORLD,
      waypoints = [],
      riverPaths = null,
      currentRoutes = null,
      currentOpacity = 0,
      rareArea = null,
      rescueNavigation = null,
      seedRun = null,
      lordEncounters,
      lordRegionId,
      discoverLords = false,
      stalkerObservation = null,
    }) {
      if (disposed) return null;
      const knownLords =
        lordEncounters === undefined
          ? lordMemory.markers
          : lordMemory.update({
              bosses: lordEncounters,
              regionId: lordRegionId,
              active: discoverLords,
            });
      const rescueGuide = europaRescueNavigationPresentation(rescueNavigation, {
        position,
        forward,
        world,
        fallbackHeading: snapshot?.heading || 0,
      });
      container.dataset.rescueNavigation = String(!!rescueGuide);
      rescueLegend.hidden = !rescueGuide;
      if (rescueGuide)
        rescueLegend.textContent = t("● 会合 · ✚ 维修 · ▰ 救生舱 · ◆ 撤离站");
      const rescueRoute =
        rescueGuide && Array.isArray(rescueNavigation.route)
          ? rescueNavigation.route
          : [];
      container.querySelector(".minimap-rescue-route").setAttribute(
        "d",
        rescueRoute
          .map((value, i) => {
            const point = Array.isArray(value)
              ? { x: value[0], z: value[2] }
              : value;
            const p = projectMinimapPosition(point, world);
            return `${i ? "L" : "M"} ${p.x} ${p.y}`;
          })
          .join(" "),
      );
      const keyEntry = waypoints.find((w) => w.key && !w.open);
      keyHint.hidden = !keyEntry;
      keyMarker.setAttribute("visibility", keyEntry ? "visible" : "hidden");
      let keyDepth;
      if (keyEntry) {
        const point = projectMinimapPosition(keyEntry, world);
        keyMarker.setAttribute("transform", `translate(${point.x} ${point.y})`);
        const guidance = atlantisKeyNavigation(
          keyEntry,
          position,
          world.displayDepthScale,
        );
        keyDepth = t(guidance.vertical);
        [
          keyEntry.name,
          keyEntry.entry,
          guidance.horizontal,
          guidance.vertical,
        ].forEach((line, i) => {
          const text = t(line);
          if (keyLines[i].textContent !== text) keyLines[i].textContent = text;
        });
      }
      if (previousRareArea !== rareArea || previousRareWorld !== world) {
        previousRareArea = rareArea;
        previousRareWorld = world;
        rareRange.setAttribute("visibility", rareArea ? "visible" : "hidden");
        rareHint.hidden = !rareArea;
        container.dataset.rareNearby = String(rareArea?.phase === "nearby");
        if (rareArea) {
          const center = projectMinimapPosition(rareArea, world);
          rareRange.setAttribute("cx", String(center.x));
          rareRange.setAttribute("cy", String(center.y));
          rareRange.setAttribute(
            "r",
            String(projectMinimapRadius(rareArea.radius, world)),
          );
        }
      }
      const currentLayer = container.querySelector(".minimap-currents");
      currentLayer.setAttribute("opacity", String(currentOpacity));
      if (previousCurrentRoutes !== currentRoutes) {
        previousCurrentRoutes = currentRoutes;
        currentLayer.replaceChildren();
        currentLayer.dataset.layered = String(
          new Set((currentRoutes || []).map((route) => route.points[0].y))
            .size > 1,
        );
        for (const route of currentRoutes || []) {
          const lane = document.createElementNS(SVG_NAMESPACE, "g");
          lane.dataset.depthY = String(route.points[0].y);
          currentLayer.append(lane);
          const points = route.points.map((p) =>
            projectMinimapPosition(p, world),
          );
          const line = document.createElementNS(SVG_NAMESPACE, "path");
          line.setAttribute(
            "d",
            points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" "),
          );
          line.setAttribute("fill", "none");
          line.setAttribute("stroke", route.inbound ? "#a2e6be" : "#82dce9");
          line.setAttribute("stroke-width", "1");
          line.setAttribute("stroke-dasharray", "2 1");
          lane.append(line);
          for (const i of [15, 55, 95]) {
            const a = points[i],
              b = points[i + 1],
              angle = Math.atan2(b.y - a.y, b.x - a.x);
            const arrow = document.createElementNS(SVG_NAMESPACE, "path");
            arrow.setAttribute("d", "M -2 -1.5 L 0 0 L -2 1.5");
            arrow.setAttribute(
              "transform",
              `translate(${a.x} ${a.y}) rotate(${(angle * 180) / Math.PI})`,
            );
            arrow.setAttribute("stroke", route.inbound ? "#a2e6be" : "#82dce9");
            arrow.setAttribute("fill", "none");
            arrow.setAttribute("stroke-width", ".7");
            lane.append(arrow);
          }
        }
      }
      for (const lane of currentLayer.children) {
        const gap = Math.abs(position.y - Number(lane.dataset.depthY));
        lane.setAttribute(
          "opacity",
          String(
            currentLayer.dataset.layered !== "true" || gap < 55 ? 1 : 0.22,
          ),
        );
      }
      if (previousRiverPaths !== riverPaths) {
        previousRiverPaths = riverPaths;
        const layer = container.querySelector(".minimap-rivers");
        layer.replaceChildren();
        for (const points of riverPaths || []) {
          const line = document.createElementNS(SVG_NAMESPACE, "path");
          line.setAttribute(
            "d",
            points
              .map(([x, z], i) => {
                const p = projectMinimapPosition({ x, z }, world);
                return `${i ? "L" : "M"} ${p.x} ${p.y}`;
              })
              .join(" "),
          );
          line.setAttribute("fill", "none");
          line.setAttribute("stroke", "#8bab75");
          line.setAttribute("stroke-width", "9");
          line.setAttribute("stroke-linecap", "round");
          line.setAttribute("opacity", ".35");
          layer.append(line);
        }
      }
      const nw = projectMinimapPosition(
          { x: world.minX, z: world.minZ },
          world,
        ),
        se = projectMinimapPosition({ x: world.maxX, z: world.maxZ }, world);
      const basin = container.querySelector(".minimap-basin");
      const contourDepth = Math.round(position.y / 15) * 15;
      if (
        previousContourWorld !== world ||
        previousContourDepth !== contourDepth
      ) {
        previousContourWorld = world;
        previousContourDepth = contourDepth;
        const points = world.terrainContour?.(contourDepth);
        container.querySelector(".minimap-terrain").setAttribute(
          "d",
          points
            ? points
                .map(([x, z], i) => {
                  const p = projectMinimapPosition({ x, z }, world);
                  return `${i ? "L" : "M"} ${p.x} ${p.y}`;
                })
                .join(" ") + " Z"
            : "",
        );
      }
      for (const [k, v] of Object.entries({
        x: nw.x,
        y: nw.y,
        width: se.x - nw.x,
        height: se.y - nw.y,
      }))
        basin.setAttribute(k, String(v));
      container.querySelector(".minimap-contours").style.opacity =
        waypoints.length || riverPaths ? "0" : "1";
      const waypointLayer = container.querySelector(".minimap-waypoints");
      const mapWaypoints = rescueGuide
        ? rescueNavigation.markers || []
        : waypoints;
      if (rescueMarkers !== !!rescueGuide) {
        waypointLayer.replaceChildren();
        rescueMarkers = !!rescueGuide;
      }
      while (waypointLayer.children.length < mapWaypoints.length) {
        const dot = document.createElementNS(
          SVG_NAMESPACE,
          rescueGuide ? "path" : "circle",
        );
        waypointLayer.append(dot);
      }
      while (waypointLayer.children.length > mapWaypoints.length)
        waypointLayer.lastChild.remove();
      mapWaypoints.forEach((entry, i) => {
        const raw = entry.position || entry,
          w = Array.isArray(raw) ? { x: raw[0], y: raw[1], z: raw[2] } : raw,
          p = projectMinimapPosition(w, world),
          dot = waypointLayer.children[i];
        if (rescueGuide) {
          dot.setAttribute("d", europaRescueMarkerPath(entry.role));
          dot.setAttribute("transform", `translate(${p.x} ${p.y})`);
          dot.setAttribute(
            "class",
            `minimap-rescue-marker is-${entry.role || "rally"}`,
          );
          dot.setAttribute("aria-label", t(entry.name || "撤离航路下一站"));
          dot.setAttribute("opacity", entry.open ? ".45" : ".95");
          return;
        }
        dot.setAttribute("cx", String(p.x));
        dot.setAttribute("cy", String(p.y));
        dot.setAttribute("r", "3");
        dot.setAttribute("visibility", w.key ? "hidden" : "visible");
        dot.setAttribute(
          "fill",
          w.final ? "#edc876" : w.open ? "#73cfb4" : "#bb98d9",
        );
        dot.setAttribute(
          "opacity",
          Math.abs(w.y - position.y) < 500 ? ".9" : ".25",
        );
      });
      const nursery = isNursery(position);
      const nurseryLabel =
        world.surfaceMode === "aether"
          ? "莲池育幼湾"
          : world.surfaceMode === "ice"
            ? "冰穹育幼湾"
            : "安全浅滩";
      container.querySelectorAll(".minimap-zone")[1].textContent = t(
        world.surfaceMode === "aether"
          ? "莲池"
          : world.surfaceMode === "ice"
            ? "冰穹"
            : "浅",
      );
      const travelling = seedRun?.state?.phase === "travel" && !rescueGuide;
      snapshot = getMinimapState({
        position,
        forward,
        spawn: rescueGuide ? rescueGuide.target : seedRun?.target || spawn,
        fallbackHeading: snapshot?.heading,
        world,
      });
      // 泥床标记固定在真实目的地；完成后保留对勾，不随朝向旋转或连出穿岛路线。
      const seedState = seedRun?.state;
      if (seedMemoryState !== seedState) {
        seedMemoryState = seedState;
        seedSitesDiscovered = false;
      }
      if (
        seedState &&
        (seedState.phase === "plant" ||
          seedState.phase === "complete" ||
          seedState.planted > 0)
      )
        seedSitesDiscovered = true;
      const seedSitesKnown = !rescueGuide && seedSitesDiscovered;
      seedLayer.setAttribute(
        "visibility",
        seedSitesKnown ? "visible" : "hidden",
      );
      container.dataset.seedPlanted = seedState
        ? String(seedState.planted)
        : "";
      if (seedSitesKnown)
        for (const site of seedSites) {
          const bed = seedState.beds[site.index];
          const point = projectMinimapPosition(bed, world);
          const planted = site.index < seedState.planted;
          const active = !planted && site.index === seedState.planted;
          site.group.setAttribute(
            "transform",
            `translate(${point.x} ${point.y})`,
          );
          site.group.dataset.status = planted
            ? "complete"
            : active
              ? "active"
              : "pending";
          site.label.textContent = planted ? "✓" : String(site.index + 1);
          site.title.textContent = t(
            planted ? "泥床 {0} · 已播种" : "泥床 {0} · 待播种",
            [site.index + 1],
          );
        }
      const seekingLeafPlug =
        seedRun?.state?.phase === "plant" && !seedRun.state.plugCleared;
      const recoveringSeed =
        seedRun?.state?.phase === "dropped" && !rescueGuide;
      if (seedRun?.target) {
        const destination = recoveringSeed
          ? "掉落种子"
          : seekingLeafPlug
            ? "积叶"
            : travelling
              ? "播种河湾"
              : seedRun.state.phase === "plant"
                ? seedRun.state.planted === 1
                  ? "终点泥床"
                  : "播种泥床"
                : "落果岸";
        snapshot.homeLabel = tr`${destination} · ${snapshot.horizontalDistance}m`;
      }
      const next = nextWaypoint(waypoints, position);
      const named = next?.passage || next?.windGate || next?.homeward;
      const bendHint = !rescueGuide && seedRun?.bendHint?.(position);
      container.dataset.routeCaption = bendHint
        ? "bend"
        : named && !nursery && !rescueGuide
          ? "site"
          : "";
      if (bendHint) snapshot.depthLabel = t(bendHint);
      else if (!nursery && named)
        snapshot.depthLabel = waypointDepth(next, position, world);
      else if (!nursery && next?.key) snapshot.depthLabel = keyDepth;
      if (rescueGuide) {
        snapshot.homeLabel = rescueGuide.horizontalLabel;
        snapshot.depthLabel = rescueGuide.vertical;
        snapshot.rescueNavigation = true;
      }
      container.querySelectorAll(".minimap-zone")[0].textContent = t(
        world.surfaceMode === "aether" ? "仙山" : "深",
      );
      snapshot.attitude = getSwimmingAttitude(forward);
      if (rareArea) {
        const clue = getRareClueDirection(rareArea, position, snapshot.heading);
        rareHint.textContent =
          rareArea.phase === "discovered"
            ? t("发现珍兽海域")
            : [
                t(rareArea.phase === "nearby" ? "附近有珍兽" : "珍兽线索"),
                clue.arrow,
                t(clue.elevation),
              ]
                .filter(Boolean)
                .join(" ");
      } else rareHint.textContent = "";
      container.dataset.rarePhase = rareArea?.phase || "";
      container.dataset.pitch = String(snapshot.attitude.degrees);
      container.dataset.attitude = snapshot.attitude.direction;
      pitchMarker.setAttribute(
        "transform",
        tr`translate(86 ${49 - snapshot.attitude.fraction * 16})`,
      );
      pitchLabel.textContent = t(snapshot.attitude.label);
      const { player, home, heading, bearing, relativeBearing } = snapshot;
      container.dataset.heading = degrees(heading);
      container.dataset.homeBearing = bearing === null ? "" : degrees(bearing);
      container.dataset.homeRelativeBearing =
        relativeBearing === null ? "" : degrees(relativeBearing);
      container.dataset.ascent =
        snapshot.ascent === null ? "" : String(snapshot.ascent);
      container.dataset.homeElevation = snapshot.elevation ?? "";
      container.dataset.sonarActive = String(Boolean(sonarActive));
      container.setAttribute(
        "aria-label",
        t(
          tr`海域雷达，北向固定，${snapshot.homeLabel}，${snapshot.depthLabel}，${snapshot.attitude.label}${nursery ? tr`，${nurseryLabel}` : ""}`,
        ),
      );
      playerMarker.setAttribute("visibility", "visible");
      playerMarker.setAttribute(
        "transform",
        tr`translate(${player.x} ${player.y}) rotate(${degrees(heading)})`,
      );
      homeMarker.setAttribute(
        "visibility",
        seedSitesKnown && seedState.phase === "plant" && seedState.plugCleared
          ? "hidden"
          : "visible",
      );
      homeMarker.classList.toggle("is-dropped-seed", recoveringSeed);
      homeMarker.setAttribute(
        "d",
        rescueGuide
          ? "M -4 -1 V -4 H -1 M 1 -4 H 4 V -1 M 4 1 V 4 H 1 M -1 4 H -4 V 1"
          : recoveringSeed
            ? "M-5 2Q-5-2-1-4Q1 0-2 2Q-4 4-5 2ZM0 4Q0 1 5-1Q6 3 3 5Q1 6 0 4Z"
            : seekingLeafPlug
              ? "M-5 1Q-4-5 4-3Q4 3-3 3ZM-5 4L2-1"
              : seedRun?.target
                ? seedRun.state.phase === "plant"
                  ? "M0 4V0Q-4 0-4-4Q0-4 0 0Q1-4 5-3Q4 1 0 1"
                  : "M-2-2Q-3-4-1-4Q1-4 1-2Q5-2 4 1Q3 5 0 4Q-4 4-4 1Q-4-1-2-2"
                : "M 0 -2.7 L 2.7 0 L 0 2.7 L -2.7 0 Z",
      );
      if (home)
        homeMarker.setAttribute(
          "transform",
          tr`translate(${home.x} ${home.y})`,
        );
      route.setAttribute(
        "d",
        seedRun?.target || snapshot.nearby
          ? ""
          : tr`M ${player.x} ${player.y} L ${home.x} ${home.y}`,
      );
      homeLabel.textContent = t(snapshot.homeLabel);
      container.dataset.nursery = String(nursery);
      depthLabel.textContent = t(nursery ? nurseryLabel : snapshot.depthLabel);
      if (next && !nursery && !rescueGuide && !named && !next.key)
        depthLabel.textContent = t(
          next.rescue
            ? message`${next.name} · ${Math.round(Math.abs(next.y - position.y) * world.displayDepthScale)}m深度差`
            : next.titan
              ? next.escape
                ? next.exitOnly
                  ? "北洞口位置 · 沿巢道上坡"
                  : "撤离路线 · 前往洞口"
                : next.entrance
                  ? "沉眠巢穴 · 洞口"
                  : next.relic
                    ? "晶核 · 等巨兽松掌"
                    : tr`巢穴封印 ${next.index}/3`
              : next.guardian
                ? Math.abs(next.y - position.y) <= 3
                  ? "守卫 · 同层"
                  : next.y > position.y
                    ? tr`守卫 ↑ ${Math.round((next.y - position.y) * world.displayDepthScale)}m`
                    : tr`守卫 ↓ ${Math.round((position.y - next.y) * world.displayDepthScale)}m`
                : next.mechanism
                  ? next.mural
                    ? next.index
                      ? tr`壁画寻路 · 第${next.index}道符印`
                      : "壁画 · 月湾圣所上层"
                    : next.light
                      ? tr`光照镜塔 ${next.index}`
                      : "机关 · 市集柱廊北段下层"
                  : next.relic
                    ? Math.abs(next.y - position.y) <= 3
                      ? "圣珠 · 同层"
                      : next.y > position.y
                        ? tr`圣珠 ↑ ${Math.round((next.y - position.y) * world.displayDepthScale)}m`
                        : tr`圣珠 ↓ ${Math.round((position.y - next.y) * world.displayDepthScale)}m`
                    : next.final
                      ? tr`秘境 ↓ ${Math.max(0, Math.round((position.y - next.y) * world.displayDepthScale))}m`
                      : tr`关卡 ↓ ${Math.max(0, Math.round((position.y - next.y) * world.displayDepthScale))}m`,
        );
      if (travelling || seedRun?.target)
        depthLabel.textContent = t(snapshot.depthLabel);
      if (rescueGuide) depthLabel.textContent = rescueGuide.vertical;
      const edge = nearestWorldBoundary(position, world);
      const nearEdge = edge.distance < BOUNDARY_NOTICE_DISTANCE;
      container.dataset.boundary = String(nearEdge);
      const paths = [
        `M ${nw.x} ${nw.y} V ${se.y}`,
        `M ${se.x} ${nw.y} V ${se.y}`,
        `M ${nw.x} ${nw.y} H ${se.x}`,
        `M ${nw.x} ${se.y} H ${se.x}`,
      ];
      boundary.setAttribute("d", nearEdge ? paths[edge.edge] : "");
      if (nearEdge) {
        depthLabel.textContent = t("边界 · 请转向");
        container.setAttribute("aria-label", t("海域边界无法通行，请转向"));
      }
      if (rareArea)
        container.setAttribute(
          "aria-label",
          `${container.getAttribute("aria-label")}，${rareHint.textContent}`,
        );
      const lordIds = new Set();
      snapshot.lords = knownLords.map((entry) => {
        lordIds.add(entry.id);
        let marker = lordMarkers.get(entry.id);
        if (!marker) {
          const group = document.createElementNS(SVG_NAMESPACE, "g");
          const title = document.createElementNS(SVG_NAMESPACE, "title");
          const path = document.createElementNS(SVG_NAMESPACE, "path");
          group.setAttribute("class", "minimap-lord-marker");
          group.dataset.lordId = String(entry.id);
          path.setAttribute("stroke-linecap", "round");
          path.setAttribute("stroke-linejoin", "round");
          group.append(title, path);
          lordLayer.append(group);
          marker = { group, title, path };
          lordMarkers.set(entry.id, marker);
        }
        const point = projectMinimapPosition(entry.position, world);
        const symbol = lordMinimapMarker(entry.defeated);
        const label = `${t(entry.label)} · ${t(entry.defeated ? "已击败领主据点" : "已发现领主据点")}`;
        const transform = `translate(${point.x} ${point.y})`;
        if (marker.transform !== transform) {
          marker.transform = transform;
          marker.group.setAttribute("transform", transform);
        }
        if (marker.label !== label) {
          marker.label = label;
          marker.group.setAttribute("aria-label", label);
          marker.title.textContent = label;
        }
        if (marker.status !== symbol.status) {
          marker.status = symbol.status;
          marker.group.dataset.status = symbol.status;
          marker.path.setAttribute("d", symbol.path);
          marker.path.setAttribute("fill", symbol.fill);
          marker.path.setAttribute("stroke", symbol.stroke);
          marker.path.setAttribute("stroke-width", symbol.strokeWidth);
        }
        return { ...entry, point };
      });
      for (const [id, marker] of lordMarkers) {
        if (lordIds.has(id)) continue;
        marker.group.remove();
        lordMarkers.delete(id);
      }
      const defeatedLords = knownLords.filter((entry) => entry.defeated).length;
      container.dataset.discoveredLords = String(knownLords.length);
      container.dataset.defeatedLords = String(defeatedLords);
      if (knownLords.length)
        container.setAttribute(
          "aria-label",
          `${container.getAttribute("aria-label")}，${t(tr`领主据点：已发现 ${knownLords.length}，已击败 ${defeatedLords}`)}`,
        );
      const activeIds = new Set();
      if (sonarActive) {
        for (const [index, contact] of contacts.entries()) {
          if (
            !Number.isFinite(contact.position?.x) ||
            !Number.isFinite(contact.position?.z)
          )
            continue;
          const id = contact.id ?? index;
          activeIds.add(id);
          let dot = dots.get(id);
          if (!dot) {
            dot = document.createElementNS(SVG_NAMESPACE, "circle");
            contactLayer.append(dot);
            dots.set(id, dot);
          }
          const point = projectMinimapPosition(contact.position, world);
          dot.setAttribute("cx", String(point.x));
          dot.setAttribute("cy", String(point.y));
          dot.setAttribute("r", contact.boss ? "2.2" : "1.5");
          dot.setAttribute(
            "class",
            tr`minimap-contact ${contact.unkillable ? "is-unkillable" : contact.boss ? "is-boss" : contact.rare ? "is-rare" : contact.dangerous ? (contact.eligible ? "is-warning" : "is-danger") : contact.eligible ? "is-prey" : "is-neutral"}`,
          );
        }
      }
      for (const [id, dot] of dots) {
        if (activeIds.has(id)) continue;
        dot.remove();
        dots.delete(id);
      }
      container.dataset.contacts = String(activeIds.size);
      // 游动巨兽使用玩家观察的独立记忆点，不创建据点、领地或击败记录。
      const knownStalker =
        stalkerObservation?.regionId === "amazon" &&
        (lordRegionId === undefined || lordRegionId === "amazon") &&
        Number.isFinite(stalkerObservation.position?.x) &&
        Number.isFinite(stalkerObservation.position?.z)
          ? stalkerObservation
          : null;
      stalkerMarker.setAttribute(
        "visibility",
        knownStalker ? "visible" : "hidden",
      );
      stalkerHint.hidden = !knownStalker;
      container.dataset.stalkerKnown = String(!!knownStalker);
      container.dataset.stalkerLive = String(knownStalker?.live === true);
      if (knownStalker) {
        const p = projectMinimapPosition(knownStalker.position, world);
        stalkerMarker.setAttribute("transform", tr`translate(${p.x} ${p.y})`);
        stalkerMarker.setAttribute("data-live", String(knownStalker.live));
        const caption = knownStalker.live
          ? t("◆ 追猎者定位")
          : t("◇ 最后位置 · {0}s", [Math.floor(knownStalker.age)]);
        if (stalkerHint.textContent !== caption)
          stalkerHint.textContent = caption;
        stalkerMarker.querySelector("title").textContent = caption;
        container.setAttribute(
          "aria-label",
          `${container.getAttribute("aria-label")}，${caption}`,
        );
      }
      return snapshot;
    },
    reset,
    dispose() {
      reset();
      disposed = true;
      container.replaceChildren();
    },
    get snapshot() {
      return snapshot;
    },
  };
}

function degrees(radians) {
  return ((radians * 180) / Math.PI).toFixed(1);
}
