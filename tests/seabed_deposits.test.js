import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createSeabedDeposits } from "../src/seabed_deposits.js";
import { acquireSeabedCoverHF } from "../src/seabed_cover_hf_asset.js";
import { selectSeabedCoverHabitat } from "../src/seabed_cover_habitat.js";
import { isPositionBlocked } from "../src/collision.js";
import { europaWorldPoint, europaSeabedHeight } from "../src/europa_config.js";

const REGIONS = [
  "hawaii",
  "atlantis",
  "bermuda",
  "mariana",
  "europa",
  "penglai",
  "odyssey",
];
const KINDS = ["sponge", "fan", "siphon", "stone"],
  STRIDE = 8;
const WORLD = { minX: -160, maxX: 160, minZ: -900, maxZ: 100 };
const plane = (x) => -100 + x * 0.25;

function owner() {
  const resources = new Set();
  let disposed = false;
  return {
    resources,
    keep: (r) => (resources.add(r), r),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const r of resources) r.dispose();
    },
  };
}
function fixture(t, options = {}) {
  const ownership = options.ownership || owner(),
    root = options.root || new THREE.Group();
  const heightAt = options.heightAt || plane;
  const result = createSeabedDeposits(root, {
    keep: ownership.keep,
    region: "hawaii",
    heightAt,
    world: WORLD,
    exactHeightAt: true,
    ...options,
  });
  t.after(() => ownership.dispose());
  return { ...result, root, heightAt, ownership };
}
function rows(result) {
  return Array.from({ length: result.placementData.length / STRIDE }, (_, i) =>
    result.placementData.subarray(i * STRIDE, (i + 1) * STRIDE),
  );
}
function matrixAt(mesh, i) {
  mesh.updateWorldMatrix(true, false);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(i, matrix);
  return matrix.premultiply(mesh.matrixWorld);
}
function rootAt(mesh, i) {
  return new THREE.Vector3().setFromMatrixPosition(matrixAt(mesh, i));
}
function verticesAt(mesh, i) {
  const matrix = matrixAt(mesh, i),
    p = mesh.geometry.attributes.position;
  return Array.from({ length: p.count }, (_, j) =>
    new THREE.Vector3().fromBufferAttribute(p, j).applyMatrix4(matrix),
  );
}
function familyMeshes(result, kind) {
  return {
    near: result.meshes.find((m) => m.name === `hf_${kind}_near`),
    far: result.meshes.find((m) => m.name === `hf_${kind}_far`),
  };
}
function limits(result, smooth = false) {
  assert.ok(result.stats.nearTriangles <= (smooth ? 4500 : 12000));
  assert.ok(result.stats.farTriangles <= (smooth ? 18000 : 32000));
  assert.ok(result.stats.stoneTriangles <= (smooth ? 4000 : 8000));
  assert.equal(
    result.stats.triangles,
    result.stats.nearTriangles +
      result.stats.farTriangles +
      result.stats.stoneTriangles,
  );
  assert.ok(result.stats.triangles <= (smooth ? 26500 : 52000));
  assert.equal(
    result.stats.triangles,
    result.meshes.reduce(
      (sum, m) => sum + (m.count * m.geometry.index.count) / 3,
      0,
    ),
  );
}

test("all seven maps use deterministic compact habitats and bounded genuine HF near/far meshes", (t) => {
  for (const region of REGIONS) {
    const a = fixture(t, { region }),
      b = fixture(t, { region });
    assert.ok(a.placementData instanceof Float32Array);
    assert.deepEqual(a.placementData, b.placementData);
    assert.equal(a.placementData.length % STRIDE, 0);
    assert.equal(
      a.placementData.length / STRIDE,
      a.stats.flora + a.stats.chips,
    );
    assert.ok(a.stats.chips > 100);
    assert.equal(a.stats.newInference, false);
    assert.match(a.stats.source, /Hugging Face/);
    assert.ok(a.stats.tableBytes > a.placementData.byteLength);
    assert.ok(
      a.stats.tableBytes <=
        a.placementData.byteLength + (a.placementData.length / STRIDE) * 5,
    );
    assert.ok(
      [...a.cells.values()].every((cell) => cell instanceof Uint32Array),
    );
    assert.equal(a.group.children.length, a.meshes.length);
    assert.ok(a.meshes.length >= 3 && a.meshes.length <= 5);
    assert.equal(a.mesh.material.userData.seabedCoverHF.kind, "stone");
    const checked = new Set();
    for (const mesh of a.meshes) {
      const { kind, tier } = mesh.material.userData.seabedCoverHF;
      assert.equal(mesh.isInstancedMesh, true);
      assert.equal(mesh.userData.terrainContact, undefined);
      assert.equal(mesh.castShadow, false);
      assert.equal(mesh.receiveShadow, false);
      assert.equal(mesh.material.transparent, false);
      assert.equal(mesh.material.userData.seabedCoverHF.newInference, false);
      const g = mesh.geometry,
        p = g.attributes.position,
        n = g.attributes.normal,
        uv = g.attributes.uv,
        c = g.attributes.color;
      assert.ok(p.count > 30);
      assert.equal(n.count, p.count);
      assert.equal(uv.count, p.count);
      assert.equal(c.count, p.count);
      assert.ok(p.array.every(Number.isFinite));
      assert.ok(n.array.every(Number.isFinite));
      assert.ok(uv.array.every(Number.isFinite));
      const extent = g.boundingBox.getSize(new THREE.Vector3());
      assert.ok(
        extent.x > 0.1 && extent.y > 0.1 && extent.z > 0.1,
        "HF shapes have actual volume rather than folded cards",
      );
      for (let i = 0; i < n.count; i += Math.max(1, Math.floor(n.count / 20)))
        assert.ok(
          Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.025,
        );
      for (let i = 0; i < uv.count; i += Math.max(1, Math.floor(uv.count / 20)))
        assert.ok(
          uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1,
        );
      if (tier === "far") {
        assert.equal(mesh.material.map, null);
        assert.equal(mesh.material.vertexColors, true);
      }
      if (!checked.has(kind)) {
        const asset = acquireSeabedCoverHF(kind);
        checked.add(kind);
        assert.equal(asset.metrics.sourceReused, true);
        assert.equal(asset.metrics.newInference, false);
        const f = familyMeshes(a, kind);
        assert.equal(
          f.far.geometry.index.count / 3,
          asset.metrics.farTriangles,
        );
        if (f.near) {
          assert.equal(
            f.near.geometry.index.count / 3,
            asset.metrics.nearTriangles,
          );
          assert.ok(asset.metrics.nearVertices > 100);
          assert.ok(asset.metrics.nearTriangles > 100);
          assert.ok(asset.metrics.farTriangles < asset.metrics.nearTriangles);
        }
        asset.release();
      }
    }
    a.update(new THREE.Vector3(0, -100, -400));
    limits(a);
    assert.ok(a.stats.activeDebris > 0);
    a.update(new THREE.Vector3(0, -100, -400), false);
    limits(a, true);
    assert.equal(a.colliders, undefined);
    assert.equal(a.creatures, undefined);
    assert.equal(a.placements, undefined);
    assert.equal(a.samples(9).length, 9);
    assert.ok(
      a
        .samples(9)
        .every((s) => KINDS.includes(s.kind) && s.id >= 0 && s.scale > 0),
    );
  }
});

test("HF family assignment follows HUD depth and confines alien siphons to existing Europa seeps", (t) => {
  for (const region of REGIONS.filter((r) => r !== "europa")) {
    const result = fixture(t, { region });
    for (const [x, y, z, gx, gz, , , kindId] of rows(result)) {
      if (kindId === 3) continue;
      assert.ok(-y * 4 >= 100 && -y * 4 <= 4001);
      assert.equal(
        KINDS[kindId],
        selectSeabedCoverHabitat({
          region,
          x,
          y: result.heightAt(x, z),
          z,
          slope: Math.hypot(gx, gz),
        }).kind,
      );
      assert.notEqual(kindId, 2);
    }
  }
  const hadal = fixture(t, { region: "mariana", heightAt: () => -2700 });
  assert.equal(hadal.stats.flora, 0);
  assert.ok(hadal.stats.chips > 100);
  assert.ok(rows(hadal).every((row) => row[7] === 3));
  hadal.update(new THREE.Vector3(0, -2700, -400));
  assert.equal(hadal.stats.activeFlora, 0);
  assert.ok(hadal.stats.activeDebris > 0);
  const far = fixture(t, { region: "europa" });
  assert.equal(far.stats.flora, 0);
  const [sx, , sz] = europaWorldPoint([-30, 0, -590]);
  const near = fixture(t, {
    region: "europa",
    world: { minX: sx - 60, maxX: sx + 60, minZ: sz - 60, maxZ: sz + 60 },
    heightAt: europaSeabedHeight,
  });
  assert.ok(near.stats.recordsByKind.siphon > 0);
  assert.equal(near.stats.recordsByKind.sponge, 0);
  assert.equal(near.stats.recordsByKind.fan, 0);
  near.update(new THREE.Vector3(sx, europaSeabedHeight(sx, sz) + 2, sz));
  assert.ok(near.stats.activeFlora > 0);
  limits(near);
  for (const mesh of near.meshes) {
    if (mesh.material.userData.seabedCoverHF.kind !== "siphon") continue;
    const positions = mesh.geometry.attributes.position;
    const cutoff = mesh.geometry.boundingBox.min.y + 0.025;
    for (let i = 0; i < mesh.count; i++) {
      const vertices = verticesAt(mesh, i);
      for (let j = 0; j < positions.count; j++) {
        if (positions.getY(j) >= cutoff) continue;
        const point = vertices[j];
        assert.ok(
          point.y - europaSeabedHeight(point.x, point.z) <= -0.009,
          "real steep seep terrain embeds the complete near/far siphon bases",
        );
      }
    }
  }
});

test("actual HF basal supports and roots fit curved sloping floor and all stone triangles stay below 0.24 m", (t) => {
  const heightAt = (x, z) => -100 + x * 0.25 + Math.sin(z * 0.04) * 0.1;
  for (const region of ["hawaii", "bermuda"]) {
    const root = new THREE.Group();
    root.position.set(12, 7, -8);
    root.rotation.y = 0.37;
    root.scale.set(1.4, 1.6, 0.8);
    const result = fixture(t, { root, heightAt, region });
    result.update(new THREE.Vector3(0, -100, -400));
    for (const mesh of result.meshes) {
      const kind = mesh.material.userData.seabedCoverHF.kind,
        positions = mesh.geometry.attributes.position;
      for (let i = 0; i < mesh.count; i++) {
        const at = rootAt(mesh, i),
          matrix = matrixAt(mesh, i),
          vertices = verticesAt(mesh, i);
        assert.ok(at.y < heightAt(at.x, at.z) - 0.029);
        const row = rows(result).find(
          (r) =>
            r[7] === KINDS.indexOf(kind) &&
            Math.hypot(r[0] - at.x, r[1] - at.y, r[2] - at.z) < 0.002,
        );
        assert.ok(
          row,
          "world pose must match a stored root despite parent transforms",
        );
        const normal = new THREE.Vector3(-row[3], 1, -row[4]).normalize(),
          actual = new THREE.Vector3(0, 1, 0).transformDirection(matrix);
        assert.ok(normal.dot(actual) > 0.99999);
        const cutoff = mesh.geometry.boundingBox.min.y + 0.025;
        let supports = 0;
        for (let j = 0; j < vertices.length; j++) {
          const v = vertices[j],
            elevation = v.y - heightAt(v.x, v.z);
          assert.ok([v.x, v.y, v.z].every(Number.isFinite));
          if (positions.getY(j) < cutoff) {
            supports++;
            assert.ok(
              elevation <= -0.009,
              "both LOD contact rings must remain embedded",
            );
          }
          if (kind === "stone") assert.ok(elevation <= 0.24 + 1e-4);
        }
        assert.ok(supports > 0);
        if (kind === "stone")
          for (let j = 0; j < mesh.geometry.index.count; j += 3) {
            const [a, b, c] = [0, 1, 2].map(
              (k) => vertices[mesh.geometry.index.getX(j + k)],
            );
            for (const [wa, wb, wc] of [
              [1 / 3, 1 / 3, 1 / 3],
              [0.5, 0.5, 0],
              [0, 0.5, 0.5],
              [0.5, 0, 0.5],
            ]) {
              const x = a.x * wa + b.x * wb + c.x * wc,
                y = a.y * wa + b.y * wb + c.y * wc,
                z = a.z * wa + b.z * wb + c.z * wc;
              assert.ok(y - heightAt(x, z) <= 0.24 + 1e-4);
            }
          }
      }
    }
  }
});

test("full HF footprints preserve nursery, paving reservations and original collider geometry", (t) => {
  const colliders = [
    { x: -80, y: plane(-80), z: -530, radius: 30 },
    { type: "box", x: 0, y: -100, z: -420, halfSize: { x: 25, y: 8, z: 22 } },
    {
      type: "ellipsoid",
      x: 80,
      y: plane(80),
      z: -450,
      axes: new THREE.Vector3(20, 12, 30),
    },
  ];
  const before = JSON.stringify(colliders),
    reserved = { minX: -150, maxX: -20, minZ: -780, maxZ: -640 };
  const result = fixture(t, { colliders, reservedAreas: [reserved] });
  const radii = KINDS.map((kind) => {
    const asset = acquireSeabedCoverHF(kind);
    const radius = asset.metrics.radius;
    asset.release();
    return radius;
  });
  for (const [x, , z, , , scale, , kind] of rows(result)) {
    const radius = radii[kind] * scale;
    assert.ok(z + radius <= -160 + 1e-4);
    assert.ok(
      x - radius >= WORLD.minX + 3 - 1e-4 &&
        x + radius <= WORLD.maxX - 3 + 1e-4,
    );
    assert.ok(z - radius >= WORLD.minZ + 3 - 1e-4);
    assert.ok(
      x + radius < reserved.minX ||
        x - radius > reserved.maxX ||
        z + radius < reserved.minZ ||
        z - radius > reserved.maxZ,
    );
    assert.equal(
      isPositionBlocked(
        { x, y: plane(x) + 0.25, z },
        { colliders, radius: radius + 0.249 },
      ),
      false,
    );
  }
  assert.equal(JSON.stringify(colliders), before);
  for (const heightAt of [() => -5, (x) => -1000 + x * 2])
    assert.equal(fixture(t, { heightAt }).placementData.length, 0);
  assert.equal(
    fixture(t, { colliders: [{ x: 0, y: -100, z: -450, radius: 3000 }] })
      .placementData.length,
    0,
  );
});

test("temporary Atlantis exact floor index ignores props and is discarded before any update", (t) => {
  const root = new THREE.Group(),
    floor = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 1100, 4, 11).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial(),
    );
  floor.position.set(0, -100, -400);
  floor.userData.terrainContact = true;
  floor.material.userData.seabedSurface = { region: "atlantis" };
  root.add(floor);
  const prop = floor.clone();
  prop.material = new THREE.MeshStandardMaterial();
  prop.position.y = -50;
  root.add(prop);
  t.after(() => {
    floor.geometry.dispose();
    floor.material.dispose();
    prop.material.dispose();
  });
  let queries = 0;
  const result = fixture(t, {
    root,
    region: "atlantis",
    exactHeightAt: false,
    heightAt: () => {
      queries++;
      return -70;
    },
  });
  assert.equal(result.stats.floorIndex.meshes, 1);
  assert.equal(result.stats.floorIndex.disposed, true);
  assert.equal(result.stats.floorIndex.retainedTypedArrayBytes, 0);
  assert.ok(result.stats.floorIndex.buildTimeMs >= 0);
  assert.ok(rows(result).every((r) => r[1] < -100.029 && r[1] > -100.3));
  const count = queries;
  result.update(new THREE.Vector3(0, -100, -400));
  result.update(new THREE.Vector3(80, -100, -400));
  assert.equal(queries, count);
});

test("opaque HF LOD switches preserve poses with hysteresis and close budget overflow retains full far models", (t) => {
  const result = fixture(t, {
    world: { minX: -20, maxX: 20, minZ: -425, maxZ: -385 },
  });
  const target = rows(result).find((row) => row[7] === 0);
  assert.ok(target);
  assert.ok(result.stats.flora <= 12);
  const { near, far } = familyMeshes(result, "sponge");
  const center = new THREE.Vector3(
    Math.floor(target[0] / 8) * 8 + 4,
    Math.floor(target[1] / 8) * 8 + 4,
    Math.floor(target[2] / 8) * 8 + 4,
  );
  let band, outer;
  for (let dx = -5; dx <= 5; dx++)
    for (let dz = -5; dz <= 5; dz++) {
      const point = center.clone().add(new THREE.Vector3(dx * 8, 0, dz * 8));
      const distance = point.distanceTo(
        new THREE.Vector3(target[0], target[1], target[2]),
      );
      if (!band && distance > 22 && distance < 26) band = point;
      if (!outer && distance > 30 && distance < 35) outer = point;
    }
  assert.ok(band && outer);
  const find = (mesh) => {
    for (let i = 0; i < mesh.count; i++)
      if (
        rootAt(mesh, i).distanceTo(
          new THREE.Vector3(target[0], target[1], target[2]),
        ) < 0.001
      )
        return i;
    return -1;
  };
  result.update(band);
  assert.equal(find(near), -1);
  const originalFar = find(far);
  assert.ok(originalFar >= 0);
  const pose = matrixAt(far, originalFar).toArray();
  result.update(center);
  assert.ok(find(near) >= 0);
  assert.equal(find(far), -1);
  assert.deepEqual(matrixAt(near, find(near)).toArray(), pose);
  result.update(band);
  assert.ok(
    find(near) >= 0,
    "20–28 m hysteresis retains an existing near model",
  );
  assert.equal(find(far), -1);
  result.update(outer);
  assert.equal(find(near), -1);
  assert.ok(find(far) >= 0);
  assert.deepEqual(matrixAt(far, find(far)).toArray(), pose);
  result.update(band);
  assert.equal(
    find(near),
    -1,
    "a far model does not reenter near tier outside 20 m",
  );
  assert.ok(find(far) >= 0);
  for (const mesh of [near, far]) {
    const shader = {
      uniforms: {},
      vertexShader: "#include <common>\n#include <begin_vertex>",
      fragmentShader: "#include <common>\n#include <alphatest_fragment>",
    };
    mesh.material.onBeforeCompile(shader, {});
    assert.match(shader.vertexShader, /transformed\*=coverScale/);
    assert.doesNotMatch(
      shader.fragmentShader,
      /coverThreshold|coverPixel|coverWeight|gl_FragCoord|discard/,
    );
    assert.equal(shader.uniforms.coverRange.value.x, 36);
    assert.equal(shader.uniforms.coverRange.value.y, 48);
    assert.equal(mesh.material.transparent, false);
  }
  assert.ok(result.meshes.every((mesh) => !mesh.name.includes("transition")));
  const dense = fixture(t);
  dense.update(new THREE.Vector3(0, -100, -240), false);
  const denseFar = familyMeshes(dense, "sponge").far;
  assert.ok(
    Array.from({ length: denseFar.count }, (_, i) => rootAt(denseFar, i)).some(
      (point) => point.distanceTo(new THREE.Vector3(4, -100, -236)) < 14,
    ),
    "near-budget overflow remains a complete far model within the near entry band",
  );
  limits(dense, true);
});

test("stationary HF cover updates never sample floor or rewrite buffers and cell/depth/quality changes remain bounded", (t) => {
  let queries = 0;
  const result = fixture(t, {
      heightAt: (x, z) => {
        queries++;
        return plane(x, z);
      },
    }),
    camera = new THREE.Vector3(1, -100, -401);
  result.update(camera);
  const beforeQueries = queries,
    beforeRebuilds = result.stats.rebuilds,
    table = result.placementData,
    copy = table.slice();
  const snapshots = result.meshes.map((m) => ({
    array: m.instanceMatrix.array.slice(),
    color: m.instanceColor?.array.slice(),
    version: m.instanceMatrix.version,
    colorVersion: m.instanceColor?.version,
    bounds: m.boundingSphere,
    length: m.instanceMatrix.array.length,
  }));
  for (let i = 0; i < 100; i++) result.update(camera);
  camera.x += 0.5;
  result.update(camera);
  assert.equal(result.stats.rebuilds, beforeRebuilds);
  assert.equal(queries, beforeQueries);
  assert.equal(result.placementData, table);
  assert.deepEqual(table, copy);
  result.meshes.forEach((m, i) => {
    assert.deepEqual(m.instanceMatrix.array, snapshots[i].array);
    assert.deepEqual(m.instanceColor?.array, snapshots[i].color);
    assert.equal(m.instanceMatrix.version, snapshots[i].version);
    assert.equal(m.instanceColor?.version, snapshots[i].colorVersion);
    assert.equal(m.boundingSphere, snapshots[i].bounds);
  });
  camera.x += 8;
  result.update(camera);
  assert.equal(result.stats.rebuilds, beforeRebuilds + 1);
  limits(result);
  camera.y -= 8;
  result.update(camera);
  assert.equal(result.stats.rebuilds, beforeRebuilds + 2);
  result.update(camera, false);
  assert.equal(result.stats.rebuilds, beforeRebuilds + 3);
  limits(result, true);
  result.meshes.forEach((m, i) =>
    assert.equal(m.instanceMatrix.array.length, snapshots[i].length),
  );
  assert.equal(queries, beforeQueries);
  assert.deepEqual(table, copy);
});

test("one global HF atlas composes existing preparation, recovers fallback color and retires shared resources once", async (t) => {
  const oldWindow = globalThis.window,
    oldBitmap = globalThis.createImageBitmap,
    oldRaf = globalThis.requestAnimationFrame;
  const requests = [],
    bitmaps = [];
  globalThis.window = { addEventListener() {} };
  globalThis.requestAnimationFrame = () => {
    throw Error("Cover must not start a private animation loop");
  };
  globalThis.createImageBitmap = async () => {
    const bitmap = {
      width: 1024,
      height: 1024,
      closed: 0,
      close() {
        this.closed++;
      },
    };
    bitmaps.push(bitmap);
    return bitmap;
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return { ok: true, blob: async () => ({}) };
  });
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.createImageBitmap = oldBitmap;
    globalThis.requestAnimationFrame = oldRaf;
  });
  const root = new THREE.Group(),
    previousCalls = [],
    previous = (options) => (
      previousCalls.push(options),
      Promise.resolve("prior-ready")
    );
  root.userData.prepareMaterials = previous;
  const first = fixture(t, { root, region: "bermuda" }),
    second = fixture(t, { region: "europa" });
  const all = [...first.meshes, ...second.meshes],
    near = all.filter((m) => m.material.userData.seabedCoverHF.tier === "near"),
    far = all.filter((m) => m.material.userData.seabedCoverHF.tier === "far");
  assert.ok(
    near.every((m) => m.material.map === null && m.material.vertexColors),
  );
  assert.ok(
    far.every((m) => m.material.map === null && m.material.vertexColors),
  );
  const options = { priority: 2 };
  await Promise.all([
    root.userData.prepareMaterials(options),
    second.root.userData.prepareMaterials(options),
  ]);
  assert.deepEqual(previousCalls, [options]);
  assert.equal(requests.length, 1);
  assert.equal(bitmaps.length, 1);
  const texture = near[0].material.map;
  assert.ok(texture?.isTexture);
  assert.ok(
    near.every((m) => m.material.map === texture && !m.material.vertexColors),
  );
  assert.ok(
    far.every((m) => m.material.map === null && m.material.vertexColors),
  );
  const retired = new Map(),
    tracked = new Set([
      ...all,
      ...all.map((m) => m.geometry),
      ...all.map((m) => m.material),
      texture,
    ]);
  for (const resource of tracked) {
    retired.set(resource, 0);
    resource.addEventListener("dispose", () =>
      retired.set(resource, retired.get(resource) + 1),
    );
  }
  first.update(new THREE.Vector3(0, -100, -400));
  const rebuilds = first.stats.rebuilds;
  first.ownership.dispose();
  assert.equal(root.userData.prepareMaterials, previous);
  assert.equal(retired.get(texture), 0);
  assert.equal(bitmaps[0].closed, 0);
  first.meshes.forEach((m) => m.dispose());
  first.update(new THREE.Vector3(80, -100, -400));
  assert.equal(first.stats.rebuilds, rebuilds);
  second.ownership.dispose();
  second.ownership.dispose();
  second.meshes.forEach((m) => m.dispose());
  for (const count of retired.values()) assert.equal(count, 1);
  assert.equal(bitmaps[0].closed, 1);
  assert.equal(await first.prepare(), false);
  assert.equal(await second.prepare(), false);
});
