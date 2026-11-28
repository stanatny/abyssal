import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  AMAZON_WORLD as W,
  AMAZON_LAYOUT,
  amazonSeabedHeight,
  amazonSurfaceHeight,
  amazonWaterways,
} from "../src/amazon_config.js";
import { sampleAmazonAtmosphere } from "../src/amazon_atmosphere.js";
import { amazonWaterlilyLayout } from "../src/amazon_waterlilies.js";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { createAmazonSurfaceWood } from "../src/amazon_surface_wood.js";

const scene = new T.Scene(),
  ocean = createAmazonOcean(scene);
test.after(() => ocean.dispose());
const all = (name) => {
  const found = [];
  ocean.root.traverse((node) => {
    if (node.name === name) found.push(node);
  });
  return found;
};
const distanceToSegment = (p, a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    denominator = dx * dx + dy * dy + dz * dz,
    t = denominator
      ? Math.max(
          0,
          Math.min(
            1,
            ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) /
              denominator,
          ),
        )
      : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy, p.z - a.z - t * dz);
};

test("expanded river has spatial blackwater and gradual sediment with clear nursery and battle silhouettes", () => {
  const shared = {},
    nursery = sampleAmazonAtmosphere({ x: 0, y: -18, z: 75 });
  assert.equal(
    sampleAmazonAtmosphere({ x: 0, y: -90, z: -900 }, shared),
    shared,
  );
  assert.equal(nursery.blackwater, 0);
  assert.equal(nursery.sediment, 0);
  for (const pool of AMAZON_LAYOUT.sidePools) {
    const channel = amazonWaterways(pool.z).find((c) => c.id === pool.id),
      cloudy = sampleAmazonAtmosphere({ x: channel.center, y: -80, z: pool.z });
    assert.ok(cloudy.blackwater > 0.95);
    assert.ok(cloudy.fogDensity > nursery.fogDensity * 1.8);
    assert.ok(
      cloudy.ambientMultiplier >= 0.72,
      "near prey and warnings retain a lit silhouette",
    );
    assert.ok(cloudy.sunMultiplier >= 0.36);
    const neighbor = sampleAmazonAtmosphere({
      x: channel.center + 2,
      y: -80,
      z: pool.z + 2,
    });
    assert.ok(Math.abs(neighbor.fogDensity - cloudy.fogDensity) < 0.0005);
  }
  for (const basin of AMAZON_LAYOUT.basins) {
    const visible = sampleAmazonAtmosphere({
      x: basin.home[0],
      y: basin.home[1],
      z: basin.home[2],
    });
    assert.ok(visible.refuge > 0.95);
    assert.ok(visible.fogDensity < 0.0105);
  }
  let sedimentFound = false;
  for (let z = W.minZ; z <= -155; z += 70)
    for (let x = W.minX; x <= W.maxX; x += 60) {
      const values = sampleAmazonAtmosphere({ x, y: -120, z }, shared);
      assert.ok(Object.values(values).every(Number.isFinite));
      assert.ok(values.fogDensity >= 0.0072 && values.fogDensity <= 0.0175);
      if (values.sediment > 0.9) sedimentFound = true;
    }
  assert.ok(
    sedimentFound,
    "silt pockets exist separately from the tannin oxbows",
  );
});

test("water and accepted forest assets cover the expanded width and southern reaches", () => {
  const water = all("amazon_river_water")[0];
  water.geometry.computeBoundingBox();
  const box = water.geometry.boundingBox;
  assert.ok(box.min.x <= W.minX - 19 && box.max.x >= W.maxX + 19);
  assert.ok(box.min.z < W.minZ && box.max.z > W.maxZ);
  let west = false,
    east = false,
    south = false;
  const matrix = new T.Matrix4(),
    position = new T.Vector3();
  for (const mesh of [
    ...all("rainforest_kapok_far_hf"),
    ...all("rainforest_palm_hf"),
  ])
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      assert.ok(position.x >= W.minX - 15 && position.x <= W.maxX + 15);
      assert.ok(
        position.y <= amazonSurfaceHeight(position.x, position.z) + 0.001,
      );
      west ||= position.x < -600;
      east ||= position.x > 600;
      south ||= position.z < -2180;
    }
  assert.ok(
    west && east && south,
    "trees must not collapse into the old ±465 m strip",
  );
  const roots = ocean.colliders.filter((c) => c.kind === "flooded_root");
  assert.ok(roots.some((c) => c.a.z < -2180));
});

test("water lilies occupy legal shallow shoreline water across the enlarged route", () => {
  const { leaves, flowers } = amazonWaterlilyLayout();
  assert.ok(leaves.length > 300 && leaves.length < 450);
  assert.ok(leaves.some((leaf) => leaf.z < -2100));
  for (const leaf of leaves) {
    assert.equal(leaf.y, W.surfaceY + 0.035);
    assert.ok(amazonSeabedHeight(leaf.x, leaf.z) > -80);
    for (let j = 0; j < 16; j++) {
      const angle = (j * Math.PI) / 8,
        radius = leaf.diameter * 0.5 + 0.12;
      assert.ok(
        amazonSurfaceHeight(
          leaf.x + Math.cos(angle) * radius,
          leaf.z + Math.sin(angle) * radius,
        ) <=
          W.surfaceY - 0.3,
      );
    }
  }
  assert.ok(flowers.length > 20);
});

test("all fitted HF driftwood and drowned grove surfaces remain inside their real contact envelopes", () => {
  const matrix = new T.Matrix4(),
    point = new T.Vector3();
  for (const [name, kind] of [
    ["river_logs", "submerged_driftwood"],
    ["drowned_oxbow_grove_hf", "drowned_grove_timber"],
    ["flooded_channel_grove_hf", "flooded_channel_timber"],
  ]) {
    const contacts = ocean.colliders.filter((c) => c.kind === kind),
      instances = [];
    for (const mesh of all(name))
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        instances.push({ mesh, matrix: matrix.clone() });
      }
    assert.ok(instances.length > 0);
    assert.equal(instances.length, contacts.length);
    for (let i = 0; i < instances.length; i++) {
      const { mesh, matrix } = instances[i],
        contact = contacts[i],
        positions = mesh.geometry.attributes.position;
      const halfAxis = mesh.userData.contactAxisHalfLength || 6;
      assert.ok(
        new T.Vector3(0, 0, -halfAxis)
          .applyMatrix4(matrix)
          .distanceTo(contact.a) < 0.0003,
      );
      assert.ok(
        new T.Vector3(0, 0, halfAxis)
          .applyMatrix4(matrix)
          .distanceTo(contact.b) < 0.0003,
      );
      for (let vertex = 0; vertex < positions.count; vertex++) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        assert.ok(
          distanceToSegment(point, contact.a, contact.b) <=
            contact.radius + 0.0003,
          `${kind} actual skin leaves physical envelope`,
        );
      }
    }
  }
});

test("large new floor obstacles preserve all four crossings and the lords' moving body reservations", () => {
  for (const collider of ocean.colliders.filter((c) =>
    ["riverbed_stone", "submerged_driftwood", "drowned_grove_timber"].includes(
      c.kind,
    ),
  )) {
    const point = collider.a
      ? collider.a.clone().lerp(collider.b, 0.5)
      : new T.Vector3(collider.x, collider.y, collider.z);
    for (const basin of AMAZON_LAYOUT.basins)
      assert.ok(
        Math.hypot(point.x - basin.home[0], point.z - basin.z) >
          basin.radius + 23,
        "keep the actual moving lord envelope clear",
      );
  }
  const logs = ocean.colliders.filter((c) => c.kind === "submerged_driftwood");
  for (const log of logs)
    for (let i = 0; i <= 12; i++) {
      const point = log.a.clone().lerp(log.b, i / 12);
      for (const z of AMAZON_LAYOUT.crossings)
        assert.ok(
          Math.abs(point.z - z) >= 24,
          "fitted timber cannot migrate into an intended cross-cut",
        );
    }
});

test("every bent HF bank-root vertex remains inside the matched physical root chains", () => {
  const contacts = ocean.colliders.filter((c) => c.kind === "flooded_root"),
    point = new T.Vector3();
  for (const mesh of all("riverbank_roots_hf")) {
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox.clone().expandByScalar(3),
      nearby = contacts.filter((c) => {
        const bounds = new T.Box3()
          .setFromPoints([c.a, c.b])
          .expandByScalar(c.radius);
        return box.intersectsBox(bounds);
      });
    assert.ok(nearby.length > 0);
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i);
      assert.ok(
        nearby.some(
          (c) => distanceToSegment(point, c.a, c.b) <= c.radius + 0.0003,
        ),
        "visible root skin cannot extend beyond all physical roots",
      );
    }
  }
});

test("floating timber's complete moving skin stays in water at the new marginal routes", () => {
  const root = new T.Group(),
    resources = new Set(),
    wood = createAmazonSurfaceWood(root, resources),
    mesh = wood.root.getObjectByName("floating_logs_hf"),
    matrix = new T.Matrix4(),
    point = new T.Vector3();
  try {
    assert.ok(wood.colliders.length >= 20 && wood.colliders.length <= 34);
    for (const time of [0, 17, 47, 113, 201, 359]) {
      wood.update(time, { y: 0 });
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const collider = wood.colliders[i];
        for (
          let vertex = 0;
          vertex < mesh.geometry.attributes.position.count;
          vertex++
        ) {
          point
            .fromBufferAttribute(mesh.geometry.attributes.position, vertex)
            .applyMatrix4(matrix);
          assert.ok(
            distanceToSegment(point, collider.a, collider.b) <=
              collider.radius + 0.0003,
          );
          assert.ok(point.y > amazonSurfaceHeight(point.x, point.z) + 0.5);
          assert.ok(
            amazonWaterways(point.z).every(
              (channel) => Math.abs(channel.center - point.x) > 38,
            ),
          );
          assert.ok(
            AMAZON_LAYOUT.crossings.every((z) => Math.abs(point.z - z) > 22),
          );
          assert.ok(mesh.boundingBox.containsPoint(point));
        }
      }
    }
  } finally {
    root.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
    });
    for (const resource of resources) resource.dispose();
  }
});

test("riverbed chunks cull laterally and scene disposal releases owned resources exactly once", () => {
  const chunks = all("riverbed_ecology_chunk");
  assert.ok(chunks.length > 50);
  ocean.update(1, new T.Vector3(-500, -100, -1600));
  const initial = chunks.map((chunk) => chunk.visible);
  ocean.update(1, new T.Vector3(500, -100, -1600));
  assert.ok(chunks.some((chunk, i) => initial[i] && !chunk.visible));
  assert.ok(chunks.some((chunk, i) => !initial[i] && chunk.visible));
  const geometry = all("amazon_river_water")[0].geometry;
  let disposed = 0;
  geometry.addEventListener("dispose", () => disposed++);
  ocean.dispose();
  ocean.dispose();
  assert.equal(disposed, 1);
  assert.equal(scene.children.length, 0);
});
