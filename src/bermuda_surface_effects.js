import * as THREE from "three";
import { stormWaveNormal } from "./bermuda_water.js";
import { WORLD } from "./world_config.js";

export const STORM_EFFECT_LIMITS = Object.freeze({
  caps: 128,
  smoothCaps: 64,
  splashes: 6,
  drops: 24,
  smoothDrops: 12,
  wakes: 40,
  impactFans: 12,
  smoothImpactFans: 6,
});
const UP = new THREE.Vector3(0, 1, 0);
const hash = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** 百慕大专用固定池；不修改真实波高、角色弹道或其他海域水花。 */
export function createBermudaSurfaceEffects(
  parent,
  { foamTexture, streakTexture, waterHeightAt },
) {
  const root = new THREE.Group();
  root.name = "bermuda_pooled_surface_effects";
  parent.add(root);
  const owned = [],
    keep = (r) => (owned.push(r), r),
    plane = keep(new THREE.PlaneGeometry(2, 2)),
    dropGeometry = keep(new THREE.SphereGeometry(0.11, 5, 4)),
    crown = keep(new THREE.CylinderGeometry(1, 0.66, 1, 32, 3, true));
  plane.rotateX(-Math.PI / 2);
  const p = crown.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getZ(i), p.getX(i));
    p.setY(
      i,
      -0.5 +
        (p.getY(i) + 0.5) *
          (0.72 +
            0.17 * Math.sin(angle * 7) +
            0.1 * Math.sin(angle * 13 + 0.6)),
    );
  }
  crown.computeVertexNormals();
  const material = (map, opacity, color = 0xdbe8e4) =>
    keep(
      new THREE.MeshBasicMaterial({
        map,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  // 横向弯曲的薄沫随坡面倾斜，边缘留在水线内。
  const capGeometry = keep(new THREE.PlaneGeometry(2, 2, 6, 3)),
    capAlpha = new THREE.InstancedBufferAttribute(
      new Float32Array(STORM_EFFECT_LIMITS.caps),
      1,
    ),
    capMaterial = material(foamTexture, 0.54);
  capGeometry.rotateX(-Math.PI / 2);
  const crest = capGeometry.attributes.position;
  for (let i = 0; i < crest.count; i++) {
    const x = crest.getX(i),
      z = crest.getZ(i);
    const arc = (1 - x * x) * (1 - z * z);
    crest.setY(i, arc * (0.31 + 0.14 * Math.sin(10 * x + 0.8)) - 0.055);
    crest.setZ(i, z + arc * (0.23 + 0.17 * Math.sin(8 * x)));
  }
  capAlpha.setUsage(THREE.DynamicDrawUsage);
  capGeometry.setAttribute("stormAlpha", capAlpha);
  capMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float stormAlpha; varying float vStormAlpha;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvStormAlpha=stormAlpha;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vStormAlpha;",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.a*=vStormAlpha;",
      );
  };
  capMaterial.customProgramCacheKey = () => "bermuda_instanced_crest_alpha_v1";
  const batch = (name, geometry, mat, count) => {
    const mesh = new THREE.InstancedMesh(geometry, mat, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    root.add(mesh);
    return mesh;
  };
  const baseFoamCount =
    STORM_EFFECT_LIMITS.wakes + STORM_EFFECT_LIMITS.splashes;
  const foamCapacity =
    baseFoamCount +
    STORM_EFFECT_LIMITS.splashes * STORM_EFFECT_LIMITS.impactFans * 3;
  const foamAlpha = new THREE.InstancedBufferAttribute(
    new Float32Array(foamCapacity).fill(0.75),
    1,
  );
  foamAlpha.setUsage(THREE.DynamicDrawUsage);
  plane.setAttribute("stormAlpha", foamAlpha);
  const foamMaterial = material(foamTexture, 0.81);
  foamMaterial.onBeforeCompile = capMaterial.onBeforeCompile;
  foamMaterial.customProgramCacheKey = capMaterial.customProgramCacheKey;
  const caps = batch(
      "bermuda_wave_attached_whitecaps",
      capGeometry,
      capMaterial,
      STORM_EFFECT_LIMITS.caps,
    ),
    foam = batch("bermuda_breach_wake_foam", plane, foamMaterial, foamCapacity),
    spray = batch(
      "bermuda_directional_spray",
      dropGeometry,
      material(null, 0.58, 0xe8f4f3),
      STORM_EFFECT_LIMITS.splashes * STORM_EFFECT_LIMITS.drops,
    ),
    sheets = batch(
      "bermuda_directional_water_crowns",
      crown,
      material(streakTexture, 0.12),
      STORM_EFFECT_LIMITS.splashes,
    );
  const dummy = new THREE.Object3D(),
    normal = new THREE.Vector3(),
    sprayDirection = new THREE.Vector3(),
    lean = new THREE.Quaternion(),
    localX = new THREE.Vector3(1, 0, 0),
    tilt = new THREE.Quaternion(),
    spin = new THREE.Quaternion();
  const slots = Array.from({ length: STORM_EFFECT_LIMITS.splashes }, () => ({
    age: Infinity,
    x: 0,
    z: 0,
    length: 1,
    heading: 0,
    speed: 0,
    landing: false,
    drops: Array.from({ length: STORM_EFFECT_LIMITS.drops }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    })),
  }));
  const wakes = Array.from({ length: STORM_EFFECT_LIMITS.wakes }, () => ({
    age: Infinity,
    x: 0,
    z: 0,
    size: 1,
    heading: 0,
  }));
  let cursor = 0,
    wakeCursor = 0,
    wakeClock = 0,
    hasPrevious = false,
    lastTime = 0,
    disposed = false,
    quality = true;
  const previous = new THREE.Vector3();
  const hide = (mesh, index) => {
    dummy.position.set(0, -9999, 0);
    dummy.quaternion.identity();
    dummy.scale.setScalar(0.00001);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  const attach = (
    mesh,
    index,
    x,
    z,
    time,
    sx,
    sz,
    heading = 0,
    lift = 0.08,
  ) => {
    stormWaveNormal(x, z, time, normal);
    tilt.setFromUnitVectors(UP, normal);
    spin.setFromAxisAngle(UP, heading);
    dummy.quaternion.copy(tilt).multiply(spin);
    dummy.position.set(x, waterHeightAt(x, z, time) + lift, z);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  function emitSplash(
    point,
    length,
    landing,
    direction = null,
    speed = 0,
    time = lastTime,
  ) {
    if (
      disposed ||
      !(length > 0) ||
      !Number.isFinite(length) ||
      !Number.isFinite(point?.x) ||
      !Number.isFinite(point?.z) ||
      !Number.isFinite(time)
    )
      return false;
    const slot = slots[cursor++ % slots.length],
      heading =
        direction &&
        Number.isFinite(direction.x) &&
        Number.isFinite(direction.z)
          ? Math.atan2(direction.x, direction.z)
          : 0;
    slot.age = 0;
    slot.x = point.x;
    slot.z = point.z;
    slot.length = Math.min(5.5, length * 0.24);
    slot.heading = heading;
    slot.speed = Number.isFinite(speed) ? Math.min(34, Math.max(0, speed)) : 0;
    slot.landing = landing;
    const baseY = waterHeightAt(point.x, point.z, time),
      forwardX = Math.sin(heading),
      forwardZ = Math.cos(heading);
    for (let i = 0; i < slot.drops.length; i++) {
      const d = slot.drops[i],
        angle = i * 2.399963 + cursor * 0.71,
        r = 0.5 + hash(i, cursor) * 0.7;
      const radialX = Math.cos(angle),
        radialZ = Math.sin(angle);
      const carry = slot.speed * (landing ? 0.12 : 0.25);
      d.x = point.x + radialX * slot.length * 0.4;
      d.y = baseY + 0.12;
      d.z = point.z + radialZ * slot.length * 0.4;
      d.vx = radialX * (3 + r * 4) + forwardX * carry;
      d.vy = (landing ? 4 : 5.5) + r * 5;
      d.vz = radialZ * (3 + r * 4) + forwardZ * carry;
    }
    return true;
  }
  // 同一泡沫批次里按落点展开碎浪、斜向水雾和入水气流。逐瓣取样波高，
  // 镜头入水后，气流仍沿原来入水方向留在身后，不跟随角色转弯。
  function impactFoam(slot, time, index, highQuality, reducedMotion) {
    const fans = reducedMotion
      ? 4
      : highQuality
        ? STORM_EFFECT_LIMITS.impactFans
        : STORM_EFFECT_LIMITS.smoothImpactFans;
    const age = slot.age;
    const scale = Math.min(2.8, slot.length) * (slot.landing ? 1 : 0.79);
    const spread = scale * (0.62 + (3.8 * age) / (1 + age));
    const fade = 1 - THREE.MathUtils.smoothstep(age, 0.14, 1.84);
    const sprayFade = 1 - THREE.MathUtils.smoothstep(age, 0.17, 0.88);
    const fx = Math.sin(slot.heading),
      fz = Math.cos(slot.heading);
    const drift = slot.speed * 0.18 * age;
    for (let j = 0; j < fans; j++) {
      const seed = hash(j, slot.x + slot.z);
      const angle = slot.heading + j * 2.399963 + seed * 0.46;
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      // 落水白沫沿惯性方向拉散，各瓣的距离、长轴和透明度分别变化。
      const scatter = slot.landing ? hash(j + 13, slot.x - slot.z) : 0.5;
      const r = spread * (0.78 + seed * 0.42 + (scatter - 0.5) * 0.57);
      const carry = drift * (0.44 + scatter * 1.12);
      const x = slot.x + dx * r + fx * carry;
      const z = slot.z + dz * r + fz * carry;
      const width = scale * (0.85 + seed * 0.54 + age * 0.45);
      attach(
        foam,
        index,
        x,
        z,
        time,
        width * (slot.landing ? 0.66 + scatter * 0.41 : 1),
        width * (0.27 + seed * 0.19),
        angle + (scatter - 0.5) * 1.3,
        0.105,
      );
      foamAlpha.setX(
        index++,
        fade * (slot.landing ? 0.43 + seed * 0.49 : 0.93),
      );
      if (reducedMotion) continue;
      if (sprayFade > 0) {
        // 碎雾向两侧翻卷，先上扬，再被风带走。
        const rise =
          scale *
          (0.13 + Math.max(0, age * (4.8 - 5.9 * age))) *
          (0.66 + seed * 0.67);
        dummy.position.set(
          x + age * 0.9,
          waterHeightAt(x, z, time) + rise,
          z + age * 0.32,
        );
        spin.setFromAxisAngle(UP, angle);
        lean.setFromAxisAngle(localX, -0.88 - seed * 0.43);
        dummy.quaternion.copy(spin).multiply(lean);
        dummy.scale.set(width * 0.68, 1, rise + scale * 0.69);
        dummy.updateMatrix();
        foam.setMatrixAt(index, dummy.matrix);
        foamAlpha.setX(index++, sprayFade * (0.51 + seed * 0.36));
      }
      if (slot.landing) {
        const f = (j + 0.45) / fans;
        const travel = Math.min(0.67, age) * f;
        const front = slot.speed * travel * 0.86;
        const ax = slot.x + fx * front + dx * scale * (0.35 + age * 0.45);
        const az = slot.z + fz * front + dz * scale * (0.35 + age * 0.45);
        const submerge = Math.max(
          0.28,
          Math.min(8.5, travel * (25 - 13 * travel)) - age * 0.64,
        );
        dummy.position.set(ax, waterHeightAt(ax, az, time) - submerge, az);
        spin.setFromAxisAngle(UP, slot.heading + (seed - 0.5) * 1.7);
        lean.setFromAxisAngle(localX, 0.92 + seed * 0.58);
        dummy.quaternion.copy(spin).multiply(lean);
        dummy.scale.set(width * 0.92, 1, scale * (1.1 + seed * 0.92));
        dummy.updateMatrix();
        foam.setMatrixAt(index, dummy.matrix);
        foamAlpha.setX(index++, fade * (0.21 + 0.11 * seed));
      }
    }
    return index;
  }
  function reset() {
    for (const slot of slots) slot.age = Infinity;
    for (const wake of wakes) wake.age = Infinity;
    hasPrevious = false;
    wakeClock = 0;
    cursor = wakeCursor = 0;
    for (const mesh of [caps, foam, spray, sheets]) mesh.visible = false;
  }
  function update(
    dt,
    time,
    position,
    {
      playing = true,
      highQuality = true,
      airborne = false,
      length = 6,
      reducedMotion = false,
    } = {},
  ) {
    if (disposed) return;
    const activeDt =
      playing && Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
    time = Number.isFinite(time) ? time : lastTime;
    quality = highQuality;
    lastTime = time;
    const near = position.y > -38;
    const capCount = highQuality
      ? STORM_EFFECT_LIMITS.caps
      : STORM_EFFECT_LIMITS.smoothCaps;
    caps.count = capCount;
    caps.visible = near;
    if (near) {
      const columns = highQuality ? 16 : 8,
        spacing = highQuality ? 27 : 38,
        edgeX = (columns / 2 - 1) * spacing,
        edgeZ = 3 * spacing;
      const ox = Math.floor(position.x / spacing),
        oz = Math.floor(position.z / spacing);
      for (let i = 0; i < capCount; i++) {
        const cx = ox + (i % columns) - columns / 2,
          cz = oz + Math.floor(i / columns) - 4;
        const seed = hash(cx, cz),
          x = (cx + 0.1 + seed * 0.8) * spacing,
          z = (cz + 0.1 + hash(cz, cx + 11) * 0.8) * spacing;
        // 水面采样包含世界水位，浪尖门槛只比较相对静水面的抬升。
        const h = waterHeightAt(x, z, time) - WORLD.surfaceY;
        // 最外行的抖动和取整滚动仍在透明区；重叠实例只按连续世界距离淡出。
        const edgeFade =
          (1 -
            THREE.MathUtils.smoothstep(
              Math.abs(x - position.x),
              edgeX * 0.65,
              edgeX,
            )) *
          (1 -
            THREE.MathUtils.smoothstep(
              Math.abs(z - position.z),
              edgeZ * 0.65,
              edgeZ,
            ));
        const envelope = THREE.MathUtils.smoothstep(h, 0.4, 1.9) * edgeFade;
        capAlpha.setX(
          i,
          envelope * (0.35 + seed * 0.65) * (reducedMotion ? 0.55 : 1),
        );
        attach(
          caps,
          i,
          x,
          z,
          time,
          (2.4 + seed * 5) * Math.max(0.02, envelope),
          0.5 + seed * 1.3,
          1.22 + (seed - 0.5) * 0.56,
        );
      }
      caps.instanceMatrix.needsUpdate = true;
      capAlpha.needsUpdate = true;
    }
    const height = waterHeightAt(position.x, position.z, time);
    if (playing && hasPrevious && activeDt > 0) {
      const distance = Math.hypot(
        position.x - previous.x,
        position.z - previous.z,
      );
      const velocity = distance / activeDt;
      wakeClock += activeDt;
      if (
        !airborne &&
        velocity > 4 &&
        Math.abs(position.y - height) < Math.max(2, length * 0.23) &&
        wakeClock >= (highQuality ? 0.095 : 0.18)
      ) {
        const w = wakes[wakeCursor++ % wakes.length];
        w.age = 0;
        w.x = position.x;
        w.z = position.z;
        w.size = Math.min(5, Math.max(0.4, length * 0.18));
        w.heading = Math.atan2(
          position.x - previous.x,
          position.z - previous.z,
        );
        wakeClock = 0;
      }
    }
    hasPrevious = true;
    previous.copy(position);
    let liveFoam = false,
      liveSpray = false;
    for (let i = 0; i < wakes.length; i++) {
      const w = wakes[i];
      w.age += activeDt;
      if (
        w.age >= 2.4 ||
        Math.hypot(w.x - position.x, w.z - position.z) > 240
      ) {
        hide(foam, i);
        continue;
      }
      liveFoam = true;
      const fade = 1 - w.age / 2.4;
      attach(
        foam,
        i,
        w.x,
        w.z,
        time,
        w.size * (0.8 + w.age * 0.6) * fade,
        w.size * 0.42 * fade,
        w.heading,
      );
    }
    let foamCount = baseFoamCount;
    const dropCount = reducedMotion
      ? 5
      : highQuality
        ? STORM_EFFECT_LIMITS.drops
        : STORM_EFFECT_LIMITS.smoothDrops;
    spray.count = slots.length * dropCount;
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      slot.age += activeDt;
      const visible =
        slot.age < 1.9 &&
        Math.hypot(slot.x - position.x, slot.z - position.z) < 240;
      if (!visible) {
        hide(foam, wakes.length + s);
        hide(sheets, s);
        for (let i = 0; i < dropCount; i++) hide(spray, s * dropCount + i);
        continue;
      }
      liveFoam = liveSpray = true;
      const fade = 1 - slot.age / 1.9,
        radius = slot.length * (0.7 + slot.age * 1.7);
      attach(
        foam,
        wakes.length + s,
        slot.x,
        slot.z,
        time,
        radius * fade,
        radius * 0.72 * fade,
        slot.heading,
      );
      if (near && slot.speed > 0 && slot.length > 0.24) {
        foamCount = impactFoam(
          slot,
          time,
          foamCount,
          highQuality,
          reducedMotion,
        );
      }
      stormWaveNormal(slot.x, slot.z, time, normal);
      tilt.setFromUnitVectors(UP, normal);
      spin.setFromAxisAngle(UP, slot.heading);
      dummy.quaternion.copy(tilt).multiply(spin);
      dummy.position.set(
        slot.x,
        waterHeightAt(slot.x, slot.z, time) + 0.3 + slot.age * 0.6,
        slot.z,
      );
      dummy.scale.set(
        radius,
        Math.max(0.01, Math.sin(Math.PI * Math.min(1, slot.age / 1.4))) *
          slot.length *
          1.6 *
          fade,
        radius * 0.58,
      );
      dummy.updateMatrix();
      sheets.setMatrixAt(s, dummy.matrix);
      for (let i = 0; i < STORM_EFFECT_LIMITS.drops; i++) {
        const d = slot.drops[i];
        d.x += d.vx * activeDt;
        d.y += d.vy * activeDt;
        d.z += d.vz * activeDt;
        d.vy -= 12 * activeDt;
        if (i >= dropCount) continue;
        if (d.y < waterHeightAt(d.x, d.z, time)) {
          hide(spray, s * dropCount + i);
          continue;
        }
        dummy.position.set(d.x, d.y, d.z);
        sprayDirection.set(d.vx, d.vy, d.vz);
        const stretch = 0.59 + sprayDirection.length() * 0.079;
        dummy.quaternion.setFromUnitVectors(UP, sprayDirection.normalize());
        dummy.scale
          .set(0.16, stretch * 0.82, 0.16)
          .multiplyScalar(
            Math.max(0.01, fade * Math.min(slot.length, 2.3) * 0.7),
          );
        dummy.updateMatrix();
        spray.setMatrixAt(s * dropCount + i, dummy.matrix);
      }
    }
    foam.visible = liveFoam && near;
    spray.visible = sheets.visible = liveSpray && near;
    foam.count = foamCount;
    if (foam.visible) {
      foam.instanceMatrix.needsUpdate = true;
      if (foamCount > baseFoamCount) foamAlpha.needsUpdate = true;
    }
    if (spray.visible) {
      spray.instanceMatrix.needsUpdate = true;
      sheets.instanceMatrix.needsUpdate = true;
    }
  }
  reset();
  return {
    emitSplash,
    update,
    reset,
    get stats() {
      return {
        caps: caps.count,
        splashCapacity: slots.length,
        sprayCapacity: spray.instanceMatrix.count,
        wakeCapacity: wakes.length,
        highQuality: quality,
        disposed,
      };
    },
    dispose() {
      if (disposed) return;
      reset();
      disposed = true;
      parent.remove(root);
      for (const mesh of [caps, foam, spray, sheets]) mesh.dispose();
      for (const r of owned) r.dispose();
    },
  };
}
