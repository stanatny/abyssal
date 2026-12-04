import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  createAmazonStalkerFleet,
  createStalkerNavigationView,
} from "../src/amazon_stalker_fleet.js";
import { createAmazonStalker } from "../src/amazon_stalker_scene.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";

function member(id, distance = 60) {
  const collider = {
    type: "ellipsoid",
    x: distance,
    y: -100,
    z: -700,
    axes: { x: 4, y: 5, z: 7 },
    rotation: new T.Quaternion(),
  };
  const actor = {
    id,
    mesh: new T.Group(),
    state: {
      phase: "roam",
      discovered: true,
      safe: false,
      clock: 0,
      staggerUntil: -Infinity,
    },
    prepared: false,
    enabled: true,
    distance,
    bite: 0,
    cover: { covered: false },
    coverAvailable: false,
    music: false,
    queries: [],
    events: [],
    pending: null,
    prepareOptions: null,
    async prepare(options) {
      actor.events.push("prepare");
      actor.prepareOptions = options;
      actor.queries.push(
        options
          .movementBodies(actor.mesh.position, actor.mesh.position, 44, actor)
          .slice(),
      );
      actor.prepared = true;
      return true;
    },
    reset() {
      actor.events.push("reset");
      actor.queries.push(
        actor.prepareOptions
          .movementBodies(actor.mesh.position, actor.mesh.position, 44, actor)
          .slice(),
      );
      actor.pending = null;
      actor.state.clock = 0;
    },
    update(dt, context) {
      actor.state.clock += Math.max(0, dt);
      actor.events.push("update");
      actor.context = context;
      actor.queries.push(
        context
          .movementBodies(actor.mesh.position, actor.mesh.position, 44, actor)
          .slice(),
      );
    },
    bodyColliders: () => [collider],
    impactTargets: () => [actor],
    getMusicActive: () => actor.music,
    impact() {
      actor.pending = null;
      actor.state.immuneUntil = actor.state.clock + 9;
      return true;
    },
    settleAttack() {
      const pending = actor.pending;
      actor.pending = null;
      pending?.();
    },
    dispose() {
      actor.events.push("dispose");
      actor.enabled = false;
      actor.pending = null;
    },
  };
  actor.mesh.position.set(distance, -100, -700);
  return actor;
}

test("sequential preparation and reset combine external bodies with the other real actor, never self", async () => {
  const a = member("ipupiara_upper"),
    b = member("ipupiara_deep", 150),
    fleet = createAmazonStalkerFleet([a, b]),
    outside = { type: "ellipsoid", owner: {} },
    queryCalls = [];
  await fleet.prepare({
    movementBodies(...args) {
      queryCalls.push(args);
      return [outside];
    },
  });
  assert.deepEqual(a.events, ["prepare"]);
  assert.deepEqual(b.events, ["prepare"]);
  assert.deepEqual(a.queries[0], [outside]);
  assert.equal(b.queries[0][1], a.bodyColliders()[0]);
  assert.equal(b.queries[0][1].owner, a);
  assert.equal(queryCalls[0][3], a);
  assert.equal(queryCalls[1][3], b);
  fleet.update(0, {});
  fleet.reset();
  for (const [actor, peer] of [
    [a, b],
    [b, a],
  ]) {
    const bodies = actor.queries.at(-1);
    assert.ok(bodies.includes(outside));
    assert.ok(bodies.includes(peer.bodyColliders()[0]));
    assert.ok(!bodies.includes(actor.bodyColliders()[0]));
  }
  fleet.dispose();
});

test("update forwards each independent context and current peer bodies without polluting static visibility", async () => {
  const a = member("upper"),
    b = member("deep"),
    fleet = createAmazonStalkerFleet([a, b]);
  await fleet.prepare();
  const external = { owner: {} },
    blocked = () => false,
    position = new T.Vector3();
  fleet.update(0.1, {
    position,
    blocked,
    ink: 1,
    deferDamage: true,
    movementBodies: () => [external, a.bodyColliders()[0]],
  });
  assert.equal(a.context.position, position);
  assert.equal(b.context.blocked, blocked);
  assert.equal(a.context.blocked(), false);
  assert.ok(!a.queries.at(-1).some((body) => body.owner === a));
  assert.ok(b.queries.at(-1).some((body) => body.owner === a));
  assert.equal(new Set(b.queries.at(-1)).size, b.queries.at(-1).length);
  const reused = a.context;
  fleet.update(0, { position, blocked });
  assert.equal(a.context, reused);
  assert.equal(a.context.ink, undefined);
  assert.equal(a.context.deferDamage, undefined);
  assert.equal(a.state.clock, 0.1);
  assert.equal(b.state.clock, 0.1);
  assert.ok(!a.queries.at(-1).includes(external));
  fleet.dispose();
});

test("weapons keep real owners and a hit on one actor cannot cancel the other's pending bite", async () => {
  const a = member("upper"),
    b = member("deep"),
    fleet = createAmazonStalkerFleet([a, b]);
  await fleet.prepare();
  assert.deepEqual(fleet.impactTargets(), [a, b]);
  assert.equal(fleet.owns(a), true);
  assert.equal(fleet.owns(b), true);
  assert.equal(fleet.owns(fleet), false);
  assert.equal(fleet.owns({ id: a.id }), false);
  const settled = [];
  a.pending = () => settled.push(a);
  b.pending = () => settled.push(b);
  a.impact();
  assert.equal(b.state.immuneUntil, undefined);
  fleet.settleAttack();
  fleet.settleAttack();
  assert.deepEqual(settled, [b]);
  assert.deepEqual(
    fleet.bodyColliders().map((body) => body.owner),
    [a, b],
  );
  fleet.dispose();
  assert.deepEqual(fleet.impactTargets(), []);
  assert.deepEqual(fleet.bodyColliders(), []);
  assert.equal(fleet.owns(a), false);
});

test("primary selection prioritizes real danger and holds same-priority near ties while distance remains the real minimum", async () => {
  const a = member("upper", 60),
    b = member("deep", 65),
    fleet = createAmazonStalkerFleet([a, b]);
  await fleet.prepare();
  a.state.phase = b.state.phase = "chase";
  fleet.update(0.1, {});
  assert.equal(fleet.primary, a);
  b.distance = 58;
  for (let i = 0; i < 20; i++) {
    b.distance = i % 2 ? 57 : 59;
    fleet.update(0.1, {});
    assert.equal(fleet.primary, a);
  }
  b.distance = 35;
  fleet.update(0.1, {});
  assert.equal(fleet.primary, b);
  a.distance = 10;
  fleet.update(0.1, {});
  assert.equal(
    fleet.primary,
    b,
    "Same-priority card must retain its hold interval",
  );
  assert.equal(fleet.closest, a);
  assert.equal(fleet.distance, 10);
  a.distance = 100;
  a.bite = 0.6;
  fleet.update(0.01, {});
  assert.equal(
    fleet.primary,
    a,
    "A new actual warning must override the presentation hold",
  );
  assert.equal(fleet.closest, b);
  assert.equal(fleet.mesh, a.mesh);
  assert.equal(fleet.state, a.state);
  assert.equal(fleet.entry, a);
  a.enabled = false;
  fleet.update(0, {});
  assert.equal(fleet.primary, b);
  fleet.dispose();
  assert.equal(fleet.primary, null);
  assert.equal(fleet.mesh, undefined);
});

test("music is the OR of real actors and reset/dispose clear pooled selection and settlement", async () => {
  const a = member("upper"),
    b = member("deep"),
    fleet = createAmazonStalkerFleet([a, b]);
  await fleet.prepare();
  assert.equal(fleet.getMusicActive(), false);
  b.music = true;
  assert.equal(fleet.getMusicActive(), true);
  let hits = 0;
  a.pending = b.pending = () => hits++;
  fleet.reset();
  fleet.settleAttack();
  assert.equal(hits, 0);
  assert.equal(fleet.distance, Infinity);
  fleet.dispose();
  fleet.dispose();
  assert.equal(a.events.filter((event) => event === "dispose").length, 1);
  assert.equal(b.events.filter((event) => event === "dispose").length, 1);
  assert.equal(fleet.getMusicActive(), false);
  assert.equal(fleet.prepared, false);
});

test("closest uses final actual mesh positions rather than the actor's pre-move distance snapshot", async () => {
  const a = member("upper", 2),
    b = member("deep", 500),
    fleet = createAmazonStalkerFleet([a, b]);
  await fleet.prepare();
  a.mesh.position.set(100, -100, -700);
  b.mesh.position.set(5, -100, -700);
  fleet.update(0.1, { position: new T.Vector3(0, -100, -700) });
  assert.equal(fleet.closest, b);
  assert.equal(fleet.distance, 5);
  assert.equal(fleet.primary, b);
  assert.equal(
    a.distance,
    2,
    "Aggregation cannot rewrite the actor's private snapshot",
  );
  fleet.dispose();
});

test("navigation views share the real graph and fleet releases its lazy owner once after both actors", async () => {
  const events = [],
    navigation = {
      points: [new T.Vector3()],
      edges: [[]],
      diagnostics: {},
      dispose() {
        events.push("graph");
        navigation.points.length = 0;
      },
    },
    a = member("upper"),
    b = member("deep");
  a.navigation = createStalkerNavigationView(navigation);
  b.navigation = createStalkerNavigationView(navigation);
  assert.notEqual(a.navigation, b.navigation);
  assert.equal(a.navigation.points, b.navigation.points);
  a.navigation.dispose();
  assert.equal(navigation.points.length, 1);
  for (const actor of [a, b]) {
    const old = actor.dispose;
    actor.dispose = () => {
      old();
      actor.navigation.dispose();
      events.push(actor.id);
    };
  }
  let resolutions = 0;
  const fleet = createAmazonStalkerFleet([a, b], {
    navigation: () => {
      resolutions++;
      return navigation;
    },
  });
  await fleet.prepare();
  assert.equal(fleet.navigation, a.navigation);
  fleet.dispose();
  fleet.dispose();
  assert.deepEqual(events, ["upper", "deep", "graph"]);
  assert.equal(resolutions, 1);
  assert.equal(navigation.points.length, 0);
});

test("disposing during asynchronous preparation cannot start the next actor or resurrect a target", async () => {
  const a = member("upper"),
    b = member("deep");
  let release;
  a.prepare = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const fleet = createAmazonStalkerFleet([a, b]);
  const pending = fleet.prepare();
  fleet.dispose();
  release(true);
  assert.equal(await pending, false);
  assert.deepEqual(b.events, ["dispose"]);
  assert.deepEqual(fleet.impactTargets(), []);
  assert.equal(await fleet.prepare(), false);
});

test("actual HF actors keep distinct skeletons and spawn bodies while borrowing one prepared graph", async () => {
  const points = [
    new T.Vector3(-180, -100, -680),
    new T.Vector3(180, -200, -1400),
  ];
  let built = false,
    builds = 0,
    graphDisposals = 0;
  const graph = {
    points,
    edges: [[], []],
    diagnostics: {},
    async prepareBaked() {
      return built;
    },
    *prepareSteps() {
      if (!built) {
        builds++;
        built = true;
        yield "authored-flat-water";
      }
    },
    clearPose: () => true,
    clearSegment: () => true,
    route: (_from, target) => [target.clone()],
    roamTarget: () => new T.Vector3(0, -180, -1100),
    dispose() {
      graphDisposals++;
      points.length = 0;
    },
  };
  const parent = new T.Group(),
    actors = [0, 1].map(() =>
      createAmazonStalker(parent, {
        createModel: createIpupiara,
        random: () => 0,
        createNavigation: () => createStalkerNavigationView(graph),
      }),
    );
  actors[0].id = "ipupiara_upper";
  actors[1].id = "ipupiara_deep";
  const fleet = createAmazonStalkerFleet(actors, { navigation: () => graph });
  let geometryDisposals = 0,
    materialDisposals = 0;
  const skeletonDisposals = [0, 0],
    geometry = actors[0].mesh.userData.motionRig.mesh.geometry,
    material = actors[0].mesh.userData.motionRig.mesh.material,
    onGeometryDispose = () => geometryDisposals++,
    onMaterialDispose = () => materialDisposals++;
  geometry.addEventListener("dispose", onGeometryDispose);
  material.addEventListener("dispose", onMaterialDispose);
  actors.forEach((actor, i) => {
    const skeleton = actor.mesh.userData.motionRig.mesh.skeleton,
      release = skeleton.dispose.bind(skeleton);
    skeleton.dispose = () => {
      skeletonDisposals[i]++;
      release();
    };
  });
  try {
    await fleet.prepare({
      heightAt: () => -500,
      blocked: () => false,
      yieldFrame: async () => {},
    });
    assert.equal(builds, 1);
    assert.ok(actors[0].mesh.position.equals(points[0]));
    assert.ok(
      actors[1].mesh.position.equals(points[1]),
      "Second full-body spawn must reject the first actor's occupied position",
    );
    const a = actors[0].mesh.userData.motionRig,
      b = actors[1].mesh.userData.motionRig;
    assert.equal(a.mesh.geometry, b.mesh.geometry);
    assert.equal(a.mesh.material, b.mesh.material);
    assert.notEqual(a.mesh.skeleton, b.mesh.skeleton);
    assert.notEqual(actors[0].state, actors[1].state);
    assert.notEqual(a.bones[1], b.bones[1]);
    const context = {
      player: { length: 3 },
      position: points[0].clone().add(new T.Vector3(0, 0, -70)),
      playerForward: new T.Vector3(0, 0, -1),
      speed: 12,
      boosting: false,
      ink: 0,
      heightAt: () => -500,
      blocked: () => false,
    };
    for (let i = 0; i < 5; i++) fleet.update(0.1, context);
    assert.equal(actors[0].state.phase, "chase");
    assert.equal(actors[1].state.phase, "roam");
    assert.equal(fleet.bodyColliders().length, 20);
    assert.equal(new Set(fleet.bodyColliders()).size, 20);
    const clock = actors[0].state.clock;
    fleet.update(0, context);
    assert.equal(actors[0].state.clock, clock);
    fleet.reset();
    assert.equal(actors[0].state.clock, 0);
    assert.equal(actors[1].state.clock, 0);
    assert.ok(!actors[0].mesh.position.equals(actors[1].mesh.position));
  } finally {
    fleet.dispose();
    geometry.removeEventListener("dispose", onGeometryDispose);
    material.removeEventListener("dispose", onMaterialDispose);
  }
  assert.equal(graphDisposals, 1);
  assert.deepEqual(skeletonDisposals, [1, 1]);
  assert.equal(geometryDisposals, 0);
  assert.equal(materialDisposals, 0);
});
