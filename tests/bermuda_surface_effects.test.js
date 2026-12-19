import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { WORLD } from "../src/world_config.js";
import { createSurface } from "../src/surface.js";
import { getSurfaceWaterline } from "../src/surface_rules.js";
import {
  createStormWater,
  stormBaseWaveHeight,
  stormWaveHeight,
  stormWaveNormal,
} from "../src/bermuda_water.js";
import {
  createBermudaSurfaceEffects,
  STORM_EFFECT_LIMITS as C,
} from "../src/bermuda_surface_effects.js";

const height = (x, z, t) => 4 + stormWaveHeight(x, z, t);
const close = (a, b, epsilon = 1e-5) =>
  assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);
function setup(waterHeightAt = height) {
  const scene = new THREE.Scene();
  const fx = createBermudaSurfaceEffects(scene, {
    foamTexture: null,
    streakTexture: null,
    waterHeightAt,
  });
  const mesh = (name) => scene.getObjectByName(name);
  return { scene, fx, mesh };
}
function positionAt(mesh, index) {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new THREE.Vector3().setFromMatrixPosition(matrix);
}
test("Base storm retains the preceding authority and bounded short waves have matching attachment normals", () => {
  const out = { x: 0, y: 0, z: 0 },
    epsilon = 1e-3;
  for (let i = 0; i < 160; i++) {
    const x = -570 + i * 7.1,
      z = 220 - i * 9.9,
      t = i * 0.719;
    const expected =
      Math.sin(x * 0.042 + z * 0.018 - t * 0.82) * 1.55 +
      Math.sin(x * -0.027 + z * 0.068 - t * 1.12) * 0.85 +
      Math.sin(x * 0.1 - z * 0.085 + t * 1.7) * 0.27;
    assert.equal(stormBaseWaveHeight(x, z, t), expected);
    const short = stormWaveHeight(x, z, t) - stormBaseWaveHeight(x, z, t);
    assert.ok(Math.abs(short) <= 0.670000000001);
    close(
      short,
      Math.sin(x * 0.211 + z * 0.076 - t * 1.9) * 0.45 +
        Math.sin(x * -0.196 + z * 0.34 + t * 2.6) * 0.22,
      1e-12,
    );
    const dx =
        (height(x + epsilon, z, t) - height(x - epsilon, z, t)) / (2 * epsilon),
      dz =
        (height(x, z + epsilon, t) - height(x, z - epsilon, t)) / (2 * epsilon);
    const normal = new THREE.Vector3(-dx, 1, -dz).normalize();
    assert.equal(stormWaveNormal(x, z, t, out), out);
    close(out.x, normal.x, 1e-8);
    close(out.y, normal.y, 1e-8);
    close(out.z, normal.z, 1e-8);
  }
});

test("Both shader stages share all five analytic wave phases with CPU heights and normals", () => {
  const resources = [],
    { material } = createStormWater(
      new THREE.Group(),
      (r) => (resources.push(r), r),
      { value: 0 },
    );
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader);
  const equation = (source) =>
    source.match(/vec3 stormWave\(vec2 p\) \{([\s\S]*?)\n      \}/)[1];
  assert.equal(equation(shader.vertexShader), equation(shader.fragmentShader));
  const body = equation(shader.vertexShader)
    .replace(/float /g, "let ")
    .replace(/p\.x/g, "x")
    .replace(/p\.y/g, "z")
    .replace(/stormTime/g, "t")
    .replace(/\b(sin|cos)\(/g, "Math.$1(")
    .replace(/return vec3\(([\s\S]*)\);/, "return [$1];");
  const sample = new Function("x", "z", "t", body);
  for (let i = 0; i < 120; i++) {
    const x = i * 14.73 - 550,
      z = i * 7.19 - 1400,
      t = i * 0.413,
      [y, dx, dz] = sample(x, z, t);
    close(y, stormWaveHeight(x, z, t), 1e-12);
    const expected = new THREE.Vector3(-dx, 1, -dz).normalize(),
      normal = stormWaveNormal(x, z, t, new THREE.Vector3());
    close(expected.distanceTo(normal), 0, 1e-12);
  }
  resources.forEach((r) => r.dispose());
});

test("View snapping changes only water origin and prebuilt quality geometry while world wave phases remain fixed", () => {
  const scene = new THREE.Group(),
    resources = [],
    waterKit = createStormWater(scene, (r) => (resources.push(r), r), {
      value: 5,
    });
  const { water, material, setView } = waterKit,
    high = water.geometry;
  setView(new THREE.Vector3(12.4, 999, -31.1), true);
  assert.equal(water.position.x, 12.5);
  assert.equal(water.position.z, -30);
  const worldY = water.position.y;
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.stormCenter.value.x, 12.5);
  assert.equal(shader.uniforms.stormCenter.value.y, -30);
  material.userData.setView(new THREE.Vector3(15.01, -999, -32.7), false);
  const smooth = water.geometry;
  assert.notEqual(high, smooth);
  assert.equal(smooth.index.count / 3, 13312);
  assert.equal(water.position.y, worldY);
  assert.equal(shader.uniforms.stormCenter.value.x, 15);
  assert.equal(shader.uniforms.stormCenter.value.y, -35);
  for (let i = 0; i < 100; i++) {
    setView({ x: i * 0.1, z: -i * 0.2 }, i % 2 === 0);
    assert.equal(water.geometry, i % 2 === 0 ? high : smooth);
  }
  assert.equal(resources.length, 3);
  assert.equal(scene.children.length, 1);
  resources.forEach((r) => r.dispose());
});

test("Quality-specific full-cell recentering preserves actual deformed triangle interpolation at fixed near-core world points", () => {
  const resources = [],
    { water, setView } = createStormWater(
      new THREE.Group(),
      (r) => (resources.push(r), r),
      { value: 10.5 },
    );
  const sample = (x, z, time) => {
    const p = water.geometry.attributes.position,
      index = water.geometry.index;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2),
        ax = p.getX(a) + water.position.x,
        az = water.position.z - p.getY(a),
        bx = p.getX(b) + water.position.x,
        bz = water.position.z - p.getY(b),
        cx = p.getX(c) + water.position.x,
        cz = water.position.z - p.getY(c),
        det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det,
        v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det,
        w = 1 - u - v;
      if (u >= -1e-10 && v >= -1e-10 && w >= -1e-10)
        return (
          water.position.y +
          u * stormWaveHeight(ax, az, time) +
          v * stormWaveHeight(bx, bz, time) +
          w * stormWaveHeight(cx, cz, time)
        );
    }
    assert.fail("Near-core world point lies outside the real mesh");
  };
  for (const high of [true, false])
    for (const axis of ["x", "z"])
      for (const sign of [-1, 1]) {
        const step = high ? 2.5 : 5,
          before = { x: 0, z: 0 },
          after = { x: 0, z: 0 };
        before[axis] = sign * (step * 0.5 - 1e-5);
        after[axis] = sign * (step * 0.5 + 1e-5);
        const points = [
          [92.51, 22.55],
          [-75.43, -41.17],
          [8.23, -93.51],
        ];
        setView(before, high);
        const first = points.map(([x, z]) => sample(x, z, 10.5)),
          origin = water.position[axis];
        setView(after, high);
        const second = points.map(([x, z]) => sample(x, z, 10.5));
        assert.equal(Math.abs(water.position[axis] - origin), step);
        first.forEach((value, i) => close(value, second[i], 1e-11));
      }
  resources.forEach((r) => r.dispose());
});
test("Water microdetail is quality bounded and retains the standard normal, lighting and fog shader chunks", () => {
  const resources = [];
  const { material, setQuality } = createStormWater(
    new THREE.Group(),
    (r) => (resources.push(r), r),
    { value: 0 },
  );
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes("#include <fog_fragment>"));
  assert.ok(shader.fragmentShader.includes("#include <normal_fragment_maps>"));
  assert.ok(
    shader.fragmentShader.includes("vec3 stormDx=dFdx(-vViewPosition)"),
  );
  assert.ok(
    shader.fragmentShader.indexOf("vec2 stormSlope=") <
      shader.fragmentShader.indexOf("vec3 stormGradient="),
  );
  setQuality(false);
  assert.equal(shader.uniforms.stormDetail.value, 0);
  material.userData.setQuality(true);
  assert.equal(shader.uniforms.stormDetail.value, 1);
  resources.forEach((r) => r.dispose());
});
test("Foam follows dynamic surface position and slope instead of the flat water datum", () => {
  const { fx, mesh } = setup(),
    player = new THREE.Vector3(15, 5, -32);
  fx.emitSplash(player, 12, true, new THREE.Vector3(1, 0, 0), 20, 0);
  fx.update(0.1, 0.1, player);
  const foam = mesh("bermuda_breach_wake_foam"),
    first = positionAt(foam, C.wakes);
  close(first.y, height(first.x, first.z, 0.1) + 0.08);
  const matrix = new THREE.Matrix4();
  foam.getMatrixAt(C.wakes, matrix);
  const up = new THREE.Vector3(0, 1, 0).transformDirection(matrix),
    normal = stormWaveNormal(first.x, first.z, 0.1, new THREE.Vector3());
  close(up.dot(normal), 1);
  fx.update(0.1, 1, player);
  const later = positionAt(foam, C.wakes);
  close(later.y, height(later.x, later.z, 1) + 0.08);
  assert.notEqual(first.y, later.y);
  fx.dispose();
});

test("Curved whitecaps only rise above the still-water datum, including on a nonzero world surface", () => {
  let level = WORLD.surfaceY - 0.7;
  const { fx, mesh } = setup(() => level);
  const caps = mesh("bermuda_wave_attached_whitecaps");
  const alpha = caps.geometry.attributes.stormAlpha.array;
  const player = new THREE.Vector3(0, level, 0);
  fx.update(0.1, 0.1, player);
  assert.ok(alpha.every((a) => a === 0));
  level = WORLD.surfaceY + 2;
  fx.update(0.1, 0.2, player);
  assert.ok(alpha.some((a) => a > 0.8));
  caps.geometry.computeBoundingBox();
  assert.ok(caps.geometry.boundingBox.max.y > 0.2);
  fx.dispose();
});
test("Snapped whitecap windows retire and introduce only transparent rows while shared patches fade continuously", () => {
  for (const highQuality of [true, false]) {
    // 恒定波峰使可见性完全来自窗口覆盖，不让低波高掩盖整行跳变。
    const { fx, mesh } = setup(() => WORLD.surfaceY + 2),
      spacing = highQuality ? 27 : 38;
    const caps = mesh("bermuda_wave_attached_whitecaps");
    const snapshot = (x, z) => {
      fx.update(0, 10, new THREE.Vector3(x, 2, z), {
        highQuality,
        playing: false,
      });
      const values = new Map();
      for (let i = 0; i < caps.count; i++) {
        const p = positionAt(caps, i);
        values.set(
          `${p.x},${p.z}`,
          caps.geometry.attributes.stormAlpha.getX(i),
        );
      }
      return values;
    };
    for (const axis of ["x", "z"])
      for (const sign of [-1, 1]) {
        const boundary = sign * spacing,
          epsilon = 1e-5;
        const first = snapshot(
          axis === "x" ? boundary - epsilon : 13,
          axis === "z" ? boundary - epsilon : 13,
        );
        const second = snapshot(
          axis === "x" ? boundary + epsilon : 13,
          axis === "z" ? boundary + epsilon : 13,
        );
        let retired = 0,
          added = 0,
          visibleShared = 0;
        for (const [key, alpha] of first) {
          if (!second.has(key)) {
            assert.equal(
              alpha,
              0,
              `${highQuality}/${axis}/${sign}: visible retired patch`,
            );
            retired++;
          } else {
            close(alpha, second.get(key), 2e-5);
            if (alpha > 0.01) visibleShared++;
          }
        }
        for (const [key, alpha] of second)
          if (!first.has(key)) {
            assert.equal(
              alpha,
              0,
              `${highQuality}/${axis}/${sign}: visible added patch`,
            );
            added++;
          }
        assert.ok(retired > 0 && added > 0 && visibleShared > 0);
      }
    fx.dispose();
  }
});
test("Breach spray carries launch direction and pause freezes every pooled particle", () => {
  const a = setup(),
    b = setup(),
    point = new THREE.Vector3(0, 4, 0);
  a.fx.emitSplash(point, 12, false, new THREE.Vector3(1, 0, 0), 30, 0);
  b.fx.emitSplash(point, 12, false, new THREE.Vector3(-1, 0, 0), 30, 0);
  a.fx.update(0.1, 0.1, point);
  b.fx.update(0.1, 0.1, point);
  const ma = a.mesh("bermuda_directional_spray"),
    mb = b.mesh("bermuda_directional_spray");
  close(positionAt(ma, 0).x - positionAt(mb, 0).x, 1.5);
  const before = Array.from(ma.instanceMatrix.array);
  a.fx.update(1, 0.1, point, { playing: false });
  assert.deepEqual(Array.from(ma.instanceMatrix.array), before);
  a.fx.dispose();
  b.fx.dispose();
});
test("Storm spray streaks stay thin and turn with their own ballistic trajectories in either quality", () => {
  for (const highQuality of [true, false]) {
    const { fx, mesh } = setup(),
      point = new THREE.Vector3(0, 4, 0),
      spray = mesh("bermuda_directional_spray"),
      matrix = new THREE.Matrix4();
    fx.emitSplash(point, 6, false, new THREE.Vector3(1, 0, 0), 30, 0);
    fx.update(0.1, 0.1, point, { highQuality });
    const start = positionAt(spray, 0);
    spray.getMatrixAt(0, matrix);
    const axis = new THREE.Vector3().setFromMatrixColumn(matrix, 1);
    const width = new THREE.Vector3().setFromMatrixColumn(matrix, 0);
    assert.ok(width.length() > 0 && axis.length() > 3 * width.length());
    fx.update(0.05, 0.15, point, { highQuality });
    const motion = positionAt(spray, 0).sub(start);
    close(motion.normalize().dot(axis.normalize()), 1);
    spray.getMatrixAt(0, matrix);
    const later = new THREE.Vector3()
      .setFromMatrixColumn(matrix, 1)
      .normalize();
    assert.ok(later.y < axis.y);
    fx.dispose();
  }
});
test("A landing with zero final horizontal travel still sheds foam along the incoming trajectory", (t) => {
  const saved = globalThis.document;
  t.after(() => {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  });
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      }),
    }),
  };
  const scene = new THREE.Scene();
  const surface = createSurface(scene, {}, () => {}, {
    regionId: "bermuda",
    waterHeightAt: () => WORLD.surfaceY,
  });
  t.after(() => surface.dispose());
  const length = 6,
    dt = 1 / 30;
  const position = new THREE.Vector3(100, WORLD.surfaceY, -330);
  surface.launchImpulse({ x: 0, y: -30, z: -18 }, position, length);
  position.y = getSurfaceWaterline(length, WORLD.surfaceY);
  const previousPosition = position.clone();
  const result = surface.move(dt, {
    previousPosition,
    position,
    forward: new THREE.Vector3(1, 0, 0),
    speed: 12,
    length,
    now: dt,
  });
  assert.ok(result.landed);
  assert.equal(position.z, previousPosition.z);
  const camera = { position: new THREE.Vector3(100, 14, -319) };
  for (let i = 1; i <= 15; i++)
    surface.update(dt, dt * i, { length }, position, camera);
  const foam = scene.getObjectByName("bermuda_breach_wake_foam");
  const points = Array.from(
    { length: foam.count - C.wakes - C.splashes },
    (_, i) => positionAt(foam, C.wakes + C.splashes + i),
  );
  assert.ok(points.some((p) => p.y > WORLD.surfaceY + 0.6));
  assert.ok(
    points.some((p) => p.y < WORLD.surfaceY - 4 && p.z < position.z - 5),
  );
  const before = foam.instanceMatrix.array.slice();
  surface.update(1, dt * 15, { length }, position, camera, false);
  assert.deepEqual(foam.instanceMatrix.array, before);
  surface.reset();
  assert.equal(foam.visible, false);
});
test("Landing mist and entrained foam reuse one bounded batch and respect reduced motion", () => {
  const { fx, mesh } = setup();
  const p = new THREE.Vector3(0, 4, 0);
  const foam = mesh("bermuda_breach_wake_foam");
  const alpha = foam.geometry.attributes.stormAlpha;
  const matrices = foam.instanceMatrix;
  const base = C.wakes + C.splashes;
  for (let i = 0; i < C.splashes + 1; i++)
    fx.emitSplash(p, 6, true, new THREE.Vector3(0, 0, -1), 18, 0);
  fx.update(0.1, 0.1, p);
  assert.equal(foam.count, base + 3 * C.splashes * C.impactFans);
  assert.equal(foam.count, matrices.count);
  assert.equal(foam.count, alpha.count);
  fx.update(0, 0.1, p, { highQuality: false });
  assert.equal(foam.count, base + 3 * C.splashes * C.smoothImpactFans);
  fx.update(0, 0.1, p, { reducedMotion: true });
  assert.ok(
    foam.count > base && foam.count <= base + C.splashes * C.smoothImpactFans,
  );
  for (let i = base; i < foam.count; i++) {
    const pos = positionAt(foam, i);
    close(pos.y, height(pos.x, pos.z, 0.1) + 0.105);
  }
  assert.equal(foam.instanceMatrix, matrices);
  assert.equal(foam.geometry.attributes.stormAlpha, alpha);
  fx.dispose();
});
test("Repeated splash and wake events reuse finite geometry, shrink Smooth draw counts, retire and reset", () => {
  const { scene, fx, mesh } = setup(),
    point = new THREE.Vector3(0, 4, 0),
    root = scene.children[0];
  const identities = root.children.map((m) => [
    m.geometry,
    m.material,
    m.instanceMatrix,
  ]);
  for (let i = 0; i < 120; i++) {
    point.x = i * 0.9;
    point.y = height(point.x, 0, i * 0.1);
    fx.emitSplash(point, 6, i % 2 === 0, null, 0, i * 0.1);
    fx.update(0.1, i * 0.1, point, { highQuality: i % 2 === 0 });
  }
  assert.equal(root.children.length, 4);
  root.children.forEach((m, i) =>
    assert.deepEqual([m.geometry, m.material, m.instanceMatrix], identities[i]),
  );
  assert.equal(mesh("bermuda_wave_attached_whitecaps").count, C.smoothCaps);
  assert.equal(
    mesh("bermuda_directional_spray").count,
    C.splashes * C.smoothDrops,
  );
  assert.equal(fx.stats.splashCapacity, C.splashes);
  assert.equal(fx.stats.wakeCapacity, C.wakes);
  for (let i = 0; i < 30; i++) fx.update(0.1, 12 + i * 0.1, point);
  assert.equal(mesh("bermuda_directional_spray").visible, false);
  assert.equal(mesh("bermuda_breach_wake_foam").visible, false);
  fx.reset();
  assert.ok(root.children.every((m) => !m.visible));
  fx.update(0.1, 20, new THREE.Vector3(0, -70, 0));
  assert.ok(root.children.every((m) => !m.visible));
  let released = 0;
  for (const geometry of new Set(root.children.map((m) => m.geometry)))
    geometry.addEventListener("dispose", () => released++);
  fx.dispose();
  fx.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(released, 4);
  assert.equal(fx.emitSplash(point, 6, false), false);
});
