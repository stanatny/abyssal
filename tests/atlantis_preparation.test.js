import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import {
  loadAcceptedAtlantis,
  validateAcceptedAtlantisSnapshot,
} from "./helpers/accepted_atlantis_oracle.js";
import { cityArchitecture } from "../src/atlantis_architecture.js";
import { atlantisMaterials } from "../src/atlantis_art_geometry.js";
import { createAtlantisOceanAsync } from "../src/atlantis_ocean.js";
import {
  atlantisNaturalSeabedHeight,
  atlantisSeabedHeight,
} from "../src/atlantis_terrain.js";
import { seabedBaseHeight } from "../src/ocean.js";
import { assertNumericReference } from "./helpers/bermuda_numeric_reference.js";
import {
  assertGroundedOutcropMatrices,
  assertSeabedFloorRevision,
} from "./helpers/seabed_release_reference.js";

test("分片古城保留已验收版本的全部实体、障碍及近景模型数据", async (context) => {
  const oracle = await loadAcceptedAtlantis();
  context.after(() => oracle.dispose());
  const referenceParent = new THREE.Group();
  const reference = oracle.createOcean(referenceParent);
  context.after(() => reference.dispose());
  const parent = new THREE.Group();
  const ocean = await createAtlantisOceanAsync(parent);
  context.after(() => ocean.dispose());
  // 新底栖层构造会预先刷新矩阵；冻结旧工厂也须先应用真实姿态，不能拿惰性单位矩阵作基线。
  ocean.root.updateMatrixWorld(true);
  reference.root.updateMatrixWorld(true);
  // 认证基线 3292104 在同一 Node/Three 环境构造；保持逐字比较，避免跨运行时硬编码浮点哈希。
  const movable = (c) =>
    /poseidon_(right_upper_arm|right_forearm|right_hand|trident)/.test(c.kind);
  // 举戟实例的活动胶囊另由姿态测试覆盖，其他历史城邦碰撞逐字保留。
  const stableCurrent = ocean.colliders.filter(
      (c) => c.kind !== "atlantis_waterwheel" && !movable(c),
    ),
    stableReference = reference.colliders.filter((c) => !movable(c));
  const groundedReference = stableReference.map((row) =>
    row.kind === "atlantis_reef"
      ? {
          ...row,
          y:
            row.y +
            atlantisSeabedHeight(row.x, row.z) -
            reference.heightAt(row.x, row.z),
        }
      : row,
  );
  assertNumericReference(stableCurrent, groundedReference, {
    label: "Frozen Atlantis solids with exact outer reef floor-Y adaptation",
    toleranceFor: (path) => {
      const match = path.match(/^\/(\d+)\/y$/);
      return match && stableReference[Number(match[1])].kind === "atlantis_reef"
        ? 1e-10
        : 0;
    },
  });
  // 固定南侧沉物必须恢复全部原始实体与坡向，不豁免 XZ、朝向或尺寸。
  assert.deepEqual(ocean.outskirts.colliders, reference.outskirts.colliders);
  assert.deepEqual(ocean.outskirts.obstacles, reference.outskirts.obstacles);
  const reefAt = new Map(
    stableReference
      .filter((row) => row.kind === "atlantis_reef")
      .map((row) => [`${row.x},${row.z}`, row]),
  );
  assert.equal(
    ocean.city.barriers.length,
    reference.colliders.filter(movable).length,
  );
  assertNumericReference(
    ocean.obstacles,
    reference.obstacles.map((row) =>
      reefAt.has(`${row.x},${row.z}`)
        ? {
            ...row,
            y:
              row.y +
              atlantisSeabedHeight(row.x, row.z) -
              reference.heightAt(row.x, row.z),
          }
        : row,
    ),
    {
      label: "Frozen Atlantis obstacles with exact reef floor-Y adaptation",
      toleranceFor: (path) => {
        const match = path.match(/^\/(\d+)\/y$/),
          row = match && reference.obstacles[Number(match[1])];
        return row && reefAt.has(`${row.x},${row.z}`) ? 1e-10 : 0;
      },
    },
  );
  assert.equal(ocean.city.stats.colliders + ocean.city.barriers.length, 20964);
  assertGroundedOutcropMatrices(ocean.root, ocean.colliders);
  assertGroundedOutcropMatrices(reference.root, reference.colliders);
  const floorName = "atlantis_pearl_slate_seabed";
  assertSeabedFloorRevision(
    ocean.root.getObjectByName(floorName),
    reference.root.getObjectByName(floorName),
    {
      region: "atlantis",
      heightAt: atlantisSeabedHeight,
      referenceHeightAt: reference.heightAt,
      maximumDelta: 2.1,
      normalMode: "sampler",
      allowCellDiagonal: true,
    },
  );
  // 已验收布局快照保持冻结；豁免已替换建筑/纪念碑以及本次任务道具外观。
  // 建筑碰撞逐字一致；未替换建筑与原方尖碑刻痕继续逐字比较。
  const geometryDigest = (g) => {
    const h = createHash("sha256");
    for (const key of Object.keys(g.attributes).sort()) {
      h.update(key);
      h.update(Buffer.from(g.attributes[key].array.buffer));
    }
    if (g.index) h.update(Buffer.from(g.index.array.buffer));
    return h.digest("hex");
  };
  const replacedObelisk = new Set(
    cityArchitecture("obelisk")
      .parts.filter((p) => p.material !== atlantisMaterials().guideTeal)
      .map((p) => geometryDigest(p.geometry)),
  );
  const replacedCivic = new Set(
    [
      "temple",
      "rotunda",
      "gateway",
      "courtyard",
      "villa",
      "stoa",
      "tower",
    ].flatMap((kind) =>
      cityArchitecture(kind).parts.map((p) => geometryDigest(p.geometry)),
    ),
  );
  const geometryHash = (root, rows) => {
    const digest = createHash("sha256");
    root.traverse((node) => {
      if (!node.isMesh) return;
      const nodeHash = createHash("sha256");
      const record = (value) => {
        digest.update(value);
        nodeHash.update(value);
      };
      if (node.name === floorName) return;
      // 任务道具由独立几何/铰链/拾取测试覆盖；圣珠、封印和旧基座仍逐字比较。
      let ancestor = node.parent;
      while (ancestor) {
        if (
          [
            "seabed_deposits",
            "atlantis_waterwheel_gate",
            "atlantis_light_seal",
            // 新增的纯显示远景单独验证预算与覆盖，近景仍逐字比对。
            "atlantis_distant_city",
            "poseidon_monument",
          ].includes(ancestor.name)
        )
          return;
        // 家具仅替换皮肤；完整实体仍与冻结基线逐字比较，独立射线/生命周期测试覆盖拟合。
        if (ancestor.userData.furnitureStats) return;
        if (ancestor.name === "atlantis_conch_key_and_inscriptions") return;
        if (
          ancestor.name === "poseidon_sacred_pearl" &&
          ![
            "carved_octagonal_dais",
            "pearl_dais_upper",
            "dais_bronze_inlay",
            "sacred_pearl",
            "guardian_seal",
            "pearl_orbit",
          ].includes(node.name)
        )
          return;
        ancestor = ancestor.parent;
      }
      const geometry = node.geometry;
      if (
        node.parent?.name === "poseidon_monument" ||
        node.parent?.name === "atlantis_poseidon_temple" ||
        node.material.name === "atlantis_obelisk_hf_stone" ||
        replacedObelisk.has(geometryDigest(geometry)) ||
        geometry.name.startsWith("civic_") ||
        geometry.name.startsWith("neighborhood_") ||
        replacedCivic.has(geometryDigest(geometry))
      )
        return;
      record(
        JSON.stringify({
          name: node.name,
          matrix: node.matrix.toArray(),
          position: node.position.toArray(),
          scale: node.scale.toArray(),
          quaternion: node.quaternion.toArray(),
          material: {
            color: node.material.color?.getHexString(),
            emissive: node.material.emissive?.getHexString(),
            // 仅共享石材的表面响应属于本次材质修订，保留其他材质比较。
            roughness:
              node.material === atlantisMaterials().marble
                ? 0.78
                : node.material === atlantisMaterials().bronze
                  ? 0.46
                  : node.material.roughness,
          },
        }),
      );
      for (const name of Object.keys(geometry.attributes).sort()) {
        record(name);
        record(Buffer.from(geometry.attributes[name].array.buffer));
      }
      if (geometry.index) record(Buffer.from(geometry.index.array.buffer));
      if (node.isInstancedMesh) {
        const matrices = node.instanceMatrix.array.slice();
        if (node.parent?.name === "atlantis_outcrop_clusters")
          for (let i = 0; i < node.count; i++) matrices[i * 16 + 13] = 0;
        record(Buffer.from(matrices.buffer));
      }
      rows?.push({
        name: node.name,
        parent: node.parent?.name,
        type: geometry.type,
        vertices: geometry.attributes.position.count,
        instances: node.count,
        position: node.position.toArray(),
        material: node.material.name,
        color: node.material.color?.getHexString(),
        roughness: node.material.roughness,
        attributes: Object.fromEntries(
          Object.entries(geometry.attributes).map(([key, value]) => [
            key,
            createHash("sha256")
              .update(Buffer.from(value.array.buffer))
              .digest("hex"),
          ]),
        ),
        hash: nodeHash.digest("hex"),
      });
    });
    return digest.digest("hex");
  };
  const currentRows = [],
    priorRows = [];
  const actualGeometry = geometryHash(ocean.root, currentRows),
    priorGeometry = geometryHash(reference.root, priorRows);
  assert.equal(
    actualGeometry,
    priorGeometry,
    JSON.stringify({
      counts: [currentRows.length, priorRows.length],
      firstDifferences: currentRows
        .map((row, i) => ({ current: row, prior: priorRows[i] }))
        .filter(({ current, prior }) => current.hash !== prior?.hash)
        .slice(0, 8),
    }),
  );
  reference.dispose();
  oracle.dispose();
  ocean.dispose();
  ocean.dispose();
  assert.equal(parent.children.length, 0);
});

test("Fixed Atlantis surfaces preserve original paved normal stencils and complete southern outskirts supports", () => {
  for (const x of [-275.05, -275, 0, 275, 275.05])
    for (const z of [-1080.05, -1080, -600, -100, -99.95])
      assert.equal(atlantisNaturalSeabedHeight(x, z), seabedBaseHeight(x, z));
  for (const [index, x] of [
    -248, -180, -110, -40, 40, 110, 180, 248,
  ].entries()) {
    const z = -1112 - (index % 2) * 8;
    for (const dx of [-12, -5.4, -3, 0, 3, 5.4, 12])
      for (const dz of [-12, -5.4, -3, 0, 3, 5.4, 12])
        assert.equal(
          atlantisNaturalSeabedHeight(x + dx, z + dz),
          seabedBaseHeight(x + dx, z + dz),
        );
  }
});

test("深层分片构造中断释放半成品，已完成的子模块不留在父场景", async () => {
  const parent = new THREE.Group();
  await assert.rejects(
    createAtlantisOceanAsync(parent, {
      onStep(label) {
        if (label === "residential-district")
          throw new Error("Injected construction failure");
      },
    }),
    /Injected construction failure/,
  );
  assert.equal(parent.children.length, 0);
});

test("冻结古城基线拒绝改写源码或伪造的逐文件哈希", () => {
  const snapshot = JSON.parse(
    readFileSync(
      new URL("./fixtures/accepted_atlantis_v0_8_0_base.json", import.meta.url),
      "utf8",
    ),
  );
  validateAcceptedAtlantisSnapshot(snapshot);
  snapshot.sources["atlantis_ocean.js"].source += "\n// forged baseline\n";
  assert.throws(
    () => validateAcceptedAtlantisSnapshot(snapshot),
    /source integrity/,
  );
  snapshot.sources["atlantis_ocean.js"].sha256 = createHash("sha256")
    .update(snapshot.sources["atlantis_ocean.js"].source)
    .digest("hex");
  assert.throws(
    () => validateAcceptedAtlantisSnapshot(snapshot),
    /dependency integrity/,
  );
});
