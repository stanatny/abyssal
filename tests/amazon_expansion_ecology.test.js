import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { getRegionSpecies } from "../src/region_ecology.js";
import { AMAZON_LORDS, AMAZON_BOSS_INSTANCES } from "../src/amazon_lords.js";
import {
  AMAZON_WORLD,
  AMAZON_LAYOUT,
  AMAZON_LORD_SITES,
  amazonChannels,
  amazonCentralChannel,
  amazonWaterways,
  amazonSeabedHeight,
} from "../src/amazon_config.js";
import { createAmazonOcean } from "../src/amazon_ocean.js";
import {
  habitatPosition,
  initialSpeciesAnchor,
  initialSchoolAnchor,
  schoolPopulationGroups,
  schoolHabitat,
  schoolSlot,
} from "../src/ecosystem_population.js";
import {
  canEat,
  createPlayer,
  consumePrey,
  hungerDrainRate,
} from "../src/simulation.js";
import { canPredatorHunt, isNursery } from "../src/nursery_rules.js";
import {
  canPredatorRetaliate,
  predatorBiteContact,
} from "../src/predator_combat.js";
import {
  bodyRadius,
  isPositionBlocked,
  resolveMotion,
} from "../src/collision.js";
import { queryStaticColliders } from "../src/static_collider_grid.js";

const baseline = JSON.parse(
  readFileSync(
    new URL("./fixtures/amazon_ecology_48355ee.json", import.meta.url),
  ),
);
const species = getRegionSpecies("amazon");
const byKind = new Map(species.map((entry) => [entry.kind, entry]));
let world;
const ocean = () => (world ??= createAmazonOcean(new THREE.Group()));
const populationCache = new Map();
function population(randomValue = 0.5) {
  if (populationCache.has(randomValue)) return populationCache.get(randomValue);
  const environment = ocean();
  const residents = [];
  for (const entry of species) {
    const options = {
      heightAt: environment.heightAt,
      colliders: environment.colliders,
      random: () => randomValue,
    };
    // 实际重开先放全部独立槽，随后才用最终学校编组重排队形。
    for (let index = 0; index < entry.population; index++)
      assert.ok(
        habitatPosition(entry, { ...options, populationIndex: index }),
        `${entry.kind}: initial slot ${index}`,
      );
    if (entry.schoolSize > 1 && !entry.independentMovement) {
      for (const group of schoolPopulationGroups(entry)) {
        const habitat = schoolHabitat(entry, group.index);
        const center = habitatPosition(habitat, {
          ...options,
          anchor: initialSchoolAnchor(entry, group.index),
        });
        assert.ok(center, `${entry.kind}: school center ${group.index}`);
        for (let index = 0; index < group.count; index++) {
          const point = habitatPosition(habitat, {
            ...options,
            anchor: center.clone().add(schoolSlot(entry, index)),
          });
          assert.ok(point, `${entry.kind}: formation ${group.index}/${index}`);
          residents.push({ species: entry, habitat, point });
        }
      }
    } else {
      for (let index = 0; index < entry.population; index++) {
        const point = habitatPosition(entry, {
          ...options,
          populationIndex: index,
        });
        residents.push({ species: entry, habitat: entry, point, index });
      }
    }
  }
  populationCache.set(randomValue, residents);
  return residents;
}

test.after(() => world?.dispose());

test("Expanded Amazon keeps the twenty accepted kinds and all individual feeding/combat values", () => {
  assert.equal(species.length, baseline.ordinaryKinds);
  for (const old of baseline.individualRules) {
    const current = byKind.get(old.kind);
    assert.ok(current, old.kind);
    for (const [key, value] of Object.entries(old))
      assert.deepEqual(current[key], value, `${old.kind}: ${key}`);
  }
  for (const old of baseline.lordRules) {
    const current = AMAZON_LORDS.find((entry) => entry.kind === old.kind);
    assert.ok(current, old.kind);
    // 雷须鲶扩大警戒圈、加快放电，并以新颜色和提示标明锁定。
    const revised =
      old.kind === "thunderbarbel"
        ? {
            engageRange: 200,
            projectileSpeed: 98,
            abilityColors: { volley: 0x72dcfe },
            skillTips: {
              volley: "须端转金即锁定 · 横游或借沉根避开三束叉状电弧",
            },
          }
        : old.kind === "yacumama"
          ? { abilityRadius: 54, ability: "river_coil" }
          : old.kind === "rootjaw"
            ? { attackDuration: 1.65 }
            : {};
    for (const [key, value] of Object.entries({ ...old, ...revised }))
      assert.deepEqual(current[key], value, `${old.kind}: ${key}`);
  }
});

test("The exact 170-resident protected nursery profiles remain separate from new habitats", () => {
  const profiles = species.flatMap((entry) =>
    (entry.schoolProfiles || [])
      .filter((profile) => profile.anchor[2] >= -120)
      .map((profile) => ({ kind: entry.kind, profile })),
  );
  assert.deepEqual(profiles, baseline.nurseryProfiles);
  assert.equal(
    profiles.reduce((sum, item) => sum + item.profile.count, 0),
    baseline.nurseryPopulation,
  );
  assert.equal(
    population().filter((entry) => isNursery(entry.point)).length,
    170,
  );
  for (const entry of population().filter((item) => item.species.predator))
    assert.equal(isNursery(entry.point), false, entry.species.kind);
});

test("Every declared resident, school formation and normal replacement fits the final river", () => {
  const expected = species.reduce((sum, entry) => sum + entry.population, 0);
  for (const random of [0.2, 0.5, 0.8]) {
    const residents = population(random);
    assert.equal(residents.length, expected);
    for (const entry of residents) {
      assert.ok(entry.point);
      assert.ok(entry.point.y > ocean().heightAt(entry.point.x, entry.point.z));
      assert.equal(
        isPositionBlocked(entry.point, {
          radius: Math.max(
            0.45,
            entry.species.length * (entry.species.swimClearance ?? 0.18),
          ),
          colliders: queryStaticColliders(
            ocean().colliders,
            entry.point,
            entry.point,
            {
              radius: Math.max(
                0.45,
                entry.species.length * (entry.species.swimClearance ?? 0.18),
              ),
            },
          ),
        }),
        false,
        entry.species.kind,
      );
      assert.ok(-entry.point.y >= entry.habitat.depthMin - 1e-6);
      assert.ok(-entry.point.y <= entry.habitat.depthMax + 1e-6);
    }
  }
});

test("Larger wet area retains at least the published biological density and distributed downstream stock", (t) => {
  const grid = baseline.wetAreaGrid.step;
  let wetArea = 0;
  for (let x = AMAZON_WORLD.minX + grid / 2; x < AMAZON_WORLD.maxX; x += grid)
    for (let z = AMAZON_WORLD.minZ + grid / 2; z < AMAZON_WORLD.maxZ; z += grid)
      if (amazonSeabedHeight(x, z) < baseline.wetAreaGrid.floorBelow)
        wetArea += grid * grid;
  const residents = population();
  assert.equal(residents.length, 1483 + 38 * 4 + 4 + 117 + 18 * 4 + 224);
  assert.ok(wetArea > baseline.wetAreaGrid.area * 2);
  assert.ok(
    residents.length / wetArea >=
      baseline.ordinaryPopulation / baseline.wetAreaGrid.area,
    "Real stock must grow at least as much as physically wet area",
  );
  const bands = [
    [-120, -550],
    [-550, -1000],
    [-1000, -1450],
    [-1450, -1900],
    [-1900, -2350],
  ].map(([near, far]) => ({
    near,
    far,
    stock: residents.filter(
      (entry) => entry.point.z < near && entry.point.z >= far,
    ).length,
  }));
  for (const band of bands)
    assert.ok(band.stock >= 90, `Downstream band ${band.near}..${band.far}`);
  t.diagnostic(JSON.stringify({ stock: residents.length, wetArea, bands }));
});

test("Both arms, the winding root route and both oxbows have obtainable early and medium food", () => {
  const residents = population();
  const food = residents.filter(
    (entry) => !entry.species.predator && entry.species.length >= 1,
  );
  for (const side of [-1, 1])
    for (const z of [
      -260, -450, -650, -820, -1120, -1300, -1700, -1920, -2180,
    ]) {
      const channel = amazonChannels(z).find((item) => item.side === side);
      const station = new THREE.Vector3(
        channel.center,
        Math.max(-95, ocean().heightAt(channel.center, z) + 20),
        z,
      );
      assert.ok(
        food.some(
          (entry) =>
            entry.species.length < 6 && entry.point.distanceTo(station) <= 170,
        ),
        `Arm ${side}, z=${z}: early/medium feeding stop`,
      );
    }
  for (const z of [-370, -650, -970, -1250, -1570, -1850, -2200]) {
    const channel = amazonCentralChannel(z);
    const station = new THREE.Vector3(channel.center, -120, z);
    assert.ok(
      food.some((entry) => entry.point.distanceTo(station) < 140),
      `Under-island feeding at z=${z}`,
    );
  }
  for (const site of AMAZON_LAYOUT.sidePools) {
    const channel = amazonWaterways(site.z).find((item) => item.id === site.id);
    const center = new THREE.Vector3(channel.center, -80, site.z);
    assert.ok(
      food.filter((entry) => entry.point.distanceTo(center) < 180).length >= 30,
      `${site.id}: food coverage`,
    );
    assert.ok(
      residents.filter(
        (entry) =>
          entry.species.predator && entry.point.distanceTo(center) < 190,
      ).length >= 4,
      `${site.id}: ordinary ambush residents`,
    );
  }
});

test("Shared meal settlement supplies every growth stage and substantial meals at all three lord outskirts", (t) => {
  const residents = population();
  const reports = [];
  for (const character of ["orca", "squid", "zombie_shark", "mechanical_shark"])
    for (const length of [3, 6, 10, 16, 25, 30]) {
      const player = createPlayer(character);
      Object.assign(player, { length, mass: (length / 6) ** 3 });
      const minimum =
        length === 3 ? 1 : length < 10 ? 2 : Math.min(12, length * 0.4);
      const edible = residents.filter(
        (entry) =>
          canEat(player, entry.species.length) &&
          entry.species.length >= minimum,
      );
      assert.ok(
        edible.length >= 24,
        `${character} ${length} m substantial meals`,
      );
      let best = 0;
      for (const entry of edible) {
        const fed = createPlayer(character);
        Object.assign(fed, {
          length,
          mass: (length / 6) ** 3,
          health: 60,
          hunger: 0,
        });
        assert.equal(consumePrey(fed, entry.species), true);
        best = Math.max(
          best,
          fed.lastMeal.nutrition / hungerDrainRate(length, -entry.point.y),
        );
        assert.ok(fed.lastMeal.recovery > 0);
      }
      assert.ok(best > 20, `${character} ${length} m travel/recovery reserve`);
      if (character === "orca")
        reports.push({ length, meals: edible.length, best });
    }
  for (const site of Object.values(AMAZON_LORD_SITES)) {
    const home = new THREE.Vector3(...site.home);
    const meals = residents.filter(
      (entry) =>
        entry.species.length >= 7 &&
        entry.species.length < 25 &&
        entry.point.distanceTo(home) <= 260,
    );
    assert.ok(
      meals.length >= 30,
      `${site.kind}: substantial surrounding meals`,
    );
    const homes = new Set(
      meals.map((entry) =>
        entry.point.clone().divideScalar(35).round().toArray().join(),
      ),
    );
    assert.ok(homes.size >= 6, `${site.kind}: separate recovery sites`);
    const guard = residents.find(
      (entry) =>
        entry.species.kind === "rootback_colossus" &&
        canPredatorRetaliate(
          30,
          entry.species.length,
          entry.species.threatCeilingLength,
        ) &&
        entry.point.distanceTo(home) < 270 &&
        canPredatorHunt(entry.species, entry.index, entry.point, entry.point),
    );
    assert.ok(guard, `${site.kind}: adult-retaliating ordinary guard`);
    const predatorForward = new THREE.Vector3(1, 0, 0);
    const playerPoint = guard.point
      .clone()
      .addScaledVector(predatorForward, guard.species.length * 0.36);
    assert.equal(
      predatorBiteContact({
        previousPredator: guard.point,
        predator: guard.point,
        predatorForward,
        predatorLength: guard.species.length,
        previousPlayer: playerPoint,
        player: playerPoint,
        playerForward: new THREE.Vector3(0, 0, -1),
        playerLength: 30,
        edible: true,
      }),
      true,
      `${site.kind}: real mouth contact can retaliate against an adult`,
    );
  }
  t.diagnostic(JSON.stringify(reports));
});

test("Expanded lord sites use physically separate broad basins and allow grown-body food approaches", () => {
  const environment = ocean();
  for (const site of Object.values(AMAZON_LORD_SITES)) {
    const instance = AMAZON_BOSS_INSTANCES.find(
      (lord) => lord.kind === site.kind,
    );
    assert.ok(instance, site.kind);
    assert.equal(instance.home, site.home);
    assert.ok(instance.radius >= 165);
    const home = new THREE.Vector3(...site.home);
    const foods = population().filter(
      (entry) =>
        entry.species.length >= 7 &&
        entry.species.length < 25 &&
        entry.point.distanceTo(home) > 130 &&
        entry.point.distanceTo(home) < 235,
    );
    let accessible = 0;
    for (const food of foods) {
      let current = home.clone();
      const direction = food.point.clone().sub(home).normalize();
      const distance = food.point.distanceTo(home);
      const query = (a, b, options) =>
        queryStaticColliders(environment.colliders, a, b, options);
      for (let progress = 3; progress <= distance + 3; progress += 3) {
        const target = home
          .clone()
          .addScaledVector(direction, Math.min(distance, progress));
        const moved = resolveMotion(current, target, {
          radius: bodyRadius(30),
          length: 30,
          forward: direction,
          colliders: query,
          bounds: AMAZON_WORLD,
          floorHeight: (x, z) => environment.heightAt(x, z) + bodyRadius(30),
        });
        current.copy(moved.position);
        if (current.distanceTo(target) > 0.2) break;
      }
      if (current.distanceTo(food.point) < 0.25) accessible++;
      if (accessible >= 3) break;
    }
    assert.ok(
      accessible >= 3,
      `${site.kind}: multiple physical 30 m food approaches`,
    );
  }
  for (let index = 1; index < AMAZON_BOSS_INSTANCES.length; index++) {
    const a = AMAZON_BOSS_INSTANCES[index - 1];
    const b = AMAZON_BOSS_INSTANCES[index];
    assert.ok(
      new THREE.Vector3(...a.home).distanceTo(new THREE.Vector3(...b.home)) >
        a.radius + b.radius + 100,
    );
  }
});
