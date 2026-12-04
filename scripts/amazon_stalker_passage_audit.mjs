import { Vector3 } from "three";
import { bodyRadius } from "../src/collision.js";
import { bodyTerrainFloor } from "../src/terrain_contact.js";
import { resolveIndexedMotion } from "../src/static_collider_grid.js";
import { MAX_SWIM_PITCH } from "../src/steering_rules.js";
import { PLAYER_MOVEMENT } from "../src/simulation.js";
import {
  AMAZON_WORLD as W,
  AMAZON_LAYOUT,
  amazonWaterways,
  amazonChannels,
  amazonCentralChannel,
  amazonIslandCeiling,
} from "../src/amazon_config.js";
import { AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import { seedRunCourse } from "../src/amazon_seed_run.js";

const UP = new Vector3(0, 1, 0),
  toVector = (point) => new Vector3(point.x, point.y, point.z),
  nearest = (points, target) =>
    points.reduce(
      (best, point) =>
        !best ||
        point.distanceToSquared(target) < best.distanceToSquared(target)
          ? point
          : best,
      null,
    );

/** 一条平滑、可低速控制的绕行动线；只验几何，不代替真实遇敌/生存流程。 */
export function probeStalkerPlayerBypass({
  origin,
  approach = new Vector3(0, 0, -1),
  monsterForward = approach,
  length,
  radius,
  colliders,
  heightAt,
  playerLength = 30,
}) {
  const forward = toVector(approach).setY(0).normalize(),
    facing = toVector(monsterForward).setY(0).normalize(),
    side = new Vector3().crossVectors(forward, UP).normalize(),
    extent = Math.max(0, length * 0.52 - radius),
    monster = {
      type: "capsule",
      a: toVector(origin).addScaledVector(facing, -extent),
      b: toVector(origin).addScaledVector(facing, extent),
      radius,
    },
    playerRadius = bodyRadius(playerLength),
    playerPhysicalLength = (playerLength * 0.52) / 0.42,
    normals = [
      side,
      side.clone().negate(),
      UP.clone(),
      UP.clone().negate(),
      side.clone().add(UP).normalize(),
      side.clone().negate().add(UP).normalize(),
      side.clone().sub(UP).normalize(),
      side.clone().negate().sub(UP).normalize(),
    ],
    labels = [
      "left",
      "right",
      "higher",
      "deeper",
      "left-higher",
      "right-higher",
      "left-deeper",
      "right-deeper",
    ],
    failures = [];
  if (!forward.lengthSq() || !facing.lengthSq())
    throw new Error("Passage audit requires horizontal nonzero headings");

  function trace(normal, amplitude, obstacle, span = 80) {
    const count = Math.ceil(span),
      previous = toVector(origin).addScaledVector(forward, -span),
      priorHeading = forward.clone(),
      point = new Vector3(),
      heading = new Vector3(),
      path = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        along = -span + t * span * 2,
        offset = amplitude * Math.sin(Math.PI * t) ** 2;
      point
        .copy(origin)
        .addScaledVector(forward, along)
        .addScaledVector(normal, offset);
      heading
        .copy(forward)
        .multiplyScalar(span * 2)
        .addScaledVector(
          normal,
          amplitude * Math.PI * Math.sin(Math.PI * t * 2),
        )
        .normalize();
      if (Math.abs(heading.y) > Math.sin(MAX_SWIM_PITCH) + 1e-8)
        return {
          passed: false,
          reason: "pitch",
          step: i,
          position: point.toArray(),
        };
      if (
        i > 0 &&
        priorHeading.angleTo(heading) >
          (1.15 * previous.distanceTo(point)) / PLAYER_MOVEMENT.cruiseSpeed +
            1e-6
      )
        return {
          passed: false,
          reason: "control-turn",
          step: i,
          position: point.toArray(),
        };
      const resolved = resolveIndexedMotion(previous, point, {
        staticColliders: colliders,
        dynamicColliders: obstacle ? [monster] : [],
        radius: playerRadius,
        length: playerPhysicalLength,
        forward: heading,
        floorHeight: (x, z) =>
          bodyTerrainFloor(x, z, {
            heightAt,
            radius: playerRadius,
            length: playerPhysicalLength,
            forward: heading,
            margin: 0.4,
          }),
        terrainSlide: true,
        bounds: {
          minX: W.minX + 8,
          maxX: W.maxX - 8,
          minZ: W.minZ + 8,
          maxZ: W.maxZ - 8,
          minY: -W.maxDepth + playerRadius,
          maxY: W.surfaceY - playerLength * 0.15,
        },
      });
      if (
        resolved.stuck ||
        point.distanceTo(toVector(resolved.position)) > 1e-5
      )
        return {
          passed: false,
          reason: "actual-motion",
          step: i,
          position: point.toArray(),
          resolved: [
            resolved.position.x,
            resolved.position.y,
            resolved.position.z,
          ],
          contacts: resolved.contacts.map(
            (hit) => hit.collider?.kind || hit.collider?.type || "terrain",
          ),
        };
      path.push({ position: point.toArray(), forward: heading.toArray() });
      previous.copy(point);
      priorHeading.copy(heading);
    }
    return { passed: true, path };
  }

  const straightBaseline = trace(side, 0, false),
    straightWithMonster = straightBaseline.passed ? trace(side, 0, true) : null;
  let baselineRoutes = 0,
    attempts = 0;
  for (const span of [80, 120])
    for (const amplitude of [28, 36, 44, 54])
      for (let i = 0; i < normals.length; i++) {
        attempts++;
        const base = trace(normals[i], amplitude, false, span);
        if (!base.passed) {
          if (failures.length < 8)
            failures.push({
              direction: labels[i],
              amplitude,
              span,
              baseline: true,
              ...base,
            });
          continue;
        }
        baselineRoutes++;
        const result = trace(normals[i], amplitude, true, span);
        if (result.passed)
          return {
            passed: true,
            direction: labels[i],
            amplitude,
            span,
            attempts,
            baselineRoutes,
            straightBaseline: straightBaseline.passed,
            straightWithMonster: straightWithMonster?.passed ?? null,
            path: result.path,
            failures,
          };
        if (failures.length < 8)
          failures.push({
            direction: labels[i],
            amplitude,
            span,
            baseline: false,
            ...result,
          });
      }
  return {
    passed: false,
    reason:
      baselineRoutes || straightBaseline.passed
        ? "no-tested-local-bypass"
        : "baseline-unavailable",
    attempts,
    baselineRoutes,
    straightBaseline: straightBaseline.passed,
    straightWithMonster: straightWithMonster?.passed ?? null,
    failures,
  };
}

/** 最终实图节点分布与任务/战区邻域；数量不是水域面积或实际遇敌概率。 */
export function auditStalkerMapCoverage(navigation) {
  const points = navigation.points,
    regions = Object.fromEntries(
      [
        "west_main",
        "east_main",
        "root_gallery",
        "west_oxbow",
        "east_blackwater_loop",
        ...AMAZON_LAYOUT.crossings.map((z) => `crossing_${z}`),
      ].map((id) => [
        id,
        points.filter((point) => point.waterway === id).length,
      ]),
    ),
    depthBands = [
      { id: "upper_0_80", min: 0, max: 80 },
      { id: "middle_80_240", min: 80, max: 240 },
      { id: "deep_240_500", min: 240, max: 500 },
      { id: "abyss_500_plus", min: 500, max: Infinity },
    ].map((band) => ({
      id: band.id,
      nodes: points.filter(
        (point) => -point.y >= band.min && -point.y < band.max,
      ).length,
    })),
    bosses = AMAZON_BOSS_INSTANCES.map((boss) => {
      const home = new Vector3(...boss.home),
        point = nearest(points, home);
      return {
        id: boss.id,
        territoryRadius: boss.radius,
        nodesInTerritory: points.filter(
          (candidate) => candidate.distanceTo(home) < boss.radius,
        ).length,
        nearestDistance: point?.distanceTo(home) ?? null,
        nearest: point?.toArray() ?? null,
      };
    }),
    taskPoints = [];
  for (const side of [-1, 1])
    for (const variant of [0, 1]) {
      const course = seedRunCourse(side, variant);
      for (const [role, target] of [
        ["source", course.source],
        ["plug", course.plug],
        ...course.beds.map((bed, i) => [`bed_${i}`, bed]),
      ]) {
        const point = nearest(points, target);
        taskPoints.push({
          course: `${side}/${variant}`,
          role,
          target: [target.x, target.y, target.z],
          nearestDistance: point ? point.distanceTo(target) : null,
          nearest: point?.toArray() ?? null,
        });
      }
    }
  return {
    regions,
    depthBands,
    bosses,
    taskPoints,
    bounds: {
      minX: Math.min(...points.map((p) => p.x)),
      maxX: Math.max(...points.map((p) => p.x)),
      minY: Math.min(...points.map((p) => p.y)),
      maxY: Math.max(...points.map((p) => p.y)),
      minZ: Math.min(...points.map((p) => p.z)),
      maxZ: Math.max(...points.map((p) => p.z)),
    },
  };
}

/** 与最终烘焙共用已建好的地图；只给出选定节点的保守胶囊绕行旁证。 */
export function auditStalkerPlayerPassages({
  navigation,
  colliders,
  heightAt,
  length,
  radius,
}) {
  const sites = AMAZON_LAYOUT.crossings.map((z) => {
    const x = amazonCentralChannel(z).center;
    return {
      id: `crossing_${z}`,
      target: new Vector3(
        x,
        (heightAt(x, z) + amazonIslandCeiling(x, z)) * 0.5,
        z,
      ),
      approach: new Vector3(1, 0, 0),
    };
  });
  for (const id of ["root_gallery", "west_oxbow", "east_blackwater_loop"]) {
    const z =
        id === "root_gallery"
          ? -1280
          : AMAZON_LAYOUT.sidePools.find((site) => site.id === id).z,
      x =
        id === "root_gallery"
          ? amazonCentralChannel(z).center
          : amazonWaterways(z).find((channel) => channel.id === id).center;
    sites.push({
      id,
      target: new Vector3(x, Math.max(heightAt(x, z) + radius + 12, -130), z),
      approach: new Vector3(0, 0, -1),
    });
  }
  for (const boss of AMAZON_BOSS_INSTANCES) {
    const home = new Vector3(...boss.home);
    home.x += boss.kind === "mapinguari" ? -55 : boss.radius * 0.55;
    sites.push({
      id: `${boss.id}_outskirts`,
      target: home,
      approach: new Vector3(0, 0, -1),
    });
  }
  const results = [];
  for (const site of sites) {
    const point = nearest(navigation.points, site.target);
    for (const transverse of [false, true]) {
      const monsterForward = transverse
        ? new Vector3().crossVectors(site.approach, UP).normalize()
        : site.approach;
      const result = probeStalkerPlayerBypass({
        origin: point,
        approach: site.approach,
        monsterForward,
        length,
        radius,
        colliders,
        heightAt,
      });
      results.push({
        id: `${site.id}/${transverse ? "across" : "along"}`,
        origin: point.toArray(),
        node: point.id,
        monsterForward: monsterForward.toArray(),
        playerLength: 30,
        ...result,
      });
    }
  }
  return {
    scope:
      "Selected stationary conservative monster capsules; actual 30m player solver, smooth control-bounded paths, complete static geometry. This is not a moving encounter, combat or global reachability proof.",
    passed: results.filter((row) => row.passed).length,
    cases: results.length,
    results,
  };
}
