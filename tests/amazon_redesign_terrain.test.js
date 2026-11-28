import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  AMAZON_WORLD as W,
  AMAZON_LAYOUT as L,
  AMAZON_LORD_SITES,
  AMAZON_BIOMES,
  amazonChannels,
  amazonWaterways,
  amazonCentralChannel,
  amazonSurfaceHeight,
  amazonSeabedHeight,
  amazonIslandCeiling,
} from "../src/amazon_config.js";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import {
  bodyRadius,
  bodyOffsets,
  isPositionBlocked,
  resolveMotion,
} from "../src/collision.js";
import { createStaticColliderGrid } from "../src/static_collider_grid.js";

let ocean, grid;
before(() => {
  ocean = createAmazonOcean(new THREE.Group());
  grid = createStaticColliderGrid(ocean.colliders);
});
after(() => ocean?.dispose());

test("Amazon grows real wet area and bed depth rather than only its boundary metadata", () => {
  assert.equal((W.maxX - W.minX) * (W.maxZ - W.minZ), 3585600);
  let wet = 0,
    deepest = 0;
  for (let z = W.minZ; z <= W.maxZ; z += 10)
    for (let x = W.minX; x <= W.maxX; x += 10) {
      const depth = -amazonSeabedHeight(x, z);
      if (depth > 0) wet += 100;
      deepest = Math.max(deepest, depth);
      assert.ok(depth < W.maxDepth, "the rendered bed fits inside the world");
    }
  // 同一10m采样的发布基线为976500；不把不可游玩的陆地算进密度分母。
  assert.ok(wet > 976500 * 2.4, `${wet} wet square units`);
  assert.ok(deepest > 740 && deepest < 820, `${deepest} actual depth`);
});

test("The published juvenile nursery height samples remain unchanged", () => {
  // 发布版本48355ee的独立高度记录；与候选地形实现分开保存。
  const samples = [
    [-180, 75, -47.043971020619516, -47.043971020619516],
    [-60, 75, -51.29241767426488, -51.29241767426488],
    [0, 75, -47.79172331948008, -47.79172331948008],
    [60, 75, -44.556640985209015, -44.556640985209015],
    [180, 75, -49.32957671174524, -49.32957671174524],
    [-180, 0, -49.06595345157179, -49.06595345157179],
    [-60, 0, -46.715793211978244, -46.715793211978244],
    [0, 0, -48, -48],
    [60, 0, -49.28420678802176, -49.28420678802176],
    [180, 0, -46.934046548428235, -46.934046548428235],
    [-180, -100, -48.38265297117303, -48.38265297117303],
    [-60, -100, -23.66446745820305, -23.66446745820305],
    [0, -100, -29.221894191689366, -29.221894191689366],
    [60, -100, -21.676365264968503, -21.676365264968503],
    [180, -100, -49.35015742087203, -49.35015742087203],
    [-180, -155, 4.083475580218835, 2.2804937814209296],
    [-60, -155, 17.09217411345393, 15.180536372391593],
    [0, -155, 14.768063312016299, 12.818785883118448],
    [60, -155, 10.877278163791704, 8.827381819530686],
    [180, -155, -56.12338947004892, -56.13583255893332],
  ];
  for (const [x, z, surface, bed] of samples) {
    assert.ok(Math.abs(amazonSurfaceHeight(x, z) - surface) < 1e-9);
    assert.ok(Math.abs(amazonSeabedHeight(x, z) - bed) < 1e-9);
  }
});

function followPath(name, points, length) {
  for (const direction of [1, -1]) {
    const path = direction === 1 ? points : [...points].reverse();
    for (let n = 1; n < path.length; n++) {
      const a = new THREE.Vector3(...path[n - 1]),
        b = new THREE.Vector3(...path[n]),
        forward = b.clone().sub(a).normalize(),
        steps = Math.ceil(a.distanceTo(b) / 4),
        radius = bodyRadius(length),
        options = {
          radius,
          length,
          forward,
          colliders: grid.query,
          bounds: W,
          floorHeight: (x, z) => amazonSeabedHeight(x, z) + radius,
        };
      let previous = a;
      for (let i = 0; i <= steps; i++) {
        const target = a.clone().lerp(b, i / steps),
          label = `${name} ${length}m dir${direction} ${target.toArray()}`;
        assert.equal(isPositionBlocked(target, options), false, label);
        for (const offset of bodyOffsets(options))
          assert.ok(
            target.y + offset.y - radius >
              amazonSeabedHeight(target.x + offset.x, target.z + offset.z),
            `${label}: full body above the bed`,
          );
        const result = resolveMotion(previous, target, options).position;
        assert.ok(
          target.distanceTo(new THREE.Vector3(result.x, result.y, result.z)) <
            0.1,
          `${label}: no hidden floor projection or blocked segment`,
        );
        previous = target;
      }
    }
  }
}

test("Both meandering main channels and both oxbows admit complete juvenile and adult routes", () => {
  for (const length of [3, 30]) {
    for (const side of [-1, 1]) {
      const points = [];
      for (let z = -175; z >= -2270; z -= 5)
        points.push([
          amazonChannels(z).find((c) => c.side === side).center,
          -28,
          z,
        ]);
      followPath(`main ${side}`, points, length);
    }
    for (const site of L.sidePools) {
      const points = [];
      for (
        let z = site.z - site.halfLength;
        z <= site.z + site.halfLength;
        z += 5
      ) {
        const channel =
          amazonWaterways(z).find((c) => c.id === site.id) ||
          amazonChannels(z).find((c) => c.side === site.side);
        points.push([channel.center, -30, z]);
      }
      followPath(site.id, points, length);
    }
  }
});

test("Four true cross-cuts and the winding roofed route connect rather than opening the whole island", () => {
  for (const z of L.crossings) {
    const [west, east] = amazonChannels(z);
    for (const length of [3, 30])
      followPath(
        `crossing ${z}`,
        [
          [west.center, -60, z],
          [amazonCentralChannel(z).center, -60, z],
          [east.center, -60, z],
        ],
        length,
      );
  }
  const points = [];
  for (let z = -240; z >= -2200; z -= 5)
    points.push([amazonCentralChannel(z).center, -65, z]);
  followPath("central roofed river", points, 30);
  const x = amazonCentralChannel(-530).center + 150,
    z = -530,
    roof = amazonIslandCeiling(x, z),
    floor = amazonSeabedHeight(x, z);
  assert.ok(
    roof - floor < bodyRadius(30) * 2,
    "a clay ridge closes the adult shortcut",
  );
  assert.ok(floor < roof - 4, "ridge and roof do not overlap");
});

test("Lord basins have broad deep floors, true full-depth banks and legal map landmarks", () => {
  for (const site of Object.values(AMAZON_LORD_SITES)) {
    for (let dz = -220; dz <= 220; dz += 20)
      for (let dx = -190; dx <= 190; dx += 20)
        assert.ok(
          site.home[1] - amazonSeabedHeight(site.home[0] + dx, site.z + dz) >
            100,
          `${site.kind}: wide-bottom body and maneuvering reserve`,
        );
  }
  const banks = ocean.colliders.filter((c) => c.kind === "river_bank");
  assert.ok(banks.length > 500);
  assert.ok(banks.every((c) => c.y - c.halfSize.y <= -W.maxDepth - 20));
  for (const x of [-705, 705])
    for (const z of [-500, -1500, -2050])
      assert.equal(
        isPositionBlocked(new THREE.Vector3(x, -850, z), {
          radius: bodyRadius(30),
          colliders: grid.query,
        }),
        true,
        "deep water cannot bypass the external river banks",
      );
  for (const site of AMAZON_BIOMES) {
    const [x, y, z] = site.anchor;
    assert.ok(y > amazonSeabedHeight(x, z) + 3, `${site.id}: real water`);
    assert.equal(
      isPositionBlocked(new THREE.Vector3(x, y, z), {
        radius: 1,
        colliders: grid.query,
      }),
      false,
      `${site.id}: landmark is not in a solid`,
    );
  }
});

test("Rendered floor tiles and forest roofs agree with their physical samplers", () => {
  ocean.root.updateMatrixWorld(true);
  const floors = [],
    ceilings = [];
  ocean.root.traverse((n) => {
    if (n.name === "river_lowest_floor") floors.push(n);
    if (n.name === "eroded_island_cap") ceilings.push(n);
  });
  const samples = [
    ...AMAZON_BIOMES.map((b) => [b.anchor[0], b.anchor[2]]),
    ...L.crossings.map((z) => [amazonCentralChannel(z).center, z]),
  ];
  for (const [x, z] of samples) {
    const expected = amazonSeabedHeight(x, z),
      ray = new THREE.Raycaster(
        new THREE.Vector3(x, 60, z),
        new THREE.Vector3(0, -1, 0),
      ),
      hit = ray.intersectObjects(floors)[0];
    assert.ok(hit, `${x},${z}: rendered floor exists`);
    assert.ok(
      Math.abs(hit.point.y - expected) < 1.2,
      `${x},${z}: floor agrees`,
    );
  }
  for (const z of L.crossings) {
    const x = amazonCentralChannel(z).center,
      ray = new THREE.Raycaster(
        new THREE.Vector3(x, -60, z),
        new THREE.Vector3(0, 1, 0),
      ),
      hit = ray.intersectObjects(ceilings)[0];
    assert.ok(hit, `${z}: real forest ceiling`);
    assert.ok(Math.abs(hit.point.y - amazonIslandCeiling(x, z)) < 0.3);
  }
  ocean.update(0, new THREE.Vector3(0, -60, -900));
  const localVisible = floors.filter((m) => m.visible).length;
  assert.ok(
    localVisible < floors.length / 2,
    "far floor tiles leave the render set",
  );
  assert.ok(
    ocean.colliders.length > 2000,
    "render culling preserves real solids",
  );
});
