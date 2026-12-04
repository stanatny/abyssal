import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEncounters, findBossContact } from "../src/encounters.js";
import { createCreature } from "../src/creatures.js";
import { createPlayer } from "../src/simulation.js";
import { isBossFlankContact, tickBoss } from "../src/boss_rules.js";
import {
  lordPlayerContactPoint,
  lordPlayerContactRadius,
  LORD_PLAYER_CONTACT,
} from "../src/lord_player_contact.js";
import { updateLordBody } from "../src/lord_body.js";
import {
  bodyRadius,
  resolveMotion,
  isPositionBlocked,
} from "../src/collision.js";
import { finishNextBossAttack } from "./helpers/boss_cycle.js";

const noop = () => {},
  canvasContext = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (object, key) => object[key] ?? noop },
  );
function fixture(length) {
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => canvasContext,
    }),
  };
  const bites = [],
    defeats = [],
    audio = new Proxy({}, { get: () => noop }),
    encounters = createEncounters(new T.Scene(), {
      seabedHeight: () => -900,
      navigationBlocked: () => false,
      audio,
      notify: noop,
      onDamage: noop,
      onBite: (...args) => bites.push(args),
      onDefeat: (...args) => defeats.push(args),
    });
  encounters.reset(["rootjaw"], { rootjaw: [-200, -200, -600] });
  const entry = encounters.bosses.find((e) => e.enabled),
    player = createPlayer("squid", Math.min(length, 29.9));
  if (length === 30) {
    player.length = 30;
    player.mass = 125;
  }
  finishNextBossAttack(entry.state);
  encounters.update(
    0,
    0,
    createPlayer("squid"),
    entry.home.clone().add(new T.Vector3(70, 0, 0)),
    new T.Vector3(-1, 0, 0),
    { blockedBetween: () => false },
  );
  assert.equal(entry.state.phase, "recover");
  return {
    encounters,
    entry,
    player,
    bites,
    defeats,
    dispose() {
      encounters.dispose();
      globalThis.document = previousDocument;
    },
  };
}
function legalHeadingCounterexample(mesh, length) {
  const colliders = updateLordBody(mesh),
    centre = mesh.position.clone(),
    radius = length * 0.09;
  for (let index = 0; index < 24; index++) {
    const angle = (index * Math.PI) / 12,
      axis = new T.Vector3(Math.cos(angle), 0, Math.sin(angle)),
      visible = axis.clone().negate(),
      position = centre.clone().addScaledVector(axis, 100);
    for (let step = 0; step < 600; step++) {
      const resolved = resolveMotion(
        position,
        position.clone().addScaledVector(visible, 0.25),
        { colliders, radius: bodyRadius(length), length, forward: visible },
      );
      position.set(
        resolved.position.x,
        resolved.position.y,
        resolved.position.z,
      );
      if (resolved.blocked) break;
    }
    for (const standOff of [0, 0.5, 1, 1.5, 2, 2.5]) {
      const point = position.clone().addScaledVector(axis, standOff),
        mouth = point.clone().addScaledVector(visible, length * 0.38);
      if (!findBossContact(mesh, mouth, radius, { visibleBody: true }))
        continue;
      for (const error of [-0.245, 0.245]) {
        const logical = visible
          .clone()
          .applyAxisAngle(new T.Vector3(0, 1, 0), error);
        if (
          findBossContact(
            mesh,
            point.clone().addScaledVector(logical, length * 0.38),
            radius,
            { visibleBody: true },
          )
        )
          continue;
        if (
          [logical, visible].some((forward) =>
            isPositionBlocked(point, {
              colliders,
              radius: bodyRadius(length),
              length,
              forward,
            }),
          )
        )
          continue;
        if (
          !isBossFlankContact({
            bossPosition: centre,
            bossForward: new T.Vector3(0, 0, -1).applyQuaternion(
              mesh.quaternion,
            ),
            bossRight: new T.Vector3(1, 0, 0).applyQuaternion(mesh.quaternion),
            playerPosition: point,
            playerForward: visible,
          })
        )
          continue;
        return { point, visible, logical, error };
      }
    }
  }
  assert.fail(
    "The real legal mantle/steering discrepancy must exist before exercising its fix",
  );
}
function visibleSupportPoint(mesh, direction) {
  mesh.updateMatrixWorld(true);
  const point = new T.Vector3();
  let support = -Infinity,
    result = null;
  mesh.traverseVisible((part) => {
    if (!part.isMesh || part.userData.visualOnly) return;
    part.skeleton?.update();
    for (
      let index = 0;
      index < part.geometry.attributes.position.count;
      index++
    ) {
      part.getVertexPosition(index, point).applyMatrix4(part.matrixWorld);
      if (point.dot(direction) > support) {
        support = point.dot(direction);
        result = point.clone();
      }
    }
  });
  return result;
}
function foremostSquidPoint(length, rear = false) {
  const squid = createCreature("squid", length, 91),
    point = new T.Vector3(),
    tip = new T.Vector3(0, 0, rear ? -Infinity : Infinity);
  squid.userData.animate(0, 1);
  squid.updateMatrixWorld(true);
  squid.traverse((part) => {
    if (!part.isMesh || part.userData.visualOnly) return;
    part.skeleton?.update();
    for (let i = 0; i < part.geometry.attributes.position.count; i++) {
      part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld);
      if (rear ? point.z > tip.z : point.z < tip.z) tip.copy(point);
    }
  });
  squid.userData.disposeLocalMotion?.();
  return tip;
}
for (const length of [25, 30]) {
  test(`Actual ${length}m Squid visible forward contact reaches Rootjaw despite logical steering lead`, () => {
    const h = fixture(length);
    try {
      const { point, visible, logical } = legalHeadingCounterexample(
          h.entry.mesh,
          length,
        ),
        before = h.entry.state.health;
      h.encounters.update(0, 0, h.player, point, logical, {
        attackForward: visible,
        blockedBetween: () => false,
      });
      assert.equal(h.entry.lastBiteResult?.hit, true);
      assert.ok(h.entry.state.health < before);
      assert.equal(h.entry.state.validatedHits, 1);
      assert.equal(h.bites.length, 1);
      assert.equal(h.defeats.length, 0);
      h.encounters.update(0, 0, h.player, point, logical, {
        attackForward: visible,
        blockedBetween: () => false,
      });
      assert.equal(
        h.entry.state.validatedHits,
        1,
        "Visible contact cannot spend one opening twice",
      );
    } finally {
      h.dispose();
    }
  });
  test(`Actual ${length}m Squid leading mantle cap touching Rootjaw is reachable with the original radius`, () => {
    const h = fixture(length);
    try {
      const surface = visibleSupportPoint(h.entry.mesh, new T.Vector3(1, 0, 0));
      assert.ok(
        surface,
        "The actual visible right-side support vertex must exist",
      );
      const visible = new T.Vector3(-1, 0, 0),
        rotation = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 0, -1),
          visible,
        ),
        tip = foremostSquidPoint(length).applyQuaternion(rotation),
        position = surface.clone().sub(tip),
        colliders = updateLordBody(h.entry.mesh);
      assert.equal(
        isPositionBlocked(position, {
          colliders,
          radius: bodyRadius(length),
          length,
          forward: visible,
        }),
        false,
      );
      assert.equal(
        findBossContact(
          h.entry.mesh,
          position.clone().addScaledVector(visible, length * 0.38),
          length * 0.09,
          { visibleBody: true },
        ),
        null,
        "The old anchor leaves the measured visible front cap outside reach",
      );
      h.encounters.update(0, 0, h.player, position, visible, {
        attackForward: visible,
        blockedBetween: () => false,
      });
      assert.equal(h.entry.lastBiteResult?.hit, true);
      assert.equal(h.bites.length, 1);
    } finally {
      h.dispose();
    }
  });
}

test("The other three roles retain the original forward anchor and identical radius arithmetic", () => {
  const position = new T.Vector3(4, -30, -500),
    visible = new T.Vector3(0.3, 0.2, -0.8).normalize(),
    out = new T.Vector3();
  for (const characterId of ["orca", "zombie_shark", "mechanical_shark"])
    for (const length of [3, 25, 30]) {
      const expected = position.clone().addScaledVector(visible, length * 0.38);
      assert.equal(
        lordPlayerContactPoint({ characterId, length }, position, visible, out),
        out,
      );
      assert.deepEqual(out.toArray(), expected.toArray());
      assert.equal(
        lordPlayerContactRadius(length),
        Math.max(0.4, length * 0.09),
      );
    }
  assert.equal(LORD_PLAYER_CONTACT.squidForwardOffset, 0.414);
});

test("Only the measured leading mantle cap is calibrated, without adding side-fin or rear-arm attack volume", () => {
  const root = createCreature("squid", 1, 18),
    mesh = root.getObjectByName("squid_hf_body"),
    si = mesh.geometry.attributes.skinIndex,
    sw = mesh.geometry.attributes.skinWeight,
    point = new T.Vector3(),
    ids = [];
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    let bone = 0,
      weight = -Infinity;
    for (let j = 0; j < 4; j++)
      if (sw.getComponent(i, j) > weight) {
        bone = si.getComponent(i, j);
        weight = sw.getComponent(i, j);
      }
    if (bone <= 1 && mesh.geometry.attributes.position.getZ(i) <= -0.47)
      ids.push(i);
  }
  assert.ok(ids.length > 100);
  try {
    for (const mode of ["cruise", "turn", "sprint", "jet", "feed"]) {
      root.userData.resetMotion();
      for (let frame = 0; frame <= 150; frame++) {
        if (mode === "feed" && frame === 120) root.userData.triggerFeed();
        root.userData.animate(frame / 60, 1, {
          dt: 1 / 60,
          speed: mode === "sprint" ? 32 : mode === "jet" ? 72 : 12,
          boosting: mode === "sprint",
          jet: mode === "jet",
          turn: mode === "turn" ? 1 : 0,
        });
        if (frame < 120 || frame % 10) continue;
        root.updateMatrixWorld(true);
        mesh.skeleton.update();
        for (const id of ids) {
          mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
          assert.ok(
            point.distanceTo(
              new T.Vector3(0, 0, -LORD_PLAYER_CONTACT.squidForwardOffset),
            ) <= 0.09,
            mode,
          );
        }
      }
    }
  } finally {
    root.userData.disposeLocalMotion?.();
  }
});

for (const rear of [false, true]) {
  test(`${rear ? "Rear tentacle contact" : "A near lateral-body pass"} never becomes an automatic whole-body lord attack`, () => {
    const h = fixture(30);
    try {
      const surface = visibleSupportPoint(h.entry.mesh, new T.Vector3(1, 0, 0)),
        visible = rear ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, -1),
        rotation = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 0, -1),
          visible,
        ),
        position = rear
          ? surface
              .clone()
              .sub(foremostSquidPoint(30, true).applyQuaternion(rotation))
          : surface.clone().add(new T.Vector3(bodyRadius(30) + 0.2, 0, 0));
      assert.equal(
        isPositionBlocked(position, {
          colliders: updateLordBody(h.entry.mesh),
          radius: bodyRadius(30),
          length: 30,
          forward: visible,
        }),
        false,
      );
      const before = h.entry.state.health;
      h.encounters.update(0, 0, h.player, position, visible, {
        attackForward: visible,
        blockedBetween: () => false,
      });
      assert.equal(h.entry.lastBiteResult?.hit, false);
      assert.equal(h.entry.state.health, before);
      assert.equal(h.bites.length, 0);
    } finally {
      h.dispose();
    }
  });
}

for (const denied of ["wall", "too_small", "front_armor"]) {
  test(`Calibrated actual mantle contact preserves the original ${denied} restriction`, () => {
    const length = denied === "too_small" ? 24.99 : 25,
      h = fixture(length);
    try {
      if (denied === "front_armor")
        tickBoss(
          h.entry.state,
          h.entry.state.phaseDuration - h.entry.state.timer,
          { inTerritory: true, distance: 0, lineOfSight: true },
        );
      const normal =
          denied === "front_armor"
            ? new T.Vector3(0, 0, -1)
            : new T.Vector3(1, 0, 0),
        surface = visibleSupportPoint(h.entry.mesh, normal),
        visible = normal.clone().negate(),
        rotation = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 0, -1),
          visible,
        ),
        position = surface
          .clone()
          .sub(foremostSquidPoint(length).applyQuaternion(rotation)),
        before = h.entry.state.health;
      h.encounters.update(0, 0, h.player, position, visible, {
        attackForward: visible,
        blockedBetween: () => denied === "wall",
      });
      assert.notEqual(h.entry.lastBiteResult?.hit, true);
      assert.equal(h.entry.state.health, before);
      assert.equal(h.bites.length, 0);
      if (denied === "front_armor")
        assert.equal(h.entry.lastBiteResult?.reason, "armored_angle");
    } finally {
      h.dispose();
    }
  });
}
