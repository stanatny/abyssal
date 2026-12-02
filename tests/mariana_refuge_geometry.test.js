import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createMarianaRefuge } from "../src/mariana_refuge.js";
import { createMarianaOcean } from "../src/mariana_ocean.js";
import {
  MARIANA_REFUGE,
  MARIANA_WORLD as W,
  marianaSeabedHeight,
} from "../src/mariana_config.js";
import {
  bodyRadius,
  isPositionBlocked,
  resolveMotion,
} from "../src/collision.js";
import { createStaticColliderGrid } from "../src/static_collider_grid.js";

// 支撑直接检查最终海域的渲染三角形，不以中心高度替代完整占地。
// 此海域与每项检查的独立避难所分离。
const terrain = createMarianaOcean(new THREE.Scene());
terrain.root.updateMatrixWorld(true);
const ground = terrain.root.getObjectByName("mariana_lowest_ground");
assert.ok(ground?.isMesh);
after(() => terrain.dispose());

function fixture() {
  const owned = new Set(),
    scene = new THREE.Scene(),
    refuge = createMarianaRefuge(scene, {
      keep: (resource) => (owned.add(resource), resource),
      heightAt: marianaSeabedHeight,
    });
  scene.updateMatrixWorld(true);
  return {
    ...refuge,
    scene,
    owned,
    dispose() {
      for (const resource of owned) resource.dispose();
      scene.clear();
    },
  };
}

function rayHeight(meshes, x, z, fromY) {
  const ray = new THREE.Raycaster(
    new THREE.Vector3(x, fromY, z),
    new THREE.Vector3(0, -1, 0),
  );
  return ray.intersectObjects(meshes, false)[0]?.point.y;
}

test("The arrival sphere, 32m lane and 20m turning loop remain clear in both directions", () => {
  const f = fixture();
  try {
    const center = new THREE.Vector3(
      MARIANA_REFUGE.x,
      MARIANA_REFUGE.y,
      MARIANA_REFUGE.z,
    );
    assert.equal(
      isPositionBlocked(center, {
        colliders: f.colliders,
        radius: MARIANA_REFUGE.radius,
      }),
      false,
    );
    const grid = createStaticColliderGrid(terrain.colliders),
      options = (forward) => ({
        colliders: grid.query,
        length: 32,
        radius: bodyRadius(32),
        forward,
        bounds: {
          minX: W.minX,
          maxX: W.maxX,
          minZ: W.minZ,
          maxZ: W.maxZ,
          minY: -W.maxDepth,
          maxY: 4,
        },
        floorHeight: (x, z) =>
          rayHeight([ground], x, z, -2600) + bodyRadius(32),
      });
    for (const y of [-2735, f.root.position.y + 16])
      for (const direction of [-1, 1]) {
        const from = new THREE.Vector3(0, y, direction > 0 ? -455 : -340),
          to = new THREE.Vector3(0, y, direction > 0 ? -340 : -455),
          result = resolveMotion(
            from,
            to,
            options(to.clone().sub(from).normalize()),
          );
        assert.equal(
          result.blocked,
          false,
          "uninterrupted full adult arrival lane",
        );
        assert.equal(result.stuck, false);
        assert.ok(
          new THREE.Vector3().copy(result.position).distanceTo(to) < 0.001,
        );
      }
    // 外圈每个位置都检查完整转向，不能仅沿有利的切线方向通过。
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2,
        point = center
          .clone()
          .add(
            new THREE.Vector3(Math.cos(angle) * 20, 0, Math.sin(angle) * 20),
          );
      for (let j = 0; j < 72; j++) {
        const yaw = (j / 72) * Math.PI * 2,
          forward = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
        assert.equal(
          isPositionBlocked(point, options(forward)),
          false,
          `adult turn ${i}/${j}`,
        );
      }
      for (const direction of [-1, 1]) {
        const next = angle + (direction * Math.PI * 2) / 72,
          target = center
            .clone()
            .add(
              new THREE.Vector3(Math.cos(next) * 20, 0, Math.sin(next) * 20),
            ),
          forward = target.clone().sub(point).normalize(),
          result = resolveMotion(point, target, options(forward));
        assert.equal(
          result.blocked,
          false,
          `adult loop travel ${i}/${direction}`,
        );
        assert.ok(
          new THREE.Vector3().copy(result.position).distanceTo(target) < 0.001,
        );
      }
    }
  } finally {
    f.dispose();
  }
});

test("The standard, tricorn, cutlass and open chest are on physical banks tied to the rendered sea floor", (t) => {
  const f = fixture();
  t.after(() => f.dispose());
  const mounds = f.root.children.filter((c) =>
    c.name.startsWith("doubloon_bank_"),
  );
  assert.ok(mounds.length >= 3);
  for (const [i, mound] of mounds.entries()) {
    const collider = f.colliders.find(
      (c) => c.id === "mariana_treasure_bank_" + i,
    );
    const center = mound.getWorldPosition(new THREE.Vector3());
    const hit = rayHeight([mound], center.x, center.z, center.y + 40);
    assert.ok(Math.abs(hit - (collider.y + collider.axes.y)) < 0.01);
    assert.ok(
      rayHeight([ground], center.x, center.z, center.y + 40) > center.y,
    );
  }
  for (const [name, id] of [
    ["captains_tricorn", "hat"],
    ["buried_cutlass", "cutlass"],
    ["pirate_standard", "staff"],
    ["galleon_strongbox", "chest"],
  ]) {
    const g = f.root.getObjectByName(name);
    assert.ok(g?.children.length > 1);
    const p = g.getWorldPosition(new THREE.Vector3()),
      top = rayHeight(mounds, p.x, p.z, p.y + 40);
    assert.ok(Number.isFinite(top));
    assert.ok(p.y <= top + 0.35 && top - p.y < 7);
    const collider = f.colliders.find((c) => c.id === "mariana_treasure_" + id);
    assert.ok(collider);
    assert.ok(
      isPositionBlocked(collider.a || collider, {
        colliders: [collider],
        radius: 0.5,
      }),
    );
  }
});
test("Loose coins and gems are instanced, cloth follows simulation time and resources are released", () => {
  const f = fixture(),
    flag = f.root.getObjectByName("torn_pirate_flag");
  const tally = new Map();
  f.root.traverse((n) => {
    for (const r of [n.geometry, n.material].filter(Boolean)) {
      if (tally.has(r)) continue;
      tally.set(r, 0);
      r.addEventListener("dispose", () => tally.set(r, tally.get(r) + 1));
    }
  });
  const coins = f.root.getObjectByName("spilled_pieces_of_eight"),
    gems = f.root.getObjectByName("spilled_jewels");
  assert.ok(coins.isInstancedMesh && coins.count > 300);
  assert.ok(gems.isInstancedMesh && gems.count > 20);
  const attrs = flag.geometry.attributes.position,
    points = () => Array.from(attrs.array);
  const p = { y: -2700 };
  f.update(1, p);
  const initial = points();
  f.update(1, p);
  assert.deepEqual(points(), initial);
  f.update(1.5, p);
  assert.notDeepEqual(points(), initial);
  const chestSurface = f.root.getObjectByName("galleon_strongbox").children[0];
  const shared = new Set([
    chestSurface.material,
    chestSurface.geometry,
    f.root.getObjectByName("galleon_strongbox").children[1].geometry,
  ]);
  f.dispose();
  for (const [r, n] of tally) assert.equal(n, shared.has(r) ? 0 : 1, r.name); // shared chest is still held by the integrated ocean.
  const last = points();
  f.update(2, p);
  assert.deepEqual(points(), last);
});
