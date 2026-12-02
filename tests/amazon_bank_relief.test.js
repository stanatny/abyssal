import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { acquireBermudaGeologyAsset } from "../src/bermuda_geology_asset.js";
import { createAmazonBasinAprons } from "../src/amazon_basin_aprons.js";
import {
  createAmazonBedTriangleSampler,
  createAmazonBankRelief,
} from "../src/amazon_bank_relief.js";
import {
  amazonSeabedHeight,
  AMAZON_LAYOUT,
  AMAZON_WORLD,
} from "../src/amazon_config.js";
import { acquireAmazonRoot } from "../src/amazon_root_asset.js";
import { acquireAmazonDriftwood } from "../src/amazon_driftwood_asset.js";

test("flood-scoured banks retain embedded HF contours in all four habitats", () => {
  const root = new THREE.Group(),
    resources = new Set(),
    chunks = [];
  const assets = {
    buttress: acquireAmazonRoot("buttress"),
    hanging: acquireAmazonRoot("hanging"),
    wood: acquireAmazonDriftwood(),
  };
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const vertex = new THREE.Vector3(),
    plane = new THREE.Plane();
  const triangle = new THREE.Triangle(),
    closest = new THREE.Vector3();
  const depthSections = new Set();
  function distanceToTile(x, z, dx, dz) {
    b.set(x, amazonSeabedHeight(x, z + dz), z + dz);
    c.set(x + dx, amazonSeabedHeight(x + dx, z), z);
    let nearest = Infinity;
    for (const t of [0, 1]) {
      a.set(x + t * dx, amazonSeabedHeight(x + t * dx, z + t * dz), z + t * dz);
      triangle.set(a, b, c).closestPointToPoint(vertex, closest);
      nearest = Math.min(nearest, vertex.distanceTo(closest));
    }
    return nearest;
  }
  try {
    for (const step of createAmazonBankRelief(root, resources, chunks, assets))
      assert.equal(step, "flood-scoured-banks");
    assert.deepEqual(
      new Set(root.children.map((g) => g.userData.habitat)),
      new Set(["main_bend", "side_pool", "root_gallery", "lord_bank"]),
    );
    assert.equal(chunks.length, root.children.length);
    for (const { group, x, y, z, range } of chunks) {
      assert.ok(Number.isFinite(y) && y < -12 && range <= 160);
      depthSections.add(Math.floor(-z / 400));
      let exposed = false,
        embedded = false;
      for (const mesh of group.children) {
        const g = mesh.geometry,
          p = g.attributes.position;
        assert.equal(p.count, g.attributes.uv.count);
        assert.equal(p.count, g.attributes.normal.count);
        const asset = Object.values(assets).find(
          (asset) => asset.material === mesh.material,
        );
        assert.ok(asset);
        const raw = asset.geometry.attributes.position;
        const lo = asset.geometry.boundingBox.min.z,
          hi = asset.geometry.boundingBox.max.z;
        let tips = 0,
          buried = 0;
        for (let i = 0; i < p.count; i += 43) {
          vertex.fromBufferAttribute(p, i);
          const x0 = AMAZON_WORLD.minX - 30,
            dx = 4,
            dz = 65 / 22;
          const left = x0 + Math.floor((vertex.x - x0) / dx) * dx;
          const near =
            AMAZON_WORLD.minZ +
            Math.floor((vertex.z - AMAZON_WORLD.minZ) / dz) * dz;
          const xFraction = (vertex.x - left) / dx,
            zFraction = (vertex.z - near) / dz;
          const corner = xFraction + zFraction <= 1;
          a.set(corner ? left : left + dx, 0, corner ? near : near + dz);
          b.set(left, 0, near + dz);
          c.set(left + dx, 0, near);
          for (const v of [a, b, c]) v.y = amazonSeabedHeight(v.x, v.z);
          plane.setFromCoplanarPoints(a, b, c);
          if (plane.normal.y < 0) plane.negate();
          const gap = plane.distanceToPoint(vertex);
          const t = (raw.getZ(i % raw.count) - lo) / (hi - lo);
          if (t < 0.04 || t > 0.96) {
            tips++;
            if (gap < 0.015) buried++;
          }
          let nearest = distanceToTile(left, near, dx, dz);
          // 在凸缘，真实最近的支撑三角面可能位于垂直投影的相邻格内。
          if (nearest > 1.31)
            for (const ix of [-1, 0, 1])
              for (const iz of [-1, 0, 1])
                nearest = Math.min(
                  nearest,
                  distanceToTile(left + ix * dx, near + iz * dz, dx, dz),
                );
          assert.ok(nearest <= 1.31, `off bank ${x}/${z}: ${nearest}`);
          exposed ||= gap > 0.18;
          embedded ||= gap < -0.02;
        }
        if (tips)
          assert.ok(
            buried / tips >= 0.94,
            `only ${buried}/${tips} tips contact soil`,
          );
      }
      // 牛轭与黑水外壁的根须要沿岸展开，不能全部挤成一列直垂尖梢。
      if (
        group.name === "amazon_bank_fan" &&
        group.userData.habitat === "side_pool"
      ) {
        const span = new THREE.Box3()
          .setFromObject(group)
          .getSize(new THREE.Vector3());
        assert.ok(Math.max(span.x, span.z) > 24);
      }
      assert.ok(exposed && embedded, `no bank contact at ${x}/${z}`);
    }
    assert.ok(depthSections.size >= 6);
  } finally {
    for (const g of resources) g.dispose();
    for (const a of Object.values(assets)) a.release();
  }
});

test("deep basin gravel remains grounded outside the fighting basins and shares its low-detail source", () => {
  const groups = new THREE.Group(),
    chunks = [];
  const cobble = acquireBermudaGeologyAsset("rock");
  const floor = createAmazonBedTriangleSampler(),
    at = {},
    matrix = new THREE.Matrix4();
  const vertex = new THREE.Vector3(),
    pos = new THREE.Vector3(),
    distribution = new Set();
  const raw = cobble.farGeometry.attributes.position,
    used = [...new Set(cobble.farGeometry.index.array)];
  try {
    for (const _ of createAmazonBasinAprons(groups, chunks, cobble)) {
    }
    assert.ok(cobble.farGeometry.index.count / 3 <= 350);
    for (const { group } of chunks) {
      assert.equal(group.geometry, cobble.farGeometry);
      assert.equal(group.material, cobble.material);
      for (let i = 0; i < group.count; i++) {
        group.getMatrixAt(i, matrix);
        pos.setFromMatrixPosition(matrix);
        for (const basin of AMAZON_LAYOUT.basins) {
          assert.ok(
            Math.hypot(pos.x - basin.home[0], pos.z - basin.z) >
              basin.radius + 28,
          );
          if (Math.abs(pos.z - basin.z) < basin.flatHalfLength)
            distribution.add(basin.kind);
        }
        let buried = false,
          visible = false;
        for (const id of used) {
          vertex.fromBufferAttribute(raw, id).applyMatrix4(matrix);
          floor(vertex.x, vertex.z, at);
          const gap = (vertex.y - at.y) / Math.hypot(1, at.dx, at.dz);
          buried ||= gap < -0.1;
          visible ||= gap > 0.04;
          if (buried && visible) break;
        }
        assert.ok(
          buried && visible,
          "each actual HF skin must meet its mud and show a visible rim",
        );
      }
    }
    assert.equal(distribution.size, AMAZON_LAYOUT.basins.length);
  } finally {
    for (const mesh of groups.children) mesh.dispose();
    cobble.release();
  }
});
