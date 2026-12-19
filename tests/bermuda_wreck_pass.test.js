import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createCalderaSwimmer } from "../src/bermuda_caldera_swimmer.js";
import { createBermudaTitanColossus } from "../src/bermuda_titan_colossus.js";
import { createWreckSwim } from "../src/bermuda_wreck_swim.js";
import { createBermudaWreckPass } from "../src/bermuda_wreck_pass.js";
import {
  BERMUDA_WRECK_PASS,
  bermudaWreckPassClear,
  canTriggerBermudaWreckPass,
  planBermudaWreckPass,
  sampleBermudaWreckPass,
} from "../src/bermuda_wreck_pass_rules.js";
import { BERMUDA_WRECK } from "../src/bermuda_sites.js";
import { bermudaSeabedHeight } from "../src/bermuda_terrain.js";
import { createCreature } from "../src/creatures.js";
import { createPlayer, tickVitals } from "../src/simulation.js";
import { characterMovement } from "../src/character_rules.js";
import { stepSteering } from "../src/steering_rules.js";

const north = new THREE.Vector3(0, 0, -1),
  player = new THREE.Vector3(-65, -300, -350),
  camera = new THREE.Vector3(-65, -294.42, -334.7),
  axis = new THREE.Vector3(0, 0, -1);
const frame = (extra = {}) => ({
  active: true,
  forward: north,
  cameraPosition: camera,
  playerLength: 6,
  playerSpeed: 12,
  highQuality: true,
  reducedMotion: false,
  ...extra,
});
const createPlan = (position = player, forward = north) =>
  planBermudaWreckPass(position, {
    forward,
    cameraPosition: new THREE.Vector3()
      .copy(position)
      .addScaledVector(forward, -15.3)
      .add(new THREE.Vector3(0, 5.58, 0)),
    heightAt: bermudaSeabedHeight,
  });

test("the event waits for an actual upper-water approach", () => {
  const before = player.clone().add(new THREE.Vector3(0, 0, 1));
  assert.equal(canTriggerBermudaWreckPass(player, before, north), true);
  assert.equal(canTriggerBermudaWreckPass(player, player, north), false);
  assert.equal(
    canTriggerBermudaWreckPass(player, before, north.clone().negate()),
    false,
  );
  assert.equal(
    canTriggerBermudaWreckPass(
      new THREE.Vector3(-65, -440, -350),
      before,
      north,
    ),
    false,
  );
  assert.equal(
    canTriggerBermudaWreckPass(
      new THREE.Vector3(-65, -300, -250),
      before,
      north,
    ),
    false,
  );
  assert.equal(canTriggerBermudaWreckPass(player, before), false);
});

test("four approach directions have safe front-facing tracks without a heading cusp", () => {
  for (const [x, z, fx, fz] of [
    [-65, -350, 0, -1],
    [250, -650, -1, 0],
    [-380, -650, 1, 0],
    [-65, -950, 0, 1],
  ]) {
    const p = new THREE.Vector3(x, -300, z),
      forward = new THREE.Vector3(fx, 0, fz),
      plan = createPlan(p, forward);
    assert.ok(plan, `safe route from ${x},${z}`);
    assert.equal(bermudaWreckPassClear(plan, bermudaSeabedHeight), true);
    assert.ok(
      new THREE.Vector3(...plan.points[0]).sub(p).normalize().dot(forward) >
        0.48,
    );
    let previous;
    for (let i = 0; i <= 240; i++) {
      const sample = sampleBermudaWreckPass(plan, i / 240),
        direction = new THREE.Vector3(...sample.direction);
      assert.ok(Math.abs(direction.length() - 1) < 1e-12);
      if (previous)
        assert.ok(
          direction.dot(previous) > 0.995,
          "no heading reversal or cusp",
        );
      previous = direction;
    }
  }
  assert.equal(
    bermudaWreckPassClear(createPlan(), () => -100),
    false,
  );
  assert.equal(planBermudaWreckPass(player, { forward: north }), null);
});

test("the actual 260 m Caldera skin swims and clears terrain and every liner funnel", () => {
  const model = createCalderaSwimmer(BERMUDA_WRECK_PASS.length),
    swim = createWreckSwim(model),
    plan = createPlan(),
    { mesh, bones } = model.userData.hfRig,
    v = new THREE.Vector3(),
    direction = new THREE.Vector3(),
    bounds = new THREE.Box3(),
    positions = mesh.geometry.getAttribute("position");
  assert.equal(mesh.isSkinnedMesh, true);
  assert.equal(bones.length, 13);
  assert.ok(positions.count >= 11000 && positions.count <= 18612);
  assert.ok(mesh.geometry.getAttribute("uv"));
  const triangles = mesh.geometry.index.count / 3;
  assert.ok(triangles >= 23000 && triangles <= 36244);
  const motion = [];
  let tailTip = 0;
  for (let i = 1; i < positions.count; i++)
    if (positions.getZ(i) > positions.getZ(tailTip)) tailTip = i;
  let checked = 0;
  for (let i = 0; i <= 60; i++) {
    const sample = sampleBermudaWreckPass(plan, i / 60);
    model.position.fromArray(sample.position);
    direction.fromArray(sample.direction);
    model.quaternion.setFromUnitVectors(axis, direction);
    swim.pose(i * 0.8, Math.sin(i * 0.4));
    model.updateMatrixWorld(true);
    mesh.skeleton.update();
    model.userData.mouthAnchors[0].getWorldPosition(v).sub(model.position);
    assert.ok(
      v.dot(direction) > 104,
      "the actual mouth leads the world-space movement",
    );
    motion.push(mesh.getVertexPosition(tailTip, new THREE.Vector3()));
    for (let vertex = 0; vertex < positions.count; vertex++) {
      mesh.getVertexPosition(vertex, v).applyMatrix4(mesh.matrixWorld);
      assert.ok(
        v.y - bermudaSeabedHeight(v.x, v.z) > 18,
        `floor at ${v.toArray()}`,
      );
      if (
        Math.abs(v.x - BERMUDA_WRECK.center[0]) <
          BERMUDA_WRECK.width / 2 + 18 &&
        Math.abs(v.z - BERMUDA_WRECK.center[2]) < BERMUDA_WRECK.length / 2 + 35
      )
        assert.ok(v.y > -263, "full skin stays above the -281 m funnel top");
      checked++;
    }
    if (i === 0) bounds.setFromObject(model, true);
  }
  assert.ok(checked > 150000);
  assert.ok(
    bounds.getSize(v).length() > 270,
    "a giant, not a marker or billboard",
  );
  assert.ok(
    new THREE.Box3().setFromPoints(motion).getSize(v).length() > 0.002,
    "actual skinned vertex deformation",
  );
  model.userData.disposeLocalMotion();
});

function fakeModel() {
  const model = new THREE.Group();
  model.userData.prepareMaterials = async () => true;
  model.userData.animate = () => {};
  model.userData.disposeLocalMotion = () => {};
  return model;
}

async function start(extra = {}) {
  const parent = new THREE.Group(),
    pass = createBermudaWreckPass(parent, {
      heightAt: bermudaSeabedHeight,
      createModel: fakeModel,
      ...extra,
    });
  await pass.prepare();
  pass.update(
    1 / 60,
    100,
    player.clone().add(new THREE.Vector3(0, 0, 1)),
    frame(),
  );
  pass.update(1 / 60, 100.02, player, frame());
  assert.equal(pass.state.stage, "passing");
  return { parent, pass };
}

test("active-only phase, once-per-run, pause/reset and idempotent disposal", async () => {
  let starts = 0;
  const { parent, pass } = await start({ onStart: () => starts++ });
  const pose = pass.model.position.clone(),
    age = pass.state.age;
  for (let i = 0; i < 30; i++)
    pass.update(1 / 60, 5000 + i, player, frame({ active: false }));
  assert.equal(pass.state.age, age);
  assert.deepEqual(pass.model.position, pose);
  assert.equal(pass.focus.weight, 0);
  pass.update(
    1 / 60,
    8000,
    player,
    frame({ reducedMotion: true, highQuality: false }),
  );
  assert.equal(pass.focus.weight, 0);
  const validAge = pass.state.age;
  pass.update(1 / 60, 9000, new THREE.Vector3(NaN, 0, 0), frame());
  assert.equal(pass.state.age, validAge);
  for (let i = 0; i < 3200; i++) pass.update(1 / 60, i / 60, player, frame());
  assert.equal(pass.state.stage, "complete");
  assert.equal(pass.root.visible, false);
  for (let i = 0; i < 100; i++) pass.update(0.1, i, player, frame());
  assert.equal(starts, 1);
  pass.reset();
  assert.equal(pass.state.started, false);
  assert.equal(pass.root.visible, false);
  pass.update(
    1 / 60,
    0,
    player.clone().add(new THREE.Vector3(0, 0, 1)),
    frame(),
  );
  pass.update(1 / 60, 0.02, player, frame());
  assert.equal(starts, 2);
  pass.dispose();
  pass.dispose();
  pass.reset();
  pass.update(0.1, 10, player, frame());
  assert.equal(pass.state.stage, "disposed");
  assert.equal(parent.children.length, 0);
  assert.equal(await pass.prepare(), false);
});

test("a failed shared skin preparation retains the only event and retries on active time", async () => {
  let ready = false,
    attempts = 0;
  const pass = createBermudaWreckPass(new THREE.Group(), {
    heightAt: bermudaSeabedHeight,
    createModel: () => {
      const model = fakeModel();
      model.userData.prepareMaterials = async () => {
        attempts++;
        return ready;
      };
      return model;
    },
  });
  assert.equal(await pass.prepare(), false);
  assert.equal(pass.state.prepared, false);
  for (let i = 0; i < 48; i++) pass.update(0.1, i / 10, player, frame());
  assert.equal(attempts, 1);
  for (let i = 0; i < 600; i++)
    pass.update(0.1, i / 10, player, frame({ active: false }));
  assert.equal(attempts, 1);
  assert.equal(pass.state.started, false);
  assert.equal(pass.root.visible, false);
  ready = true;
  for (let i = 0; i < 4; i++) pass.update(0.1, 100 + i / 10, player, frame());
  assert.equal(await pass.prepare(), true);
  assert.equal(attempts, 2);
  pass.update(
    1 / 60,
    101,
    player.clone().add(new THREE.Vector3(0, 0, 1)),
    frame(),
  );
  pass.update(1 / 60, 101.02, player, frame());
  assert.equal(pass.state.stage, "passing");
  pass.dispose();
});

test("cruise speed and fast motion pointed away do not escalate the ordinary pass", async () => {
  const fixtures = await Promise.all([start(), start(), start()]);
  const away = north.clone().negate();
  for (let i = 0; i < 600; i++) {
    fixtures[0].pass.update(1 / 60, i / 60, player, frame({ playerSpeed: 0 }));
    fixtures[1].pass.update(1 / 60, i / 60, player, frame({ playerSpeed: 12 }));
    fixtures[2].pass.update(
      1 / 60,
      i / 60,
      player,
      frame({ playerSpeed: 41.6, forward: away }),
    );
  }
  assert.equal(fixtures[0].pass.state.age, fixtures[1].pass.state.age);
  assert.equal(fixtures[0].pass.state.age, fixtures[2].pass.state.age);
  for (const f of fixtures) f.pass.dispose();
});

test("finite stamina sprint and conservative exact-target pursuit stay outside the entire body envelope", async () => {
  for (const type of ["finite", "infinite", "jet"]) {
    const { pass } = await start(),
      p = player.clone(),
      forward = north.clone(),
      cameraPosition = camera.clone(),
      q = new THREE.Vector3(),
      heading = new THREE.Vector3(),
      vital = createPlayer("orca", 29.9);
    let speed = 12,
      minimum = Infinity,
      jet = 0,
      used = false;
    for (let i = 0; i < 3200 && pass.state.stage !== "complete"; i++) {
      if (type === "jet" && !used && pass.state.phase > 0.25) {
        used = true;
        jet = 90;
      }
      const boosting = tickVitals(vital, 1 / 60, {
          boosting: true,
          depth: 300,
        }).boosting,
        target =
          type === "finite"
            ? boosting
              ? characterMovement("orca", true).sprintSpeed
              : 12
            : type === "infinite"
              ? 41.6
              : jet-- > 0
                ? 72
                : 32;
      speed = THREE.MathUtils.damp(speed, target, 3, 1 / 60);
      heading.copy(axis).applyQuaternion(pass.model.quaternion);
      q.copy(p).sub(pass.model.position);
      const along = THREE.MathUtils.clamp(q.dot(heading), -134, 134);
      q.copy(pass.model.position).addScaledVector(heading, along);
      forward.copy(q).sub(p).normalize();
      p.addScaledVector(forward, speed / 60);
      cameraPosition.copy(p).add(new THREE.Vector3(0, 5.58, 15.3));
      pass.update(
        1 / 60,
        i / 60,
        p,
        frame({
          forward,
          cameraPosition,
          playerLength: 30,
          playerSpeed: speed,
        }),
      );
      heading.copy(axis).applyQuaternion(pass.model.quaternion);
      q.copy(p).sub(pass.model.position);
      const after = THREE.MathUtils.clamp(q.dot(heading), -134, 134);
      q.copy(pass.model.position).addScaledVector(heading, after);
      minimum = Math.min(minimum, q.distanceTo(p));
    }
    assert.equal(pass.state.stage, "complete");
    assert.ok(
      minimum > BERMUDA_WRECK_PASS.halfWidth + 15,
      `${type}: full-body clearance ${minimum}`,
    );
    pass.dispose();
  }
});

test("close-player evasion has finite displacement and preserves the checked XZ corridor", async () => {
  const { pass } = await start(),
    plan = createPlan(),
    p = new THREE.Vector3(),
    previous = pass.model.position.clone();
  let maxStep = 0;
  for (let i = 0; i < 480; i++) {
    p.copy(pass.model.position).add(new THREE.Vector3(0, -10, 30));
    pass.update(1 / 60, i / 60, p, frame({ playerLength: 30 }));
    const sample = sampleBermudaWreckPass(plan, pass.state.phase);
    assert.ok(Math.abs(pass.model.position.x - sample.position[0]) < 1e-8);
    assert.ok(Math.abs(pass.model.position.z - sample.position[2]) < 1e-8);
    assert.ok(pass.model.position.y >= sample.position[1]);
    assert.ok(
      pass.model.position.y + BERMUDA_WRECK_PASS.halfHeight <= -16 + 1e-9,
    );
    maxStep = Math.max(maxStep, pass.model.position.distanceTo(previous));
    previous.copy(pass.model.position);
  }
  assert.ok(maxStep < 1.6, `no sudden whole-body displacement: ${maxStep}`);
  pass.dispose();
});

test("disposal releases the visitor once and leaves the Hawaiian lord intact", async () => {
  const parent = new THREE.Group(),
    pass = createBermudaWreckPass(parent, { heightAt: bermudaSeabedHeight }),
    peer = createCreature("leviathan", 80, 3),
    own = pass.model.userData.hfRig.mesh,
    other = peer.userData.hfRig.mesh;
  assert.notStrictEqual(own.geometry, other.geometry);
  assert.notStrictEqual(own.material, other.material);
  assert.notStrictEqual(own.skeleton, other.skeleton);
  let geometries = 0,
    materials = 0,
    skeletons = 0;
  const geometryListener = () => geometries++,
    materialListener = () => materials++,
    dispose = own.skeleton.dispose.bind(own.skeleton);
  own.geometry.addEventListener("dispose", geometryListener);
  own.material[7].addEventListener("dispose", materialListener);
  own.skeleton.dispose = () => {
    skeletons++;
    dispose();
  };
  const preparation = pass.prepare();
  pass.dispose();
  pass.dispose();
  assert.equal(await preparation, false);
  assert.equal(skeletons, 1);
  assert.equal(geometries, 1);
  assert.equal(materials, 1);
  peer.userData.animate(1, 1);
  peer.updateMatrixWorld(true);
  other.skeleton.update();
  assert.equal(new THREE.Box3().setFromObject(peer, true).isEmpty(), false);
  own.geometry.removeEventListener("dispose", geometryListener);
  own.material[7].removeEventListener("dispose", materialListener);
  peer.userData.disposeLocalMotion();
});

test("one audio lead, continuous reveal, steady cruise and a single departure", async () => {
  for (const [y, z, speed, length] of [
    [-300, -345, 5, 6],
    [-220, -320, 12, 3],
    [-220, -320, 12, 6],
    [-220, -320, 12, 30],
  ]) {
    let starts = 0;
    const pass = createBermudaWreckPass(new THREE.Group(), {
        createModel: fakeModel,
        heightAt: bermudaSeabedHeight,
        onStart: () => starts++,
      }),
      p = new THREE.Vector3(-65, y, z),
      cam = p.clone().add(new THREE.Vector3(0, 5.58, 15.3)),
      dt = 1 / 60,
      options = frame({
        playerLength: length,
        playerSpeed: speed,
        cameraPosition: cam,
      });
    await pass.prepare();
    pass.update(dt, 0, p.clone().addScaledVector(north, -speed * dt), options);
    let prev = 0,
      level,
      exited = 0;
    for (let i = 1; i <= 2100; i++) {
      pass.update(dt, i * dt, p, options);
      cam.addScaledVector(north, speed * dt);
      pass.guardCamera(cam);
      p.addScaledVector(north, speed * dt);
      const { visibility, age, stage } = pass.state;
      if (i === 1) {
        level = pass.model.position.y;
        assert.ok(Math.abs(pass.model.position.z - z) <= 170);
      }
      assert.ok(Math.abs(pass.model.position.y - level) < 1e-8);
      assert.equal(pass.root.visible, visibility > 0);
      if (i <= 30) assert.equal(visibility, 0);
      if (i <= 180) assert.ok(visibility >= prev);
      if (i >= 181 && i <= 1094) assert.equal(visibility, 1);
      if (i >= 1095) assert.ok(visibility <= prev);
      if (stage !== "complete") assert.ok(Math.abs(age - i * dt) < 1e-8);
      if (stage === "departing" && !exited) exited = age;
      prev = visibility;
    }
    assert.equal(starts, 1);
    assert.ok(exited >= 18.24 && exited < 18.26);
    assert.equal(pass.state.stage, "complete");
    assert.equal(pass.state.visibility, 0);
    pass.dispose();
  }
});

test("swept player and resolved camera guards catch jumps with both endpoints clear", async () => {
  for (const subject of ["player", "camera"]) {
    const { pass } = await start();
    for (let i = 0; i < 240; i++) pass.update(1 / 60, i / 60, player, frame());
    assert.equal(pass.state.visibility, 1);
    const from = subject === "player" ? player : camera;
    const point = pass.model.position.clone().multiplyScalar(2).sub(from);
    assert.ok(Math.abs(point.y - pass.model.position.y) > 60);
    if (subject === "player") pass.update(1 / 60, 4, point, frame());
    else pass.guardCamera(point);
    assert.equal(pass.root.visible, false);
    assert.equal(pass.state.visibility, 0);
    assert.equal(pass.focus.weight, 0);
    assert.equal(pass.state.stage, "complete");
    pass.update(1 / 60, 4.1, player, frame());
    assert.equal(pass.state.stage, "complete");
    pass.dispose();
    pass.guardCamera(point);
    assert.equal(pass.state.stage, "disposed");
  }
});

test("predicted pursuit fades before contact and does not reverse after a turn or pause", async () => {
  for (const subject of ["player", "camera"]) {
    const { pass } = await start();
    for (let i = 0; i < 240; i++) pass.update(1 / 60, i / 60, player, frame());
    const p = player.clone(),
      cam = camera.clone(),
      moving = subject === "camera" ? cam : p,
      dir = pass.model.position.clone().sub(moving).normalize(),
      options = frame({ cameraPosition: cam });
    let faded = 0,
      prior = 1;
    for (let i = 0; i < 360 && pass.state.stage !== "complete"; i++) {
      if (subject === "player") moving.addScaledVector(dir, 1.2);
      pass.update(1 / 60, 4 + i / 60, p, options);
      if (subject === "camera") moving.addScaledVector(dir, 1.2);
      pass.guardCamera(cam);
      const alpha = pass.state.visibility;
      if (alpha < 1 && alpha > 0) {
        faded++;
        if (faded === 8) {
          dir.negate();
          pass.update(0.1, 100, p, frame({ active: false }));
          pass.guardCamera(pass.model.position);
          assert.equal(pass.state.visibility, alpha);
        }
      }
      assert.ok(alpha <= prior);
      prior = alpha;
    }
    assert.ok(faded > 40);
    assert.equal(pass.state.stage, "complete");
    pass.reset();
    assert.equal(pass.state.visibility, 0);
    assert.equal(pass.state.started, false);
    pass.dispose();
  }
});

test("a 30 m sprinter passes below the retreating giant even when pitching up", async () => {
  for (const fps of [30, 60]) {
    const pass = createBermudaWreckPass(new THREE.Group(), {
      heightAt: bermudaSeabedHeight,
      createModel: fakeModel,
    });
    await pass.prepare();
    for (const turnUp of [true, false]) {
      pass.reset();
      const dt = 1 / fps,
        p = new THREE.Vector3(-65, -206, -980),
        forward = new THREE.Vector3(0, 0, 1),
        offset = new THREE.Vector3(0, 10.62, 29.7),
        cameraPosition = p.clone().add(new THREE.Vector3(0, 10.62, -33.2)),
        rotation = new THREE.Euler(0, Math.PI, 0, "YXZ"),
        options = frame({ playerLength: 30, cameraPosition, forward }),
        movement = characterMovement("orca", true);
      pass.update(dt, 0, p.clone().addScaledVector(forward, -12 * dt), options);
      pass.update(dt, dt, p, options);
      let pitch = 0,
        prior = 0,
        peak = 0,
        falling = false;
      for (let i = 0; i < 5 * fps; i++) {
        const up = turnUp && i >= 2.5 * fps && i < 2.7 * fps;
        pitch = stepSteering(
          { pitch, yaw: Math.PI },
          { x: 0, y: up ? 1 : 0 },
          movement,
          dt,
        ).pitch;
        rotation.x = pitch;
        forward.copy(axis).applyEuler(rotation);
        options.playerSpeed = THREE.MathUtils.damp(
          options.playerSpeed,
          movement.sprintSpeed,
          3,
          dt,
        );
        p.addScaledVector(forward, options.playerSpeed * dt);
        pass.update(dt, i * dt, p, options);
        rotation.x = pitch * 0.35;
        cameraPosition.lerp(
          offset.clone().applyEuler(rotation).add(p),
          1 - Math.exp(-3.5 * dt),
        );
        pass.guardCamera(cameraPosition);
        const alpha = pass.state.visibility;
        if (alpha < prior) falling = true;
        if (falling) assert.ok(alpha <= prior, "fade never reverses");
        assert.ok(prior - alpha < 5 / fps, "no sudden visibility loss");
        if (prior && !alpha) assert.ok(prior < 0.03, "faded before contact");
        peak = Math.max(peak, alpha);
        prior = alpha;
      }
      assert.ok(peak > 0.85, "a readable approach precedes the turn");
      assert.equal(pass.state.stage, "passing");
      assert.equal(pass.state.visibility, 1);
      assert.ok(pass.state.lift > 40 && pass.state.rate > 1);
      assert.ok(
        pass.model.position.y - p.y > BERMUDA_WRECK_PASS.halfHeight + 15,
      );
    }
    pass.dispose();
  }
});

test("the liner approach stays readable through a sprint and late climbs fade continuously", async () => {
  const pass = createBermudaWreckPass(new THREE.Group(), {
    heightAt: bermudaSeabedHeight,
    createModel: fakeModel,
  });
  await pass.prepare();
  for (const fps of [30, 60])
    for (const startAt of [3, 6, 7]) {
      pass.reset();
      assert.equal(pass.state.rate, 1);
      assert.equal(pass.state.lift, 0);
      const dt = 1 / fps,
        p = new THREE.Vector3(-65, -239, -319.5),
        forward = north.clone(),
        cameraPosition = p.clone().add(new THREE.Vector3(0, 5.58, 15.3)),
        options = frame({ forward, cameraPosition }),
        movement = characterMovement("orca", true),
        goal = startAt === 3 ? 0.45 : 0.68;
      let prior = 0,
        pitch = 0,
        speed = 12,
        risen = false;
      pass.update(dt, 0, p, options);
      for (let i = 0; i < fps * 22; i++) {
        const time = i / fps,
          boost = time >= startAt;
        speed = THREE.MathUtils.damp(
          speed,
          boost ? movement.sprintSpeed : movement.cruiseSpeed,
          3,
          dt,
        );
        pitch = stepSteering(
          { pitch, yaw: 0 },
          {
            x: 0,
            y: boost
              ? Math.min(1, (goal - pitch) / (movement.pitchRate * dt))
              : 0,
          },
          movement,
          dt,
        ).pitch;
        forward.set(0, Math.sin(pitch), -Math.cos(pitch));
        p.addScaledVector(forward, speed * dt);
        pass.update(dt, time, p, options);
        cameraPosition.lerp(
          new THREE.Vector3(0, 5.58, 15.3)
            .applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch * 0.35)
            .add(p),
          1 - Math.exp(-3.5 * dt),
        );
        pass.guardCamera(cameraPosition);
        const { visibility, lift, stage } = pass.state;
        if (time < startAt) assert.equal(lift, 0);
        if (lift > 10) risen = true;
        if (time >= 3.1 && time < startAt + 0.5) assert.equal(visibility, 1);
        if (startAt === 3 && time >= 4 && time < 6.5)
          assert.equal(visibility, 1);
        assert.ok(prior - visibility < 5 / fps);
        if (stage === "complete") {
          assert.ok(prior < 0.03);
          break;
        }
        prior = visibility;
      }
      assert.ok(risen);
      assert.equal(pass.state.stage, "complete");
    }
  pass.dispose();
});

test("reduced motion keeps an unaided portrait view of the approach", () => {
  const p = new THREE.Vector3(-65, -239, -320);
  const plan = planBermudaWreckPass(p, {
    forward: north,
    cameraPosition: new THREE.Vector3(-65, -233, -302),
    heightAt: bermudaSeabedHeight,
    playerLength: 6,
    reducedMotion: true,
  });
  assert.ok(plan && bermudaWreckPassClear(plan, bermudaSeabedHeight));
  assert.ok(p.z - plan.points[0][2] >= 280);
  assert.ok(plan.points[0][1] - p.y > BERMUDA_WRECK_PASS.halfHeight + 6);
});

test("both three-joint flippers deform on the actual visitor without rebinding the Hawaiian lord", async () => {
  const model = createCalderaSwimmer(260);
  const peer = createCreature("leviathan", 80, 3);
  const { mesh, chains, bones } = model.userData.hfRig;
  const shared = peer.userData.hfRig.mesh.geometry;
  const originalWeights = shared.attributes.skinWeight.array.slice();
  assert.notEqual(mesh.geometry, shared);
  model.userData.prepareMaterials = async () => true;
  const { pass } = await start({ createModel: () => model });
  const own = mesh.geometry;
  assert.notEqual(own, shared);
  const { position, skinIndex, skinWeight } = own.attributes;
  const fins = chains.filter((c) => c.type === "fin");
  assert.deepEqual(fins.map((f) => f.side).sort(), [-1, 1]);
  const probes = fins.flatMap(({ ids, side }) => {
    assert.equal(ids.length, 3);
    return ids.map((joint, index) => {
      // 在肩、腕和鳍尖分别取受该关节主导的真实网格点，在躯干坐标中测量划水。
      let point = -1,
        reach = 0;
      for (let i = 0; i < position.count; i++) {
        const x = side * position.getX(i);
        if (x <= reach) continue;
        for (let component = 0; component < 4; component++) {
          if (
            skinIndex.getComponent(i, component) === joint &&
            skinWeight.getComponent(i, component) > (index === 2 ? 0.95 : 0.5)
          ) {
            point = i;
            reach = x;
            break;
          }
        }
      }
      assert.ok(point >= 0, "joint " + joint + " has no driven fin surface");
      return { point, index, bounds: new THREE.Box3() };
    });
  });
  for (let i = 0; i < position.count; i++) {
    const total =
      skinWeight.getX(i) +
      skinWeight.getY(i) +
      skinWeight.getZ(i) +
      skinWeight.getW(i);
    assert.ok(Math.abs(total - 1) < 1e-5);
  }
  const v = new THREE.Vector3(),
    local = new THREE.Matrix4();
  for (let i = 0; i < 360; i++) {
    pass.update(1 / 60, 100 + i / 60, player, frame());
    if (i % 6) continue;
    mesh.skeleton.update();
    local.copy(bones[0].matrixWorld).invert().multiply(mesh.matrixWorld);
    for (const { point, bounds } of probes)
      bounds.expandByPoint(
        mesh.getVertexPosition(point, v).applyMatrix4(local),
      );
  }
  for (const { bounds, index } of probes)
    assert.ok(
      bounds.getSize(v).y * 260 > [3, 9, 15][index],
      "stroke relative to torso",
    );
  const pose = bones.map((b) => b.quaternion.toArray());
  pass.update(1 / 60, 9000, player, frame({ active: false }));
  assert.deepEqual(
    bones.map((b) => b.quaternion.toArray()),
    pose,
  );
  pass.reset();
  assert.ok(await pass.prepare());
  assert.equal(mesh.geometry, own);
  let releases = 0;
  own.addEventListener("dispose", () => releases++);
  pass.dispose();
  pass.dispose();
  assert.equal(releases, 1);
  assert.notEqual(mesh.geometry, shared);
  assert.deepEqual(shared.attributes.skinWeight.array, originalWeights);
  peer.userData.disposeLocalMotion();
});

test("the swimmer stays within the camera guard on full left and right banks", () => {
  const r = BERMUDA_WRECK_PASS,
    model = createCalderaSwimmer(r.length);
  const swim = createWreckSwim(model),
    { mesh } = model.userData.hfRig;
  const v = new THREE.Vector3(),
    bounds = new THREE.Box3();
  for (const bank of [-1, 0, 1])
    for (let i = 0; i <= r.duration * 2; i++) {
      swim.pose(i * 0.5, bank);
      model.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (let k = 0; k < mesh.geometry.attributes.position.count; k++)
        bounds.expandByPoint(
          mesh.getVertexPosition(k, v).multiplyScalar(r.length),
        );
    }
  const half = new THREE.Vector3(r.halfWidth, r.halfHeight, r.halfLength);
  assert.ok(
    new THREE.Box3(half.clone().negate(), half).containsBox(bounds),
    "posed range " + bounds.min.toArray() + " to " + bounds.max.toArray(),
  );
  model.userData.disposeLocalMotion();
});

test("both Caldera poses use the same head and body scans with independent rigs", async () => {
  const cave = createBermudaTitanColossus(new THREE.Group());
  const texture = new THREE.Texture();
  let releases = 0;
  texture.addEventListener("dispose", () => releases++);
  cave.near.material[8].map = texture;
  const owner = { near: cave.near, prepare: async () => true };
  const model = createCalderaSwimmer(260, owner);
  const { mesh } = model.userData.hfRig;
  assert.ok(await model.userData.prepareMaterials());
  assert.notEqual(mesh.skeleton, cave.skeleton);
  assert.notEqual(mesh.material[8], cave.near.material[8]);
  assert.equal(mesh.material[8].map, texture);
  const [a, b] = [cave.near.geometry, mesh.geometry];
  assert.ok(
    a.groups.some((g) => g.materialIndex === 9 && g.count > 0),
    "guarding paws",
  );
  assert.deepEqual(
    b.groups.map((g) => g.materialIndex),
    [7, 8, 3, 6, 1],
  );
  function values(geometry, index, name) {
    const attr = geometry.attributes[name];
    const result = [];
    for (const group of geometry.groups) {
      if (group.materialIndex !== index) continue;
      for (let i = group.start; i < group.start + group.count; i++) {
        const id = geometry.index.getX(i);
        result.push(attr.getX(id), attr.getY(id), attr.getZ(id));
      }
    }
    return result;
  }
  for (const [geometry, slot, name] of [
    [a, 8, "titanScan"],
    [a, 1, "color"],
    [cave.far.geometry, 7, "titanScan"],
    [cave.far.geometry, 7, "titanAnatomy"],
  ]) {
    const source = values(geometry, slot, name);
    assert.ok(source.length > 20000);
    assert.deepEqual(values(b, slot, name), source);
  }
  const rest = cave.skeleton.bones.map((b) => b.quaternion.toArray());
  createWreckSwim(model).pose(1.8, 1);
  assert.deepEqual(
    cave.skeleton.bones.map((b) => b.quaternion.toArray()),
    rest,
  );
  model.userData.disposeLocalMotion();
  assert.equal(releases, 0);
  assert.equal(cave.near.material[8].map, texture);
  const late = createCalderaSwimmer(260, owner);
  const pending = late.userData.prepareMaterials();
  late.userData.disposeLocalMotion();
  assert.equal(await pending, false);
  assert.equal(late.userData.hfRig.mesh.material[8].map, null);
  cave.dispose();
  texture.dispose();
});

test("the swimmer keeps both long flippers spread through full left and right banks", () => {
  const model = createCalderaSwimmer(260);
  const { mesh, chains } = model.userData.hfRig;
  const { geometry } = mesh;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const body = geometry.groups.find((g) => g.materialIndex === 7);
  const motion = createWreckSwim(model);
  for (const { ids, side } of chains.filter((c) => c.type === "fin")) {
    let outer = -1;
    for (let k = body.start; k < body.start + body.count; k++) {
      const i = geometry.index.getX(k);
      if (position.getX(i) * side <= 0) continue;
      if (outer === -1 || position.getX(i) * side > position.getX(outer) * side)
        outer = i;
    }
    assert.ok(outer >= 0);
    assert.equal(skinIndex.getW(outer), ids[2]);
    assert.ok(skinWeight.getW(outer) > 0.95);
    const stroke = new THREE.Box3(),
      v = new THREE.Vector3();
    for (const bank of [-1, 0, 1])
      for (let i = 0; i <= BERMUDA_WRECK_PASS.duration * 30; i++) {
        motion.pose(i / 30, bank);
        model.updateMatrixWorld(true);
        mesh.skeleton.update();
        mesh.getVertexPosition(outer, v);
        assert.ok(
          side * v.x > 0.15 && v.z > -0.31,
          "flippers stay outboard, clear of chin at " + v.toArray(),
        );
        stroke.expandByPoint(v);
      }
    assert.ok(stroke.getSize(v).y * 260 > 15);
  }
  model.userData.disposeLocalMotion();
});
