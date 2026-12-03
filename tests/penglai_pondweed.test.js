import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  createPenglaiPondweed,
  createPenglaiPondweedSteps,
  penglaiLotusPondweedSeeds,
} from "../src/penglai_pondweed.js";
import { terrainMeshHeight } from "../src/terrain_mesh_height.js";
import {
  PENGLAI_WORLD as W,
  PENGLAI_BOSS_INSTANCES,
  PENGLAI_BIXI,
  penglaiHeightAt,
} from "../src/penglai_config.js";
import { guardianLandmarkReserved } from "../src/penglai_landmark_sites.js";
import { besideSummitPath } from "../src/penglai_routes.js";

function loader() {
  const jobs = [];
  return {
    jobs,
    factory(slots, onReady) {
      const job = { texture: null, disposals: 0, disposed: false };
      jobs.push(job);
      const prepare = async () => {
        if (job.disposed) return false;
        if (!job.texture) {
          job.texture = new THREE.Texture();
          job.texture.addEventListener("dispose", () => job.disposals++);
          slots[0].apply(job.texture);
          onReady(true);
        }
        return true;
      };
      prepare.dispose = () => {
        if (job.disposed) return;
        job.disposed = true;
        job.texture?.dispose();
      };
      return prepare;
    },
  };
}
function inputs() {
  const sites = [],
    stones = [],
    lotus = [];
  for (let j = 0; j < 170; j++) {
    const x = Math.sin(j * 5.8) * 560,
      z = 130 - j * 8.5,
      y = penglaiHeightAt(x, z);
    if (y > 0) continue;
    const s = { j, x, z, sx: 3 + (j % 4), sz: 3 + ((j * 3) % 5) };
    stones.push(s);
    if (j % 3 === 0) sites.push(s);
  }
  for (let j = 0; j < 150; j++) {
    const x = Math.sin(j * 2.4) * 120,
      z = 115 - ((j * 17) % 320);
    if (penglaiHeightAt(x, z) <= -8) lotus.push({ j, x, z });
  }
  return {
    sites: [...penglaiLotusPondweedSeeds(lotus), ...sites],
    stones,
    lotus,
  };
}
let fixture;
function actual() {
  if (fixture) return fixture;
  const terrain = [],
    samplers = [];
  for (let z = W.minZ; z < W.maxZ; z += 80) {
    const d = Math.min(80, W.maxZ - z),
      g = new THREE.PlaneGeometry(1200, d, 200, Math.ceil(d / 6));
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, z + d / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setY(i, penglaiHeightAt(p.getX(i), p.getZ(i)));
    terrain.push(g);
    samplers.push(terrainMeshHeight(g));
  }
  const groundAt = (x, z) => {
      const i = Math.max(
        0,
        Math.min(samplers.length - 1, Math.floor((z - W.minZ) / 80)),
      );
      return samplers[i](x, z);
    },
    root = new THREE.Group(),
    owners = new Set(),
    load = loader(),
    args = inputs(),
    pond = createPenglaiPondweed(root, (r) => (owners.add(r), r), {
      ...args,
      groundAt,
      prepareMaterial: load.factory,
    });
  return (fixture = { root, owners, load, pond, groundAt, terrain, args });
}
after(() => {
  if (fixture) {
    for (const r of fixture.owners) r.dispose();
    for (const g of fixture.terrain) g.dispose();
  }
});

test("limited HF sword pockets use real source tiers and reach the existing lotus pond", (t) => {
  const f = actual(),
    s = f.pond.stats;
  assert.equal(f.args.stones.length, 137);
  assert.equal(f.args.sites.filter((s) => !s.lotus).length, 46);
  assert.equal(f.args.sites.filter((s) => s.lotus).length, 3);
  assert.ok(s.count >= 12 && s.count <= 80, JSON.stringify(s));
  assert.ok(
    s.lotusPockets >= 2,
    "actual lotus-floor side pockets must be visible near the original nursery",
  );
  assert.equal(s.nearTriangles, 7627);
  assert.equal(s.farTriangles, 2526);
  assert.equal(s.textureSlots, 2);
  assert.equal(f.load.jobs.length, 2);
  const near = [],
    far = [];
  f.root.traverse((m) => {
    if (m.name === "penglai_pondweed_near") near.push(m);
    if (m.name === "penglai_pondweed_far") far.push(m);
  });
  assert.equal(new Set(near.map((m) => m.geometry)).size, 1);
  assert.equal(new Set(far.map((m) => m.geometry)).size, 1);
  assert.equal(
    near.reduce((n, m) => n + m.count, 0),
    s.count,
  );
  assert.equal(
    far.reduce((n, m) => n + m.count, 0),
    s.count,
  );
  const slot = f.args.sites.find((s) => s.lotus && s.x > 0 && s.z > 0);
  assert.ok(slot);
  assert.ok(
    s.placements.some(
      (p) =>
        p.origin === "lotus_bed" &&
        Math.hypot(p.matrix[12] - slot.x, p.matrix[14] - slot.z) < 8,
    ),
  );
  t.diagnostic(
    JSON.stringify({
      count: s.count,
      pockets: s.pockets,
      lotusPockets: s.lotusPockets,
      batches: s.batches,
      geometryBytes: s.geometryBytes,
      totalNear: s.count * s.nearTriangles,
      totalFar: s.count * s.farTriangles,
      lotusSeeds: f.args.sites.filter((s) => s.lotus),
      lotusPlacements: s.placements
        .filter((p) => p.origin === "lotus_bed")
        .map((p) => ({
          site: p.site,
          xyz: p.matrix.slice(12, 15),
          height: p.bounds[1][1] - p.bounds[0][1],
        })),
    }),
  );
});

test("both actual HF tiers and wind extremes retain root support, water and protected-route clearance", () => {
  const f = actual(),
    p = new THREE.Vector3(),
    m = new THREE.Matrix4();
  let checked = 0;
  f.root.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const scale = Math.hypot(m.elements[0], m.elements[1], m.elements[2]);
      assert.ok(
        Math.abs(
          scale - Math.hypot(m.elements[4], m.elements[5], m.elements[6]),
        ) < 1e-6,
      );
      let min = Infinity,
        rootMax = -Infinity;
      for (let j = 0; j < position.count; j++)
        for (const phase of [-1, 0, 1]) {
          p.fromBufferAttribute(position, j);
          const root = p.y <= 0.045;
          p.x +=
            ((phase * 0.045) / scale) *
            THREE.MathUtils.clamp((p.y - 0.08) / 0.92, 0, 1) ** 2;
          p.applyMatrix4(m);
          const gap = p.y - f.groundAt(p.x, p.z);
          min = Math.min(min, gap);
          if (root) rootMax = Math.max(rootMax, gap);
          assert.ok(gap >= 0.024, "visible leaf enters rendered bed");
          assert.ok(p.y <= W.surfaceY - 0.649);
          assert.ok(mesh.boundingBox.containsPoint(p));
          assert.ok(
            p.distanceTo(mesh.boundingSphere.center) <=
              mesh.boundingSphere.radius + 0.001,
          );
          checked++;
        }
      assert.ok(
        min <= 0.081,
        `whole plant floats above its support: ${JSON.stringify({ min, rootMax, mesh: mesh.name, i, scale })}`,
      );
      assert.ok(rootMax <= 0.281, "visible root band floats on a slope");
    }
  });
  assert.ok(checked > 100000);
  for (const placement of f.pond.stats.placements) {
    const box = new THREE.Box3(
      new THREE.Vector3(...placement.bounds[0]),
      new THREE.Vector3(...placement.bounds[1]),
    );
    for (const x of [box.min.x, box.max.x])
      for (const z of [box.min.z, box.max.z]) {
        assert.equal(guardianLandmarkReserved(x, z, 12), false);
        assert.equal(besideSummitPath(x, z, 10), false);
        assert.ok(Math.hypot(x - PENGLAI_BIXI.x, z - PENGLAI_BIXI.z) > 78);
      }
    for (const lord of PENGLAI_BOSS_INSTANCES)
      assert.ok(
        box.distanceToPoint(new THREE.Vector3(...lord.home)) >=
          lord.radius + 12,
      );
  }
});

test("opaque complementary LOD and shared slow clock preserve pause, parent visibility and disposal ownership", async () => {
  const f = actual();
  assert.equal(await f.pond.prepare(), true);
  const group = f.pond.root.children[0],
    near = group.children.find((m) => m.name.endsWith("near")),
    far = group.children.find((m) => m.name.endsWith("far")),
    compile = (m) => {
      const s = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      };
      m.material.onBeforeCompile(s, {});
      return s;
    },
    a = compile(near),
    b = compile(far),
    center = near.boundingSphere.center.clone();
  assert.equal(a.uniforms.penglaiPondweedTime, b.uniforms.penglaiPondweedTime);
  assert.equal(a.uniforms.penglaiPondweedFade, b.uniforms.penglaiPondweedFade);
  f.pond.update(20, center);
  assert.equal(near.visible, true);
  assert.equal(far.visible, false);
  f.pond.update(
    20,
    center
      .clone()
      .add(new THREE.Vector3(near.boundingSphere.radius + 64, 0, 0)),
  );
  assert.equal(near.visible, true);
  assert.equal(far.visible, true);
  assert.ok(
    a.uniforms.penglaiPondweedFade.value > 0 &&
      a.uniforms.penglaiPondweedFade.value < 1,
  );
  assert.equal(a.uniforms.penglaiPondweedTime.value, 20);
  f.pond.update(20, center);
  assert.equal(a.uniforms.penglaiPondweedTime.value, 20);
  f.pond.update(21, center, true, true);
  assert.equal(a.uniforms.penglaiPondweedTime.value, 0);
  assert.equal(near.material.transparent, false);
  assert.match(a.fragmentShader, /pwDither>=penglaiPondweedFade/);
  assert.match(b.fragmentShader, /pwDither<penglaiPondweedFade/);
  assert.match(a.vertexShader, /position.y-.08/);
  group.parent.visible = false;
  f.pond.update(22, center);
  assert.equal(group.parent.visible, false);
  group.parent.visible = true;
});

test("partial preparation failure releases its two geometry owners without retaining a scene root", () => {
  const root = new THREE.Group(),
    owners = new Set(),
    args = {
      sites: [{ j: 3, x: 430, z: 80, sx: 0, sz: 0 }],
      stones: [],
      groundAt: () => -25,
    };
  let calls = 0,
    retired = 0;
  assert.throws(
    () =>
      createPenglaiPondweed(root, (r) => (owners.add(r), r), {
        ...args,
        prepareMaterial() {
          if (++calls === 2) throw Error("Fixture material failure");
          const p = () => Promise.resolve(true);
          p.dispose = () => retired++;
          return p;
        },
      }),
    /Fixture material failure/,
  );
  assert.equal(root.children.length, 0);
  assert.equal(retired, 1);
  for (const r of owners) r.dispose();
  assert.equal(retired, 1);
});

test("scene traversal and repeated owner cleanup retire shared geometry and each texture once", async () => {
  const root = new THREE.Group(),
    owners = new Set(),
    load = loader(),
    pond = createPenglaiPondweed(root, (r) => (owners.add(r), r), {
      sites: [{ j: 3, x: 430, z: 80, sx: 0, sz: 0 }],
      stones: [],
      groundAt: () => -25,
      prepareMaterial: load.factory,
    });
  assert.ok(pond.stats.count);
  await pond.prepare();
  const geometries = new Set(),
    events = new Map();
  root.traverse((m) => {
    if (m.isInstancedMesh) {
      geometries.add(m.geometry);
      events.set(m, 0);
      m.addEventListener("dispose", () => events.set(m, events.get(m) + 1));
    }
  });
  let geometryDisposals = 0;
  for (const g of geometries)
    g.addEventListener("dispose", () => geometryDisposals++);
  root.traverse((m) => {
    if (m.isInstancedMesh) m.dispose();
  });
  for (const r of owners) {
    r.dispose();
    r.dispose();
  }
  assert.equal(geometryDisposals, 2);
  assert.ok([...events.values()].every((n) => n === 1));
  assert.ok(load.jobs.every((j) => j.disposals === 1));
  assert.equal(root.children.length, 0);
  assert.equal(await pond.prepare(), false);
  assert.doesNotThrow(() => pond.update(9, new THREE.Vector3()));
});

test("cooperative pondweed cancellation returns partial geometry and never leaves a scene child", () => {
  const root = new THREE.Group(),
    owners = new Set(),
    steps = createPenglaiPondweedSteps(root, (r) => (owners.add(r), r), {
      sites: [{ j: 3, x: 430, z: 80, sx: 0, sz: 0 }],
      stones: [],
      groundAt: () => -25,
      prepareMaterial: loader().factory,
    });
  const first = steps.next();
  assert.equal(first.done, false);
  assert.equal(first.value, "pondweed-fit");
  assert.equal(root.children.length, 1);
  steps.return();
  assert.equal(root.children.length, 0);
  for (const owner of owners) assert.doesNotThrow(() => owner.dispose());
});
