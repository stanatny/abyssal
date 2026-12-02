import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  addAmazonFeedingLayers,
  addAmazonFloodplainEcology,
} from "../src/amazon_feeding_layers.js";
import {
  amazonCentralChannel,
  amazonChannels,
  amazonWaterways,
} from "../src/amazon_config.js";
import { getRegionSpecies } from "../src/region_ecology.js";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import {
  habitatPosition,
  initialSchoolAnchor,
  schoolPopulationGroups,
  schoolHabitat,
  schoolSlot,
} from "../src/ecosystem_population.js";
import {
  createPlayer,
  canEat,
  preyMealReward,
  hungerDrainRate,
} from "../src/simulation.js";

const species = getRegionSpecies("amazon");
let world;
const ocean = () => (world ??= createAmazonOcean(new THREE.Group()));
let stock;
function residents() {
  if (stock) return stock;
  stock = [];
  for (const entry of species) {
    const options = {
      heightAt: ocean().heightAt,
      colliders: ocean().colliders,
      random: () => 0.5,
    };
    if (entry.schoolSize > 1 && !entry.independentMovement) {
      for (const group of schoolPopulationGroups(entry)) {
        const habitat = schoolHabitat(entry, group.index);
        const center = habitatPosition(habitat, {
          ...options,
          anchor: initialSchoolAnchor(entry, group.index),
        });
        assert.ok(center, `${entry.kind}: center ${group.index}`);
        for (let index = 0; index < group.count; index++) {
          const point = habitatPosition(habitat, {
            ...options,
            anchor: center.clone().add(schoolSlot(entry, index)),
          });
          assert.ok(point, `${entry.kind}: formation ${group.index}/${index}`);
          stock.push({ species: entry, point });
        }
      }
    } else {
      for (let index = 0; index < entry.population; index++) {
        const point = habitatPosition(entry, {
          ...options,
          populationIndex: index,
        });
        assert.ok(point, `${entry.kind}: resident ${index}`);
        stock.push({ species: entry, point });
      }
    }
  }
  return stock;
}
test.after(() => world?.dispose());

// 这些点来自玩家反馈后的独立空档审计，不从新增锚点反推测试位置。
const gaps = [
  [-416.0123414330615, -545, -1500],
  [-416.0123414330615, -625, -1500],
  [367.4795396354455, -720, -2050],
  [367.4795396354455, -765, -2050],
];
test("Previously empty lower basins contain multiple same-layer substantial food schools", () => {
  for (const position of gaps) {
    const station = new THREE.Vector3(...position);
    const nearby = residents().filter(
      (entry) =>
        !entry.species.predator &&
        entry.species.length >= 3 &&
        entry.point.distanceTo(station) <= 110 &&
        Math.abs(entry.point.y - station.y) <= 30,
    );
    assert.ok(
      nearby.length >= 6,
      `${position}: at least six same-layer medium/large prey, got ${nearby.length}`,
    );
  }
});

test("Lower-basin adult recovery has obtainable size-eligible substantial meals", () => {
  for (const character of [
    "orca",
    "squid",
    "zombie_shark",
    "mechanical_shark",
  ]) {
    for (const length of [25, 30]) {
      const player = createPlayer(character);
      Object.assign(player, { length, mass: (length / 6) ** 3 });
      for (const position of gaps) {
        const station = new THREE.Vector3(...position);
        const meals = residents().filter(
          (entry) =>
            entry.point.distanceTo(station) <= 180 &&
            Math.abs(entry.point.y - station.y) <= 60 &&
            canEat(player, entry.species.length) &&
            entry.species.length >= 12 &&
            preyMealReward(length, entry.species).nutrition /
              hungerDrainRate(length, -entry.point.y) >=
              15,
        );
        assert.ok(
          meals.length >= 2,
          `${character}/${length} at ${position}: at least two substantial recovery meals, got ${meals.length}`,
        );
        // 十九秒的大餐仍然有效；比较两尾的真实合计收益，避免二十秒的诊断截断误判。
        const supply = meals.reduce(
          (sum, entry) =>
            sum +
            preyMealReward(length, entry.species).nutrition /
              hungerDrainRate(length, -entry.point.y),
          0,
        );
        assert.ok(
          supply >= 35,
          `${character}/${length}: nominal supply ${supply}`,
        );
      }
    }
  }
});

test("Layer data is frozen and cannot be appended twice", () => {
  const again = addAmazonFloodplainEcology(addAmazonFeedingLayers(species));
  assert.deepEqual(again, species);
  assert.equal(
    again.reduce((sum, entry) => sum + entry.population, 0),
    1828,
  );
  for (const entry of again) {
    assert.ok(Object.isFrozen(entry));
    if (entry.spawnAnchors) assert.ok(Object.isFrozen(entry.spawnAnchors));
    if (entry.schoolProfiles) {
      assert.ok(Object.isFrozen(entry.schoolProfiles));
      for (const profile of entry.schoolProfiles) {
        assert.ok(Object.isFrozen(profile));
        assert.ok(Object.isFrozen(profile.anchor));
      }
    }
  }
});

test("Upper river, gallery, oxbows and backwater retain same-layer schools along sampled routes", () => {
  const food = residents().filter(({ species }) => !species.predator);
  let samples = 0,
    substantialSchools = 0;
  function check(x, y, z) {
    const station = new THREE.Vector3(x, y, z);
    const nearby = food.filter(
      ({ point }) =>
        Math.abs(point.y - y) <= 25 &&
        point.distanceToSquared(station) <= 80 ** 2,
    );
    samples++;
    if (nearby.filter(({ species }) => species.length >= 1).length >= 3)
      substantialSchools++;
    assert.ok(
      nearby.length >= 3,
      `same layer at ${station.toArray()}: only ${nearby.length} prey`,
    );
  }
  for (let z = -250; z >= -2220; z -= 40) {
    for (const channel of amazonChannels(z)) check(channel.center, -45, z);
    if (z >= -2200) check(amazonCentralChannel(z).center, -76, z);
  }
  for (const [id, start, end, depth] of [
    ["west_oxbow", -840, -1240, 38],
    ["east_blackwater_loop", -1480, -1880, 55],
  ]) {
    for (let z = start; z >= end; z -= 20)
      check(
        amazonWaterways(z).find((channel) => channel.id === id).center,
        -depth,
        z,
      );
  }
  for (let x = -270; x <= 270; x += 36) check(x, -82, -2280);
  assert.equal(samples, 207);
  // 旧版只有55处能遇到至少三条1米以上的猎物。
  assert.ok(
    substantialSchools >= 170,
    `substantial nearby meals at ${substantialSchools}/207 stations`,
  );
});

test("Previously bare middle water and riverbed routes retain neighboring schools", () => {
  const fish = residents().filter(({ species }) => !species.predator);
  // Independent stations from the old map, spanning both rivers and the island underpass.
  for (const coords of [
    [-416, -325, -1525],
    [367, -394, -2020],
    [-60, -130, -490],
    [32, -187, -1300],
    [-27, -217, -1795],
    [41, -235, -2020],
    [367, -770, -1885],
  ]) {
    const point = new THREE.Vector3(...coords);
    const shoal = fish.filter(
      ({ point: p }) =>
        Math.abs(p.y - point.y) <= 35 && point.distanceToSquared(p) <= 90 ** 2,
    );
    assert.ok(
      shoal.length >= 3,
      `expected a school near ${coords}, found ${shoal.length}`,
    );
  }
});

test("Empty channel shoulders now hold same-depth meals across all five routes", () => {
  const meals = residents().filter(
    ({ species }) => !species.predator && species.length >= 1,
  );
  for (const coords of [
    [-391, -119, -327],
    [176, -120, -327],
    [-16, -116, -327],
    [-305, -19, -831],
    [257, -19, -1503],
  ]) {
    const station = new THREE.Vector3(...coords);
    const nearby = meals.filter(
      ({ point }) =>
        Math.abs(point.y - station.y) <= 27 &&
        point.distanceToSquared(station) <= 76 ** 2,
    );
    assert.ok(
      nearby.length >= 3,
      `expected a shoal on the bank near ${coords}, found ${nearby.length}`,
    );
  }
});
