import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { format } from "prettier";
import {
  createStalkerNavigation,
  stalkerNavigationWorld,
  STALKER_NAVIGATION_SCHEMA,
} from "../src/amazon_stalker_navigation.js";
import {
  stalkerTerrainSignature,
  stalkerColliderSignature,
  stalkerGraphSignature,
} from "../src/amazon_stalker_terrain_signature.js";
import { restoreStalkerPhysicalWorld } from "./amazon_stalker_world_snapshot.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Package a graph actually completed by browser fallback against its captured exact world. */
export async function packageStalkerBrowserNavigation({
  destination,
  captureFile,
  physicsFile,
  sourceHashes,
}) {
  const [packedBytes, captureBytes, physicsBytes] = await Promise.all([
      readFile(destination),
      readFile(captureFile),
      readFile(physicsFile),
    ]),
    packed = JSON.parse(packedBytes),
    capture = JSON.parse(captureBytes),
    physics = JSON.parse(physicsBytes),
    world = restoreStalkerPhysicalWorld(physics);
  try {
    const [terrainHash, colliderHash] = await Promise.all([
      stalkerTerrainSignature(world.root),
      stalkerColliderSignature(world.colliders),
    ]);
    for (const [key, expected] of Object.entries({ terrainHash, colliderHash }))
      if (
        capture.hashes?.[key] !== expected ||
        physics.hashes?.[key] !== expected
      )
        throw new Error(
          `Browser capture does not match exact physical snapshot: ${key}`,
        );
    if (
      capture.clearanceSchema !== STALKER_NAVIGATION_SCHEMA ||
      JSON.stringify(capture.world) !==
        JSON.stringify(stalkerNavigationWorld()) ||
      ["length", "radius", "maxPitch", "surfaceCentreDepth"].some(
        (key) => capture[key] !== packed[key],
      ) ||
      !capture.diagnostics?.prepared ||
      capture.diagnostics.backend === "baked" ||
      !Array.isArray(capture.points) ||
      capture.diagnostics.retained !== capture.points.length ||
      !Array.isArray(capture.edges) ||
      capture.sourceStable !== true ||
      !capture.sourceHashes ||
      !Object.keys(capture.sourceHashes).length
    )
      throw new Error(
        "Browser capture is not a stable completed fallback with matching dimensions/world",
      );
    // Geometry-producing sources must still match. Loader/packager edits do not
    // rebuild the captured graph; retain the original full manifest as provenance.
    for (const [path, expected] of Object.entries(capture.sourceHashes)) {
      if (
        !(path in sourceHashes) ||
        path === "src/amazon_stalker_navigation.js"
      )
        continue;
      if (sourceHashes[path] !== expected)
        throw new Error(`Browser geometry source changed: ${path}`);
    }
    const variant = {
        id: `browser-${colliderHash.slice(0, 12)}`,
        terrainHash,
        colliderHash,
        graphHash: await stalkerGraphSignature(capture.points, capture.edges),
        diagnostics: capture.diagnostics,
        points: capture.points,
        edges: capture.edges,
        provenance: {
          capturedAt: capture.capturedAt ?? capture.generatedAt,
          userAgent: capture.userAgent,
          browserVersion: capture.browserVersion,
          captureSHA256: sha(captureBytes),
          physicalSnapshotSHA256: sha(physicsBytes),
          sourceHashes: capture.sourceHashes,
          method:
            "Exact browser fallback; no node graph substitution or numeric rounding",
        },
      },
      candidate = { ...packed, ...variant, schema: 1 },
      validator = createStalkerNavigation({
        length: packed.length,
        radius: packed.radius,
        maxPitch: packed.maxPitch,
        surfaceCentreDepth: packed.surfaceCentreDepth,
        baked: candidate,
      });
    try {
      if (
        !(await validator.prepareBaked({
          terrainRoot: world.root,
          colliders: world.colliders,
        }))
      )
        throw new Error(
          "Captured browser graph failed exact signature/structure/range/connectivity guards",
        );
    } finally {
      validator.dispose();
    }
    if (
      variant.terrainHash === packed.terrainHash &&
      variant.colliderHash === packed.colliderHash
    )
      throw new Error(
        "Browser capture duplicates the primary exact geometry pair",
      );
    const variants = (packed.variants || []).filter(
      (entry) => entry.id !== variant.id,
    );
    variants.push(variant);
    if (variants.length > 8)
      throw new Error("Too many exact browser cache variants");
    if (!packed.primaryGeneration)
      packed.primaryGeneration = {
        generatedAt: packed.generatedAt,
        reproductionSourceHashes: packed.reproductionSourceHashes,
      };
    Object.assign(packed, {
      schema: 2,
      variants,
      packagedAt: new Date().toISOString(),
      reproductionSourceHashes: sourceHashes,
    });
    await writeFile(
      destination,
      await format(JSON.stringify(packed), { parser: "json" }),
    );
    return {
      id: variant.id,
      terrainHash,
      colliderHash,
      graphHash: variant.graphHash,
      points: variant.points.length,
      edges: variant.edges.length,
      primaryGraphHash: packed.graphHash,
      variants: variants.length,
    };
  } finally {
    world.dispose();
  }
}
