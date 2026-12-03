import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { acquireAmazonRoot } from "../src/amazon_root_asset.js";
import { createAmazonBedTriangleSampler } from "../src/amazon_bank_relief.js";
import { createAmazonRootLandforms } from "../src/amazon_root_landforms.js";
import { bodyRadius, resolveMotion } from "../src/collision.js";
import { createAmazonPlantSurface } from "../src/amazon_plant_surface.js";

function scene() {
  const root = new THREE.Group(),
    resources = new Set(),
    chunks = [],
    colliders = [],
    surface = createAmazonBedTriangleSampler(),
    assets = {
      buttress: acquireAmazonRoot("buttress"),
      hanging: acquireAmazonRoot("hanging"),
    };
  const original = Object.fromEntries(
    Object.entries(assets).map(([key, asset]) => [
      key,
      asset.geometry.attributes.position.array.slice(),
    ]),
  );
  const iterator = createAmazonRootLandforms(
    root,
    resources,
    chunks,
    colliders,
    { assets, surface },
  );
  let step,
    yields = 0;
  do {
    step = iterator.next();
    if (!step.done) yields++;
  } while (!step.done);
  return {
    root,
    resources,
    chunks,
    colliders,
    surface,
    assets,
    original,
    stats: step.value,
    yields,
  };
}
function dispose(s) {
  for (const resource of s.resources) resource.dispose();
  for (const asset of Object.values(s.assets)) asset.release();
}
function inside(point, c) {
  const axis = c.b.clone().sub(c.a),
    t = THREE.MathUtils.clamp(
      point.clone().sub(c.a).dot(axis) / axis.lengthSq(),
      0,
      1,
    );
  return (
    point.distanceTo(c.a.clone().addScaledVector(axis, t)) <= c.radius + 1e-5
  );
}

test("giant HF root landforms occupy both arms and the gallery with real raised openings", () => {
  const s = scene();
  try {
    assert.ok(
      s.stats.count >= 12 && s.stats.count <= 18,
      JSON.stringify(s.stats),
    );
    assert.equal(s.root.children.length, s.stats.count);
    assert.equal(s.chunks.length, s.stats.count);
    assert.ok(s.yields >= s.stats.count);
    assert.ok(s.stats.records.some((r) => r.habitat === "root_gallery"));
    for (const side of [-1, 1])
      assert.ok(
        s.stats.records.some(
          (r) => r.habitat === "main_bend" && r.side === side,
        ),
      );
    assert.ok(
      s.stats.records.filter((r) => r.openingWitness.type === "through")
        .length >= 3,
    );
    assert.ok(
      s.stats.records.some(
        (r) =>
          r.openingWitness.type === "bypass" && r.innerWitness.length === 12,
      ),
    );
    assert.ok(s.colliders.length > 0);
    assert.ok(
      s.colliders.every(
        (c) => c.kind === "amazon_root_landform" && c.type === "capsule",
      ),
    );
    for (const record of s.stats.records) {
      assert.ok(record.maxAboveBed >= 20 && record.maxAboveBed <= 45.1);
      const group = s.root.children.find(
        (g) => g.userData.landformId === record.id,
      );
      assert.equal(group.userData.openingWitness.length, 30);
      for (const witness of [
        group.userData.openingWitness,
        group.userData.innerWitness,
      ].filter(Boolean)) {
        const start = new THREE.Vector3(...witness.start),
          end = new THREE.Vector3(...witness.end),
          forward = end.clone().sub(start).normalize(),
          result = resolveMotion(start, end, {
            radius: bodyRadius(witness.length),
            length: (witness.length * 0.52) / 0.42,
            forward,
            colliders: s.colliders,
          });
        assert.ok(
          new THREE.Vector3().copy(result.position).distanceTo(end) < 1e-5,
          record.id,
        );
        assert.equal(result.contacts.length, 0, record.id);
      }
    }
  } finally {
    dispose(s);
  }
});

test("every actual deformed HF triangle fits one local root capsule, not an opening-filling group box", () => {
  const s = scene();
  try {
    for (const group of s.root.children) {
      for (const mesh of group.children) {
        const p = mesh.geometry.attributes.position,
          indices = mesh.geometry.index,
          contacts = s.colliders.filter(
            (c) =>
              c.userData.landformId === group.userData.landformId &&
              c.userData.rootIndex === mesh.userData.rootIndex,
          );
        assert.ok(contacts.length >= 6 && contacts.length <= 12);
        assert.ok(contacts.every((c) => c.radius <= 8));
        let attached = false;
        for (let v = 0; v < p.count; v++) {
          const point = new THREE.Vector3().fromBufferAttribute(p, v),
            above = point.y - s.surface(point.x, point.z, {}).y,
            normal = new THREE.Vector3().fromBufferAttribute(
              mesh.geometry.attributes.normal,
              v,
            );
          attached ||= above < 0.8;
          assert.ok(above > -2);
          assert.ok(
            Number.isFinite(normal.length()) &&
              Math.abs(normal.length() - 1) < 4e-5,
          );
          assert.ok(mesh.geometry.boundingBox.containsPoint(point));
        }
        assert.ok(
          attached,
          "Root must attach to the actual bed instead of floating",
        );
        for (let i = 0; i < indices.count; i += 3) {
          const points = [0, 1, 2].map((k) =>
            new THREE.Vector3().fromBufferAttribute(p, indices.getX(i + k)),
          );
          assert.ok(
            contacts.some((c) => points.every((v) => inside(v, c))),
            `${group.name} triangle${i / 3}`,
          );
        }
      }
    }
    for (const [key, asset] of Object.entries(s.assets))
      assert.deepEqual(
        asset.geometry.attributes.position.array,
        s.original[key],
      );
  } finally {
    dispose(s);
  }
});

test("Float32 rendered field produces usable openings and rejected staged work cancels cleanly", (t) => {
  const fieldResources = new Set(),
    surface = createAmazonPlantSurface(fieldResources),
    root = new THREE.Group(),
    resources = new Set(),
    chunks = [],
    colliders = [],
    assets = {
      buttress: acquireAmazonRoot("buttress"),
      hanging: acquireAmazonRoot("hanging"),
    };
  try {
    const iterator = createAmazonRootLandforms(
      root,
      resources,
      chunks,
      colliders,
      { assets, surface },
    );
    let step;
    do {
      step = iterator.next();
    } while (!step.done);
    assert.ok(step.value.count >= 10 && step.value.count <= 16);
    assert.ok(step.value.records.some((r) => r.habitat === "root_gallery"));
    const blockedRoot = new THREE.Group(),
      blockedResources = new Set(),
      blocked = [
        {
          type: "box",
          x: 0,
          y: -400,
          z: -1100,
          halfSize: { x: 1000, y: 800, z: 1400 },
        },
      ];
    const cancelled = createAmazonRootLandforms(
      blockedRoot,
      blockedResources,
      [],
      blocked,
      { assets, surface },
    );
    let disposed = 0;
    const original = THREE.BufferGeometry.prototype.dispose;
    t.mock.method(THREE.BufferGeometry.prototype, "dispose", function () {
      disposed++;
      return original.call(this);
    });
    assert.equal(cancelled.next().done, false);
    assert.equal(blockedRoot.children.length, 0);
    assert.equal(blocked.length, 1);
    cancelled.return();
    assert.equal(blockedResources.size, 0);
    assert.ok(
      disposed >= 2,
      "Cancelled rejected roots must release their uncommitted bent geometries",
    );
    t.mock.restoreAll();
  } finally {
    for (const resource of resources) resource.dispose();
    for (const resource of fieldResources) resource.dispose();
    for (const asset of Object.values(assets)) asset.release();
  }
});

test("landform construction appends contacts and owns only bent copies", () => {
  const s = scene();
  try {
    let sharedDisposals = 0,
      privateDisposals = 0;
    for (const asset of Object.values(s.assets))
      asset.geometry.addEventListener("dispose", () => sharedDisposals++);
    for (const resource of s.resources)
      resource.addEventListener?.("dispose", () => privateDisposals++);
    for (const resource of s.resources) resource.dispose();
    assert.equal(sharedDisposals, 0);
    assert.equal(privateDisposals, s.stats.rootCount);
    s.resources.clear();
  } finally {
    dispose(s);
  }
});
