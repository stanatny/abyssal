import test from "node:test";
import assert from "node:assert/strict";
import { createLordMinimapMemory } from "../src/lord_minimap_memory.js";
import {
  lordMinimapMarker,
  projectMinimapPosition,
} from "../src/minimap_rules.js";
import { BOSS_SPECIES, createBossState, tickBoss } from "../src/boss_rules.js";
import { REGIONS } from "../src/expedition_config.js";
import * as THREE from "three";
import { createEncounters } from "../src/encounters.js";

function boss(kind = "hydra", id = "guard-a", home = [100, -300, -600]) {
  return {
    id,
    enabled: true,
    home,
    mesh: { position: { x: 150, y: -300, z: -670 }, visible: true },
    state: createBossState(BOSS_SPECIES.find((s) => s.kind === kind)),
  };
}
function wake(entry, options = {}) {
  tickBoss(entry.state, 0.1, {
    inTerritory: true,
    distance: 0,
    lineOfSight: true,
    ...options,
  });
}
function update(memory, bosses, extra = {}) {
  return memory.update({ regionId: "bermuda", bosses, active: true, ...extra });
}

test("a real state-machine wake, rather than proximity, presentation or disorientation, discovers a site", () => {
  const memory = createLordMinimapMemory(),
    entry = boss();
  assert.deepEqual(update(memory, [entry]), []);
  wake(entry, { lineOfSight: false });
  assert.deepEqual(update(memory, [entry]), []);
  wake(entry, { distance: 1e6 });
  assert.deepEqual(update(memory, [entry]), []);
  wake(entry, { inTerritory: false });
  assert.deepEqual(update(memory, [entry]), []);
  tickBoss(entry.state, 0.1, { inTerritory: true, disoriented: true });
  assert.equal(entry.state.phase, "disoriented");
  assert.deepEqual(update(memory, [entry]), []);
  tickBoss(entry.state, 0.1, { inTerritory: false });
  assert.equal(entry.state.phase, "return");
  assert.deepEqual(update(memory, [entry]), []);
  wake(entry);
  assert.equal(entry.state.phase, "hunt");
  assert.equal(update(memory, [entry]).length, 1);
});

test("locked, disabled and inactive contexts do not reveal otherwise active entries", () => {
  const memory = createLordMinimapMemory(),
    entry = boss();
  wake(entry);
  assert.deepEqual(update(memory, [entry], { active: false }), []);
  entry.state.locked = true;
  assert.deepEqual(update(memory, [entry]), []);
  entry.state.locked = false;
  entry.enabled = false;
  assert.deepEqual(update(memory, [entry]), []);
  entry.enabled = true;
  assert.equal(update(memory, [entry]).length, 1);
});

test("completed attacks or validated hits remain proof if presentation misses the short active phase", () => {
  for (const evidence of ["attackCount", "validatedHits"]) {
    const memory = createLordMinimapMemory(),
      entry = boss();
    entry.state[evidence] = 1;
    assert.equal(entry.state.phase, "dormant");
    assert.equal(update(memory, [entry]).length, 1);
  }
});

test("remembered anchors are immutable, fixed and independent from the moving visible mesh", () => {
  const memory = createLordMinimapMemory(),
    entry = boss();
  wake(entry);
  const [record] = update(memory, [entry]);
  assert.deepEqual(record.position, { x: 100, y: -300, z: -600 });
  assert.ok(Object.isFrozen(record) && Object.isFrozen(record.position));
  entry.home[0] = 900;
  entry.mesh.position.x = -900;
  entry.mesh.visible = false;
  tickBoss(entry.state, 5, { inTerritory: false });
  assert.equal(update(memory, [entry])[0], record);
  assert.equal(record.position.x, 100);
  assert.equal(entry.state.phase, "dormant");
});

test("defeat survives inactive overlays, while pooled new states, round resets and region changes clear it", () => {
  const memory = createLordMinimapMemory(),
    a = boss(),
    b = boss("hydra", "guard-b");
  wake(a);
  wake(b);
  update(memory, [a, b]);
  a.state.defeated = true;
  a.mesh.visible = false;
  const marked = update(memory, [a, b], { active: false });
  assert.deepEqual(
    marked.map((r) => [r.id, r.defeated]),
    [
      ["guard-a", true],
      ["guard-b", false],
    ],
  );
  a.state = createBossState(a.state.species);
  assert.deepEqual(
    update(memory, [a, b], { active: false }).map((r) => r.id),
    ["guard-b"],
  );
  assert.deepEqual(
    update(memory, [a, b], { regionId: "mariana", active: false }),
    [],
  );
  wake(a);
  assert.equal(update(memory, [a, b]).length, 2);
  memory.reset();
  assert.deepEqual(memory.markers, []);
  assert.deepEqual(update(memory, [a, b], { active: false }), []);
});

test("invalid site coordinates are never projected onto a false edge or origin marker", () => {
  const memory = createLordMinimapMemory(),
    entry = boss();
  wake(entry);
  entry.home = [NaN, -300, -600];
  assert.deepEqual(update(memory, [entry]), []);
  entry.home = { x: 100, y: -300, z: Infinity };
  assert.deepEqual(update(memory, [entry]), []);
  entry.home = { x: 100, z: -600 };
  assert.equal(update(memory, [entry]).length, 1);
});

test("all eight real regional rosters and repeated kinds use enabled encounter ids independently", (t) => {
  const counts = [];
  for (const region of REGIONS) {
    const instances =
      region.bossInstances ||
      region.bossKinds.map((kind, i) => ({
        kind,
        id: `${kind}_${i}`,
        home: region.bossHomes?.[kind] || [i * 40, -300, -600],
      }));
    const entries = instances.map((row) => boss(row.kind, row.id, row.home));
    const memory = createLordMinimapMemory();
    assert.deepEqual(
      memory.update({ regionId: region.id, bosses: entries, active: true }),
      [],
    );
    for (const entry of entries) wake(entry);
    const records = memory.update({
      regionId: region.id,
      bosses: entries,
      active: true,
    });
    assert.equal(records.length, entries.length, region.id);
    assert.equal(
      new Set(records.map((r) => r.id)).size,
      entries.length,
      region.id,
    );
    for (const record of records) {
      const projected = projectMinimapPosition(record.position, region.world);
      assert.ok(Number.isFinite(projected.x) && Number.isFinite(projected.y));
    }
    counts.push({ region: region.id, entries: entries.length });
  }
  assert.equal(counts.length, 8);
  t.diagnostic(JSON.stringify(counts));
});

test("both lord marker states have different geometric silhouettes", () => {
  const alive = lordMinimapMarker(false),
    defeated = lordMinimapMarker(true);
  assert.notEqual(alive.path, defeated.path);
  assert.notEqual(alive.status, defeated.status);
  assert.match(alive.path, /L0-3\.3/);
  assert.match(defeated.path, /A3\.4/);
  assert.ok(Object.isFrozen(alive) && Object.isFrozen(defeated));
});

test("actual eight-map encounter pools discover only their awakened id and clear reused state objects", (t) => {
  const priorDocument = globalThis.document,
    noop = () => {};
  const context = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    },
    { get: (target, key) => target[key] ?? noop },
  );
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  };
  const encounters = createEncounters(new THREE.Scene(), {
    seabedHeight: () => -3000,
    audio: { bitten: noop, biteLord: noop, bossAttack: noop },
    notify: noop,
    onDamage: noop,
    onBite: noop,
  });
  t.after(() => {
    encounters.dispose();
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  });
  const memory = createLordMinimapMemory(),
    counts = [];
  for (const region of REGIONS) {
    encounters.reset(region.bossKinds, region.bossHomes, region.bossInstances);
    const enabled = encounters.bosses.filter((entry) => entry.enabled);
    assert.equal(
      new Set(enabled.map((entry) => entry.id)).size,
      enabled.length,
    );
    assert.equal(
      enabled.length,
      region.id === "hawaii" ? 2 : region.bossInstances.length,
    );
    assert.deepEqual(
      memory.update({
        regionId: region.id,
        bosses: encounters.bosses,
        active: true,
      }),
      [],
    );
    const entry = enabled[0],
      originalState = entry.state;
    wake(entry);
    assert.deepEqual(
      memory
        .update({
          regionId: region.id,
          bosses: encounters.bosses,
          active: true,
        })
        .map((record) => record.id),
      [entry.id],
    );
    encounters.reset(region.bossKinds, region.bossHomes, region.bossInstances);
    assert.notEqual(entry.state, originalState);
    assert.deepEqual(
      memory.update({
        regionId: region.id,
        bosses: encounters.bosses,
        active: false,
      }),
      [],
    );
    counts.push({ region: region.id, enabled: enabled.length });
  }
  t.diagnostic(JSON.stringify(counts));
});
