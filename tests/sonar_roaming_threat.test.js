import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  detectSonarContacts,
  selectSonarContacts,
  SONAR_ABILITY,
} from "../src/sonar_rules.js";
import { buildSonarMarkerLayout } from "../src/sonar_marker_layout.js";
import {
  AMAZON_STALKER as C,
  createStalkerState,
} from "../src/amazon_stalker_rules.js";
import { createPlayer } from "../src/simulation.js";
import { AMAZON_SPECIES } from "../src/amazon_species.js";
const origin = { x: 0, y: -100, z: -500 },
  forward = { x: 0, y: 0, z: -1 };
function actor(extra = {}) {
  return {
    id: "ipupiara_roaming",
    species: C,
    state: createStalkerState(),
    enabled: true,
    prepared: true,
    alive: true,
    invulnerable: true,
    impactOnly: true,
    mesh: { position: { x: 0, y: -100, z: -600 } },
    ...extra,
  };
}
function scan(a, player = createPlayer()) {
  return detectSonarContacts({
    position: origin,
    forward,
    player,
    roamingThreats: a,
  });
}
test("real immortal-owner shape is admitted without fake boss health and never becomes food or size-eligible", () => {
  const a = actor(),
    before = JSON.stringify(a);
  for (const length of [3, 25, 30, 100])
    for (const frenzy of [0, 10]) {
      const player = createPlayer();
      player.length = length;
      player.buffs.frenzy = frenzy;
      const c = scan([a], player);
      assert.equal(c.length, 1);
      assert.equal(c[0].kind, "ipupiara");
      assert.equal(c[0].length, 60);
      assert.equal(c[0].eligible, false);
      assert.equal(c[0].dangerous, true);
      assert.equal(c[0].unkillable, true);
      assert.equal(c[0].priority, 4);
      assert.match(c[0].status, /不死/);
    }
  assert.equal(JSON.stringify(a), before);
  assert.equal("health" in a.state, false);
  assert.equal("species" in a.state, false);
});
test("roaming threat retains spherical260m centre boundary, live position, and ignores rendering/fog/LOS", () => {
  const a = actor();
  a.mesh.visible = false;
  a.mesh.position.z = origin.z - SONAR_ABILITY.range;
  const first = scan([a]);
  assert.equal(first.length, 1);
  assert.equal(first[0].distance, 260);
  const id = first[0].id;
  a.mesh.position.z -= 0.001;
  assert.equal(scan([a]).length, 0);
  a.mesh.position = { x: 0, y: origin.y + 260, z: origin.z };
  assert.equal(scan([a]).length, 1);
  a.mesh.position.y += 0.001;
  assert.equal(scan([a]).length, 0);
  a.mesh.position = { x: 20, y: -100, z: -480 };
  const moved = scan([a])[0];
  assert.equal(moved.id, id);
  assert.equal(moved.direction, "右后");
  for (const state of [
    { enabled: false },
    { prepared: false },
    { alive: false },
    { invulnerable: false },
    { impactOnly: false },
  ])
    assert.equal(scan([actor(state)]).length, 0);
});
test("front caption names invincibility and keeps a genuine immortal threat ahead of four busy groups", () => {
  const contact = scan([actor()])[0];
  assert.ok(contact);
  const camera = new T.PerspectiveCamera(60, 1.6, 0.1, 500);
  camera.position.set(0, -100, -500);
  camera.lookAt(0, -100, -600);
  camera.updateMatrixWorld();
  const contacts = [
    ...Array.from({ length: 5 }, (_, i) => ({
      ...contact,
      id: "lord-" + i,
      kind: "lord-" + i,
      unkillable: false,
      boss: true,
      eligible: true,
      priority: 3,
      position: { x: i * 0.1, y: -100, z: -550 },
      distance: 50,
    })),
    contact,
  ];
  assert.equal(selectSonarContacts(contacts)[0].unkillable, true);
  const layout = buildSonarMarkerLayout({
    contacts,
    camera,
    viewport: { width: 1440, height: 900 },
  });
  assert.ok(layout.labels.some((x) => x.unkillable));
  const label = layout.labels.find((x) => x.unkillable);
  assert.match(label.text, /无敌/);
  assert.doesNotMatch(label.text, /可战|可食|不可食/);
  assert.equal(layout.labels[0].unkillable, true);
});

test("adult sonar retains electric-eel danger while ordinary undersized hunters keep the existing size rule", () => {
  const player = createPlayer();
  player.length = 30;
  const eel = AMAZON_SPECIES.find((s) => s.kind === "electric_eel");
  assert.ok(eel);
  const common = { position: origin, forward, player };
  const scan = (species) =>
    detectSonarContacts({
      ...common,
      entities: [{ species, mesh: { position: { ...origin } } }],
    })[0];
  const electric = scan(eel),
    ordinary = scan({ ...eel, hunterAbility: undefined });
  assert.equal(electric.dangerous, true);
  assert.equal(electric.priority, 2);
  assert.equal(ordinary.dangerous, false);
  assert.equal(electric.eligible, ordinary.eligible);
});
