import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { castSegment } from "../src/collision.js";
import {
  clipEuropaRescueBeam,
  createEuropaRescueFeedback,
} from "../src/europa_rescue_feedback.js";
import { measureEuropaRescueMotion } from "../src/europa_rescue_motion.js";

const identity = new THREE.Quaternion();
const wall = (z, options = {}) => ({
  type: "box",
  x: 0,
  y: 10,
  z,
  halfSize: { x: 12, y: 8, z: 0.2 },
  rotation: new THREE.Quaternion(),
  ...options,
});
const near = (value, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(value - expected) < tolerance, `${value} != ${expected}`);
const sampledEnds = (origin, quaternion, length) =>
  [
    [0, 0],
    [-0.14, 0],
    [0.14, 0],
    [0, -0.14],
    [0, 0.14],
  ].map(([x, y]) =>
    new THREE.Vector3(x * length, y * length, -length)
      .applyQuaternion(quaternion)
      .add(origin),
  );
function fixture(options = {}) {
  const parent = new THREE.Group(),
    capsuleGroup = new THREE.Group();
  capsuleGroup.name = "physical_capsule";
  capsuleGroup.position.set(10, -600, -700);
  parent.add(capsuleGroup);
  const colliders = options.colliders || [],
    headlamps = [
      new THREE.Vector3(-0.7, 0.4, -2.7),
      new THREE.Vector3(0.7, 0.4, -2.7),
    ];
  const feedback = createEuropaRescueFeedback({
    parent,
    capsuleGroup,
    headlamps,
    colliders,
    heightAt: () => -2000,
    ...options,
  });
  return { parent, capsuleGroup, colliders, headlamps, feedback };
}
function meshes(root) {
  const geometry = new Set(),
    material = new Set(),
    texture = new Set();
  root.traverse((node) => {
    if (node.geometry) geometry.add(node.geometry);
    if (node.material) {
      material.add(node.material);
      for (const value of Object.values(node.material))
        if (value?.isTexture) texture.add(value);
    }
  });
  return { geometry, material, texture };
}
function displayed(feedback) {
  return {
    snapshot: feedback.snapshot(),
    beams: feedback.beams.map((m) => ({
      visible: m.visible,
      position: m.position.toArray(),
      scale: m.scale.toArray(),
      quaternion: m.quaternion.toArray(),
      strength: m.material.uniforms.strength.value,
    })),
    jets: feedback.jets.map((m) => ({
      visible: m.visible,
      scale: m.scale.toArray(),
      opacity: m.material.opacity,
    })),
    bubbles: {
      visible: feedback.bubbles.visible,
      opacity: feedback.bubbles.material.opacity,
      points: Array.from(feedback.bubbles.geometry.attributes.position.array),
    },
    lamp: {
      intensity: feedback.lamp.intensity,
      distance: feedback.lamp.distance,
    },
  };
}

test("Searchlight is finite in open water and chooses the nearest real static obstruction independent of source order", () => {
  const origin = new THREE.Vector3(0, 10, 0);
  for (const range of [18, 36]) {
    const length = clipEuropaRescueBeam(origin, identity, { range });
    assert.ok(length > range * 0.97 && length < range);
    for (const end of sampledEnds(origin, identity, length))
      assert.ok(
        end.distanceTo(origin) < range,
        "all rendered cone edges remain within the finite range",
      );
  }
  const front = wall(-8),
    far = wall(-23);
  for (const colliders of [
    [far, front],
    [front, far],
  ]) {
    const length = clipEuropaRescueBeam(origin, identity, { colliders });
    near(length, 7.68);
    for (const end of sampledEnds(origin, identity, length))
      assert.equal(castSegment(origin, end, colliders), null);
  }
  assert.equal(
    clipEuropaRescueBeam(origin, identity, { colliders: [wall(0)] }),
    0,
  );
});

test("An off-axis edge-only obstacle clips the actual emitted cone, rather than mistaking slanted ray distance for axial length", () => {
  const origin = new THREE.Vector3(0, 10, 0),
    colliders = [wall(-28.05, { x: 4, halfSize: { x: 0.15, y: 1, z: 0.05 } })];
  assert.equal(
    castSegment(origin, new THREE.Vector3(0, 10, -36), colliders),
    null,
    "the centre ray alone misses the side obstruction",
  );
  const length = clipEuropaRescueBeam(origin, identity, { colliders });
  near(length, 27.88);
  for (const end of sampledEnds(origin, identity, length))
    assert.equal(
      castSegment(origin, end, colliders),
      null,
      "each actually rendered edge remains before its sampled obstruction",
    );
});

test("Static clipping is rigid-transform invariant for a pitched and turned capsule", () => {
  const rotation = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.23, Math.PI / 2, 0.11),
    ),
    origin = new THREE.Vector3(40, -35, 90);
  const base = wall(-11),
    relative = new THREE.Vector3(base.x, base.y - 10, base.z)
      .applyQuaternion(rotation)
      .add(origin);
  const transformed = {
    ...base,
    x: relative.x,
    y: relative.y,
    z: relative.z,
    rotation,
  };
  const length = clipEuropaRescueBeam(origin, rotation, {
    colliders: [transformed],
  });
  near(length, 10.68);
  for (const end of sampledEnds(origin, rotation, length))
    assert.equal(castSegment(origin, end, [transformed]), null);
});

test("Real terrain clips the lower cone edge before the flat seabed and precedes a farther building", () => {
  const origin = new THREE.Vector3(0, 10, 0),
    rotation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -Math.PI / 4,
    );
  const heightAt = () => 0,
    far = wall(-29, { y: -12, halfSize: { x: 15, y: 15, z: 0.2 } });
  const length = clipEuropaRescueBeam(origin, rotation, {
    colliders: [far],
    heightAt,
  });
  assert.ok(length > 11 && length < 13);
  for (const end of sampledEnds(origin, rotation, length))
    assert.ok(
      end.y > heightAt(end.x, end.z) + 0.08,
      "visible finite cone ends above the actual floor",
    );
  assert.equal(
    clipEuropaRescueBeam(new THREE.Vector3(0, 0, 0), identity, { heightAt }),
    0,
  );
});

test("Feedback stays beside the physical capsule, owns a fixed bounded pool, and keeps one no-shadow spotlight slot", () => {
  const { parent, capsuleGroup, feedback } = fixture();
  try {
    assert.equal(feedback.root.parent, parent);
    assert.notEqual(feedback.root.parent, capsuleGroup);
    assert.equal(capsuleGroup.children.length, 0);
    assert.equal(feedback.root.userData.visualOnly, true);
    const lights = [];
    feedback.root.traverse((node) => {
      if (node.isLight) lights.push(node);
    });
    assert.equal(lights.length, 1);
    assert.ok(lights[0].isSpotLight);
    assert.equal(lights[0].castShadow, false);
    assert.equal(lights[0].intensity, 0);
    assert.equal(lights[0].visible, true);
    assert.equal(feedback.beams.length, 2);
    assert.equal(feedback.jets.length, 2);
    assert.equal(feedback.bubbles.geometry.attributes.position.count, 24);
    assert.equal(feedback.beams[0].geometry, feedback.beams[1].geometry);
    assert.equal(feedback.beams[0].material, feedback.beams[1].material);
    const initial = meshes(feedback.root),
      children = feedback.root.children.slice();
    for (let i = 0; i < 80; i++) {
      capsuleGroup.position.x += 0.1;
      capsuleGroup.quaternion.setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        i * 0.03,
      );
      feedback.update(
        { phase: "escort" },
        {
          dt: 1 / 60,
          motion: { speed: i % 2 ? 16 : 0, thrust: i % 2 ? 1 : 0 },
        },
      );
    }
    const after = meshes(feedback.root);
    assert.deepEqual(after.geometry, initial.geometry);
    assert.deepEqual(after.material, initial.material);
    assert.deepEqual(after.texture, initial.texture);
    assert.deepEqual(feedback.root.children, children);
    assert.deepEqual(
      feedback.root.position.toArray(),
      capsuleGroup.position.toArray(),
    );
    assert.deepEqual(
      feedback.root.quaternion.toArray(),
      capsuleGroup.quaternion.toArray(),
    );
  } finally {
    feedback.dispose();
  }
});

test("Measured resolved displacement controls propulsion while stopped or blocked capsules retain only searchlights", () => {
  const { feedback } = fixture();
  try {
    const measure = (speed) =>
      measureEuropaRescueMotion({
        previous: { x: 0, y: 0, z: 0 },
        position: { x: 0, y: 0, z: -speed * 0.1 },
        dt: 0.1,
        phase: "escort",
        active: true,
      });
    feedback.update({ phase: "escort" }, { dt: 0.1, motion: measure(8) });
    const slow = displayed(feedback);
    assert.equal(slow.snapshot.speed, 8);
    assert.equal(slow.snapshot.thrust, 0.5);
    assert.equal(slow.snapshot.mode, "driving");
    assert.equal(slow.snapshot.bubbleCount, 24);
    assert.ok(slow.jets.every((j) => j.visible));
    assert.ok(slow.lamp.intensity > 0);
    feedback.update({ phase: "escort" }, { dt: 0.1, motion: measure(16) });
    const fast = displayed(feedback);
    assert.ok(fast.jets[0].scale[2] > slow.jets[0].scale[2]);
    assert.ok(fast.jets[0].opacity > slow.jets[0].opacity);
    feedback.update({ phase: "escort" }, { dt: 0.1, motion: measure(0) });
    const stopped = displayed(feedback);
    assert.equal(stopped.snapshot.speed, 0);
    assert.equal(stopped.snapshot.thrust, 0);
    assert.equal(stopped.snapshot.mode, "holding");
    assert.ok(stopped.jets.every((j) => !j.visible));
    assert.equal(stopped.bubbles.visible, false);
    assert.ok(stopped.beams.every((b) => b.visible));
  } finally {
    feedback.dispose();
  }
});

test("Paused zero-dt redraws freeze the displayed state, clipping, wake vertices and active clock", () => {
  const { feedback } = fixture();
  try {
    feedback.update(
      { phase: "escort" },
      { dt: 0.2, motion: { speed: 12, thrust: 0.75 } },
    );
    const before = displayed(feedback);
    for (let i = 0; i < 12; i++)
      feedback.update(
        { phase: "escort" },
        {
          dt: 0,
          active: false,
          motion: { speed: 0, thrust: 0 },
          reducedMotion: false,
        },
      );
    assert.deepEqual(displayed(feedback), before);
    const copy = feedback.snapshot();
    copy.beamLengths[0] = 999;
    assert.notEqual(feedback.snapshot().beamLengths[0], 999);
  } finally {
    feedback.dispose();
  }
});

test("Reduced motion suppresses the bounded bubble wake while keeping actual propulsion and route illumination", () => {
  const { feedback } = fixture();
  try {
    feedback.update(
      { phase: "escort" },
      { dt: 0.1, motion: { speed: 16, thrust: 1 }, reducedMotion: true },
    );
    assert.equal(feedback.bubbles.visible, false);
    assert.equal(feedback.snapshot().bubbleCount, 0);
    assert.ok(feedback.jets.every((m) => m.visible));
    assert.ok(feedback.beams.every((m) => m.visible));
    assert.ok(feedback.lamp.intensity > 0);
  } finally {
    feedback.dispose();
  }
});

test("Terminal transitions and reset immediately extinguish propulsion, wake and illumination even on a zero-dt frame", () => {
  const { feedback } = fixture();
  try {
    for (const phase of ["rescued", "failed"]) {
      feedback.update(
        { phase: "escort" },
        { dt: 0.1, motion: { speed: 16, thrust: 1 } },
      );
      const clock = feedback.snapshot().clock;
      feedback.update({ phase }, { dt: 0, motion: { speed: 16, thrust: 1 } });
      const end = feedback.snapshot();
      assert.equal(end.clock, clock);
      assert.equal(end.thrust, 0);
      assert.equal(end.speed, 0);
      assert.equal(end.bubbleCount, 0);
      assert.equal(end.lightIntensity, 0);
      assert.ok(feedback.jets.every((m) => !m.visible));
      assert.ok(feedback.beams.every((m) => !m.visible));
      assert.equal(feedback.bubbles.visible, false);
      feedback.reset();
      assert.deepEqual(feedback.snapshot(), {
        speed: 0,
        thrust: 0,
        clock: 0,
        phase: "idle",
        mode: "off",
        beamLengths: [0, 0],
        lightIntensity: 0,
        bubbleCount: 0,
      });
      assert.equal(feedback.lamp.intensity, 0);
    }
  } finally {
    feedback.dispose();
  }
});

test("Effect disposal is idempotent and destroys each private geometry/material/map once without touching capsule or world contacts", () => {
  const colliders = [wall(-20)],
    { parent, capsuleGroup, feedback } = fixture({ colliders }),
    copy = JSON.stringify(colliders),
    owned = meshes(feedback.root);
  let disposals = 0;
  for (const resource of [
    ...owned.geometry,
    ...owned.material,
    ...owned.texture,
  ])
    resource.addEventListener("dispose", () => disposals++);
  feedback.update(
    { phase: "escort" },
    { dt: 0.1, motion: { speed: 16, thrust: 1 } },
  );
  feedback.dispose();
  feedback.dispose();
  assert.equal(
    disposals,
    owned.geometry.size + owned.material.size + owned.texture.size,
  );
  assert.equal(feedback.root.parent, null);
  assert.equal(capsuleGroup.parent, parent);
  assert.equal(JSON.stringify(colliders), copy);
  feedback.update(
    { phase: "escort" },
    { dt: 0.1, motion: { speed: 8, thrust: 0.5 } },
  );
  assert.equal(
    disposals,
    owned.geometry.size + owned.material.size + owned.texture.size,
  );
});

test("Rendered beam vertices stay forward and before a real wall, and the spotlight target follows the capsule's physical heading", () => {
  const colliders = [wall(-20)],
    { parent, capsuleGroup, feedback } = fixture({ colliders });
  try {
    capsuleGroup.position.set(0, 10, 0);
    feedback.update({ phase: "boarding" }, { dt: 0.1 });
    parent.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    for (const beam of feedback.beams) {
      const origin = beam.getWorldPosition(new THREE.Vector3()),
        vertices = beam.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        p.fromBufferAttribute(vertices, i);
        beam.localToWorld(p);
        assert.ok(
          p.z <= origin.z + 1e-6,
          "actual cone geometry extends from its light only toward the front",
        );
        assert.ok(p.distanceTo(origin) < 36);
        assert.equal(
          castSegment(origin, p, colliders),
          null,
          "actual rendered cone mesh does not extend through its nearest sampled wall",
        );
      }
    }
    capsuleGroup.quaternion.setFromEuler(new THREE.Euler(0.22, 0.8, -0.17));
    feedback.update(
      { phase: "escort" },
      { dt: 0.1, motion: { speed: 8, thrust: 0.5 } },
    );
    parent.updateMatrixWorld(true);
    const origin = feedback.lamp.getWorldPosition(new THREE.Vector3()),
      target = feedback.lamp.target.getWorldPosition(new THREE.Vector3());
    const direction = target.sub(origin).normalize(),
      forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
        capsuleGroup.getWorldQuaternion(new THREE.Quaternion()),
      );
    near(direction.dot(forward), 1);
  } finally {
    feedback.dispose();
  }
});

test("The private16px bubble map has a finite white RGBA disc with transparent corners and a smooth radial alpha falloff", () => {
  const { feedback } = fixture();
  try {
    const map = feedback.bubbles.material.map;
    assert.equal(map.isDataTexture, true);
    assert.equal(map.format, THREE.RGBAFormat);
    assert.equal(map.type, THREE.UnsignedByteType);
    const { data, width, height } = map.image;
    assert.equal(width, 16);
    assert.equal(height, 16);
    assert.ok(data instanceof Uint8Array);
    assert.equal(data.byteLength, 1024);
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    let positive = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        assert.deepEqual(
          Array.from(data.subarray(offset, offset + 3)),
          [255, 255, 255],
        );
        if (alpha(x, y) > 0) positive++;
        assert.equal(alpha(x, y), alpha(width - 1 - x, y));
        assert.equal(alpha(x, y), alpha(x, height - 1 - y));
        assert.equal(alpha(x, y), alpha(y, x));
      }
    for (const [x, y] of [
      [0, 0],
      [0, 15],
      [15, 0],
      [15, 15],
    ])
      assert.equal(
        alpha(x, y),
        0,
        "the square sprite's corners must be invisible",
      );
    assert.ok(alpha(7, 7) > 200);
    assert.ok(alpha(0, 7) < 20);
    assert.ok(
      positive > width * height * 0.6 && positive < width * height * 0.9,
    );
    let last = 0;
    for (let y = 0; y < 8; y++) {
      assert.ok(alpha(7, y) >= last);
      last = alpha(7, y);
    }
    const different = new Set(Array.from(data).filter((_, i) => i % 4 === 3));
    assert.ok(
      different.size > 12,
      "an antialiased disc needs multiple translucent falloff levels",
    );
    assert.equal(feedback.bubbles.material.depthWrite, false);
  } finally {
    feedback.dispose();
  }
});

test("Bubble maps and their1024byte pixels are private, remain static across motion/reset, and dispose exactly once per effect owner", () => {
  const a = fixture(),
    b = fixture(),
    am = a.feedback.bubbles.material.map,
    bm = b.feedback.bubbles.material.map;
  const data = am.image.data,
    pixels = data.slice(),
    version = am.version;
  let disposedA = 0,
    disposedB = 0;
  am.addEventListener("dispose", () => disposedA++);
  bm.addEventListener("dispose", () => disposedB++);
  try {
    assert.notEqual(am, bm);
    assert.notEqual(data, bm.image.data);
    assert.deepEqual(data, bm.image.data);
    for (let i = 0; i < 100; i++) {
      a.feedback.update(
        { phase: "escort" },
        {
          dt: 1 / 60,
          motion: { speed: i % 2 ? 16 : 4, thrust: i % 2 ? 1 : 0.25 },
          reducedMotion: i % 3 === 0,
        },
      );
      if (i % 10 === 0) a.feedback.reset();
      assert.equal(a.feedback.bubbles.material.map, am);
      assert.equal(am.image.data, data);
      assert.equal(am.version, version);
      assert.deepEqual(data, pixels);
    }
    a.feedback.dispose();
    a.feedback.dispose();
    assert.equal(disposedA, 1);
    assert.equal(disposedB, 0);
    b.feedback.update(
      { phase: "escort" },
      { dt: 0.1, motion: { speed: 16, thrust: 1 } },
    );
    assert.equal(b.feedback.bubbles.material.map, bm);
    assert.equal(b.feedback.bubbles.visible, true);
    assert.deepEqual(bm.image.data, pixels);
    b.feedback.dispose();
    b.feedback.dispose();
    assert.equal(disposedB, 1);
  } finally {
    a.feedback.dispose();
    b.feedback.dispose();
  }
});
