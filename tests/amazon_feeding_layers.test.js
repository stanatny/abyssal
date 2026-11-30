import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { addAmazonFeedingLayers } from "../src/amazon_feeding_layers.js";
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
  const again = addAmazonFeedingLayers(species);
  assert.deepEqual(again, species);
  assert.equal(
    again.reduce((sum, entry) => sum + entry.population, 0),
    1483,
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
