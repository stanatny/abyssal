import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createIpupiara } from "../src/creature_ipupiara_hf.js";
import { AMAZON_STALKER as C } from "../src/amazon_stalker_rules.js";

const v = new T.Vector3();
const selected = (mesh, predicate, limit = 60) => {
  const p = mesh.geometry.attributes.position,
    ids = [];
  for (let i = 0; i < p.count; i++)
    if (predicate(p.getX(i), p.getY(i), p.getZ(i), i)) ids.push(i);
  assert.ok(ids.length > 5, "The actual anatomical surface must exist");
  const step = Math.max(1, Math.floor(ids.length / limit));
  return ids.filter((_, i) => i % step === 0);
};
const points = (mesh, ids) =>
  ids.map((id) => mesh.getVertexPosition(id, new T.Vector3()));
const boneWeight = (indices, weights, vertex, bone) => {
  let result = 0;
  for (let i = 0; i < 4; i++)
    if (indices.array[vertex * 4 + i] === bone)
      result += weights.array[vertex * 4 + i];
  return result;
};

test("Ipupiara final visible length, aquatic geometry, weighted supports and seams are valid", () => {
  const root = createIpupiara(),
    { mesh, bones } = root.userData.motionRig;
  const g = mesh.geometry,
    p = g.attributes.position,
    w = g.attributes.skinWeight,
    ids = g.attributes.skinIndex;
  assert.equal(g.boundingBox.max.z - g.boundingBox.min.z, 1);
  root.scale.setScalar(C.length);
  root.updateMatrixWorld(true);
  assert.ok(
    Math.abs(new T.Box3().setFromObject(root).getSize(v).z - C.length) < 1e-5,
  );
  assert.ok(p.count > 20000 && g.index.count / 3 < 35000);
  const supports = new Uint32Array(bones.length),
    seams = new Map();
  for (let i = 0; i < p.count; i++) {
    assert.ok(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)));
    const weights = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)];
    const indices = [ids.getX(i), ids.getY(i), ids.getZ(i), ids.getW(i)];
    assert.ok(weights.every((x) => x >= 0));
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6);
    weights.forEach((weight, j) => {
      assert.ok(indices[j] < bones.length);
      if (weight > 0.05) supports[indices[j]]++;
    });
    const key = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    const binding = JSON.stringify([indices, weights]);
    if (seams.has(key))
      assert.equal(
        binding,
        seams.get(key),
        "Coincident UV seams must deform together",
      );
    else seams.set(key, binding);
  }
  assert.ok(
    supports.every((n) => n > 5),
    "Every anatomical support must move actual visible skin",
  );
  assert.equal(bones.length, 18);
  root.userData.dispose();
});

test("continuous real tail and pectoral motion preserve a stable swimming head and chest", () => {
  const root = createIpupiara(),
    { mesh } = root.userData.motionRig;
  const groups = {
    head: selected(
      mesh,
      (x, y, z) => z < -0.43 && y > 0.024 && Math.abs(x) < 0.04,
    ),
    chest: selected(
      mesh,
      (x, y, z) => z > -0.28 && z < -0.25 && Math.abs(x) < 0.06 && y < -0.08,
    ),
    leftFin: selected(mesh, (x, y, z) => x < -0.3 && y < -0.12 && z < -0.13),
    rightFin: selected(mesh, (x, y, z) => x > 0.3 && y < -0.12 && z < -0.13),
    tail: selected(mesh, (x, y, z) => z > 0.45),
  };
  root.userData.animate(0, 1);
  const baseline = Object.fromEntries(
    Object.entries(groups).map(([k, list]) => [k, points(mesh, list)]),
  );
  const excursion = Object.fromEntries(Object.keys(groups).map((k) => [k, 0]));
  for (let frame = 1; frame <= 180; frame++) {
    root.userData.animate(frame / 60, 1);
    for (const [name, list] of Object.entries(groups))
      for (let i = 0; i < list.length; i++)
        excursion[name] = Math.max(
          excursion[name],
          mesh.getVertexPosition(list[i], v).distanceTo(baseline[name][i]),
        );
  }
  assert.ok(excursion.head < 1e-7 && excursion.chest < 1e-7);
  assert.ok(
    excursion.leftFin > 0.01 &&
      excursion.rightFin > 0.01 &&
      excursion.tail > 0.025,
  );
  assert.deepEqual(root.position.toArray(), [0, 0, 0]);
  assert.deepEqual(root.quaternion.toArray(), [0, 0, 0, 1]);
  root.userData.dispose();
});

test("actual lower jaw closes during the true strike while upper fangs stay on their skull", () => {
  const root = createIpupiara(),
    { mesh, bones, head, jaw } = root.userData.motionRig;
  const ids = mesh.geometry.attributes.skinIndex,
    weights = mesh.geometry.attributes.skinWeight;
  const jawSkin = selected(
    mesh,
    (x, y, z, i) =>
      z < -0.44 && y < -0.027 && boneWeight(ids, weights, i, jaw) > 0.95,
  );
  const upperSkin = selected(
    mesh,
    (x, y, z, i) =>
      z < -0.45 &&
      Math.abs(x) < 0.035 &&
      y > 0.01 &&
      boneWeight(ids, weights, i, head) > 0.99,
  );
  const cheekSkin = selected(
    mesh,
    (x, y, z) => z < -0.405 && z > -0.43 && Math.abs(x) < 0.043 && y > 0.028,
  );
  const relative = (list) => {
    const inverse = bones[head].matrixWorld.clone().invert();
    return points(mesh, list).map((p) => p.applyMatrix4(inverse));
  };
  for (let i = 0; i <= 45; i++)
    root.userData.animate(i / 60, 0.8, {
      attack: 0.65,
      warning: true,
      striking: false,
    });
  const open = relative(jawSkin),
    upper = relative(upperSkin),
    cheeks = relative(cheekSkin);
  root.userData.animate(46 / 60, 0.8, {
    attack: 0.8,
    warning: false,
    striking: true,
  });
  root.userData.animate(47 / 60, 0.8, {
    attack: 0.82,
    warning: false,
    striking: true,
  });
  const closed = relative(jawSkin),
    upperAfter = relative(upperSkin);
  assert.ok(
    closed.reduce((s, p, i) => s + p.y - open[i].y, 0) / closed.length > 0.015,
    "Visible lower mouth must rise within the first two strike frames",
  );
  upperAfter.forEach((p, i) =>
    assert.ok(
      p.distanceTo(upper[i]) < 1e-6,
      "Upper jaw and tusks cannot follow the lower jaw",
    ),
  );
  relative(cheekSkin).forEach((p, i) =>
    assert.ok(
      p.distanceTo(cheeks[i]) < 1e-6,
      "High cheek surface cannot bind to the lower jaw",
    ),
  );
  const closedAngle = bones[jaw].rotation.x;
  for (let i = 48; i <= 60; i++)
    root.userData.animate(i / 60, 0.8, {
      attack: 0,
      warning: false,
      striking: false,
    });
  assert.ok(
    bones[jaw].rotation.x > 0.35 &&
      Math.abs(bones[jaw].rotation.x - closedAngle) < 0.035,
    "Post-strike must stay settled instead of reopening",
  );
  root.userData.dispose();
});

test("head, shield and fin transitions do not recreate stretched skin bridges", () => {
  const root = createIpupiara(),
    { mesh } = root.userData.motionRig;
  const p = mesh.geometry.attributes.position,
    indices = mesh.geometry.index.array;
  const deformed = new Float64Array(p.count * 3);
  for (const pose of [
    {},
    { turn: 1, pitch: 0.7 },
    { turn: -1, pitch: -0.7 },
    { attack: 0.65, warning: true, aimPitch: 0.32 },
    { attack: 0.85, striking: true, aimPitch: 0.32 },
    { stagger: true, aimPitch: -0.32 },
  ]) {
    root.userData.resetMotion();
    for (let i = 0; i <= 90; i++) root.userData.animate(i / 60, 1, pose);
    for (let i = 0; i < p.count; i++)
      mesh.getVertexPosition(i, v).toArray(deformed, i * 3);
    for (let i = 0; i < indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)];
        const before = Math.hypot(
          p.getX(a) - p.getX(b),
          p.getY(a) - p.getY(b),
          p.getZ(a) - p.getZ(b),
        );
        if (before < 0.0008) continue;
        const after = Math.hypot(
          deformed[a * 3] - deformed[b * 3],
          deformed[a * 3 + 1] - deformed[b * 3 + 1],
          deformed[a * 3 + 2] - deformed[b * 3 + 2],
        );
        assert.ok(
          after / before < 1.75,
          "Anatomical transitions must not pull adjacent skin into long bridges",
        );
      }
  }
  root.userData.dispose();
});

test("actual skinned extremes and real mouth anchors fit the configured full-size navigation envelope and surface case", () => {
  const root = createIpupiara(),
    { mesh } = root.userData.motionRig;
  const bound = root.userData.stalkerBounds;
  assert.equal(bound.radius, 0.42);
  root.userData.animate(0, 1);
  const cases = [
    { turn: 1, pitch: 0.7 },
    { turn: -1, pitch: -0.7 },
    { aimPitch: 0.32, attack: 0.65, warning: true },
    { aimPitch: 0.32, attack: 0.85, striking: true },
    { stagger: true, aimPitch: -0.32 },
  ];
  let time = 0;
  for (const pose of cases)
    for (let frame = 0; frame < 40; frame++) {
      time += 1 / 30;
      root.userData.animate(time, 1, pose);
      if (frame % 4) continue;
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, v);
        assert.ok(Math.hypot(v.x, v.y) < bound.radius);
        assert.ok(
          v.x >= bound.min.x &&
            v.x <= bound.max.x &&
            v.y >= bound.min.y &&
            v.y <= bound.max.y &&
            v.z >= bound.min.z &&
            v.z <= bound.max.z,
        );
      }
    }
  root.userData.resetMotion();
  root.scale.setScalar(C.length);
  root.position.y = -C.surfaceCentreDepth;
  for (let i = 0; i <= 120; i++)
    root.userData.animate(i / 60, 1, {
      aimPitch: 0.32,
      attack: 0.85,
      striking: true,
    });
  const anchors = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  assert.equal(root.userData.getAttackAnchors(anchors), anchors);
  assert.ok(anchors.every((p) => Number.isFinite(p.x + p.y + p.z)));
  assert.ok(Math.min(...anchors.map((p) => Math.abs(p.y - 3.55))) < 5.15);
  assert.ok(
    Math.abs(
      root.userData.getMouthQuaternion(new T.Quaternion()).length() - 1,
    ) < 1e-9,
  );
  root.userData.dispose();
});

test("actual front lip and lower-jaw surfaces remain covered by fitted mouth anchors at configured size", () => {
  const root = createIpupiara(),
    { mesh, jaw } = root.userData.motionRig,
    indices = mesh.geometry.attributes.skinIndex,
    weights = mesh.geometry.attributes.skinWeight;
  // 显式选取真实前唇与前下颚，不把宽泛的后颊空间掩码冒充牙齿分割。
  const frontLip = selected(
      mesh,
      (x, y, z) => z < -0.455 && Math.abs(x) < 0.055 && y > -0.06 && y < 0.055,
      Infinity,
    ),
    lowerJaw = selected(
      mesh,
      (x, y, z, i) =>
        z < -0.44 &&
        Math.abs(x) < 0.045 &&
        y > -0.06 &&
        y < -0.027 &&
        boneWeight(indices, weights, i, jaw) > 0.95,
      Infinity,
    );
  root.scale.setScalar(C.length);
  try {
    assert.ok(frontLip.length > 1000 && lowerJaw.length > 300);
    for (let frame = 0; frame <= 64; frame++) {
      const time = frame / 60,
        striking = time >= C.biteWarning;
      root.userData.animate(time, 1, {
        attack: Math.min(1, time / (C.biteWarning + C.biteDuration)),
        warning: !striking,
        striking,
        phase: "chase",
        phaseTime: time,
      });
      if (!striking) continue;
      const anchors = root.userData.getAttackAnchors();
      for (const id of [...frontLip, ...lowerJaw]) {
        mesh.getVertexPosition(id, v).applyMatrix4(mesh.matrixWorld);
        assert.ok(
          Math.min(...anchors.map((point) => point.distanceTo(v))) < 5.15,
          "Real front mouth skin must fit the unchanged smallest-player contact reach",
        );
      }
    }
  } finally {
    root.userData.dispose();
  }
});

test("pause, reset, shared immutable kit and independent skeleton disposal stay correct", () => {
  const a = createIpupiara(),
    b = createIpupiara();
  const ma = a.userData.motionRig.mesh,
    mb = b.userData.motionRig.mesh;
  assert.equal(ma.geometry, mb.geometry);
  assert.equal(ma.material, mb.material);
  assert.notEqual(ma.skeleton, mb.skeleton);
  const tail = selected(ma, (x, y, z) => z > 0.42);
  a.userData.animate(0, 1);
  a.userData.animate(1, 1, { turn: 0.8 });
  const before = points(ma, tail),
    other = points(mb, tail);
  for (let i = 0; i < 20; i++)
    a.userData.animate(1, 0, {
      attack: 0.85,
      striking: true,
      stagger: true,
      turn: -1,
    });
  points(ma, tail).forEach((p, i) =>
    assert.ok(p.distanceTo(before[i]) < 1e-12),
  );
  points(mb, tail).forEach((p, i) => assert.ok(p.distanceTo(other[i]) < 1e-12));
  a.userData.resetMotion();
  points(ma, tail).forEach((p, i) => assert.ok(p.distanceTo(other[i]) < 1e-12));
  ma.skeleton.computeBoneTexture();
  mb.skeleton.computeBoneTexture();
  let disposedA = 0,
    disposedB = 0;
  ma.skeleton.boneTexture.addEventListener("dispose", () => disposedA++);
  mb.skeleton.boneTexture.addEventListener("dispose", () => disposedB++);
  a.userData.disposeLocalMotion();
  a.userData.dispose();
  assert.equal(disposedA, 1);
  assert.equal(disposedB, 0);
  b.userData.animate(0, 0.7);
  b.userData.animate(0.5, 0.7);
  b.userData.dispose();
  assert.equal(disposedB, 1);
});
