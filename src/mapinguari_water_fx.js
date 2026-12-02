import * as THREE from "three";
import { AMAZON_FLOOD_PERCH } from "./amazon_flood_perch.js";
import { createMapinguariLeaves } from "./mapinguari_leaf_warning.js";

export const MAPINGUARI_EFFECT_RANGE = 210;
const surface = AMAZON_FLOOD_PERCH.swim[1],
  tau = Math.PI * 2;

function stripGeometry(lines, steps, point) {
  const vertices = [],
    colors = [],
    indices = [];
  for (let line = 0; line < lines; line++) {
    const start = vertices.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      for (const edge of [-1, 0, 1]) {
        const [x, y, z, alpha] = point(line, t, edge);
        vertices.push(x, y, z);
        colors.push(1, 1, 1, edge === 0 ? alpha : 0);
      }
      if (i > 0)
        for (let j = 0; j < 2; j++) {
          const a = start + (i - 1) * 3 + j;
          indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
        }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
function translucent(geometry, color, name) {
  const material = new THREE.MeshBasicMaterial({
    color,
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

/** All components are allocated once on this guardian. The other regions never create them. */
export function createMapinguariWaterFx() {
  const root = new THREE.Group();
  root.name = "mapinguari_habitat_effects";
  // A V-shaped bow wave widens into a broken second crest behind each shoulder.
  const wake = translucent(
    stripGeometry(4, 26, (line, t, edge) => {
      const side = line % 2 ? 1 : -1,
        second = line >> 1;
      const width = (0.45 + 1.55 * Math.sin(Math.PI * t)) * (second ? 0.63 : 1);
      const ripple =
        0.45 * Math.sin(17 * t + line) + 0.23 * Math.sin(35 * t - line);
      return [
        side *
          (4 +
            9 * Math.sin(t * 1.5) +
            7 * t * t -
            2.5 * second +
            edge * width +
            ripple),
        0.1 + 0.12 * Math.sin(t * 6 + line),
        -10 + 34 * t + second * 8,
        Math.pow(Math.sin(t * Math.PI), 0.54) * (second ? 0.5 : 0.94),
      ];
    }),
    0xe6e1b5,
    "mapinguari_swim_wake",
  );
  const foam = translucent(
    stripGeometry(2, 64, (line, t, edge) => {
      const a = t * tau,
        wave = Math.sin(a * 5 + line) * 0.045 + Math.sin(a * 11) * 0.022;
      const r = (line ? 0.79 : 1) + wave + edge * (line ? 0.039 : 0.061);
      return [
        Math.cos(a) * r,
        0,
        Math.sin(a) * r,
        0.65 + 0.35 * Math.cos(a * 7 + line),
      ];
    }),
    0xe2f2d8,
    "mapinguari_splash_foam",
  );
  // The river surface draws at order 1. Surface foam overlays it, while each
  // particle batch is composited on its own side of the water for the actual eye.
  wake.renderOrder = foam.renderOrder = 2;
  function sprayBatch(name, count, color) {
    const mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.83,
        depthWrite: false,
      }),
      count,
    );
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 53);
    return mesh;
  }
  const droplets = sprayBatch("mapinguari_splash_spray", 24, 0xe2f6df);
  const bubbles = sprayBatch("mapinguari_splash_bubbles", 12, 0xb0ded2);
  const sprayBatches = [droplets, bubbles];
  const leaves = createMapinguariLeaves("mapinguari_scattered_leaves");
  leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -7, 0), 43);
  const cue = translucent(
    stripGeometry(2, 28, (line, t, edge) => {
      const a = (line ? Math.PI : 0) + (t - 0.5) * 1.56,
        r = 1 + edge * 0.047;
      return [
        Math.cos(a) * r,
        Math.sin(a) * r,
        0,
        Math.sin(t * Math.PI) ** 0.45,
      ];
    }),
    0x85ffe2,
    "mapinguari_water_counter",
  );
  root.add(wake, foam, droplets, bubbles, leaves, cue);
  const dummy = new THREE.Object3D(),
    towards = new THREE.Vector3();
  let impactAge = Infinity,
    leafAge = Infinity,
    leafKick = 0,
    disposed = false;
  function reset() {
    root.visible =
      wake.visible =
      foam.visible =
      droplets.visible =
      bubbles.visible =
      leaves.visible =
      cue.visible =
        false;
    impactAge = leafAge = Infinity;
  }
  function update(
    entry,
    playerPosition,
    distance,
    dt,
    time,
    event,
    canCounter,
    reducedMotion = false,
    viewHeight = playerPosition.y,
  ) {
    if (disposed || dt <= 0) return;
    if (distance >= MAPINGUARI_EFFECT_RANGE) {
      if (root.visible) reset();
      return;
    }
    const motion = entry.habitatMotion,
      body = entry.mesh.position;
    const visibility =
      1 - THREE.MathUtils.smoothstep(distance, 170, MAPINGUARI_EFFECT_RANGE);
    const dx = body.x - entry.motion.groundStart.x,
      dz = body.z - entry.motion.groundStart.z;
    const speed = Math.hypot(dx, dz) / dt;
    const wakeStrength =
      Math.min(1, speed / 3) *
      THREE.MathUtils.clamp((surface + 3 - body.y) / 7, 0, 1);
    wake.visible = motion.stage === 0 && wakeStrength > 0.02;
    if (wake.visible) {
      wake.position.set(body.x, surface + 0.17, body.z);
      wake.rotation.y = Math.atan2(-dx, -dz);
      wake.scale.set(
        reducedMotion ? 1 : 1 + 0.03 * Math.sin(time * 2.0),
        1,
        0.7 + 0.32 * wakeStrength,
      );
      wake.material.opacity = wakeStrength * visibility * 0.85;
    }
    impactAge += dt;
    leafAge += dt;
    if (
      event === "shoreLeap" ||
      event === "branchLand" ||
      event === "branchDive"
    ) {
      const site =
        event === "shoreLeap"
          ? AMAZON_FLOOD_PERCH.bank
          : AMAZON_FLOOD_PERCH.branch;
      leaves.position.set(site[0], site[1] + 1.2, site[2]);
      leafAge = 0;
      leafKick = event === "branchDive" ? 11 : event === "branchLand" ? 8 : 6;
    }
    if (event === "splashdown") {
      impactAge = 0;
      foam.position.set(body.x, surface + 0.27, body.z);
      droplets.position.copy(foam.position);
      bubbles.position.copy(foam.position);
    }
    leaves.visible = leafAge < 2.15;
    if (leaves.visible) {
      const age = leafAge,
        fade = 1 - THREE.MathUtils.smoothstep(age, 1.48, 2.15);
      leaves.count = reducedMotion ? 6 : leaves.instanceMatrix.count;
      for (let i = 0; i < leaves.count; i++) {
        const a = i * 2.39996,
          horizontal = 4 + (3 + (i % 5) * 1.4) * age;
        dummy.position.set(
          Math.cos(a) * horizontal + Math.sin(age * 4 + a) * age,
          2 + (leafKick + (i % 5)) * age - 5.8 * age * age,
          Math.sin(a) * horizontal,
        );
        dummy.rotation.set(a + age * (2 + (i % 3)), a - age * 2, age * 1.8);
        dummy.scale.setScalar((0.7 + (i % 4) * 0.2) * fade * visibility);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;
    }
    foam.visible = impactAge < 2.05;
    if (foam.visible) {
      const r = 9 + 16 * impactAge;
      foam.scale.set(r, 1, r);
      foam.material.opacity = (1 - impactAge / 2.05) * visibility;
    }
    droplets.visible = bubbles.visible = impactAge < 1.8;
    if (droplets.visible) {
      const age = impactAge;
      const aboveWater = viewHeight >= surface;
      droplets.renderOrder = aboveWater ? 2 : 0;
      bubbles.renderOrder = aboveWater ? 0 : 2;
      droplets.count = reducedMotion ? 6 : droplets.instanceMatrix.count;
      bubbles.count = reducedMotion ? 3 : bubbles.instanceMatrix.count;
      for (const mesh of sprayBatches) {
        const below = mesh === bubbles;
        for (let i = 0; i < mesh.count; i++) {
          const a = i * 2.39996 + (below ? 1 : 0);
          const r = 6 + (8 + (i % 8)) * age;
          const y = below
            ? -12 + (4 + (i % 5)) * age
            : (13 + (i % 11)) * age - 10 * age * age;
          const size =
            (0.46 + (i % 4) * 0.19) *
            (1 - THREE.MathUtils.smoothstep(age, 1.24, 1.8)) *
            (below
              ? THREE.MathUtils.clamp(-y - 0.3, 0, 1)
              : THREE.MathUtils.clamp(y + 0.6, 0, 1));
          dummy.position.set(
            Math.cos(a) * r,
            below ? Math.min(-0.3, y) : Math.max(0, y),
            Math.sin(a) * r,
          );
          dummy.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
          dummy.scale.set(size, size * (below ? 1 : 2.2), size);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.material.opacity = 0.82 * visibility;
      }
    }
    cue.visible = canCounter;
    if (canCounter) {
      towards.subVectors(playerPosition, body).normalize();
      cue.position
        .copy(body)
        .addScaledVector(towards, entry.state.species.length * 0.39);
      cue.renderOrder =
        cue.position.y >= surface === viewHeight >= surface ? 2 : 0;
      cue.lookAt(playerPosition);
      const progress = entry.state.timer / entry.state.phaseDuration;
      const width = entry.state.species.length * (0.59 - 0.085 * progress);
      cue.scale.set(width, width * 0.75, 1);
      cue.material.opacity =
        visibility * (reducedMotion ? 0.82 : 0.68 + 0.23 * Math.sin(time * 5));
    }
    root.visible =
      wake.visible || leaves.visible || foam.visible || cue.visible;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    root.removeFromParent();
    for (const mesh of root.children) {
      if (mesh.isInstancedMesh) mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  reset();
  function closeCounter() {
    cue.visible = false;
    root.visible = wake.visible || leaves.visible || foam.visible;
  }
  return { root, update, closeCounter, reset, dispose };
}
