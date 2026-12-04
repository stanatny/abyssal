import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { format } from "prettier";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { createTerrainSurface } from "../src/terrain_surface.js";
import { castIndexedSegment } from "../src/static_collider_grid.js";
import {
  createStalkerNavigation,
  stalkerNavigationWorld,
  STALKER_NAVIGATION_SCHEMA,
  stalkerNavigationBakeDimensions,
} from "../src/amazon_stalker_navigation.js";
import {
  stalkerTerrainSignature,
  stalkerColliderSignature,
  stalkerGraphSignature,
} from "../src/amazon_stalker_terrain_signature.js";
import {
  auditStalkerMapCoverage,
  auditStalkerPlayerPassages,
} from "./amazon_stalker_passage_audit.mjs";
import { packageStalkerBrowserNavigation } from "./package_amazon_stalker_browser_navigation.mjs";

const repo = new URL("../", import.meta.url),
  destination = new URL(
    "src/assets/models/amazon_stalker_navigation.json",
    repo,
  ),
  args = process.argv.slice(2),
  radiusIndex = args.indexOf("--radius"),
  requestedRadius = radiusIndex < 0 ? undefined : Number(args[radiusIndex + 1]),
  browserIndex = args.indexOf("--package-browser"),
  physicsIndex = args.indexOf("--physics"),
  check = args.includes("--check"),
  sources = [
    "src/amazon_config.js",
    "src/amazon_ocean.js",
    "src/amazon_island.js",
    "src/amazon_forest.js",
    "src/amazon_flood_perch_scene.js",
    "src/amazon_riverbed.js",
    "src/amazon_bank_relief.js",
    "src/amazon_basin_aprons.js",
    "src/amazon_root_landforms.js",
    "src/amazon_plant_surface.js",
    "src/amazon_surface_wood.js",
    "src/collision.js",
    "src/terrain_contact.js",
    "src/terrain_surface.js",
    "src/static_collider_grid.js",
    "src/amazon_stalker_navigation.js",
    "src/amazon_stalker_habitat.js",
    "src/amazon_stalker_terrain_signature.js",
    "scripts/prepare_amazon_stalker_navigation.mjs",
    "scripts/amazon_stalker_passage_audit.mjs",
    "scripts/package_amazon_stalker_browser_navigation.mjs",
    "scripts/amazon_stalker_world_snapshot.mjs",
  ];
if (
  requestedRadius !== undefined &&
  !(requestedRadius > 0 && Number.isFinite(requestedRadius))
)
  throw new RangeError("Baked navigation radius must be positive");
async function sourceHashes() {
  return Object.fromEntries(
    await Promise.all(
      sources.map(async (path) => [
        path,
        createHash("sha256")
          .update(await readFile(new URL(path, repo)))
          .digest("hex"),
      ]),
    ),
  );
}
if (browserIndex >= 0) {
  if (physicsIndex < 0 || !args[browserIndex + 1] || !args[physicsIndex + 1])
    throw new Error("--package-browser CAPTURE requires --physics SNAPSHOT");
  const result = await packageStalkerBrowserNavigation({
    destination,
    captureFile: args[browserIndex + 1],
    physicsFile: args[physicsIndex + 1],
    sourceHashes: await sourceHashes(),
  });
  console.log(JSON.stringify({ packagedBrowser: true, ...result }));
  process.exit(0);
}
const before = await sourceHashes(),
  ocean = createAmazonOcean(new THREE.Group()),
  surface = createTerrainSurface(ocean.root, { fallback: ocean.heightAt }),
  blocked = (a, b, radius) =>
    castIndexedSegment(a, b, {
      staticColliders: ocean.colliders,
      dynamicColliders: ocean.barriers || [],
      radius,
    }) !== null;
let navigation;
try {
  const dimensions = stalkerNavigationBakeDimensions(
      ocean.stalker.mesh.userData.stalkerBounds,
      { radius: requestedRadius },
    ),
    { length, radius, surfaceCentreDepth } = dimensions;
  navigation = createStalkerNavigation({
    length,
    radius,
    surfaceCentreDepth,
    heightAt: surface,
    blocked,
    baked: null,
  });
  const started = performance.now();
  let yields = 0;
  for (const _ of navigation.prepareSteps()) yields++;
  const [terrainHash, colliderHash] = await Promise.all([
      stalkerTerrainSignature(ocean.root),
      stalkerColliderSignature(ocean.colliders),
    ]),
    after = await sourceHashes();
  if (JSON.stringify(before) !== JSON.stringify(after))
    throw new Error(
      "Navigation reproduction sources changed during generation",
    );
  for (const waterway of [
    "west_main",
    "east_main",
    "root_gallery",
    "west_oxbow",
    "east_blackwater_loop",
  ])
    if (!navigation.points.some((point) => point.waterway === waterway))
      throw new Error(`Baked radius ${radius} cannot connect ${waterway}`);
  const coverage = auditStalkerMapCoverage(navigation),
    passages = auditStalkerPlayerPassages({
      navigation,
      colliders: ocean.colliders,
      heightAt: surface,
      length,
      radius,
    }),
    generatedAt = new Date().toISOString(),
    configurationReferences = {
      "src/amazon_stalker_rules.js": createHash("sha256")
        .update(await readFile(new URL("src/amazon_stalker_rules.js", repo)))
        .digest("hex"),
    };
  if (
    coverage.depthBands.some((band) => !band.nodes) ||
    coverage.bosses.some((boss) => !boss.nodesInTerritory)
  )
    throw new Error(
      "Baked navigation is missing a required depth layer or lord territory",
    );
  const payload = {
    schema: 2,
    variants: [],
    clearanceSchema: STALKER_NAVIGATION_SCHEMA,
    generatedAt,
    length,
    radius,
    maxPitch: 0.62,
    surfaceCentreDepth,
    world: stalkerNavigationWorld(),
    terrainHash,
    colliderHash,
    reproductionSourceHashes: after,
    configurationReferences,
    diagnostics: navigation.diagnostics,
    points: navigation.points.map((point) => [
      point.x,
      point.y,
      point.z,
      point.id,
      point.waterway,
      point.depthBand,
    ]),
    edges: navigation.edges,
  };
  payload.graphHash = await stalkerGraphSignature(
    payload.points,
    payload.edges,
  );
  const auditDirectory = new URL(".local/qa/", repo),
    auditFile = new URL(
      `amazon_stalker_navigation_${generatedAt.replace(/[-:.TZ]/g, "")}.json`,
      auditDirectory,
    );
  await mkdir(auditDirectory, { recursive: true });
  await writeFile(
    auditFile,
    JSON.stringify(
      {
        generatedAt,
        length,
        radius,
        surfaceCentreDepth,
        terrainHash,
        colliderHash,
        graphHash: payload.graphHash,
        reproductionSourceHashes: after,
        configurationReferences,
        coverage,
        passages,
      },
      null,
      2,
    ),
  );
  if (check) {
    const existing = JSON.parse(await readFile(destination, "utf8"));
    for (const key of [
      "schema",
      "clearanceSchema",
      "length",
      "radius",
      "maxPitch",
      "surfaceCentreDepth",
      "world",
      "terrainHash",
      "colliderHash",
      "graphHash",
      "reproductionSourceHashes",
      "points",
      "edges",
    ])
      if (JSON.stringify(existing[key]) !== JSON.stringify(payload[key]))
        throw new Error(`Baked navigation is stale: ${key}`);
  } else
    await writeFile(
      destination,
      await format(JSON.stringify(payload), { parser: "json" }),
    );
  console.log(
    JSON.stringify({
      checked: check,
      length,
      radius,
      actualRadius: dimensions.actualRadius,
      surfaceCentreDepth,
      points: payload.points.length,
      edges: payload.edges.length,
      colliders: ocean.colliders.length,
      terrainHash,
      colliderHash,
      graphHash: payload.graphHash,
      auditFile: auditFile.pathname,
      bypassPassed: passages.passed,
      bypassCases: passages.cases,
      yields,
      preparationMs: performance.now() - started,
    }),
  );
} finally {
  navigation?.dispose();
  surface.dispose();
  ocean.dispose();
}
