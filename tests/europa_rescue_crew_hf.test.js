import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { createEuropaRescueCrew } from "../src/europa_rescue_crew_hf.js";
const packed = JSON.parse(
  readFileSync(
    new URL(
      "../src/assets/models/europa_rescue_crew_hf_mesh.json",
      import.meta.url,
    ),
  ),
);
function surface(root) {
  root.updateMatrixWorld(true);
  const mesh = root.children.find((o) => o.isSkinnedMesh);
  mesh.skeleton.update();
  const points = [],
    p = new THREE.Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    points.push(p.clone());
  }
  return { mesh, points, bounds: new THREE.Box3().setFromPoints(points) };
}

test("Dedicated generated pressure-suit crew retains measured joints and a6500-triangle complete surface", () => {
  const root = createEuropaRescueCrew();
  try {
    const { mesh, points } = surface(root),
      w = mesh.geometry.attributes.skinWeight;
    assert.equal(mesh.geometry.index.count / 3, packed.triangles);
    assert.ok(packed.triangles <= 6500);
    assert.equal(Object.keys(root.userData.poseBones).length, 15);
    assert.ok(packed.rig.armHalfDepth > 0);
    for (let i = 0; i < points.length; i++)
      assert.ok(points[i].toArray().every(Number.isFinite));
    for (let i = 0; i < w.count; i++)
      assert.ok(
        Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-6,
      );
    assert.equal(root.userData.seatAnchor.lengthSq(), 0);
    assert.ok(!root.children.some((o) => o.name.includes("joint_sphere")));
  } finally {
    root.userData.dispose();
  }
});

test("Actual seated glove and boot surfaces remain attached throughout the complete restrained breath cycle", () => {
  const root = createEuropaRescueCrew(1.82);
  root.rotation.x = Math.PI / 2;
  try {
    const previous = new Map();
    let maximumStep = 0,
      maximumEdge = 0;
    for (let frame = 0; frame <= 120; frame++) {
      root.userData.animateBreathing((frame / 120) * 4.5, true, false);
      const { mesh, points, bounds } = surface(root);
      assert.ok(
        bounds.max.y < 0.97 && bounds.min.y > -0.63,
        JSON.stringify(bounds),
      );
      assert.ok(bounds.min.x > -0.31 && bounds.max.x < 0.31);
      assert.ok(bounds.min.z > -0.42 && bounds.max.z < 0.19);
      assert.ok(bounds.getSize(new THREE.Vector3()).x < 0.63);
      for (let i = 0; i < points.length; i += 31) {
        if (previous.has(i))
          maximumStep = Math.max(
            maximumStep,
            points[i].distanceTo(previous.get(i)),
          );
        previous.set(i, points[i]);
      }
      const indices = mesh.geometry.index.array;
      if (frame % 20 === 0)
        for (let i = 0; i < indices.length; i += 3)
          for (let j = 0; j < 3; j++)
            maximumEdge = Math.max(
              maximumEdge,
              points[indices[i + j]].distanceTo(
                points[indices[i + ((j + 1) % 3)]],
              ),
            );
    }
    assert.ok(maximumStep < 0.004);
    assert.ok(maximumEdge < 0.45, `stretched surface edge ${maximumEdge}`);
    const first = root.userData.poseBones.chest.quaternion.toArray();
    root.userData.animateBreathing(4.5, true, false);
    assert.deepEqual(root.userData.poseBones.chest.quaternion.toArray(), first);
  } finally {
    root.userData.dispose();
  }
});

test("Three crew share immutable generated resources while retaining independent skeletons and safe disposal", () => {
  const a = createEuropaRescueCrew(),
    b = createEuropaRescueCrew(),
    c = createEuropaRescueCrew();
  const am = surface(a).mesh,
    bm = surface(b).mesh,
    cm = surface(c).mesh;
  assert.equal(am.geometry, bm.geometry);
  assert.equal(am.material, cm.material);
  assert.notEqual(am.skeleton, bm.skeleton);
  let geometryDisposals = 0;
  am.geometry.addEventListener("dispose", () => geometryDisposals++);
  const before = b.userData.poseBones.chest.quaternion.toArray();
  a.userData.animateBreathing(1.2);
  assert.deepEqual(b.userData.poseBones.chest.quaternion.toArray(), before);
  a.userData.dispose();
  a.userData.dispose();
  assert.equal(geometryDisposals, 0);
  surface(b);
  b.userData.dispose();
  assert.equal(geometryDisposals, 0);
  c.userData.dispose();
  assert.equal(geometryDisposals, 1);
});

test("Actual generated face, gloves and short boots agree with the upright forward-facing seated frame", () => {
  const root = createEuropaRescueCrew(1.82);
  root.rotation.x = Math.PI / 2;
  try {
    const conversion = new THREE.Matrix4()
      .makeRotationY(packed.yaw)
      .multiply(new THREE.Matrix4().makeRotationX(packed.pitch));
    const face = new THREE.Vector3(0, 0, 1)
      .transformDirection(conversion)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    assert.ok(
      face.z < -0.999,
      "raw front+Z from actual front/back views must face the cockpit's -Z",
    );
    for (const steering of [false, true]) {
      root.userData.setRestraintPose({ steering });
      for (const time of [0, 0.8, 1.7, 3.2, 4.5]) {
        root.userData.animateBreathing(time);
        const { mesh, points } = surface(root),
          skin = mesh.geometry.attributes.skinIndex,
          w = mesh.geometry.attributes.skinWeight,
          rest = mesh.geometry.attributes.position;
        const head = root.userData.poseBones.head.getWorldPosition(
          new THREE.Vector3(),
        );
        let nose = 0,
          boot = 0,
          gloves = 0;
        const boots = new THREE.Box3(),
          hands = new THREE.Box3();
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          if (
            Math.abs(rest.getX(i)) < 0.017 &&
            rest.getZ(i) < -0.365 &&
            rest.getZ(i) > -0.43 &&
            rest.getY(i) < -0.035
          ) {
            nose++;
            assert.ok(p.z < head.z - 0.06);
          }
          for (let k = 0; k < 4; k++)
            if (w.getComponent(i, k) > 0.9) {
              const id = skin.getComponent(i, k);
              if ([11, 14].includes(id)) {
                boot++;
                boots.expandByPoint(p);
              }
              if ([5, 8].includes(id)) {
                gloves++;
                hands.expandByPoint(p);
              }
            }
        }
        assert.ok(nose > 100 && boot > 100 && gloves > 100);
        assert.ok(
          boots.min.y > -0.63 && boots.max.y < -0.45,
          "full boot skins remain below the fitted ankle, with no flippers",
        );
        assert.ok(
          boots.min.z < -0.35 && boots.max.z < -0.1,
          "actual boot toes face forward",
        );
        assert.ok(
          hands.min.z < -0.3 && hands.max.z < -0.15,
          "actual gloves stay in front of the torso",
        );
        assert.ok(
          hands.min.y > -0.12 && hands.max.y < 0.4,
          "restrained glove surface fits a lap or low steering control",
        );
      }
    }
  } finally {
    root.userData.dispose();
  }
});
