import test from "node:test";
import assert from "node:assert/strict";
import { seabedBaseHeight } from "../src/ocean.js";
import {
  atlantisNaturalSeabedHeight,
  atlantisSeabedHeight,
  ATLANTIS_EXCAVATION_SITES,
} from "../src/atlantis_terrain.js";
import { ATLANTIS_CITY_BOUNDS } from "../src/atlantis_city_plan.js";
import {
  odysseyBaseSeabedHeight,
  odysseySeabedHeight,
  odysseyPreviousSeabedHeight,
  ODYSSEY_SITES,
  expandOdysseyXZ,
} from "../src/odyssey_config.js";
import {
  penglaiBaseHeight,
  penglaiHeightAt,
  PENGLAI_WORLD,
} from "../src/penglai_config.js";

function inspectGrid(base, current, bounds, step, maximum) {
  let changed = 0;
  let largest = 0;
  for (let x = bounds[0]; x <= bounds[1]; x += step) {
    for (let z = bounds[2]; z <= bounds[3]; z += step) {
      const original = base(x, z);
      const actual = current(x, z);
      const delta = actual - original;
      assert.ok(Number.isFinite(actual), `Finite terrain at ${x}, ${z}`);
      assert.ok(
        Math.abs(delta) <= maximum,
        `Bounded relief at ${x}, ${z}: ${delta}`,
      );
      if (Math.abs(delta) > 0.001) changed++;
      largest = Math.max(largest, Math.abs(delta));
    }
  }
  return { changed, largest };
}

function sampleRectangle(bounds, visit) {
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      visit(
        bounds.minX + (bounds.maxX - bounds.minX) * u,
        bounds.minZ + (bounds.maxZ - bounds.minZ) * v,
      );
    }
  }
}

test("Atlantis preserves paving, nursery and complete excavations independently of Hawaii relief", () => {
  sampleRectangle(ATLANTIS_CITY_BOUNDS, (x, z) => {
    assert.equal(atlantisNaturalSeabedHeight(x, z), seabedBaseHeight(x, z));
  });
  for (let x = -300; x <= 300; x += 30) {
    for (let z = -100; z <= 140; z += 20) {
      assert.equal(atlantisNaturalSeabedHeight(x, z), seabedBaseHeight(x, z));
    }
  }
  for (const site of ATLANTIS_EXCAVATION_SITES) {
    sampleRectangle(site.bounds, (x, z) => {
      assert.equal(atlantisNaturalSeabedHeight(x, z), seabedBaseHeight(x, z));
      assert.ok(atlantisSeabedHeight(x, z) <= seabedBaseHeight(x, z));
    });
    if (site.trench)
      sampleRectangle(site.trench, (x, z) => {
        assert.equal(atlantisNaturalSeabedHeight(x, z), seabedBaseHeight(x, z));
      });
  }
});

test("Atlantis has real bounded relief outside the protected city and retains the world floor", () => {
  const result = inspectGrid(
    seabedBaseHeight,
    atlantisNaturalSeabedHeight,
    [-300, 300, -1150, 140],
    10,
    2.1,
  );
  assert.ok(
    result.changed > 50,
    `Changed outer-floor samples: ${result.changed}`,
  );
  assert.ok(result.largest > 0.1, `Visible outer relief: ${result.largest}`);
  for (let x = -300; x <= 300; x += 4) {
    const original = seabedBaseHeight(x, -1150);
    if (original <= -740)
      assert.equal(atlantisNaturalSeabedHeight(x, -1150), original);
  }
});

test("Odyssey keeps the complete original coast, guardian homes and fixed task foundations", () => {
  for (let x = -680; x <= 680; x += 40) {
    for (const z of [-200, -100, 0, 100, 180]) {
      assert.equal(
        odysseySeabedHeight(x, z),
        odysseyPreviousSeabedHeight(x, z),
      );
    }
  }
  // 独立记录已交付的固定地点高程，避免新旧两个包装器同时漂移。
  for (const [x, z, expected] of [
    [-160, -600, -260.9704649539473],
    [-430, -950, -444.81400676134524],
    [261.383, -795, -376.4265125320866],
    [-280, -1558, -824.7496478579221],
    [266, -1942, -1103.0412429333844],
    [-90, -1800, -973.3123396415327],
    [-20, -1494, -791.3199084387213],
  ]) {
    assert.ok(
      Math.abs(odysseySeabedHeight(x, z) - expected) < 1e-10,
      `Fixed Odyssey floor at ${x}, ${z}`,
    );
  }
  for (const bounds of [
    { minX: -490, maxX: -370, minZ: -1005, maxZ: -895 },
    { minX: -230, maxX: -90, minZ: -650, maxZ: -550 },
    { minX: -615, maxX: -370, minZ: -1100, maxZ: -885 },
    { minX: -310, maxX: 80, minZ: -1685, maxZ: -1445 },
  ])
    sampleRectangle(bounds, (x, z) => {
      assert.equal(odysseySeabedHeight(x, z), odysseyBaseSeabedHeight(x, z));
    });
});

test("Odyssey preserves grown-body floor support under the primary route and return/current lanes", () => {
  const route = [
    [0, 75],
    [-15, -140],
    ODYSSEY_SITES.garden,
    ODYSSEY_SITES.passage,
    expandOdysseyXZ(-170, -1110),
    expandOdysseyXZ(145, -1370),
    expandOdysseyXZ(0, -1650),
  ];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i];
    for (let u = 0; u <= 1; u += 0.025) {
      for (const [dx, dz] of [
        [0, 0],
        [-14, -14],
        [14, 14],
      ]) {
        const x = a[0] + (b[0] - a[0]) * u + dx;
        const z = a[1] + (b[1] - a[1]) * u + dz;
        assert.equal(odysseySeabedHeight(x, z), odysseyBaseSeabedHeight(x, z));
      }
    }
  }
  for (const [x, first, last] of [
    [-90, -2164, -900],
    [180, -2220, -65],
    [-260, -2180, -550],
    [-80, -1770, -1100],
    [440, -2170, -1720],
  ]) {
    for (let z = first; z <= last; z += 12) {
      for (const dx of [-14, 0, 14]) {
        assert.equal(
          odysseySeabedHeight(x + dx, z),
          odysseyBaseSeabedHeight(x + dx, z),
        );
      }
    }
  }
});

test("Odyssey relief remains distributed in open deep water after route and support protection", () => {
  const result = inspectGrid(
    odysseyBaseSeabedHeight,
    odysseySeabedHeight,
    [-670, 670, -2310, 170],
    12,
    2.5,
  );
  assert.ok(
    result.changed > 800,
    `Changed open-water samples: ${result.changed}`,
  );
  assert.ok(result.largest > 1, `Visible Odyssey relief: ${result.largest}`);
});

test("Penglai preserves nursery, all shoreline/land samples, platforms and the complete deep guardian support", () => {
  for (let x = PENGLAI_WORLD.minX; x <= PENGLAI_WORLD.maxX; x += 12) {
    for (let z = PENGLAI_WORLD.minZ; z <= PENGLAI_WORLD.maxZ; z += 12) {
      const original = penglaiBaseHeight(x, z);
      if (original >= -18 || z >= -150)
        assert.equal(penglaiHeightAt(x, z), original);
    }
  }
  for (const [x, z, expected] of [
    [0, 40, -53.411402176855134],
    [130, -120, -44.06568853049335],
    [0, -1030, -330],
    [0, -1285, 50],
    [-320, -650, 86],
    [0, -650, 205],
  ]) {
    assert.ok(Math.abs(penglaiHeightAt(x, z) - expected) < 1e-10);
  }
  sampleRectangle({ minX: -60, maxX: 60, minZ: -1090, maxZ: -970 }, (x, z) => {
    assert.equal(penglaiHeightAt(x, z), penglaiBaseHeight(x, z));
  });
});

test("Penglai open submerged terrain gains bounded relief without raising a new shoreline", () => {
  const result = inspectGrid(
    penglaiBaseHeight,
    penglaiHeightAt,
    [-590, 590, -1390, 150],
    12,
    2.3,
  );
  assert.ok(
    result.changed > 500,
    `Changed submerged samples: ${result.changed}`,
  );
  assert.ok(result.largest > 1, `Visible Penglai relief: ${result.largest}`);
  for (const [x, z] of [
    [-90, -1050],
    [530, -726],
  ]) {
    assert.ok(Math.abs(penglaiHeightAt(x, z) - penglaiBaseHeight(x, z)) > 1);
    assert.ok(penglaiHeightAt(x, z) < -18);
  }
});
