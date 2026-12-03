import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEuropaOcean } from "../src/europa_ocean.js";
import { createEncounters } from "../src/encounters.js";
import { REGIONS } from "../src/expedition_config.js";
import {
  bodyRadius,
  castBodySegment,
  isPositionBlocked,
} from "../src/collision.js";
import {
  queryStaticColliders,
  castIndexedSegment,
} from "../src/static_collider_grid.js";
import { bodyTerrainFloor } from "../src/terrain_contact.js";
import { createPlayer } from "../src/simulation.js";
import { EUROPA_ESCORT_BODY } from "../src/europa_rescue_config.js";

const region = REGIONS.find((r) => r.id === "europa");
const noop = () => {};
function fixture(t) {
  const prior = globalThis.document;
  const context = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (o, key) => o[key] ?? noop },
  );
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
  };
  const scene = new T.Scene(),
    ocean = createEuropaOcean(scene);
  t.after(() => {
    ocean.dispose();
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
  });
  return { scene, ocean, art: ocean.rescue.art };
}

test("the entire reception interaction sphere and grown swimmer retain a fifty-metre lord buffer", (t) => {
  const { art } = fixture(t);
  // 28米是实际接应交互球；半体长15米比30米角色的12.6米碰撞半长更保守。
  const interactionRadius = 28,
    grownHalfLength = 15,
    margin = 50;
  for (const boss of region.bossInstances.filter(
    (b) => b.id !== "europa_lumen",
  )) {
    const clearance =
      art.sites.rendezvous.distanceTo(new T.Vector3(...boss.home)) -
      boss.radius -
      interactionRadius -
      grownHalfLength;
    assert.ok(
      clearance >= margin,
      `${boss.id}: reception/body buffer ${clearance}m`,
    );
  }
});

test("a surviving Weaver does not wake or damage a grown swimmer across the reception boundary", (t) => {
  const { scene, ocean, art } = fixture(t);
  const blocked = (a, b, radius = 0) =>
    castIndexedSegment(a, b, { staticColliders: ocean.colliders, radius }) !==
    null;
  let damage = 0;
  const encounters = createEncounters(scene, {
    seabedHeight: ocean.heightAt,
    groundHeightAt: ocean.heightAt,
    navigationBlocked: blocked,
    audio: { bitten: noop, biteLord: noop, bossAttack: noop },
    notify: noop,
    onDamage: () => damage++,
    onBite: noop,
  });
  t.after(() => encounters.dispose());
  const destination = art.sites.rendezvous;
  const weaver = region.bossInstances.find((b) => b.id === "europa_weaver");
  const toward = new T.Vector3(...weaver.home).sub(destination).normalize();
  const directions = [new T.Vector3(), toward];
  // 只从实际容得下成年完整身体的边界位置观察；A架和地面占据的点另行排除。
  for (const y of [0.45, 0.9])
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI * 2) / 12;
      directions.push(
        new T.Vector3(Math.cos(angle), y, Math.sin(angle)).normalize(),
      );
    }
  let witnessed = 0;
  for (const direction of directions) {
    const position = destination.clone().addScaledVector(direction, 28);
    const dimensions = {
      length: 30,
      radius: bodyRadius(30),
      forward: new T.Vector3(0, 0, -1),
    };
    if (
      isPositionBlocked(position, { ...dimensions, colliders: ocean.colliders })
    )
      continue;
    if (
      position.y <
      bodyTerrainFloor(position.x, position.z, {
        ...dimensions,
        heightAt: ocean.heightAt,
      })
    )
      continue;
    witnessed++;
    // 营救只要求辉渊守卫已败；其他两位仍活着，不能借整体清场掩盖接应点引战。
    encounters.reset(
      region.bossKinds,
      region.bossHomes,
      region.bossInstances.filter((b) => b.id !== "europa_lumen"),
    );
    const player = createPlayer("orca", 25);
    player.length = 30;
    for (let frame = 0; frame < 900; frame++) {
      player.health = player.hunger = 100;
      encounters.update(
        1 / 30,
        frame / 30,
        player,
        position,
        dimensions.forward,
        { blockedBetween: blocked },
      );
    }
    const guardian = encounters.bosses.find(
      (b) => b.enabled && b.id === "europa_weaver",
    );
    assert.equal(
      guardian.state.attackCount,
      0,
      `Weaver attacks at ${position.toArray()}`,
    );
    assert.equal(guardian.state.phase, "dormant");
    assert.equal(
      damage,
      0,
      "ordinary reception waiting must not take an unsolicited lord hit",
    );
  }
  t.diagnostic(
    `Observed ${witnessed} physically legal reception boundary waits for 30 seconds each`,
  );
  assert.ok(
    witnessed >= 5,
    "real static geometry admits multiple boundary waits",
  );
});

test("the final evacuation approach remains a continuous physical lane for capsule and thirty-metre escorts", (t) => {
  const { ocean, art } = fixture(t);
  const route = art.evacuationRoute,
    destination = art.sites.rendezvous,
    approach = route.at(-2);
  assert.ok(
    approach.x - destination.x >= 75,
    "retain the existing long westward docking approach",
  );
  assert.equal(approach.z, destination.z);
  assert.equal(approach.y, destination.y);
  const forward = destination.clone().sub(approach).normalize();
  assert.ok(forward.dot(art.reception.approachForward) > 0.99);
  assert.deepEqual(
    route[2].toArray(),
    [110, -850, -992],
    "first interception stays put",
  );
  assert.deepEqual(
    route[6].toArray(),
    [165, -1135, -1145],
    "second interception stays put",
  );
  for (const body of [
    EUROPA_ESCORT_BODY,
    { length: 30, radius: bodyRadius(30) },
  ]) {
    for (let index = 7; index < route.length; index++) {
      const a = route[index - 1],
        b = route[index];
      const heading = b.clone().sub(a).normalize();
      const dimensions = { ...body, forward: heading };
      const options = {
        ...dimensions,
        colliders: (from, to) =>
          queryStaticColliders(ocean.colliders, from, to, dimensions),
        floorHeight: (x, z) =>
          bodyTerrainFloor(x, z, {
            ...dimensions,
            heightAt: ocean.heightAt,
            margin: 0.4,
          }),
      };
      assert.equal(
        castBodySegment(a, b, options),
        null,
        `${body.length}m approach segment ${index}`,
      );
    }
  }
});
