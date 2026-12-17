import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import {
  loadAcceptedMariana,
  validateAcceptedMarianaSnapshot,
} from "./helpers/accepted_mariana_oracle.js";
import { createMarianaOceanAsync } from "../src/mariana_ocean.js";
import { marianaSeabedHeight } from "../src/mariana_config.js";
import { assertSeabedFloorRevision } from "./helpers/seabed_release_reference.js";

test("分片海沟保留已验收实体、障碍及本轮群落之外的近景数据", async (context) => {
  const oracle = await loadAcceptedMariana();
  context.after(() => oracle.dispose());
  const referenceParent = new THREE.Group();
  const reference = oracle.createOcean(referenceParent);
  context.after(() => reference.dispose());
  const parent = new THREE.Group();
  const ocean = await createMarianaOceanAsync(parent);
  context.after(() => ocean.dispose());
  // 比较同一真实姿态，而非旧工厂尚未刷新的海面单位矩阵缓存。
  ocean.root.updateMatrixWorld(true);
  reference.root.updateMatrixWorld(true);
  const hash = (value) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");
  // 认证基线 f2adc31 在同一 Node/Three 环境构造；保持逐字比较，避免跨运行时硬编码浮点哈希。
  // 变更的断崖、岩台和岩桥仍须保留相同的接触体数量、顺序与类型。
  const changedSite = (id) =>
    [
      "hydra_shoulder",
      "kraken_echo_gallery",
      "maja_fossil_garden",
      "leviathan_pressure_cathedral",
    ].some(
      (site) =>
        id?.startsWith(`landmark_${site}_`) ||
        id?.startsWith(`mariana_hf_strata_${site}_`),
    );
  const redrawnTerrain = (id) =>
    /^(trench_(side|back|front|strata)_|natural_passage_|layer_mariana_|mariana_outcrop_)/.test(
      id,
    ) || id === "landmark_hadal_warm_approach_wall_support";
  const revisedBuilding = (id) =>
    id?.startsWith("mariana_treasure_") ||
    id === "pineapple_house" ||
    /^mariana_bottom_refuge_[123]$/.test(id) ||
    /^refuge_(pineapple|stone|rock_house|restaurant|bank_|hf_|plinth|arch_|sponge|starfish|snail)/.test(
      id,
    );
  const acceptedCollider = (c) => !changedSite(c.id) && !revisedBuilding(c.id);
  const stableContacts = (o) =>
    o.colliders
      .filter(acceptedCollider)
      .map((c) => (redrawnTerrain(c.id) ? [c.type, c.id] : c));
  assert.equal(hash(stableContacts(ocean)), hash(stableContacts(reference)));
  assert.equal(hash(ocean.obstacles), hash(reference.obstacles));
  assert.equal(hash(ocean.landmarks), hash(reference.landmarks));
  const floorName = "mariana_lowest_ground";
  assertSeabedFloorRevision(
    ocean.root.getObjectByName(floorName),
    reference.root.getObjectByName(floorName),
    {
      region: "mariana",
      heightAt: marianaSeabedHeight,
      referenceHeightAt: reference.heightAt,
      maximumDelta: 2.1,
    },
  );
  assert.equal(
    ocean.root.getObjectByName(floorName).material.color.getHexString(),
    "9caaa0",
  );
  assert.equal(ocean.root.getObjectByName(floorName).material.roughness, 0.96);
  const currentFloorRoots = ocean.root.userData.marineAttachments.filter(
      (record) => record.host === floorName,
    ),
    priorFloorRoots = reference.root.userData.marineAttachments.filter(
      (record) => record.host === floorName,
    );
  assert.equal(currentFloorRoots.length, 720);
  assert.equal(currentFloorRoots.length, priorFloorRoots.length);
  for (let i = 0; i < currentFloorRoots.length; i++) {
    const row = currentFloorRoots[i],
      before = priorFloorRoots[i],
      [x, y, z] = row.root;
    assert.equal(x, before.root[0], `Floor attachment ${i}: fixed X`);
    assert.equal(z, before.root[2], `Floor attachment ${i}: fixed Z`);
    assert.ok(Math.abs(y - ocean.heightAt(x, z)) < 1e-4);
    assert.ok(
      Math.abs(
        y - before.root[1] - (ocean.heightAt(x, z) - reference.heightAt(x, z)),
      ) < 2e-4,
      `Floor attachment ${i}: only actual terrain-Y refitting`,
    );
    // 用最终三角面高度的局部梯度独立核验原有面法线，不能只删除变化字段。
    const epsilon = 1e-4,
      gx =
        (ocean.heightAt(x + epsilon, z) - ocean.heightAt(x - epsilon, z)) /
        (2 * epsilon),
      gz =
        (ocean.heightAt(x, z + epsilon) - ocean.heightAt(x, z - epsilon)) /
        (2 * epsilon),
      normal = new THREE.Vector3(-gx, 1, -gz).normalize(),
      actualNormal = new THREE.Vector3(...row.normal);
    assert.ok(Math.abs(actualNormal.length() - 1) < 1e-10);
    assert.ok(normal.distanceTo(actualNormal) < 2e-4);
  }
  // 岩壁群落重贴新网格；校验宿主、类型、数量和比例，海底群落仍逐坐标校验。
  const stableAttachments = (o) =>
    o.root.userData.marineAttachments.map((record) => {
      if (
        !/^trench_(side|front|back)_/.test(record.host) &&
        record.host !== floorName
      )
        return record;
      const { root, normal, ...fixed } = record;
      return fixed;
    });
  assert.equal(
    hash(stableAttachments(ocean)),
    hash(stableAttachments(reference)),
  );

  const geometryHash = (root, legacy = false, rows) => {
    const digest = createHash("sha256");
    root.traverse((node) => {
      if (!node.isMesh) return;
      const nodeHash = createHash("sha256");
      const record = (value) => {
        digest.update(value);
        nodeHash.update(value);
      };
      if (node.name === floorName) return;
      // 独立验收的藏宝室有自己的实体覆盖；其余海域保留冻结对照。
      for (let p = node.parent; p; p = p.parent)
        if (["mariana_bottom_refuge", "seabed_deposits"].includes(p.name))
          return;
      if (
        node.userData.pitSector ||
        node.name.startsWith("trench_layer_") ||
        node.parent?.name.startsWith("trench_spur_") ||
        node.name === "mariana_landmark_hadal_warm_approach_stone"
      )
        return;
      // 四个深层地标各有独立的逐面接触与摆放验收。
      if (
        [
          "hydra_shoulder",
          "kraken_echo_gallery",
          "maja_fossil_garden",
          "leviathan_pressure_cathedral",
        ].some((site) => node.parent?.name === `mariana_landmark_${site}`)
      )
        return;
      // 只排除本批自然群落和小型化石，冻结基线本身不得改写。
      if (
        node.name.startsWith("mariana_hf_colony_") ||
        node.name.startsWith("mariana_hf_fossils_")
      )
        return;
      if (
        legacy &&
        (node.name === "mariana_living_reef" ||
          (node.parent?.name.startsWith("trench_ecology_") &&
            node === node.parent.children[1]))
      )
        return;
      let geometry = node.geometry;
      // 只裁掉旧合批尾部七个扇形及其亮色中脊，大型雕塑和矿脉仍逐顶点比较。
      if (legacy && /^mariana_landmark_.*_(relief|inlay)$/.test(node.name)) {
        const inlay = node.name.endsWith("_inlay");
        const count =
          geometry.attributes.position.count - 7 * (inlay ? 68 : 150);
        assert.ok(count >= 0);
        if (!count) return;
        const trimmed = new THREE.BufferGeometry();
        for (const [key, attribute] of Object.entries(geometry.attributes))
          trimmed.setAttribute(
            key,
            new THREE.BufferAttribute(
              attribute.array.slice(0, count * attribute.itemSize),
              attribute.itemSize,
              attribute.normalized,
            ),
          );
        trimmed.setIndex(
          new THREE.BufferAttribute(
            geometry.index.array.slice(
              0,
              geometry.index.count - 7 * (inlay ? 110 : 296) * 3,
            ),
            1,
          ),
        );
        geometry = trimmed;
      }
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
            roughness: node.material.roughness,
          },
        }),
      );
      for (const name of Object.keys(geometry.attributes).sort()) {
        record(name);
        record(Buffer.from(geometry.attributes[name].array.buffer));
      }
      if (geometry.index) record(Buffer.from(geometry.index.array.buffer));
      if (node.isInstancedMesh) {
        // 生物和小岩石的局部几何保持精确，仅允许原实例随宿主重新贴壁。
        if (!/^trench_(ecology|marine)_/.test(node.parent?.name))
          record(Buffer.from(node.instanceMatrix.array.buffer));
        if (node.instanceColor)
          record(Buffer.from(node.instanceColor.array.buffer));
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
        instanceHash:
          node.instanceMatrix &&
          createHash("sha256")
            .update(Buffer.from(node.instanceMatrix.array.buffer))
            .digest("hex"),
        hash: nodeHash.digest("hex"),
      });
    });
    return digest.digest("hex");
  };
  const currentRows = [],
    priorRows = [];
  const actualGeometry = geometryHash(ocean.root, false, currentRows),
    priorGeometry = geometryHash(reference.root, true, priorRows);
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

test("深层分片构造中断释放半成品，已完成的子模块不留在父场景", async () => {
  const parent = new THREE.Group();
  await assert.rejects(
    createMarianaOceanAsync(parent, {
      onStep(label) {
        if (label === "landmark")
          throw new Error("Injected construction failure");
      },
    }),
    /Injected construction failure/,
  );
  assert.equal(parent.children.length, 0);
});

test("冻结海沟基线拒绝改写源码或伪造的逐文件哈希", () => {
  const snapshot = JSON.parse(
    readFileSync(
      new URL("./fixtures/accepted_mariana_v0_11_5.json", import.meta.url),
      "utf8",
    ),
  );
  validateAcceptedMarianaSnapshot(snapshot);
  snapshot.sources["mariana_ocean.js"].source += "\n// forged baseline\n";
  assert.throws(
    () => validateAcceptedMarianaSnapshot(snapshot),
    /source integrity/,
  );
  snapshot.sources["mariana_ocean.js"].sha256 = createHash("sha256")
    .update(snapshot.sources["mariana_ocean.js"].source)
    .digest("hex");
  assert.throws(
    () => validateAcceptedMarianaSnapshot(snapshot),
    /dependency integrity/,
  );
});
