import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  createEuropaTransitionFloor,
  createEuropaLifeTransitionsSteps,
} from "../src/europa_life_transitions.js";
import {
  acquireEuropaColony,
  updateEuropaColonyLOD,
} from "../src/europa_colony_asset.js";
import { europaWorldPoint, europaLayoutPoint } from "../src/europa_config.js";
import { terrainMeshHeight } from "../src/terrain_mesh_height.js";
import { finishScenePreparation } from "../src/scene_preparation.js";

function floorGeometry() {
  const g = new THREE.PlaneGeometry(600, 1140, 120, 228);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -430);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setY(i, -100 + p.getX(i) * 0.08 + p.getZ(i) * 0.12);
  return g;
}
function fixture(options = {}) {
  const geometry = floorGeometry(),
    assets = {
      fan: acquireEuropaColony("fan"),
      siphon: acquireEuropaColony("siphon"),
    },
    resources = new Set(),
    parent = new THREE.Group(),
    chunks = [],
    colonyBatches = [],
    materials = {
      fan: new THREE.MeshStandardMaterial(),
      siphon: new THREE.MeshStandardMaterial(),
    },
    floor = createEuropaTransitionFloor([geometry]);
  const args = {
    assets,
    materials,
    resources,
    chunks,
    colonyBatches,
    floor,
    ...options,
  };
  return {
    geometry,
    parent,
    args,
    dispose() {
      for (const r of [...resources]) r.dispose();
      for (const a of Object.values(assets)) a.release();
      for (const m of Object.values(materials)) m.dispose();
      geometry.dispose();
    },
  };
}

test("transition floor follows actual rendered triangles and bounds their affine residual", () => {
  const g = floorGeometry(),
    p = g.attributes.position;
  const raised = 145 * 121 + 21;
  p.setY(raised, p.getY(raised) + 7);
  const floor = createEuropaTransitionFloor([g]),
    sample = terrainMeshHeight(g);
  for (const [x, z] of [
    [-175.3, -270.7],
    [143.2, -71.8],
    [0, 120],
  ]) {
    const q = europaWorldPoint([x, sample(x, z), z]);
    assert.ok(Math.abs(floor.heightAt(q[0], q[2]) - q[1]) < 1e-8);
  }
  assert.equal(floor.heightAt(500, -100), null);
  const bump = europaWorldPoint([
    -194,
    -100 - 194 * 0.08 - 274 * 0.12 + 7 * 0.6,
    -274,
  ]);
  assert.ok(Math.abs(floor.heightAt(bump[0], bump[2]) - bump[1]) < 0.0001);
  const root = europaWorldPoint([-195, -100, -275]),
    plane = {
      x: root[0],
      z: root[2],
      y: floor.heightAt(root[0], root[2]),
      dx: 0.08,
      dz: 0.12,
    },
    box = new THREE.Box3(
      new THREE.Vector3(root[0] - 4, 0, root[2] - 5),
      new THREE.Vector3(root[0] + 4, 0, root[2] + 5),
    ),
    bounds = floor.bounds(box, plane);
  assert.ok(bounds.max > bounds.min + 10);
  for (let x = box.min.x; x <= box.max.x; x += 0.37)
    for (let z = box.min.z; z <= box.max.z; z += 0.41) {
      const residual =
        floor.heightAt(x, z) -
        plane.y -
        plane.dx * (x - plane.x) -
        plane.dz * (z - plane.z);
      assert.ok(residual >= bounds.min - 1e-7 && residual <= bounds.max + 1e-7);
    }
  g.dispose();
});

test("real HF colonies keep proportions, full swept footprint support and bounded near/far batches", () => {
  const f = fixture();
  try {
    const result = finishScenePreparation(
      createEuropaLifeTransitionsSteps(f.parent, f.args),
    );
    assert.equal(result.stats.patches, 5);
    assert.ok(result.stats.count >= 60 && result.stats.count <= 100);
    assert.ok(f.args.colonyBatches.length <= 10);
    assert.ok(result.stats.nearTriangles <= 340000);
    assert.ok(result.stats.farTriangles <= 43000);
    assert.equal(result.root.parent, f.parent);
    assert.equal(result.root.scale.x, 1);
    const matrix = new THREE.Matrix4(),
      v = new THREE.Vector3(),
      s = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      t = new THREE.Vector3();
    for (const b of f.args.colonyBatches) {
      const kind = b.mesh.userData.colonyKind,
        a = f.args.assets[kind];
      assert.equal(b.mesh.geometry, a.geometry);
      assert.equal(b.far.geometry, a.farGeometry);
      assert.equal(b.mesh.material, f.args.materials[kind]);
      for (let i = 0; i < b.count; i++) {
        matrix.fromArray(b.matrices, i * 16);
        matrix.decompose(t, q, s);
        assert.ok(Math.abs(s.x - s.y) < 1e-6 && Math.abs(s.y - s.z) < 1e-6);
        const layout = europaLayoutPoint(t.toArray());
        assert.ok(
          Math.abs(layout[0]) < 300 && layout[2] >= -1000 && layout[2] <= 140,
        );
        for (const geometry of [a.geometry, a.farGeometry]) {
          const p = geometry.attributes.position;
          for (let j = 0; j < p.count; j++)
            for (const sign of [-1, 1]) {
              v.fromBufferAttribute(p, j);
              const w = THREE.MathUtils.smoothstep(v.y, 0, 9);
              v.x += sign * 0.2 * w;
              v.applyMatrix4(matrix);
              assert.ok(v.y >= f.args.floor.heightAt(v.x, v.z) - 1e-5);
              assert.ok(v.y < 3.5);
              assert.ok(b.mesh.boundingBox.containsPoint(v));
            }
        }
      }
    }
    f.parent.updateMatrixWorld(true);
    for (const high of [true, false]) {
      updateEuropaColonyLOD(
        f.args.colonyBatches,
        new THREE.Vector3(0, -200, -500),
        high,
      );
      for (const b of f.args.colonyBatches)
        assert.equal(b.mesh.count + b.far.count, b.count);
    }
  } finally {
    f.dispose();
  }
});

test("whole plants respect solid bounds, ship, mission routes, lord and nursery reserves", () => {
  const centre = new THREE.Vector3(...europaWorldPoint([145, 0, -70])),
    wreck = new THREE.Group();
  wreck.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(40, 30, 50),
      new THREE.MeshBasicMaterial(),
    ),
  );
  wreck.position.copy(centre).setY(-100);
  wreck.updateMatrixWorld(true);
  const f = fixture({
    wreckRoot: wreck,
    bosses: [{ home: europaWorldPoint([-195, -100, -275]), radius: 70 }],
    rescue: {
      art: {
        evacuationRoute: [
          new THREE.Vector3(...europaWorldPoint([-270, 0, -550])),
          new THREE.Vector3(...europaWorldPoint([-220, 0, -550])),
        ],
        sites: {},
      },
    },
    colliders: [
      {
        type: "box",
        x: 392,
        y: -300,
        z: -1109,
        halfSize: new THREE.Vector3(45, 600, 45),
        solid: true,
      },
    ],
  });
  try {
    const result = finishScenePreparation(
      createEuropaLifeTransitionsSteps(f.parent, f.args),
    );
    assert.ok(result.stats.count > 0 && result.stats.count < 100);
    for (const r of result.stats.records) {
      assert.notEqual(r.patch, "arch_transition");
      assert.notEqual(r.patch, "garden_transition");
      assert.notEqual(r.patch, "thermal_transition");
      assert.notEqual(r.patch, "hollow_transition");
    }
    assert.equal(result.stats.patches, 1);
  } finally {
    f.dispose();
    wreck.children[0].geometry.dispose();
    wreck.children[0].material.dispose();
  }
});

test("normal and cancelled construction release only owned instance buffers exactly once", () => {
  for (const cancel of [false, true]) {
    const f = fixture(),
      counts = new Map(),
      borrowed = new Map();
    try {
      for (const a of Object.values(f.args.assets))
        for (const g of [a.geometry, a.farGeometry]) {
          borrowed.set(g.uuid, 0);
          g.addEventListener("dispose", () =>
            borrowed.set(g.uuid, borrowed.get(g.uuid) + 1),
          );
        }
      const steps = createEuropaLifeTransitionsSteps(f.parent, f.args);
      if (cancel) steps.next();
      else finishScenePreparation(steps);
      f.parent.traverse((n) => {
        if (n.isInstancedMesh) {
          counts.set(n.uuid, 0);
          n.addEventListener("dispose", () =>
            counts.set(n.uuid, counts.get(n.uuid) + 1),
          );
        }
      });
      assert.ok(counts.size > 0);
      if (cancel) steps.return();
      else {
        f.parent.traverse((n) => {
          if (n.isInstancedMesh) n.dispose();
        });
        for (const r of [...f.args.resources]) {
          r.dispose();
          r.dispose();
        }
      }
      assert.ok([...counts.values()].every((n) => n === 1));
      assert.ok([...borrowed.values()].every((n) => n === 0));
      assert.equal(f.parent.children.length, 0);
      assert.equal(f.args.colonyBatches.length, 0);
      assert.equal(f.args.chunks.length, 0);
    } finally {
      f.dispose();
    }
  }
});

test("a low ice ceiling rejects the complete colony rather than clipping its crown", () => {
  const f = fixture();
  try {
    const p = f.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 3);
    const result = finishScenePreparation(
      createEuropaLifeTransitionsSteps(f.parent, f.args),
    );
    assert.equal(result.stats.count, 0);
    assert.equal(f.args.colonyBatches.length, 0);
  } finally {
    f.dispose();
  }
});

test("transition placement is independent of external random calls", () => {
  const a = fixture(),
    b = fixture();
  try {
    finishScenePreparation(createEuropaLifeTransitionsSteps(a.parent, a.args));
    for (let i = 0; i < 100; i++) Math.random();
    finishScenePreparation(createEuropaLifeTransitionsSteps(b.parent, b.args));
    assert.deepEqual(
      a.args.colonyBatches.map((batch) => batch.matrices),
      b.args.colonyBatches.map((batch) => batch.matrices),
    );
  } finally {
    a.dispose();
    b.dispose();
  }
});
