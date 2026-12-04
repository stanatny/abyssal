import {
  floodAttackContact,
  floodPodPosition,
  POD_IMPACT,
} from "./mapinguari_attack_rules.js";
import {
  createRootjawAmbushFx,
  rootjawRushDistance,
  stalkRootjaw,
  rootjawFacesTarget,
  alignRootjawCharge,
} from "./rootjaw_ambush.js";
import {
  createFloodAttackFx,
  updateFloodAttackFx,
} from "./mapinguari_canopy_attack.js";
import {
  createRiverCoilFx,
  coilTouches,
  steerCoilPass,
  chooseCoilSide,
} from "./yacumama_coil.js";
import {
  createBarbelCharge,
  updateBarbelCharge,
  thunderGeometry,
  thunderMaterial,
} from "./thunderbarbel_discharge.js";
import { AMAZON_FLOOD_PERCH } from "./amazon_flood_perch.js";
import { lordTerritoryContains } from "./lord_territory.js";
import {
  createMapinguariWaterFx,
  MAPINGUARI_EFFECT_RANGE,
} from "./mapinguari_water_fx.js";
import {
  resetMapinguariHabitat,
  stepMapinguariHabitat,
} from "./mapinguari_habitat.js";
import {
  createMapinguariLeaves,
  updateMapinguariLeaves,
} from "./mapinguari_leaf_warning.js";
import { updateKarkinosFaultField } from "./karkinos_combat.js";
import { createPolyphemusEyeMarker } from "./polyphemus_weakpoint_fx.js";
import {
  findPolyphemusEyeContact,
  polyphemusEyeImpact,
} from "./polyphemus_weakpoint.js";
import { createPolyphemusTurn } from "./polyphemus_turn.js";
import {
  createPolyphemusBoulders,
  polyphemusCanAim,
  polyphemusThrowTarget,
} from "./polyphemus_boulder.js";
import { createLadonSweepTracker, stepLadonSweep } from "./ladon_sweep.js";
import {
  creaturePitchLimit,
  updateCreatureAttitude,
} from "./creature_attitude.js";
import { scyllaCanAim, updateScyllaSwimAttitude } from "./scylla_swim.js";
import { recoverLordMotion } from "./lord_navigation_recovery.js";
import {
  moveLordOnSwimArc,
  resetScyllaNavigation,
} from "./scylla_navigation.js";
import {
  isPenglaiFlyingGuardian,
  steerPenglaiFlight,
  updatePenglaiFlightAttitude,
} from "./penglai_flight_attitude.js";
import { azureFlightRequest } from "./azure_flight_motion.js";
import {
  guardianPulseRadius,
  guardianRoarContact,
} from "./penglai_guardian_rules.js";
import { lordAttackBeats } from "./lord_attack_audio.js";
import {
  createLordNavigation,
  lordMoveClear,
  lordHeadingQuaternion,
} from "./lord_navigation.js";
import { isOdysseyAttack, createOdysseyAttackFx } from "./odyssey_combat_fx.js";
import {
  ODYSSEY_ATTACKS,
  undertowPressure,
  inCrabClaws,
  inTidalWall,
  inReefFault,
} from "./odyssey_attack_rules.js";
import {
  groundCreatureProfile,
  groundTerrainPose,
  groundTerrainTransition,
} from "./ground_navigation.js";
import {
  aquaticHeading,
  disposeCrocodilianMotion,
} from "./aquatic_reptile_motion.js";
import {
  groundCreatureClearance,
  uprightHeadingQuaternion,
} from "./ground_creatures.js";
import { createSageJian } from "./sage_jian.js";
import {
  TIDAL_LOOM,
  loomAngle,
  loomHeight,
  inTidalLoom,
} from "./europa_loom.js";
import { LUMEN_LASH, lumenLashPose } from "./europa_lord_attacks.js";
import { t, tr, message } from "./i18n.js";
import * as THREE from "three";
import {
  lordPlayerContactPoint,
  lordPlayerContactRadius,
} from "./lord_player_contact.js";
import { disposePenglaiTigerMotion } from "./creature_penglai_tiger.js";
import {
  disposeTentacleMotion,
  tentacleWorldBounds,
  tentacleChunkBounds,
} from "./tentacle_motion.js";
import { createCreature } from "./creatures.js";
import { updateLordBody, insideLordCore } from "./lord_body.js";
import {
  createMovementBodyGuard,
  movementSegmentHit,
} from "./creature_movement_bodies.js";
import { bodyRadius, castBodySegment, isPositionBlocked } from "./collision.js";
import {
  BOSS_SPECIES,
  BOSS_DEFAULT_TERRITORY_RADIUS,
  createBossState,
  tickBoss,
  bossEngagement,
  bossCounterOpen,
  bossRequiredHits,
  steerBossPursuit,
  hitBoss,
  hitBossWithTorpedo,
  hitBossWithCorpseBlast,
  updateBossContact,
  isBossFlankContact,
} from "./boss_rules.js";
import { takeDamage } from "./simulation.js";
import {
  bossAttackFeedback,
  bossFailureFeedback,
} from "./boss_attack_feedback.js";
import {
  LORD_RECOVERY,
  recoveryGuardStatus,
  recoveryGuardCanStart,
  recoverySpeed,
  inRecoveryGuard,
} from "./lord_recovery.js";
import { makeLabel } from "./rewards.js";
import { createFluidTexture } from "./effect_textures.js";

import {
  KRAKEN_GRAPPLE,
  krakenGrappleForces,
  createKrakenGrapple,
  tickKrakenGrapple,
  tryKrakenEscape,
  inWaterBreath,
} from "./lord_special_rules.js";

const FORWARD_AXIS = new THREE.Vector3(0, 0, -1);
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const WAVE_AXIS = new THREE.Vector3(0, 0, 1);
const LASH_SEGMENT = new THREE.Line3();

/** 三维边框明确压力带的上下界；不以不透明扇面遮住生物轮廓。 */
function loomEdgesGeometry() {
  const points = [],
    inner = TIDAL_LOOM.innerRadius,
    outer = TIDAL_LOOM.outerRadius;
  for (const y of [-TIDAL_LOOM.halfHeight, TIDAL_LOOM.halfHeight]) {
    for (let j = 0; j < 24; j++) {
      for (const r of [inner, outer]) {
        for (const a of [
          -TIDAL_LOOM.halfAngle + (j / 24) * TIDAL_LOOM.halfAngle * 2,
          -TIDAL_LOOM.halfAngle + ((j + 1) / 24) * TIDAL_LOOM.halfAngle * 2,
        ])
          points.push(new THREE.Vector3(Math.cos(a) * r, y, -Math.sin(a) * r));
      }
    }
    for (const a of [-TIDAL_LOOM.halfAngle, TIDAL_LOOM.halfAngle])
      for (const r of [inner, outer])
        points.push(new THREE.Vector3(Math.cos(a) * r, y, -Math.sin(a) * r));
  }
  // 高低弧线之间用轻微弯曲的潮丝连接，不显示像调试盒的直角立柱。
  for (const r of [inner, outer])
    for (const a of [-TIDAL_LOOM.halfAngle, TIDAL_LOOM.halfAngle]) {
      for (let j = 0; j < 10; j++)
        for (const t of [j / 10, (j + 1) / 10]) {
          const angle = a + Math.sin(t * Math.PI * 2) * 0.009;
          points.push(
            new THREE.Vector3(
              Math.cos(angle) * r,
              (t * 2 - 1) * TIDAL_LOOM.halfHeight,
              -Math.sin(angle) * r,
            ),
          );
        }
    }
  return new THREE.BufferGeometry().setFromPoints(points);
}

/**
 * 检查嘴部小球是否触及领主实际网格或已进入闭合躯干；触腕间空隙不计接触。
 * @param {THREE.Object3D} mesh 已包含体长缩放及游泳动画的领主根节点。
 * @param {THREE.Vector3} mouth 世界坐标中的嘴部中心。
 * @param {number} radius 嘴部接触半径，单位为游戏米。
 * @returns {THREE.Vector3|null} 首个实际接触点；没有接触时返回null。
 */
export function findBossContact(
  mesh,
  mouth,
  radius,
  { visibleBody = false } = {},
) {
  // 已注册实体解剖的领主以可见模型为准，不使用旧隐藏外形。
  mesh = visibleBody ? mesh : mesh.userData.contactRoot || mesh;
  if (!Number.isFinite(radius) || radius < 0) return null;
  if (insideLordCore(mesh, mouth)) return mouth.clone();
  mesh.updateWorldMatrix(true, true);
  const sphere = new THREE.Sphere();
  const bounds = new THREE.Box3();
  const triangle = new THREE.Triangle();
  const closest = new THREE.Vector3();
  // 使用不平行于常见网格边的射线；双向均为奇数次穿越才判为实体内部。
  // 单面鳍片只挡住其中一向，不会把鳍后大片空水域错误地算进体积。
  const rayDirection = new THREE.Vector3(0.813, 0.451, 0.369).normalize();
  const outwardRay = new THREE.Ray(mouth, rayDirection);
  const inwardRay = new THREE.Ray(mouth, rayDirection.clone().negate());
  const intersection = new THREE.Vector3();
  const radiusSquared = radius * radius;
  let contact = null;
  mesh[visibleBody ? "traverseVisible" : "traverse"]((part) => {
    if (contact || !part.isMesh || !part.visible || part.userData.visualOnly)
      return;
    const geometry = part.geometry;
    const vertices = geometry.attributes.position;
    if (!vertices) return;
    geometry.boundingSphere || geometry.computeBoundingSphere();
    if (part.isSkinnedMesh && !part.boundingSphere)
      part.computeBoundingSphere();
    sphere
      .copy(part.isSkinnedMesh ? part.boundingSphere : geometry.boundingSphere)
      .applyMatrix4(part.matrixWorld);
    if (sphere.distanceToPoint(mouth) > radius) return;
    if (part.userData.tentacleBounds) tentacleWorldBounds(part, bounds);
    else {
      if (part.isSkinnedMesh) part.computeBoundingBox();
      else geometry.boundingBox || geometry.computeBoundingBox();
      bounds
        .copy(part.isSkinnedMesh ? part.boundingBox : geometry.boundingBox)
        .applyMatrix4(part.matrixWorld);
    }
    if (bounds.distanceToPoint(mouth) > radius) return;
    const couldBeInside = bounds.containsPoint(mouth);
    const forwardCrossings = [];
    const backwardCrossings = [];

    // 仅近身且冷却结束时运行窄相检查，避免把宽大的包围盒当作咬击范围。
    const indices = geometry.index;
    const count = indices ? indices.count : vertices.count;
    const chunks = part.userData.tentacleChunks || [{ start: 0, end: count }];
    for (const chunk of chunks) {
      if (part.userData.tentacleChunks) {
        tentacleChunkBounds(part, chunk, bounds);
        // 近身表面与内外穿越射线都需保留，不能把块间空隙变成实体。
        if (
          bounds.distanceToPoint(mouth) > radius &&
          (!couldBeInside ||
            (!outwardRay.intersectsBox(bounds) &&
              !inwardRay.intersectsBox(bounds)))
        )
          continue;
      }
      for (let index = chunk.start; index < chunk.end; index += 3) {
        for (let offset = 0; offset < 3; offset++) {
          const point =
            offset === 0 ? triangle.a : offset === 1 ? triangle.b : triangle.c;
          const n = indices ? indices.getX(index + offset) : index + offset;
          if (part.isSkinnedMesh || part.morphTargetInfluences?.length)
            part.getVertexPosition(n, point);
          else point.fromBufferAttribute(vertices, n);
          point.applyMatrix4(part.matrixWorld);
        }
        triangle.closestPointToPoint(mouth, closest);
        if (closest.distanceToSquared(mouth) <= radiusSquared) {
          contact = closest.clone();
          break;
        }
        if (couldBeInside) {
          if (
            outwardRay.intersectTriangle(
              triangle.a,
              triangle.b,
              triangle.c,
              false,
              intersection,
            )
          )
            forwardCrossings.push(intersection.distanceToSquared(mouth));
          if (
            inwardRay.intersectTriangle(
              triangle.a,
              triangle.b,
              triangle.c,
              false,
              intersection,
            )
          )
            backwardCrossings.push(intersection.distanceToSquared(mouth));
        }
      }
      if (contact) break;
    }

    if (
      !contact &&
      hasOddCrossings(forwardCrossings) &&
      hasOddCrossings(backwardCrossings)
    )
      contact = mouth.clone();
  });
  return contact;
}

function hasOddCrossings(distances) {
  // 共面三角形在共享边上只算一次穿越。
  distances.sort((a, b) => a - b);
  const distinct = distances.filter(
    (distance, index) =>
      index === 0 || Math.abs(distance - distances[index - 1]) > 1e-6,
  );
  return distinct.length % 2 === 1;
}

const TIPS = {
  lash: "辉腕锁定 · 横向或升降闪避三次刺击，借岩拱遮挡",
  water: "水息锁定 · 横向或升降离开蓝色水路，借山石遮挡",
  swords: "御剑将至 · 横向闪避或绕山石遮挡",
  loom: "避开紫色压力带，从上下或扇区间隙撤离",
  vortex: "漩涡将起 · 冲刺离开涡心，借岩柱阻断触腕",
  pulse: "快速上浮或下潜，避开脉冲所在水层",
  volley: "横向变向躲开三连弹，不要直线后退",
  charge: "冲锋锁定后侧向闪避，等待撞击后的硬直",
  roar: "虎啸锁向 · 横向或升降离开音浪，山石可以遮挡",
};
const SKILLS = {
  lash: "辉腕穿刺",
  water: "沧溟龙息",
  swords: "隔空御剑",
  loom: "潮汐织网",
  vortex: "深渊漩涡 · 缠腕绞咬",
  pulse: "遗迹脉冲",
  volley: "三重吐息",
  charge: "毁灭冲锋",
  roar: "裂空虎啸",
};
const COLORS = {
  lash: 0x94d8e9,
  water: 0x72cdda,
  swords: 0xd8d6a1,
  loom: 0xb799d7,
  vortex: 0xbc8dff,
  pulse: 0x73ffd0,
  volley: 0xffa16f,
  charge: 0x87dfff,
  roar: 0xe8c390,
};

/*********************************************
 * 技能视觉层：只读状态机相位，不改判定、数值与计时。
 ********************************************/

/** 从现有水沫噪声提取旋流细丝，只创建一次并在所有漩涡薄层间复用。 */
function makeSwirlTexture() {
  const texture = createFluidTexture("foam");
  const { data, width, height } = texture.image;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const dx = ((x + 0.5) / width) * 2 - 1;
      const dy = ((y + 0.5) / height) * 2 - 1;
      const radius = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const filament = (0.5 + 0.5 * Math.cos(angle * 4 + radius * 22)) ** 3;
      const core = THREE.MathUtils.smoothstep(radius, 0.02, 0.2);
      const alpha = (y * width + x) * 4 + 3;
      data[alpha] = Math.round(data[alpha] * (0.13 + filament * 0.87) * core);
    }
  texture.needsUpdate = true;
  return texture;
}

/** 归一化边界的亮线位于半径1，外围渐隐不参与范围判定。 */
function makeBoundaryTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const dx = ((x + 0.5) / size) * 2 - 1;
      const dy = ((y + 0.5) / size) * 2 - 1;
      const radius = Math.hypot(dx, dy);
      const edge =
        Math.exp(-((radius - 1 / 1.03) ** 2) * 2600) *
        (1 - THREE.MathUtils.smoothstep(radius, 0.98, 1));
      const offset = (y * size + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      data[offset + 3] = Math.round(edge * 255);
    }
  const texture = new THREE.DataTexture(data, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** 收尖的薄带代替方条，曲率和贴图只影响流线外观。 */
function makeFlowGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 12, 1);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    const x = points.getX(i);
    const envelope = Math.sin((x + 0.5) * Math.PI);
    points.setY(i, points.getY(i) * envelope * 0.27 + envelope * 0.09);
    points.setZ(i, Math.sin((x + 0.5) * Math.PI * 2) * 0.025);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function makeRuneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  context.strokeStyle = "rgba(255,255,255,0.85)";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(128, 128, 118, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 1.6;
  context.beginPath();
  context.arc(128, 128, 96, 0, Math.PI * 2);
  context.stroke();
  // 放射刻痕与节点构成遗迹符文盘。
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const inner = 96 + (i % 3) * 4,
      outer = 118 - (i % 2) * 5;
    context.beginPath();
    context.moveTo(
      128 + Math.cos(angle) * inner,
      128 + Math.sin(angle) * inner,
    );
    context.lineTo(
      128 + Math.cos(angle) * outer,
      128 + Math.sin(angle) * outer,
    );
    context.stroke();
    if (i % 3 === 0) {
      context.beginPath();
      context.arc(
        128 + Math.cos(angle + 0.17) * 106,
        128 + Math.sin(angle + 0.17) * 106,
        3.2,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
  }
  return new THREE.CanvasTexture(canvas);
}

function fxSprite(texture, color, opacity = 0.5) {
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}

/** 为每种主宰技能预建有限的装饰网格与粒子，全部在一次战斗中反复复用。 */
function createAbilityFx(scene, ability, color, textures, species = {}) {
  if (species.kind === "rootjaw" && ability === "charge")
    return createRootjawAmbushFx(scene);
  if (ability === "river_coil") return createRiverCoilFx(scene);
  if (isOdysseyAttack(species, ability))
    return createOdysseyAttackFx(scene, ability, color, species);
  const group = new THREE.Group();
  group.name = tr`boss_fx_${ability}`;
  group.visible = false;
  scene.add(group);
  const fx = { group, ability, spin: 0 };
  const additive = (extra = {}) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      ...extra,
    });
  if (ability === "lash") {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(18), 3),
    );
    fx.paths = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    fx.paths.frustumCulled = false;
    group.add(fx.paths);
    const targetGeometry = new THREE.TorusGeometry(3.2, 0.08, 5, 32);
    fx.targets = Array.from({ length: 3 }, () => {
      const mesh = new THREE.Mesh(targetGeometry, additive({ opacity: 0.2 }));
      group.add(mesh);
      return mesh;
    });
  } else if (ability === "loom") {
    fx.sectors = [];
    fx.loomEdges = [];
    const g = new THREE.RingGeometry(
      TIDAL_LOOM.innerRadius,
      TIDAL_LOOM.outerRadius,
      40,
      2,
      -TIDAL_LOOM.halfAngle,
      TIDAL_LOOM.halfAngle * 2,
    );
    g.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(g, additive({ opacity: 0.16 }));
      group.add(m);
      fx.sectors.push(m);
      const edge = new THREE.LineSegments(
        loomEdgesGeometry(),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        }),
      );
      group.add(edge);
      fx.loomEdges.push(edge);
    }
  } else if (ability === "water") {
    fx.stream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 1, 1, 20, 1, true),
      additive({ opacity: 0.02, side: THREE.FrontSide }),
    );
    fx.stream.name = "azure_dragon_water_stream";
    const ribbonVertices = [],
      ribbonIndices = [];
    // 宽度只沿径向展开，纵向缩放射程时不会把圆管截面拉成遮屏的大片。
    for (let i = 0; i <= 64; i++) {
      const t = i / 64,
        angle = t * Math.PI * 6;
      for (const side of [-1, 1])
        ribbonVertices.push(
          Math.cos(angle + side * 0.012) * 0.75,
          t,
          Math.sin(angle + side * 0.012) * 0.75,
        );
      if (i < 64)
        ribbonIndices.push(
          i * 2,
          i * 2 + 1,
          i * 2 + 2,
          i * 2 + 1,
          i * 2 + 3,
          i * 2 + 2,
        );
    }
    const ribbonGeometry = new THREE.BufferGeometry();
    ribbonGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(ribbonVertices, 3),
    );
    ribbonGeometry.setIndex(ribbonIndices);
    fx.flowRibbons = Array.from({ length: 3 }, () => {
      const m = new THREE.Mesh(ribbonGeometry, additive({ opacity: 0.14 }));
      group.add(m);
      return m;
    });
    fx.group.add(fx.stream);
    fx.ripples = [];
    const g = new THREE.TorusGeometry(1, 0.018, 5, 32);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(g, additive({ opacity: 0.35 }));
      m.rotation.x = Math.PI / 2;
      fx.group.add(m);
      fx.ripples.push(m);
    }
    fx.drops = [];
    for (let i = 0; i < 12; i++) {
      const m = fxSprite(textures.dot, color, 0.24);
      fx.group.add(m);
      fx.drops.push(m);
    }
  } else if (ability === "vortex") {
    fx.rings = [];
    for (let i = 0; i < 3; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(1, 64),
        additive({ map: textures.swirl, opacity: 0.3 }),
      );
      mesh.rotation.x = -Math.PI / 2 + (i - 1) * 0.14;
      group.add(mesh);
      fx.rings.push(mesh);
    }
    fx.funnel = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      additive({ map: textures.swirl, opacity: 0.16 }),
    );
    fx.funnel.rotation.x = -Math.PI / 2;
    fx.funnel.position.y = -3;
    group.add(fx.funnel);
    fx.debris = [];
    for (let i = 0; i < 16; i += 1) {
      const sprite = fxSprite(textures.dot, i % 3 ? color : 0xd9c6a8, 0.4);
      sprite.userData = {
        angle: Math.random() * Math.PI * 2,
        radius: 0.35 + Math.random() * 0.6,
        speed: 0.9 + Math.random() * 1.4,
        lift: (Math.random() - 0.5) * 0.5,
      };
      group.add(sprite);
      fx.debris.push(sprite);
    }
  } else if (ability === "roar") {
    const floodGuardian = species.kind === "mapinguari";
    fx.rims = [];
    for (let i = 0; i < 3; i++) {
      const geometry = floodGuardian
        ? new THREE.RingGeometry(0.97, 1.03, 72, 2)
        : new THREE.CircleGeometry(1.03, 72);
      if (floodGuardian) {
        // 真正留空的音浪中心不再由整张发光圆片承载，边缘透明度随环宽渐隐。
        const colors = new Float32Array(geometry.attributes.position.count * 4);
        const columns = geometry.parameters.thetaSegments + 1;
        for (let v = 0; v < geometry.attributes.position.count; v++) {
          colors.set([1, 1, 1, Math.floor(v / columns) === 1 ? 1 : 0], v * 4);
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4));
      }
      const rim = new THREE.Mesh(
        geometry,
        additive(
          floodGuardian
            ? {
                vertexColors: true,
                blending: THREE.NormalBlending,
                opacity: 0,
              }
            : { map: textures.boundary, opacity: 0 },
        ),
      );
      if (floodGuardian) rim.material.forceSinglePass = true;
      group.add(rim);
      fx.rims.push(rim);
    }
    if (species.kind === "mapinguari") {
      fx.leaves = createMapinguariLeaves();
      fx.floodAttack = createFloodAttackFx(fx);
      group.add(fx.leaves);
    }
    const rule = species.roar;
    const cone = new THREE.CylinderGeometry(
      rule.baseRadius + rule.range * rule.spread,
      rule.baseRadius,
      rule.range,
      40,
      1,
      true,
    );
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, rule.range / 2);
    fx.warning = new THREE.Mesh(
      cone,
      additive({
        map: textures.swirl,
        opacity: 0.08,
        ...(floodGuardian ? { blending: THREE.NormalBlending } : {}),
      }),
    );
    group.add(fx.warning);
  } else if (ability === "pulse") {
    fx.disc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      additive({ map: textures.rune, opacity: 0.3 }),
    );
    fx.disc.rotation.x = -Math.PI / 2;
    group.add(fx.disc);
    fx.shell = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 72),
      additive({ map: textures.boundary, opacity: 0 }),
    );
    fx.shell.rotation.x = Math.PI / 2;
    group.add(fx.shell);
    fx.echoes = [];
    // 两道尾纹跟随主波前，始终落在原伤害带内部，避免虚构第二轮攻击。
    for (let i = 0; i < 2; i += 1) {
      const echo = new THREE.Mesh(
        fx.shell.geometry,
        additive({ map: textures.boundary, opacity: 0 }),
      );
      echo.rotation.x = -Math.PI / 2;
      echo.position.y = (i === 0 ? 1 : -1) * 1.4;
      group.add(echo);
      fx.echoes.push(echo);
    }
    fx.sparks = [];
    for (let i = 0; i < 10; i += 1) {
      const sprite = fxSprite(textures.dot, color, 0.55);
      sprite.userData = {
        angle: (i / 10) * Math.PI * 2,
        lane: 0.72 + (i % 3) * 0.14,
      };
      group.add(sprite);
      fx.sparks.push(sprite);
    }
  } else if (["volley", "swords"].includes(ability)) {
    fx.warnOrbs = [];
    if (species.kind === "thunderbarbel")
      fx.barbelCharge = createBarbelCharge(group);
    for (let i = 0; i < (species.volleyCount ?? 3); i += 1) {
      const sprite = fxSprite(textures.dot, color, 0);
      group.add(sprite);
      fx.warnOrbs.push(sprite);
    }
  } else if (ability === "charge") {
    fx.streaks = [];
    const flowGeometry = makeFlowGeometry();
    for (let i = 0; i < 12; i += 1) {
      const mesh = new THREE.Mesh(
        flowGeometry,
        additive({ map: textures.foam, opacity: 0 }),
      );
      group.add(mesh);
      fx.streaks.push(mesh);
    }
    fx.lockMark = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 48),
      additive({ map: textures.boundary, opacity: 0 }),
    );
    fx.lockMark.rotation.x = Math.PI / 2;
    group.add(fx.lockMark);
    fx.trail = [];
    for (let i = 0; i < 30; i += 1) {
      const sprite = fxSprite(textures.dot, color, 0);
      sprite.visible = false;
      group.add(sprite);
      fx.trail.push({ sprite, age: 0, life: 0 });
    }
    fx.trailCursor = 0;
    fx.trailEmit = 0;
  }
  if (ability === "water") {
    // 近相机水纹淡出，避免身处吐息时大面积透明表面遮住龙首和撤退路线。
    group.traverse((part) => {
      if (!part.isMesh) return;
      part.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 waterViewPosition;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nwaterViewPosition = mvPosition.xyz;",
          );
        shader.fragmentShader =
          "varying vec3 waterViewPosition;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            "#include <color_fragment>\ndiffuseColor.a *= smoothstep(6.0, 22.0, length(waterViewPosition));",
          );
      };
      part.material.customProgramCacheKey = () => "water-breath-near-fade-v1";
    });
  }
  return fx;
}

/** 每帧按相位驱动技能装饰；仅读取 entry.state，不回写任何战斗数据。 */
function updateAbilityFx(
  fx,
  entry,
  dt,
  time,
  windup,
  attack,
  ringSize,
  heightAt,
  reduceFloodMotion = false,
) {
  if (fx.rootjaw)
    return fx.update(entry, windup, attack, time, reduceFloodMotion);
  if (fx.ability === "river_coil") return fx.update(entry, windup, attack);
  if (fx.odyssey) {
    fx.update(entry, dt, time, windup, attack, heightAt);
    return;
  }
  const state = entry.state;
  const active = windup || attack;
  fx.group.visible = active;
  if (!active) {
    if (fx.ability === "charge")
      for (const puff of fx.trail) puff.sprite.visible = false;
    return;
  }
  const phaseT = Math.min(
    1,
    state.timer / Math.max(0.001, state.phaseDuration),
  );
  if (fx.ability === "lash") {
    fx.group.position.set(0, 0, 0);
    const attribute = fx.paths.geometry.attributes.position;
    entry.mesh.userData.lashArms.forEach((arm, i) => {
      arm.getWorldPosition(entry.motion.target);
      attribute.setXYZ(
        i * 2,
        entry.motion.target.x,
        entry.motion.target.y,
        entry.motion.target.z,
      );
      const target = entry.lashSafeTargets[i];
      attribute.setXYZ(i * 2 + 1, target.x, target.y, target.z);
      fx.targets[i].position.copy(target);
      fx.targets[i].quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        entry.heading,
      );
      fx.targets[i].material.opacity = windup ? 0.12 + phaseT * 0.18 : 0.16;
    });
    attribute.needsUpdate = true;
    fx.paths.material.opacity = windup ? 0.25 + phaseT * 0.2 : 0.12;
  } else if (fx.ability === "water") {
    fx.group.position.copy(entry.waterOrigin);
    fx.group.quaternion.setFromUnitVectors(UP_AXIS, entry.waterDirection);
    const range = entry.waterRange;
    const radius = state.species.breathRadius;
    fx.stream.position.y = range / 2;
    fx.stream.scale.set(radius, range, radius);
    fx.stream.material.opacity = windup
      ? 0.015 + phaseT * 0.02
      : 0.02 * Math.sin(phaseT * Math.PI);
    fx.flowRibbons.forEach((m, i) => {
      m.scale.set(radius, range, radius);
      m.rotation.y = time * (attack ? 1.4 : 0.1) + (i * Math.PI * 2) / 3;
      m.material.opacity = attack ? 0.17 * Math.sin(phaseT * Math.PI) : 0;
    });
    for (let i = 0; i < fx.ripples.length; i++) {
      const m = fx.ripples[i],
        progress = (time * (attack ? 1.8 : 0.2) + i / fx.ripples.length) % 1;
      m.position.y = progress * range;
      m.scale.setScalar(radius * (0.76 + progress * 0.24));
      m.material.opacity = attack
        ? 0.22 * (1 - progress)
        : 0.06 + phaseT * 0.07;
    }
    fx.drops.forEach((m, i) => {
      const progress = (time * 1.7 + i / 12) % 1,
        a = i * 2.399;
      m.position.set(
        Math.cos(a) * radius * 0.65,
        progress * range,
        Math.sin(a) * radius * 0.65,
      );
      m.scale.setScalar(1.2 + progress * 1.3);
      m.material.opacity = attack ? 0.2 * (1 - progress) : 0;
    });
  } else if (fx.ability === "loom") {
    fx.group.position.copy(entry.attackOrigin);
    fx.sectors.forEach((m, i) => {
      m.rotation.y = -loomAngle(
        entry.heading,
        state.timer,
        state.phaseDuration,
        attack,
        i,
      );
      m.position.y = loomHeight(i);
      m.material.opacity = attack ? 0.13 : 0.05 + phaseT * 0.08;
      const edge = fx.loomEdges[i];
      edge.position.y = m.position.y;
      edge.rotation.y = m.rotation.y;
      edge.material.opacity = attack ? 0.4 : 0.18 + phaseT * 0.18;
    });
  } else if (fx.ability === "vortex") {
    fx.group.position.copy(entry.attackOrigin);
    const speed = attack ? 3.1 : 1.1;
    fx.spin += dt * speed;
    for (let i = 0; i < fx.rings.length; i += 1) {
      const ring = fx.rings[i];
      const radius = ringSize * (0.42 + i * 0.26);
      ring.scale.setScalar(radius);
      ring.rotation.z = fx.spin * (i % 2 ? -0.72 : 1) + i * 2.1;
      ring.position.y = (i - 1) * state.species.length * 0.06;
      ring.material.opacity = attack
        ? 0.52 + 0.12 * Math.sin(time * 2.4 + i)
        : 0.16 + phaseT * 0.19;
    }
    fx.funnel.scale.setScalar(ringSize * 0.62);
    fx.funnel.rotation.z = -fx.spin * 1.35;
    fx.funnel.material.opacity = attack ? 0.31 : 0.1;
    for (const sprite of fx.debris) {
      const d = sprite.userData;
      d.angle += dt * d.speed * (attack ? 2.2 : 0.9);
      const pull = attack ? 0.82 + 0.18 * Math.sin(time * 3 + d.angle) : 1;
      sprite.position.set(
        Math.cos(d.angle) * ringSize * d.radius * pull,
        d.lift * state.species.length * 0.3 +
          Math.sin(time * 1.7 + d.angle * 2) * 1.6,
        Math.sin(d.angle) * ringSize * d.radius * pull,
      );
      sprite.scale.setScalar(attack ? 2.1 : 1.3);
      sprite.material.opacity = attack ? 0.5 : 0.22;
    }
  } else if (fx.ability === "roar") {
    const rule = state.species.roar;
    fx.group.position.copy(entry.attackOrigin);
    fx.group.quaternion.setFromUnitVectors(WAVE_AXIS, entry.roarHeading);
    if (fx.leaves) {
      fx.leaves.visible = windup;
      if (windup)
        updateMapinguariLeaves(fx.leaves, phaseT, time, reduceFloodMotion);
    }
    if (fx.floodAttack) {
      updateFloodAttackFx(fx, entry, windup, phaseT);
      return;
    }
    fx.warning.visible = windup;
    fx.warning.material.opacity = 0.035 + phaseT * 0.07;
    for (let i = 0; i < fx.rims.length; i++) {
      const rim = fx.rims[i];
      const front = windup
        ? (rule.range * (i + 1)) / 3
        : rule.speed * state.timer - i * 3;
      rim.visible = front >= 0 && front <= rule.range;
      rim.position.z = Math.max(0, front);
      rim.scale.setScalar(rule.baseRadius + Math.max(0, front) * rule.spread);
      rim.material.opacity = windup
        ? 0.12 + phaseT * 0.2
        : i === 0
          ? 0.8
          : 0.25;
    }
  } else if (fx.ability === "pulse") {
    fx.group.position.copy(entry.attackOrigin);
    const gather = windup ? phaseT : 1;
    fx.disc.scale.setScalar(
      state.species.abilityRadius * (0.35 + gather * 0.65),
    );
    fx.disc.material.opacity = windup
      ? 0.09 + 0.13 * phaseT + 0.03 * Math.sin(time * 4)
      : Math.max(0, 0.22 * (1 - phaseT));
    fx.disc.rotation.z = time * 0.22;
    fx.shell.scale.setScalar(ringSize);
    fx.shell.material.opacity = attack ? Math.max(0, 0.7 * (1 - phaseT)) : 0;
    for (let i = 0; i < fx.echoes.length; i += 1) {
      const echo = fx.echoes[i];
      echo.scale.setScalar(Math.max(0.01, ringSize - (i + 1) * 2.4));
      echo.material.opacity = attack
        ? Math.max(0, (0.29 - i * 0.08) * (1 - phaseT))
        : 0;
    }
    if (state.species.pulseWaveCount > 1) {
      const first = guardianPulseRadius(
        state.species,
        0,
        state.timer,
        state.phaseDuration,
      );
      fx.shell.visible = attack && first >= 0;
      fx.shell.scale.setScalar(Math.max(0.01, first));
      fx.shell.material.opacity = attack ? 0.68 : 0;
      fx.echoes.forEach((echo, index) => {
        const r = guardianPulseRadius(
          state.species,
          index + 1,
          state.timer,
          state.phaseDuration,
        );
        echo.visible =
          attack && index + 1 < state.species.pulseWaveCount && r >= 0;
        echo.position.y = 0;
        echo.scale.setScalar(Math.max(0.01, r));
        echo.material.opacity = 0.68;
      });
    } else {
      fx.shell.visible = true;
      fx.echoes.forEach((e) => (e.visible = true));
    }
    for (const sprite of fx.sparks) {
      const d = sprite.userData;
      const orbit = windup
        ? state.species.abilityRadius * d.lane * (1 - gather * 0.82)
        : 0;
      sprite.position.set(
        Math.cos(d.angle + time * 0.9) * orbit,
        Math.sin(time * 2.2 + d.angle) * 2.2,
        Math.sin(d.angle + time * 0.9) * orbit,
      );
      sprite.scale.setScalar(2.4);
      sprite.material.opacity = windup ? 0.25 + gather * 0.4 : 0;
    }
  } else if (["volley", "swords"].includes(fx.ability)) {
    fx.group.position.copy(entry.mesh.position);
    const forward = entry.heading,
      side = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
    for (let i = 0; i < fx.warnOrbs.length; i += 1) {
      const sprite = fx.warnOrbs[i];
      const offset = (i - 1) * state.species.length * 0.16;
      sprite.position
        .copy(forward)
        .multiplyScalar(state.species.length * 0.4)
        .addScaledVector(side, offset)
        .add(new THREE.Vector3(0, state.species.length * 0.06, 0));
      const mouth = entry.mesh.userData.mouthAnchors?.[i];
      if (mouth) {
        mouth.getWorldPosition(sprite.position);
        fx.group.worldToLocal(sprite.position);
      }
      const grow = windup
        ? 1.6 + phaseT * 3.4 + Math.sin(time * 11 + i * 2) * 0.5
        : 0;
      sprite.scale.setScalar(Math.max(0.01, grow));
      sprite.material.opacity = windup ? 0.32 + phaseT * 0.4 : 0;
    }
    if (fx.barbelCharge)
      updateBarbelCharge(fx, entry, phaseT, windup, time, reduceFloodMotion);
  } else if (fx.ability === "charge") {
    const forward = entry.heading,
      origin = entry.attackOrigin,
      target = entry.lockTarget;
    const lockDistance = origin.distanceTo(target);
    const side = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
    if (windup) {
      fx.group.position.set(0, 0, 0);
      for (let i = 0; i < fx.streaks.length; i += 1) {
        const mesh = fx.streaks[i];
        const flow = (time * 1.35 + i / fx.streaks.length) % 1;
        mesh.position
          .copy(origin)
          .addScaledVector(forward, flow * lockDistance)
          .addScaledVector(side, Math.sin(i * 2.7) * 3.2)
          .add(new THREE.Vector3(0, Math.cos(i * 1.9) * 2.4, 0));
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), forward);
        mesh.scale.set(4 + flow * 7, 1 + phaseT * 0.5, 1);
        mesh.material.opacity = 0.1 + flow * 0.3 * (0.4 + phaseT * 0.6);
      }
      fx.lockMark.position.copy(target);
      fx.lockMark.scale.setScalar(
        3.2 + Math.sin(time * 10) * 0.9 + phaseT * 1.6,
      );
      fx.lockMark.material.opacity = 0.3 + phaseT * 0.4;
      for (const puff of fx.trail) puff.sprite.visible = false;
    } else {
      for (const mesh of fx.streaks) mesh.material.opacity = 0;
      fx.lockMark.material.opacity = 0;
      fx.group.position.set(0, 0, 0);
      fx.trailEmit -= dt;
      while (fx.trailEmit <= 0) {
        fx.trailEmit += 0.035;
        const puff = fx.trail[fx.trailCursor++ % fx.trail.length];
        puff.age = 0;
        puff.life = 1.2;
        puff.sprite.position
          .copy(entry.mesh.position)
          .addScaledVector(side, (Math.random() - 0.5) * 4)
          .add(new THREE.Vector3(0, (Math.random() - 0.5) * 3, 0));
        puff.sprite.visible = true;
      }
      for (const puff of fx.trail) {
        if (!puff.sprite.visible) continue;
        puff.age += dt;
        const t = puff.age / puff.life;
        puff.sprite.visible = t < 1;
        puff.sprite.scale.set(4 + t * 9, 2.2 + t * 5, 1);
        puff.sprite.material.opacity = 0.35 * (1 - t);
      }
    }
  }
}

/** 重开时复用已有装饰池，清掉上一次冲锋留下的可见状态与发射余量。 */
function resetAbilityFx(fx) {
  fx.group.visible = false;
  fx.spin = 0;
  if (fx.trail) {
    fx.trailCursor = 0;
    fx.trailEmit = 0;
    for (const puff of fx.trail) {
      puff.sprite.visible = false;
      puff.sprite.material.opacity = 0;
      puff.age = puff.life = 0;
    }
  }
}

/** 稀有领地战的空间表现：技能前摇、可躲避攻击、撤退边界与多次咬击。 */
export function createEncounters(
  scene,
  {
    seabedHeight,
    groundHeightAt = seabedHeight,
    reducedMotion = () => false,
    viewHeight,
    navigationBlocked = () => false,
    audio,
    notify,
    onDamage,
    onBite,
    onDefeat,
    onTorpedoHit,
  },
) {
  const bosses = [],
    projectiles = [];
  let active = null;
  let boulders = null;
  let disposed = false;
  let bossHomes = {};
  let bodyGeneration = 0;
  const bodyQuery = new THREE.Line3();
  const previousPlayerPosition = new THREE.Vector3();
  const playerVelocity = new THREE.Vector3();
  let hasPlayerPosition = false;
  const framePlayerStart = new THREE.Vector3();
  const fxTextures = {
    dot: createFluidTexture("mist"),
    foam: createFluidTexture("foam"),
    swirl: makeSwirlTexture(),
    boundary: makeBoundaryTexture(),
    rune: makeRuneTexture(),
  };
  const ballGeo = new THREE.SphereGeometry(1, 10, 8),
    scyllaLanceGeo = new THREE.CylinderGeometry(0.35, 1, 7, 12),
    fxMat = new THREE.MeshBasicMaterial({
      color: 0xffcf9e,
      transparent: true,
      opacity: 0.95,
    });
  let electricBoltGeo = null,
    electricBoltMat = null;
  function prepareElectricBolt() {
    if (electricBoltGeo) return;
    electricBoltGeo = thunderGeometry();
    electricBoltMat = thunderMaterial();
  }
  const waterBallMat = fxMat.clone();
  waterBallMat.color.setHex(0x78c7d8);
  function createEntry(species) {
    if (species.kind === "thunderbarbel") prepareElectricBolt();
    const poolIndex = bosses.filter(
      (entry) => entry.state.species.kind === species.kind,
    ).length;
    // 延迟建模不改变首个实例的外观/巡游种子；固定地图的重复守卫有独立相位。
    const seed =
      91 +
      (poolIndex === 0
        ? BOSS_SPECIES.indexOf(species)
        : BOSS_SPECIES.length + poolIndex - 1);
    const mesh = createCreature(species.kind, species.length, seed);
    scene.add(mesh);
    const ring = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 72),
      new THREE.MeshBasicMaterial({
        color:
          species.abilityColors?.[species.ability] ?? COLORS[species.ability],
        map: fxTextures.boundary,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    const label = makeLabel("禁入领地", species.label, "#efbeab");
    scene.add(label);
    const entry = {
      id: `${species.kind}_${poolIndex}`,
      poolIndex,
      fixedHome: null,
      persistentDefeat: true,
      maxCenterY: Infinity,
      state: createBossState(species),
      groundHabitat: species.groundbound
        ? { ...species, ...groundCreatureProfile(mesh, species.length) }
        : null,
      mesh,
      navigation: species.worldNavigation
        ? createLordNavigation(mesh, species)
        : null,
      home: new THREE.Vector3(),
      enabled: false,
      radius: BOSS_DEFAULT_TERRITORY_RADIUS,
      ring,
      label,
      fx: createAbilityFx(
        scene,
        species.ability,
        species.abilityColors?.[species.ability] ?? COLORS[species.ability],
        fxTextures,
        species,
      ),
      previousPhase: "dormant",
      heading: new THREE.Vector3(0, 0, -1),
      // 实例有独立巡游相位，转向及位移复用临时对象；切图和重开均恢复起始相位。
      patrolStart: seed * 2.399963,
      patrolAngle: 0,
      motion: {
        target: new THREE.Vector3(),
        side: new THREE.Vector3(),
        candidate: new THREE.Vector3(),
        lookahead: new THREE.Vector3(),
        next: new THREE.Vector3(),
        offset: new THREE.Vector3(),
        groundStart: new THREE.Vector3(),
        orientation: new THREE.Quaternion(),
      },
      recovery: {
        startedAt: -1,
        hit: false,
        side: 1,
        direction: new THREE.Vector3(),
        orientation: new THREE.Quaternion(),
      },
      attackOrigin: new THREE.Vector3(),
      lashTargets: Array.from({ length: 3 }, () => new THREE.Vector3()),
      lashTips: Array.from({ length: 3 }, () => new THREE.Vector3()),
      lashSafeTargets: Array.from({ length: 3 }, () => new THREE.Vector3()),
      lashReady: false,
      lockTarget: new THREE.Vector3(),
      grapple: createKrakenGrapple(),
      grappleForces: krakenGrappleForces(Infinity),
      waterOrigin: new THREE.Vector3(),
      waterDirection: new THREE.Vector3(0, 0, -1),
      waterRange: species.breathRange ?? 0,
      contactCooldown: 0,
      phaseHit: false,
      pulseHits: [false, false],
      roarHeading: new THREE.Vector3(0, 0, -1),
      disorientedUntil: 0,
      volleyShots: 0,
      lockedVelocity: new THREE.Vector3(),
      lastBiteResult: null,
      attackFeedback: null,
      lastAttackSide: false,
    };
    entry.movementFloodPose = null;
    if (species.kind === "mapinguari")
      entry.floodFx = createMapinguariWaterFx();
    if (species.kind === "polyphemus") {
      entry.polyphemusTurn = createPolyphemusTurn(entry.mesh);
      entry.polyphemusEyeMarker = createPolyphemusEyeMarker(scene);
    }
    entry.fxVariants = [
      entry.fx,
      ...(species.abilityCycle || [])
        .filter((a) => a !== species.ability)
        .map((a) =>
          createAbilityFx(
            scene,
            a,
            species.abilityColors?.[a] ?? COLORS[a],
            fxTextures,
            species,
          ),
        ),
    ];
    bosses.push(entry);
    // 延迟创建也保留原有物种处理顺序，重复守卫仍排在首个实例之后。
    const order = (e) =>
      e.poolIndex === 0
        ? BOSS_SPECIES.indexOf(e.state.species)
        : BOSS_SPECIES.length + e.poolIndex - 1;
    bosses.sort((a, b) => order(a) - order(b));
    return entry;
  }
  function removeProjectile(p) {
    scene.remove(p.mesh);
    // 光晕材质属于单发弹体，弹体本身的共享几何和材质继续复用。
    for (const child of p.mesh.children)
      if (child.isSprite) child.material.dispose();
    if (p.trail)
      for (const ghost of p.trail) {
        scene.remove(ghost.sprite);
        ghost.sprite.material.dispose();
      }
  }
  function place(entry, index) {
    const species = entry.state.species;
    const x = (index === 0 ? -1 : 1) * (155 + Math.random() * 10);
    const targetDepth = species.depthMin + 25 + Math.random() * 35;
    let z = THREE.MathUtils.clamp(
      -200 - (targetDepth + 75 - 140) / 0.72,
      -1110,
      -520,
    );
    for (
      let i = 0;
      i < 12 &&
      seabedHeight(x, z) + species.length * 0.24 + 35 > -species.depthMin;
      i++
    )
      z = Math.max(-1120, z - 25);
    const floor = seabedHeight(x, z) + species.length * 0.24 + 35;
    const depth = Math.min(targetDepth, -floor, species.depthMax);
    entry.home.set(x, -depth, z);
    const fixedHome = entry.fixedHome ?? bossHomes[species.kind];
    if (fixedHome) entry.home.fromArray(fixedHome);
    entry.mesh.position.copy(entry.home);
    if (species.groundbound) {
      entry.home.y =
        seabedHeight(entry.home.x, entry.home.z) +
        groundCreatureClearance(entry.mesh, species.length, 3);
      entry.mesh.position.copy(entry.home);
    }
    if (entry.navigation) {
      const nav = entry.navigation;
      if (nav.recovery) nav.recovery.remaining = 0;
      nav.recoveredThisFrame = false;
      resetScyllaNavigation(entry);
      let found = false;
      const original = entry.mesh.position.clone();
      for (let lift = 0; lift <= 84 && !found; lift += 7) {
        if (entry.groundHabitat && lift > 0) break;
        for (let turn = 0; turn < 16 && !found; turn++) {
          entry.heading.set(
            Math.sin((turn * Math.PI) / 8),
            0,
            -Math.cos((turn * Math.PI) / 8),
          );
          lordHeadingQuaternion(nav.orientation, entry.heading, true);
          const candidate = original.clone();
          candidate.y += lift;
          if (entry.groundHabitat) {
            const pose = groundTerrainPose(
              candidate,
              entry.heading,
              entry.groundHabitat,
              groundHeightAt,
            );
            if (!pose.walkable) continue;
            candidate.y = pose.y;
          }
          if (
            lordMoveClear(
              entry,
              candidate,
              candidate,
              nav.orientation,
              groundHeightAt,
              navigationBlocked,
              nav.orientation,
            )
          ) {
            entry.home.copy(candidate);
            entry.mesh.position.copy(candidate);
            entry.mesh.quaternion.copy(nav.orientation);
            found = true;
          }
        }
      }
      entry.navigationReady = found;
    }
    entry.mesh.userData.resetSwimTravel?.();
    entry.mesh.visible = true;
    entry.enabled = true;
    entry.previousPhase = "dormant";
    for (const fx of entry.fxVariants) resetAbilityFx(fx);
    entry.fx = entry.fxVariants.find(
      (fx) => fx.ability === entry.state.ability,
    );
    entry.contactCooldown = 0;
    entry.disorientedUntil = 0;
    entry.pursuitAnnounced = false;
    entry.recovery.startedAt = -1;
    entry.recovery.hit = false;
    entry.volleyShots = 0;
    entry.lastBiteResult = null;
    entry.attackFeedback = null;
    entry.lastAttackSide = false;
    entry.phaseHit = false;
    entry.lashReady = false;
    entry.grapple = createKrakenGrapple();
    entry.mesh.userData.resetKrakenGrip?.();
    entry.patrolAngle = entry.patrolStart;
    if (species.ability === "river_coil") {
      entry.coilSide = 1;
    }
    if (!entry.navigation) {
      entry.heading.set(0, 0, -1);
      entry.mesh.quaternion.identity();
    }
    if (species.kind === "mapinguari")
      resetMapinguariHabitat(entry, groundHeightAt);
    entry.attackOrigin.set(0, 0, 0);
    entry.lockTarget.set(0, 0, 0);
    entry.waterDirection.set(0, 0, -1);
    entry.lockedVelocity.set(0, 0, 0);
    entry.slot = index;
    entry.label.position.copy(entry.home).add(new THREE.Vector3(0, 25, 0));
    entry.label.scale.set(30, 7.5, 1);
  }
  /** 复用每物种的实例池；固定守卫与夏威夷随机名单分开选择，重开不保留战斗状态。 */
  function reset(allowedKinds, homes = {}, instances = null) {
    if (disposed) return;
    bodyGeneration++;
    bossHomes = homes;
    const selected = [];
    if (instances) {
      const counts = new Map();
      for (const instance of instances) {
        const species = BOSS_SPECIES.find(
          (candidate) => candidate.kind === instance.kind,
        );
        if (!species || (allowedKinds && !allowedKinds.includes(species.kind)))
          continue;
        const poolIndex = counts.get(species.kind) ?? 0;
        counts.set(species.kind, poolIndex + 1);
        const entry =
          bosses.find(
            (candidate) =>
              candidate.state.species === species &&
              candidate.poolIndex === poolIndex,
          ) ?? createEntry(species);
        selected.push({ entry, instance });
      }
    } else {
      // 额外的同种守卫只供固定地图使用，不增加夏威夷的抽签权重或种类数量。
      const shuffled = BOSS_SPECIES.filter(
        (species) => !allowedKinds || allowedKinds.includes(species.kind),
      ).sort(() => Math.random() - 0.5);
      for (const species of shuffled.slice(0, 2)) {
        const entry =
          bosses.find(
            (candidate) =>
              candidate.state.species === species && candidate.poolIndex === 0,
          ) ?? createEntry(species);
        selected.push({ entry });
      }
    }
    boulders?.reset();
    for (const p of projectiles) removeProjectile(p);
    projectiles.length = 0;
    active = null;
    hasPlayerPosition = false;
    playerVelocity.set(0, 0, 0);
    bosses.forEach((entry) => {
      audio.stopBossAbility?.(entry);
      entry.audioAttackTime = -1;
      entry.attackFeedback = null;
      entry.polyphemusEyeMarker?.reset();
      entry.karkinosFaultField = null;
      entry.state = createBossState(entry.state.species);
      entry.id = `${entry.state.species.kind}_${entry.poolIndex}`;
      entry.fixedHome = null;
      entry.persistentDefeat = true;
      entry.maxCenterY = Infinity;
      entry.requiresGuardians = [];
      entry.radius = BOSS_DEFAULT_TERRITORY_RADIUS;
      entry.enabled = false;
      entry.mesh.visible = false;
      entry.label.visible = false;
      entry.ring.visible = false;
      entry.lashReady = false;
      entry.recovery.startedAt = -1;
      entry.recovery.hit = false;
      entry.grapple = createKrakenGrapple();
      entry.mesh.userData.resetKrakenGrip?.();
      entry.mesh.userData.resetLumenLash?.();
      entry.mesh.userData.resetGroundTravel?.();
      // 禁用池留待复用，但不进入矩阵遍历或新地图材质预编译。
      entry.floodFx?.reset();
      entry.floodFx?.root.removeFromParent();
      entry.mesh.removeFromParent();
      entry.ring.removeFromParent();
      entry.label.removeFromParent();
      for (const fx of entry.fxVariants) {
        resetAbilityFx(fx);
        fx.group.removeFromParent();
      }
    });
    selected.forEach(({ entry, instance }, index) => {
      if (instance) {
        entry.id = instance.id;
        entry.persistentDefeat = true;
        entry.fixedHome = instance.home;
        entry.requiresGuardians = instance.requiresGuardians ?? [];
        entry.maxCenterY = instance.maxCenterY ?? Infinity;
        entry.radius = instance.radius ?? BOSS_DEFAULT_TERRITORY_RADIUS;
      }
      scene.add(entry.mesh, entry.ring, entry.label);
      if (entry.floodFx) scene.add(entry.floodFx.root);
      for (const fx of entry.fxVariants) scene.add(fx.group);
      place(entry, index);
      entry.polyphemusTurn?.reset();
      entry.state.locked = entry.requiresGuardians?.length > 0;
      entry.mesh.userData.setLocked?.(entry.state.locked);
    });
  }
  function damage(player, amount, message) {
    if (takeDamage(player, amount)) {
      audio.bitten();
      onDamage();
      notify(message, 2.2);
      return true;
    }
    return false;
  }
  function lockAttack(entry, playerPosition) {
    const { state } = entry;
    const distance = entry.mesh.position.distanceTo(playerPosition);
    const flightTime = ["volley", "swords", "boulder"].includes(state.ability)
      ? distance / (state.species.projectileSpeed ?? 85)
      : state.ability === "charge"
        ? distance / state.species.chargeSpeed
        : 0.25;
    entry.lockedVelocity.copy(playerVelocity);
    entry.lockTarget
      .copy(playerPosition)
      .addScaledVector(
        playerVelocity,
        Math.min(2.2, state.species.lockWindow + flightTime),
      );
    if (state.species.kind === "polyphemus")
      polyphemusThrowTarget(
        entry.mesh.position,
        entry.mesh.quaternion,
        playerPosition,
        entry.lockTarget,
        entry.lockTarget,
      );
    entry.lockTarget.y = Math.max(
      entry.lockTarget.y,
      seabedHeight(entry.lockTarget.x, entry.lockTarget.z) + 5,
    );
    entry.attackOrigin.copy(entry.mesh.position);
    if (state.ability === "loom")
      entry.attackOrigin.y += THREE.MathUtils.clamp(
        entry.lockTarget.y - entry.attackOrigin.y,
        -20,
        20,
      );
    // 漩涡在预计逃跑路径上封路；脉冲切入玩家当前水层，不只扫过领主自身高度。
    if (state.ability === "river_coil") {
      entry.attackOrigin.copy(entry.lockTarget);
      entry.coilYaw =
        Math.atan2(
          entry.mesh.position.x - entry.lockTarget.x,
          entry.mesh.position.z - entry.lockTarget.z,
        ) +
        ((state.attackCount % 2 ? 1 : -1) * Math.PI) / 2;
    }
    if (state.ability === "vortex") entry.attackOrigin.copy(entry.lockTarget);
    if (state.ability === "pulse") entry.attackOrigin.y = entry.lockTarget.y;
    if (state.ability === "undertow")
      entry.mesh.userData.mouthAnchors?.[0]?.getWorldPosition(
        entry.attackOrigin,
      );
    if (state.ability === "roar") {
      const mouth = entry.mesh.userData.roarMouth;
      if (mouth) mouth.getWorldPosition(entry.attackOrigin);
      else {
        entry.attackOrigin.addScaledVector(
          entry.heading,
          state.species.length * 0.36,
        );
        entry.attackOrigin.y += state.species.length * 0.04;
      }
      entry.roarHeading
        .copy(entry.lockTarget)
        .sub(entry.attackOrigin)
        .normalize();
    }
    // 锁点只控制水环；蛇身从侧翼按入场方向掠过。
    if (state.ability === "river_coil" || state.species.kind === "rootjaw")
      return;
    const targetDirection = entry.lockTarget.clone().sub(entry.mesh.position);

    // 拉冬在近身预警中侧转呈尾，真实尾节横扫目标；头部正对目标会让尾击永远落在身后。
    if (state.ability === "tail_sweep")
      targetDirection.applyAxisAngle(UP_AXIS, state.species.tailSweepYaw);

    if (
      state.species.groundbound ||
      state.species.upright ||
      state.ability === "surge"
    )
      targetDirection.y = 0;
    if (!state.species.stationary && targetDirection.lengthSq() > 0.001) {
      targetDirection.normalize();
      // 锁定攻击也不能把虎身转进山里；不可转身时保留最后的完整身体朝向。
      if (
        !entry.groundHabitat ||
        groundTerrainPose(
          entry.mesh.position,
          targetDirection,
          entry.groundHabitat,
          groundHeightAt,
        ).walkable
      )
        entry.heading.copy(targetDirection);
    }
    if (state.ability === "lash") {
      entry.motion.side.crossVectors(entry.heading, UP_AXIS).normalize();
      entry.motion.target
        .copy(entry.lockTarget)
        .sub(entry.mesh.position)
        .clampLength(0, LUMEN_LASH.range)
        .add(entry.mesh.position);
      entry.lashTargets.forEach((target, i) =>
        target
          .copy(entry.motion.target)
          .addScaledVector(
            entry.motion.side,
            (i - 1) * LUMEN_LASH.targetSpread,
          ),
      );
    }
  }
  function enterPhase(entry, playerPosition) {
    const state = entry.state;
    audio.stopBossAbility?.(entry);
    entry.audioAttackTime = -1;
    entry.recovery.startedAt = -1;
    entry.recovery.hit = false;
    entry.recovery.audioPlayed = false;
    if (state.phase === "recover") {
      // 按玩家所在侧选择绕位；正前方时逐轮换边，不额外消耗随机生态序列。
      const offset = entry.motion.offset
        .copy(playerPosition)
        .sub(entry.mesh.position);
      const side = -entry.heading.z * offset.x + entry.heading.x * offset.z;
      entry.recovery.side =
        Math.abs(side) > 1 ? -Math.sign(side) : state.attackCount % 2 ? 1 : -1;
    }
    if (state.phase === "hunt" && state.ability === "river_coil")
      entry.coilSide = chooseCoilSide(
        entry.mesh.position,
        playerPosition,
        entry.heading,
      );
    if (state.phase === "disoriented") entry.mesh.userData.resetLumenLash?.();
    if (state.phase === "windup") {
      for (const fx of entry.fxVariants) resetAbilityFx(fx);
      entry.fx = entry.fxVariants.find((fx) => fx.ability === state.ability);
      lockAttack(entry, playerPosition);
      entry.phaseHit = false;
      if (entry.habitatMotion) entry.canopyPodBlocked = false;
      entry.pulseHits.fill(false);
      entry.lashReady = false;
      entry.grapple = createKrakenGrapple();
      entry.volleyShots = 0;
      notify(
        message`${state.species.label} · ${state.species.skillLabels?.[state.ability] ?? SKILLS[state.ability]}\n${state.species.habitatSkillTips?.[state.habitat] ?? state.species.skillTips?.[state.ability] ?? TIPS[state.ability]}`,
        state.phaseDuration + 0.4,
      );
      if (entry.floodFx && audio.mapinguariCue)
        audio.mapinguariCue("inhale", {
          owner: entry,
          distance: entry.mesh.position.distanceTo(playerPosition),
        });
      else audio.bossAttack?.(state.species.kind, state.ability);
    }
  }
  /** 三条实体腕尖依次扫过锁定点；只在刺出/短暂停留时结算一次命中。 */
  function updateLumenLash(entry, player, position, attack, blockedBetween) {
    const arms = entry.mesh.userData.lashArms;
    entry.mesh.updateMatrixWorld(true);
    if (!entry.lashReady) {
      arms.forEach((arm, i) =>
        arm.userData.tentacle.bones.at(-1).getWorldPosition(entry.lashTips[i]),
      );
      entry.lashReady = true;
    }
    // 每条腕的锁定落点不追踪玩家；岩石在路径上时把实际展开限制在遮挡前。
    arms.forEach((arm, i) => {
      arm.getWorldPosition(entry.motion.side);
      const target = entry.lashSafeTargets[i].copy(entry.motion.side);
      entry.motion.offset.copy(entry.lashTargets[i]).sub(entry.motion.side);
      const steps = Math.max(1, Math.ceil(entry.motion.offset.length() / 5));
      for (let j = 1; j <= steps; j++) {
        entry.motion.next
          .copy(entry.motion.side)
          .addScaledVector(entry.motion.offset, j / steps);
        if (blockedBetween(target, entry.motion.next)) break;
        target.copy(entry.motion.next);
      }
    });
    const poses = arms.map((_, i) =>
      lumenLashPose(entry.state.timer, i, attack),
    );
    entry.mesh.userData.poseLumenLash(entry.lashSafeTargets, poses);
    arms.forEach((arm, i) => {
      const tip = arm.userData.tentacle.bones
        .at(-1)
        .getWorldPosition(entry.motion.target);
      arm.getWorldPosition(entry.motion.side);
      const nearest = LASH_SEGMENT.set(
        entry.lashTips[i],
        tip,
      ).closestPointToPoint(position, true, entry.motion.candidate);
      if (
        attack &&
        poses[i].striking &&
        !entry.phaseHit &&
        nearest.distanceTo(position) <
          LUMEN_LASH.tipRadius + player.length * 0.16 &&
        !blockedBetween(entry.motion.side, tip) &&
        !blockedBetween(entry.lashTips[i], tip) &&
        !blockedBetween(nearest, position)
      )
        entry.phaseHit = damage(
          player,
          entry.state.species.damage,
          "辉腕穿刺命中 · 横向或升降躲开后续刺击",
        );
      entry.lashTips[i].copy(tip);
    });
  }
  /** 水息从实际龙吻发射；预警与攻击只伸到第一个实体遮挡之前。 */
  function waterPath(entry, blockedBetween) {
    const mouth = entry.mesh.userData.mouthAnchors?.[0]?.getWorldPosition(
      entry.motion.target,
    );
    if (mouth) entry.waterOrigin.copy(mouth);
    else
      entry.waterOrigin
        .copy(entry.mesh.position)
        .addScaledVector(entry.heading, entry.state.species.length * 0.35);
    // 身体有独立的俯仰/避障约束。水路必须从实际吻端指向已锁定点，
    // 不能把身体中心的航向平移到龙吻，也不能在锁定后重新追踪玩家。
    entry.waterDirection.copy(entry.lockTarget).sub(entry.waterOrigin);
    if (entry.waterDirection.lengthSq() < 1e-10)
      entry.waterDirection.copy(entry.heading);
    else entry.waterDirection.normalize();
    const end = entry.motion.lookahead;
    entry.waterRange = entry.state.species.breathRange;
    for (
      let distance = 5;
      distance <= entry.state.species.breathRange;
      distance += 5
    ) {
      end
        .copy(entry.waterOrigin)
        .addScaledVector(entry.waterDirection, distance);
      if (blockedBetween(entry.waterOrigin, end)) {
        entry.waterRange = Math.max(0, distance - 5);
        break;
      }
    }
  }
  function fireVolley(entry, headIndex) {
    const { state } = entry;
    audio.bossAbility?.(state.species.kind, state.ability, {
      owner: entry,
      index: headIndex,
      distance: entry.mesh.position.distanceTo(previousPlayerPosition),
      duration: Math.max(0.06, state.phaseDuration - state.timer),
    });
    const side = new THREE.Vector3(
      -entry.heading.z,
      0,
      entry.heading.x,
    ).normalize();
    const mesh =
      state.ability === "swords"
        ? new THREE.Group()
        : new THREE.Mesh(
            state.species.kind === "thunderbarbel"
              ? electricBoltGeo
              : state.species.kind === "scylla"
                ? scyllaLanceGeo
                : ballGeo,
            state.species.kind === "thunderbarbel"
              ? electricBoltMat
              : state.species.kind === "scylla"
                ? waterBallMat
                : fxMat,
          );
    if (state.ability === "swords") {
      const blade = createSageJian(mesh, [0, 0, 0], 6);
      blade.rotation.x = -Math.PI / 2;
      // 仅绕剑自身长轴倾斜剑面，侧视能看清实体剑刃，剑尖仍沿弹道前进。
      blade.rotateY(Math.PI / 4);
    }
    mesh.name =
      state.ability === "swords"
        ? "sage_sword_projectile"
        : state.species.kind === "thunderbarbel"
          ? "thunderbarbel_discharge"
          : state.species.kind === "scylla"
            ? "scylla_water_projectile"
            : "hydra_breath_projectile";
    mesh.scale.setScalar(2.6);
    const mouth = entry.mesh.userData.mouthAnchors?.[headIndex];
    const head = entry.mesh.userData.getHeadWorldPositions?.()[0];
    // 吐息从摆动后的真实吻端发射；预判、射速、伤害和头数由物种规则确定。
    if (mouth) mouth.getWorldPosition(mesh.position);
    else if (head) mesh.position.copy(head);
    else
      mesh.position
        .copy(entry.mesh.position)
        .addScaledVector(entry.heading, state.species.length * 0.35)
        .addScaledVector(side, (headIndex - 1) * state.species.length * 0.16)
        .add(new THREE.Vector3(0, state.species.length * 0.06, 0));
    const projectileColor =
      state.species.abilityColors?.[state.ability] ??
      (state.ability === "swords" ? COLORS.swords : COLORS.volley);
    const isSword = state.ability === "swords";
    const glow = fxSprite(
      fxTextures.dot,
      projectileColor,
      isSword ? 0.18 : 0.75,
    );
    glow.name = isSword ? "sage_sword_hilt_glow" : "projectile_glow";
    glow.scale.setScalar(isSword ? 0.6 : 9);
    // 飞剑只在剑柄后留小幅辉光，避免九米光团乘弹体缩放后遮住整把剑。
    if (isSword) glow.position.z = 1.4;
    mesh.add(glow);
    scene.add(mesh);
    const trail = [];
    for (let i = 0; i < 8; i += 1) {
      const sprite = fxSprite(fxTextures.dot, projectileColor, 0);
      sprite.visible = false;
      scene.add(sprite);
      trail.push({ sprite, age: 1 });
    }
    // 多颗头分拍射向各自预判点，发射后不追踪，横向变向仍有规避空间。
    const target = entry.lockTarget
      .clone()
      .addScaledVector(
        entry.lockedVelocity,
        headIndex * (state.species.volleyInterval ?? 0.45),
      );
    const velocity = target
      .sub(mesh.position)
      .normalize()
      .multiplyScalar(state.species.projectileSpeed ?? 85);
    if (["scylla", "thunderbarbel"].includes(state.species.kind))
      mesh.quaternion.setFromUnitVectors(UP_AXIS, velocity.clone().normalize());
    if (state.ability === "swords")
      mesh.quaternion.setFromUnitVectors(
        FORWARD_AXIS,
        velocity.clone().normalize(),
      );
    projectiles.push({
      mesh,
      velocity,
      life: state.species.projectileRange
        ? state.species.projectileRange / state.species.projectileSpeed
        : 4,
      hitRadius: state.species.projectileRadius ?? 4,
      damage: state.species.mythic ? state.species.damage : 34,
      ability: state.ability,
      hitMessage: state.species.projectileHitMessage,
      trail,
      trailAge: 0,
    });
  }
  function riverMouthTouches(
    entry,
    player,
    position,
    movementStart,
    forward,
    blocked,
  ) {
    const { target, candidate } = entry.motion;
    const mouth = entry.mesh.userData.mouthAnchors[0].getWorldPosition(target);
    if (blocked(mouth, position)) return false;
    // 嘴部截面宽约 0.06 个身长。用蛇嘴本帧的相对位移扫过玩家自己的碰撞体。
    const hitbox = {
      x: mouth.x,
      y: mouth.y,
      z: mouth.z,
      radius: entry.state.species.length * 0.03,
    };
    const body = {
      colliders: [hitbox],
      forward,
      length: player.length,
      radius: bodyRadius(player.length),
    };
    candidate.copy(movementStart).add(mouth).sub(entry.coilPreviousMouth);
    return (
      isPositionBlocked(position, body) ||
      Boolean(castBodySegment(candidate, position, body))
    );
  }
  function pursueRiverSwimmer(entry, position, distance, dt, blockedBetween) {
    const { species, phase } = entry.state;
    const { target, offset } = entry.motion;
    // 蛇身读实时泳向；水环和戒备反击仍使用各自预警时锁定的落点。
    const lead = offset
      .copy(playerVelocity)
      .multiplyScalar(0.65)
      .clampLength(0, 16);
    target.copy(position).add(lead);
    const direction = offset
      .copy(position)
      .sub(entry.mesh.position)
      .normalize();
    const alignment = entry.heading.dot(direction);
    const facing = THREE.MathUtils.smoothstep(alignment, -0.35, 0.82);
    steerCoilPass(target, entry.mesh.position, target, entry.coilSide * facing);
    // 鼻尖在身体中心前约半个身长。靠近时减速守在玩家身侧，拉开才重新加速追近。
    const spacing = species.length * 0.67;
    const fleeing = Math.max(0, direction.dot(playerVelocity));
    const brake = THREE.MathUtils.smoothstep(distance, spacing * 0.82, spacing);
    const nearPace = 1.8 + (phase === "recover" ? 1 : 3) * brake;
    // 折返到蛇尾后的玩家会短时甩开它。先沿小弧线回头，朝向重新对准再加速。
    const turnPace = species.speed * 0.55 * (1 - facing);
    const topSpeed = species.speed * (0.62 + 0.58 * facing);
    const speed = THREE.MathUtils.clamp(
      nearPace + Math.max(0, distance - spacing) * 0.85 + fleeing,
      turnPace,
      topSpeed,
    );
    moveBoss(entry, target, speed, dt, blockedBetween);
  }
  function moveBoss(
    entry,
    direction,
    speed,
    dt,
    blockedBetween,
    turnRate = entry.state.species.pursuitTurnRate,
  ) {
    if (dt <= 0 || speed <= 0 || entry.state.species.stationary) return;
    blockedBetween = entry.dynamicMovementBlocked || blockedBetween;
    if (entry.navigation) {
      const request = (entry.navigation.request ??= {
        direction: new THREE.Vector3(),
      });
      request.direction.copy(direction);
      request.speed = speed;
      request.turnRate = turnRate;
      request.active = true;
    }
    if (
      entry.state.species.kind === "scylla" ||
      entry.mesh.userData.swimArcProfile
    ) {
      moveLordOnSwimArc(
        entry,
        direction,
        speed,
        dt,
        groundHeightAt,
        blockedBetween,
        turnRate,
      );
      return;
    }
    if (entry.state.species.kind === "azure_dragon") {
      const swim = entry.mesh.userData.azureUndulation;
      if (swim) {
        const request = (entry.motion.azureRequest ??= new THREE.Vector3());
        speed = azureFlightRequest(
          request,
          direction,
          swim.phase,
          speed,
          swim.speed,
          dt,
          entry.state.phase === "dormant" ||
            entry.state.phase === "hunt" ||
            entry.state.phase === "return",
        );
        direction = request;
      }
    }
    if (
      entry.navigation?.recovery?.remaining > 0 &&
      recoverLordMotion(
        entry,
        direction,
        speed,
        dt,
        groundHeightAt,
        blockedBetween,
        turnRate,
      )
    )
      return;
    const step = speed * dt;
    const origin = entry.mesh.position;
    const { side, candidate, lookahead, next } = entry.motion;
    side.set(-direction.z, 0, direction.x).normalize();
    let clear = false;
    // 保留原有的直行、左右绕行和上方避障顺序，不在每帧生成候选数组及向量。
    for (let i = 0; i < 4; i++) {
      candidate.copy(direction);
      if (i === 1 || i === 2)
        candidate.addScaledVector(side, i === 1 ? 1.6 : -1.6).normalize();
      else if (i === 3) {
        candidate.y += 1.6;
        candidate.normalize();
      }
      if (
        entry.state.species.groundbound ||
        entry.state.species.seabedCrawler
      ) {
        candidate.y = 0;
        candidate.normalize();
      }
      lookahead.copy(origin).addScaledVector(candidate, Math.max(7, step + 4));
      if (entry.state.species.seabedCrawler)
        lookahead.y =
          seabedHeight(lookahead.x, lookahead.z) +
          entry.state.species.floorClearance;
      if (
        entry.state.species.groundbound &&
        seabedHeight(lookahead.x, lookahead.z) <
          entry.state.species.minimumGroundHeight
      )
        continue;
      if (entry.groundHabitat) {
        const pose = groundTerrainPose(
          lookahead,
          candidate,
          entry.groundHabitat,
          groundHeightAt,
        );
        if (
          !pose.walkable ||
          !groundTerrainTransition(origin, lookahead, groundHeightAt)
        )
          continue;
        lookahead.y = pose.y;
      }
      if (
        !blockedBetween(origin, lookahead) &&
        (!entry.movementGuard ||
          entry.movementGuard.clear(
            origin,
            lookahead,
            lordHeadingQuaternion(
              (entry.motion.dynamicRotation ||= new THREE.Quaternion()),
              candidate,
              Boolean(entry.groundHabitat || entry.state.species.upright),
              entry.navigation?.pitchLimit,
              entry.mesh.rotation.y,
            ),
          )) &&
        (!entry.navigation ||
          lordMoveClear(
            entry,
            origin,
            lookahead,
            lordHeadingQuaternion(
              entry.navigation.target,
              candidate,
              Boolean(entry.groundHabitat || entry.state.species.upright),
              entry.navigation.pitchLimit,
              entry.mesh.rotation.y,
            ),
            groundHeightAt,
            blockedBetween,
          ))
      ) {
        clear = true;
        break;
      }
    }
    if (!clear) {
      recoverLordMotion(
        entry,
        direction,
        speed,
        dt,
        groundHeightAt,
        blockedBetween,
        turnRate,
      );
      return;
    }
    if (isPenglaiFlyingGuardian(entry.state.species.kind))
      steerPenglaiFlight(
        candidate,
        entry.mesh.quaternion,
        candidate,
        dt,
        turnRate,
      );
    else if (turnRate !== undefined)
      steerBossPursuit(
        entry.heading,
        candidate,
        dt,
        turnRate,
        candidate,
      ).normalize();
    else
      candidate
        .lerpVectors(entry.heading, candidate, 1 - Math.exp(-dt * 3.6))
        .normalize();
    next.copy(origin).addScaledVector(candidate, step);
    if (entry.state.species.seabedCrawler)
      next.y =
        seabedHeight(next.x, next.z) + entry.state.species.floorClearance;
    if (entry.groundHabitat) {
      const pose = groundTerrainPose(
        next,
        candidate,
        entry.groundHabitat,
        groundHeightAt,
      );
      if (
        !pose.walkable ||
        !groundTerrainTransition(origin, next, groundHeightAt)
      )
        return;
      next.y = pose.y;
    }
    if (
      (!entry.state.species.groundbound ||
        seabedHeight(next.x, next.z) >=
          entry.state.species.minimumGroundHeight) &&
      !blockedBetween(origin, next) &&
      (!entry.movementGuard ||
        entry.movementGuard.clear(
          origin,
          next,
          lordHeadingQuaternion(
            (entry.motion.dynamicRotation ||= new THREE.Quaternion()),
            candidate,
            Boolean(entry.groundHabitat || entry.state.species.upright),
            entry.navigation?.pitchLimit,
            entry.mesh.rotation.y,
          ),
        )) &&
      (!entry.navigation ||
        lordMoveClear(
          entry,
          origin,
          next,
          lordHeadingQuaternion(
            entry.navigation.target,
            candidate,
            Boolean(entry.groundHabitat || entry.state.species.upright),
            entry.navigation.pitchLimit,
            entry.mesh.rotation.y,
          ),
          groundHeightAt,
          blockedBetween,
        ))
    ) {
      // 直上/直下仍移动，但直立模型不以零水平向量替换已有朝向。
      if (
        !entry.state.species.upright ||
        candidate.x ** 2 + candidate.z ** 2 > 1e-12
      )
        entry.heading.copy(candidate);
      origin.copy(next);
    } else {
      recoverLordMotion(
        entry,
        direction,
        speed,
        dt,
        groundHeightAt,
        blockedBetween,
        turnRate,
      );
    }
  }
  /** 未发现玩家时沿领域内部的缓慢椭圆巡游；所有位置连续积分，返巢后不瞬移。 */
  function patrolBoss(entry, dt, blockedBetween) {
    if (dt <= 0 || entry.state.species.stationary) return;
    const radius = Math.min(38, entry.radius * 0.32);
    const speed = 3.4;
    entry.patrolAngle += (dt * speed) / radius;
    const direction = entry.motion.target
      .set(
        Math.sin(entry.patrolAngle) * radius * 0.8,
        Math.sin(entry.patrolAngle * 0.75) * 2.4,
        Math.cos(entry.patrolAngle) * radius,
      )
      .add(entry.home)
      .sub(entry.mesh.position);
    const distance = direction.length();
    if (distance < 0.1) return;
    direction.divideScalar(distance);
    moveBoss(
      entry,
      direction,
      Math.min(speed, distance / dt),
      dt,
      blockedBetween,
    );
  }
  /** 喷墨只打断已在交战中的领主；十秒内停留原地，未射出的招式全部取消。 */
  function disorient(center, radius, now, duration = 10) {
    let affected = 0;
    for (const entry of bosses) {
      if (
        !entry.enabled ||
        entry.state.defeated ||
        !["hunt", "windup", "attack", "recover", "disoriented"].includes(
          entry.state.phase,
        ) ||
        entry.mesh.position.distanceTo(center) > radius
      )
        continue;
      entry.disorientedUntil = Math.max(entry.disorientedUntil, now + duration);
      tickBoss(entry.state, 0, { inTerritory: true, disoriented: true });
      entry.previousPhase = "disoriented";
      audio.stopBossAbility?.(entry);
      entry.recovery.startedAt = -1;
      entry.recovery.hit = false;
      entry.ring.visible = false;
      entry.fx.group.visible = false;
      entry.phaseHit = true;
      entry.grapple = createKrakenGrapple();
      entry.mesh.userData.resetKrakenGrip?.();
      entry.mesh.userData.resetLumenLash?.();
      entry.volleyShots = entry.state.species.volleyCount ?? 3;
      affected += 1;
    }
    return affected;
  }
  function recordAttackFeedback(entry, player, result, ranged = false) {
    const message = bossFailureFeedback(entry.state, player, result, {
      ranged,
    });
    if (!message || player.dead || player.won || player.timedOut) return;
    const now = player.elapsed;
    const windowCode = bossAttackFeedback(entry.state, player, { ranged }).code;
    const previous = entry.attackFeedback;
    // 同一轮命中成功要有完整可读时间，持续贴身的冷却失败不能马上盖掉它。
    if (!result.hit && previous?.until > now) {
      if (
        previous.type === "hit" ||
        (previous.windowCode === windowCode &&
          previous.reason === result.reason)
      )
        return;
    }
    entry.attackFeedback = {
      message,
      type: result.hit ? "hit" : "blocked",
      reason: result.reason,
      windowCode,
      until: now + 2.6,
    };
  }
  function torpedoHit(player, entry, contact) {
    return rangedHit(player, entry, contact, false);
  }
  function corpseBlastHit(player, entry, contact) {
    return rangedHit(player, entry, contact, true);
  }
  function rangedHit(player, entry, contact, corpse) {
    if (!entry.enabled) return { hit: false };
    const result = (corpse ? hitBossWithCorpseBlast : hitBossWithTorpedo)(
      player,
      entry.state,
      {
        weakpointHit:
          entry.state.species.damageTarget !== "eye" ||
          polyphemusEyeImpact(entry.mesh, contact),
      },
    );
    if (!corpse) entry.lastTorpedoResult = result;
    recordAttackFeedback(entry, player, result, true);
    if (result.hit) {
      if (entry.floodFx) {
        entry.floodFx.closeCounter();
        entry.ring.visible = false;
      }
      onTorpedoHit?.(contact, entry.state.species.length);
      notify(
        result.defeated
          ? message`击败 ${entry.state.species.label} · 深渊印记已获得 · 生命已补满`
          : corpse
            ? message`尸爆命中 ${entry.state.species.label} · ${entry.state.validatedHits}/${bossRequiredHits(entry.state.species)}`
            : message`鱼雷命中 ${entry.state.species.label} · ${entry.state.validatedHits}/${bossRequiredHits(entry.state.species)}`,
        2,
      );
      if (result.defeated) {
        onDefeat?.(entry, result);
        hideDefeated(entry);
      }
    } else if (corpse && !entry.state.defeated && !player.dead) {
      notify(
        message`尸爆被 ${entry.state.species.label} 挡下 · 等待新的反击窗口`,
        2.8,
      );
    }
    return result;
  }
  function hideDefeated(entry) {
    audio.stopBossAbility?.(entry);
    entry.recovery.startedAt = -1;
    entry.recovery.hit = false;
    entry.attackFeedback = null;
    entry.mesh.visible = entry.label.visible = entry.ring.visible = false;
    if (entry.floodFx?.root.visible) entry.floodFx.reset();
    entry.fx.group.visible = false;
    if (entry.state.species.kind === "polyphemus") {
      boulders?.clear(entry);
      entry.polyphemusEyeMarker?.reset();
    }
    entry.grapple = createKrakenGrapple();
    entry.mesh.userData.resetKrakenGrip?.();
    if (entry.fx.ability === "charge")
      for (const puff of entry.fx.trail) puff.sprite.visible = false;
  }
  function update(
    dt,
    time,
    player,
    position,
    forward,
    {
      blockedBetween,
      boosting = false,
      movementStart = position,
      movementBodies,
      attackForward = forward,
    },
  ) {
    if (disposed) return null;
    bodyGeneration++;
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    active = null;
    if (player.dead || player.won || player.timedOut) {
      for (const entry of bosses) {
        if (entry.floodFx?.root.visible) {
          entry.floodFx.reset();
          entry.ring.visible = false;
        }
        audio.stopBossAbility?.(entry);
        if (entry.state.species.kind === "polyphemus") {
          boulders?.clear(entry);
          entry.polyphemusEyeMarker?.reset();
        }
      }
      return active;
    }
    if (hasPlayerPosition && dt > 0) {
      const measured = position
        .clone()
        .sub(previousPlayerPosition)
        .divideScalar(dt);
      // 瞬移调试、重生和碰撞修正不应把预判点射到领地之外。
      if (measured.length() > 100) measured.set(0, 0, 0);
      playerVelocity.lerp(measured, 1 - Math.exp(-dt * 8));
    } else playerVelocity.set(0, 0, 0);
    framePlayerStart.copy(
      hasPlayerPosition ? previousPlayerPosition : position,
    );
    previousPlayerPosition.copy(position);
    hasPlayerPosition = true;
    for (const entry of bosses) {
      const state = entry.state;
      let krakenBite = false;
      if (!entry.enabled) continue;
      if (state.defeated) {
        if (state.species.kind === "polyphemus")
          boulders?.update(entry, 0, time, position, position);
        hideDefeated(entry);
        continue;
      }
      // 暂停不推进战斗，但已击败的真实身体和遗留弹体仍须保持隐藏。
      if (state.species.kind === "polyphemus" && dt <= 0) continue;
      state.locked = Boolean(
        entry.requiresGuardians?.some(
          (id) =>
            !bosses.some((b) => b.enabled && b.id === id && b.state.defeated),
        ),
      );
      entry.mesh.userData.setLocked?.(state.locked);
      entry.motion.groundStart.copy(entry.mesh.position);
      if (movementBodies)
        (entry.motion.dynamicStartRotation ||= new THREE.Quaternion()).copy(
          entry.mesh.quaternion,
        );
      if (typeof movementBodies === "function") {
        entry.movementGuard ||= createMovementBodyGuard(
          entry.mesh,
          state.species.length,
          () => updateLordBody(entry.mesh),
        );
        entry.movementGuard.beginFrame(movementBodies, entry);
        entry.dynamicMovementBlocked = (from, to, radius = 0) =>
          blockedBetween(from, to, radius) ||
          Boolean(
            movementSegmentHit(
              from,
              to,
              movementBodies(from, to, state.species.length, entry),
              radius,
            ),
          );
      } else {
        entry.movementGuard?.beginFrame(null, entry);
        entry.dynamicMovementBlocked = null;
      }
      const movementBlocked = entry.dynamicMovementBlocked || blockedBetween;
      if (state.ability === "river_coil")
        entry.mesh.userData.mouthAnchors[0].getWorldPosition(
          (entry.coilPreviousMouth ??= new THREE.Vector3()),
        );
      if (entry.navigation) {
        entry.navigation.saved.copy(entry.mesh.quaternion);
        entry.navigation.recoveredThisFrame = false;
        if (entry.navigation.request) entry.navigation.request.active = false;
      }
      const homeDistance = entry.home.distanceTo(position),
        atHome = lordTerritoryContains(entry, position);
      const inTerritory = bossEngagement(state, atHome);
      let habitatEvent;
      if (entry.habitatMotion) {
        const before = entry.movementGuard
          ? {
              position: entry.mesh.position.clone(),
              rotation: entry.mesh.quaternion.clone(),
              heading: entry.heading.clone(),
              state: { ...state },
              elapsed: entry.habitatMotion.elapsed,
              stage: entry.habitatMotion.stage,
              transit: entry.habitatMotion.transit,
              from: entry.habitatMotion.from.clone(),
              landed: entry.habitatMotion.landed,
              splash: entry.habitatMotion.splash,
              plantFeet: entry.habitatMotion.plantFeet,
            }
          : null;
        const setFloodMotion = entry.mesh.userData.setFloodMotion;
        let requestedFloodPose;
        if (before && setFloodMotion)
          entry.mesh.userData.setFloodMotion = (...args) => {
            requestedFloodPose = args;
            setFloodMotion(...args);
          };
        try {
          habitatEvent = stepMapinguariHabitat(
            entry,
            dt,
            position,
            inTerritory,
            groundHeightAt,
          );
        } finally {
          if (before && setFloodMotion)
            entry.mesh.userData.setFloodMotion = setFloodMotion;
        }
        if (
          before &&
          !entry.movementGuard.clear(
            before.position,
            entry.mesh.position,
            entry.mesh.quaternion,
            before.rotation,
          )
        ) {
          entry.mesh.position.copy(before.position);
          entry.mesh.quaternion.copy(before.rotation);
          entry.heading.copy(before.heading);
          Object.assign(entry.habitatMotion, {
            elapsed: before.elapsed,
            stage: before.stage,
            transit: before.transit,
            landed: before.landed,
            splash: before.splash,
            plantFeet: before.plantFeet,
          });
          entry.habitatMotion.from.copy(before.from);
          entry.habitatMotion.heading.copy(before.heading);
          Object.assign(state, before.state);
          const oldFloodPose = entry.movementFloodPose || [
            Math.asin(
              entry.motion.target.set(0, 0, -1).applyQuaternion(before.rotation)
                .y,
            ),
            before.transit,
            before.elapsed,
            0,
            0,
          ];
          setFloodMotion?.(...oldFloodPose);
          entry.mesh.userData.setFloodAttackPose?.(
            state.habitat,
            state.phase,
            state.timer,
          );
          habitatEvent = null;
        } else if (requestedFloodPose)
          entry.movementFloodPose = requestedFloodPose;
        if (entry.habitatMotion.landed && inTerritory)
          notify("马平瓜里落水收势 · 现在可从水中反击", 3);
      }
      const distance = entry.mesh.position.distanceTo(position);
      const reduceFloodMotion = Boolean(
        entry.floodFx && distance < MAPINGUARI_EFFECT_RANGE && reducedMotion(),
      );
      if (
        state.species.pursuitOnUnlock &&
        state.pursuitStarted &&
        !entry.pursuitAnnounced
      ) {
        entry.pursuitAnnounced = true;
        notify("四象护阵已解 · 御剑真君开始全域追击", 3);
      }
      // 领主已在地图准备阶段建好；按玩家距离硬隐藏会让巨兽在水雾中突然闪现。
      // 保留真实模型，由相机视锥与现有水雾决定远景；战斗和领地判定仍独立计算。
      entry.mesh.visible = true;
      entry.label.visible = homeDistance < 175 && !inTerritory;
      entry.contactCooldown = Math.max(0, entry.contactCooldown - dt);
      // 脱离交战时状态机先返回，后续攻击也不会读取视线；持续追击领主仍由inTerritory保留检测。
      const giant = state.species.kind === "polyphemus";
      // 独眼从真实眼部发现目标；侧后发现与能否开始正向投掷分开。
      const sightAnchor = giant
        ? entry.mesh.userData.eyeAnchor
        : entry.habitatMotion && entry.mesh.userData.roarMouth;
      const sightOrigin = sightAnchor
        ? sightAnchor.getWorldPosition(entry.motion.target)
        : entry.mesh.position;
      const sight = inTerritory && !blockedBetween(sightOrigin, position);
      const turn = entry.polyphemusTurn?.update(
        dt,
        sight && distance <= state.species.wakeRange ? position : null,
        {
          phase: state.phase,
          locked:
            state.phase === "attack" ||
            (state.phase === "windup" &&
              state.timer + dt >=
                state.phaseDuration - state.species.lockWindow),
          active:
            !state.locked &&
            state.phase !== "disoriented" &&
            time >= entry.disorientedUntil,
        },
      );
      if (turn) entry.heading.copy(turn.heading);
      const frontalAim =
        state.species.kind !== "polyphemus" ||
        polyphemusCanAim(
          entry.mesh.quaternion,
          entry.motion.target.copy(position).sub(entry.mesh.position),
        );
      tickBoss(state, dt, {
        inTerritory: inTerritory && !state.locked,
        distance,
        lineOfSight:
          sight &&
          (state.species.kind !== "scylla" ||
            state.phase !== "hunt" ||
            scyllaCanAim(
              entry.mesh.quaternion,
              entry.motion.target.copy(position).sub(entry.mesh.position),
            )),
        aimReady:
          !entry.habitatMotion?.transit &&
          (state.species.kind !== "rootjaw" ||
            rootjawFacesTarget(entry, position)) &&
          (!giant || (frontalAim && Boolean(turn?.aligned))),
        playerAlive: !player.dead && !player.won && !player.timedOut,
        disoriented: time < entry.disorientedUntil,
        // 巨颚必须真正回到巡游圈再待机；边缘受阻不能在四秒后降为慢速巡游。
        returnComplete:
          state.species.kind !== "rootjaw" ||
          entry.mesh.position.distanceTo(entry.home) <=
            Math.min(38, entry.radius * 0.32),
      });
      if (state.phase !== entry.previousPhase) {
        enterPhase(entry, position);
        entry.previousPhase = state.phase;
      }
      if (
        habitatEvent &&
        habitatEvent !== "branchLand" &&
        distance < MAPINGUARI_EFFECT_RANGE
      )
        audio.mapinguariCue?.(habitatEvent, { owner: entry, distance });
      if (
        state.phase === "windup" &&
        state.timer < state.phaseDuration - state.species.lockWindow &&
        frontalAim &&
        (!giant || (sight && distance <= state.species.engageRange))
      )
        lockAttack(entry, position);
      const attack = state.phase === "attack",
        windup = state.phase === "windup",
        recover = state.phase === "recover";
      if (attack && dt > 0) {
        for (const index of lordAttackBeats(state, entry.audioAttackTime ?? -1))
          audio.bossAbility?.(state.species.kind, state.ability, {
            owner: entry,
            index,
            distance,
            duration: state.phaseDuration - state.timer,
          });
        entry.audioAttackTime = state.timer;
      }
      if (
        state.ability === "river_coil" &&
        (state.phase === "hunt" || windup || attack)
      ) {
        pursueRiverSwimmer(entry, position, distance, dt, blockedBetween);
      } else if (!entry.habitatMotion && state.phase === "hunt") {
        const intercept = position
          .clone()
          .addScaledVector(playerVelocity, Math.min(1.4, distance / 65));
        const huntingDirection = intercept.sub(entry.mesh.position).normalize();
        if (state.species.kind === "rootjaw")
          stalkRootjaw(
            entry,
            huntingDirection,
            distance,
            seabedHeight(entry.mesh.position.x, entry.mesh.position.z),
          );
        if (state.species.kind === "thunderbarbel") {
          // 从弧线侧翼切入根窟，转过身才放电，左右绕行随攻击轮次交替。
          const side = state.attackCount % 2 ? 1 : -1;
          huntingDirection.applyAxisAngle(
            UP_AXIS,
            side * Math.min(0.56, distance / 220),
          );
        }
        moveBoss(
          entry,
          huntingDirection,
          state.species.speed,
          dt,
          blockedBetween,
        );
      } else if (
        windup &&
        state.species.kind === "rootjaw" &&
        state.timer < state.phaseDuration - state.species.lockWindow
      ) {
        const aim = entry.motion.target
          .copy(entry.lockTarget)
          .sub(entry.mesh.position);
        if (aim.lengthSq() > 1e-6)
          moveBoss(entry, aim.normalize(), 8, dt, blockedBetween);
        alignRootjawCharge(entry);
      } else if (
        windup &&
        state.timer < state.phaseDuration - state.species.lockWindow &&
        state.species.windupAdvanceSpeeds?.[state.ability] &&
        distance > state.species.length * 0.65
      ) {
        const approach = entry.motion.target
          .copy(position)
          .sub(entry.mesh.position)
          .normalize();
        moveBoss(
          entry,
          approach,
          state.species.windupAdvanceSpeeds[state.ability],
          dt,
          blockedBetween,
        );
      } else if (!entry.habitatMotion && recover) {
        const guard = entry.recovery;
        if (
          guard.startedAt < 0 &&
          recoveryGuardCanStart(state, distance, player.length, sight)
        ) {
          guard.startedAt = state.timer;
          guard.direction
            .copy(FORWARD_AXIS)
            .applyQuaternion(entry.mesh.quaternion)
            .normalize();
          guard.orientation.copy(entry.mesh.quaternion);
          notify(
            "收势戒备 · 正面将有反击，绕到侧背",
            LORD_RECOVERY.warning + LORD_RECOVERY.strike,
          );
        }
        const status = recoveryGuardStatus(guard.startedAt, state.timer);
        if (status === "strike" && !guard.audioPlayed) {
          guard.audioPlayed = true;
          audio.bossAbility?.(state.species.kind, "charge", {
            owner: entry,
            distance,
            duration: LORD_RECOVERY.strike,
            strength: 0.45,
          });
        }
        if (status === "warning" || status === "strike") {
          // 方向与身体朝向在预警时锁定，沿标记小幅前移，不追踪已侧闪的玩家。
          entry.heading.copy(guard.direction);
          moveBoss(
            entry,
            guard.direction,
            status === "warning" ? 2 : 6,
            dt,
            blockedBetween,
            0,
          );
        } else if (state.ability === "river_coil") {
          pursueRiverSwimmer(entry, position, distance, dt, blockedBetween);
        } else {
          const toPlayer = entry.motion.target
            .copy(position)
            .sub(entry.mesh.position)
            .normalize();
          const direction = entry.motion.offset
            .set(-toPlayer.z, 0, toPlayer.x)
            .multiplyScalar(guard.side);
          const spacing = state.species.length * 0.55 + player.length * 0.4;
          direction.addScaledVector(toPlayer, distance < spacing ? -0.35 : 0.5);
          if (direction.lengthSq() < 1e-9) direction.copy(entry.heading);
          direction.normalize();
          moveBoss(
            entry,
            direction,
            recoverySpeed(state),
            dt,
            blockedBetween,
            state.openingSpent
              ? LORD_RECOVERY.spentTurnRate
              : LORD_RECOVERY.turnRate,
          );
        }
      } else if (!entry.habitatMotion && state.phase === "return") {
        const back = entry.home.clone().sub(entry.mesh.position);
        if (back.length() > 2) {
          back.normalize();
          moveBoss(entry, back, 22, dt, blockedBetween);
        }
      } else if (!entry.habitatMotion && state.phase === "dormant") {
        patrolBoss(entry, dt, blockedBetween);
      } else if (attack && state.ability === "vortex") {
        const toVortex = entry.motion.target
          .copy(entry.attackOrigin)
          .sub(entry.mesh.position);
        if (toVortex.length() > 9)
          moveBoss(entry, toVortex.normalize(), 30, dt, blockedBetween);
      } else if (attack && state.ability === "charge") {
        const old = entry.mesh.position.clone();
        const next = old
          .clone()
          .addScaledVector(
            entry.heading,
            state.species.kind === "rootjaw"
              ? rootjawRushDistance(state, dt)
              : state.species.chargeSpeed * dt,
          );
        if (state.species.groundbound) {
          next.y =
            seabedHeight(next.x, next.z) +
            groundCreatureClearance(entry.mesh, state.species.length, 3) +
            Math.sin(Math.min(1, state.timer / state.phaseDuration) * Math.PI) *
              24;
        }
        const groundPose = entry.groundHabitat
          ? groundTerrainPose(
              next,
              entry.heading,
              entry.groundHabitat,
              groundHeightAt,
            )
          : null;
        if (
          (!groundPose ||
            (groundPose.walkable &&
              groundTerrainTransition(old, next, groundHeightAt))) &&
          (!state.species.groundbound ||
            seabedHeight(next.x, next.z) >=
              state.species.minimumGroundHeight) &&
          !movementBlocked(old, next) &&
          (!entry.movementGuard ||
            entry.movementGuard.clear(old, next, entry.mesh.quaternion)) &&
          (!entry.navigation ||
            lordMoveClear(
              entry,
              old,
              next,
              entry.mesh.quaternion,
              groundHeightAt,
              movementBlocked,
            ))
        )
          entry.mesh.position.copy(next);
        const sweep = new THREE.Line3(
          old,
          entry.mesh.position,
        ).closestPointToPoint(position, true, new THREE.Vector3());
        if (
          !state.species.chargeBodyContact &&
          !entry.phaseHit &&
          sight &&
          sweep.distanceTo(position) <
            state.species.length * 0.2 + player.length * 0.16
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            state.species.kind === "white_tiger"
              ? "白虎跃扑命中 · 侧闪或升高避开"
              : state.species.skillLabels?.charge
                ? "御剑冲阵命中 · 向侧面或上下闪避"
                : "毁灭冲锋命中 · 锁定后向侧面闪避",
          );
      }
      if (attack && ["volley", "swords"].includes(state.ability)) {
        while (
          entry.volleyShots < (state.species.volleyCount ?? 3) &&
          state.timer >=
            entry.volleyShots * (state.species.volleyInterval ?? 0.45)
        ) {
          fireVolley(entry, entry.volleyShots);
          entry.volleyShots += 1;
        }
      }
      if (
        !entry.habitatMotion &&
        !entry.navigation &&
        !state.species.stationary
      )
        entry.mesh.position.y = Math.min(
          entry.maxCenterY,
          Math.max(
            entry.mesh.position.y,
            seabedHeight(entry.mesh.position.x, entry.mesh.position.z) +
              (state.species.floorClearance ?? state.species.length * 0.2 + 3),
          ),
        );
      if (state.species.seabedCrawler)
        entry.mesh.position.y =
          seabedHeight(entry.mesh.position.x, entry.mesh.position.z) +
          state.species.floorClearance;
      // 普通领主留在领域；持续追击守卫仅在解锁后解除领域距离限制。
      const fromHome = entry.motion.offset
        .copy(entry.mesh.position)
        .sub(entry.home);
      if (
        !entry.navigation &&
        !state.pursuitStarted &&
        fromHome.length() > entry.radius + 22
      )
        entry.mesh.position
          .copy(entry.home)
          .add(fromHome.setLength(entry.radius + 22));
      if (state.species.groundbound)
        entry.mesh.position.y =
          groundTerrainPose(
            entry.mesh.position,
            entry.heading,
            entry.groundHabitat,
            groundHeightAt,
          ).y +
          (attack
            ? Math.sin(
                Math.min(1, state.timer / state.phaseDuration) * Math.PI,
              ) * 24
            : 0);
      if (state.species.upright || state.species.groundbound) {
        entry.heading.y = 0;
        entry.heading.normalize();
      }
      const orientation =
        state.species.upright || state.species.groundbound
          ? uprightHeadingQuaternion(
              entry.motion.orientation,
              entry.heading,
              entry.mesh.rotation.y,
            )
          : entry.mesh.userData.aquaticUpright
            ? aquaticHeading(
                entry.motion.orientation,
                entry.heading,
                entry.mesh.rotation.y,
                entry.mesh.userData.aquaticPitchLimit,
              )
            : aquaticHeading(
                entry.motion.orientation,
                entry.heading,
                entry.mesh.rotation.y,
                creaturePitchLimit(state.species, entry.mesh.userData),
              );
      // 地面与限俯仰游姿的移动朝向已平滑；再次滞后会让躯体横滑并偏离已验证的占地。
      if (entry.habitatMotion || entry.navigation?.recoveredThisFrame) {
        // 恢复分支已检查并设置本帧完整姿态，不能再转一次而扫进障碍。
      } else if (state.species.kind === "scylla")
        updateScyllaSwimAttitude(
          entry.mesh.quaternion,
          entry.motion.target
            .copy(entry.mesh.position)
            .sub(entry.motion.groundStart),
          dt,
          state.species.length,
        );
      else if (isPenglaiFlyingGuardian(state.species.kind))
        updatePenglaiFlightAttitude(entry.mesh.quaternion, entry.heading, dt);
      else if (state.species.stationary) {
        // 定点巨人由真实踏步控制朝向，不能在通用直立分支中每帧归零。
        if (!entry.polyphemusTurn) entry.mesh.quaternion.identity();
      } else if (Number.isFinite(entry.mesh.userData.aquaticTurnRate))
        // 锁定瞬间可能换向；有界转动避免长躯一帧翻身，随后仍检查实际完整姿态。
        entry.mesh.quaternion.rotateTowards(
          orientation,
          entry.mesh.userData.aquaticTurnRate * dt,
        );
      else if (
        state.species.groundbound ||
        Number.isFinite(entry.mesh.userData.aquaticPitchLimit)
      )
        entry.mesh.quaternion.copy(orientation);
      else
        updateCreatureAttitude(
          entry.mesh.quaternion,
          entry.heading,
          dt,
          creaturePitchLimit(state.species, entry.mesh.userData),
          2,
        );
      if (
        entry.navigation &&
        !lordMoveClear(
          entry,
          entry.motion.groundStart,
          entry.mesh.position,
          entry.mesh.quaternion,
          groundHeightAt,
          movementBlocked,
          entry.navigation.saved,
        )
      ) {
        entry.mesh.position.copy(entry.motion.groundStart);
        entry.mesh.quaternion.copy(entry.navigation.saved);
        entry.heading.copy(FORWARD_AXIS).applyQuaternion(entry.mesh.quaternion);
        const request = entry.navigation.request;
        if (request?.active)
          recoverLordMotion(
            entry,
            request.direction,
            request.speed,
            dt,
            groundHeightAt,
            movementBlocked,
            request.turnRate,
          );
      }
      if (
        entry.movementGuard &&
        !entry.navigation &&
        !entry.habitatMotion &&
        !entry.movementGuard.clear(
          entry.motion.groundStart,
          entry.mesh.position,
          entry.mesh.quaternion,
          entry.motion.dynamicStartRotation,
        )
      ) {
        entry.mesh.position.copy(entry.motion.groundStart);
        entry.mesh.quaternion.copy(entry.motion.dynamicStartRotation);
        entry.heading.copy(FORWARD_AXIS).applyQuaternion(entry.mesh.quaternion);
      }
      // 用实际通过地形和碰撞检查后的位移驱动步态；被阻挡时不能原地迈腿。
      entry.mesh.userData.setGroundTravel?.(
        entry.habitatMotion?.plantFeet
          ? 0
          : Math.hypot(
              entry.mesh.position.x - entry.motion.groundStart.x,
              entry.mesh.position.z - entry.motion.groundStart.z,
            ),
        dt,
      );
      entry.mesh.userData.setSwimTravel?.(
        entry.mesh.position.distanceTo(entry.motion.groundStart),
        dt,
      );
      entry.mesh.userData.setBossPhase?.(
        attack &&
          entry.grapple.spent &&
          !entry.mesh.userData.krakenIntake?.state.biting
          ? "recover"
          : state.phase,
        state.ability,
      );
      if (entry.fx.rootjaw)
        entry.mesh.userData.setRootjawGape?.(
          windup
            ? Math.min(1, state.timer / 0.7)
            : attack
              ? 1 - THREE.MathUtils.smoothstep(state.timer, 0.05, 0.38)
              : 0,
        );
      entry.mesh.userData.setBarbelVolley?.(
        attack ? state.timer : -1,
        state.species.volleyInterval,
      );
      entry.mesh.userData.setKrakenTarget?.(position);
      if (!attack || state.ability !== "vortex") entry.grapple.escapeCost = 0;
      entry.mesh.userData.setKarkinosCombat?.({
        phase: state.phase,
        ability: state.ability === "fault" ? "fissure" : state.ability,
        progress: state.timer / Math.max(0.001, state.phaseDuration),
      });
      // 眼睛和上身也遵守已承诺的锁点，不能脚下停止后还隔墙追看玩家。
      entry.mesh.userData.setPolyphemusTarget?.(
        attack ||
          (windup &&
            state.timer >= state.phaseDuration - state.species.lockWindow)
          ? entry.lockTarget
          : sight && distance <= state.species.engageRange
            ? position
            : null,
      );
      entry.mesh.userData.setPolyphemusCombat?.({
        phase: state.phase,
        ability: state.ability,
        progress: state.timer / Math.max(0.001, state.phaseDuration),
      });
      entry.mesh.userData.setLadonCombat?.({
        phase: state.phase,
        ability: state.ability,
        progress: state.timer / Math.max(0.001, state.phaseDuration),
      });
      entry.mesh.userData.setWeaverSweep?.(
        (attack
          ? state.timer / state.phaseDuration - 0.5
          : windup
            ? -0.5 * Math.min(1, state.timer / 0.6)
            : recover
              ? 0.5 * Math.max(0, 1 - state.timer / 0.6)
              : 0) * TIDAL_LOOM.sweep,
      );
      entry.mesh.userData.setAzureBreathTarget?.(
        (windup || attack) && state.ability === "water"
          ? entry.lockTarget
          : null,
      );
      entry.mesh.userData.setKrakenGrip?.(
        attack && entry.grapple.held ? 1 : windup ? 0.2 : 0,
      );
      if (state.phase !== "disoriented")
        entry.mesh.userData.animate?.(
          time,
          attack ? 2.5 : recover ? 0.35 : state.phase === "dormant" ? 0.7 : 1.2,
        );
      if (state.species.kind === "polyphemus") {
        entry.polyphemusTurn?.applyPose();
        entry.polyphemusEyeMarker?.update(entry, position, time);
        boulders ||= createPolyphemusBoulders(scene);
        entry.playerRadius = player.length * 0.16;
        boulders.update(entry, dt, time, movementStart || position, position, {
          blocked: blockedBetween,
          hit: (amount, text) => damage(player, amount, text),
          active: !player.dead && !player.won && !player.timedOut,
        });
      }
      if (state.species.kind === "ladon") {
        const hit = stepLadonSweep(
          (entry.ladonSweep ||= createLadonSweepTracker()),
          entry.mesh.userData.tailSweepAnchors || [],
          movementStart || position,
          position,
          {
            active:
              attack &&
              state.ability === "tail_sweep" &&
              dt > 0 &&
              !entry.phaseHit,
            radius: player.length * 0.16,
            scale: state.species.length,
            blocked: blockedBetween,
          },
        );
        if (hit)
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "盘柱横扫命中 · 改变高度或退到柱后，收势后反击",
          );
      }
      if (
        attack &&
        state.ability === "charge" &&
        state.species.chargeBodyContact &&
        dt > 0 &&
        !entry.phaseHit &&
        sight
      ) {
        // 在玩家碰撞分离前，使用已通过地形检查的实际姿态实体。
        // 相对位移覆盖高速交错，不扩大不可见攻击半径。
        const colliders = updateLordBody(entry.mesh);
        entry.bodyGeneration = bodyGeneration;
        entry.motion.target
          .copy(movementStart)
          .add(entry.mesh.position)
          .sub(entry.motion.groundStart);
        if (
          castBodySegment(entry.motion.target, position, {
            colliders,
            radius: bodyRadius(player.length),
            length: player.length,
            forward,
          })
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            state.species.kind === "rootjaw"
              ? "裂颚扑袭命中 · 侧闪避开双排齿痕"
              : "毁灭冲锋命中 · 锁定后向侧面闪避",
          );
      }
      if (
        state.species.seabedCrawler &&
        entry.mesh.userData.fitKarkinosTerrain
      ) {
        const lift = entry.mesh.userData.fitKarkinosTerrain(seabedHeight);
        if (lift > 0) {
          entry.mesh.position.y += lift;
          entry.mesh.userData.fitKarkinosTerrain(seabedHeight);
        }
      }
      if (state.ability === "lash" && (windup || attack))
        updateLumenLash(entry, player, position, attack, blockedBetween);
      else entry.lashReady = false;
      entry.ring.geometry.setDrawRange(0, Infinity);
      entry.ring.rotation.set(-Math.PI / 2, 0, 0);
      entry.ring.material.color.setHex(
        state.species.abilityColors?.[state.ability] ?? COLORS[state.ability],
      );
      entry.ring.visible =
        !state.species.western &&
        !["loom", "water", "lash", "roar"].includes(state.ability) &&
        !(attack && state.species.pulseWaveCount > 1) &&
        (windup || attack);
      if (state.ability === "river_coil" || entry.fx.rootjaw)
        entry.ring.visible = false;
      entry.ring.position.copy(
        ["pulse", "vortex"].includes(state.ability)
          ? entry.attackOrigin
          : entry.mesh.position,
      );
      const ringSize =
        state.ability === "vortex"
          ? state.species.abilityRadius
          : state.ability === "pulse"
            ? windup
              ? state.species.abilityRadius
              : 8 +
                ((state.species.abilityRadius - 8) * state.timer) /
                  state.phaseDuration
            : state.species.length * 0.65;
      if (entry.floodFx) entry.ring.renderOrder = 0;
      entry.ring.scale.setScalar(ringSize);
      entry.ring.material.opacity = windup
        ? 0.35 + Math.sin(time * 12) * 0.2
        : 0.8;
      const recoveryGuard = recover
        ? recoveryGuardStatus(entry.recovery.startedAt, state.timer)
        : "idle";
      if (recoveryGuard === "warning" || recoveryGuard === "strike") {
        // 复用原有72段警戒圈，裁成锁定正面的120度弧，不新增网格/纹理/灯。
        entry.ring.visible = true;
        entry.ring.geometry.setDrawRange(0, 24 * 3);
        entry.ring.position.copy(entry.mesh.position);
        entry.ring.quaternion.copy(entry.recovery.orientation);
        entry.ring.rotateX(-Math.PI / 2);
        entry.ring.rotateZ(Math.PI / 6);
        entry.ring.scale.setScalar(
          state.species.length * 0.55 + player.length * 0.45,
        );
        entry.ring.material.color.setHex(LORD_RECOVERY.color);
        entry.ring.material.opacity =
          recoveryGuard === "warning" ? 0.5 + 0.15 * Math.sin(time * 10) : 0.9;
      }
      if ((attack || windup) && state.ability === "water")
        waterPath(entry, blockedBetween);
      if (state.ability === "undertow" && (windup || attack))
        entry.mesh.userData.mouthAnchors?.[0]?.getWorldPosition(
          entry.attackOrigin,
        );
      if (
        state.species.kind === "karkinos" &&
        state.ability === "fault" &&
        (windup || attack)
      )
        entry.karkinosFaultField = updateKarkinosFaultField(
          entry.karkinosFaultField,
          entry.attackOrigin,
          entry.heading,
          seabedHeight,
          blockedBetween,
        );
      if (
        attack &&
        state.habitat === "branch" &&
        !entry.canopyPodBlocked &&
        dt > 0 &&
        state.timer - dt < POD_IMPACT.flight
      ) {
        entry.canopyPodBlocked = blockedBetween(
          floodPodPosition(entry, state.timer - dt, entry.motion.target),
          floodPodPosition(entry, state.timer, entry.motion.next),
        );
      }
      updateAbilityFx(
        entry.fx,
        entry,
        dt,
        time,
        windup,
        attack,
        ringSize,
        seabedHeight,
        reduceFloodMotion ||
          ((entry.fx.barbelCharge || entry.fx.rootjaw) && reducedMotion()),
      );
      if (!attack || !sight) {
        if (entry.grapple.held) entry.grapple.spent = true;
        entry.grapple.held = false;
      }
      if (attack && sight) {
        if (state.ability === "undertow") {
          const pull = undertowPressure(
            position,
            entry.attackOrigin,
            entry.heading,
          );
          if (pull > 0 && !blockedBetween(entry.attackOrigin, position)) {
            const toward = entry.motion.offset
              .copy(entry.attackOrigin)
              .sub(position);
            const distance = toward.length();
            const next = entry.motion.next
              .copy(position)
              .addScaledVector(
                toward.normalize(),
                Math.min(pull * dt, distance),
              );
            if (!blockedBetween(position, next)) position.copy(next);
            if (
              distance < ODYSSEY_ATTACKS.undertow.core &&
              state.timer > 1.5 &&
              !entry.phaseHit
            )
              entry.phaseHit = damage(
                player,
                state.species.damage,
                "巨口吞潮命中 · 横向离开吸流锥，借岩礁阻断水路",
              );
          }
        }
        if (
          state.ability === "surge" &&
          !entry.phaseHit &&
          inTidalWall(
            position,
            entry.attackOrigin,
            entry.heading,
            state.timer,
            dt,
            player.length * 0.12,
          ) &&
          !blockedBetween(entry.attackOrigin, position)
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "逆潮巨墙命中 · 向两侧或上下让开锁定航道",
          );
        if (
          state.ability === "claw" &&
          !entry.phaseHit &&
          inCrabClaws(
            position,
            entry.attackOrigin,
            entry.heading,
            player.length * 0.12,
            state.timer,
            dt,
          ) &&
          !blockedBetween(entry.attackOrigin, position)
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "破礁双钳命中 · 近身也会扫钳，退到背侧或上方",
          );
        if (
          state.ability === "fault" &&
          !entry.phaseHit &&
          inReefFault(
            position,
            entry.attackOrigin,
            entry.heading,
            state.timer,
            dt,
            seabedHeight,
            player.length * 0.12,
            entry.karkinosFaultField,
          ) &&
          !blockedBetween(entry.attackOrigin, position)
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "礁脊三裂命中 · 上浮离开海床，或穿过三路间隙",
          );
        if (
          state.ability === "loom" &&
          !entry.phaseHit &&
          inTidalLoom(
            position,
            entry.attackOrigin,
            entry.heading,
            state.timer,
            state.phaseDuration,
            player.length * 0.12,
          ) &&
          !blockedBetween(entry.attackOrigin, position)
        ) {
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "潮汐织网命中 · 避开错层压力带与扇区",
          );
          if (entry.phaseHit)
            position.addScaledVector(
              entry.motion.offset
                .copy(position)
                .sub(entry.attackOrigin)
                .normalize(),
              3,
            );
        }
        if (
          state.ability === "water" &&
          !entry.phaseHit &&
          entry.waterRange > 0 &&
          inWaterBreath(
            position,
            entry.waterOrigin,
            entry.waterDirection,
            entry.waterRange,
            state.species.breathRadius,
            player.length * 0.12,
          ) &&
          !blockedBetween(entry.waterOrigin, position)
        ) {
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "沧溟龙息命中 · 横向或升降避开水流",
          );
        }
        if (
          state.ability === "river_coil" &&
          !entry.phaseHit &&
          dt > 0 &&
          coilTouches(
            framePlayerStart,
            position,
            entry.attackOrigin,
            entry.coilYaw,
            state.species.abilityRadius,
            Math.max(0, state.timer - dt) / state.phaseDuration,
            state.timer / state.phaseDuration,
            player.length * 0.12,
          ) &&
          !blockedBetween(entry.attackOrigin, position)
        ) {
          entry.phaseHit = damage(
            player,
            state.species.damage,
            "双鳞盘流命中 · 换层或穿过金色缺口",
          );
        }
        if (state.ability === "vortex") {
          const mouth = entry.mesh.userData.mouthAnchors?.[0];
          if (mouth) mouth.getWorldPosition(entry.motion.target);
          else entry.motion.target.copy(entry.mesh.position);
          let mouthDistance = entry.motion.target.distanceTo(position);
          const coreDistanceBefore =
            entry.attackOrigin.distanceTo(movementStart);
          const beforeDistance = entry.motion.target.distanceTo(movementStart);
          const clearMaw = !blockedBetween(entry.motion.target, position);
          const restrained =
            !entry.grapple.spent &&
            clearMaw &&
            (entry.grapple.held ||
              Math.min(
                coreDistanceBefore,
                entry.attackOrigin.distanceTo(position),
              ) < state.species.abilityRadius);
          const outward = entry.motion.offset
            .copy(position)
            .sub(entry.motion.target)
            .normalize()
            .dot(forward);
          const escaped = tryKrakenEscape(entry.grapple, player, {
            dt,
            distance: Math.min(beforeDistance, mouthDistance),
            active: restrained,
            boosting,
            outward,
          });
          if (escaped) notify("冲刺挣脱 · 本轮漩涡不再束缚你", 1.8);
          // Unpaid pressure opposes only outward swimming, preserving lateral steering
          // and the ability to break the tether with real terrain. Never teleport to the maw.
          if (
            restrained &&
            !escaped &&
            dt > 0 &&
            coreDistanceBefore < state.species.abilityRadius
          ) {
            const radial = entry.motion.offset
              .copy(position)
              .sub(entry.motion.target)
              .normalize();
            const outwardStep = Math.max(
              0,
              entry.motion.next.copy(position).sub(movementStart).dot(radial),
            );
            const next = entry.motion.next
              .copy(position)
              .addScaledVector(radial, -outwardStep);
            if (!blockedBetween(position, next)) position.copy(next);
            mouthDistance = entry.motion.target.distanceTo(position);
          }
          const forces = krakenGrappleForces(
            mouthDistance,
            entry.grappleForces,
          );
          const toCenter = entry.motion.offset
            .copy(entry.attackOrigin)
            .sub(position);
          const coreDistance = toCenter.length();
          const clear = !blockedBetween(entry.attackOrigin, position);
          const vortexPulling =
            coreDistance < state.species.abilityRadius &&
            clear &&
            !entry.grapple.held &&
            !entry.grapple.spent;
          if (vortexPulling) {
            const proposed = entry.motion.next
              .copy(position)
              .addScaledVector(
                toCenter.normalize(),
                Math.min(forces.pullSpeed * dt, coreDistance),
              );
            if (!blockedBetween(position, proposed)) position.copy(proposed);
          }
          // 涡流提案可能已移动玩家，缠腕判定与力度必须使用更新后的口器距离。
          const gripDistance = entry.motion.target.distanceTo(position);
          krakenGrappleForces(gripDistance, forces);
          const gripClear =
            clear && !blockedBetween(entry.motion.target, position);
          const event = tickKrakenGrapple(entry.grapple, dt, {
            coreDistance,
            mouthDistance: gripDistance,
            clear: gripClear,
          });
          krakenBite = event === "bite";
          if (event === "grabbed")
            notify(
              message`触腕缠绕 · 向外冲刺需${entry.grapple.escapeCost}体力，或借掩体！`,
              KRAKEN_GRAPPLE.biteDelay + 0.2,
            );
          if (event === "escaped") notify("挣脱触腕 · 绞咬已被打断", 1.5);
          if (vortexPulling || entry.grapple.held)
            player.stamina = Math.max(
              0,
              player.stamina - forces.staminaDrain * dt,
            );
          if (entry.grapple.held && gripDistance > 0.01) {
            const next = entry.motion.next
              .copy(position)
              .addScaledVector(
                entry.motion.offset
                  .copy(entry.motion.target)
                  .sub(position)
                  .normalize(),
                Math.min(forces.gripPullSpeed * dt, gripDistance),
              );
            if (!blockedBetween(position, next)) position.copy(next);
          }
          if (event === "bite" && !entry.phaseHit)
            entry.phaseHit = damage(
              player,
              state.species.damage * KRAKEN_GRAPPLE.damageMultiplier,
              "深渊绞咬 · 未脱离涡心，被触腕拖入口器！",
            );
        }
        if (
          state.ability === "roar" &&
          !entry.phaseHit &&
          (entry.habitatMotion
            ? floodAttackContact(
                entry,
                framePlayerStart,
                position,
                Math.max(0, state.timer - dt),
                state.timer,
                player.length * 0.13,
                blockedBetween,
              )
            : guardianRoarContact(
                framePlayerStart,
                position,
                entry.attackOrigin,
                entry.roarHeading,
                Math.max(0, state.timer - dt),
                state.timer,
                state.species.roar,
                player.length * 0.13,
              ) && !blockedBetween(entry.attackOrigin, position))
        )
          entry.phaseHit = damage(
            player,
            state.species.damage,
            state.species.habitatHitMessages?.[state.habitat] ??
              state.species.roar.hitMessage ??
              "虎啸音浪命中 · 横移或升降离开音浪",
          );
        if (state.ability === "pulse") {
          const radial = Math.hypot(
            position.x - entry.attackOrigin.x,
            position.z - entry.attackOrigin.z,
          );
          for (
            let wave = 0;
            wave < (state.species.pulseWaveCount ?? 1);
            wave++
          ) {
            const radius = guardianPulseRadius(
              state.species,
              wave,
              state.timer,
              state.phaseDuration,
            );
            if (
              radius >= 0 &&
              Math.abs(radial - radius) < (state.species.pulseBand ?? 8) &&
              Math.abs(position.y - entry.attackOrigin.y) <
                (state.species.pulseHalfHeight ?? 10) &&
              !entry.pulseHits[wave] &&
              (!(state.species.pulseWaveCount > 1) ||
                !blockedBetween(entry.attackOrigin, position))
            ) {
              entry.pulseHits[wave] = damage(
                player,
                state.species.damage,
                state.species.kind === "black_tortoise"
                  ? "玄甲震波命中 · 上下换层避开连续震波"
                  : state.species.kind === "brine_regent"
                    ? "盐晶震层命中 · 上浮或下潜避开锁定水层"
                    : state.species.western
                      ? "退潮震环命中 · 上浮或下潜避开锁定水层"
                      : "遗迹脉冲命中 · 上下换层可躲避",
              );
              entry.phaseHit ||= entry.pulseHits[wave];
            }
          }
        }
      }
      // 跟随可见前端姿态；乌贼只校准外套膜帽尖，后方口腕仍不参与领主近战。
      const meleeForward = attackForward || forward;
      const mouth = lordPlayerContactPoint(player, position, meleeForward);
      const minimumLength = state.species.minAttackLength;
      const canAttempt =
        inTerritory &&
        !player.dead &&
        !player.won &&
        !player.timedOut &&
        player.length >= minimumLength;
      if (canAttempt || !state.contactArmed || recoveryGuard === "strike") {
        const radius = lordPlayerContactRadius(player.length);
        const bodyContact = findBossContact(entry.mesh, mouth, radius, {
          visibleBody: true,
        });
        const eyeContact =
          state.species.damageTarget === "eye"
            ? findPolyphemusEyeContact(entry.mesh, mouth, radius, {
                blocked: blockedBetween,
              })
            : null;
        const contact = eyeContact || bodyContact;
        updateBossContact(
          state,
          state.species.damageTarget === "eye"
            ? Boolean(eyeContact)
            : Boolean(contact),
          dt,
        );
        const contactUnblocked =
          Boolean(contact) && !blockedBetween(mouth, contact);
        if (
          recoveryGuard === "strike" &&
          !entry.recovery.hit &&
          contact &&
          inRecoveryGuard(
            entry.motion.offset.copy(position).sub(entry.mesh.position),
            entry.recovery.direction,
          ) &&
          contactUnblocked
        ) {
          // 每次戒备只结算一次轻反击，不叠加普通贴身伤害，也不关闭可用咬击窗口。
          entry.recovery.hit = damage(
            player,
            state.species.damage * LORD_RECOVERY.damageFraction,
            "戒备反击命中 · 绕到侧背，咬中后及时脱离",
          );
        }
        const bossForward = new THREE.Vector3(0, 0, -1).applyQuaternion(
          entry.mesh.quaternion,
        );
        entry.lastAttackSide = isBossFlankContact({
          bossPosition:
            entry.mesh.userData.combatAnchor?.getWorldPosition(
              entry.motion.candidate,
            ) || entry.mesh.position,
          bossForward,
          bossRight: new THREE.Vector3(1, 0, 0).applyQuaternion(
            entry.mesh.quaternion,
          ),
          playerPosition: position,
          playerForward: meleeForward,
        });
        const result = canAttempt
          ? hitBoss(player, state, {
              inRange: contactUnblocked,
              isFlank: entry.lastAttackSide,
              weakpointHit: Boolean(eyeContact),
            })
          : { hit: false, reason: "too_small" };
        entry.lastBiteResult = {
          ...result,
          touching: Boolean(contact),
          contactArmed: state.contactArmed,
        };
        if (contactUnblocked) recordAttackFeedback(entry, player, result);
        if (result.hit) {
          audio.biteLord();
          onBite?.(contact, state.species.length);
          notify(
            result.defeated
              ? message`击败 ${state.species.label} · 深渊印记已获得 · 生命已补满`
              : message`弱点咬击 ${Math.round(result.damage)} · ${result.hungerRestored > 0 ? message`饱食 +${Math.round(result.hungerRestored)}` : "脱离后再进攻"}`,
            2,
          );
          if (result.defeated) {
            onDefeat?.(entry, result);
            if (state.species.kind === "polyphemus")
              boulders?.update(entry, 0, time, position, position);
            hideDefeated(entry);
            continue;
          }
        }
      }
      if (
        !state.defeated &&
        !state.locked &&
        !recover &&
        !windup &&
        // 由专属扫掠处理接触的短冲不叠加贴身伤害；其他领主保留原有接触规则。
        !(
          attack &&
          ((state.ability === "charge" && state.species.chargeHandlesContact) ||
            state.ability === "river_coil" ||
            state.ability === "vortex" ||
            state.ability === "water" ||
            state.ability === "lash" ||
            state.ability === "loom" ||
            [
              "undertow",
              "surge",
              "claw",
              "fault",
              "tail_sweep",
              "boulder",
            ].includes(state.ability))
        ) &&
        state.phase !== "disoriented" &&
        inTerritory &&
        sight &&
        entry.contactCooldown <= 0 &&
        (state.ability === "river_coil"
          ? riverMouthTouches(
              entry,
              player,
              position,
              movementStart,
              forward,
              blockedBetween,
            )
          : distance < state.species.length * 0.3 + player.length * 0.18)
      ) {
        damage(
          player,
          state.species.damage * 0.6,
          message`${state.species.label} 撕咬 · 不要贴身硬拼`,
        );
        entry.contactCooldown = 2.4;
      }
      // 口器只读取本帧真正的捕获/绞咬事件；不替换位移、伤害或逃脱规则。
      entry.mesh.userData.updateKrakenIntake?.(dt, {
        active:
          attack && sight && state.ability === "vortex" && !entry.grapple.spent,
        held: entry.grapple.held,
        bite: krakenBite,
        target: position,
      });
      if (entry.floodFx) {
        const canCounter =
          inTerritory &&
          bossCounterOpen(state) &&
          !state.openingSpent &&
          !state.locked &&
          !state.defeated &&
          player.length >= state.species.minAttackLength &&
          !player.dead &&
          !player.won &&
          !player.timedOut;
        if (canCounter) {
          const splash = entry.habitatMotion.splash;
          entry.ring.renderOrder = 2;
          entry.ring.visible = true;
          entry.ring.geometry.setDrawRange(0, Infinity);
          entry.ring.position.copy(entry.mesh.position);
          entry.ring.position.y = AMAZON_FLOOD_PERCH.swim[1] - 0.15;
          entry.ring.rotation.set(-Math.PI / 2, 0, 0);
          entry.ring.material.color.setHex(splash > 0 ? 0xd8fff2 : 0x82ebbf);
          entry.ring.material.opacity =
            splash > 0
              ? 0.2 + (0.5 * splash) / 2.2
              : 0.35 + Math.sin(time * 6) * 0.12;
          entry.ring.scale.setScalar(
            splash > 0 ? 11 + (2.2 - splash) * 17 : state.species.length * 0.55,
          );
        } else if (state.habitat === "water" && recover) {
          entry.ring.visible = false;
        }
        entry.floodFx.update(
          entry,
          position,
          distance,
          dt,
          time,
          habitatEvent,
          canCounter,
          reduceFloodMotion,
          distance < MAPINGUARI_EFFECT_RANGE ? viewHeight?.() : undefined,
        );
      }
      if (
        (inTerritory ||
          (state.phase === "return" &&
            (state.species.kind !== "rootjaw" ||
              distance <= (state.species.wakeRange ?? 220)))) &&
        (!giant || state.phase !== "dormant")
      )
        if (!active || distance < active.distance)
          active = {
            entry,
            state,
            distance,
            homeDistance,
            tip: state.locked
              ? "四象护阵未解 · 先击败四神兽"
              : state.species.kind === "rootjaw" && state.phase === "return"
                ? "正在返回巡游区 · 回到领地内继续交战"
                : state.phase === "disoriented"
                  ? "墨汁迷失中 · 趁机离开领地"
                  : state.phase === "hunt" && state.species.pursuitOnUnlock
                    ? "全域追猎 · 冲刺转向，借山石争取反击机会"
                    : recoveryGuard === "warning"
                      ? "收势戒备 · 正面将有反击，绕到侧背"
                      : recoveryGuard === "strike"
                        ? "正面反击 · 侧背仍有破绽"
                        : recover
                          ? state.openingSpent
                            ? "护甲重整 · 先躲下一轮技能"
                            : state.species.damageTarget === "eye"
                              ? "收势破绽 · 唯一弱点是独眼，瞄准眼睛"
                              : "收势绕位 · 追准身体反击，每轮一次"
                          : entry.grapple.escapeCost > 0
                            ? message`向外冲刺挣脱需${entry.grapple.escapeCost}体力 · 越近越贵，可借掩体`
                            : giant &&
                                windup &&
                                state.timer >=
                                  state.phaseDuration - state.species.lockWindow
                              ? "目标已锁定 · 立刻横移或上下闪避"
                              : (state.species.habitatSkillTips?.[
                                  state.habitat
                                ] ??
                                state.species.skillTips?.[state.ability] ??
                                TIPS[state.ability]),
          };
    }
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i],
        old = p.mesh.position.clone();
      p.life -= dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      // 吐息弹体拖尾：沿轨迹留下衰减光点，强化弹幕可读性。
      if (p.trail) {
        p.trailAge += dt;
        if (p.trailAge >= 0.05) {
          p.trailAge = 0;
          const ghost = p.trail.reduce((a, b) => (a.age > b.age ? a : b));
          ghost.age = 0;
          ghost.sprite.position.copy(p.mesh.position);
          if (p.ability === "swords")
            ghost.sprite.position.addScaledVector(p.velocity, -0.04);
          ghost.sprite.visible = true;
        }
        for (const ghost of p.trail) {
          if (!ghost.sprite.visible) continue;
          ghost.age += dt;
          const t = ghost.age / 0.6;
          ghost.sprite.visible = t < 1;
          const sword = p.ability === "swords";
          ghost.sprite.scale.setScalar(
            (sword ? 0.9 : 5.5) * (1 - t) + (sword ? 0.2 : 1),
          );
          ghost.sprite.material.opacity =
            (sword ? 0.22 : 0.5) * Math.max(0, 1 - t);
        }
      }
      if (blockedBetween(old, p.mesh.position)) p.life = 0;
      const sweptContact = new THREE.Line3(
        old,
        p.mesh.position,
      ).closestPointToPoint(position, true, new THREE.Vector3());
      if (
        p.life > 0 &&
        sweptContact.distanceTo(position) < p.hitRadius + player.length * 0.2 &&
        (p.hitRadius <= 4 || !blockedBetween(sweptContact, position))
      ) {
        damage(
          player,
          p.damage,
          p.hitMessage ??
            (p.ability === "swords"
              ? "御剑命中 · 变向或借山石躲避"
              : "三重吐息命中 · 横向变向躲避"),
        );
        p.life = 0;
      }
      if (p.life <= 0) {
        removeProjectile(p);
        projectiles.splice(i, 1);
      }
    }
    return active;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    boulders?.dispose();
    for (const projectile of projectiles) removeProjectile(projectile);
    projectiles.length = 0;
    const geometries = new Set(
      [ballGeo, scyllaLanceGeo, electricBoltGeo].filter(Boolean),
    );
    const materials = new Set(
      [fxMat, waterBallMat, electricBoltMat].filter(Boolean),
    );
    const textures = new Set(Object.values(fxTextures));
    for (const entry of bosses) {
      audio.stopBossAbility?.(entry);
      for (const fx of entry.fxVariants) resetAbilityFx(fx);
      entry.polyphemusEyeMarker?.dispose();
      entry.floodFx?.dispose();
      entry.polyphemusTurn?.dispose();
      entry.mesh.userData.disposeLocalMotion?.();
      disposeTentacleMotion(entry.mesh);
      disposeCrocodilianMotion(entry.mesh);
      disposePenglaiTigerMotion(entry.mesh);
      // 生物模型材质和几何由模型缓存共享；这里只释放本模块自己的表现资源。
      scene.remove(entry.mesh, entry.ring, entry.label, entry.fx.group);
      geometries.add(entry.ring.geometry);
      materials.add(entry.ring.material);
      materials.add(entry.label.material);
      if (entry.label.material.map) textures.add(entry.label.material.map);
      for (const fx of entry.fxVariants) {
        fx.leaves?.dispose();
        fx.floodAttack?.prepare.dispose();
        fx.group.removeFromParent();
        fx.group.traverse((object) => {
          if (object.isMesh) geometries.add(object.geometry);
          if (object.material) materials.add(object.material);
        });
      }
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    active = null;
  }
  reset(
    BOSS_SPECIES.filter((s) => !s.alien && !s.freshwater && !s.mythic).map(
      (s) => s.kind,
    ),
  );
  return {
    bosses,
    prepareMaterials() {
      if (
        !bosses.some(
          (entry) => entry.enabled && entry.state.species.kind === "polyphemus",
        )
      )
        return Promise.resolve(true);
      boulders ||= createPolyphemusBoulders(scene);
      return boulders.prepare({ priority: 10 });
    },
    get boulders() {
      return boulders;
    },
    update,
    reset,
    dispose,
    disorient,
    torpedoHit,
    corpseBlastHit,
    bodyColliders(position, length = 0, previous = position) {
      const colliders = [];
      if (disposed) return colliders;
      const isPoint =
        previous.x === position.x &&
        previous.y === position.y &&
        previous.z === position.z;
      if (!isPoint) bodyQuery.set(previous, position);
      for (const entry of bosses) {
        if (!entry.enabled || entry.state.defeated || !entry.mesh.visible)
          continue;
        const range = entry.state.species.length * 1.2 + length + 12;
        const nearest = isPoint
          ? position
          : bodyQuery.closestPointToPoint(
              entry.mesh.position,
              true,
              entry.motion.candidate,
            );
        if (entry.mesh.position.distanceToSquared(nearest) > range * range)
          continue;
        if (entry.bodyGeneration !== bodyGeneration) {
          updateLordBody(entry.mesh);
          entry.bodyGeneration = bodyGeneration;
        }
        colliders.push(...entry.mesh.userData.lordBody.colliders);
      }
      return colliders;
    },
    get active() {
      return active;
    },
  };
}
