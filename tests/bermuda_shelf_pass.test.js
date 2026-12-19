import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { BERMUDA_TITAN_NAVIGATION } from "../src/bermuda_cave_config.js";
import {
  leavingShelf,
  planShelfPass,
  SHELF_PASS,
} from "../src/bermuda_shelf_pass.js";
import { bermudaSeabedHeight } from "../src/bermuda_terrain.js";
import { createBermudaWreckPass } from "../src/bermuda_wreck_pass.js";
import {
  bermudaWreckPassClear,
  sampleBermudaWreckPass,
  BERMUDA_WRECK_PASS,
} from "../src/bermuda_wreck_pass_rules.js";

const north = new THREE.Vector3(0, 0, -1);
const clear = (plan) => bermudaWreckPassClear(plan, bermudaSeabedHeight);

test("the shelf opens in outward motion, never on the protected side or on a return", () => {
  const p = new THREE.Vector3(0, -18, -121);
  const before = p.clone().setZ(-119);
  assert.ok(leavingShelf(p, before, north));
  assert.ok(
    leavingShelf(
      p.clone().setY(-85).setZ(-116),
      before.clone().setZ(-114),
      north,
    ),
  );
  assert.ok(!leavingShelf(before, before.clone().setZ(-118), north));
  assert.ok(!leavingShelf(p, p, north));
  assert.ok(!leavingShelf(p, before, north.clone().negate()));
  assert.ok(!leavingShelf(p, before, new THREE.Vector3(0, -1, 0)));
  assert.equal(
    planShelfPass(p, north, () => false),
    null,
  );
});

test("both shelf approaches turn smoothly onto the actual north gate bearing and descend clear of terrain", () => {
  const [gx, , gz] = BERMUDA_TITAN_NAVIGATION.route.at(-1);
  for (const x of [-245, -65, 0, 200]) {
    const plan = planShelfPass(new THREE.Vector3(x, -66, -121), north, clear);
    assert.ok(plan && clear(plan));
    const entry = sampleBermudaWreckPass(plan, 0);
    assert.ok(Math.abs(entry.direction[0]) > 0.9);
    const left = sampleBermudaWreckPass(plan, SHELF_PASS.turn - 0.0001);
    const right = sampleBermudaWreckPass(plan, SHELF_PASS.turn + 0.0001);
    assert.ok(
      new THREE.Vector3(...left.direction).dot(
        new THREE.Vector3(...right.direction),
      ) > 0.99999,
    );
    const {
      position: [px, , pz],
      direction: [dx, dy, dz],
    } = sampleBermudaWreckPass(plan, 1);
    assert.ok(dy < 0 && dz < 0 && pz > gz);
    assert.ok(Math.abs(dx * (gz - pz) - dz * (gx - px)) < 1e-6);
  }
});

test("sprint and jet pursuit keep the entire body out of reach until a single distant departure", async () => {
  const gate = BERMUDA_WRECK_PASS;
  for (const hz of [15, 60])
    for (const start of [0, 2.5, 5])
      for (const speed of [32, 41.6, 72]) {
        let calls = 0;
        const pass = createBermudaWreckPass(new THREE.Group(), {
          heightAt: bermudaSeabedHeight,
          createModel() {
            const m = new THREE.Group();
            m.userData.prepareMaterials = async () => true;
            return m;
          },
          onStart() {
            calls++;
          },
        });
        await pass.prepare();
        const dt = 1 / hz,
          p = new THREE.Vector3(-65, -68, -120),
          forward = north.clone(),
          cam = p.clone().add(new THREE.Vector3(0, 6, 16));
        const frame = {
          active: true,
          forward,
          playerLength: 30,
          cameraPosition: cam,
        };
        pass.update(dt, 0, p, frame);
        let closest = Infinity,
          full = false;
        for (let i = 0; i < hz * 25; i++) {
          const t = i * dt;
          if (i && t >= start)
            forward.copy(pass.model.position).sub(p).normalize();
          p.addScaledVector(
            forward,
            dt *
              (t < start ? 12 : speed === 72 && t > start + 1.5 ? 32 : speed),
          );
          pass.update(dt, t, p, frame);
          cam.copy(p).addScaledVector(forward, -16);
          cam.y += 6;
          pass.guardCamera(cam);
          const { phase, age, visibility, stage } = pass.state;
          assert.ok(pass.state.shelf);
          if (phase < SHELF_PASS.depart && age > 3) {
            assert.equal(visibility, 1);
            full = true;
          }
          if (stage === "complete") {
            assert.equal(phase, 1);
            break;
          }
          const local = p
            .clone()
            .sub(pass.model.position)
            .applyQuaternion(pass.model.quaternion.clone().invert());
          const edge = Math.max(
            Math.abs(local.x) - gate.halfWidth,
            Math.abs(local.y) - gate.halfHeight,
            Math.abs(local.z) - gate.halfLength,
          );
          assert.ok(edge > frame.playerLength / 2 + 3);
          closest = Math.min(closest, p.distanceTo(pass.model.position));
          if (i === hz * 2) {
            pass.update(dt, t, p, { ...frame, active: false });
            assert.equal(pass.state.age, age);
          }
        }
        assert.ok(full && pass.state.stage === "complete");
        assert.ok(pass.model.position.distanceTo(p) > closest + 90);
        assert.equal(calls, 1);
        pass.reset();
        assert.equal(pass.state.shelf, false);
        assert.equal(pass.state.rate, 1);
        pass.dispose();
      }
});
