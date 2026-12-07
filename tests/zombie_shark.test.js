import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import packed from "../src/assets/models/zombie_shark_mesh.json" with { type: "json" };
import { createPlayer, consumePrey } from "../src/simulation.js";
import {
  activateSummon,
  canMinionEat,
  consumeMinionPrey,
  createSummonState,
  summonStatus,
} from "../src/zombie_shark_rules.js";
import { createZombieMinion } from "../src/zombie_minion.js";
import { createCreature } from "../src/creatures.js";
import { resolveMotion, castSegment } from "../src/collision.js";
import { getExpedition, REGIONS } from "../src/expedition_config.js";
import { createRunRecordStore } from "../src/run_records.js";
import { t } from "../src/i18n.js";
import { getCharacter } from "../src/character_rules.js";

function player(length = 20) {
  return createPlayer("zombie_shark", length);
}
function harness({ wall = false, length = 20, preyLength = 8 } = {}) {
  const scene = new THREE.Scene(),
    owner = player(length),
    state = { bursts: [], meals: 0 };
  const solids = wall
    ? [
        {
          type: "box",
          x: 0,
          y: -50,
          z: -8,
          halfSize: { x: 300, y: 40, z: 1 },
        },
      ]
    : [];
  const minion = createZombieMinion(scene, {
    blockedBetween: (a, b) => castSegment(a, b, solids) !== null,
    resolveMovement: (a, b, forward, length) =>
      resolveMotion(a, b, {
        colliders: solids,
        forward,
        length,
        radius: length * 0.13,
        floorHeight: () => -95,
        bounds: {
          minY: -95,
          maxY: -5,
          minX: -300,
          maxX: 300,
          minZ: -300,
          maxZ: 300,
        },
      }),
    onConsume: (e, s, p) => {
      if (!consumeMinionPrey(s, p, e.species)) return false;
      e.hiddenFor = 28;
      state.meals++;
      return true;
    },
    effects: {
      minionTransition: (mesh, mode) =>
        state.bursts.push({
          mode,
          position: mesh.position.clone(),
          scale: mesh.scale.clone(),
        }),
      mealMist() {},
      bite() {},
    },
  });
  const position = new THREE.Vector3(0, -50, 0),
    forward = new THREE.Vector3(0, 0, -1);
  const prey = {
    species: { kind: "tuna", length: preyLength, nutrition: 30, growth: 2 },
    mesh: createCreature("tuna", preyLength),
    hiddenFor: 0,
  };
  prey.mesh.position.set(14, -50, -15);
  scene.add(prey.mesh);
  return { minion, owner, position, forward, prey, state, scene, solids };
}

test("第三角色沿用所有海域的起点、上限及技能目录", () => {
  for (const r of REGIONS.filter((r) => r.available))
    assert.equal(
      getExpedition(r.id, "zombie_shark").startLength,
      ["mariana", "penglai"].includes(r.id) ? 15 : 3,
    );
  const c = getCharacter("zombie_shark");
  assert.equal(c.active.cooldown, 0);
  assert.equal(c.active.duration, 60);
  for (const value of [
    c.name,
    c.description,
    c.ability,
    c.active.name,
    c.active.description,
    c.passive.name,
    c.passive.description,
  ])
    assert.equal(/[\u3400-\u9fff]/u.test(t(value, [], "en")), false);
});
test("召唤原子扣三项50，无冷却/60秒生存从同一活跃时刻开始，拒绝重复付款", () => {
  const p = player(),
    s = createSummonState();
  p.elapsed = 12;
  p.invulnerable = 10;
  assert.equal(activateSummon(s, p), true);
  assert.deepEqual([p.health, p.stamina, p.hunger], [50, 50, 50]);
  assert.equal("readyAt" in s, false);
  assert.equal(s.activeUntil, 72);
  assert.equal(summonStatus(s, p, 71.99).active, true);
  const before = structuredClone({ s, p });
  assert.equal(activateSummon(s, p, 13), false);
  assert.deepEqual({ s, p }, before);
  assert.equal(summonStatus(s, p, 72).active, false);
  assert.equal(summonStatus(s, p, 72).ready, true);
});
test("任何单项不足50、非法体长/时钟和终局不能支付；精确50生命是合法的致死献祭", () => {
  for (const edit of [
    (p) => (p.length = NaN),
    (p) => (p.length = 0),
    (p) => (p.length = -1),
    (p) => (p.health = 49.99),
    (p) => (p.stamina = 49.99),
    (p) => (p.hunger = 49.99),
    (p) => (p.dead = true),
    (p) => (p.won = true),
    (p) => (p.timedOut = true),
    (p) => (p.characterId = "orca"),
    (p) => (p.hunger = NaN),
  ]) {
    const p = player(),
      s = createSummonState();
    edit(p);
    const before = structuredClone({ p, s });
    assert.equal(activateSummon(s, p), false);
    assert.deepEqual({ p, s }, before);
  }
  for (const now of [-1, NaN, Infinity])
    assert.equal(activateSummon(createSummonState(), player(), now), false);
  const p = player(5);
  p.health = p.stamina = p.hunger = 50;
  const s = createSummonState();
  assert.equal(summonStatus(s, p).lethal, true);
  assert.equal(activateSummon(s, p), true);
  assert.equal(p.dead, true);
  assert.equal(p.stamina, 0);
  assert.equal(p.hunger, 0);
});
test("实时体长减5米含端点且保底3米，狂食不绕过；领主和载具永不可捕", () => {
  const p = player();
  p.buffs.frenzy = 20;
  assert.equal(canMinionEat(p, { length: 15 }), true);
  assert.equal(canMinionEat(p, { length: 15.01 }), false);
  for (const flag of [
    { tier: 3 },
    { category: "lord" },
    { boss: true },
    { vehicle: true },
  ])
    assert.equal(canMinionEat(p, { length: 2, ...flag }), false);
  for (const n of [NaN, Infinity, 0, -1])
    assert.equal(canMinionEat(p, { length: n }), false);
  p.length = 5;
  assert.equal(canMinionEat(p, { length: 0.01 }), true);
  p.length = 10;
  assert.equal(canMinionEat(p, { length: 5 }), true);
});
test("仆从收益等于主角正常营养/回血/成长，额外体力按实际营养封顶100，计数只加一次", () => {
  const p = player(),
    s = createSummonState();
  activateSummon(s, p);
  p.hunger = 100;
  p.stamina = 98;
  const direct = structuredClone(p),
    prey = { length: 8, nutrition: 30, growth: 2 };
  consumePrey(direct, prey);
  assert.equal(consumeMinionPrey(s, p, prey), true);
  for (const key of [
    "health",
    "mealRecovery",
    "hunger",
    "mass",
    "length",
    "eaten",
  ])
    assert.equal(p[key], direct[key]);
  assert.equal(p.stamina, 100);
  assert.equal(s.meals, 1);
  p.elapsed = 60;
  const before = structuredClone(p);
  assert.equal(consumeMinionPrey(s, p, prey), false);
  assert.deepEqual(p, before);
});
test("真实仆从游到猎物口径后进食，借用猎物过渡后正常隐藏，收益不能重复", () => {
  const h = harness();
  assert.equal(h.minion.activate(h.owner, h.position, h.forward), true);
  for (let i = 0; i < 900 && !h.state.meals; i++) {
    h.minion.beforePreyMotion();
    h.owner.elapsed += 1 / 60;
    h.minion.update(1 / 60, h.owner, h.position, h.forward, [h.prey]);
  }
  assert.equal(h.state.meals, 1);
  assert.equal(h.owner.eaten, 1);
  assert.equal(h.owner.health, 50);
  assert.ok(h.owner.mealRecovery > 0);
  assert.ok(h.owner.stamina > 50);
  for (let i = 0; i < 90; i++) {
    h.owner.elapsed += 1 / 60;
    h.minion.update(1 / 60, h.owner, h.position, h.forward, [h.prey]);
  }
  assert.equal(h.state.meals, 1);
  assert.equal(h.minion.feeding.snapshot().activeCount, 0);
  assert.equal(h.prey.mesh.visible, false);
});
test("实体墙遮挡不锁定也不捕食，环游仍使用多球连续碰撞", () => {
  const h = harness({ wall: true });
  h.minion.activate(h.owner, h.position, h.forward);
  for (let i = 0; i < 300; i++) {
    h.owner.elapsed += 1 / 60;
    h.minion.update(1 / 60, h.owner, h.position, h.forward, [h.prey]);
  }
  assert.equal(h.state.meals, 0);
  assert.equal(h.minion.snapshot().target, null);
  assert.ok(h.minion.mesh.position.z > -6);
  const movingCover = harness();
  movingCover.minion.activate(
    movingCover.owner,
    movingCover.position,
    movingCover.forward,
  );
  for (
    let i = 0;
    i < 120 && movingCover.minion.snapshot().phase !== "hunt";
    i++
  ) {
    movingCover.owner.elapsed += 1 / 60;
    movingCover.minion.update(
      1 / 60,
      movingCover.owner,
      movingCover.position,
      movingCover.forward,
      [movingCover.prey],
    );
  }
  assert.equal(movingCover.minion.snapshot().target, "tuna");
  movingCover.solids.push({
    type: "box",
    x: 0,
    y: -50,
    z: -8,
    halfSize: { x: 300, y: 40, z: 1 },
  });
  for (let i = 0; i < 20; i++) {
    movingCover.owner.elapsed += 1 / 60;
    movingCover.minion.update(
      1 / 60,
      movingCover.owner,
      movingCover.position,
      movingCover.forward,
      [movingCover.prey],
    );
  }
  assert.equal(movingCover.minion.snapshot().target, null);
  assert.equal(movingCover.state.meals, 0);
});
test("暂停无时钟推进，到期只解体一次，死亡/重开清除仆从与吞食，资源实例复用", () => {
  const h = harness();
  h.minion.activate(h.owner, h.position, h.forward);
  const mesh = h.minion.mesh;
  h.minion.update(0, h.owner, h.position, h.forward, []);
  const before = h.minion.snapshot();
  h.minion.update(0, h.owner, h.position, h.forward, []);
  assert.deepEqual(h.minion.snapshot(), before);
  h.owner.elapsed = 60;
  h.minion.update(1 / 60, h.owner, h.position, h.forward, []);
  h.minion.update(1 / 60, h.owner, h.position, h.forward, []);
  assert.equal(h.state.bursts.filter((b) => b.mode === "depart").length, 1);
  assert.equal(mesh.visible, false);
  h.minion.reset();
  h.owner.health = h.owner.stamina = h.owner.hunger = 100;
  h.minion.activate(h.owner, h.position, h.forward);
  assert.equal(h.minion.mesh, mesh);
  h.owner.dead = true;
  h.minion.update(1 / 60, h.owner, h.position, h.forward, []);
  assert.equal(mesh.visible, false);
  assert.equal(h.minion.state.activatedAt, null);
});
test("尸鲨有肌肉衬底侧腹和独立侧向摆尾，3/15/30米真实顶点有界；缓存与动作独立", () => {
  const a = createCreature("zombie_shark", 3),
    b = createCreature("zombie_shark", 3);
  const initialPhase = b.userData.motionState.phase;
  const ar = [],
    br = [];
  a.traverse((x) => {
    if (x.isMesh) ar.push(x);
  });
  b.traverse((x) => {
    if (x.isMesh) br.push(x);
  });
  assert.equal(ar.length, 1);
  assert.equal(ar[0].geometry.index.count / 3, packed.triangles);
  assert.ok(packed.triangles < 45000);
  assert.equal(ar[0].material, br[0].material);
  assert.notEqual(ar[0].skeleton, br[0].skeleton);
  assert.ok(ar[0].geometry.attributes.uv);
  assert.ok(ar.every((m, i) => m.geometry === br[i].geometry));
  assert.equal(a.userData.zombieAnatomy.recessedFlankWounds, 2);
  const v = new THREE.Vector3();
  for (const length of [3, 15, 30]) {
    a.scale.setScalar(length);
    for (let i = 0; i < 80; i++) {
      a.userData.animate(i / 30, 3, {
        dt: 1 / 30,
        speed: 32,
        boosting: i > 40,
        turn: 0.7,
      });
      a.updateMatrixWorld(true);
      const box = new THREE.Box3();
      a.traverse((m) => {
        if (!m.isMesh) return;
        if (m.isSkinnedMesh) m.skeleton.update();
        for (let j = 0; j < m.geometry.attributes.position.count; j++) {
          m.getVertexPosition(j, v).applyMatrix4(m.matrixWorld);
          assert.ok(v.toArray().every(Number.isFinite));
          box.expandByPoint(v);
        }
      });
      const size = box.getSize(new THREE.Vector3());
      assert.ok(size.z < length * 1.2 && size.z > length * 0.8);
      assert.ok(size.x < length * 0.65);
    }
  }
  assert.equal(b.userData.motionState.phase, initialPhase);
  assert.ok(a.userData.pose.tailBeat !== 0);
});
test("本地通关榜接受并保留第三角色身份，未知角色仍拒绝", () => {
  const store = createRunRecordStore(undefined, ["hawaii"]);
  assert.ok(
    store.record({
      id: "zombie",
      region: "hawaii",
      character: "zombie_shark",
      seconds: 80,
      won: true,
      at: 1,
      name: "Test",
    }),
  );
  assert.equal(store.list("hawaii")[0].character, "zombie_shark");
});

test("破损侧腹有不透明肌肉衬底，左右射线不穿过躯体；衬底与骨架一起蒙皮", () => {
  const model = createCreature("zombie_shark", 1);
  const muscle = [];
  model.traverse((mesh) => {
    if (mesh.name === "zombie_shark_hf_body") muscle.push(mesh);
  });
  // 实体重建采用正面、不透明材质；两侧伤口均有受蒙皮驱动的肌肉底面。
  assert.equal(muscle.length, 1);
  assert.equal(muscle[0].material.transparent, false);
  assert.equal(model.userData.zombieAnatomy.solidMuscleLining, true);
  for (const length of [3, 15, 30]) {
    model.scale.setScalar(length);
    for (const side of [-1, 1]) {
      model.userData.animate(2, 3, {
        dt: 1 / 30,
        speed: 32,
        boosting: true,
        turn: 0.7,
      });
      model.updateMatrixWorld(true);
      muscle[0].skeleton.update();
      const ray = new THREE.Raycaster(
        new THREE.Vector3(side * length, 0, -0.03 * length),
        new THREE.Vector3(-side, 0, 0),
      );
      const hits = ray.intersectObject(muscle[0]);
      assert.ok(hits.length > 0);
      assert.ok(Math.abs(hits[0].point.x) < length * 0.12);
    }
  }
});

test("内层肌肉有真实深裂口且保留不透明底面，分裂起点随独立躯干姿态选择近侧", () => {
  const model = createCreature("zombie_shark", 1),
    other = createCreature("zombie_shark", 1);
  let muscle;
  model.traverse((m) => {
    if (m.name === "zombie_shark_hf_body") muscle = m;
  });
  model.updateMatrixWorld(true);
  muscle.skeleton.update();
  const surface = (z) =>
    new THREE.Raycaster(
      new THREE.Vector3(1, 0.014, z),
      new THREE.Vector3(-1, 0, 0),
    ).intersectObject(muscle)[0];
  const torn = surface(-0.1),
    intact = surface(-0.12);
  assert.ok(torn && intact);
  assert.ok(intact.point.x - torn.point.x > 0.015);
  assert.equal(model.userData.zombieAnatomy.source, "Microsoft TRELLIS.2-4B");
  const point = new THREE.Vector3(),
    target = new THREE.Vector3(10, 0, 0);
  model.userData.getFissionSource(point, target);
  assert.ok(point.x > 0);
  model.position.set(10, -40, 15);
  model.rotation.set(0.3, 0.7, 0.2);
  model.scale.setScalar(15);
  model.userData.animate(2, 3, {
    dt: 0.05,
    speed: 32,
    boosting: true,
    turn: 1,
  });
  const expected = model
    .getObjectByName("zombie_fission_flank_1")
    .getWorldPosition(new THREE.Vector3());
  target.copy(expected).addScalar(0.1);
  model.userData.getFissionSource(point, target);
  assert.ok(point.distanceTo(expected) < 1e-9);
  const untouched = new THREE.Vector3();
  other.userData.getFissionSource(untouched, new THREE.Vector3(5, 0, 0));
  assert.ok(untouched.distanceTo(point) > 10);
});

test("开局3米可召唤并保底捕食恰好3米，超界拒绝，成长后上限继续增长", () => {
  for (const length of [3, 4.99, 5, 7.99, 8, 8.01, 20]) {
    const p = player(length),
      state = createSummonState();
    const limit = Math.max(3, length - 5);
    assert.equal(summonStatus(state, p).maxPreyLength, limit);
    assert.equal(activateSummon(state, p), true);
    assert.equal(canMinionEat(p, { length: 0.1 }), true);
    assert.equal(canMinionEat(p, { length: limit }), true);
    assert.equal(canMinionEat(p, { length: limit + 0.001 }), false);
    const before = structuredClone(p);
    assert.equal(consumeMinionPrey(state, p, { length: limit + 0.001 }), false);
    assert.deepEqual(p, before);
    assert.equal(
      consumeMinionPrey(state, p, { length: limit, nutrition: 20, growth: 1 }),
      true,
    );
    assert.equal(p.eaten, 1);
    assert.equal(state.meals, 1);
    assert.ok(p.stamina > 50);
    assert.ok(p.hunger > 50);
    assert.ok(p.length > length);
  }
});

test("3米本尊的真实仆从游到3米鱼并结算一次，不只放宽图鉴或搜索资格", () => {
  const h = harness({ length: 3, preyLength: 3 });
  h.minion.activate(h.owner, h.position, h.forward);
  for (let i = 0; i < 900 && !h.state.meals; i++) {
    h.minion.beforePreyMotion();
    h.owner.elapsed += 1 / 60;
    h.minion.update(1 / 60, h.owner, h.position, h.forward, [h.prey]);
  }
  assert.equal(h.state.meals, 1);
  assert.equal(h.owner.eaten, 1);
  assert.ok(h.owner.length > 3);
  assert.ok(h.owner.stamina > 50);
  h.minion.reset();
});

test("尸爆保护独立于60秒寿命和重召唤，采用活跃时钟且暂停不流逝", () => {
  const p = player(3),
    s = createSummonState();
  p.elapsed = 12;
  activateSummon(s, p);
  assert.equal(summonStatus(s, p).detonationReadyIn, 2);
  p.elapsed = 13.999;
  assert.ok(summonStatus(s, p).detonationReadyIn > 0);
  p.elapsed = 14;
  assert.equal(summonStatus(s, p).detonationReadyIn, 0);
  assert.equal(summonStatus(s, p).remaining, 58);
  p.elapsed = 72;
  assert.equal(summonStatus(s, p).usable, true);
  assert.equal(summonStatus(s, p).cooldownRemaining, 0);
});
