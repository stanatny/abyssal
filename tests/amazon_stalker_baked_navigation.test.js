import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as T from "three";
import {
  createStalkerNavigation,
  stalkerNavigationWorld,
  STALKER_NAVIGATION_SCHEMA,
  stalkerNavigationBakeDimensions,
} from "../src/amazon_stalker_navigation.js";
import { AMAZON_STALKER } from "../src/amazon_stalker_rules.js";
import {
  stalkerTerrainSignature,
  stalkerColliderSignature,
  stalkerGraphSignature,
} from "../src/amazon_stalker_terrain_signature.js";

function terrain() {
  const root = new T.Group(),
    geometry = new T.PlaneGeometry(1400, 2400, 1, 1),
    material = new T.MeshBasicMaterial(),
    mesh = new T.Mesh(geometry, material);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -100, -1000);
  mesh.name = "controlled_contact_floor";
  mesh.userData.terrainContact = true;
  root.add(mesh);
  return {
    root,
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

async function packed(root, colliders = []) {
  const result = {
    schema: 1,
    clearanceSchema: STALKER_NAVIGATION_SCHEMA,
    length: 52,
    radius: 18.2,
    maxPitch: 0.62,
    surfaceCentreDepth: 6,
    world: stalkerNavigationWorld(),
    terrainHash: await stalkerTerrainSignature(root),
    colliderHash: await stalkerColliderSignature(colliders),
    points: [
      [-350, -80, -500, "a", "west_main", "middle"],
      [-350, -80, -600, "b", "west_main", "middle"],
      [-300, -80, -600, "c", "west_main", "middle"],
    ],
    edges: [
      [0, 1],
      [1, 2],
    ],
    diagnostics: { retained: 3 },
  };
  result.graphHash = await stalkerGraphSignature(result.points, result.edges);
  return result;
}

test("bake dimensions follow shared gameplay settings and never shrink a measured wide-fin envelope", () => {
  const shared = stalkerNavigationBakeDimensions({ radius: 0.4 });
  assert.equal(shared.length, AMAZON_STALKER.length);
  assert.equal(shared.surfaceCentreDepth, AMAZON_STALKER.surfaceCentreDepth);
  assert.equal(shared.radius, Math.max(7.8, 0.4 * AMAZON_STALKER.length));
  const model44 = stalkerNavigationBakeDimensions(
    { radius: 0.4 },
    { length: 44 },
  );
  assert.ok(Math.abs(model44.actualRadius - 17.6) < 1e-9);
  assert.equal(
    stalkerNavigationBakeDimensions({ radius: 0.4 }, { length: 44, radius: 19 })
      .radius,
    19,
  );
  assert.throws(
    () =>
      stalkerNavigationBakeDimensions(
        { radius: 0.4 },
        { length: 44, radius: 17.5 },
      ),
    /cannot shrink/,
  );
  assert.throws(
    () => stalkerNavigationBakeDimensions({ radius: NaN }),
    /finite model/,
  );
  assert.throws(() => stalkerNavigationBakeDimensions({}), /finite model/);
});

test("terrain signatures include actual contact bytes, indices, world transforms and ignore purely visual meshes", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const first = await stalkerTerrainSignature(fixture.root);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(await stalkerTerrainSignature(fixture.root), first);
  fixture.mesh.material.color.setHex(0x335577);
  fixture.mesh.visible = false;
  const decoration = new T.Mesh(new T.BoxGeometry(), fixture.mesh.material);
  fixture.root.add(decoration);
  t.after(() => decoration.geometry.dispose());
  assert.equal(await stalkerTerrainSignature(fixture.root), first);
  fixture.mesh.geometry.attributes.position.setY(0, -95);
  const raised = await stalkerTerrainSignature(fixture.root);
  assert.notEqual(raised, first);
  fixture.root.position.x = 0.125;
  const moved = await stalkerTerrainSignature(fixture.root);
  assert.notEqual(moved, raised);
  const index = fixture.mesh.geometry.index;
  [index.array[0], index.array[1]] = [index.array[1], index.array[0]];
  assert.notEqual(await stalkerTerrainSignature(fixture.root), moved);
});

test("geometry signatures hash the exact typed-array view, not unrelated backing bytes", async (t) => {
  const root = new T.Group(),
    backing = new Float32Array(20),
    positions = new Float32Array(backing.buffer, 12, 9),
    geometry = new T.BufferGeometry(),
    material = new T.MeshBasicMaterial();
  positions.set([0, 0, 0, 1, 0, 0, 0, 0, 1]);
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  const mesh = new T.Mesh(geometry, material);
  mesh.userData.terrainContact = true;
  root.add(mesh);
  t.after(() => {
    geometry.dispose();
    material.dispose();
  });
  const first = await stalkerTerrainSignature(root);
  backing[0] = 100;
  assert.equal(await stalkerTerrainSignature(root), first);
  positions[0] = 0.01;
  assert.notEqual(await stalkerTerrainSignature(root), first);
});

test("collider signatures retain real shape dimensions, order, rotation and duplicates", async () => {
  const a = {
      type: "box",
      x: 10,
      y: -40,
      z: -500,
      halfSize: new T.Vector3(2, 5, 8),
      rotation: new T.Quaternion(),
    },
    b = {
      type: "capsule",
      a: { x: 0, y: -70, z: -600 },
      b: { x: 10, y: -70, z: -600 },
      radius: 4,
    },
    first = await stalkerColliderSignature([a, b]);
  assert.equal(
    await stalkerColliderSignature(JSON.parse(JSON.stringify([a, b]))),
    first,
  );
  assert.notEqual(await stalkerColliderSignature([b, a]), first);
  assert.notEqual(await stalkerColliderSignature([a, b, b]), first);
  a.halfSize.x += 0.0001;
  const changed = await stalkerColliderSignature([a, b]);
  assert.notEqual(changed, first);
  a.rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), 0.2);
  assert.notEqual(await stalkerColliderSignature([a, b]), changed);
  await assert.rejects(
    stalkerColliderSignature([{ x: NaN, y: 0, z: 0, radius: 1 }]),
    /nonfinite/,
  );
});

test("an exact world uses baked connectivity while retaining runtime full-body checks", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const baked = await packed(fixture.root),
    nav = createStalkerNavigation({
      length: 52,
      surfaceCentreDepth: 6,
      radius: 15.6,
      heightAt: () => -100,
      baked,
    });
  t.after(nav.dispose);
  assert.equal(
    await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
    true,
  );
  assert.equal(nav.prepareSteps().next().done, true);
  assert.equal(nav.diagnostics.backend, "baked");
  assert.equal(nav.diagnostics.validatedRadius, 18.2);
  assert.equal(nav.points.length, 3);
  assert.equal(nav.edges.length, 2);
  assert.equal(nav.clearPose(new T.Vector3(-350, -80, -500)), true);
  assert.equal(
    nav.clearPose(new T.Vector3(-350, -99, -500)),
    false,
    "loading a graph never bypasses current terrain contact",
  );
  baked.points[0][0] = 999;
  baked.edges[0][0] = 999;
  assert.equal(nav.points[0].x, -350);
  assert.deepEqual(nav.edges[0], [0, 1]);
});

test("engine variants select only their own exact geometry and independently checksummed graph", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const colliders = [{ x: 25, y: -50, z: -500, radius: 2 }],
    primary = await packed(fixture.root, colliders),
    variantColliders = structuredClone(colliders);
  variantColliders[0].x += 1e-13;
  const variant = await packed(fixture.root, variantColliders);
  variant.points[0][0] += 2;
  variant.graphHash = await stalkerGraphSignature(
    variant.points,
    variant.edges,
  );
  variant.id = "independently-generated-engine";
  const baked = { ...primary, schema: 2, variants: [variant] };
  for (const [geometry, expectedX, expectedVariant] of [
    [colliders, primary.points[0][0], "primary"],
    [variantColliders, variant.points[0][0], variant.id],
  ]) {
    const nav = createStalkerNavigation({
      length: 52,
      radius: 15.6,
      surfaceCentreDepth: 6,
      baked,
    });
    t.after(nav.dispose);
    assert.equal(
      await nav.prepareBaked({
        terrainRoot: fixture.root,
        colliders: geometry,
      }),
      true,
    );
    assert.equal(nav.points[0].x, expectedX);
    assert.equal(nav.diagnostics.bakedVariant, expectedVariant);
    assert.equal(nav.prepareSteps().next().done, true);
  }
  const unknown = structuredClone(variantColliders);
  unknown[0].x += 1e-13;
  const rejected = createStalkerNavigation({
    length: 52,
    radius: 15.6,
    surfaceCentreDepth: 6,
    baked,
  });
  t.after(rejected.dispose);
  assert.equal(
    await rejected.prepareBaked({
      terrainRoot: fixture.root,
      colliders: unknown,
    }),
    false,
  );
  assert.equal(rejected.diagnostics.bakedRejected, "geometry-signature");
  assert.equal(
    rejected.points.length,
    0,
    "even an unregistered one-ulp world cannot borrow another graph",
  );
});

test("variant corruption, impossible routes, duplicate geometry and header changes retain safe rejection", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const primary = await packed(fixture.root, [
      { x: 0, y: -50, z: -500, radius: 2 },
    ]),
    variant = await packed(fixture.root);
  for (const mutation of [
    async (bake) => {
      bake.variants[0].points[0][0] += 1;
    },
    async (bake) => {
      bake.variants[0].points[0][0] = 1e9;
      bake.variants[0].graphHash = await stalkerGraphSignature(
        bake.variants[0].points,
        bake.variants[0].edges,
      );
    },
    async (bake) => {
      bake.variants[0].edges = [[0, 1]];
      bake.variants[0].graphHash = await stalkerGraphSignature(
        bake.variants[0].points,
        bake.variants[0].edges,
      );
    },
    async (bake) => {
      bake.variants.push(structuredClone(bake.variants[0]));
    },
    async (bake) => {
      bake.length = 53;
    },
    async (bake) => {
      bake.variants = Array.from({ length: 9 }, () => variant);
    },
  ]) {
    const baked = {
      ...structuredClone(primary),
      schema: 2,
      variants: [structuredClone(variant)],
    };
    await mutation(baked);
    const nav = createStalkerNavigation({
      length: 52,
      radius: 15.6,
      surfaceCentreDepth: 6,
      baked,
    });
    t.after(nav.dispose);
    assert.equal(
      await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
      false,
    );
    assert.equal(nav.points.length, 0);
  }
});

test("changed geometry, world schema, dimensions or corrupt graph reject the bake and preserve fallback", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const base = await packed(fixture.root);
  for (const [options, mutation] of [
    [{ radius: 18.3 }, () => {}],
    [{ length: 53 }, () => {}],
    [{ maxPitch: 0.5 }, () => {}],
    [{ surfaceCentreDepth: 8 }, () => {}],
    [
      {},
      (bake) => {
        bake.world = {
          ...bake.world,
          world: { ...bake.world.world, maxDepth: 901 },
        };
      },
    ],
    [
      {},
      (bake) => {
        bake.terrainHash = "0".repeat(64);
      },
    ],
    [
      {},
      (bake) => {
        bake.colliderHash = "0".repeat(64);
      },
    ],
    [
      {},
      (bake) => {
        bake.edges[0][0] = 100;
      },
    ],
    [
      {},
      (bake) => {
        bake.edges = [[0, 1]];
      },
    ],
  ]) {
    const baked = structuredClone(base);
    mutation(baked);
    const nav = createStalkerNavigation({
      length: 52,
      surfaceCentreDepth: 6,
      radius: 15.6,
      heightAt: () => -100,
      ...options,
      baked,
    });
    assert.equal(
      await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
      false,
    );
    assert.equal(nav.points.length, 0);
    nav.dispose();
  }
  const nav = createStalkerNavigation({
    length: 52,
    surfaceCentreDepth: 6,
    radius: 15.6,
    baked: { ...base, terrainHash: "stale" },
  });
  t.after(nav.dispose);
  assert.equal(
    await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
    false,
  );
  for (const _ of nav.prepareSteps()) {
  }
  assert.ok(nav.points.length > 100);
  assert.notEqual(nav.diagnostics.backend, "baked");
});

test("unavailable browser hashing and asynchronous disposal fall back safely", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const baked = await packed(fixture.root),
    nav = createStalkerNavigation({
      length: 52,
      surfaceCentreDepth: 6,
      radius: 15.6,
      baked,
    });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: {},
    });
    assert.equal(
      await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
      false,
    );
    assert.equal(nav.diagnostics.bakedRejected, "signature-unavailable");
  } finally {
    Object.defineProperty(globalThis, "crypto", descriptor);
  }
  const loading = nav.prepareBaked({
    terrainRoot: fixture.root,
    colliders: [],
  });
  nav.dispose();
  assert.equal(await loading, false);
  assert.equal(nav.points.length, 0);
});

test("finite but out-of-world points, impossible edges and duplicate links reject a correctly checksummed cache", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const base = await packed(fixture.root);
  for (const mutate of [
    (bake) => {
      bake.points[0][0] = 1e9;
    },
    (bake) => {
      bake.points[0][2] = -100;
    },
    (bake) => {
      bake.points[0][1] = 5;
    },
    (bake) => {
      bake.points[0][1] = -950;
    },
    (bake) => {
      bake.points[1][2] = -1000;
    },
    (bake) => {
      bake.points[1][1] = -150;
      bake.points[1][2] = -520;
    },
    (bake) => {
      bake.points[1][2] = -501;
    },
    (bake) => {
      bake.edges = [
        [0, 1],
        [1, 0],
        [1, 2],
      ];
    },
    (bake) => {
      bake.radius = Infinity;
    },
  ]) {
    const baked = structuredClone(base);
    mutate(baked);
    baked.graphHash = await stalkerGraphSignature(baked.points, baked.edges);
    const nav = createStalkerNavigation({
      length: 52,
      surfaceCentreDepth: 6,
      radius: 15.6,
      baked,
    });
    assert.equal(
      await nav.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
      false,
    );
    assert.equal(nav.points.length, 0);
    nav.dispose();
  }
});

test("graph checksum catches in-range accidental edits while coincident distinct nodes can remain connected", async (t) => {
  const fixture = terrain();
  t.after(fixture.dispose);
  const corrupt = await packed(fixture.root);
  corrupt.points[0][0] += 1;
  const rejected = createStalkerNavigation({
    length: 52,
    surfaceCentreDepth: 6,
    radius: 15.6,
    baked: corrupt,
  });
  t.after(rejected.dispose);
  assert.equal(
    await rejected.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
    false,
  );
  assert.equal(rejected.diagnostics.bakedRejected, "graph-signature");
  const allowed = await packed(fixture.root);
  allowed.points[1] = [...allowed.points[0]];
  allowed.points[1][3] = "same-position-distinct-id";
  allowed.edges = [
    [0, 2],
    [1, 2],
  ];
  allowed.graphHash = await stalkerGraphSignature(
    allowed.points,
    allowed.edges,
  );
  const accepted = createStalkerNavigation({
    length: 52,
    surfaceCentreDepth: 6,
    radius: 15.6,
    baked: allowed,
  });
  t.after(accepted.dispose);
  assert.equal(
    await accepted.prepareBaked({ terrainRoot: fixture.root, colliders: [] }),
    true,
  );
  assert.equal(accepted.points.length, 3);
});

const productionBake = async () =>
  JSON.parse(
    await readFile(
      new URL(
        "../src/assets/models/amazon_stalker_navigation.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

function assertSourceHashes(manifest) {
  assert.ok(
    manifest && typeof manifest === "object" && !Array.isArray(manifest),
  );
  assert.ok(Object.keys(manifest).length >= 15);
  for (const [path, hash] of Object.entries(manifest)) {
    assert.match(path, /^(src|scripts)\/[a-z0-9_./-]+$/);
    assert.ok(!path.split("/").includes(".."));
    assert.match(hash, /^[a-f0-9]{64}$/, path);
  }
  assert.match(manifest["src/amazon_ocean.js"], /^[a-f0-9]{64}$/);
}

test("the production graph retains historical generation/capture provenance and guarded geometry identities", async () => {
  const bake = await productionBake();
  assert.equal(bake.clearanceSchema, STALKER_NAVIGATION_SCHEMA);
  assert.equal(bake.schema, 2);
  assert.ok(bake.variants.length > 0 && bake.variants.length <= 8);
  assert.ok(bake.radius > 0 && Number.isFinite(bake.radius));
  assert.equal(bake.length, AMAZON_STALKER.length);
  assert.equal(bake.surfaceCentreDepth, AMAZON_STALKER.surfaceCentreDepth);
  assert.match(bake.terrainHash, /^[a-f0-9]{64}$/);
  assert.match(bake.colliderHash, /^[a-f0-9]{64}$/);
  assert.equal(
    await stalkerGraphSignature(bake.points, bake.edges),
    bake.graphHash,
  );
  const pairs = new Set([`${bake.terrainHash}/${bake.colliderHash}`]);
  const nodeVariants = { linux: 0, darwin: 0 };
  for (const variant of bake.variants) {
    const pair = `${variant.terrainHash}/${variant.colliderHash}`;
    assert.equal(
      pairs.has(pair),
      false,
      "each engine world must have one graph",
    );
    pairs.add(pair);
    assert.match(variant.terrainHash, /^[a-f0-9]{64}$/);
    assert.match(variant.colliderHash, /^[a-f0-9]{64}$/);
    assert.equal(
      await stalkerGraphSignature(variant.points, variant.edges),
      variant.graphHash,
    );
    assert.match(variant.provenance.physicalSnapshotSHA256, /^[a-f0-9]{64}$/);
    assertSourceHashes(variant.provenance.sourceHashes);
    assert.ok(Number.isFinite(Date.parse(variant.provenance.capturedAt)));
    assert.ok(variant.provenance.method.length > 0);
    if (variant.provenance.kind === "node-generation") {
      const provenance = variant.provenance,
        runtime = provenance.runtime;
      assert.match(runtime.node, /^v?22\.\d+\.\d+$/);
      assert.ok(runtime.v8.length > 0);
      assert.equal(Object.hasOwn(provenance, "userAgent"), false);
      assert.equal(Object.hasOwn(provenance, "browserVersion"), false);
      assert.ok(Number.isFinite(Date.parse(provenance.generatedAt)));
      assert.ok(
        Date.parse(provenance.generatedAt) >= Date.parse(provenance.capturedAt),
      );
      assert.match(provenance.generationPayloadSHA256, /^[a-f0-9]{64}$/);
      assert.match(provenance.auditSHA256, /^[a-f0-9]{64}$/);
      if (runtime.platform === "linux" && runtime.arch === "x64") {
        nodeVariants.linux++;
        assert.match(variant.id, /^node-linux-x64-[a-f0-9]{12}$/);
        const workflow = provenance.workflow;
        assert.match(String(workflow.runId), /^[1-9]\d*$/);
        assert.match(workflow.headSha, /^[a-f0-9]{40}$/);
        assert.equal(
          workflow.sourceCommit,
          "1ea6d0592223cf9acba8ae6fb8c64c1eee889355",
        );
        assert.equal(
          workflow.url,
          `https://github.com/stanatny/abyssal/actions/runs/${workflow.runId}`,
        );
        for (const field of [
          "originalAuditSHA256",
          "supplementalAuditSHA256",
          "restoredValidationSHA256",
        ])
          assert.match(provenance[field], /^[a-f0-9]{64}$/, field);
      } else if (runtime.platform === "darwin" && runtime.arch === "arm64") {
        nodeVariants.darwin++;
        assert.match(variant.id, /^node-darwin-arm64-[a-f0-9]{12}$/);
        const execution = provenance.execution;
        assert.equal(execution.kind, "local");
        assert.equal(Object.hasOwn(provenance, "workflow"), false);
        assert.equal(
          execution.sourceCommit,
          "1ea6d0592223cf9acba8ae6fb8c64c1eee889355",
        );
        assert.equal(execution.headSha, execution.sourceCommit);
        assert.match(execution.generatorSHA256, /^[a-f0-9]{64}$/);
        assert.equal(
          execution.generatorSHA256,
          provenance.sourceHashes[
            "scripts/prepare_amazon_stalker_navigation.mjs"
          ],
        );
        assert.match(execution.captureHelperSHA256, /^[a-f0-9]{64}$/);
      } else assert.fail("Unsupported Node generation runtime");
      // 每个 Node 图保留实际生成时的完整来源；不能拿旧引擎的图换一个签名。
      assert.equal(Object.keys(provenance.sourceHashes).length, 22);
      assert.deepEqual(
        Object.keys(provenance.sourceHashes).sort(),
        Object.keys(bake.primaryGeneration.reproductionSourceHashes).sort(),
      );
      for (const [path, expected] of Object.entries(provenance.sourceHashes)) {
        const bytes = await readFile(new URL(`../${path}`, import.meta.url));
        assert.equal(
          createHash("sha256").update(bytes).digest("hex"),
          expected,
          path,
        );
      }
      assert.deepEqual(Object.keys(provenance.configurationReferences), [
        "src/amazon_stalker_rules.js",
      ]);
      for (const [path, expected] of Object.entries(
        provenance.configurationReferences,
      )) {
        assert.match(expected, /^[a-f0-9]{64}$/);
        const bytes = await readFile(new URL(`../${path}`, import.meta.url));
        assert.equal(
          createHash("sha256").update(bytes).digest("hex"),
          expected,
          path,
        );
      }
    } else {
      assert.equal(
        variant.provenance.kind,
        undefined,
        "Unknown provenance kind",
      );
      assert.match(variant.provenance.captureSHA256, /^[a-f0-9]{64}$/);
      assert.ok(variant.provenance.userAgent.length > 0);
      assert.ok(variant.provenance.browserVersion.length > 0);
      assert.equal(
        variant.provenance.sourceHashes["src/amazon_ocean.js"],
        bake.primaryGeneration.reproductionSourceHashes["src/amazon_ocean.js"],
      );
    }
  }
  assert.ok(
    nodeVariants.linux > 0,
    "The production bake includes genuine Linux generation",
  );
  assert.ok(
    nodeVariants.darwin > 0,
    "The production bake includes genuine Mac Node22 generation",
  );
  assertSourceHashes(bake.reproductionSourceHashes);
  assertSourceHashes(bake.primaryGeneration.reproductionSourceHashes);
  assert.equal(bake.primaryGeneration.generatedAt, bake.generatedAt);
  assert.ok(Number.isFinite(Date.parse(bake.generatedAt)));
  assert.ok(Date.parse(bake.packagedAt) >= Date.parse(bake.generatedAt));
  // 动态海域装配可增添实例，但旧烘焙/捕获的来源身份必须保留原记录，不能伪称重新生成。
  const factory = "src/amazon_ocean.js";
  assert.equal(
    bake.reproductionSourceHashes[factory],
    bake.primaryGeneration.reproductionSourceHashes[factory],
  );
});

test("current geometry and solver sources retain their reproduction identities independently of dynamic ocean assembly", async (t) => {
  const bake = await productionBake();
  assertSourceHashes(bake.reproductionSourceHashes);
  // 工厂包含双兽等动态调度；其当前地形/碰撞兼容性由navigation.test中的
  // native-populated Amazon用生产prepareBaked精确哈希验证，不能靠更新旧来源哈希放行。
  // 其余记录的构造、净空和脚本输入继续逐字节核对，不放宽碰撞或图完整性。
  for (const [path, expected] of Object.entries(
    bake.reproductionSourceHashes,
  )) {
    if (path === "src/amazon_ocean.js") continue;
    let bytes = await readFile(new URL(`../${path}`, import.meta.url));
    if (path === "src/amazon_stalker_navigation.js") {
      // 新接口只服务运行时同步姿态回放；旧图的构造/净空/脚本身份仍逐字节核对。
      const source = bytes.toString("utf8");
      const start = source.indexOf("\n  function clearPoseTransition(");
      const end = source.indexOf("\n  function candidatePoints()", start);
      assert.ok(
        start > 0 && end > start,
        "One bounded runtime-only pose extension",
      );
      assert.equal(source.split("function clearPoseTransition(").length, 2);
      assert.equal(source.split("    clearPoseTransition,\n").length, 2);
      assert.equal(
        source.split('import { Vector3, Quaternion } from "three";').length,
        2,
      );
      const historical = (source.slice(0, start) + source.slice(end))
        .replace(
          'import { Vector3, Quaternion } from "three";',
          'import { Vector3 } from "three";',
        )
        .replace("    clearPoseTransition,\n", "");
      bytes = Buffer.from(historical, "utf8");
    }
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      expected,
      path,
    );
  }
  t.diagnostic(
    "Dynamic ocean assembly is validated by the production populated-world terrain/collider adoption test; source manifests remain historical provenance.",
  );
});
