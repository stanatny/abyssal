import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createBermudaOcean } from "../src/bermuda_ocean.js";
import { isPositionBlocked } from "../src/collision.js";

let ocean;
after(() => ocean?.dispose());
test("The enlarged volcanic colossus fits its den and its head, hind feet, back and tail have tangible surfaces", () => {
  ocean = createBermudaOcean(new T.Group());
  const titan = ocean.titan,
    cave = ocean.caves.records[0],
    mesh = titan.near;
  const point = new T.Vector3(),
    bounds = new T.Box3(),
    used = new Set(mesh.geometry.index.array);
  const witnesses = new Map();
  // Actual skinned vertices instead of the artist's authored extents or contact bounds.
  for (const i of used) {
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
    bounds.expandByPoint(point);
    assert.ok(
      cave.contains(point, -0.02),
      `Sleeping surface outside its den at ${point.toArray()}`,
    );
    assert.ok(
      point.y >= ocean.contactSurface(point.x, point.z) - 0.025,
      `Sleeping surface below terrain at ${point.toArray()}`,
    );
    for (const [label, axis, sign] of [
      ["tail", "x", -1],
      ["muzzle", "x", 1],
      ["northFoot", "z", 1],
      ["southFoot", "z", -1],
      ["crest", "y", 1],
    ]) {
      if (
        !witnesses.has(label) ||
        point[axis] * sign > witnesses.get(label)[axis] * sign
      )
        witnesses.set(label, point.clone());
    }
  }
  const dimensions = bounds.getSize(new T.Vector3());
  assert.ok(
    dimensions.x >= 420 && dimensions.z >= 195 && dimensions.y >= 120,
    dimensions.toArray().join(" × "),
  );
  assert.ok(
    dimensions.x / 30 >= 14,
    "At least fourteen maximum-length adults fit nose to tail",
  );
  for (const [label, at] of witnesses) {
    const colliders = ocean.dynamicContacts(at, at, {
      radius: 0.25,
      padding: 0,
    });
    assert.ok(
      isPositionBlocked(at, { radius: 0.25, colliders }),
      `${label} surface must block a player at the rendered skin`,
    );
  }
});

test("Neither level of the sleeping skin cuts across the actual joined cave shell", () => {
  ocean ??= createBermudaOcean(new T.Group());
  const shell = ocean.caves.records[0].shell.geometry;
  const buckets = new Map(),
    ray = new T.Ray(),
    hit = new T.Vector3();
  function eachTile(bounds, visit) {
    for (
      let x = Math.floor(bounds.min.x / 12);
      x <= Math.floor(bounds.max.x / 12);
      x++
    )
      for (
        let z = Math.floor(bounds.min.z / 12);
        z <= Math.floor(bounds.max.z / 12);
        z++
      )
        visit(x + "," + z);
  }
  for (let i = 0; i < shell.index.count; i += 3) {
    const face = [i, i + 1, i + 2].map((j) =>
      new T.Vector3().fromBufferAttribute(
        shell.attributes.position,
        shell.index.getX(j),
      ),
    );
    eachTile(new T.Box3().setFromPoints(face), (tile) => {
      if (!buckets.has(tile)) buckets.set(tile, []);
      buckets.get(tile).push(face);
    });
  }
  const bounds = new T.Box3(),
    stop = new T.Vector3();
  for (const mesh of [ocean.titan.near, ocean.titan.far]) {
    const index = mesh.geometry.index.array;
    const vertices = Array.from(
      { length: mesh.geometry.attributes.position.count },
      (_, i) =>
        mesh
          .getVertexPosition(i, new T.Vector3())
          .applyMatrix4(mesh.matrixWorld),
    );
    for (let i = 0; i < index.length; i += 3)
      for (let k = 0; k < 3; k++) {
        ray.origin.copy(vertices[index[i + k]]);
        stop.copy(vertices[index[i + ((k + 1) % 3)]]);
        const length = ray.direction.subVectors(stop, ray.origin).length();
        if (length < 1e-5) continue;
        ray.direction.normalize();
        bounds.makeEmpty().expandByPoint(ray.origin).expandByPoint(stop);
        eachTile(bounds, (tile) => {
          for (const face of buckets.get(tile) ?? []) {
            if (!ray.intersectTriangle(...face, false, hit)) continue;
            assert.ok(
              hit.distanceTo(ray.origin) > length + 1e-7,
              mesh.name + " pierces the den at " + hit.toArray(),
            );
          }
        });
      }
  }
});

test("The opening jaw clears the actual seabed, wrist rock and cave through pitched and yawed fury poses", () => {
  ocean ??= createBermudaOcean(new T.Group());
  const titan = ocean.titan,
    mesh = titan.near,
    jaw = titan.front.bones.jaw,
    cave = ocean.caves.records[0];
  const joint = mesh.skeleton.bones.indexOf(jaw),
    skin = mesh.geometry.attributes.skinIndex;
  const indices = [...new Set(mesh.geometry.index.array)].filter(
    (i) => skin.getX(i) === joint,
  );
  assert.ok(indices.length > 1000);
  const p = new T.Vector3();
  for (const [phase, wakeElapsed] of [
    ["awakening", 1.8],
    ["charging", 4],
    ["breath", 7],
    ["cooldown", 8],
  ]) {
    titan.setPose({
      guardAmount: 0,
      relicHeld: true,
      sleeping: false,
      wakeElapsed,
      phase,
      phaseDuration: 3,
      remaining: 0.3,
      cycles: 1,
    });
    for (const yaw of [-0.17, 0, 0.17])
      for (const pitch of [-0.12, 0.12]) {
        titan.setBreathLean(yaw, pitch);
        for (const i of indices) {
          mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
          assert.ok(
            p.y >= ocean.contactSurface(p.x, p.z) + 0.15 && cave.contains(p, 0),
            `${phase} at (${yaw},${pitch}) puts jaw outside playable water at ${p.toArray()}`,
          );
        }
      }
  }
});
