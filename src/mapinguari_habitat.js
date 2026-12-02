import * as THREE from "three";
import { AMAZON_FLOOD_PERCH } from "./amazon_flood_perch.js";
import { openBossLandingRecovery } from "./boss_rules.js";

const path = ["water", "bank", "branch"];
const durations = [5.4, 2.3, 3.1];
const SWIM_PITCH = -0.43;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const heading = new THREE.Vector3();
const attitude = new THREE.Quaternion();
const pitchRotation = new THREE.Quaternion();
const target = new THREE.Vector3();
const localAim = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const bankSample = new THREE.Vector3();
const previousSample = new THREE.Vector3();

function bankPose(motion, heightAt, fraction, out) {
  out.lerpVectors(motion.from, motion.points[1], fraction);
  const floor = heightAt(out.x, out.z);
  const depth = AMAZON_FLOOD_PERCH.swim[1] - floor;
  const pitch = SWIM_PITCH * THREE.MathUtils.smoothstep(depth, 6, 28);
  const sole =
    motion.foot * (Math.cos(pitch) + 0.24 * Math.abs(Math.sin(pitch)));
  out.y = Math.max(motion.from.y, floor + sole);
  return pitch;
}

// Parameterize by distance up the actual bank so a steep patch cannot make the body pop upwards.
function measureBankClimb(motion, heightAt) {
  const distances = motion.climbDistances;
  bankPose(motion, heightAt, 0, previousSample);
  for (let i = 1; i < distances.length; i++) {
    bankPose(motion, heightAt, i / (distances.length - 1), bankSample);
    distances[i] = distances[i - 1] + bankSample.distanceTo(previousSample);
    previousSample.copy(bankSample);
  }
}
function climbFraction(motion, eased) {
  const distances = motion.climbDistances,
    end = distances.length - 1;
  const distance = eased * distances[end];
  let i = 1;
  while (i < end && distances[i] < distance) i++;
  const span = distances[i] - distances[i - 1];
  return (i - 1 + (span > 0 ? (distance - distances[i - 1]) / span : 0)) / end;
}

/** Stances share the actual waterline, bank surface and kapok saddle with the scene. */
export function resetMapinguariHabitat(entry, heightAt) {
  const perch = AMAZON_FLOOD_PERCH;
  const height = entry.state.species.length;
  const foot = entry.mesh.userData.groundSupport * height;
  const water = new THREE.Vector3(...perch.swim);
  water.y -= entry.state.species.waterlineOffset;
  const bank = new THREE.Vector3(...perch.bank);
  bank.y = heightAt(bank.x, bank.z) + foot;
  const branch = new THREE.Vector3(...perch.branch);
  branch.y += foot - 0.32;
  entry.habitatMotion = {
    points: [water, bank, branch],
    from: water.clone(),
    stage: 0,
    elapsed: 0,
    transit: false,
    landed: false,
    splash: 0,
    foot,
    climbDistances: new Float32Array(65),
    heading: new THREE.Vector3(-1, 0, 0),
  };
  entry.mesh.position.copy(water);
  entry.home.copy(water);
  entry.state.habitat = "water";
  entry.heading.copy(entry.habitatMotion.heading);
  entry.mesh.quaternion
    .setFromAxisAngle(UP, Math.PI / 2)
    .multiply(pitchRotation.setFromAxisAngle(RIGHT, SWIM_PITCH));
}

/** Only this authored path crosses water/land. Each attack finishes and each perch eventually clears even behind cover. */
export function stepMapinguariHabitat(
  entry,
  dt,
  player,
  inTerritory,
  heightAt,
) {
  const motion = entry.habitatMotion,
    state = entry.state,
    mesh = entry.mesh;
  motion.landed = false;
  if (!(dt > 0) || state.phase === "disoriented") return;
  motion.elapsed += dt;
  motion.splash = Math.max(0, motion.splash - dt);
  let stage = motion.stage;
  let event = null;
  const canDepart =
    state.phase !== "attack" &&
    state.phase !== "windup" &&
    state.phase !== "recover";
  if (!motion.transit && canDepart && motion.elapsed >= 6) {
    motion.transit = true;
    motion.elapsed = 0;
    motion.from.copy(mesh.position);
    if (stage === 0) measureBankClimb(motion, heightAt);
    else event = stage === 1 ? "shoreLeap" : "branchDive";
    state.habitat = "crossing";
  }
  let pitch = stage === 0 ? SWIM_PITCH : 0;
  if (motion.transit) {
    const next = (stage + 1) % path.length;
    const t = Math.min(1, motion.elapsed / durations[stage]);
    const eased = t * t * (3 - 2 * t);
    mesh.position.lerpVectors(motion.from, motion.points[next], eased);
    if (stage === 0) {
      pitch = bankPose(
        motion,
        heightAt,
        climbFraction(motion, eased),
        mesh.position,
      );
    } else if (stage === 1) {
      mesh.position.y += Math.sin(Math.PI * t) * 22;
      pitch = -Math.sin(Math.PI * t) * 0.22;
    } else {
      mesh.position.y += Math.sin(Math.PI * t) * 23;
      pitch = SWIM_PITCH * eased - Math.sin(Math.PI * t) * 0.36;
    }
    target.copy(motion.points[next]);
    if (t >= 1) {
      stage = motion.stage = next;
      state.habitat = path[stage];
      motion.transit = false;
      motion.elapsed = 0;
      if (stage === 2) event = "branchLand";
      if (stage === 0) {
        event = "splashdown";
        motion.landed = true;
        motion.splash = 2.2;
        if (inTerritory && !state.locked) openBossLandingRecovery(state);
      }
    }
  } else {
    target.copy(player);
    if (stage === 0) {
      // A short surface patrol remains accessible from the deep side of the shelf.
      mesh.position.copy(motion.points[0]);
      const stroke = motion.elapsed * 0.46;
      mesh.position.z += 9 * Math.sin(stroke);
      mesh.position.x -= 5 * (1 - Math.cos(stroke));
      mesh.position.y += 0.45 * Math.sin(stroke * 2);
      if (!inTerritory)
        target
          .copy(mesh.position)
          .addScaledVector(
            heading.set(-5 * Math.sin(stroke), 0, 9 * Math.cos(stroke)),
            4,
          );
    } else if (!inTerritory) target.copy(motion.points[0]);
    if (
      state.phase === "attack" ||
      (state.phase === "windup" &&
        state.timer >= state.phaseDuration - state.species.lockWindow)
    )
      target.copy(entry.lockTarget);
  }
  const branchLanding =
    motion.transit && stage === 1 && motion.elapsed / durations[1] > 0.48;
  if ((!motion.transit && stage === 2) || branchLanding)
    target
      .copy(mesh.position)
      .addScaledVector(
        heading.set(
          -Math.sin(AMAZON_FLOOD_PERCH.branchYaw),
          0,
          -Math.cos(AMAZON_FLOOD_PERCH.branchYaw),
        ),
        60,
      );
  heading.subVectors(target, mesh.position);
  heading.y = 0;
  if (heading.lengthSq() > 0.001) motion.heading.copy(heading).normalize();
  entry.heading.copy(motion.heading);
  attitude
    .setFromAxisAngle(UP, Math.atan2(-motion.heading.x, -motion.heading.z))
    .multiply(pitchRotation.setFromAxisAngle(RIGHT, pitch));
  mesh.quaternion.rotateTowards(attitude, dt * 2.5);
  const fixAim =
    state.phase === "attack" ||
    (state.phase === "windup" &&
      state.timer >= state.phaseDuration - state.species.lockWindow);
  localAim
    .copy(fixAim ? entry.lockTarget : player)
    .sub(mesh.position)
    .applyQuaternion(inverse.copy(mesh.quaternion).invert());
  mesh.userData.setFloodMotion?.(
    pitch,
    motion.transit,
    motion.elapsed,
    stage === 2 && !motion.transit && inTerritory
      ? Math.atan2(-localAim.x, -localAim.z)
      : 0,
    stage === 2 && !motion.transit && inTerritory
      ? Math.atan2(localAim.y, Math.hypot(localAim.x, localAim.z))
      : 0,
  );
  mesh.userData.setFloodAttackPose?.(state.habitat, state.phase, state.timer);
  return event;
}
