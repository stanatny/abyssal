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
const clearanceSample = new THREE.Vector3();
const clearanceRotation = new THREE.Quaternion();

// 头胸、分开的双腿和尾部均按真实蒙皮取分格下包络，不能只检查根节点脚底。
function prepareBankClearance(entry) {
  const skin = entry.mesh.userData.hfRig?.mesh;
  if (!skin) return [];
  entry.mesh.updateMatrixWorld(true);
  skin.skeleton.update();
  const transform = new THREE.Matrix4()
    .copy(entry.mesh.matrixWorld)
    .invert()
    .multiply(skin.matrixWorld);
  const cells = new Map();
  for (const index of new Set(skin.userData.lordCoreParts.flat())) {
    skin.getVertexPosition(index, clearanceSample).applyMatrix4(transform);
    clearanceSample.multiplyScalar(entry.state.species.length);
    const key = `${Math.floor(clearanceSample.x / 4)}/${Math.floor(clearanceSample.z / 4)}`;
    if (!cells.has(key)) cells.set(key, new THREE.Box3());
    cells.get(key).expandByPoint(clearanceSample);
  }
  const supports = [];
  // 胸肩的划水/伸爪动画在离水时继续变化，保留六个百分点体长的空间摆动余量。
  const padding = entry.state.species.length * 0.06;
  for (const box of cells.values())
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        supports.push({
          x: sx < 0 ? box.min.x : box.max.x,
          y: box.min.y,
          z: sz < 0 ? box.min.z : box.max.z,
          padding,
          sx,
          sz,
        });
  return supports;
}

function bankPose(motion, heightAt, fraction, out, currentRotation) {
  out.lerpVectors(motion.from, motion.points[1], fraction);
  const floor = heightAt(out.x, out.z);
  const depth = AMAZON_FLOOD_PERCH.swim[1] - floor;
  const pitch = SWIM_PITCH * THREE.MathUtils.smoothstep(depth, 6, 28);
  const sole =
    motion.foot * (Math.cos(pitch) + 0.24 * Math.abs(Math.sin(pitch)));
  const groundedY = Math.max(motion.from.y, floor + sole);
  out.y = groundedY;
  clearanceRotation
    .copy(motion.climbHeading)
    .multiply(pitchRotation.setFromAxisAngle(RIGHT, pitch));
  // 全身上到平坦泥台后平滑收掉动态余量，落脚仍回到原来的真实岸顶锚点。
  const margin = 1 - THREE.MathUtils.smoothstep(fraction, 0.68, 1);
  for (const support of motion.bankClearance) {
    const x = support.x + support.sx * support.padding * margin,
      y = support.y - support.padding * margin,
      z = support.z + support.sz * support.padding * margin;
    clearanceSample.set(x, y, z).applyQuaternion(clearanceRotation);
    const surface = heightAt(
      out.x + clearanceSample.x,
      out.z + clearanceSample.z,
    );
    out.y = Math.max(out.y, surface - clearanceSample.y);
    if (currentRotation) {
      clearanceSample.set(x, y, z).applyQuaternion(currentRotation);
      const turningSurface = heightAt(
        out.x + clearanceSample.x,
        out.z + clearanceSample.z,
      );
      out.y = Math.max(out.y, turningSurface - clearanceSample.y);
    }
  }
  // 最后两成已完全进入平坦泥台，收回起爬时的腿部摆动包络，避免脚掌停在空中。
  out.y = THREE.MathUtils.lerp(
    out.y,
    groundedY,
    THREE.MathUtils.smoothstep(fraction, 0.8, 1),
  );
  // 起爬最初仍在平缓水下搁板内，连续接入全身余量，不能在转场首帧原地上弹。
  out.y = THREE.MathUtils.lerp(
    motion.from.y,
    out.y,
    THREE.MathUtils.smoothstep(fraction, 0, 0.12),
  );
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
    plantFeet: false,
    splash: 0,
    foot,
    climbDistances: new Float32Array(129),
    bankClearance: [],
    climbHeading: new THREE.Quaternion(),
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
    if (stage === 0) {
      motion.bankClearance = prepareBankClearance(entry);
      heading.subVectors(motion.points[1], motion.from);
      motion.climbHeading.setFromAxisAngle(
        UP,
        Math.atan2(-heading.x, -heading.z),
      );
      measureBankClimb(motion, heightAt);
    } else event = stage === 1 ? "shoreLeap" : "branchDive";
    state.habitat = "crossing";
  }
  let pitch = stage === 0 ? SWIM_PITCH : 0,
    plantFeet = false;
  if (motion.transit) {
    const next = (stage + 1) % path.length;
    const t = Math.min(1, motion.elapsed / durations[stage]);
    const eased = t * t * (3 - 2 * t);
    mesh.position.lerpVectors(motion.from, motion.points[next], eased);
    if (stage === 0) {
      const fraction = climbFraction(motion, eased);
      // 末段脚掌已到泥台，统一步态调用改用原模型的站稳姿态。
      plantFeet = fraction >= 0.8;
      pitch = bankPose(
        motion,
        heightAt,
        fraction,
        mesh.position,
        mesh.quaternion,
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
  motion.plantFeet = plantFeet || (!motion.transit && stage > 0);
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
