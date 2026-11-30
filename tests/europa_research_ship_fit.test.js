import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { acquireEuropaResearchShipSkin } from "../src/europa_research_ship_asset.js";
import { createEuropaResearchWreckSteps } from "../src/europa_research_wreck.js";
import { europaSeabedHeight } from "../src/europa_config.js";
import { isPositionBlocked } from "../src/collision.js";
import { queryStaticColliders } from "../src/static_collider_grid.js";

// 这些六舱边界与厚度来自修改前的实体船体；不由候选 fitMetadata 决定验收目标。
const ROOMS = [
  ["sample_archive", -81.6, -50.4],
  ["command", -50.4, -24],
  ["wet_laboratory", -24, 2.4],
  ["living_quarters", 2.4, 27.6],
  ["engineering", 27.6, 50.4],
  ["probe_hangar", 50.4, 81.6],
];
const FLOOR_Y = 0.625;
const WORLD_CONTACT_TOLERANCE = 0.01;

function wreck() {
  const parent = new THREE.Group(),
    resources = new Set(),
    builder = createEuropaResearchWreckSteps(parent, {
      heightAt: europaSeabedHeight,
      keep: (resource) => (resources.add(resource), resource),
      time: { value: 0 },
    });
  let result;
  do result = builder.next();
  while (!result.done);
  parent.updateMatrixWorld(true);
  return {
    parent,
    ...result.value,
    dispose() {
      for (const resource of resources) resource.dispose();
    },
  };
}
function freezeSolids(colliders) {
  for (const collider of colliders) {
    for (const value of Object.values(collider))
      if (value && typeof value === "object") Object.freeze(value);
    Object.freeze(collider);
  }
  return Object.freeze(colliders);
}

function interiorHits(ray, mesh) {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    bary = new THREE.Vector3();
  return ray.intersectObject(mesh, false).filter((hit) => {
    const p = mesh.geometry.attributes.position;
    a.fromBufferAttribute(p, hit.face.a);
    b.fromBufferAttribute(p, hit.face.b);
    c.fromBufferAttribute(p, hit.face.c);
    // 真正处于三角形内部的重叠不能合并；仅排除同一共享边的数值重复命中。
    THREE.Triangle.getBarycoord(hit.point, a, b, c, bary);
    return Math.min(bary.x, bary.y, bary.z) > 1e-6;
  });
}

test("Every stratified interior deck point meets one FrontSide floor triangle rather than overlapping projected top layers", () => {
  const asset = acquireEuropaResearchShipSkin(),
    ray = new THREE.Raycaster(),
    failures = [],
    xSamples = [
      -23.127, -17.431, -10.613, -3.271, 4.157, 11.911, 18.233, 24.079,
    ],
    zFractions = [0.173, 0.361, 0.529, 0.727, 0.863];
  let probes = 0;
  try {
    asset.root.updateMatrixWorld(true);
    ray.far = 3;
    for (const [name, minZ, maxZ] of ROOMS) {
      const mesh = asset.root.getObjectByName(
        `europa_research_${name}_hf_shell`,
      );
      assert.ok(mesh?.isMesh, `Actual ${name} surface exists`);
      assert.equal(mesh.material.side, THREE.FrontSide);
      for (const x of xSamples)
        for (const fraction of zFractions) {
          const z = minZ + (maxZ - minZ) * fraction;
          let hits = [];
          for (const jitter of [0, 0.000317, 0.000719]) {
            ray.set(
              new THREE.Vector3(x + jitter, 2, z + jitter),
              new THREE.Vector3(0, -1, 0),
            );
            hits = interiorHits(ray, mesh);
            if (hits.length) break;
          }
          probes++;
          const floor = hits.filter(
            (hit) => Math.abs(hit.point.y - FLOOR_Y) <= 0.01,
          );
          if (
            hits.length !== 1 ||
            floor.length !== 1 ||
            Math.abs(floor[0]?.point.y - FLOOR_Y) > 0.0015
          ) {
            failures.push({
              room: name,
              x,
              z,
              actualFrontSideHits: hits.length,
              floorHits: floor.length,
              heights: hits.map((hit) => hit.point.y),
            });
          }
        }
    }
    assert.equal(probes, 240);
    assert.equal(
      failures.length,
      0,
      `Overlapping/missing floor at ${failures.length}/${probes} non-edge probes: ${JSON.stringify(failures.slice(0, 8))}`,
    );
  } finally {
    asset.release();
  }
});

test("All generated vertices and every triangle's centroid and edge midpoints remain covered by the unchanged actual443-solid ship union", () => {
  const w = wreck(),
    point = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    failures = [];
  let vertices = 0,
    triangles = 0,
    samples = 0;
  try {
    assert.equal(w.colliders.length, 443);
    const colliders = freezeSolids(w.colliders),
      before = JSON.stringify(colliders);
    const check = (p, name, detail) => {
      samples++;
      const candidates = queryStaticColliders(colliders, p, p, {
        radius: WORLD_CONTACT_TOLERANCE,
      });
      if (
        !isPositionBlocked(p, {
          colliders: candidates,
          radius: WORLD_CONTACT_TOLERANCE,
        }) &&
        failures.length < 12
      )
        failures.push({
          name,
          detail,
          point: p.toArray(),
          candidates: candidates.length,
        });
    };
    w.generatedPressureSkin.root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.attributes.position,
        index = mesh.geometry.index;
      assert.equal(mesh.material.side, THREE.FrontSide);
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        check(point, mesh.name, `vertex${i}`);
        vertices++;
      }
      for (let i = 0; i < index.count; i += 3) {
        a.fromBufferAttribute(positions, index.getX(i)).applyMatrix4(
          mesh.matrixWorld,
        );
        b.fromBufferAttribute(positions, index.getX(i + 1)).applyMatrix4(
          mesh.matrixWorld,
        );
        c.fromBufferAttribute(positions, index.getX(i + 2)).applyMatrix4(
          mesh.matrixWorld,
        );
        check(
          point
            .copy(a)
            .add(b)
            .add(c)
            .multiplyScalar(1 / 3),
          mesh.name,
          `triangle${i / 3}:centroid`,
        );
        check(
          point.copy(a).add(b).multiplyScalar(0.5),
          mesh.name,
          `triangle${i / 3}:edgeAB`,
        );
        check(
          point.copy(b).add(c).multiplyScalar(0.5),
          mesh.name,
          `triangle${i / 3}:edgeBC`,
        );
        check(
          point.copy(c).add(a).multiplyScalar(0.5),
          mesh.name,
          `triangle${i / 3}:edgeCA`,
        );
        triangles++;
      }
    });
    assert.ok(vertices > 10000 && triangles > 10000);
    assert.equal(samples, vertices + triangles * 4);
    assert.equal(
      JSON.stringify(colliders),
      before,
      "Spatial and exact contact queries leave all retained solids unchanged",
    );
    assert.equal(
      failures.length,
      0,
      `Generated surface escaped real solid contacts: ${JSON.stringify(failures)}`,
    );
  } finally {
    w.dispose();
  }
});

test("The actual tilted and scaled generated hull and full support-foot bottoms stay seated on regional terrain", () => {
  const w = wreck(),
    point = new THREE.Vector3(),
    localBounds = new THREE.Box3();
  let minimumGap = Infinity,
    count = 0;
  try {
    w.generatedPressureSkin.root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        const gap = point.y - europaSeabedHeight(point.x, point.z);
        assert.ok(
          gap >= -0.01,
          `Physical generated hull penetrates seabed by ${-gap}`,
        );
        minimumGap = Math.min(minimumGap, gap);
        localBounds.expandByPoint(w.root.worldToLocal(point.clone()));
        count++;
      }
    });
    assert.ok(count > 10000 && minimumGap < 2);
    assert.ok(localBounds.min.x >= -33.2 && localBounds.max.x <= 33.2);
    assert.ok(localBounds.min.y >= -0.72 && localBounds.max.y <= 43.42);
    assert.ok(localBounds.min.z >= -81.61 && localBounds.max.z <= 81.61);
    assert.ok(
      localBounds.getSize(point).z > 163,
      "Complete six-room length survives world fitting",
    );
    const feet = w.parent.children.filter(
      (part) => part.name === "research_wreck_terrain_foot",
    );
    assert.equal(feet.length, 4);
    for (const foot of feet) {
      const positions = foot.geometry.attributes.position;
      let minGap = Infinity,
        bottomVertices = 0;
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) > -0.7) continue;
        point.fromBufferAttribute(positions, i).applyMatrix4(foot.matrixWorld);
        const gap = point.y - europaSeabedHeight(point.x, point.z);
        assert.ok(gap >= -0.01);
        minGap = Math.min(minGap, gap);
        bottomVertices++;
      }
      assert.ok(
        bottomVertices > 0 && minGap < 0.15,
        "Every actual support disk footprint contacts terrain",
      );
    }
  } finally {
    w.dispose();
  }
});
