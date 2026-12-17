import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createOcean, seabedBaseHeight, seabedHeight } from "../src/ocean.js";
import { LANDMARK_CLEARINGS } from "../src/ocean_extra.js";
import {
  bermudaLegacySeabedHeight,
  bermudaSeabedHeight,
} from "../src/bermuda_terrain.js";
import { WRECK_BED } from "../src/bermuda_sites.js";
import { marianaSeabedHeight } from "../src/mariana_config.js";
import { europaSeabedHeight } from "../src/europa_config.js";
import { createEuropaOcean } from "../src/europa_ocean.js";

test("Hawaii keeps its nursery, full landmark clearings, arch feet and lava supports on the old bed", () => {
  for (let x = -300; x <= 300; x += 30)
    for (let z = -120; z <= 140; z += 20)
      assert.equal(seabedHeight(x, z), seabedBaseHeight(x, z));
  for (const { x, z, radius } of LANDMARK_CLEARINGS)
    for (const dx of [-radius, 0, radius])
      for (const dz of [-radius, 0, radius])
        assert.equal(
          seabedHeight(x + dx, z + dz),
          seabedBaseHeight(x + dx, z + dz),
        );
  for (const [x, z, radius] of [
    [-39, -226, 23],
    [93, -445, 28],
    [-122, -701, 33],
    [-174, -1030, 39],
  ])
    for (const dx of [-radius, 0, radius])
      assert.equal(seabedHeight(x + dx, z), seabedBaseHeight(x + dx, z));
  for (const [x, z, radius] of [
    [-42, -555, 18],
    [137, -728, 24],
    [-61, -942, 33],
    [153, -1091, 27],
  ])
    for (const dx of [-1.5 * radius, 0, 1.5 * radius])
      for (const dz of [-1.5 * radius, 0, 1.5 * radius])
        assert.equal(
          seabedHeight(x + dx, z + dz),
          seabedBaseHeight(x + dx, z + dz),
        );
});

test("Bermuda keeps the complete wreck support and both original arch approaches", () => {
  for (let x = WRECK_BED.minX; x <= WRECK_BED.maxX; x += 5)
    for (let z = WRECK_BED.minZ; z <= WRECK_BED.maxZ; z += 5)
      assert.equal(bermudaSeabedHeight(x, z), -486);
  for (const [x, z] of [
    [-245, -365],
    [170, -775],
  ])
    for (const dx of [-50, 0, 50])
      for (const dz of [-30, 0, 30])
        assert.equal(
          bermudaSeabedHeight(x + dx, z + dz),
          bermudaLegacySeabedHeight(x + dx, z + dz),
        );
  // 这些点来自改动前的真实支撑床；新沉积场不能改变嘴前凹槽、入口或领主盆地。
  for (const [x, z, y] of [
    [-85, -1410, -538],
    [-290, -1590, -664.019536451255],
    [230, -1570, -703.9893112407574],
  ])
    assert.equal(bermudaSeabedHeight(x, z), y);
});

test("Mariana retains the nursery, refuge bed and final arrival corridor", () => {
  for (const [x, z, y] of [
    [0, 75, -37],
    [-125, -20, -47.12920437436504],
    [0, -460, -2770],
    [40, -490, -2768.1269146107365],
    [0, -430, -2770],
    [-90, -540, -2769.9899967096394],
    [90, -350, -2769.986870474365],
  ])
    assert.equal(marianaSeabedHeight(x, z), y);
});

test("Europa keeps the wreck bench, arch supports, lord arena and rescue approach", () => {
  for (const [x, z, y] of [
    [0, 75, -83.72632317356877],
    [96, -797, -722.4000000000001],
    [220, -1190, -1262.3803737483217],
    [-232, -789, -722.085159512448],
    [200, -621, -505.5006888655119],
    [-184, -317, -229.32656592477585],
    [-320, -317, -228.77023026434563],
    [96, -910, -806.6081139038785],
    [120, -1000, -982.7526219305743],
  ])
    assert.equal(europaSeabedHeight(x, z), y);
});

function assertTriangleHeight(ocean, name, points) {
  const floors = [];
  ocean.root.traverse((mesh) => {
    if (
      mesh.isMesh &&
      mesh.userData.terrainContact &&
      (!name || mesh.name === name)
    )
      floors.push(mesh);
  });
  ocean.root.updateMatrixWorld(true);
  const ray = new T.Raycaster(),
    down = new T.Vector3(0, -1, 0);
  assert.ok(floors.length);
  for (const [x, z] of points) {
    ray.set(new T.Vector3(x, 100, z), down);
    const hits = ray.intersectObjects(floors, false);
    assert.ok(hits.length, `No rendered floor at ${x}, ${z}`);
    assert.ok(
      // Float32 网格坐标的规则间距舍入误差低于十分之一毫米。
      Math.abs(ocean.heightAt(x, z) - hits[0].point.y) < 1e-4,
      `Floor mismatch at ${x}, ${z}`,
    );
  }
}

test("Hawaii exposes its final rendered triangles to ordinary placement and physics", () => {
  const ocean = createOcean(new T.Group());
  try {
    assertTriangleHeight(ocean, null, [
      [-240.7, -380.1],
      [175.2, -210.4],
      [-60.1, -860.3],
      [23.7, 68.1],
    ]);
  } finally {
    ocean.dispose();
  }
});

test("Europa exposes scaled final triangles and uses them for the rescue scenery", () => {
  const ocean = createEuropaOcean(new T.Group());
  try {
    assertTriangleHeight(ocean, "europa_lowest_ground", [
      [-340.7, -420.1],
      [335.2, -600.4],
      [-230.1, -1360.3],
      [23.7, 68.1],
    ]);
    assert.ok(ocean.rescue);
    assert.equal(
      ocean.rescue.art.sites.rendezvous.y,
      ocean.heightAt(220, -1190) + 18,
    );
  } finally {
    ocean.dispose();
  }
});
