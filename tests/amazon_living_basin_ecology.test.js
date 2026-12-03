import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import * as THREE from "three";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import { getRegionSpecies } from "../src/region_ecology.js";
import {
  AMAZON_WORLD,
  amazonIslandBounds,
  amazonIslandCeiling,
} from "../src/amazon_config.js";
import {
  habitatPosition,
  initialSchoolAnchor,
  schoolHabitat,
  schoolPopulationGroups,
  schoolSlot,
} from "../src/ecosystem_population.js";
import {
  castIndexedSegment,
  queryStaticColliders,
} from "../src/static_collider_grid.js";
import { isPositionBlocked } from "../src/collision.js";
import { sampleAmazonAtmosphere } from "../src/amazon_atmosphere.js";
import { isNursery } from "../src/nursery_rules.js";
import { preyRespawnDelay } from "../src/regional_rare.js";
import {
  canEat,
  createPlayer,
  consumePrey,
  hungerDrainRate,
  preyMealReward,
} from "../src/simulation.js";

// 增密前的最终学校前缀独立冻结，追加数据不得挪走旧槽位或增加旧猎手。
const retained = {
  amazon_pacu: [
    170,
    26,
    "68bd27c2a75cccf10ae8e6ecb1caa40e4057507a2a0a2e1796c8da6bfe1f52b4",
  ],
  silver_arowana: [
    152,
    31,
    "d634cc8a8d6db8fcd00afacbe34bd3eb8a2835fd8a32d12da20c4a969dceaa43",
  ],
  arapaima: [
    236,
    46,
    "01d8d5faded35b8ef47ffeb9f84080959a13fec6edf1885f438a6bfc3f573f72",
  ],
  redtail_catfish: [
    236,
    48,
    "918ecd473fd46e45be9daef6ada9b5ef9b7213b7e6826783f054c59b6971123e",
  ],
  flood_arapaima: [
    357,
    65,
    "0a077fba6734f0e86441bebe2f282438fd598fd3d7822a79cdada514f75df0d8",
  ],
};
const predatorStock = {
  red_piranha: 22,
  electric_eel: 16,
  river_stingray: 12,
  black_caiman: 12,
  green_anaconda: 11,
  saltwater_crocodile: 10,
  titanoboa: 24,
  purussaurus: 24,
  rootback_colossus: 8,
};
const species = getRegionSpecies("amazon");
let world, placements;
const ocean = () => (world ??= createAmazonOcean(new THREE.Group()));
test.after(() => world?.dispose());

function stock() {
  if (placements) return placements;
  placements = [];
  for (const entry of species) {
    if (entry.predator || entry.length < 1) continue;
    if (!entry.schoolProfiles) {
      for (let index = 0; index < entry.population; index++) {
        const point = habitatPosition(entry, {
          heightAt: ocean().heightAt,
          colliders: ocean().colliders,
          populationIndex: index,
          random: () => 0.5,
        });
        assert.ok(point, `${entry.kind}/${index}`);
        placements.push({ point, species: entry });
      }
      continue;
    }
    for (const group of schoolPopulationGroups(entry)) {
      const habitat = schoolHabitat(entry, group.index),
        center = habitatPosition(habitat, {
          heightAt: ocean().heightAt,
          colliders: ocean().colliders,
          anchor: initialSchoolAnchor(entry, group.index),
          random: () => 0.5,
        });
      assert.ok(center, `${entry.kind}/${group.index} center`);
      for (let slot = 0; slot < group.count; slot++) {
        const point = habitatPosition(habitat, {
          heightAt: ocean().heightAt,
          colliders: ocean().colliders,
          anchor: center.clone().add(schoolSlot(entry, slot)),
          random: () => 0.5,
        });
        assert.ok(point, `${entry.kind}/${group.index}/${slot}`);
        placements.push({ point, species: entry });
      }
    }
  }
  return placements;
}

test("living basin appends 224 meaningful prey while preserving existing schools and hunter pressure", () => {
  assert.equal(species.length, 20);
  assert.equal(
    species.reduce((sum, entry) => sum + entry.population, 0),
    2052,
  );
  let additions = 0;
  for (const entry of species) {
    if (entry.predator)
      assert.equal(entry.population, predatorStock[entry.kind]);
    const old = retained[entry.kind];
    if (!old) continue;
    const [population, groups, hash] = old;
    assert.equal(
      createHash("sha256")
        .update(
          JSON.stringify({
            schoolProfiles: entry.schoolProfiles.slice(0, groups),
            spawnAnchors: entry.spawnAnchors.slice(0, population),
          }),
        )
        .digest("hex"),
      hash,
      `${entry.kind}: all preceding habitats and slots are unchanged`,
    );
    additions += entry.population - population;
  }
  assert.equal(additions, 224);
});

test("same-depth visible food improves across independent legal upper, middle and deep cross sections", (t) => {
  const meals = stock(),
    point = new THREE.Vector3(),
    reports = [];
  // 坐标网格与学校表无关；每层面积单独计，不把叠放截面误称为总水域面积。
  for (const [depth, minimum] of [
    [25, 240],
    [75, 340],
    [125, 240],
    [200, 205],
    [300, 110],
    [450, 85],
    [600, 100],
    [750, 60],
  ]) {
    let legal = 0,
      occupied = 0;
    for (let z = -234; z >= -2298; z -= 48)
      for (let x = -672; x <= 672; x += 48) {
        point.set(x, -depth, z);
        const island = amazonIslandBounds(z),
          roof =
            island && x > island.left && x < island.right
              ? amazonIslandCeiling(x, z)
              : AMAZON_WORLD.surfaceY;
        if (point.y < ocean().heightAt(x, z) + 9 || point.y > roof - 9)
          continue;
        if (
          isPositionBlocked(point, {
            radius: 3,
            colliders: queryStaticColliders(ocean().colliders, point, point, {
              radius: 3,
            }),
          })
        )
          continue;
        legal++;
        const range = Math.min(
          76,
          Math.sqrt(-Math.log(0.15)) / sampleAmazonAtmosphere(point).fogDensity,
        );
        let visible = 0;
        for (const meal of meals) {
          if (
            Math.abs(meal.point.y - point.y) > 27 ||
            meal.point.distanceToSquared(point) > range ** 2
          )
            continue;
          if (
            castIndexedSegment(point, meal.point, {
              staticColliders: ocean().colliders,
              radius: 0,
            })
          )
            continue;
          if (++visible >= 3) break;
        }
        if (visible >= 3) occupied++;
      }
    reports.push({ depth, legal, occupied, minimum, area: legal * 48 ** 2 });
  }
  t.diagnostic(JSON.stringify(reports));
  for (const row of reports)
    assert.ok(
      row.occupied >= row.minimum,
      `${row.depth}: ${row.occupied}/${row.legal} legal stations with visible same-depth food`,
    );
});

test("every appended school forms and normally replenishes inside its legal original habitat", (t) => {
  let groups = 0,
    individuals = 0,
    replacements = 0,
    adultNutrition = 0;
  for (const entry of species) {
    const old = retained[entry.kind];
    if (!old) continue;
    for (const group of schoolPopulationGroups(entry).slice(old[1])) {
      groups++;
      const habitat = schoolHabitat(entry, group.index),
        anchor = initialSchoolAnchor(entry, group.index);
      assert.equal(entry.predator, false);
      assert.ok(entry.length >= 1.2);
      assert.equal(habitat.fixedHabitat, true);
      assert.equal(habitat.nurseryResident, false);
      assert.equal(isNursery(anchor), false);
      assert.equal(preyRespawnDelay(entry), 18);
      const options = {
        heightAt: ocean().heightAt,
        colliders: ocean().colliders,
      };
      const center = habitatPosition(habitat, {
        ...options,
        anchor,
        random: () => 0.5,
      });
      assert.ok(center);
      for (let slot = 0; slot < group.count; slot++) {
        const requested = center.clone().add(schoolSlot(entry, slot));
        for (const random of [0.2, 0.5, 0.8]) {
          const point = habitatPosition(habitat, {
            ...options,
            anchor: requested,
            near: false,
            random: () => random,
          });
          assert.ok(
            point,
            `${entry.kind}/${group.index}/${slot}: normal replacement`,
          );
          assert.ok(
            point.distanceTo(requested) < 40,
            "replacement stays with the fixed school",
          );
          assert.ok(
            -point.y >= habitat.depthMin && -point.y <= habitat.depthMax,
          );
          assert.equal(isNursery(point), false);
          replacements++;
        }
        individuals++;
      }
      if (entry.length >= 7) {
        const player = createPlayer("orca", 25);
        player.hunger = 0;
        assert.equal(canEat(player, entry.length), true);
        assert.equal(consumePrey(player, entry), true);
        const meal = preyMealReward(25, entry);
        assert.ok(meal.nutrition / hungerDrainRate(25, -anchor.y) >= 9);
        adultNutrition += group.count * meal.nutrition;
      }
    }
  }
  assert.equal(groups, 66);
  assert.equal(individuals, 224);
  assert.equal(replacements, 672);
  assert.ok(
    adultNutrition > 2800,
    "substantial food is added beyond small visual shoals",
  );
  t.diagnostic(
    JSON.stringify({ groups, individuals, replacements, adultNutrition }),
  );
});
