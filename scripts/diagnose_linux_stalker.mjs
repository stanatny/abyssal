import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import os from "node:os";
import assert from "node:assert/strict";

const repo = fileURLToPath(new URL("../", import.meta.url));
const out = join(repo, ".local/qa/linux_stalker_diagnostic");
const mainSHA = "1ea6d0592223cf9acba8ae6fb8c64c1eee889355";
const graphPath = "src/assets/models/amazon_stalker_navigation.json";
const exports = new Set();
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const report = {
  startedAt: new Date().toISOString(),
  mainSHA,
  passed: false,
  intentionalFailure: true,
  scope:
    "Actual Linux Node world, original live generator, exact physical snapshot and strict baked adoption. Diagnostic branch only; the unconditional nonzero exit prevents Pages deployment.",
};

async function save(name, value, raw = false) {
  await writeFile(join(out, name), raw ? value : JSON.stringify(value, null, 2));
  exports.add(name);
}

function git(...args) {
  const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`Git metadata failed: ${args[0]}`);
  return result.stdout.trim();
}

async function sourceHashes() {
  const paths = ["package.json", "package-lock.json", "vite.config.js", "index.html"];
  async function walk(directory) {
    for (const item of await readdir(join(repo, directory), { withFileTypes: true })) {
      const path = `${directory}/${item.name}`;
      if (item.isDirectory()) await walk(path);
      else if (item.isFile() && path !== graphPath) paths.push(path);
    }
  }
  await walk("src");
  await walk("scripts");
  const values = {};
  for (const path of paths.sort()) values[path] = sha(await readFile(join(repo, path)));
  return values;
}

function bytes(array) {
  return {
    type: array.constructor.name,
    bytesBase64: Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString("base64"),
  };
}

function physicalSnapshot(root, colliders, hashes) {
  root.updateWorldMatrix(true, true);
  const terrain = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.terrainContact !== true) return;
    const position = mesh.geometry?.attributes?.position;
    if (!position) return;
    const array = position.isInterleavedBufferAttribute ? position.data.array : position.array;
    const index = mesh.geometry.index;
    terrain.push({
      metadata: {
        order: terrain.length,
        name: mesh.name,
        position: {
          type: array.constructor.name,
          itemSize: position.itemSize,
          count: position.count,
          normalized: position.normalized,
          offset: position.offset ?? 0,
          stride: position.data?.stride ?? position.itemSize,
        },
        index: index ? {
          type: index.array.constructor.name,
          count: index.count,
          itemSize: index.itemSize,
          normalized: index.normalized,
        } : null,
      },
      position: bytes(array),
      index: index ? bytes(index.array) : null,
      matrixWorld: bytes(new Float64Array(mesh.matrixWorld.elements)),
    });
  });
  const vector = (value, quaternion = false) => value ? [
    value.x ?? 0, value.y ?? 0, value.z ?? 0, ...(quaternion ? [value.w ?? 1] : []),
  ] : null;
  return {
    capturedAt: new Date().toISOString(),
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    hashes,
    terrain,
    colliders: colliders.map((collider) => ({
      type: collider.type ?? "sphere",
      position: [collider.x ?? null, collider.y ?? null, collider.z ?? null],
      radius: collider.radius ?? null,
      thickness: collider.thickness ?? null,
      boundsRadius: collider.boundsRadius ?? null,
      halfSize: vector(collider.halfSize),
      axes: vector(collider.axes),
      rotation: vector(collider.rotation, true),
      a: vector(collider.a),
      b: vector(collider.b),
    })),
  };
}

function command(commandArgs, timeout) {
  const result = spawnSync(process.execPath, commandArgs, {
    cwd: repo,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout,
  });
  return {
    command: [process.execPath, ...commandArgs],
    status: result.status,
    signal: result.signal,
    error: result.error?.message ?? null,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

async function transport() {
  const manifest = [];
  const chunks = [];
  for (const name of [...exports].sort()) {
    const content = await readFile(join(out, name));
    const compressed = gzipSync(content, { level: 9 });
    const encoded = compressed.toString("base64");
    const total = Math.ceil(encoded.length / 8192);
    manifest.push({
      name, encoding: "gzip+base64", bytes: content.length, sha256: sha(content),
      gzipBytes: compressed.length, gzipSHA256: sha(compressed), chunks: total,
    });
    chunks.push({ name, encoded, total });
  }
  console.log(`ABYSSAL_DIAG_MANIFEST ${JSON.stringify({ mainSHA, headSHA: report.headSHA, files: manifest })}`);
  for (const file of chunks) {
    for (let i = 0; i < file.total; i++) {
      console.log(`ABYSSAL_DIAG_FILE ${file.name} ${i + 1}/${file.total} ${file.encoded.slice(i * 8192, (i + 1) * 8192)}`);
    }
  }
  console.log(`ABYSSAL_DIAG_END ${JSON.stringify({ passed: report.passed, intentionalExit: 1, files: manifest.length, transportComplete: true })}`);
}

try {
  await mkdir(out, { recursive: true });
  report.headSHA = git("rev-parse", "HEAD");
  report.githubSHA = process.env.GITHUB_SHA ?? null;
  report.githubRunID = process.env.GITHUB_RUN_ID ?? null;
  report.githubRunAttempt = process.env.GITHUB_RUN_ATTEMPT ?? null;
  report.githubRef = process.env.GITHUB_REF ?? null;
  git("fetch", "--no-tags", "--deepen=16", "origin", report.headSHA);
  report.changedFromMain = git("diff", "--name-only", mainSHA, "HEAD").split("\n").filter(Boolean);
  git("merge-base", "--is-ancestor", mainSHA, "HEAD");
  assert.ok(report.changedFromMain.every((path) => !path.startsWith("src/")), "Diagnostic branch preserves every main gameplay source before generation");
  await save("runtime_metadata.json", {
    ...report,
    node: process.version,
    versions: process.versions,
    platform: process.platform,
    arch: process.arch,
    osType: os.type(),
    osRelease: os.release(),
    endianness: os.endianness(),
    packageLockSHA256: sha(await readFile(join(repo, "package-lock.json"))),
    generatorSHA256: sha(await readFile(join(repo, "scripts/prepare_amazon_stalker_navigation.mjs"))),
    diagnosticSHA256: sha(await readFile(fileURLToPath(import.meta.url))),
  });
  await save("diagnose_linux_stalker.mjs", await readFile(fileURLToPath(import.meta.url)), true);
  await save("original_graph.json", await readFile(join(repo, graphPath)), true);
  const beforeSources = await sourceHashes();
  await save("source_hashes_before.json", beforeSources);
  const THREE = await import("three");
  const { createAmazonOcean } = await import("../src/amazon_ocean.js");
  const { amazonSeabedHeight } = await import("../src/amazon_config.js");
  const { createTerrainSurface } = await import("../src/terrain_surface.js");
  const { castIndexedSegment } = await import("../src/static_collider_grid.js");
  const { createStalkerNavigation, stalkerNavigationBakeDimensions } = await import("../src/amazon_stalker_navigation.js");
  const { stalkerTerrainSignature, stalkerColliderSignature, stalkerGraphSignature } = await import("../src/amazon_stalker_terrain_signature.js");
  const { restoreStalkerPhysicalWorld } = await import("./amazon_stalker_world_snapshot.mjs");
  let ocean, surface, nav;
  let captured;
  try {
    ocean = createAmazonOcean(new THREE.Group());
    surface = createTerrainSurface(ocean.root, { fallback: ocean.heightAt });
    const dimensions = stalkerNavigationBakeDimensions(ocean.stalker.mesh.userData.stalkerBounds, { radius: 25.2 });
    const terrainHash = await stalkerTerrainSignature(ocean.root);
    const colliderHash = await stalkerColliderSignature(ocean.colliders);
    captured = physicalSnapshot(ocean.root, ocean.colliders, { terrainHash, colliderHash });
    await save("physical_snapshot.json", captured);
    nav = createStalkerNavigation({
      ...dimensions,
      heightAt: surface,
      blocked: (a, b, radius) => castIndexedSegment(a, b, { staticColliders: ocean.colliders, dynamicColliders: ocean.barriers || [], radius }) !== null,
    });
    const accepted = await nav.prepareBaked({ terrainRoot: ocean.root, colliders: ocean.colliders });
    report.before = { dimensions, terrainHash, colliderHash, accepted, diagnostics: structuredClone(nav.diagnostics), terrainMeshes: captured.terrain.length, colliders: ocean.colliders.length };
    await save("before.json", report.before);
  } finally {
    nav?.dispose();
    surface?.dispose();
    ocean?.dispose();
  }
  const generation = command(["scripts/prepare_amazon_stalker_navigation.mjs", "--radius", "25.2"], 20 * 60 * 1000);
  await save("generator.log", generation.stdout + generation.stderr, true);
  report.generator = { command: generation.command, status: generation.status, signal: generation.signal, error: generation.error };
  assert.equal(generation.status, 0, "The original actual-world generator must succeed");
  await save("generated_graph.json", await readFile(join(repo, graphPath)), true);
  const payload = JSON.parse(await readFile(join(repo, graphPath), "utf8"));
  const auditNames = (await readdir(join(repo, ".local/qa"))).filter((name) => /^amazon_stalker_navigation_\d+\.json$/.test(name)).sort();
  assert.ok(auditNames.length, "Original generator creates its audit");
  const auditPath = join(repo, ".local/qa", auditNames.at(-1));
  const auditBytes = await readFile(auditPath);
  await save("generation_audit.json", auditBytes, true);
  const audit = JSON.parse(auditBytes);
  assert.equal(audit.graphHash, payload.graphHash);
  assert.equal(audit.terrainHash, payload.terrainHash);
  assert.equal(audit.colliderHash, payload.colliderHash);
  assert.equal(audit.passages.passed, audit.passages.cases, "Every original selected player passage must pass");
  assert.ok(audit.coverage.depthBands.every((band) => band.nodes > 0));
  assert.ok(audit.coverage.bosses.every((boss) => boss.nodesInTerritory > 0));
  assert.equal(payload.length, 60);
  assert.equal(payload.radius, 25.2);
  assert.equal(payload.terrainHash, captured.hashes.terrainHash);
  assert.equal(payload.colliderHash, captured.hashes.colliderHash);
  assert.equal(await stalkerGraphSignature(payload.points, payload.edges), payload.graphHash);
  const restored = restoreStalkerPhysicalWorld(captured);
  let restoredSurface, validator;
  try {
    const terrainHash = await stalkerTerrainSignature(restored.root);
    const colliderHash = await stalkerColliderSignature(restored.colliders);
    assert.equal(terrainHash, payload.terrainHash);
    assert.equal(colliderHash, payload.colliderHash);
    restoredSurface = createTerrainSurface(restored.root, { fallback: amazonSeabedHeight });
    validator = createStalkerNavigation({
      length: payload.length,
      radius: payload.radius,
      maxPitch: payload.maxPitch,
      surfaceCentreDepth: payload.surfaceCentreDepth,
      heightAt: restoredSurface,
      blocked: (a, b, radius) => castIndexedSegment(a, b, { staticColliders: restored.colliders, radius }) !== null,
      baked: payload,
    });
    assert.equal(await validator.prepareBaked({ terrainRoot: restored.root, colliders: restored.colliders }), true, "Fresh Linux graph passes unmodified strict loader against its exact restored world");
    report.generated = {
      length: payload.length, radius: payload.radius, terrainHash, colliderHash,
      graphHash: payload.graphHash, points: payload.points.length, edges: payload.edges.length,
      diagnostics: structuredClone(validator.diagnostics),
      passagesPassed: audit.passages.passed, passageCases: audit.passages.cases,
      coverage: audit.coverage,
    };
    await save("validation.json", report.generated);
  } finally {
    validator?.dispose();
    restoredSurface?.dispose();
    restored.dispose();
  }
  const tests = command(["--test", "tests/amazon_stalker_navigation.test.js", "tests/amazon_stalker_population.test.js"], 20 * 60 * 1000);
  await save("targeted_tests.log", tests.stdout + tests.stderr, true);
  report.tests = { command: tests.command, status: tests.status, signal: tests.signal, error: tests.error };
  const afterSources = await sourceHashes();
  await save("source_hashes_after.json", afterSources);
  assert.deepEqual(afterSources, beforeSources, "Every source except the intentionally generated JSON remains byte-exact");
  assert.equal(tests.status, 0, "Original navigation and single-population tests must pass against the generated primary");
  report.passed = true;
} catch (error) {
  report.failure = { name: error.name, message: error.message, stack: error.stack };
  await mkdir(out, { recursive: true });
  await save("error.json", report.failure);
} finally {
  process.exitCode = 1;
  report.finishedAt = new Date().toISOString();
  await save("report.json", report);
  try {
    await transport();
  } catch (error) {
    console.error(`ABYSSAL_DIAG_TRANSPORT_FAILURE ${JSON.stringify({ name: error.name, message: error.message, intentionalExit: 1 })}`);
  }
  console.error("ABYSSAL_DIAG_INTENTIONAL_FAILURE: exit 1 prevents diagnostic Pages deployment");
}
