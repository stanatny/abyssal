import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createMechanicalTorpedoFuse } from "../src/mechanical_torpedo_fuse.js";
import { createMechanicalTorpedoes } from "../src/mechanical_torpedoes.js";
import { createPlayer } from "../src/simulation.js";
import { castSegment } from "../src/collision.js";
import { MECHANICAL_RULES as C } from "../src/mechanical_shark_rules.js";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { buildPolyphemusHF } from "../src/polyphemus_hf_asset.js";
import { createAreaBlast } from "../src/area_blast.js";
import { createBossState, hitBossWithTorpedo } from "../src/boss_rules.js";
import { getCharacter } from "../src/character_rules.js";
import { MECHANICAL_SHARK_EN } from "../src/locales/mechanical_shark_en.js";
import { prepareLordBody } from "../src/lord_body.js";

const v = (x, z, y = -50) => new T.Vector3(x, y, z);
function target({ x = 4.49, z = -10, radius = 2, kind = "impact" } = {}) {
  const root = new T.Group(),
    mesh = new T.Mesh(
      new T.SphereGeometry(radius, 32, 24),
      new T.MeshBasicMaterial(),
    );
  root.add(mesh);
  root.position.set(x, -50, z);
  const entry = {
    mesh: root,
    species: { length: 20 },
    alive: true,
    invulnerable: true,
    impactOnly: true,
  };
  if (kind === "lord") {
    delete entry.species;
    delete entry.invulnerable;
    delete entry.impactOnly;
    entry.enabled = true;
    entry.state = {
      defeated: false,
      species: { length: 20, minAttackLength: 25 },
    };
  }
  if (kind === "ordinary") {
    delete entry.invulnerable;
    delete entry.impactOnly;
    entry.hiddenFor = 0;
    entry.species = { length: 3, nutrition: 10, growth: 1 };
  }
  return {
    entry,
    mesh,
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

test("a fixed2.5m swept fuse verifies real skin, not an actor's root or proxy", () => {
  assert.equal(C.proximityFuseRadius, 2.5);
  assert.equal(C.projectileRadius, 0.28);
  assert.equal(C.blastRadius, 14);
  for (const kind of ["ordinary", "lord", "impact"]) {
    const h = target({ kind }),
      f = createMechanicalTorpedoFuse();
    try {
      const hit = f.query(v(0, 0), v(0, -20), h.entry, { kind });
      assert.ok(hit);
      assert.ok(hit.time > 0 && hit.time < 0.5);
      assert.ok(hit.point.distanceTo(hit.surface) <= 2.5 + 1e-6);
      assert.ok(
        Math.abs(hit.surface.distanceTo(h.entry.mesh.position) - 2) < 0.03,
      );
      assert.equal(
        "boss" in hit,
        false,
        "A near miss cannot become the directBoss shortcut",
      );
      h.entry.mesh.position.x = 4.51;
      assert.equal(f.query(v(0, 0), v(0, -20), h.entry, { kind }), null);
    } finally {
      f.dispose();
      h.dispose();
    }
  }
});

test("translation-relative and long-step paths cannot tunnel through a small fuse region", () => {
  const h = target({ x: -5 }),
    f = createMechanicalTorpedoFuse();
  try {
    assert.ok(
      f.query(v(0, 0), v(0, -20), h.entry, {
        kind: "impact",
        previous: v(5, -10),
      }),
    );
    h.entry.mesh.position.set(4.4, -50, -70);
    const hit = f.query(v(0, 0), v(0, -140), h.entry, { kind: "impact" });
    assert.ok(hit && hit.time > 0.4 && hit.time < 0.6);
    assert.ok(f.stats.surfaceChecks <= 24 && f.stats.raycasts <= 48);
    assert.equal(
      f.query(v(0, 0), v(0, -140), h.entry, { kind: "impact", maxTime: 0.2 }),
      null,
    );
    h.entry.mesh.position.z = -180;
    assert.equal(
      f.query(v(0, 0), v(0, -140), h.entry, { kind: "impact" }),
      null,
    );
  } finally {
    f.dispose();
    h.dispose();
  }
});

test("real occlusion, hidden skin, empty anatomical proxies and retired targets cannot arm a fuse", () => {
  const h = target(),
    f = createMechanicalTorpedoFuse({ blocked: () => true });
  try {
    assert.equal(
      f.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
      null,
    );
    h.mesh.visible = false;
    const open = createMechanicalTorpedoFuse();
    assert.equal(
      open.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
      null,
    );
    h.mesh.visible = true;
    h.entry.mesh.position.x = 0;
    h.mesh.position.x = 12;
    h.entry.bodyColliders = () => [
      { x: 0, y: -50, z: -10, axes: { x: 10, y: 10, z: 10 } },
    ];
    assert.equal(
      open.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
      null,
    );
    h.entry.alive = false;
    assert.equal(
      open.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
      null,
    );
    assert.equal(open.stats.raycasts, 0);
    open.dispose();
  } finally {
    f.dispose();
    h.dispose();
  }
});

test("far actors incur no matrix/skin query work and reusable fuse state clears on reset/disposal", () => {
  const h = target({ x: 10000 }),
    f = createMechanicalTorpedoFuse();
  let matrices = 0;
  const update = h.entry.mesh.updateWorldMatrix;
  h.entry.mesh.updateWorldMatrix = function (...args) {
    matrices++;
    return update.apply(this, args);
  };
  try {
    for (let i = 0; i < 100; i++) {
      assert.equal(
        f.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
        null,
      );
      assert.equal(f.stats.raycasts, 0);
    }
    assert.equal(matrices, 0);
    h.entry.mesh.position.x = 4.49;
    assert.ok(f.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }));
    f.reset();
    assert.equal(f.stats.raycasts, 0);
    f.dispose();
    f.dispose();
    assert.equal(
      f.query(v(0, 0), v(0, -20), h.entry, { kind: "impact" }),
      null,
    );
  } finally {
    f.dispose();
    h.dispose();
  }
});

function weaponFixture(kind, { wall = false, settleBoss } = {}) {
  const h = target({
      kind,
      x: kind === "ordinary" ? 1 : kind === "lord" ? 5.1 : 2.1,
      radius: kind === "ordinary" ? 0.5 : kind === "lord" ? 5 : 2,
      z: wall || kind === "lord" ? -30 : kind === "ordinary" ? -5 : -15,
    }),
    player = createPlayer("mechanical_shark", 25),
    parent = new T.Group(),
    blasts = [],
    contacts = [];
  parent.add(h.entry.mesh);
  const solids = wall
    ? [
        {
          type: "box",
          x: 0,
          y: -50,
          z: -24,
          halfSize: { x: 20, y: 20, z: 0.2 },
        },
      ]
    : [];
  const weapon = createMechanicalTorpedoes(parent, {
    entities: () => (kind === "ordinary" ? [h.entry] : []),
    bosses: () => (kind === "lord" ? [h.entry] : []),
    impactTargets: () => (kind === "impact" ? [h.entry] : []),
    castWorld: (a, b, r) => castSegment(a, b, solids, r),
    hitBoss(p, b, point) {
      contacts.push(point.clone());
      return settleBoss?.(p, b, point) || { hit: true };
    },
    hitImpactTarget(t, p, s, point) {
      contacts.push(point.clone());
      return true;
    },
    onBlast(r) {
      blasts.push(r);
    },
  });
  return {
    ...h,
    player,
    weapon,
    blasts,
    contacts,
    dispose() {
      weapon.dispose();
      h.dispose();
    },
  };
}
for (const kind of ["ordinary", "lord", "impact"])
  test(`${kind} near misses explode locally without widening aim lock, blast radius or damage shortcuts`, () => {
    const h = weaponFixture(kind);
    try {
      assert.equal(
        Boolean(
          h.weapon.previewAim(v(0, 0), new T.Vector3(0, 0, -1), h.player),
        ),
        false,
      );
      assert.equal(
        h.weapon.activate(h.player, v(0, 0), new T.Vector3(0, 0, -1)),
        true,
      );
      for (let i = 0; i < 130; i++) {
        h.weapon.beforePreyMotion();
        h.player.elapsed += 1 / 60;
        h.weapon.update(1 / 60, h.player);
      }
      assert.equal(h.blasts.length, 1);
      assert.ok(Math.abs(h.blasts[0].point.z - h.entry.mesh.position.z) < 10);
      if (kind === "ordinary") assert.equal(h.player.eaten, 1);
      else {
        assert.equal(h.contacts.length, 1);
        assert.ok(
          Math.abs(
            h.contacts[0].distanceTo(h.entry.mesh.position) -
              (kind === "lord" ? 5 : 2),
          ) < 0.03,
        );
        assert.equal(h.player.eaten, 0);
      }
      assert.equal(h.player.health, 80);
      assert.equal(h.player.stamina, 80);
    } finally {
      h.dispose();
    }
  });

test("a target behind an earlier solid cannot trigger or receive nearby blast, and pause freezes active shots", () => {
  const h = weaponFixture("impact", { wall: true });
  try {
    h.entry.mesh.position.x = 0;
    h.weapon.activate(h.player, v(0, 0), new T.Vector3(0, 0, -1));
    const at = h.weapon.projectiles[0].mesh.position.clone();
    h.weapon.update(0, h.player);
    assert.ok(h.weapon.projectiles[0].mesh.position.equals(at));
    for (let i = 0; i < 130; i++) {
      h.weapon.beforePreyMotion();
      h.player.elapsed += 1 / 60;
      h.weapon.update(1 / 60, h.player);
    }
    assert.equal(h.blasts.length, 1);
    assert.equal(h.contacts.length, 0);
    assert.ok(h.blasts[0].point.z > -24);
    h.weapon.reset();
    assert.ok(h.weapon.projectiles.every((p) => !p.active));
  } finally {
    h.dispose();
  }
});

test("the60m HF skinned body is queried in its current pose with bounded verified skin work", () => {
  const mesh = createIpupiara(),
    fuse = createMechanicalTorpedoFuse();
  mesh.scale.setScalar(60);
  mesh.position.set(0, -50, -50);
  const entry = {
    mesh,
    species: { length: 60 },
    alive: true,
    impactOnly: true,
    invulnerable: true,
    bodyColliders: () =>
      mesh.userData.stalkerBody.map(({ center, axes, bone }) => {
        const p = center
          .clone()
          .applyMatrix4(bone?.matrixWorld || mesh.matrixWorld);
        return {
          x: p.x,
          y: p.y,
          z: p.z,
          axes: { x: axes.x * 60, y: axes.y * 60, z: axes.z * 60 },
        };
      }),
  };
  try {
    for (const time of [0, 1.3, 2.7]) {
      mesh.userData.animate(time, 0.8, {
        turn: 0.7,
        attack: 0.8,
        aimPitch: 0.15,
      });
      mesh.updateMatrixWorld(true);
      const center = mesh.localToWorld(new T.Vector3(0, -0.025, -0.235)),
        ray = new T.Raycaster(
          center.clone().add(new T.Vector3(100, 0, 0)),
          new T.Vector3(-1, 0, 0),
          0,
          120,
        ),
        actual = ray.intersectObject(mesh, true)[0]?.point;
      assert.ok(actual, "The fixture must first find the actual posed HF skin");
      const at = actual.clone().add(new T.Vector3(2.3, 0, 0)),
        hit = fuse.query(at, at, entry, { kind: "impact" });
      assert.ok(hit);
      assert.ok(hit.surface.distanceTo(actual) < 1e-6);
      assert.ok(Math.abs(hit.point.distanceTo(hit.surface) - 2.3) < 1e-6);
      assert.ok(fuse.stats.surfaceChecks <= 24);
      assert.ok(fuse.stats.raycasts <= 48);
      assert.ok(fuse.stats.losChecks <= 192);
      const outside = actual.clone().add(new T.Vector3(2.6, 0, 0));
      assert.equal(
        fuse.query(outside, outside, entry, { kind: "impact" }),
        null,
      );
    }
  } finally {
    fuse.dispose();
    mesh.userData.dispose();
  }
});

test("a close-pass detonation keeps true lord windows, size, cooldown, guard and spent-opening eligibility", () => {
  for (const mode of [
    "open",
    "closed",
    "small",
    "locked",
    "guarded",
    "cooldown",
    "spent",
  ]) {
    const outcomes = [],
      h = weaponFixture("lord", {
        settleBoss(player, lord) {
          const result = hitBossWithTorpedo(player, lord.state);
          outcomes.push(result);
          return result;
        },
      });
    h.entry.state = createBossState({
      length: 20,
      health: 210,
      minAttackLength: 25,
      counterPhases: ["recover"],
      guardedPhases: ["windup"],
    });
    h.entry.state.phase =
      mode === "closed" ? "attack" : mode === "guarded" ? "windup" : "recover";
    if (mode === "small") h.player.length = 24.99;
    if (mode === "locked") h.entry.state.locked = true;
    if (mode === "cooldown") h.entry.state.biteCooldown = 0.8;
    if (mode === "spent") h.entry.state.openingSpent = true;
    try {
      h.weapon.activate(h.player, v(0, 0), new T.Vector3(0, 0, -1));
      for (let frame = 0; frame < 130; frame++) {
        h.weapon.beforePreyMotion();
        h.player.elapsed += 1 / 60;
        h.weapon.update(1 / 60, h.player);
      }
      assert.equal(h.blasts.length, 1, mode);
      assert.equal(outcomes.length, 1, mode);
      assert.equal(outcomes[0].hit, mode === "open", mode);
      assert.equal(h.entry.state.validatedHits, mode === "open" ? 1 : 0, mode);
      assert.equal(h.entry.state.defeated, false, mode);
      assert.equal(h.player.eaten, 0, mode);
    } finally {
      h.dispose();
    }
  }
});

test("near real giant skin remains armored when the14m blast cannot reach its actual eye", () => {
  const mesh = new T.Group(),
    motions = [];
  buildPolyphemusHF(mesh, motions);
  prepareLordBody(mesh, "polyphemus");
  mesh.position.set(0, -80, -65);
  mesh.scale.setScalar(90);
  mesh.updateMatrixWorld(true);
  const entry = {
      mesh,
      enabled: true,
      state: createBossState({
        length: 90,
        health: 210,
        minAttackLength: 25,
        damageTarget: "eye",
      }),
    },
    fuse = createMechanicalTorpedoFuse(),
    chest = mesh.localToWorld(new T.Vector3(0, 0.05, -0.2)),
    ray = new T.Raycaster(
      chest.clone().add(new T.Vector3(0, 0, -20)),
      new T.Vector3(0, 0, 1),
      0,
      40,
    );
  let callbacks = 0;
  try {
    const actual = ray.intersectObject(mesh, true)[0]?.point;
    assert.ok(actual);
    const at = actual.clone().add(new T.Vector3(0, 0, -2)),
      hit = fuse.query(at, at, entry, { kind: "lord" });
    assert.ok(
      hit,
      "The close pass must actually trigger against the real chest",
    );
    assert.ok(hit.point.distanceTo(hit.surface) <= 2.5);
    const blast = createAreaBlast({
      bosses: () => [entry],
      hitBoss() {
        callbacks++;
        return { hit: true };
      },
    });
    const result = blast(hit.point, createPlayer("mechanical_shark", 25));
    assert.equal(result.bossHits, 0);
    assert.equal(
      callbacks,
      0,
      "Nearby body skin cannot substitute for the real eye",
    );
    assert.equal(entry.state.health, 210);
  } finally {
    fuse.dispose();
    mesh.userData.disposeLocalMotion();
  }
});

test("ordinary lifecycle exclusions and bilingual fuse copy retain the actual full skill contract", () => {
  const h = target({ kind: "ordinary" }),
    fuse = createMechanicalTorpedoFuse();
  try {
    for (const trait of [
      { vehicle: true },
      { boss: true },
      { tier: 3 },
      { category: "lord" },
    ]) {
      h.entry.species = { length: 3, ...trait };
      assert.equal(fuse.query(v(0, 0), v(0, -20), h.entry), null);
      assert.equal(fuse.stats.raycasts, 0);
    }
    h.entry.species = { length: 3 };
    h.entry.hiddenFor = 1;
    assert.equal(fuse.query(v(0, 0), v(0, -20), h.entry), null);
    assert.equal(fuse.stats.raycasts, 0);
    const copy = getCharacter("mechanical_shark").active.description;
    assert.match(copy, /真实体表2\.5米内时近炸/);
    assert.match(
      MECHANICAL_SHARK_EN[copy],
      /within 2\.5 m of the actual target surface/,
    );
    assert.match(MECHANICAL_SHARK_EN[copy], /lord counter windows still apply/);
  } finally {
    fuse.dispose();
    h.dispose();
  }
});
