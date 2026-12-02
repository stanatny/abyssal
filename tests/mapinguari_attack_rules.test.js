import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { AMAZON_LORDS } from "../src/amazon_lords.js";
import {
  BANK_ECHO_TIME,
  POD_IMPACT,
  floodAttackContact,
  podBloomRadius,
  floodPodPosition,
} from "../src/mapinguari_attack_rules.js";

const species = AMAZON_LORDS.find((s) => s.kind === "mapinguari");
const o = new THREE.Vector3(0, 0, 0);
const z = new THREE.Vector3(0, 0, 1);
const clear = () => false;
const entry = (habitat) => ({
  state: { species, habitat },
  attackOrigin: o.clone(),
  lockTarget: new THREE.Vector3(0, 0, 80),
  roarHeading: z.clone(),
});
test("Bank double bellow crosses one place twice, with a safe interval; water has only one broad front", () => {
  const e = entry("bank"),
    p = new THREE.Vector3(0, 0, 80),
    when = 80 / species.bankRoar.speed;
  const hit = (t) => floodAttackContact(e, p, p, t - 0.01, t, 0, clear);
  assert.ok(hit(when));
  assert.ok(!hit(when + BANK_ECHO_TIME / 2));
  assert.ok(hit(when + BANK_ECHO_TIME));
  e.state.habitat = "water";
  const waterTime = 80 / species.roar.speed;
  assert.ok(hit(waterTime));
  assert.ok(!hit(waterTime + BANK_ECHO_TIME));
  p.x = 19;
  assert.ok(hit(waterTime));
  e.state.habitat = "bank";
  assert.ok(!hit(when));
});
test("Canopy blast arrives at the marked spot, expands through swimmers once, and respects cover in flight or at impact", () => {
  const e = entry("branch"),
    center = e.lockTarget,
    near = center.clone().addScaledVector(z, 15),
    away = center.clone().addScaledVector(z, 32);
  const check = (p, a, b, block = clear) =>
    floodAttackContact(e, p, p, a, b, 0, block);
  assert.ok(
    floodPodPosition(e, POD_IMPACT.flight, new THREE.Vector3()).distanceTo(
      center,
    ) < 1e-8,
  );
  assert.equal(podBloomRadius(POD_IMPACT.flight), 0);
  assert.ok(!check(center, 0, 0.7));
  assert.ok(check(center, 0.8, 0.85));
  assert.ok(!check(center, 1.2, 1.3));
  assert.ok(check(near, 1.15, 1.25));
  assert.ok(!check(away, 0.8, 1.6));
  assert.ok(!check(near, 1.15, 1.25, () => true));
  e.canopyPodBlocked = true;
  assert.ok(!check(near, 1.15, 1.25));
});
