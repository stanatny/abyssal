import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { StaticSceneGroup } from "../src/static_scene_group.js";
import {
  createAmazonFoliageHabitat,
  amazonFoliageSeedClearances,
  amazonFoliageSeedProtection,
  amazonCreepingPatchScale,
  amazonFoliageLowRows,
} from "../src/amazon_foliage_habitat.js";
import { seedRunCourse } from "../src/amazon_seed_run.js";
import { createAmazonPlantSurface } from "../src/amazon_plant_surface.js";
import {
  AMAZON_FOLIAGE_KINDS,
  acquireAmazonFoliage,
} from "../src/amazon_foliage_hf.js";
import {
  AMAZON_WORLD as W,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "../src/amazon_config.js";

let fixture;

test("all four real seed courses retain local bed, plug, inlet and upper-water fruit windows", () => {
  const volumes = amazonFoliageSeedClearances();
  assert.equal(volumes.length, 20);
  assert.equal(volumes.filter((v) => v.kind === "bed").length, 8);
  assert.equal(volumes.filter((v) => v.kind === "plug").length, 4);
  assert.equal(volumes.filter((v) => v.kind === "inlet").length, 4);
  assert.equal(volumes.filter((v) => v.kind === "fruit").length, 4);
  for (const side of [-1, 1])
    for (const variant of [0, 1]) {
      const course = seedRunCourse(side, variant),
        prefix = `${side}:${variant}`;
      course.beds.forEach((bed, i) => {
        const volume = volumes.find((v) => v.id === `${prefix}:bed:${i}`);
        assert.equal(volume.x, bed.x);
        assert.equal(volume.z, bed.z);
        assert.equal(volume.radius, i ? 24 : 18);
      });
      const plug = volumes.find((v) => v.id === `${prefix}:plug`),
        inlet = volumes.find((v) => v.id === `${prefix}:inlet`),
        fruit = volumes.find((v) => v.id === `${prefix}:fruit`);
      assert.equal(plug.radius, 16);
      assert.equal(plug.x, course.plug.x);
      assert.equal(plug.z, course.plug.z);
      assert.deepEqual(
        [inlet.ax, inlet.az, inlet.bx, inlet.bz],
        [course.plug.x, course.plug.z, course.beds[0].x, course.beds[0].z],
      );
      assert.equal(inlet.radius, 12);
      assert.equal(fruit.minY, -16);
      assert.equal(fruit.maxY, 5);
    }
});

test("seed clearance rejects real overhanging envelopes and rounded inlet contacts, not only root centers", () => {
  const bed = amazonFoliageSeedClearances().find((v) => v.kind === "bed"),
    b = (x0, z0, x1, z1) =>
      new THREE.Box3(
        new THREE.Vector3(x0, -90, z0),
        new THREE.Vector3(x1, -60, z1),
      );
  assert.ok(
    amazonFoliageSeedProtection(
      b(bed.x + 17, bed.z - 1, bed.x + 35, bed.z + 1),
      [bed],
    ),
    "an outside root with leaves inside the glade must be excluded",
  );
  assert.equal(
    amazonFoliageSeedProtection(
      b(bed.x + 18.01, bed.z - 1, bed.x + 35, bed.z + 1),
      [bed],
    ),
    null,
  );
  assert.equal(
    amazonFoliageSeedProtection(
      b(bed.x + 12.8, bed.z + 12.8, bed.x + 14, bed.z + 14),
      [bed],
    ),
    null,
    "rounded glades must not become oversized square exclusions",
  );
  const inlet = {
    id: "test",
    shape: "capsule",
    ax: 0,
    az: 0,
    bx: 40,
    bz: 0,
    radius: 12,
  };
  assert.ok(amazonFoliageSeedProtection(b(19, 11.9, 21, 12.1), [inlet]));
  assert.ok(amazonFoliageSeedProtection(b(19, -0.1, 21, 0.1), [inlet]));
  assert.equal(
    amazonFoliageSeedProtection(b(-11, 11, -10, 12), [inlet]),
    null,
    "a capsule endpoint remains round",
  );
});

test("fruit drift clearances protect the pickup water column while preserving foliage on the bed below", () => {
  for (const fruit of amazonFoliageSeedClearances().filter(
    (v) => v.kind === "fruit",
  )) {
    const x = (fruit.minX + fruit.maxX) / 2,
      z = (fruit.minZ + fruit.maxZ) / 2,
      canopy = new THREE.Box3(
        new THREE.Vector3(x - 1, -17, z - 1),
        new THREE.Vector3(x + 1, -10, z + 1),
      ),
      bed = new THREE.Box3(
        new THREE.Vector3(x - 1, -100, z - 1),
        new THREE.Vector3(x + 1, -50, z + 1),
      );
    assert.ok(amazonFoliageSeedProtection(canopy, [fruit]));
    assert.equal(amazonFoliageSeedProtection(bed, [fruit]), null);
  }
});

test("actual wide creeping proportions keep tangent width on steep banks without world-Y shrinking", () => {
  const source = new THREE.Box3(
    new THREE.Vector3(-1.98, 0, -0.33),
    new THREE.Vector3(0.72, 1, 2.48),
  );
  const scale = amazonCreepingPatchScale(source, 11.24, 4.5);
  assert.ok(Math.abs(scale - 4) < 1e-8);
  for (const slope of [0, 1, 5, 10, 18]) {
    const normal = new THREE.Vector3(-slope, 1, 0).normalize();
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(0, -400, 0),
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        normal,
      ),
      new THREE.Vector3(scale, scale, scale),
    );
    for (const x of [source.min.x, source.max.x])
      for (const y of [0, 1])
        for (const z of [source.min.z, source.max.z]) {
          const p = new THREE.Vector3(x, y, z).applyMatrix4(matrix);
          const normalGrowth =
            (p.y - (-400 + slope * p.x)) / Math.hypot(1, slope);
          assert.ok(Math.abs(normalGrowth - y * scale) < 1e-8);
        }
    assert.equal(amazonCreepingPatchScale(source, 11.24, 4.5), scale);
  }
  const rows = amazonFoliageLowRows();
  assert.ok(rows.length > 250);
  assert.equal(new Set(rows).size, rows.length);
  assert.ok(
    rows.slice(0, 7).every((z, i, a) => !i || Math.abs(z - a[i - 1]) > 250),
  );
});

function habitat() {
  if (fixture) return fixture;
  const fieldResources = new Set(),
    resources = new Set(),
    root = new THREE.Group(),
    chunks = [],
    clock = { value: 0 },
    surface = createAmazonPlantSurface(fieldResources),
    acquired = [],
    steps = createAmazonFoliageHabitat(root, resources, chunks, {
      surface,
      clock,
      acquire(kind) {
        const asset = acquireAmazonFoliage(kind);
        acquired.push(asset);
        return asset;
      },
    });
  let step,
    yields = 0;
  do {
    step = steps.next();
    if (!step.done) yields++;
  } while (!step.done);
  fixture = {
    fieldResources,
    resources,
    root,
    chunks,
    clock,
    surface,
    acquired,
    yields,
    ...step.value,
  };
  return fixture;
}

after(() => {
  if (!fixture) return;
  for (const resource of fixture.resources) resource.dispose?.();
  for (const resource of fixture.fieldResources) resource.dispose?.();
});

function ceiling(x, z, shore) {
  const cap = amazonIslandBounds(z);
  return cap && x > cap.left && x < cap.right
    ? amazonIslandCeiling(x, z)
    : shore
      ? Infinity
      : W.surfaceY;
}

function tierMeshes() {
  return habitat().staticRoot.children.map((group) => {
    assert.equal(group.children.length, 2);
    const near = group.children.find((mesh) => mesh.name.endsWith("_near")),
      far = group.children.find((mesh) => mesh.name.endsWith("_far"));
    assert.ok(near?.isInstancedMesh && far?.isInstancedMesh);
    return { group, near, far };
  });
}

test("HF habitat borrows one bed field and uses actual six-family paired assets within construction budgets", (t) => {
  const f = habitat(),
    kinds = new Set(),
    identicalTiersChecked = new Set();
  let low = 0,
    shore = 0,
    high = 0;
  for (const { near, far } of tierMeshes()) {
    const layer = near.userData.foliageLayer;
    kinds.add(near.userData.foliageKind);
    if (layer === "high") high += near.count;
    else if (layer === "shore") shore += near.count;
    else low += near.count;
    assert.equal(near.count, far.count);
    assert.equal(
      near.geometry,
      f.acquired.find((asset) => asset.kind === near.userData.foliageKind)
        .geometry,
    );
    assert.equal(
      far.geometry,
      f.acquired.find((asset) => asset.kind === near.userData.foliageKind)
        .farGeometry,
    );
    assert.notEqual(near.geometry, far.geometry);
    assert.ok(far.geometry.index.count <= near.geometry.index.count);
    if (
      far.geometry.index.count === near.geometry.index.count &&
      !identicalTiersChecked.has(near.userData.foliageKind)
    ) {
      // 细茎花穗保留同一几何，远档仅降低贴图；不能冒充面数减半。
      identicalTiersChecked.add(near.userData.foliageKind);
      for (const name of ["position", "normal", "uv"])
        assert.deepEqual(
          far.geometry.attributes[name].array,
          near.geometry.attributes[name].array,
        );
      assert.deepEqual(far.geometry.index.array, near.geometry.index.array);
    }
    assert.equal(near.userData.softVegetation, true);
    assert.equal(far.userData.softVegetation, true);
    assert.equal(near.material.transparent, false);
    assert.equal(near.material.metalness, 0);
    assert.ok(near.material.roughness >= 0.9);
    assert.equal(near.material.emissive.getHex(), 0);
  }
  assert.deepEqual([...kinds].sort(), [...AMAZON_FOLIAGE_KINDS].sort());
  assert.ok(
    low > 0 && high > 0 && shore > 0,
    "all three habitat layers must exist",
  );
  assert.ok(
    low + shore <= 35000 && high <= 6500,
    "actual HF meshes cannot inherit the old 120k-root carpet",
  );
  assert.equal(f.stats.lowCount, low);
  assert.equal(f.stats.shoreCount, shore);
  assert.equal(f.stats.highCount, high);
  assert.equal(f.stats.batchCount, f.chunks.length);
  assert.ok(f.yields > 100, "expensive complete fits remain cooperative");
  assert.ok(
    ![...f.resources].some((resource) => resource.isTexture),
    "the provided shared heightfield must not be rebuilt",
  );
  t.diagnostic(
    JSON.stringify({
      low,
      shore,
      high,
      deep: f.stats.deepCount,
      batches: f.stats.batchCount,
      kinds: f.stats.kinds,
      protectedExclusions: f.stats.protectedExclusions,
      protectedExclusionsByLayer: f.stats.protectedExclusionsByLayer,
      assets: f.acquired.map((asset) => ({
        kind: asset.kind,
        near: asset.geometry.index.count / 3,
        far: asset.farGeometry.index.count / 3,
      })),
    }),
  );
});

test("all actual root anchors retain bed contact, shallow emergent restriction and the high-free spawning core", () => {
  const f = habitat(),
    matrix = new THREE.Matrix4(),
    root = new THREE.Vector3(),
    floor = {};
  for (const { near, far } of tierMeshes()) {
    assert.deepEqual(near.instanceMatrix.array, far.instanceMatrix.array);
    assert.deepEqual(near.instanceColor.array, far.instanceColor.array);
    for (let i = 0; i < near.count; i++) {
      near.getMatrixAt(i, matrix);
      root.setFromMatrixPosition(matrix);
      const bed = f.surface.sample(root.x, root.z, floor),
        column = [0, 4, 8].map((start) =>
          Math.hypot(...matrix.elements.slice(start, start + 3)),
        );
      assert.ok(
        Math.abs(root.y - bed.y - 0.045) < 0.00008,
        `bed root ${root.toArray()}`,
      );
      assert.ok(
        Math.max(...column) - Math.min(...column) < 0.000004,
        "HF proportions are preserved by uniform scale",
      );
      if (near.userData.foliageKind === "creeping_patch") {
        const asset = f.acquired.find((item) => item.kind === "creeping_patch"),
          normalHeight = column[0] * asset.bounds.max.y;
        assert.ok(normalHeight >= 1.1999 && normalHeight <= 4.5001);
        assert.ok(Math.hypot(bed.dx, bed.dz) <= 1.2001);
      }
      if (near.userData.foliageLayer === "high")
        assert.ok(Math.hypot(root.x, root.z - 75) >= 74);
      if (["arrowleaf", "sedge"].includes(near.userData.foliageKind)) {
        assert.equal(near.userData.foliageLayer, "shore");
        assert.ok(W.surfaceY - bed.y <= 12.0001);
        assert.ok(W.surfaceY - bed.y >= -8.0001);
        assert.ok(
          Math.hypot(bed.dx, bed.dz) <= 0.20001,
          "emergents use actual gentle shallow bank landings",
        );
        assert.ok(
          matrix.elements[5] / column[1] >= 1 / Math.hypot(1, 0.2) - 0.00001,
          "shore stalks retain a near world-up root axis",
        );
        assert.equal(
          near.userData.terrainConforming,
          false,
          "shore stalks cannot be bent down a steep edge by the low-bed warp",
        );
      } else assert.notEqual(near.userData.foliageLayer, "shore");
      const color = i * 3,
        rgb = near.instanceColor.array.slice(color, color + 3);
      assert.ok(rgb[0] >= 0.829 && rgb[0] <= 0.981);
      assert.equal(rgb[0], rgb[1]);
      assert.equal(rgb[1], rgb[2]);
    }
  }
});

test("both actual tiers fit complete sampled leaf geometry, wind extremes and their own conservative visible bounds", () => {
  const f = habitat(),
    matrix = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    root = new THREE.Vector3(),
    bed = {},
    at = {},
    checkedKinds = new Set(),
    checkedLayers = new Set(),
    sampled = new Map();
  let checked = 0;
  for (const { near, far } of tierMeshes()) {
    const key = `${near.userData.foliageKind}:${near.userData.foliageLayer}`,
      n = sampled.get(key) ?? 0;
    if (n >= 2 && !near.userData.deepCanopy) continue;
    sampled.set(key, n + 1);
    // 各物种/层取两批及全部深冠；每株检查全部HF顶点，不用包围盒冒充叶面证据。
    const indices = [
      ...new Set([0, Math.floor(near.count / 2), near.count - 1]),
    ];
    for (const mesh of [near, far]) {
      const low = mesh.userData.foliageLayer === "low",
        shore = mesh.userData.foliageLayer === "shore",
        vertices = mesh.geometry.attributes.position;
      checkedKinds.add(mesh.userData.foliageKind);
      checkedLayers.add(mesh.userData.foliageLayer);
      for (const i of indices) {
        mesh.getMatrixAt(i, matrix);
        root.setFromMatrixPosition(matrix);
        f.surface.sample(root.x, root.z, bed);
        const scale = Math.hypot(
          matrix.elements[0],
          matrix.elements[1],
          matrix.elements[2],
        );
        for (let j = 0; j < vertices.count; j++)
          for (const phase of [-1, 0, 1]) {
            p.fromBufferAttribute(vertices, j);
            p.x +=
              ((phase * (low ? 0.025 : 0.12)) / scale) *
              THREE.MathUtils.clamp((p.y - 0.08) / 0.92, 0, 1) ** 2;
            p.applyMatrix4(matrix);
            const floor = f.surface.sample(p.x, p.z, at).y;
            if (low) {
              const warp =
                floor -
                (bed.y + bed.dx * (p.x - root.x) + bed.dz * (p.z - root.z));
              if (mesh.userData.foliageKind === "creeping_patch") {
                const asset = f.acquired.find(
                  (item) => item.kind === "creeping_patch",
                );
                assert.ok(
                  Math.abs(warp) <=
                    Math.min(1.25, scale * asset.bounds.max.y * 0.4) + 0.0001,
                  "real near/far leaves cannot wrap a large terrain break",
                );
              }
              p.y += warp;
            }
            assert.ok(p.y >= floor - 0.003, `${mesh.name} leaf below bed`);
            assert.ok(
              p.y <= ceiling(p.x, p.z, shore) - 0.499,
              `${mesh.name} leaf inside roof`,
            );
            assert.ok(
              mesh.boundingBox.containsPoint(p),
              `${mesh.name} box misses real transformed leaf`,
            );
            assert.ok(
              p.distanceTo(mesh.boundingSphere.center) <=
                mesh.boundingSphere.radius + 0.001,
            );
            checked++;
          }
      }
    }
  }
  assert.equal(checkedKinds.size, 6);
  assert.equal(checkedLayers.size, 3);
  assert.ok(checked > 100000);
});

test("the existing six deep schools retain twenty-four real 34–44m canopy roots without moving fish", (t) => {
  const f = habitat(),
    matrix = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    root = new THREE.Vector3(),
    quadrants = new Set();
  t.diagnostic(
    JSON.stringify({
      assets: f.acquired.map((asset) => ({
        kind: asset.kind,
        near: asset.geometry.index.count / 3,
        far: asset.farGeometry.index.count / 3,
      })),
      deepCount: f.stats.deepCount,
      relocations: f.stats.deepRelocations,
      reorientations: f.stats.deepReorientations,
      placements: f.stats.deepPlacements.filter(
        (placement) => placement.originalFailure,
      ),
    }),
  );
  let count = 0;
  for (const { near } of tierMeshes()) {
    if (!near.userData.deepCanopy) continue;
    assert.equal(near.userData.foliageLayer, "high");
    for (let i = 0; i < near.count; i++) {
      near.getMatrixAt(i, matrix);
      root.setFromMatrixPosition(matrix);
      let top = -Infinity;
      for (let j = 0; j < near.geometry.attributes.position.count; j++) {
        p.fromBufferAttribute(
          near.geometry.attributes.position,
          j,
        ).applyMatrix4(matrix);
        top = Math.max(top, p.y - root.y);
      }
      assert.ok(top >= 33.9 && top <= 44.2, `actual deep canopy ${top}`);
      quadrants.add(`${Math.round(root.x)},${Math.round(root.z)}`);
      count++;
    }
  }
  assert.equal(count, 24);
  assert.equal(quadrants.size, 24);
  assert.equal(f.stats.deepCount, 24);
  assert.equal(f.stats.deepPlacements.length, 24);
  for (const placement of f.stats.deepPlacements) {
    assert.ok(placement.placed);
    assert.ok(
      Math.hypot(
        placement.placed[0] - placement.original[0],
        placement.placed[1] - placement.original[1],
      ) <= 16.001,
    );
    assert.equal(
      Math.sign(placement.placed[0] - placement.anchor[0]),
      Math.sign(placement.original[0] - placement.anchor[0]),
    );
    assert.equal(
      Math.sign(placement.placed[1] - placement.anchor[1]),
      Math.sign(placement.original[1] - placement.anchor[1]),
    );
  }
});

test("actual paired planted geometry preserves every seed glade and keeps low habitat below all fruit sources", () => {
  const f = habitat(),
    volumes = amazonFoliageSeedClearances(),
    fruitWindows = volumes.filter((volume) => volume.kind === "fruit"),
    belowFruit = new Map(fruitWindows.map((volume) => [volume.id, 0])),
    matrix = new THREE.Matrix4(),
    root = new THREE.Vector3(),
    point = new THREE.Vector3(),
    bed = {},
    at = {};
  for (const { near, far } of tierMeshes())
    for (let i = 0; i < near.count; i++) {
      near.getMatrixAt(i, matrix);
      root.setFromMatrixPosition(matrix);
      f.surface.sample(root.x, root.z, bed);
      const low = near.userData.foliageLayer === "low",
        coarse = near.geometry.boundingBox
          .clone()
          .union(far.geometry.boundingBox)
          .applyMatrix4(matrix);
      if (low) {
        const residual = f.surface.bounds(
          coarse.min.x,
          coarse.min.z,
          coarse.max.x,
          coarse.max.z,
          { x: root.x, z: root.z, y: bed.y, dx: bed.dx, dz: bed.dz },
        );
        coarse.min.y += residual.min.y;
        coarse.max.y += residual.max.y;
        for (const volume of fruitWindows)
          if (
            root.x >= volume.minX &&
            root.x <= volume.maxX &&
            root.z >= volume.minZ &&
            root.z <= volume.maxZ &&
            coarse.max.y < -16
          )
            belowFruit.set(volume.id, belowFruit.get(volume.id) + 1);
      } else coarse.expandByScalar(0.121);
      if (!amazonFoliageSeedProtection(coarse, volumes)) continue;
      // 仅局部候选逐点重建两档实际着色位置，避免全图扩成数亿三角形。
      const actual = new THREE.Box3(),
        scale = Math.hypot(
          matrix.elements[0],
          matrix.elements[1],
          matrix.elements[2],
        );
      for (const mesh of [near, far])
        for (let j = 0; j < mesh.geometry.attributes.position.count; j++)
          for (const phase of [-1, 0, 1]) {
            point.fromBufferAttribute(mesh.geometry.attributes.position, j);
            if (!low)
              point.x +=
                ((phase * 0.12) / scale) *
                THREE.MathUtils.clamp(point.y, 0, 1) ** 2;
            point.applyMatrix4(matrix);
            if (low)
              point.y +=
                f.surface.sample(point.x, point.z, at).y -
                (bed.y +
                  bed.dx * (point.x - root.x) +
                  bed.dz * (point.z - root.z));
            actual.expandByPoint(point);
          }
      assert.equal(
        amazonFoliageSeedProtection(actual, volumes),
        null,
        `planted ${near.name}/${i} covers a task prop`,
      );
    }
  for (const [id, count] of belowFruit)
    assert.ok(count > 0, `${id} retains low vegetation on its deep bed`);
  assert.equal(f.stats.protectedVolumes, 20);
  assert.ok(f.stats.protectedExclusions > 0);
  assert.equal(
    f.stats.certifiedFits + f.stats.exactFits,
    f.stats.lowCount +
      f.stats.shoreCount +
      f.stats.highCount +
      f.stats.protectedExclusions,
  );
});

test("paired opaque LOD uses distance hysteresis without changing the parent's visibility or quality", () => {
  const f = habitat(),
    { group, near, far } = tierMeshes()[0],
    sphere = near.boundingSphere,
    camera = new THREE.Vector3();
  group.visible = false;
  camera.copy(sphere.center);
  f.update(camera);
  assert.equal(near.visible, true);
  assert.equal(far.visible, false);
  assert.equal(
    group.visible,
    false,
    "only the existing chunk loop can change parent culling",
  );
  camera.copy(sphere.center).add(new THREE.Vector3(sphere.radius + 45, 0, 0));
  f.update(camera);
  assert.equal(near.visible, true, "stay near inside the hysteresis band");
  camera.copy(sphere.center).add(new THREE.Vector3(sphere.radius + 60, 0, 0));
  f.update(camera);
  assert.equal(near.visible, false);
  assert.equal(far.visible, true);
  camera.copy(sphere.center).add(new THREE.Vector3(sphere.radius + 45, 0, 0));
  f.update(camera);
  assert.equal(far.visible, true, "stay far inside the hysteresis band");
  camera.copy(sphere.center).add(new THREE.Vector3(sphere.radius + 30, 0, 0));
  f.update(camera);
  assert.equal(near.visible, true);
  group.visible = true;
});

test("low conformance and high foliage share the active clock with bounded independent material clones", () => {
  const f = habitat(),
    nearMeshes = tierMeshes().map(({ near }) => near),
    low = nearMeshes.find((mesh) => mesh.userData.foliageLayer === "low"),
    high = nearMeshes.find((mesh) => mesh.userData.foliageLayer === "high");
  const compile = (mesh) => {
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
    };
    mesh.material.onBeforeCompile(shader, {});
    return shader;
  };
  const lowShader = compile(low),
    highShader = compile(high);
  assert.notEqual(low.material, high.material);
  assert.equal(
    lowShader.uniforms.amazonPlantHeightfield.value,
    f.surface.texture,
  );
  assert.equal(lowShader.uniforms.amazonFoliageTime, f.clock);
  assert.equal(lowShader.uniforms.amazonFoliageSwayLimit.value, 0.025);
  assert.equal(highShader.uniforms.amazonFoliageSwayLimit.value, 0.12);
  assert.equal(highShader.uniforms.amazonFoliageTime, f.clock);
  assert.equal(highShader.uniforms.amazonPlantHeightfield, undefined);
  f.clock.value = 3;
  assert.equal(lowShader.uniforms.amazonFoliageTime.value, 3);
  assert.equal(highShader.uniforms.amazonFoliageTime.value, 3);
  f.clock.value = 0;
});

test("cancelling cooperative construction releases every borrowed asset without disposing another living habitat", () => {
  const f = habitat(),
    resources = new Set(),
    root = new THREE.Group(),
    chunks = [],
    leases = new Set();
  const steps = createAmazonFoliageHabitat(root, resources, chunks, {
    surface: f.surface,
    clock: f.clock,
    acquire(kind) {
      const asset = acquireAmazonFoliage(kind),
        release = asset.release;
      leases.add(asset);
      asset.release = () => {
        leases.delete(asset);
        release();
      };
      return asset;
    },
  });
  assert.equal(steps.next().done, false);
  assert.equal(leases.size, 6);
  steps.return();
  for (const resource of resources) resource.dispose?.();
  for (const resource of resources) resource.dispose?.();
  assert.equal(leases.size, 0);
  assert.equal(root.children.length, 0);
  assert.ok(
    f.root.children.length > 0,
    "the first habitat remains independently owned",
  );
});

test("static HF batch matrices skip local composition but follow transformed parents and remounts", (t) => {
  const f = habitat();
  for (const group of f.staticRoot.children)
    for (const node of [group, ...group.children]) {
      assert.equal(node.matrixAutoUpdate, false, node.name);
      assert.equal(node.matrixWorldAutoUpdate, true, node.name);
    }
  const actual = f.staticRoot.children[0],
    originalParent = actual.parent,
    originalIndex = originalParent.children.indexOf(actual),
    nodes = [actual, ...actual.children],
    snapshots = nodes.map((node) => ({
      matrix: node.matrix.clone(),
      visible: node.visible,
      instances: node.instanceMatrix?.array.slice(),
      colors: node.instanceColor?.array.slice(),
      box: node.boundingBox?.clone(),
      sphere: node.boundingSphere?.clone(),
    })),
    control = new THREE.Group(),
    controls = [control];
  // 独立的默认自动矩阵控制组，共用只读几何/材质，不再构造另一张地图。
  for (const node of actual.children) {
    const mesh = new THREE.InstancedMesh(
      node.geometry,
      node.material,
      node.count,
    );
    mesh.instanceMatrix.copy(node.instanceMatrix);
    mesh.visible = node.visible;
    control.add(mesh);
    controls.push(mesh);
  }
  const actualMatrices = new Set(nodes.map((n) => n.matrix)),
    controlMatrices = new Set(controls.map((n) => n.matrix)),
    nativeCompose = THREE.Matrix4.prototype.compose,
    parent = new THREE.Group(),
    otherParent = new THREE.Group(),
    grand = new THREE.Group();
  let actualComposes = 0,
    controlComposes = 0;
  const mock = t.mock.method(
    THREE.Matrix4.prototype,
    "compose",
    function (...args) {
      if (actualMatrices.has(this)) actualComposes++;
      if (controlMatrices.has(this)) controlComposes++;
      return nativeCompose.apply(this, args);
    },
  );
  function expectedLocal(node) {
    return nativeCompose.call(
      new THREE.Matrix4(),
      node.position,
      node.quaternion,
      node.scale,
    );
  }
  function matches(expected) {
    for (let i = 0; i < nodes.length; i++) {
      assert.deepEqual(
        nodes[i].matrixWorld.elements,
        controls[i].matrixWorld.elements,
      );
      assert.deepEqual(nodes[i].matrixWorld.elements, expected.elements);
      assert.deepEqual(nodes[i].matrix.elements, snapshots[i].matrix.elements);
      assert.equal(nodes[i].visible, snapshots[i].visible);
      if (nodes[i].isInstancedMesh) {
        assert.deepEqual(nodes[i].instanceMatrix.array, snapshots[i].instances);
        assert.deepEqual(nodes[i].instanceColor.array, snapshots[i].colors);
        assert.ok(nodes[i].boundingBox.equals(snapshots[i].box));
        assert.ok(nodes[i].boundingSphere.equals(snapshots[i].sphere));
        const instance = new THREE.Matrix4();
        nodes[i].getMatrixAt(0, instance);
        const point = new THREE.Vector3(0.2, 0.7, -0.3),
          actualPoint = point
            .clone()
            .applyMatrix4(instance)
            .applyMatrix4(nodes[i].matrixWorld),
          expectedPoint = point
            .clone()
            .applyMatrix4(instance)
            .applyMatrix4(expected);
        assert.deepEqual(actualPoint.toArray(), expectedPoint.toArray());
      }
    }
  }
  try {
    parent.add(actual, control);
    parent.position.set(-25, 17, 33);
    parent.rotation.set(0.21, -0.37, 0.14);
    parent.scale.set(1.2, 0.8, 1.4);
    for (let frame = 0; frame < 3; frame++) {
      parent.position.x += 0.5;
      parent.updateMatrixWorld(true);
      matches(expectedLocal(parent));
    }
    assert.equal(actualComposes, 0);
    assert.equal(
      controlComposes,
      9,
      "hidden LOD still composes in the old automatic path",
    );
    grand.position.set(9, -11, 23);
    grand.rotation.set(-0.12, 0.29, 0.31);
    grand.scale.set(0.9, 1.1, 0.75);
    otherParent.position.set(-7, 19, 4);
    otherParent.rotation.set(0.18, -0.27, 0.42);
    otherParent.scale.set(0.8, 1.3, 1.1);
    grand.add(otherParent);
    otherParent.add(actual, control);
    grand.updateMatrixWorld(true);
    matches(expectedLocal(grand).multiply(expectedLocal(otherParent)));
    otherParent.position.z += 7;
    grand.updateMatrixWorld(true);
    matches(expectedLocal(grand).multiply(expectedLocal(otherParent)));
    assert.equal(actualComposes, 0);
    assert.equal(controlComposes, 15);
  } finally {
    mock.mock.restore();
    originalParent.add(actual);
    originalParent.children.splice(originalParent.children.indexOf(actual), 1);
    originalParent.children.splice(originalIndex, 0, actual);
    originalParent.updateWorldMatrix(true, false);
    actual.updateMatrixWorld(true);
    for (const mesh of controls.slice(1)) mesh.dispose();
  }
});

test("the private static foliage container preserves old leaf worlds while skipping steady descendant updates", () => {
  const f = habitat(),
    container = f.staticRoot,
    originalParent = container.parent,
    originalIndex = originalParent.children.indexOf(container),
    parent = new THREE.Group(),
    reference = new THREE.Group(),
    controlPatch = new THREE.Group(),
    actualPatch = container.children[0],
    originalVisibility = actualPatch.visible,
    originalClock = f.clock.value,
    controls = [];
  assert.ok(container instanceof StaticSceneGroup);
  assert.equal(container.matrixAutoUpdate, true);
  assert.equal(container.matrixWorldAutoUpdate, true);
  assert.equal(container.children.length, f.stats.batchCount);
  assert.equal(
    originalParent.children.length,
    1,
    "the borrowed root contains only this private foliage subtree",
  );
  reference.add(controlPatch);
  for (const mesh of actualPatch.children) {
    const control = new THREE.InstancedMesh(
      mesh.geometry,
      mesh.material,
      mesh.count,
    );
    control.instanceMatrix.copy(mesh.instanceMatrix);
    controlPatch.add(control);
    controls.push(control);
  }
  const wrappers = [];
  let visits = 0;
  for (const group of container.children) {
    const original = group.updateMatrixWorld;
    wrappers.push([group, original]);
    group.updateMatrixWorld = function (...args) {
      visits++;
      return original.apply(this, args);
    };
  }
  const instanceSnapshot = actualPatch.children.map((mesh) => ({
    matrix: mesh.instanceMatrix.array.slice(),
    color: mesh.instanceColor.array.slice(),
    box: mesh.boundingBox.clone(),
    sphere: mesh.boundingSphere.clone(),
  }));
  function equivalent() {
    const expected = parent.matrixWorld;
    for (const group of container.children) {
      assert.deepEqual(group.matrixWorld.elements, expected.elements);
      for (const mesh of group.children)
        assert.deepEqual(mesh.matrixWorld.elements, expected.elements);
    }
    for (let i = 0; i < controls.length; i++) {
      const mesh = actualPatch.children[i];
      assert.deepEqual(
        mesh.matrixWorld.elements,
        controls[i].matrixWorld.elements,
      );
      assert.deepEqual(mesh.instanceMatrix.array, instanceSnapshot[i].matrix);
      assert.deepEqual(mesh.instanceColor.array, instanceSnapshot[i].color);
      assert.ok(mesh.boundingBox.equals(instanceSnapshot[i].box));
      assert.ok(mesh.boundingSphere.equals(instanceSnapshot[i].sphere));
    }
  }
  try {
    parent.position.set(19, -7, 23);
    parent.rotation.set(0.13, -0.27, 0.31);
    parent.scale.set(1.2, 0.85, 1.1);
    parent.add(container, reference);
    parent.updateMatrixWorld(true);
    equivalent();
    assert.equal(visits, f.stats.batchCount);
    visits = 0;
    parent.updateMatrixWorld(true);
    equivalent();
    assert.equal(visits, 0);
    parent.position.x += 4;
    parent.updateMatrixWorld(true);
    equivalent();
    assert.equal(visits, f.stats.batchCount);
    visits = 0;
    f.clock.value = 21;
    actualPatch.visible = false;
    parent.updateMatrixWorld(true);
    equivalent();
    assert.equal(
      visits,
      0,
      "visibility and GPU clock changes do not invalidate static transforms",
    );
    actualPatch.visible = true;
    container.invalidate();
    parent.updateMatrixWorld(true);
    equivalent();
    assert.equal(visits, f.stats.batchCount);
  } finally {
    for (const [group, original] of wrappers)
      group.updateMatrixWorld = original;
    f.clock.value = originalClock;
    actualPatch.visible = originalVisibility;
    originalParent.add(container);
    originalParent.children.splice(
      originalParent.children.indexOf(container),
      1,
    );
    originalParent.children.splice(originalIndex, 0, container);
    originalParent.updateMatrixWorld(true);
    for (const mesh of controls) mesh.dispose();
  }
});

test("direct scene traversal and resource-owner cleanup dispose each actual HF instance exactly once", async () => {
  const f = habitat(),
    before = f.root.children.length,
    instanceEvents = new Map();
  assert.ok(before > 0);
  f.root.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    instanceEvents.set(mesh, 0);
    mesh.addEventListener("dispose", () =>
      instanceEvents.set(mesh, instanceEvents.get(mesh) + 1),
    );
  });
  f.root.traverse((mesh) => {
    if (mesh.isInstancedMesh) mesh.dispose();
  });
  for (const resource of f.resources) resource.dispose?.();
  for (const resource of f.resources) resource.dispose?.();
  assert.ok(instanceEvents.size > 0);
  for (const count of instanceEvents.values()) assert.equal(count, 1);
  assert.equal(f.root.children.length, 0);
  assert.equal(await f.prepare(), false);
  assert.doesNotThrow(() => f.update(new THREE.Vector3()));
});
