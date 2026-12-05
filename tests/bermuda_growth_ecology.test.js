import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { ALL_SPECIES, getRegionSpecies } from "../src/region_ecology.js";
import { createBermudaOcean } from "../src/bermuda_ocean.js";
import { fitBermudaGrowthEcology } from "../src/bermuda_growth_ecology.js";
import {
  habitatPosition,
  initialSchoolAnchor,
  initialSpeciesAnchor,
  schoolHabitat,
  schoolPopulationGroups,
  schoolSlot,
} from "../src/ecosystem_population.js";
import {
  bodyRadius,
  isPositionBlocked,
  castBodySegment,
} from "../src/collision.js";
import { queryStaticColliders } from "../src/static_collider_grid.js";
import { isNursery, canPredatorHunt } from "../src/nursery_rules.js";
import {
  canEat,
  consumePrey,
  createPlayer,
  preyMealReward,
} from "../src/simulation.js";
import { t } from "../src/i18n.js";
import { restoreBermudaGrowthBaseline } from "./helpers/bermuda_growth_baseline.js";

const roster = getRegionSpecies("bermuda"),
  baseline = restoreBermudaGrowthBaseline(roster),
  changed = [
    "tuna",
    "octopus",
    "tiger_shark",
    "shark",
    "archelon",
    "ichthyosaur",
  ];

test("Only 86 appended animals and two regional kinds bridge the accepted Bermuda registry", () => {
  assert.equal(roster.length, 27);
  assert.equal(
    roster.reduce((sum, s) => sum + s.population, 0),
    1168,
  );
  assert.equal(
    createHash("sha256").update(JSON.stringify(baseline)).digest("hex"),
    "3c339b78f50c4ba3b1b2e14d5fe8ebea00b232b6f2216ac91ea3288944b2d4a2",
    "The exact independently captured preceding roster survives the additions",
  );
  const extras = {
    tuna: 24,
    octopus: 12,
    tiger_shark: 8,
    shark: 12,
    archelon: 12,
    ichthyosaur: 18,
  };
  for (const s of roster) {
    const old = baseline.find((p) => p.kind === s.kind);
    assert.equal(s.population - (old?.population || 0), extras[s.kind] || 0);
    if (!changed.includes(s.kind)) assert.equal(s, old);
    if (!old) continue;
    assert.deepEqual(
      s.spawnAnchors?.slice(0, old.spawnAnchors?.length),
      old.spawnAnchors,
    );
    assert.deepEqual(
      s.schoolProfiles?.slice(0, old.schoolProfiles?.length),
      old.schoolProfiles,
    );
  }
  const archelon = roster.find((s) => s.kind === "archelon"),
    ichthyosaur = roster.find((s) => s.kind === "ichthyosaur");
  assert.equal(archelon.length, 4.5);
  assert.equal(archelon.predator, false);
  assert.equal(ichthyosaur.length, 8);
  assert.equal(ichthyosaur.predator, true);
  assert.equal(ichthyosaur.nutrition, 30 + ichthyosaur.length * 2);
  assert.equal(ichthyosaur.growth, 0.2 + (ichthyosaur.length / 6) ** 2 * 0.25);
  assert.equal(
    getRegionSpecies("atlantis").find((s) => s.kind === "ichthyosaur").length,
    10,
  );
});

test("The added stock is immutable, reapplication does not duplicate animals, and Guide copy describes the local sizes in both languages", () => {
  const serialized = JSON.stringify(roster);
  assert.equal(fitBermudaGrowthEcology(roster, ALL_SPECIES), roster);
  assert.equal(JSON.stringify(roster), serialized);
  const before = JSON.stringify(baseline);
  assert.deepEqual(fitBermudaGrowthEcology(baseline, ALL_SPECIES), roster);
  assert.equal(JSON.stringify(baseline), before);
  for (const s of roster.filter((entry) => changed.includes(entry.kind))) {
    assert.ok(Object.isFrozen(s));
    assert.ok(Object.isFrozen(s.spawnAnchors || s.schoolProfiles));
    for (const item of s.spawnAnchors || s.schoolProfiles)
      assert.ok(Object.isFrozen(item));
  }
  for (const kind of ["archelon", "ichthyosaur"]) {
    const s = roster.find((entry) => entry.kind === kind);
    for (const key of ["label", "realSize", "habitatNote", "counter"]) {
      assert.equal(t(s[key], [], "zh-CN"), s[key]);
      assert.ok(!/[\u3400-\u9fff]/.test(t(s[key], [], "en")), kind + "." + key);
    }
    const size = kind === "archelon" ? "4.5" : "8";
    assert.ok(t(s.counter, [], "en").includes(size));
  }
});

let fixture;
after(() => fixture?.ocean.dispose());
function world() {
  if (fixture) return fixture;
  const ocean = createBermudaOcean(new THREE.Group()),
    population = [];
  for (const s of roster) {
    if (s.schoolProfiles) {
      for (const group of schoolPopulationGroups(s))
        for (let slot = 0; slot < group.count; slot++)
          population.push({
            s,
            habitat: schoolHabitat(s, group.index),
            index: group.start + slot,
            home: initialSchoolAnchor(s, group.index).add(schoolSlot(s, slot)),
            added: Boolean(s.schoolProfiles[group.index].bermudaGrowthSchool),
          });
    } else {
      const oldCount =
        baseline.find((entry) => entry.kind === s.kind)?.population || 0;
      for (let index = 0; index < s.population; index++)
        population.push({
          s,
          habitat: s,
          index,
          home: initialSpeciesAnchor(s, index),
          added: changed.includes(s.kind) && index >= oldCount,
        });
    }
  }
  fixture = { ocean, population };
  return fixture;
}
function bodyBlocked(ocean, p, species, forward) {
  const radius = Math.max(
      0.45,
      species.length * (species.swimClearance ?? 0.18),
    ),
    padding = species.length * 0.42;
  return isPositionBlocked(p, {
    radius,
    length: species.length,
    forward,
    colliders: [
      ...queryStaticColliders(ocean.colliders, p, p, { radius, padding }),
      ...(ocean.dynamicContacts?.(p, p, { radius, padding }) || []),
    ],
  });
}

test("Every new animal fits the real ocean as a full body and respawns at its own corridor home", () => {
  const { ocean, population } = world(),
    added = population.filter((p) => p.added);
  assert.equal(added.length, 86);
  for (const { s, habitat, index, home } of added) {
    const initial = habitatPosition(habitat, {
      heightAt: ocean.heightAt,
      colliders: ocean.colliders,
      populationIndex: index,
      anchor: home,
      random: () => 0.5,
    });
    assert.ok(initial, s.kind + "/" + index + " legal initial spawn");
    assert.ok(
      initial.distanceTo(home) < 1e-6,
      s.kind + "/" + index + " authored home",
    );
    assert.ok(-initial.y >= habitat.depthMin && -initial.y <= habitat.depthMax);
    assert.equal(
      isNursery(initial),
      false,
      "Added food remains outside the protected nursery",
    );
    for (const h of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 0.7, -0.7],
      [0, -0.7, -0.7],
    ])
      assert.equal(
        bodyBlocked(ocean, initial, s, new THREE.Vector3(...h)),
        false,
        s.kind + "/" + index + " whole-body clearance",
      );
    const respawn = habitatPosition(habitat, {
      heightAt: ocean.heightAt,
      colliders: ocean.colliders,
      populationIndex: index,
      anchor: home,
      playerPosition: new THREE.Vector3(-200, -350, -1000),
      near: true,
      random: () => 0.5,
    });
    // Fixed schooling homes suppress near relocation at the caller; residents
    // suppress it inside habitatPosition.
    if (!s.schoolProfiles)
      assert.ok(respawn?.distanceTo(home) < 1e-6, s.kind + " stable respawn");
    assert.equal(
      canPredatorHunt(s, index, home, new THREE.Vector3(0, -18, 40)),
      false,
    );
  }
});

test("Equivalent route stations offer useful meals through the 3, 5, 7, 9 and 12 metre growth stages", () => {
  const { ocean, population } = world();
  const cases = [
    [3, [-10, -20, 20], 100, 0.015],
    [5, [-60, -65, -300], 8, 0.1],
    [7, [-60, -85, -355], 3, 0.3],
    [9, [0, -120, -395], 4, 0.45],
    [12, [0, -195, -635], 2, 0.8],
  ];
  for (const [length, xyz, minCount, minGrowth] of cases) {
    const origin = new THREE.Vector3(...xyz);
    const edible = population.filter(
      ({ s, home }) => s.length < length && home.distanceTo(origin) < 90,
    );
    assert.ok(edible.length >= minCount, length + "m local edible stock");
    const useful = edible.filter(
      ({ s }) => preyMealReward(length, s).growth >= minGrowth,
    );
    assert.ok(
      useful.length > 0,
      length + "m useful meal, rather than only tiny fish",
    );
    assert.ok(
      useful.some(
        ({ s, home }) =>
          !castBodySegment(origin, home, {
            radius: bodyRadius(length),
            length,
            colliders: ocean.colliders,
            forward: home.clone().sub(origin).normalize(),
          }),
      ),
      length + "m approachable useful meal with the full player body",
    );
  }
});

test("The intermediate prey use the same contact size gate and ordinary reward settlement", () => {
  for (const [kind, length] of [
    ["archelon", 5],
    ["octopus", 7],
    ["ichthyosaur", 9],
    ["pliosaur", 12],
  ]) {
    const prey = roster.find((s) => s.kind === kind),
      player = createPlayer("orca", length),
      expected = preyMealReward(length, prey),
      prior = player.mass;
    assert.ok(canEat(player, prey.length));
    assert.equal(consumePrey(player, prey), true);
    assert.ok(
      Math.abs(
        player.mass - prior - expected.growth * Math.min(1, length / 6),
      ) < 1e-12,
    );
    const same = createPlayer("orca", prey.length);
    assert.equal(consumePrey(same, prey), false);
  }
});
