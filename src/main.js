import { createAmazonSeedHud } from "./amazon_seed_hud.js";
import { liftAmazonStalkerCamera } from "./amazon_stalker_camera.js";
import { createAmazonStalkerHud } from "./amazon_stalker_hud.js";
import {
  movementHudState,
  renderMovementHud,
  resetMovementHud,
} from "./movement_hud.js";
import "./movement_hud.css";
import { createTideUI } from "./odyssey_tide_ui.js";
import { createWaterwheelUI } from "./atlantis_waterwheel_ui.js";
import { EUROPA_ESCORT_BODY } from "./europa_rescue_config.js";
import { createEuropaRescueNavigation } from "./europa_rescue_navigation.js";
import { europaEscortRamNose } from "./europa_rescue_encounters.js";
import { createTitanPickupTremor } from "./bermuda_titan_camera.js";
import { titanCurrentTravel } from "./bermuda_titan_escape_current.js";
import { prioritizeTitanEscapeHint } from "./bermuda_titan_hud.js";
import {
  creaturePitchLimit,
  updateCreatureAttitude,
} from "./creature_attitude.js";
import { fitHawaiiEncounterHabitats } from "./regional_lord_habitats.js";
import { loadRegionEnvironment } from "./region_environment.js";
import {
  hasNearbyOrdinaryBodies,
  nearbyOrdinaryBodies,
  stopOrdinaryAtPlayer,
} from "./ordinary_body.js";
import {
  beginTailFollow,
  steerTailFollow,
  tailFollowReady,
} from "./hunter_tail_follow.js";
import {
  createGraphicsRecovery,
  releaseLostSceneResources,
} from "./graphics_recovery.js";
import { preyFeedingSound } from "./combat_audio_events.js";
import { prepareSquidMaterials } from "./creature_squid.js";
import { prepareOrcaMaterials } from "./creature_orca.js";
import { trackGroundProgress } from "./ground_creatures.js";
import {
  groundCreatureProfile,
  groundSpawnPose,
  steerGroundTerrain,
  resolveGroundTerrain,
  commitGroundTerrain,
} from "./ground_navigation.js";
import {
  prepareMythicTransformations,
  restoreMythicForm,
  stepMythicTransformation,
} from "./mythic_transformations.js";
import { steerElusiveRare } from "./regional_rare_pursuit.js";
import { createSwimmingSpacing, turnSwimmingBody } from "./swimming_spacing.js";
import { swimmerRecoveryDirection } from "./swimmer_recovery.js";
import {
  getRegionalRare,
  chooseRareHabitat,
  isRegionalRare,
  preyRespawnDelay,
} from "./regional_rare.js";
import { createRareDiscovery } from "./regional_rare_discovery.js";
import { trimPopulationCache } from "./population_cache.js";
import { attachRareMarker } from "./regional_rare_marker.js";
import { rareMarkerPalette } from "./regional_rare_palette.js";
import { aerialFormationPose, createAerialSpacing } from "./aerial_flocks.js";
import "./penglai_ui.css";
import {
  PENGLAI_FLIGHT_HELP,
  stepPenglaiFlightSteering,
} from "./penglai_flight.js";
import {
  stepGroundCreature,
  uprightHeadingQuaternion,
  stepGroundHeading,
  groundGaitState,
} from "./ground_creatures.js";
import { createAreaBlast } from "./area_blast.js";
import { createMechanicalTorpedoes } from "./mechanical_torpedoes.js";
import {
  isMechanicalAirAim,
  mechanicalAimDirection,
  mechanicalAimCameraPitch,
  frameMechanicalAimTarget,
} from "./mechanical_aim_direction.js";
import {
  MECHANICAL_RULES,
  torpedoStatus,
  resetTorpedoTarget,
} from "./mechanical_shark_rules.js";
import { recoveryGuardStatus } from "./lord_recovery.js";
import { bossRequiredHits } from "./boss_rules.js";
import {
  bossAttackFeedback,
  compactBossFeedback,
} from "./boss_attack_feedback.js";
import { attachOceanCurrents } from "./ocean_currents.js";
import { attachDeepVents } from "./deep_vents.js";
import { attachDeepHazards } from "./deep_hazards.js";
import {
  canPredatorRetaliate,
  canSpeciesHarmPlayer,
  predatorBiteContact,
  aimPredatorFlank,
} from "./predator_combat.js";
import {
  createExpeditionObjective,
  advanceExpeditionObjective,
  expeditionObjectiveHint,
  ATLANTIS_RELIC,
} from "./expedition_objectives.js";
import { createWorldBoundary, WORLD_EDGE_INSET } from "./world_boundary.js";
import { needsIceRecovery, stepIceSteering } from "./ice_steering.js";
import { stepSteering } from "./steering_rules.js";
import { MARIANA_GATES, MARIANA_REFUGE } from "./mariana_config.js";
import { guideLagoonSchool } from "./hawaii_ecology.js";
import { initializeLanguage, setLanguageEnabled } from "./i18n.js";
import { t, tr, message, setMarkup, onLanguageChange } from "./i18n.js";
import * as THREE from "three";
import "./style.css";
import "./bermuda_ui.css";
import "./overlay_ui.css";
import "./lord_lock_feedback.css";
import { createLordLockFeedback } from "./lord_lock_feedback.js";
import {
  createCharacterLockCue,
  createCharacterLockProjector,
} from "./lord_character_lock.js";
import "./hud_adaptive.css";
import "./europa_rescue_hud.css";
import "./amazon_seed_hud.css";
import "./amazon_stalker_hud.css";
import { createCreature } from "./creatures.js";
import { createVisualPipeline } from "./visual_pipeline.js";
import { createLaunchTransition } from "./launch_transition.js";
import { createOcean, seabedHeight as baseSeabedHeight } from "./ocean.js";
import { createTerrainSurface } from "./terrain_surface.js";
import { bodyTerrainFloor, clipTerrainCamera } from "./terrain_contact.js";
import { MOON_DIRECTION } from "./atlantis_art_sky.js";
import { getRegionSpecies } from "./region_ecology.js";
import { regionZone, cityLightBlend } from "./region_appearance.js";
import { sampleAmazonAtmosphere } from "./amazon_atmosphere.js";
import {
  vitalLimit,
  createPlayer,
  tickVitals,
  healthRecoveryStatus,
  canEat,
  consumePrey,
  takeDamage,
  collectPickup,
  getProgress,
  PLAYER_MOVEMENT,
  ROUND_DURATION,
  hungerDrainRate,
} from "./simulation.js";
import { OceanAudio } from "./audio.js";
import { swimmingFloorHeight } from "./swimming_clearance.js";
import { steerWithinHabitat, resolveCreatureMotion } from "./navigation.js";
import {
  overlapsStaticSpheres,
  pushFromStaticSpheres,
  steerFromStaticSpheres,
} from "./static_sphere_navigation.js";
import { stepSurfaceSteering } from "./surface_steering.js";
import { needsGroundRecovery, stepGroundSteering } from "./ground_steering.js";
import {
  preyCaptureRadius,
  preyCaptureOffsets,
  resolvePreyCaptureContact,
  frenzyPullDistance,
} from "./prey_capture.js";
import { createFrenzyEffect } from "./frenzy_effect.js";
import { WORLD } from "./world_config.js";
import { createReward, REWARDS } from "./rewards.js";
import { REWARD_BOB_AMPLITUDE, rewardSlots } from "./reward_config.js";
import { randomRewardPosition } from "./reward_placement.js";
import { createSurface } from "./surface.js";
import { sampleBermudaWreckAtmosphere } from "./bermuda_wreck_atmosphere.js";
import { frameBermudaWreckPass } from "./bermuda_wreck_framing.js";
import { createEncounters } from "./encounters.js";
import { createCombatEffects } from "./combat_effects.js";
import { createFeedingTransition } from "./feeding_transition.js";
import { createHunterState, tickHunter } from "./hunter_rules.js";
import { createOceanGuide, OCEAN_CATALOG } from "./ocean_guide.js";
import { createSonar } from "./sonar.js";
import { createSonarMarkers } from "./sonar_markers.js";
import { createSonarWave } from "./sonar_wave.js";
import { createAmazonStalkerObservation } from "./amazon_stalker_observation.js";
import { queryRiverShock, settleRiverShock } from "./river_shock_contact.js";
import { createMinimap } from "./minimap.js";
import {
  atlantisKeyClue,
  createAtlantisKeyArrival,
} from "./atlantis_key_guidance.js";
import { createRegionLoading } from "./region_loading.js";
import { createExpeditionSetup } from "./menu_selection.js";
import { createRunRecordsUI } from "./run_records_ui.js";
import { getExpedition } from "./expedition_config.js";
import {
  stepFlyingFish,
  takeFlyingFishEvent,
  resetFlyingFishFlight,
} from "./flying_fish.js";
import {
  habitatPosition,
  initialSchoolAnchor,
  initialSpeciesAnchor,
  schoolHabitat,
  schoolPopulationGroups,
  schoolSlot,
  sharesHabitat,
  speciesVisibilityDistance,
  steerResidentHabitat,
} from "./ecosystem_population.js";
import { createHumanActivity } from "./human_activity.js";
import {
  isNursery,
  predatorTerritory,
  canPredatorHunt,
  constrainPredatorTerritory,
} from "./nursery_rules.js";
import {
  characterMovement,
  createInkState,
  activateInk,
  inkStatus,
  getCharacter,
} from "./character_rules.js";
import { bodyRadius, isPositionBlocked } from "./collision.js";
import { waitForMaterials } from "./material_loading.js";
import { prepareZombieSharkMaterials } from "./zombie_shark_asset.js";
import { prepareMechanicalSharkMaterials } from "./mechanical_shark_asset.js";
import { createZombieMinion } from "./zombie_minion.js";
import { consumeMinionPrey, summonStatus } from "./zombie_shark_rules.js";

import {
  resolveIndexedMotion,
  castIndexedSegment,
  queryStaticColliders,
} from "./static_collider_grid.js";

initializeLanguage();

const aerialTangent = new THREE.Vector3();
const aerialSpacing = createAerialSpacing();
const swimmingSpacing = createSwimmingSpacing();
const $ = (id) => document.getElementById(id);
const Clamp = THREE.MathUtils.clamp;
const canvas = $("ocean");
const reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const touchPointer = matchMedia("(pointer: coarse)");
// 手机首次使用现有流畅档；用户明确选择优先，存储受限时仍可正常切换。
let initialHighQuality = !touchPointer.matches;
try {
  const savedQuality = localStorage.getItem("abyssal_quality");
  if (["high", "smooth"].includes(savedQuality))
    initialHighQuality = savedQuality === "high";
} catch {}
const targetPanels = Array.from(
  document.querySelectorAll(
    "header, .location, .mission, #threat, #lord-lock-alert, #boss-panel, #amazon-stalker-hud, #notification, #ink-status, #breach-hint, #round-clock, #buffs, .vitals, .speed, #joystick, #sonar-panel, #sonar-control, #touch-skills, #touch-boost, #touch-slow, #minimap",
  ),
);
const regionLoader = createRegionLoading();
regionLoader.begin(getExpedition().region.name);
$("loading").hidden = true;
await regionLoader.paint();
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (error) {
  regionLoader.end();
  $("loading").hidden = false;
  $("loading").textContent = t(
    "无法启动 3D 画面，请使用支持 WebGL 2 的浏览器并开启硬件加速。",
  );
  throw error;
}
renderer.setPixelRatio(
  initialHighQuality ? Math.min(devicePixelRatio, 1.5) : 0.8,
);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.shadowMap.enabled = initialHighQuality;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const worldBoundary = createWorldBoundary(scene);
scene.background = new THREE.Color("#155568");
scene.fog = new THREE.FogExp2("#155568", 0.009);
const camera = new THREE.PerspectiveCamera(
  60,
  innerWidth / innerHeight,
  0.15,
  650,
);
const ambient = new THREE.HemisphereLight(0xc5e5ef, 0x3d463e, 1.35);
const sun = new THREE.DirectionalLight(0xfff2d6, 2.7);
sun.position.set(-60, 100, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {
  left: -65,
  right: 65,
  top: 65,
  bottom: -65,
  near: 1,
  far: 230,
});
sun.shadow.bias = -0.00015;
sun.shadow.normalBias = 0.08;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun.target);
const rim = new THREE.DirectionalLight(0x699da9, 0.85);
rim.position.set(80, -20, -100);
scene.add(ambient, sun, rim);
const playerLight = new THREE.PointLight(0x94ebdf, 12, 45, 1.2);
scene.add(playerLight);
const visuals = createVisualPipeline(renderer, scene, camera);
visuals.setQuality(initialHighQuality);
$("quality").textContent = t(initialHighQuality ? "画质 · 高" : "画质 · 流畅");
let ocean = attachDeepHazards(
  attachDeepVents(createOcean(scene), "hawaii", {
    heightAt: baseSeabedHeight,
  }),
  "hawaii",
  { heightAt: baseSeabedHeight },
);
attachOceanCurrents(ocean, "hawaii");
const terrainColliders = [...ocean.colliders];
let loadedRegion = "hawaii";
let regionLoading = false;
let graphicsRecovery;
let environmentContainer = null;
const populationCache = new Map();
function prepareEnvironmentShadows(
  root = scene.getObjectByName("ocean_environment"),
) {
  root?.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material?.isMeshStandardMaterial) return;
    mesh.receiveShadow = true;
    mesh.castShadow =
      !mesh.isInstancedMesh &&
      !mesh.material.transparent &&
      mesh.geometry.attributes.position.count < 20000;
  });
}
prepareEnvironmentShadows();
let avatar = createCreature("orca", 6);
const avatarCache = new Map([["orca", avatar]]);
avatar.traverse((mesh) => {
  if (mesh.isMesh) {
    mesh.castShadow = !mesh.userData.noShadow;
    mesh.receiveShadow = true;
  }
});
scene.add(avatar);
const audio = new OceanAudio();
void audio.preloadHumanVoices();
void audio.preloadCombatSounds();
void audio.preloadQuestSounds();
void audio.preloadZombieSounds();
void audio.preloadPlayerActionSounds();
const effects = createCombatEffects(scene, {
  colors: rareMarkerPalette(),
  reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
});
const frenzyEffect = createFrenzyEffect(scene);
const captureStart = new THREE.Vector3();
const captureFrontStart = new THREE.Vector3();
const entityFrontIntake = new THREE.Vector3();
const previousPreyPosition = new THREE.Vector3();
// 生物逐个更新；这些中间值不写入持久状态，避免每尾鱼每帧分配向量。
const entityMouth = new THREE.Vector3();
const entityDirection = new THREE.Vector3();
const entityTarget = new THREE.Vector3();
const entityOffset = new THREE.Vector3();
const previousHabitatPosition = new THREE.Vector3();
const entityOrientation = new THREE.Quaternion();
const entityUnitVelocity = new THREE.Vector3();
const entityScreenPoint = new THREE.Vector3();
const targetScreenPoint = new THREE.Vector3();
const captureContact = new THREE.Vector3();
const preyContact = new THREE.Vector3();
const captureAnchors = [{ start: captureStart, end: entityMouth }];
const squidCaptureAnchors = [
  captureAnchors[0],
  { start: captureFrontStart, end: entityFrontIntake },
];
const captureOptions = { blockedBetween, captureContact, preyContact };
const swallowPoint = new THREE.Vector3();
const feedingDirection = new THREE.Vector3();
const feeding = createFeedingTransition({
  scene,
  reducedMotion: () => reducedMotionQuery.matches,
  onMist: (point, length) => effects.mealMist(point, length),
});
let minion, torpedoes;
const guide = createOceanGuide($("open-guide"));
const sonar = createSonar($("sonar-panel"));
const sonarMarkers = createSonarMarkers($("sonar-markers"));
const sonarWave = createSonarWave(scene);
const minimap = createMinimap($("minimap"));
const stalkerObservation = createAmazonStalkerObservation();
const rareDiscovery = createRareDiscovery();
const surfaceOptions = {
  worldColliders: terrainColliders,
  castWorld: (from, to, radius = 0) =>
    castIndexedSegment(from, to, { staticColliders: ocean.colliders, radius }),
  onImpact(event) {
    audio.hit?.(event.destroyed ? 1.2 : 0.7);
    notify(
      event.destroyed
        ? "船体破裂 · 船只正在沉没"
        : message`船体受损 · 还需 ${event.health} 次冲撞`,
    );
  },
  onContact(event) {
    if (event.now < nextShipNotice) return;
    notify(
      event.length < event.requiredLength
        ? message`船体坚固 · 达到${event.requiredLength}米后可冲刺撞击`
        : "船体坚固 · 拉开距离后冲刺撞击",
    );
    nextShipNotice = event.now + 4;
  },
  isSwallowing: (mesh) =>
    feeding.has(mesh) || Boolean(minion?.feeding.has(mesh)),
  onEat(point, length, bird) {
    feeding.start(
      bird.mesh,
      length,
      player.characterId !== "squid"
        ? { swallowFrame: avatar, blockedBetween }
        : undefined,
    );
    effects.bite(point, forward, player.length);
  },
};
let surface = createSurface(scene, audio, notify, surfaceOptions);
// 只有实际命中的生物攻击会震落种子；饥饿和环境伤害保留各自的反馈。
function onCreatureHit(flash) {
  hitFlash = flash;
  effects.hurt(position, player.length);
  if (!player.dead) ocean.seedRun?.dropOnHit(position);
}
const encounters = createEncounters(scene, {
  reducedMotion: () => reducedMotionQuery.matches,
  viewHeight: () => camera.position.y,
  seabedHeight: activeSeabedHeight,
  groundHeightAt: activeGroundHeight,
  navigationBlocked: (a, b, radius) => blockedBetween(a, b, radius),
  audio,
  notify,
  onDamage() {
    onCreatureHit(0.9);
  },
  onTorpedoHit(point, length) {
    effects.blood(point, Math.min(length, 8));
  },
  onDefeat(entry) {
    effects.lordRecovery(entry.mesh.position, player.length);
    audio.pickup("stamina");
  },
  onBite(point, length) {
    effects.blood(point, length);
    effects.bite(point, playerLordAttackForward, player.length);
  },
});
const humans = createHumanActivity(scene, {
  audio,
  notify,
  effects,
  heightAt: activeSeabedHeight,
  worldColliders: terrainColliders,
  castWorld: (from, to, radius = 0) =>
    castIndexedSegment(from, to, {
      staticColliders: ocean.colliders,
      dynamicColliders: [...(ocean.barriers || []), ...surface.colliders],
      radius,
    }),
  isSwallowing: (mesh) =>
    feeding.has(mesh) || Boolean(minion?.feeding.has(mesh)),
  onEat(point, length, entity) {
    feeding.start(
      entity.mesh,
      length,
      player.characterId !== "squid"
        ? { swallowFrame: avatar, blockedBetween }
        : undefined,
    );
  },
  onDamage() {
    hitFlash = 0.85;
    effects.hurt(position, player.length);
  },
});
minion = createZombieMinion(scene, {
  getOwnerMesh: () => avatar,
  reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  effects,
  audio,
  blockedBetween,
  blastBlocked: (a, b) => torpedoes.blocked(a, b),
  detonationTargets: () => [...entities, ...encounters.bosses],
  impactTargets: () => ocean.stalker?.impactTargets() || [],
  onNoDetonationTarget: () => notify("附近没有可追击目标 · 仆从继续捕食", 2.8),
  resolveMovement: resolveMinionMotion,
  accessible: (entry) => surface.mode === "aether" || entry.mesh.position.y < 0,
  onConsume(entity, state, owner) {
    if (!consumeMinionPrey(state, owner, entity.species)) return false;
    if (entity.alive !== undefined) humans.retireMeal(entity, owner.elapsed);
    else {
      entity.hiddenFor = preyRespawnDelay(entity.species);
      entity.chase = 0;
      entity.groundState = null;
      resetFlyingFishFlight(entity);
    }
    return true;
  },
  onExpire(point, owner, reason) {
    const { killed, defeated, hits, bossHits, impactHits, rare, rarePoint } =
      corpseBlast(point, owner);
    if (rare) {
      effects.rareBlessing(rarePoint, owner.length);
      notify("珍兽恩赐 · 三项补满，上限150（本局）", 4);
    } else if (!impactHits && (defeated || hits > bossHits)) {
      notify(
        reason === "lifetime"
          ? message`寿命已尽 · 就地尸爆 · 吞噬${killed}，击杀${defeated}，另命中${hits}`
          : message`尸爆 · 吞噬${killed}，击杀${defeated}，另命中${hits}`,
        2.8,
      );
    } else if (reason === "lifetime" && !bossHits && !impactHits) {
      notify("仆从寿命已尽 · 就地尸爆", 2.8);
    }
  },
  onMeal(entity, sound) {
    if (isRegionalRare(entity.species))
      effects.rareBlessing(entity.mesh.position, player.length);
    if (entity.sex) audio.eatHuman(entity.species.length, entity.sex);
    else audio.eatFish(entity.species.length, sound);
    notify(
      isRegionalRare(entity.species)
        ? "珍兽恩赐 · 三项补满，上限150（本局）"
        : message`仆从捕食 ${entity.species.label} · 收益归主角`,
      2.4,
    );
  },
});
visuals.setSilhouetteSource({
  get enabled() {
    return mode === "playing" || mode === "paused";
  },
  get avatar() {
    return avatar;
  },
  get entities() {
    return entities;
  },
  get bosses() {
    return encounters.bosses;
  },
});

const entities = [],
  pickups = [],
  bursts = [],
  schools = [];
torpedoes = createMechanicalTorpedoes(scene, {
  castWorld: queryWorldSegment,
  heightAt: activeSeabedHeight,
  waterHeightAt: (x, z) =>
    surface.mode === "aether"
      ? activeWorld().maxAltitude
      : surface.mode === "ice"
        ? -0.4
        : (surface.waterHeightAt?.(x, z, elapsed) ?? WORLD.surfaceY),
  entities: () => entities,
  bosses: () => encounters.bosses,
  impactTargets: () => ocean.stalker?.impactTargets() || [],
  hitImpactTarget: impactStalker,
  hitBoss: encounters.torpedoHit,
  listenerPosition: () => position,
  effects,
  audio,
  onLaunch() {
    avatar.userData.triggerLaunch?.();
  },
  onBlast({ killed, hits, bossHits, impactHits, rare, rarePoint }) {
    if (rare) {
      effects.rareBlessing(rarePoint, player.length);
      notify("珍兽恩赐 · 三项补满，上限150（本局）", 4);
      return;
    }
    if (impactHits) return;
    if (killed) notify(message`鱼雷爆炸 · 吞噬${killed}，另命中${hits}`, 2);
    else if (hits > bossHits)
      notify(message`鱼雷爆炸 · 命中${hits}，尚未击杀`, 2);
  },
});
const corpseBlast = createAreaBlast({
  entities: () => entities,
  bosses: () => encounters.bosses,
  impactTargets: () => ocean.stalker?.impactTargets() || [],
  hitImpactTarget: impactStalker,
  impactSource: "corpse",
  blocked: (a, b) => torpedoes.blocked(a, b),
  hitBoss: encounters.corpseBlastHit,
  effects,
  creditOversized: false,
});

function impactStalker(target, owner, source, point) {
  const staggered =
    ocean.stalker?.owns?.(target) && target.impact(owner, source);
  if (staggered) {
    audio.stopBossAbility(target);
    effects.flash(point, 0xb9ddcd, 3);
    notify("伊皮乌拉暂时停顿 · 趁机脱身，连续爆炸不能延长停顿", 3);
  }
  return staggered;
}

const keys = new Set();
const pointer = { x: 0, y: 0 };
const position = new THREE.Vector3(0, -18, 75);
const forward = new THREE.Vector3(0, 0, -1);
const temp = new THREE.Vector3(),
  lookTarget = new THREE.Vector3();
const rotation = new THREE.Euler(0, 0, 0, "YXZ");
const aimOrigin = new THREE.Vector3(),
  aimProjection = new THREE.Vector3(),
  weaponAimDirection = new THREE.Vector3(),
  cameraAimPoint = new THREE.Vector3();
const mechanicalAimState = { forward };
let aimPreview = null;
const bubbleGeometry = new THREE.SphereGeometry(0.12, 5, 4);
const bubbleMaterial = new THREE.MeshBasicMaterial({
  color: 0xb9ffee,
  transparent: true,
  opacity: 0.65,
});
let player = createPlayer(),
  mode = "menu",
  elapsed = 0,
  yaw = 0,
  pitch = 0,
  speed = 0;
let lastTime = performance.now(),
  notificationUntil = 0,
  lastZone = "",
  lastNursery = null,
  surfaceWildlifeHintUntil = 0;
let threat = null,
  touchBoost = false,
  touchSlow = false,
  highQuality = initialHighQuality,
  hitFlash = 0,
  uiClock = 0,
  activeBoss = null;
let launchTransition = null;
const projectCharacterLock = createCharacterLockProjector();
const characterLockCue = createCharacterLockCue({
  layer: $("lord-lock-character"),
  svg: $("lord-lock-character-svg"),
  shape: $("lord-lock-character-shape"),
  mask: $("lord-lock-character-mask"),
  cuts: $("lord-lock-character-cuts"),
  avoid: document.querySelectorAll(
    "header, #hud-overview, #combat-status, #minimap, .bottom-hud, #joystick, #touch-skills, #touch-boost, #touch-slow, #sonar-control",
  ),
});
function characterLockFocus() {
  return avatar.visible
    ? projectCharacterLock(
        avatar.position,
        player.length,
        camera,
        innerWidth,
        innerHeight,
      )
    : null;
}
const lordLockFeedback = createLordLockFeedback({
  panel: $("lord-lock-alert"),
  frame: $("lord-lock-frame"),
  title: $("lord-lock-title"),
  detail: $("lord-lock-detail"),
  characterCue: characterLockCue,
});
let worldRenderDirty = true;
let movementLabel = "巡游";
let movementFeedback = movementHudState();
const movementHudElements = {
  modeLabel: $("movement-mode"),
  boostButton: $("touch-boost"),
  keyHint: $("sprint-hint"),
  speedPanel: document.querySelector(".speed"),
};
let currentTravelSpeed = 0;
let lureFlash = 0,
  waterMotion = null;
let lastCollision = null;
let groundRecovering = false,
  iceRecovering = false;
let nextShipNotice = 0;
let expedition = getExpedition();
let inkAbility = createInkState();
const jetDirection = new THREE.Vector3(0, 0, -1);
let markersEnabled = true;
let invertVertical = false;
let bestLength = 6;
try {
  bestLength = Number(localStorage.getItem("abyssal_best")) || 6;
  markersEnabled = localStorage.getItem("abyssal_markers") !== "off";
  invertVertical = localStorage.getItem("abyssal_invert_y") === "on";
} catch {
  /* 隐私模式仍可游玩。 */
}

const setup = createExpeditionSetup($("expedition-setup"), {
  markers: markersEnabled,
  invertVertical,
  onInvertVerticalChange: setInvertVertical,
  onMarkersChange: setMarkers,
  onCharacterChange: selectAvatar,
  onRegionChange: selectRegion,
});
const runRecords = createRunRecordsUI(() => setup.getSelection().region.id);
setMarkers(markersEnabled);
function selectAvatar(character) {
  scene.remove(avatar);
  avatar = avatarCache.get(character.kind);
  if (!avatar) {
    avatar = createCreature(character.kind, 6);
    avatar.traverse((mesh) => {
      if (mesh.isMesh) {
        mesh.castShadow = !mesh.userData.noShadow;
        mesh.receiveShadow = true;
      }
    });
    avatarCache.set(character.kind, avatar);
  }
  scene.add(avatar);
  avatar.visible = true;
  const caption = document.querySelector(".specimen");
  if (caption) {
    caption.querySelector("span").textContent = t(
      tr`${character.latin || (character.id === "orca" ? "ORCINUS ORCA" : "ARCHITEUTHIS DUX")} · PLAYER`,
    );
    caption.querySelector("strong").textContent = t(specimenCaption(character));
  }
}
function specimenCaption(character) {
  return expedition.region.startLength
    ? tr`${character.name} · ${expedition.region.startLength}米起步`
    : tr`${character.name} · 幼年个体`;
}
const atlantisPreparationProgress = {
  seabed: 25,
  "city-start": 28,
  temple: 34,
  underways: 38,
  marine: 43,
  residential: 47,
  "city-ready": 50,
};
async function selectRegion(region) {
  if (
    graphicsRecovery?.pending ||
    regionLoading ||
    mode !== "menu" ||
    loadedRegion === region.id
  )
    return;
  regionLoading = true;
  setLanguageEnabled(false);
  resetInput();
  regionLoader.begin(region.name);
  const previous = {
    ocean,
    surface,
    environmentContainer,
    expedition,
    loadedRegion,
    entities: [...entities],
    schools: [...schools],
  };
  const container = new THREE.Group();
  container.name = "region_environment";
  let nextOcean, nextSurface;
  let swapped = false;
  let detached = false;
  try {
    await regionLoader.paint();
    regionLoader.stage("正在绘制海底与海岸…", 18);
    await regionLoader.paint();
    const regional = await loadRegionEnvironment(region.id);
    // 新环境完整建成后才替换旧环境；失败时仍可回到原海域。
    let odysseyStep = 0;
    nextOcean =
      region.id === "odyssey"
        ? await regional.createOdysseyOceanAsync(container, {
            onStep(label) {
              regionLoader.stage(
                "正在绘制神话海路…",
                Math.min(48, 10 + ++odysseyStep),
              );
            },
          })
        : region.id === "penglai"
          ? await regional.createPenglaiOceanAsync(container, {
              onStep() {
                regionLoader.stage("正在绘制云海与仙山…", 35);
              },
            })
          : region.id === "amazon"
            ? await regional.createAmazonOceanAsync(container, {
                onStep() {
                  regionLoader.stage("正在绘制河道与雨林…", 35);
                },
              })
            : region.id === "europa"
              ? await regional.createEuropaOceanAsync(container, {
                  onStep() {
                    regionLoader.stage("正在雕刻冰壳与盐脉…", 35);
                  },
                })
              : region.id === "mariana"
                ? await regional.createMarianaOceanAsync(container, {
                    onStep(label) {
                      regionLoader.stage(
                        "正在绘制海底与海岸…",
                        label.startsWith("marine")
                          ? 38
                          : ({
                              floor: 20,
                              cliff: 28,
                              spur: 30,
                              gate: 33,
                              outcrops: 41,
                              ecology: 43,
                              landmark: 46,
                              refuge: 49,
                            }[label] ?? 28),
                      );
                    },
                  })
                : region.id === "atlantis"
                  ? await regional.createAtlantisOceanAsync(container, {
                      onStep(label) {
                        const progress = atlantisPreparationProgress[label];
                        if (progress)
                          regionLoader.stage("正在绘制海底与海岸…", progress);
                      },
                    })
                  : region.id === "bermuda"
                    ? regional.createBermudaOcean(container, {
                        audio,
                        notify,
                        onDamage() {
                          hitFlash = 0.9;
                          effects.hurt(position, player.length);
                        },
                      })
                    : createOcean(container);
    await nextOcean.windEnvironment?.prepare();
    await nextOcean.wreckPass?.prepare();
    attachDeepVents(nextOcean, region.id, {
      heightAt: nextOcean.heightAt || baseSeabedHeight,
    });
    attachDeepHazards(nextOcean, region.id, {
      heightAt: nextOcean.heightAt || baseSeabedHeight,
    });
    attachOceanCurrents(nextOcean, region.id);
    await regionLoader.paint();
    regionLoader.stage("正在准备海面与生物…", 52);
    await regionLoader.paint();
    nextSurface = createSurface(container, audio, notify, {
      ...surfaceOptions,
      regionId: region.id,
      surfaceMode: region.surfaceMode,
      worldBounds: region.world || WORLD,
      heightAt:
        region.id === "bermuda"
          ? nextOcean.contactSurface
          : nextOcean.heightAt || baseSeabedHeight,
      waterHeightAt: nextOcean.waterHeightAt,
      onDamage() {
        hitFlash = 0.9;
        effects.hurt(position, player.length);
      },
    });
    await regionLoader.paint();
    feeding.reset();
    minion.reset();
    torpedoes?.reset();
    resetTorpedoAim();
    effects.reset();
    frenzyEffect.reset();
    sonarMarkers.reset();
    stalkerObservation.reset();
    sonarWave.reset();
    minimap.reset();
    detached = true;
    for (const entity of entities) {
      scene.remove(entity.mesh);
      if (entity.telegraph) scene.remove(entity.telegraph);
    }
    populationCache.set(loadedRegion, [...entities]);
    entities.length = schools.length = 0;
    previous.ocean.root.visible = false;
    // surface内部根节点由构造容器持有；旧环境留到首帧成功呈现后再释放。
    scene.add(container);
    ocean = nextOcean;
    surface = nextSurface;
    environmentContainer = container;
    expedition = getExpedition(region.id, setup.getSelection().character.id);
    loadedRegion = region.id;
    swapped = true;
    refreshRegionState();
    if (ocean.stalker) {
      regionLoader.stage("正在准备追猎者与隐蔽路径…", 51);
      await ocean.stalker.prepare({
        heightAt: activeContactSurface(),
        blocked: blockedBetween,
        terrainRoot: ocean.root,
        colliders: ocean.colliders,
        movementBodies: (from, to, length) =>
          encounters.bodyColliders(to, length, from),
      });
    }
    if (region.id === "odyssey")
      await Promise.all([
        encounters.prepareMaterials(),
        ...encounters.bosses
          .filter((entry) => entry.enabled)
          .map((entry) =>
            entry.mesh.userData.prepareMaterials?.({ priority: 10 }),
          ),
      ]);
    for (const entity of populationCache.get(region.id) || []) {
      entities.push(entity);
      scene.add(entity.mesh);
      if (entity.telegraph) scene.add(entity.telegraph);
    }
    populationCache.delete(region.id);
    seedPopulation();
    seedPickups();
    await regionLoader.paint();
    // 提前编译新地图材质；准备期间游戏帧暂停，避免把耗时工作藏在点击后的首帧。
    position.set(0, -18, 75);
    atmosphere(0);
    ocean.update(elapsed, position, 0, highQuality);
    surface.update(0, elapsed, player, position, camera, false, highQuality);
    for (const entity of entities)
      entity.mesh.visible = entity.mesh.position.distanceTo(position) < 120;
    visuals.update({
      time: elapsed,
      depth: 18,
      position,
      night: region.id === "atlantis",
      ice: region.surfaceMode === "ice",
      storm: region.id === "bermuda",
    });
    regionLoader.stage("正在准备光影…", 82);
    await regionLoader.paint();
    await visuals.prepare();
    visuals.render();
    regionLoader.stage("准备就绪", 100);
    previous.surface.dispose();
    previous.ocean.dispose();
    previous.environmentContainer?.removeFromParent();
    await regionLoader.paint();
  } catch (error) {
    console.error("Region preparation failed", error);
    if (detached) {
      for (const entity of entities) {
        scene.remove(entity.mesh);
        if (entity.telegraph) scene.remove(entity.telegraph);
      }
      // 已生成的生物保留缓存，重试不会再复制一套模型。
      if (swapped) populationCache.set(region.id, [...entities]);
      ({ ocean, surface, environmentContainer, expedition, loadedRegion } =
        previous);
      entities.splice(0, entities.length, ...previous.entities);
      schools.splice(0, schools.length, ...previous.schools);
      for (const entity of entities) {
        scene.add(entity.mesh);
        if (entity.telegraph) scene.add(entity.telegraph);
      }
      ocean.root.visible = true;
      refreshRegionState();
      seedPickups();
    }
    nextSurface?.dispose();
    nextOcean?.dispose();
    container.removeFromParent();
    setup.setRegion(loadedRegion);
    await regionLoader.fail({ reload: error?.reloadRequired === true });
  } finally {
    // 首帧提交或回退后才淘汰；旧环境仍可回退时不得销毁其种群。
    populationCache.delete(loadedRegion);
    trimPopulationCache(populationCache);
    regionLoader.end();
    regionLoading = false;
    setLanguageEnabled(true);
    lastTime = performance.now();
  }
}

function refreshRegionState() {
  lordLockFeedback.reset();
  terrainColliders.splice(0, terrainColliders.length, ...ocean.colliders);
  const region = expedition.region;
  humans.reset({ ...region.humanActivity, regionId: region.id });
  encounters.reset(region.bossKinds, region.bossHomes, region.bossInstances);
  audio.setRegion?.(region.id);
  camera.far = region.id === "hawaii" ? 650 : 2400;
  camera.updateProjectionMatrix();
  prepareEnvironmentShadows(ocean.root);
  guide.setRegion(region.id);
  lastZone = "";
  lastNursery = null;
  threat = activeBoss = null;
  document.body.dataset.region = region.id;
  updateRegionPresentation();
}

function updateRegionPresentation() {
  runRecords.refreshBest();
  document.querySelector(".specimen strong").textContent = t(
    specimenCaption(setup.getSelection().character),
  );
  const aether = expedition.region.surfaceMode === "aether";
  const ice = expedition.region.surfaceMode === "ice";
  const night = expedition.region.id === "atlantis";
  const storm = expedition.region.id === "bermuda";
  const trench = expedition.region.id === "mariana";
  setMarkup(
    document.querySelector(".intro"),
    aether
      ? "15米起步，冲刺升空，滑翔恢复体力。<br />留意高空雷云与罡风，穿越仙山解除四象结界；真君随后全域追击。"
      : expedition.region.surfaceMode === "river"
        ? "沿分汊曲流深入淹没雨林，穿过牛轭回湾与暗水根拱。<br />浑水藏着猎手；东汊浅滩与深潭藏着四位主宰。"
        : ice
          ? "潜入冰壳之下，循着盐脉与微光。<br />在陌生生命之间，寻找冰下的深渊领主。"
          : trench
            ? "循着生物微光，潜入世界最深的海沟。<br />突破四道守关，寻找万米深处的秘密。"
            : storm
              ? "风暴遮蔽航路，幽灵炮声穿透浓雾。<br />探索失落沉船，挑战各水层的深渊领主。"
              : night
                ? "循着月光与鱼群，潜入沉没古城。<br />在波塞冬的珠光下，迎战守卫克拉肯。"
                : "穿过阳光与鱼群，潜向未知。<br />从幼年的生命，长成深渊的主宰。",
  );
  const labels = aether
    ? ["莲池育幼湾", "桃林仙山", "御剑道观"]
    : expedition.region.surfaceMode === "river"
      ? ["浮叶育幼湾", "淹没雨林", "巨颚沉渊"]
      : ice
        ? ["冰穹育幼", "悬生群落", "星渊深窟"]
        : trench
          ? ["珍珠浅棚", "幽蓝阶渊", "海盗藏宝地"]
          : storm
            ? ["宁静礁湾", "风暴外海", "失落沉船"]
            : night
              ? ["月辉浅滩", "沉没外城", "波塞冬古城"]
              : ["珊瑚浅海", "幽蓝海沟", "火山深渊"];
  document.querySelectorAll(".journey b span").forEach((node, index) => {
    node.textContent = t(labels[index]);
  });
  document.querySelector(".menu-stats b").textContent = String(
    OCEAN_CATALOG.length,
  );
  document.querySelectorAll(".menu-stats b")[1].textContent = String(
    OCEAN_CATALOG.filter((entry) => entry.category === "lord").length,
  ).padStart(2, "0");
  document.querySelector(".depth-rail span").textContent = t(
    ice ? "冰穹" : "浅海",
  );
}
function setMarkers(enabled) {
  markersEnabled = enabled;
  for (const input of document.querySelectorAll(".marker-setting"))
    input.checked = enabled;
  if (!enabled) $("target").hidden = true;
  try {
    localStorage.setItem("abyssal_markers", enabled ? "on" : "off");
  } catch {
    /* 隐私模式只保存本次设置。 */
  }
}
function setInvertVertical(enabled) {
  invertVertical = Boolean(enabled);
  const input = $("menu-invert-y");
  if (input) input.checked = invertVertical;
  try {
    localStorage.setItem("abyssal_invert_y", invertVertical ? "on" : "off");
  } catch {
    /* 隐私模式只保存本次设置。 */
  }
}
function toggleMarkers() {
  setMarkers(!markersEnabled);
}

function activateSonar() {
  if (mode !== "playing" || player.dead || player.won || player.timedOut)
    return false;
  if (player.characterId !== "orca") return false;
  if (!sonar.activate(player.elapsed)) return false;
  audio.sonar();
  updateSonar();
  return true;
}
function mechanicalUnderwater() {
  return (
    !surface.airborne &&
    (surface.mode === "ice" ||
      surface.mode === "aether" ||
      position.y <
        (surface.waterHeightAt?.(position.x, position.z, elapsed) ??
          WORLD.surfaceY) -
          player.length * 0.2)
  );
}
function mechanicalAimContext() {
  mechanicalAimState.characterId = player.characterId;
  mechanicalAimState.surfaceMode = surface.mode;
  mechanicalAimState.airborne = surface.airborne;
  mechanicalAimState.positionY = position.y;
  mechanicalAimState.surfaceY =
    surface.waterHeightAt?.(position.x, position.z, elapsed) ?? WORLD.surfaceY;
  mechanicalAimState.yaw = yaw;
  mechanicalAimState.pitch = pitch;
  return mechanicalAimState;
}
function activateCharacterSkill() {
  if (player.characterId === "mechanical_shark") {
    if (mode !== "playing") return false;
    const underwater = mechanicalUnderwater();
    const status = torpedoStatus(torpedoes.state, player, underwater);
    if (!status.usable) {
      if (status.reason === "resources")
        notify(
          tr`鱼雷需要生命超过${MECHANICAL_RULES.healthCost}点、体力至少${MECHANICAL_RULES.staminaCost}点`,
          2,
        );
      else if (status.reason === "underwater")
        notify("潜入水下后可发射鱼雷", 2);
      return false;
    }
    avatar.userData.getTorpedoMuzzle?.(swallowPoint);
    const active = torpedoes.activate(
      player,
      swallowPoint,
      mechanicalAimDirection(weaponAimDirection, mechanicalAimContext()),
      underwater,
    );
    if (active)
      notify(
        tr`鱼雷发射 · 生命 -${MECHANICAL_RULES.healthCost} · 体力 -${MECHANICAL_RULES.staminaCost}`,
        2,
      );
    updateSonar();
    return active;
  }

  if (player.characterId === "zombie_shark") {
    if (mode !== "playing") return false;
    if (minion.active) {
      if (
        minion.forming ||
        summonStatus(minion.state, player).detonationReadyIn > 0
      ) {
        notify("分裂后短暂保护 · 稍后再次点击尸爆", 1.5);
        return false;
      }
      const commanded = minion.commandDetonation(player);
      if (commanded) notify("仆从追击尸爆 · 不再消耗属性", 2.8);
      updateSonar();
      return commanded;
    }
    const status = summonStatus(minion.state, player);
    if (!status.usable) {
      if (status.reason === "resources")
        notify("召唤需要生命、体力、饱食各至少50点", 2);
      return false;
    }
    const activated = minion.activate(player, position, forward);
    if (activated) notify("血肉正在分裂 · 生命、体力、饱食各 -50", 3);
    updateSonar();
    return activated;
  }
  if (player.characterId !== "squid") return activateSonar();
  if (
    mode !== "playing" ||
    !activateInk(inkAbility, player.elapsed, {
      underwater:
        !surface.airborne &&
        (surface.mode === "aether" ||
          position.y < WORLD.surfaceY - player.length * 0.2),
      alive: !player.dead && !player.won && !player.timedOut,
    })
  )
    return false;
  jetDirection.copy(forward);
  const cloud = effects.spawnInk(
    position.clone().addScaledVector(forward, -5),
    30,
    10,
  );
  cloud.playerOwned = true;
  let confused = 0;
  for (const entity of entities) {
    if (
      entity.hiddenFor > 0 ||
      !entity.species.predator ||
      entity.chase <= 0 ||
      entity.mesh.position.distanceTo(position) > 90
    )
      continue;
    entity.disorientedUntil = player.elapsed + 10;
    entity.chase = 0;
    entity.velocity.set(0, 0, 0);
    entity.hunter = createHunterState(entity.species, entity.seed);
    entity.mesh.userData.setHunterPhase?.(entity.hunter.phase);
    entity.mesh.userData.disoriented = true;
    confused++;
  }
  confused += encounters.disorient?.(position, 90, player.elapsed, 10) || 0;
  effects.flash(position, 0x947acf, 14);
  audio.squidInk?.();
  notify(
    message`墨幕喷射 · ${confused ? message`${confused}个追击者迷失10秒` : "向前喷射脱离危险"}`,
    2.5,
  );
  updateSonar();
  return true;
}
function updateSonar() {
  const scan = sonar.update({
    now: player.elapsed,
    position,
    forward,
    entities: [...entities, ...humans.entities.filter((entry) => entry.alive)],
    bosses: encounters.bosses,
    roamingThreats: ocean.stalker?.impactTargets() || [],
    player,
  });
  const visible =
    mode === "playing" && player.characterId === "orca" && scan.active;
  const actor = ocean.stalker?.actors?.[0] || ocean.stalker;
  const observation = stalkerObservation.update({
    now: player.elapsed,
    regionId: expedition.region.id,
    roundActive:
      (mode === "playing" || mode === "paused") &&
      !player.dead &&
      !player.won &&
      !player.timedOut,
    sampling: mode === "playing",
    stalker: ocean.stalker,
    position,
    forward,
    camera,
    contacts: scan.contacts,
    sonarActive: visible,
    pursuitSignal:
      mode === "playing" &&
      actor?.state?.phase === "chase" &&
      actor.state.discovered &&
      !actor.state.safe &&
      !actor.state.concealed &&
      actor.getMusicActive(),
    blocked: blockedBetween,
    visualRange: Math.min(
      180,
      Math.sqrt(-Math.log(0.22)) /
        Math.max(0.0001, scene.fog?.density || 0.0001),
    ),
  });
  document.body.classList.toggle("sonar-active", visible);
  $("sonar-panel").hidden = !visible;
  if (scan.active) $("target").hidden = true;
  const echoPresentation = sonarMarkers.update({
    active: visible,
    now: player.elapsed,
    contacts: scan.contacts,
    camera,
    viewport: { width: innerWidth, height: innerHeight },
    occlusions: visible ? getMarkerOcclusions() : [],
  });
  sonar.setPresentation(echoPresentation);
  sonarWave.update({
    active: visible,
    now: player.elapsed,
    position,
    startedAt: sonar.state.activatedAt,
  });
  minimap.update({
    stalkerObservation: observation,
    lordEncounters: encounters.bosses,
    lordRegionId: expedition.region.id,
    discoverLords: mode === "playing",
    position,
    forward,
    spawn: expedition.region.spawn,
    rescueNavigation: ocean.rescue?.navigation(position),
    seedRun: ocean.seedRun,
    contacts: scan.contacts,
    sonarActive: visible,
    world: activeWorld(),
    riverPaths: ocean.windTrial?.mapPaths(ocean.radarPaths) || ocean.radarPaths,
    currentRoutes: ocean.currents?.routes,
    currentOpacity: ocean.currents?.state.opacity ?? 0,
    rareArea: rareDiscovery.update({
      active: mode === "playing",
      now: player.elapsed,
      position,
      entity: entities.find((entry) => isRegionalRare(entry.species)),
      regionId: expedition.region.id,
    }),
    waypoints: ocean.rescue
      ? ocean.rescue.waypoints()
      : ocean.windTrial
        ? ocean.windTrial.waypoints()
        : ocean.titanQuest && !ocean.titanQuest.state.secured
          ? titanWaypoints()
          : ocean.guardianWaypoints
            ? ocean.guardianWaypoints
                .filter(
                  (g) =>
                    g.id !== "penglai_sage" ||
                    encounters.bosses
                      .filter((b) => b.enabled && b.id !== "penglai_sage")
                      .every((b) => b.state.defeated),
                )
                .map((g) => ({
                  x: g.home[0],
                  y: g.home[1],
                  z: g.home[2],
                  guardian: true,
                  open: encounters.bosses.some(
                    (b) => b.enabled && b.id === g.id && b.state.defeated,
                  ),
                  final: g.id === "penglai_sage",
                }))
                .sort(
                  (a, b) =>
                    Math.hypot(a.x - position.x, a.z - position.z) -
                    Math.hypot(b.x - position.x, b.z - position.z),
                )
            : ocean.progress
              ? ocean.progress.opened === MARIANA_GATES.length &&
                !ocean.progress.passage
                ? [{ ...MARIANA_REFUGE, open: false, final: true }]
                : MARIANA_GATES.map((g, i) => ({
                    x:
                      g.guideToGuardian && i >= ocean.progress.opened
                        ? g.home[0]
                        : g.x,
                    y:
                      g.guideToGuardian && i >= ocean.progress.opened
                        ? g.home[1]
                        : -g.depth,
                    z:
                      g.guideToGuardian && i >= ocean.progress.opened
                        ? g.home[2]
                        : g.z,
                    guardian: Boolean(
                      g.guideToGuardian && i >= ocean.progress.opened,
                    ),
                    name: g.name,
                    passage: g === ocean.progress.passage,
                    open:
                      i < ocean.progress.opened && g !== ocean.progress.passage,
                  }))
              : objectiveState?.relicUnlocked && !objectiveState.relicCollected
                ? [{ ...ATLANTIS_RELIC, open: false, relic: true }]
                : objectiveState?.regionId === "atlantis" &&
                    (objectiveState.clueRead ||
                      objectiveState.mechanismSolved ||
                      ocean.muralPath)
                  ? [
                      ...(objectiveState.mechanismSolved &&
                      !objectiveState.guardianDefeated
                        ? [
                            {
                              ...encounters.bosses.find(
                                (b) => b.id === objectiveState.guardianId,
                              )?.home,
                              open: false,
                              guardian: true,
                            },
                          ]
                        : []),
                      ...(objectiveState.clueRead &&
                      !objectiveState.keyCollected
                        ? [
                            {
                              ...ocean.relic.keyArt.getGuidancePoint(
                                objectiveState.keySiteId,
                              ),
                              open: false,
                              key: true,
                            },
                          ]
                        : []),
                      ...(!objectiveState.mechanismSolved
                        ? (ocean.muralPath
                            ? ocean.muralPath.markers.map((m) => m.point)
                            : ocean.lightSeal
                              ? ocean.lightSeal.controls
                              : [ocean.mechanism.entry]
                          ).map((point, index) => ({
                            ...point,
                            open: false,
                            mechanism: true,
                            light: !!ocean.lightSeal,
                            mural: !!ocean.muralPath,
                            index: ocean.muralPath
                              ? ocean.muralPath.markers[index].index
                              : index + 1,
                          }))
                        : []),
                    ].sort(
                      (a, b) =>
                        Math.hypot(a.x - position.x, a.z - position.z) -
                        Math.hypot(b.x - position.x, b.z - position.z),
                    )
                  : [],
  });
  const character = getCharacter(player.characterId);
  const skill = character.active;
  const statusData =
    player.characterId === "mechanical_shark"
      ? torpedoStatus(torpedoes.state, player, mechanicalUnderwater())
      : player.characterId === "zombie_shark"
        ? summonStatus(minion.state, player)
        : player.characterId === "squid"
          ? inkStatus(inkAbility, player.elapsed)
          : scan;
  const underwater =
    !surface.airborne &&
    (surface.mode === "aether" ||
      position.y < WORLD.surfaceY - player.length * 0.2);
  const liveCompanion =
    skill.id === "summon" && minion.active && statusData.active;
  const forming = skill.id === "summon" && minion.forming;
  const arming = liveCompanion && (forming || statusData.detonationReadyIn > 0);
  const armSeconds = Math.ceil(
    Math.max(0, statusData.detonationReadyIn - 1e-9),
  );
  const usable = liveCompanion
    ? !arming && !minion.commanded
    : statusData.ready &&
      (["summon", "torpedo"].includes(skill.id)
        ? statusData.usable
        : player.characterId !== "squid" || underwater);
  // 浮点加减可能让整两秒略大于2，向上取整前消除数值误差，资格仍用原时钟。
  const cooldownSeconds = Math.ceil(
    Math.max(0, statusData.cooldownRemaining - 1e-9),
  );
  const shortName = {
    ink: "喷墨",
    sonar: "声呐",
    summon: liveCompanion ? "尸爆" : "分裂",
    torpedo: "鱼雷",
  }[skill.id];
  const activeLabel = { ink: "墨幕", sonar: "探测", summon: "仆从" }[skill.id];
  const blockedLabel =
    skill.id === "torpedo"
      ? statusData.reason === "resources"
        ? tr`需生命>${MECHANICAL_RULES.healthCost}/体力${MECHANICAL_RULES.staminaCost}`
        : "需潜入水下"
      : skill.id === "summon"
        ? "需三项各50"
        : "需潜入水下";
  const status = forming
    ? "分裂中"
    : arming
      ? tr`尸爆准备 ${armSeconds}s`
      : liveCompanion && minion.commanded
        ? tr`追击尸爆 ${Math.ceil(statusData.remaining)}s`
        : statusData.active
          ? tr`${activeLabel} ${Math.ceil(statusData.remaining)}s`
          : statusData.ready
            ? usable
              ? statusData.lethal
                ? "致命献祭"
                : "就绪"
              : blockedLabel
            : tr`冷却 ${Math.ceil(statusData.cooldownRemaining)}s`;
  $("sonar-control").textContent = t(tr`J ${shortName} · ${status}`);
  $("touch-sonar").querySelector("span").textContent = t(shortName);
  $("touch-sonar-status").textContent = t(
    forming
      ? "分裂中"
      : arming
        ? tr`准备 ${armSeconds}s`
        : statusData.ready
          ? usable
            ? statusData.lethal
              ? "致命献祭"
              : "就绪"
            : ["summon", "torpedo"].includes(skill.id)
              ? blockedLabel
              : "水下使用"
          : tr`${statusData.active ? Math.ceil(statusData.remaining) : cooldownSeconds}s`,
  );
  for (const id of ["touch-sonar", "sonar-control"]) {
    const button = $(id);
    button.dataset.skill = skill.id;
    button.dataset.state = arming
      ? "cooldown"
      : statusData.active
        ? "active"
        : statusData.ready
          ? usable
            ? "ready"
            : "blocked"
          : "cooldown";
    button.disabled = !usable || mode !== "playing";
    button.dataset.remaining = String(arming ? armSeconds : cooldownSeconds);
    button.style.setProperty(
      "--skill-progress",
      String(
        Math.max(
          0,
          arming
            ? Math.min(
                1,
                1 - statusData.detonationReadyIn / skill.detonationDelay,
              )
            : skill.cooldown > 0
              ? Math.min(1, 1 - statusData.cooldownRemaining / skill.cooldown)
              : 1,
        ),
      ),
    );
    button.setAttribute("aria-disabled", String(button.disabled));
    button.setAttribute(
      "aria-label",
      t(tr`${character.name}${skill.name}，${status}。${skill.description}`),
    );
    button.title = liveCompanion
      ? t("再次使用：优先追击附近可挑战领主尸爆，不再消耗属性")
      : skill.cooldown > 0
        ? t(tr`J · ${skill.name} · 冷却${skill.cooldown}秒`)
        : t(tr`J · ${skill.name} · 无冷却`);
  }
  return scan;
}

let markerOcclusions = [],
  occlusionsAt = -Infinity;
function getMarkerOcclusions() {
  if (player.elapsed >= occlusionsAt && player.elapsed - occlusionsAt < 0.1)
    return markerOcclusions;
  occlusionsAt = player.elapsed;
  markerOcclusions = [];
  for (const panel of targetPanels) {
    if (
      panel.hidden ||
      (panel.id === "notification" && elapsed >= notificationUntil)
    )
      continue;
    const style = getComputedStyle(panel);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity) === 0
    )
      continue;
    // 增益容器横跨整行，只避开实际徽章，为窄屏回声文字留下空白。
    const painted = panel.id === "buffs" ? [...panel.children] : [panel];
    for (const element of painted) {
      const bounds = element.getBoundingClientRect();
      if (bounds.width && bounds.height)
        markerOcclusions.push({
          left: bounds.left,
          top: bounds.top,
          right: bounds.right,
          bottom: bounds.bottom,
        });
    }
  }
  return markerOcclusions;
}
function random(min, max) {
  return min + Math.random() * (max - min);
}
// 动态读取当前海域；回到首页换图或准备失败回滚时，不保留旧地图的海床闭包。
function activeWorld() {
  return expedition.region.world || WORLD;
}
function activeSeabedHeight(x, z) {
  return (ocean.heightAt || baseSeabedHeight)(x, z);
}
// 陆行导航直接使用最终三角网格；水下生物和主角继续保留原有海床规则。
function activeGroundHeight(x, z) {
  return (ocean.groundHeightAt || activeSeabedHeight)(x, z);
}
function activeContactSurface() {
  if (!ocean.contactSurface) {
    const owner = ocean,
      surface = createTerrainSurface(owner.root, {
        fallback: owner.heightAt || baseSeabedHeight,
      }),
      dispose = owner.dispose?.bind(owner);
    owner.contactSurface = surface;
    // 接触索引只持有CPU数值；淘汰缓存海域时与原场景资源一起释放。
    owner.dispose = () => {
      surface.dispose?.();
      owner.contactSurface = null;
      dispose?.();
    };
  }
  return ocean.contactSurface;
}
function floorAt(x, z, margin = 4) {
  return activeContactSurface()(x, z) + margin;
}
function speciesList() {
  return getRegionSpecies(expedition.region.id);
}
// 只在生成/迁移时建立占位列表，不为普通游动增加全种群逐帧碰撞扫描。
function occupiedPopulationPositions(species, populationIndex, excludedSchool) {
  if (!(species.populationSpacing > 0)) return [];
  return entities
    .filter(
      (entity) =>
        entity.species.kind === species.kind &&
        entity.populationIndex !== populationIndex &&
        entity.hiddenFor <= 0 &&
        (!excludedSchool || entity.school !== excludedSchool),
    )
    .map((entity) => entity.mesh.position);
}
function spawnPosition(
  species,
  near = false,
  anchor = null,
  populationIndex = 0,
  { separate = true, allowFailure = false } = {},
) {
  const context = {
    heightAt: species.groundbound ? activeGroundHeight : activeSeabedHeight,
    colliders: ocean.colliders,
    playerPosition: position,
    forward,
    highQuality,
    populationIndex,
    occupied: separate
      ? occupiedPopulationPositions(species, populationIndex)
      : [],
  };
  const point = habitatPosition(species, {
    ...context,
    near,
    anchor: anchor || initialSpeciesAnchor(species, populationIndex),
  });
  if (point) return point;
  // 玩家水层不合适时回到该物种合法栖息点，不能把深海动物抬进浅滩。
  const fallback = habitatPosition(species, {
    ...context,
    anchor: initialSpeciesAnchor(species, populationIndex),
  });
  if (!fallback && !allowFailure)
    throw new Error(tr`No valid habitat position for ${species.kind}`);
  return fallback;
}
// 重开和正常复活都恢复可行走的完整身体朝向，不沿用上一轮卡墙航向。
function resetGroundNavigation(entity) {
  if (!entity.species.groundbound) return;
  const pose = groundSpawnPose(
    entity.mesh.position,
    entity.species,
    activeGroundHeight,
    entity.groundBlocked,
  );
  if (!pose) return;
  entity.mesh.position.y = pose.y;
  entity.species.groundHome ??= entity.mesh.position.toArray();
  entity.velocity.set(pose.direction.x, 0, pose.direction.z);
  entity.heading = Math.atan2(pose.direction.x, -pose.direction.z);
  entity.groundState = { safeDirection: pose.direction };
  entity.mesh.quaternion.copy(
    uprightHeadingQuaternion(entityOrientation, entity.velocity),
  );
}
function addEntity(species, location, populationIndex = 0) {
  const mesh = createCreature(
    species.kind,
    species.length,
    entities.length + 1,
  );
  if (species.groundbound)
    species = {
      ...species,
      ...groundCreatureProfile(mesh, species.length),
    };
  mesh.position.copy(
    location || spawnPosition(species, false, null, populationIndex),
  );
  if (isRegionalRare(species)) attachRareMarker(mesh);
  scene.add(mesh);
  const entity = {
    species,
    populationIndex,
    mesh,
    heading: random(-Math.PI, Math.PI),
    chase: 0,
    cooldown: 0,
    seed: random(0, 100),
    velocity: new THREE.Vector3(),
    hiddenFor: 0,
    hunter: createHunterState(species, entities.length + 1),
  };
  if (species.tier === 2) {
    entity.telegraph = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.035, 5, 40),
      new THREE.MeshBasicMaterial({
        color:
          species.hunterAbility === "river_shock"
            ? 0xe8d98a
            : species.kind === "octopus"
              ? 0xd98665
              : 0xffb080,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    entity.telegraph.visible = false;
    scene.add(entity.telegraph);
  }
  if (species.groundbound)
    entity.groundBlocked = (point, direction) => {
      const colliders =
        ocean.navigationColliders || ocean.city?.colliders || [];
      const radius = Math.max(0.45, entity.species.length * 0.18);
      return isPositionBlocked(point, {
        radius,
        length: entity.species.length,
        forward: direction,
        colliders: [
          ...queryStaticColliders(colliders, point, point, {
            radius,
            padding: entity.species.length * 0.42,
          }),
          ...(ocean.dynamicContacts?.(point, point, {
            radius,
            padding: entity.species.length * 0.42,
          }) || []),
        ],
      });
    };
  resetGroundNavigation(entity);
  entities.push(entity);
  return entity;
}
function seedPopulation() {
  const roundSpecies =
    expedition.region.id === "hawaii"
      ? fitHawaiiEncounterHabitats(speciesList(), encounters.bosses)
      : speciesList();
  const roundHomes = new Map(roundSpecies.map((s) => [s.kind, s]));
  rareDiscovery.reset();
  for (const entity of entities) {
    restoreMythicForm(entity);
    if (entity.transformation)
      entity.species = entity.transformation.sourceSpecies;
  }
  aerialSpacing.clear();
  swimmingSpacing.clear();
  // 切图失败可能留下已生成的一部分缓存；重试补齐缺失个体，不复制已有模型。
  const existing = new Map();
  for (const entity of entities)
    existing.set(
      entity.species.kind,
      (existing.get(entity.species.kind) || 0) + 1,
    );
  for (const species of [
    ...roundSpecies,
    getRegionalRare(expedition.region.id),
  ].filter(Boolean)) {
    const count =
      species.population ??
      (species.schoolSize ? 18 : species.category === "ancient" ? 2 : 4);
    for (let i = existing.get(species.kind) || 0; i < count; i++)
      addEntity(species, null, i);
  }
  schools.length = 0;
  // Reset placement considers only neighbours already placed in this run;
  // positions left over from the previous run must not occupy new spawn slots.
  for (const entity of entities) entity.hiddenFor = Infinity;
  const speciesIndices = new Map();
  for (const entity of entities) {
    const index = speciesIndices.get(entity.species.kind) || 0;
    speciesIndices.set(entity.species.kind, index + 1);
    entity.populationIndex = index;
    // 重新开局或从地图缓存恢复时刷新随机领主的外围栖地；复活仍使用本轮配置。
    if (
      expedition.region.id === "hawaii" &&
      ["ichthyotitan", "basilosaurus", "megalodon"].includes(
        entity.species.kind,
      )
    )
      entity.species = roundHomes.get(entity.species.kind);
    if (isRegionalRare(entity.species)) {
      entity.species = chooseRareHabitat(getRegionalRare(expedition.region.id));
      entity.elusiveState = {};
    }
    entity.mesh.position.copy(
      spawnPosition(
        entity.species,
        false,
        initialSpeciesAnchor(entity.species, index),
        index,
      ),
    );
    entity.mesh.visible = true;
    entity.chase = 0;
    entity.cooldown = 0;
    entity.hiddenFor = 0;
    entity.velocity.set(0, 0, 0);
    entity.school = null;
    entity.hunter = createHunterState(entity.species, entity.seed);
    entity.mesh.userData.electricCharge?.setPhase("idle");
    entity.disorientedUntil = 0;
    entity.swimAvoidUntil = 0;
    if (entity.swimmingMotion) entity.swimmingMotion.travelSpeed = 0;
    resetFlyingFishFlight(entity);
    entity.groundState = null;
    resetGroundNavigation(entity);
    if (entity.telegraph) entity.telegraph.visible = false;
  }
  for (const kind of speciesList()
    .filter((entry) => entry.schoolSize > 1 && !entry.independentMovement)
    .map((entry) => entry.kind)) {
    const members = entities.filter((e) => e.species.kind === kind);
    if (!members.length) continue;
    const species = members[0].species;
    for (const group of schoolPopulationGroups({
      ...species,
      population: members.length,
    })) {
      const groupMembers = members.slice(
        group.start,
        group.start + group.count,
      );
      const habitat = schoolHabitat(species, group.index);
      const center = spawnPosition(
        habitat,
        false,
        initialSchoolAnchor(species, group.index),
        0,
        { separate: false },
      );
      const school = {
        center,
        leadsToArch:
          expedition.region.id === "hawaii" &&
          kind === "sardine" &&
          group.index === 0,
        seed: random(0, 9),
        kind,
        species,
        habitat,
        members: groupMembers,
        nextMigration: random(16, 30),
      };
      schools.push(school);
      groupMembers.forEach((entity, index) => {
        entity.school = school;
        entity.slot = schoolSlot(species, index);
        const preferred = center.clone();
        if (species.formation && species.flying && habitat.depthMin < 0) {
          aerialFormationPose(school, entity.slot, 0, preferred, aerialTangent);
        } else preferred.add(entity.slot);
        entity.mesh.position.copy(
          spawnPosition(
            habitat,
            false,
            preferred,
            species.populationSpacing > 0 ? entity.populationIndex : 0,
          ),
        );
        if (!species.formation || !species.flying)
          entity.slot.copy(entity.mesh.position).sub(center);
      });
    }
  }
  prepareMythicTransformations(entities);
}
function seedPickups() {
  const region = expedition.region;
  const byId = new Map(pickups.map((item) => [item.id, item]));
  // 区域切换时隐藏额外槽，重开仍复用同一模型，避免累积或串入其他地图。
  for (const item of pickups) {
    item.disabled = true;
    item.mesh.visible = false;
    item.cooldown = 0;
  }
  for (const slot of rewardSlots(region)) {
    let item = byId.get(slot.id);
    if (!item) {
      item = {
        id: slot.id,
        kind: slot.kind,
        mesh: createReward(slot.kind),
        baseY: 0,
        cooldown: 0,
      };
      scene.add(item.mesh);
      pickups.push(item);
    }
    const point = slot.position
      ? new THREE.Vector3(...slot.position)
      : randomRewardPosition(slot.randomIndex, {
          world: activeWorld(),
          heightAt: activeSeabedHeight,
          colliders: ocean.colliders,
          rewardHabitat: ocean.rewardHabitat,
          rewardAnchor: ocean.rewardAnchor,
          ...region.randomRewardPlacement?.[slot.kind],
        });
    item.disabled = !point;
    item.cooldown = 0;
    item.mesh.visible = !!point;
    if (!point) continue;
    item.mesh.position.copy(point);
    item.baseY = point.y;
  }
}
let objectiveState;
// 超时已判死后只播放短暂崩塌，不再推进角色或允许继续逃生。
let titanCollapseRemaining = 0;
let titanRockWarningKey = null;
const titanPickupTremor = createTitanPickupTremor();
const titanCameraOffset = new THREE.Vector3();
const titanCameraBase = new THREE.Vector3();
const titanCameraTarget = new THREE.Vector3();
function titanWaypoints() {
  const quest = ocean.titanQuest,
    state = quest.state,
    body = { length: player.length, forward };
  if (state.relicHeld) {
    const point = ocean.caves.escapeWaypoint?.(position, body);
    const destination = point || ocean.escapeExit;
    return destination
      ? [
          {
            x: destination.x,
            y: destination.y,
            z: destination.z,
            titan: true,
            escape: true,
            exitOnly: !point,
            open: false,
          },
        ]
      : [];
  }
  if (!ocean.caves.records[0].contains(position, 0)) {
    const point = ocean.caves.entranceWaypoint?.(position, body);
    return point
      ? [{ ...point, titan: true, entrance: true, open: false }]
      : [];
  }
  const point = state.barrierOpen
    ? quest.records.relic
    : quest.records.seals[state.completed].point;
  return [
    {
      ...point,
      titan: true,
      relic: state.barrierOpen,
      index: state.completed + 1,
      open: false,
    },
  ];
}
function titanHazardAdvice(quest) {
  const hazards = quest?.hazards;
  if (!hazards) return null;
  if (quest.state.guardClosing && quest.records.relic.distanceTo(position) < 45)
    return "前爪即将压回 · 立即退到爪外";
  if (quest.sleepingBreath?.phase === "warning")
    return quest.sleepingBreath.locked
      ? "火球将至 · 立即向侧面游开"
      : "巨兽正在瞄准 · 留意嘴边火光";
  const nearRock = (rock) =>
    Math.hypot(
      rock.warningPoint.x - position.x,
      rock.warningPoint.z - position.z,
    ) < 36;
  if (hazards.rocks.some((rock) => rock.phase === "falling" && nearRock(rock)))
    return "坠石正在落下 · 侧向游开";
  if (hazards.rocks.some((rock) => rock.phase === "warning" && nearRock(rock)))
    return "落石预警 · 离开地面标记";
  if (
    hazards.lava.phase === "warning" &&
    (hazards.lava.warningSheets?.length || hazards.lava.paths.length)
  )
    return "岩浆即将喷发 · 离开预警扇面";
  if (hazards.lava.phase === "active" && hazards.lava.paths.length)
    return "岩浆喷涌中 · 绕开熔流扇面";
  if (hazards.lava.flood?.wetArea > 0 && quest.state.escapeRemaining <= 20)
    return "熔岩正在封路 · 向上绕行，游向北洞口";
  if (hazards.lava.pools?.some((pool) => pool.harmful))
    return "地面熔池仍炽热 · 绕开余温区域";

  return null;
}
function activeObjectiveHint() {
  const quest = ocean.titanQuest;
  const urgentHint = prioritizeTitanEscapeHint(
    quest?.state,
    null,
    titanHazardAdvice(quest),
  );
  if (urgentHint) return urgentHint;
  if (
    quest &&
    !quest.state.secured &&
    ocean.caves.records[0].contains(position, 0)
  ) {
    const danger = titanHazardAdvice(quest);
    if (danger) return danger;
    return quest.state.barrierOpen
      ? quest.state.guardOpen
        ? "前爪已卸重 · 取走晶核后退开"
        : "前爪压护晶核 · 等待睡梦松掌"
      : message`巢穴封印 ${quest.state.completed}/3 · 波纹 → 骨纹 → 火纹`;
  }
  return (
    ocean.seedRun?.hint(position) ||
    ocean.rescue?.hint(player) ||
    ocean.windTrial?.hint() ||
    expeditionObjectiveHint(objectiveState, player)
  );
}
const keyArrival = createAtlantisKeyArrival();
let keyClueContact = false;
let keyNavigationNoticeUntil = 0;
const waterwheelUI = createWaterwheelUI();
const tideUI = createTideUI();
const rescueNavigationUI = createEuropaRescueNavigation($("hud"));
const amazonSeedHud = createAmazonSeedHud($("hud"));
const amazonStalkerHud = createAmazonStalkerHud($("hud"));
// 追猎卡在静态面板采样后创建，必须显式加入世界标签的避让集合。
targetPanels.push(amazonStalkerHud.root);
let currentNotification = "";
let notificationStartedAt = -Infinity;
let bossHudEntry = null;
let bossHudEnteredAt = 0;
function notify(source, duration = 3) {
  currentNotification = source;
  notificationStartedAt = elapsed;
  $("notification").textContent = t(source);
  notificationUntil = elapsed + duration;
}
function handleEuropaRescueEvents(events) {
  let notice = null;
  // 自动登舱、离船可在同帧发生；只播放最新一步，失败和受击仍优先提示。
  const offer = (priority, source, duration, sound) => {
    if (!notice || priority >= notice.priority)
      notice = { priority, source, duration, sound };
  };
  for (const event of events) {
    if (event.kind === "rescue_started")
      offer(1, "求救已响应 · 击败船首守卫，阻止生活舱破裂", 6, "mechanism");
    else if (event.kind === "rescue_extension")
      offer(0, "有效反击 · 船舱争取到10秒", 3, null);
    else if (event.kind === "rescue_phase" && event.phase === "escort")
      offer(2, "守卫已败 · 救生舱自动离船，前往船外青色会合点", 6, "mechanism");
    else if (event.kind === "rescue_rally")
      offer(2, "救生舱已抵达船外 · 靠近青色会合圈接应船员", 6, "mechanism");
    else if (event.kind === "rescue_following")
      offer(2, "集合完成 · 救生舱沿固定航线撤离，请沿途护航", 6, "mechanism");
    else if (event.kind === "rescue_encounter_approach")
      offer(1, "探测到沿线猎食者 · 靠近救生舱准备护航", 5, null);
    else if (
      event.kind === "rescue_encounter_warning" &&
      ocean.rescue?.status?.encounter?.threatCount > 0
    )
      offer(3, "猎食者即将突袭救生舱 · 按住冲刺迎头拦截", 5, "mechanism");
    else if (event.kind === "rescue_intercepted") {
      effects.flash(event.entity.mesh.position, 0x7de5d5, 5);
      offer(4, "冲刺拦截成功 · 猎食者暂时退却", 4, "key");
    } else if (
      event.kind === "rescue_encounter_cleared" &&
      !ocean.rescue?.status?.encounter?.threatCount
    )
      offer(2, "该航段威胁已解除 · 继续沿固定航线护航", 4, "mechanism");
    else if (event.kind === "rescue_capsule_hit") {
      effects.flash(ocean.rescue.escort.position, 0xffa561, 4);
      offer(4, "救生舱受击 · 拦截或吞食追击猎手", 3, "hit");
    } else if (event.kind === "rescue_repaired")
      offer(3, "维修站已使用 · 救生舱完整度恢复", 4, "key");
    else if (event.kind === "rescue_completed")
      offer(5, "船员已安全接应 · 营救目标完成", 6, "chest");
    else if (event.kind === "rescue_failed")
      offer(6, "船员营救失败 · 本局无法通关，请重新开始", 8, "hit");
  }
  if (!notice) return;
  if (notice.sound === "hit") audio.hit();
  else if (notice.sound) audio.quest(notice.sound);
  notify(notice.source, notice.duration);
}
function resetExpedition(preserveWorld = false) {
  amazonSeedHud.reset();
  amazonStalkerHud.reset();
  stalkerObservation.reset();
  for (const stalker of ocean.stalkers || []) audio.stopBossAbility(stalker);
  ocean.stalker?.reset();
  rescueNavigationUI.hide();
  titanCollapseRemaining = 0;
  titanRockWarningKey = null;
  titanPickupTremor.reset();
  camera.position.sub(titanCameraOffset);
  titanCameraOffset.set(0, 0, 0);
  $("pause").disabled = false;
  bossHudEntry = null;
  notificationStartedAt = -Infinity;
  lordLockFeedback.reset();
  rareDiscovery.reset();
  delete document.body.dataset.epilogue;
  runRecords.resetRound();
  launchTransition = null;
  document.body.classList.remove("launching");
  $("menu").inert = false;
  $("hud").inert = false;
  expedition = setup.getSelection();
  player = createPlayer(expedition.character.id, expedition.startLength);
  player.expeditionComplete = false;
  objectiveState = createExpeditionObjective(expedition.region);
  keyClueContact = false;
  keyNavigationNoticeUntil = 0;
  ocean.configureMechanism?.(objectiveState);
  ocean.relic?.reset();
  ocean.titanQuest?.reset();
  ocean.windTrial?.reset();
  ocean.seedRun?.reset();
  ocean.siltDrift?.reset();
  ocean.rescue?.reset();
  selectAvatar(expedition.character);
  inkAbility = createInkState();
  position.fromArray(expedition.region.spawn);
  yaw = 0;
  pitch = 0;
  speed = PLAYER_MOVEMENT.cruiseSpeed;
  currentTravelSpeed = 0;
  ocean.currents?.reset();
  if (!preserveWorld) elapsed = 0;
  forward.set(0, 0, -1);
  lastZone = "";
  lastNursery = null;
  surfaceWildlifeHintUntil = 0;
  lastCollision = null;
  groundRecovering = iceRecovering = false;
  nextShipNotice = 0;
  notificationUntil = 0;
  hitFlash = 0;
  lureFlash = 0;
  waterMotion = null;
  feeding.reset();
  minion.reset();
  torpedoes?.reset();
  resetTorpedoAim();
  effects.reset();
  frenzyEffect.reset();
  sonar.reset();
  sonarMarkers.reset();
  stalkerObservation.reset();
  sonarWave.reset();
  minimap.reset();
  occlusionsAt = -Infinity;
  $("ink-overlay").style.opacity = "0";
  $("lure-flash").style.opacity = "0";
  for (const b of bursts) scene.remove(b.mesh);
  bursts.length = 0;
  threat = null;
  resetInput();
  activeBoss = null;
  // 首次出发沿用首页已经显示的世界，避免鱼群和船只在点击时重新随机跳位。
  if (!preserveWorld) {
    surface.reset();
    ocean.reset?.();
    humans.reset({
      ...expedition.region.humanActivity,
      regionId: expedition.region.id,
    });
    encounters.reset(
      expedition.region.bossKinds,
      expedition.region.bossHomes,
      expedition.region.bossInstances,
    );
    seedPopulation();
    seedPickups();
    avatar.userData.resetMotion?.();
  }
  updateSonar();
}
function startGame({ transition = false } = {}) {
  if (regionLoading || graphicsRecovery?.pending) return;
  const fromMenu = mode === "menu";
  resetExpedition(fromMenu);
  setLanguageEnabled(false);
  const pose = followCameraPose();
  if (fromMenu && transition) {
    launchTransition = createLaunchTransition({
      camera,
      avatar,
      destination: position.clone(),
      length: player.length,
      cameraPosition: pose.position,
      cameraTarget: pose.target,
    });
    mode = "launching";
    $("menu").inert = true;
    $("hud").inert = true;
    document.body.style.setProperty("--launch-menu", "1");
    document.body.style.setProperty("--launch-hud", "0");
    document.body.classList.add("launching");
  } else {
    avatar.position.copy(position);
    avatar.scale.setScalar(player.length);
    avatar.rotation.set(pitch, yaw, 0, "YXZ");
    camera.position.copy(pose.position);
    lookTarget.copy(pose.target);
    camera.lookAt(lookTarget);
    mode = "playing";
  }
  recordCaptureStart();
  avatar.visible = true;
  $("menu").hidden = !launchTransition;
  $("overlay").hidden = true;
  $("hud").hidden = false;
  $("pause").hidden = false;
  $("pause").textContent = t("暂停");
  $("notification").hidden = false;
  audio.setRegion?.(expedition.region.id);
  audio.start();
  audio.reset?.();
  audio.setPaused(false);
  updateHud();
  updateSonar();
  if (!launchTransition) announceDeparture();
  canvas.focus({ preventScroll: true });
  lastTime = performance.now();
}
function announceDeparture() {
  notify(
    expedition.region.departureHint ||
      "这里是安全浅滩 · 穿过鱼群补给成长\n长到约4米，再探索外礁",
    6,
  );
}
function updateLaunch(roundDt) {
  const progress = launchTransition.advance(roundDt);
  lookTarget.copy(launchTransition.target);
  avatar.userData.animate?.(elapsed, 0.6 + progress * 0.3);
  document.body.style.setProperty(
    "--launch-menu",
    String(1 - THREE.MathUtils.smoothstep(progress, 0, 0.45)),
  );
  document.body.style.setProperty(
    "--launch-hud",
    String(THREE.MathUtils.smoothstep(progress, 0.65, 1)),
  );
  if (progress >= 1) {
    launchTransition = null;
    mode = "playing";
    $("menu").hidden = true;
    $("hud").inert = false;
    document.body.classList.remove("launching");
    resetInput();
    recordCaptureStart();
    updateSonar();
    announceDeparture();
  }
}
function showOverlay(kind) {
  waterwheelUI.hide();
  tideUI.hide();
  ocean.windTrial?.suspend();
  ocean.lightSeal?.hide();
  ocean.muralPath?.hide();
  if (["dead", "won", "timeup"].includes(kind)) {
    ocean.currents?.reset();
    lordLockFeedback.reset();
    minion.reset();
    torpedoes.reset();
    effects.blessing.reset();
    resetTorpedoAim();
  }
  const returningFromRefuge = mode === "epilogue";
  delete document.body.dataset.epilogue;
  mode = kind;
  if (kind !== "paused") rareDiscovery.reset();
  worldRenderDirty = true;
  $("sonar-panel").hidden = true;
  sonarMarkers.reset();
  stalkerObservation.reset();
  sonarWave.reset();
  minimap.update({
    lordEncounters: encounters.bosses,
    lordRegionId: expedition.region.id,
    discoverLords: mode === "playing",
    position,
    forward,
    spawn: expedition.region.spawn,
    contacts: [],
    seedRun: kind === "paused" ? ocean.seedRun : null,
    sonarActive: false,
    world: activeWorld(),
    riverPaths: ocean.windTrial?.mapPaths(ocean.radarPaths) || ocean.radarPaths,
    currentRoutes: ocean.currents?.routes,
    currentOpacity: ocean.currents?.state.opacity ?? 0,
  });
  document.body.classList.remove("sonar-active");
  audio.setSprintLoop?.(false);
  audio.setPaused(kind !== "won");
  if (kind === "won" && !returningFromRefuge) audio.victory();
  resetInput();
  $("overlay").hidden = false;
  renderOverlay(kind);
  bestLength = Math.max(bestLength, player.length);
  try {
    localStorage.setItem("abyssal_best", String(bestLength));
  } catch {
    /* 存储不可用不影响本局。 */
  }
  $("resume").focus({ preventScroll: true });
}
function renderOverlay(kind) {
  const won = kind === "won",
    dead = kind === "dead",
    timeup = kind === "timeup";
  $("overlay-kicker").textContent = t(
    won
      ? "APEX OF THE ABYSS"
      : dead
        ? "THE OCEAN REMEMBERS"
        : timeup
          ? "EXPEDITION COMPLETE"
          : "EXPEDITION PAUSED",
  );
  $("overlay-title").textContent = t(
    won
      ? "深渊，已记住你的名字。"
      : dead
        ? "这次，海洋更胜一筹。"
        : timeup
          ? "这次远征，到此休整。"
          : "海洋在等你。",
  );
  $("overlay-body").textContent = t(
    won
      ? expedition.region.objective.completed
      : dead
        ? player.titanEntombed
          ? "积聚的熔岩淹没了巢穴，你和晶核都被困在里面。下次先记住北洞口的位置，取宝后立即撤离，30秒内让全身游出洞口。"
          : player.hunger <= 0
            ? "饥饿夺走了你的生命。长大后需要更大的猎物。"
            : activeBoss
              ? "主宰比冲刺更快。观察技能前摇、侧向闪避，并利用恢复期撤出领地。"
              : "保留一段冲刺体力，借助岩柱切断追击者的视线。"
        : timeup
          ? "30分钟探索已结束。本次未达成海域目标，可以再次出发。"
          : "远征已暂停，生存与技能计时已停止。",
  );
  const time = `${String(Math.floor(player.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(player.elapsed % 60)).padStart(2, "0")}`;
  setMarkup(
    $("overlay-stats"),
    tr`<div><dt>体长</dt><dd>${player.length.toFixed(1)} <small>m</small></dd></div><div><dt>探索时长</dt><dd>${time}</dd></div><div><dt>捕食次数</dt><dd>${player.eaten}</dd></div><div><dt>击败领主</dt><dd>${player.bossesDefeated}</dd></div>`,
  );
  $("overlay-progress").hidden = won;
  $("overlay-region").textContent = tr`当前任务 · ${expedition.region.name}`;
  $("overlay-step").textContent = $("objective").textContent;
  $("overlay-help").hidden = won || dead || timeup;
  $("pause").hidden = won || dead || timeup;
  $("pause").textContent = t("继续探索");
  $("overlay-help").open = false;
  runRecords.showResult(player, expedition.region);
  const ability = getCharacter(player.characterId).active;
  $("overlay-skill").textContent =
    tr`${ability.name}：${ability.description} 激活起冷却${ability.cooldown}秒。`;
  $("overlay-rule").textContent = t(expedition.region.objective.summary);
  $("overlay-flight").hidden = surface.mode !== "aether";
  $("overlay-flight").textContent =
    surface.mode === "aether" ? t(PENGLAI_FLIGHT_HELP) : "";
  setMarkup(
    $("resume"),
    won || dead || timeup
      ? "再次潜入 <span>↗</span>"
      : "继续探索 <span>→</span>",
  );
  $("return-menu").hidden = false;
  $("visit-refuge").hidden = !(won && expedition.region.id === "mariana");
}
/** 通关后仅在底部避难所游览；计时、食物、敌人和成绩冻结，保留实体碰撞。 */
function visitRefuge() {
  if (mode !== "won" || !player.won || expedition.region.id !== "mariana")
    return;
  mode = "epilogue";
  document.body.dataset.epilogue = "true";
  feeding.reset();
  for (const burst of bursts) scene.remove(burst.mesh);
  bursts.length = 0;
  inkAbility = createInkState();
  minion.reset();
  torpedoes?.reset();
  resetTorpedoAim();
  effects.reset();
  frenzyEffect.reset();
  $("ink-overlay").style.opacity = "0";
  $("lure-flash").style.opacity = "0";
  $("damage").style.opacity = "0";
  $("target").hidden = true;
  $("notification").hidden = true;
  resetInput();
  $("overlay").hidden = true;
  $("pause").hidden = false;
  $("pause").textContent = t("返回结算");
  lastTime = performance.now();
  canvas.focus({ preventScroll: true });
}
/** 结束本局并恢复同一海域的首页，下一次出发仍沿用首页到追尾的转场。 */
function returnToMenu() {
  if (mode === "menu") return;
  resetExpedition();
  mode = "menu";
  avatar.visible = true;
  $("menu").hidden = false;
  $("menu").inert = false;
  $("hud").hidden = true;
  $("overlay").hidden = true;
  $("pause").hidden = true;
  $("target").hidden = true;
  $("notification").hidden = true;
  $("damage").style.opacity = "0";
  document.body.classList.remove("sonar-active");
  audio.setPaused(true);
  audio.reset?.();
  setLanguageEnabled(true);
  $("start").focus({ preventScroll: true });
  lastTime = performance.now();
}
function resumeGame() {
  if (graphicsRecovery?.pending) return;
  if (mode === "paused") {
    mode = launchTransition ? "launching" : "playing";
    lastTime = performance.now();
    $("overlay").hidden = true;
    $("pause").textContent = t("暂停");
    audio.start();
    audio.setPaused(false);
    canvas.focus({ preventScroll: true });
  } else startGame();
}
function togglePause() {
  ocean.windTrial?.suspend();
  tideUI.hide();
  if (mode === "epilogue") return showOverlay("won");
  if (mode === "playing" || mode === "launching") showOverlay("paused");
  else if (mode === "paused") resumeGame();
}
function queryWorldSegment(a, b, radius = 0) {
  return castIndexedSegment(a, b, {
    staticColliders: ocean.colliders,
    dynamicColliders: [
      ...(ocean.barriers || []),
      ...(ocean.dynamicContacts?.(a, b, { radius }) || []),
      ...surface.colliders,
      ...humans.colliders,
    ],
    radius,
  });
}
function blockedBetween(a, b, radius = 0) {
  return queryWorldSegment(a, b, radius) !== null;
}
function playerFloorHeight(x, z) {
  return bodyTerrainFloor(x, z, {
    heightAt: activeContactSurface(),
    radius: bodyRadius(player.length),
    // HF躯干端点约在±0.5体长，触底另留2%动态余量；实体/捕食长度不变。
    length: (player.length * 0.52) / 0.42,
    // 破损下颌略低于通用体壳，余量随真实体长缩放；不扩大攻击或实体碰撞。
    margin:
      0.4 + (player.characterId === "zombie_shark" ? player.length * 0.008 : 0),
    forward,
  });
}
function resolvePlayerMotion(previous, merge = false) {
  const radius = bodyRadius(player.length);
  const movingWorld = [
      ...(ocean.barriers || []),
      ...surface.colliders,
      ...humans.colliders,
      ...(ocean.rescue?.bodyColliders() || []),
    ],
    movingCreatures = [
      ...encounters.bodyColliders(position, player.length, previous),
      ...(ocean.stalker?.bodyColliders() || []),
      ...nearbyOrdinaryBodies(entities, position, player.length, previous),
    ];
  // 各海域共用静态地形粗筛；船只与人类每次读取当前碰撞体，不能进入静态缓存。
  const result = resolveIndexedMotion(previous, position, {
    staticColliders: ocean.colliders,
    // 滑动和脱困会离开初始线段，前爪须按求解器的新位置重新粗筛。
    dynamicColliders: (start, end, dimensions) => [
      ...movingWorld,
      ...(ocean.dynamicContacts?.(start, end, dimensions) || []),
      ...movingCreatures,
    ],
    radius,
    forward,
    length: player.length,
    floorHeight: playerFloorHeight,
    terrainSlide: expedition.region.id === "amazon" && !surface.airborne,
    bounds: {
      minX: mode === "epilogue" ? -85 : activeWorld().minX + WORLD_EDGE_INSET,
      maxX: mode === "epilogue" ? 85 : activeWorld().maxX - WORLD_EDGE_INSET,
      minZ: mode === "epilogue" ? -540 : activeWorld().minZ + WORLD_EDGE_INSET,
      maxZ: mode === "epilogue" ? -360 : activeWorld().maxZ - WORLD_EDGE_INSET,
      minY: -activeWorld().maxDepth + radius,
      maxY:
        mode === "epilogue"
          ? -2660
          : surface.ceilingHeight
            ? surface.ceilingHeight(player.length, forward)
            : surface.airborne
              ? undefined
              : (surface.waterHeightAt?.(position.x, position.z, elapsed) ??
                  WORLD.surfaceY) -
                player.length * 0.15,
    },
  });
  position.copy(result.position);
  surface.applyCollision(result.contacts, position);
  // 领主拉扯后的第二次约束保留本帧首次碰撞，便于观察与回归验证。
  lastCollision =
    merge && lastCollision
      ? {
          ...result,
          contacts: [...lastCollision.contacts, ...result.contacts],
          blocked: lastCollision.blocked || result.blocked,
          recovered: lastCollision.recovered || result.recovered,
          stuck: lastCollision.stuck || result.stuck,
        }
      : result;
  return result;
}
/** 仆从复用世界粗筛和多球扫掠，独立约束海床、冰顶及动态船体，不穿墙追食。 */
function resolveMinionMotion(previous, desired, heading, length) {
  const r = bodyRadius(length);
  const movingWorld = [
      ...(ocean.barriers || []),
      ...surface.colliders,
      ...humans.colliders,
      ...(ocean.rescue?.bodyColliders() || []),
    ],
    movingCreatures = [
      ...encounters.bodyColliders(desired, length, previous),
      ...(ocean.stalker?.bodyColliders() || []),
    ];
  // 地表支撑另行采样；露天水面的上界仍须保留倾斜身体的净空。
  const clearance =
    r + Math.abs(heading.y) * Math.max(0, length * 0.42 - r) + 0.4;
  return resolveIndexedMotion(previous, desired, {
    staticColliders: ocean.colliders,
    dynamicColliders: (start, end, dimensions) => [
      ...movingWorld,
      ...(ocean.dynamicContacts?.(start, end, dimensions) || []),
      ...movingCreatures,
    ],
    radius: r,
    forward: heading,
    length,
    floorHeight: (x, z) =>
      bodyTerrainFloor(x, z, {
        heightAt: activeContactSurface(),
        radius: r,
        length: (length * 0.52) / 0.42,
        margin: 0.4 + length * 0.008,
        forward: heading,
      }),
    bounds: {
      minX: activeWorld().minX + WORLD_EDGE_INSET,
      maxX: activeWorld().maxX - WORLD_EDGE_INSET,
      minZ: activeWorld().minZ + WORLD_EDGE_INSET,
      maxZ: activeWorld().maxZ - WORLD_EDGE_INSET,
      minY: -activeWorld().maxDepth + r,
      maxY:
        surface.ceilingHeight?.(length, heading) ?? WORLD.surfaceY - clearance,
    },
  });
}
function pushFromRocks(point, radius) {
  if (ocean.obstacles.length)
    pushFromStaticSpheres(point, radius, ocean.obstacles);
}
// 判定遵循可见角色的转向，避免乌贼快速转向时逻辑朝向领先模型。
function capturePoint(out, index = 0) {
  return out
    .set(0, 0, player.length * preyCaptureOffsets(player.characterId)[index])
    .applyQuaternion(avatar.quaternion)
    .add(position);
}
function recordCaptureStart() {
  capturePoint(captureStart);
  if (player.characterId === "squid") capturePoint(captureFrontStart, 1);
}
function feedingMouth(out) {
  return avatar.userData.getFeedingMouth?.(out) ?? capturePoint(out);
}
const seedMouth = new THREE.Vector3(),
  seedArm = new THREE.Vector3();
const playerMovementStart = new THREE.Vector3();
const playerMovementFacing = new THREE.Vector3();
const playerLordAttackForward = new THREE.Vector3();
const previousPredatorFacing = new THREE.Vector3();
let playerBoosting = false;
const predatorFacing = new THREE.Vector3();
const playerFacing = new THREE.Vector3();
function updatePlayer(dt, roundDt) {
  playerMovementStart.copy(position);
  playerMovementFacing.set(0, 0, -1).applyQuaternion(avatar.quaternion);
  recordCaptureStart();
  const inputX =
    pointer.x + (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
  const inputY =
    (-pointer.y + (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0)) *
    (invertVertical ? -1 : 1);
  const wasAirborne = surface.airborne;
  const jet =
    player.characterId === "squid" &&
    inkStatus(inkAbility, player.elapsed).jet &&
    !wasAirborne;
  const wasBoosting = playerBoosting;
  const boosting = tickVitals(player, dt, {
    boosting: !wasAirborne && !jet && (keys.has("Space") || touchBoost),
    roundDt,
    depth: -position.y,
    hungerProfile: expedition.region.hungerProfile,
  }).boosting;
  playerBoosting = boosting || jet;
  if (boosting && !wasBoosting && !wasAirborne)
    audio.sprint?.(player.characterId);
  audio.setSprintLoop?.(boosting && !wasAirborne, player.characterId);
  const movement = characterMovement(player.characterId, boosting || jet);
  if (wasAirborne || jet) groundRecovering = iceRecovering = false;
  if (!jet) {
    if (iceRecovering && surface.mode === "ice") {
      const recovered = stepIceSteering(
        { yaw, pitch },
        { x: inputX, y: inputY },
        movement,
        dt,
      );
      ({ yaw, pitch } = recovered);
      iceRecovering = recovered.recovering;
    } else if (groundRecovering) {
      const recovered = stepGroundSteering(
        { yaw, pitch },
        { x: inputX, y: inputY },
        movement,
        dt,
      );
      ({ yaw, pitch } = recovered);
      groundRecovering = recovered.recovering;
    } else if (surface.mode === "aether") {
      ({ yaw, pitch } = stepPenglaiFlightSteering(
        { yaw, pitch },
        { x: inputX, y: inputY },
        movement,
        dt,
        {
          inAir: position.y > WORLD.surfaceY,
          boosting,
          previousMotion: waterMotion,
        },
      ));
    } else if (surface.mode === "ice") {
      ({ yaw, pitch } = stepSteering(
        { yaw, pitch },
        { x: inputX, y: inputY },
        movement,
        dt,
      ));
    } else {
      ({ yaw, pitch } = stepSurfaceSteering(
        { yaw, pitch },
        { x: inputX, y: inputY },
        movement,
        dt,
        {
          positionY: position.y,
          length: player.length,
          surfaceY:
            surface.waterHeightAt?.(position.x, position.z, elapsed) ??
            WORLD.surfaceY,
          airborne: wasAirborne,
          reentering: waterMotion?.reentering ?? false,
          boosting,
          divingRequired: surface.divingRequired,
        },
      ));
    }
    forward.set(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  } else forward.copy(jetDirection);
  if (player.timedOut) return;
  surface.updateColliders(elapsed, position);
  const targetSpeed = wasAirborne
    ? speed
    : jet
      ? 72
      : boosting
        ? movement.sprintSpeed
        : keys.has("KeyK") || touchSlow
          ? PLAYER_MOVEMENT.slowSpeed
          : PLAYER_MOVEMENT.cruiseSpeed;
  speed = THREE.MathUtils.damp(speed, targetSpeed, jet ? 18 : 3, dt);
  const previousPosition = position.clone();
  // 离水后由弹道积分负责全部位移，空格不再产生额外向上推力。
  if (!wasAirborne) {
    let travel = speed * dt;
    const escape = ocean.titanQuest?.state;
    if (escape?.escaping && !jet && !keys.has("KeyK") && !touchSlow) {
      const strength = ocean.escapeCurrent(previousPosition, forward);
      travel += titanCurrentTravel(strength, speed, dt, roundDt);
    }
    position.addScaledVector(forward, travel);
  }
  const localWind =
    !wasAirborne && !jet ? ocean.windTrial?.current(previousPosition) : null;
  if (localWind) position.addScaledVector(localWind, dt);
  const current = ocean.currents?.step(dt, {
    position: previousPosition,
    forward,
    enabled:
      mode === "playing" &&
      !wasAirborne &&
      !jet &&
      !(localWind?.lengthSq() > 0),
  });
  if (current && !wasAirborne && !jet)
    position.addScaledVector(current.velocity, dt);
  if (current?.announced && !activeBoss)
    notify("洋流正在形成 · 雷达箭头标出航路与流向", 5);
  if (current?.entered)
    notify(
      current.against
        ? "逆流受阻 · 侧游或下潜离开洋流"
        : "进入洋流 · 水纹指向下游，侧游或下潜可离开",
      4,
    );
  waterMotion = surface.move(dt, {
    position,
    previousPosition,
    forward,
    speed,
    boosting,
    slowing: targetSpeed === PLAYER_MOVEMENT.slowSpeed,
    yaw,
    length: player.length,
    now: elapsed,
  });
  const windLaunch = ocean.weather?.onMovement(
    player,
    previousPosition,
    position,
    forward,
    { now: elapsed, dt, airborne: surface.airborne },
  );
  if (windLaunch) surface.launchImpulse(windLaunch, position, player.length);
  const visualPitch = waterMotion?.posePitch ?? pitch;
  const visualYaw = waterMotion?.poseYaw ?? yaw;
  rotation.set(
    visualPitch,
    visualYaw,
    -Clamp(inputX, -1, 1) * (wasAirborne ? 0.09 : 0.24),
  );
  if (ocean.weather?.lifted) rotation.z += Math.sin(elapsed * 8) * 0.5;
  avatar.quaternion.slerp(
    new THREE.Quaternion().setFromEuler(rotation),
    1 - Math.exp(-8 * dt),
  );
  if (surface.airborne)
    forward
      .set(0, 0, -1)
      .applyEuler(new THREE.Euler(visualPitch, visualYaw, 0, "YXZ"));
  humans.onMovement(player, previousPosition, position, forward, {
    speed,
    now: player.elapsed,
  });
  surface.onMovement(player, previousPosition, position, forward, {
    speed,
    now: elapsed,
  });
  const desiredY = position.y;
  const movementCollision = resolvePlayerMotion(previousPosition);
  currentTravelSpeed = dt > 0 ? position.distanceTo(previousPosition) / dt : 0;
  if (movementCollision.blocked && current?.speed > 0) ocean.currents.blocked();
  if (mode !== "epilogue") {
    const jet = ocean.deepVents?.onMovement(
      previousPosition,
      position,
      elapsed,
    );
    for (const event of [
      ...(ocean.deepHazards?.onMovement(previousPosition, position, elapsed, {
        dt,
        length: player.length,
        blocked: blockedBetween,
      }) || []),
      ...(ocean.skyHazards?.onMovement(previousPosition, position, elapsed, {
        dt,
        length: player.length,
        blocked: blockedBetween,
      }) || []),
    ]) {
      if (event.warning) notify(event.warning, 3);
      if (event.damage && takeDamage(player, event.damage)) {
        audio.hit();
        hitFlash = 0.65;
        effects.hurt(position, player.length);
        notify(event.message, 2.5);
      }
    }
    if (jet?.warning) notify("热流即将喷发 · 绕开橙色喷口", 3);
    if (jet?.damage && takeDamage(player, jet.damage)) {
      audio.hit();
      hitFlash = 0.65;
      effects.hurt(position, player.length);
      notify("灼热喷流 · 横向游出热流", 2.5);
    }
  }

  if (
    needsGroundRecovery(pitch, {
      desiredY,
      position,
      floorY: playerFloorHeight(position.x, position.z),
      contacts: movementCollision.contacts,
      airborne: surface.airborne,
      jet,
    })
  )
    groundRecovering = true;
  if (
    surface.mode === "ice" &&
    needsIceRecovery(pitch, {
      desiredY,
      position,
      ceilingY: surface.ceilingHeight(player.length, forward),
      contacts: movementCollision.contacts,
      jet,
    })
  )
    iceRecovering = true;
  humans.defense.recordMovement(previousPosition, position);
  avatar.position.copy(position);
  avatar.scale.setScalar(player.length);
  avatar.userData.animate?.(elapsed, jet ? 2.8 : boosting ? 2.2 : 0.9, {
    dt,
    speed,
    boosting,
    jet,
    turn: Clamp(inputX, -1, 1),
    pitchInput: Clamp(inputY, -1, 1),
    airborne: surface.airborne,
  });
  avatar.visible = true;
  avatar.position.y +=
    player.invulnerable > 0 ? Math.sin(elapsed * 35) * 0.05 : 0;
  playerLight.position.copy(position).add(new THREE.Vector3(0, 4, -3));
  movementFeedback = movementHudState({
    mode,
    boosting,
    requested: keys.has("Space") || touchBoost,
    exhausted: player.exhausted,
    jet,
    airborne: surface.airborne,
    surfaceMode: surface.mode,
    positionY: position.y,
    surfaceY: WORLD.surfaceY,
    flightMode: waterMotion?.flightMode,
    slow: targetSpeed === 5,
    current,
  });
  movementLabel = movementFeedback.label;
  $("movement-mode").textContent = t(movementLabel);
  renderMovementHud(movementFeedback, movementHudElements);
  if ((boosting || jet) && Math.random() < 0.6) burst(position, 1);
  // 饥饿先由规则模块处理，熔岩只在贴近深海海底时灼伤。
  if (
    expedition.region.seabedHeat &&
    position.z < -680 &&
    position.y < activeSeabedHeight(position.x, position.z) + 4.5 &&
    takeDamage(player, 12)
  ) {
    hitFlash = 0.55;
    effects.hurt(position, player.length);
    notify("热液灼伤 · 离开海床", 2);
    audio.hit();
  }
}
function burst(point, count = 8) {
  for (let i = 0; i < count; i++) {
    if (bursts.length > 90) break;
    const mesh = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
    mesh.position.copy(point);
    scene.add(mesh);
    bursts.push({
      mesh,
      life: random(0.5, 1.5),
      velocity: new THREE.Vector3(random(-2, 2), random(1, 3), random(-2, 2)),
    });
  }
}
function eatEntity(entity, mouth, previousPrey = entity.mesh.position, dt = 0) {
  const { species, mesh } = entity;
  // 育幼区小鱼适度放宽接触范围，让幼年玩家穿过鱼群即可连贯进食。
  const learning =
    player.length < 4.5 && species.length < 1 && isNursery(position);
  const activeFrenzy =
    player.buffs.frenzy > 0 &&
    !surface.airborne &&
    (surface.mode === "aether" ||
      (mouth.y < WORLD.surfaceY && mesh.position.y < WORLD.surfaceY));
  const biteRange = preyCaptureRadius(
    player.length,
    species.length,
    learning,
    activeFrenzy,
  );
  if (entity.hiddenFor > 0 || !canEat(player, species.length)) return false;
  // 狂食吸引包括可食珍兽；神话空域同样需要有限距离与遮挡检查。
  if (activeFrenzy) {
    const distance = mouth.distanceTo(mesh.position);
    const pull = frenzyPullDistance(
      distance,
      biteRange,
      player.length,
      dt,
      speed,
    );
    if (pull > 0 && !blockedBetween(mouth, mesh.position))
      mesh.position.lerp(mouth, pull / distance);
  }
  const intake = resolvePreyCaptureContact(
    player.characterId === "squid" ? squidCaptureAnchors : captureAnchors,
    previousPrey,
    mesh.position,
    biteRange,
    captureOptions,
  );
  if (intake === null) return false;
  const feedingSound = preyFeedingSound(player, species);
  if (!consumePrey(player, species)) return false;
  audio.eatFish(species.length, feedingSound);
  avatar.userData.triggerFeed?.();
  effects.bite(captureContact, forward, player.length);
  if (isRegionalRare(species)) effects.rareBlessing(preyContact, player.length);
  entity.hiddenFor = preyRespawnDelay(species);
  feeding.start(
    mesh,
    species.length,
    intake === 1
      ? { carryFrame: avatar, blockedBetween }
      : player.characterId !== "squid"
        ? { swallowFrame: avatar, blockedBetween }
        : undefined,
  );
  resetTorpedoTarget(entity);
  entity.chase = 0;
  resetFlyingFishFlight(entity);
  notify(
    isRegionalRare(species)
      ? "珍兽恩赐 · 三项补满，上限150（本局）"
      : message`捕食 ${species.label} · ${player.lastMeal.recoveryAdded ? message`恢复加速 · ` : ""}体长 ${player.length.toFixed(1)} m`,
    isRegionalRare(species) ? 4 : 1.7,
  );
  return true;
}
function updateSchools() {
  for (const school of schools) {
    // 基础鱼群与缓游礁鱼常驻育幼浅滩，出海后再返航也有稳定补给。
    if (
      school.habitat.cityResident ||
      school.habitat.fixedHabitat ||
      school.habitat.nurseryResident
    )
      continue;
    if (player.elapsed < school.nextMigration) continue;
    school.nextMigration = player.elapsed + random(22, 38);
    if (
      school.center.distanceTo(position) <
        speciesVisibilityDistance(school.species, highQuality) + 18 ||
      !sharesHabitat(
        school.habitat,
        position,
        school.habitat === school.species ? 12 : 0,
      ) ||
      school.members.some((entity) => entity.hiddenFor > 0)
    )
      continue;
    const next = habitatPosition(school.habitat, {
      heightAt: activeSeabedHeight,
      colliders: ocean.colliders,
      playerPosition: position,
      forward,
      near: true,
      highQuality,
      padding: 5,
    });
    if (!next) continue;
    const occupied = occupiedPopulationPositions(school.species, -1, school);
    const placements = school.members.map((entity) => {
      const point = habitatPosition(school.habitat, {
        heightAt: activeSeabedHeight,
        colliders: ocean.colliders,
        anchor: next.clone().add(entity.slot),
        occupied,
      });
      if (point) occupied.push(point);
      return point;
    });
    if (placements.some((point) => !point)) continue;
    school.center.copy(next);
    school.members.forEach((entity, index) => {
      entity.mesh.position.copy(placements[index]);
      entity.slot.copy(placements[index]).sub(next);
      entity.velocity.set(0, 0, 0);
    });
  }
}
// 共享查询上下文，避免为无变身能力的整片种群每帧分配回调与对象。
const mythicMovementContext = {
  blocked: (a, b, radius) => queryWorldSegment(a, b, radius) !== null,
  heightAt: activeSeabedHeight,
  flash: (...args) => effects.flash(...args),
};
const hunterPlayerVelocity = new THREE.Vector3();
function updateEntities(dt) {
  updateSchools();
  // 只取本帧真实移动，墙体阻挡时不能把名义游速当成前进；不包含随后咬击的击退。
  hunterPlayerVelocity
    .copy(position)
    .sub(playerMovementStart)
    .divideScalar(Math.max(dt, 0.001));
  hunterPlayerVelocity.clampLength(0, 60);
  const flyingFishThreat = {
    position,
    length: player.length,
    velocity: hunterPlayerVelocity,
  };
  const lagoon = expedition.region.id === "hawaii" && isNursery(position);
  const flyingFishContext = {
    allowLaunch: !lagoon || player.eaten > 0,
    surfaceMode: expedition.region.surfaceMode ?? surface.mode ?? "open",
    waterHeightAt: (x, z, time) =>
      surface.waterHeightAt?.(x, z, elapsed + time - player.elapsed) ??
      WORLD.surfaceY,
    heightAt: activeSeabedHeight,
    bounds: activeWorld(),
    castWorld: queryWorldSegment,
  };
  const hasRocks = ocean.obstacles.length > 0;
  aerialSpacing.rebuild(entities);
  swimmingSpacing.rebuild(entities);
  threat = null;
  let bestThreat = Infinity;
  const mouth = capturePoint(entityMouth);
  if (player.characterId === "squid") capturePoint(entityFrontIntake, 1);
  for (const entity of entities) {
    ocean.rescue?.beginEntityMotion(entity);
    previousPreyPosition.copy(entity.mesh.position);
    if (entity.mesh.userData.getPredatorForward)
      entity.mesh.userData.getPredatorForward(previousPredatorFacing);
    else
      previousPredatorFacing
        .set(0, 0, -1)
        .applyQuaternion(entity.mesh.quaternion);
    if (entity.hiddenFor > 0 && entity.hiddenFor <= dt)
      restoreMythicForm(entity);
    const { species, mesh } = entity;
    entity.cooldown = Math.max(0, entity.cooldown - dt);
    if (entity.telegraph) entity.telegraph.visible = false;
    if (entity.hiddenFor > 0) {
      if (ocean.lairPursuer?.matches(species, entity.populationIndex))
        ocean.lairPursuer.suspend();
      mesh.userData.electricCharge?.setPhase("idle");
      if (!feeding.has(mesh) && !minion.feeding.has(mesh)) mesh.visible = false;
      entity.hiddenFor -= dt;
      if (entity.hiddenFor <= 0) {
        const replacementAnchor = entity.school
          ? species.flying &&
            species.formation &&
            entity.school.habitat.depthMin < 0
            ? aerialFormationPose(
                entity.school,
                entity.slot,
                elapsed,
                entityTarget,
                aerialTangent,
              )
            : entityTarget.copy(entity.school.center).add(entity.slot)
          : null;
        const replacement = entity.school
          ? spawnPosition(
              entity.school.habitat,
              false,
              replacementAnchor,
              entity.populationIndex,
              { allowFailure: species.populationSpacing > 0 },
            )
          : spawnPosition(species, true, null, entity.populationIndex, {
              allowFailure: species.populationSpacing > 0,
            });
        if (!replacement) {
          // 栖地暂时被占满就等待，不强行叠放，也不让一次补充失败中断游戏。
          entity.hiddenFor = 0.25;
          continue;
        }
        mesh.position.copy(replacement);
        resetTorpedoTarget(entity);
        resetFlyingFishFlight(entity);
        mesh.visible = true;
        entity.hunter = createHunterState(species, entity.seed + elapsed);
        entity.swimAvoidUntil = 0;
        entity.groundState = null;
        resetGroundNavigation(entity);
      }
      continue;
    }
    // 表层生态先给一次观察方向；不强制抬镜头，也不改变游泳控制。
    if (
      surfaceWildlifeHintUntil === 0 &&
      species.surfaceGlider &&
      isNursery(position) &&
      mesh.position.distanceTo(position) < 32
    ) {
      // 夏威夷的观察提示只响应主动抬头，留出成长目标和捕食通知的位置。
      if (!lagoon) surfaceWildlifeHintUntil = elapsed + 8;
      else if (
        player.eaten > 0 &&
        forward.y > 0.18 &&
        elapsed >= notificationUntil
      ) {
        notify("表层有飞鱼群 · 向上游近，观察破水滑翔", 3);
        surfaceWildlifeHintUntil = -1;
      }
    }
    if (
      stepFlyingFish(
        entity,
        dt,
        player.elapsed,
        flyingFishThreat,
        flyingFishContext,
      )
    ) {
      const event = takeFlyingFishEvent(entity);
      if (event)
        surface.creatureSplash?.(
          event.position,
          species.length,
          event.kind === "reentry",
        );
      mesh.visible = mesh.position.distanceTo(position) < 180;
      updateCreatureAttitude(mesh.quaternion, entity.velocity, dt, 1.4, 8);
      mesh.userData.animate?.(elapsed + entity.seed, 1.4);
      eatEntity(entity, mouth, previousPreyPosition, dt);
      continue;
    }
    if (entity.disorientedUntil > player.elapsed) {
      if (ocean.lairPursuer?.matches(species, entity.populationIndex))
        ocean.lairPursuer.suspend();
      mesh.visible = mesh.position.distanceTo(position) < 180;
      mesh.userData.animate?.(elapsed + entity.seed, 0.05);
      if (entity.telegraph) entity.telegraph.visible = false;
      eatEntity(entity, mouth, previousPreyPosition, dt);
      continue;
    }
    entity.mesh.userData.disoriented = false;
    if (
      entity.transformation &&
      stepMythicTransformation(entity, dt, position, mythicMovementContext)
    ) {
      mesh.visible =
        mesh.position.distanceTo(position) <
        speciesVisibilityDistance(species, highQuality);
      mesh.userData.animate?.(elapsed + entity.seed, 1.4);
      eatEntity(entity, mouth, previousPreyPosition, dt);
      continue;
    }
    const rescueIntent = ocean.rescue?.intent(entity);
    const escortTarget = ocean.rescue?.selected.has(entity)
      ? ocean.rescue.escort
      : null;
    const quarry = rescueIntent?.target || escortTarget?.position || position;
    const distance = mesh.position.distanceTo(quarry),
      edible = canEat(player, species.length);
    mesh.visible =
      mesh.position.distanceTo(position) <
      speciesVisibilityDistance(species, highQuality);
    const ordinaryHuntAllowed = canPredatorHunt(
      species,
      entity.populationIndex,
      mesh.position,
      quarry,
    );
    const lairIntent = ocean.lairPursuer?.step(dt, {
      species,
      populationIndex: entity.populationIndex,
      position: mesh.position,
      player: position,
      visible:
        ocean.lairPursuer.matches(species, entity.populationIndex) &&
        distance < 210 &&
        !blockedBetween(mesh.position, position),
      eligible:
        ordinaryHuntAllowed &&
        canPredatorRetaliate(
          player.length,
          species.length,
          species.threatCeilingLength,
        ),
      playerAlive: !player.dead && !player.won,
      awake: !!ocean.titanQuest?.state.relicHeld,
      secured: !!ocean.titanQuest?.state.secured,
      entombed: !!ocean.titanQuest?.state.entombed,
    });
    const allowedHunt =
      ordinaryHuntAllowed && (!lairIntent || lairIntent.hunting);
    const predator =
      species.predator &&
      (escortTarget ||
        canPredatorRetaliate(
          player.length,
          species.length,
          species.threatCeilingLength,
        )) &&
      allowedHunt;
    if (!predator) entity.chase = 0;
    const nurseryResident =
      entity.school?.habitat.nurseryResident ?? species.nurseryResident;
    const learning =
      player.length < 4.5 && species.length < 1 && isNursery(position);
    const territory = predatorTerritory(species, entity.populationIndex);
    // 视线只服务猎手交互；小鱼捕食在eatEntity中独立检查，避免新增鱼群重复射线开销。
    const shockContact =
      entity.hunter.type === "shock"
        ? queryRiverShock(entity, {
            player,
            position,
            forward,
            blocked: blockedBetween,
            out: (entity.riverShockContact ??= {}),
          })
        : null;
    const defensiveShock = !!shockContact?.withinTrigger;
    const sight =
      defensiveShock ||
      (allowedHunt &&
        ((predator &&
          (entity.chase > 0 ||
            distance <
              Math.max(
                escortTarget ? rescueIntent?.range || 180 : 52,
                species.length * 3,
                species.length * 0.43 + player.length * 0.2,
              ))) ||
          (species.kind === "octopus" && edible && distance < 26)) &&
        !blockedBetween(mesh.position, quarry));
    // 章鱼即使可被当前角色捕食，也会在近距威胁下防御喷墨。
    const defensiveInk =
      species.kind === "octopus" &&
      edible &&
      allowedHunt &&
      sight &&
      distance < 26;
    let moveSpeed = species.speed || 5;
    const direction = entityDirection.set(0, 0, 0);
    if (
      predator &&
      -quarry.y >= species.depthMin - 20 &&
      distance <
        Math.max(
          escortTarget ? rescueIntent?.range || 180 : 52,
          species.length * 3,
        ) &&
      sight
    )
      entity.chase = 4;
    else entity.chase = Math.max(0, entity.chase - dt);
    if (lairIntent)
      entity.chase = lairIntent.hunting ? Math.max(entity.chase, 0.25) : 0;
    const tailEligible =
      !escortTarget &&
      predator &&
      entity.chase > 0 &&
      !species.groundbound &&
      !species.benthic &&
      !species.flying &&
      mesh.userData.ordinaryBody &&
      !player.dead &&
      !player.won;
    if (!tailEligible) entity.hunter.tailFollow = null;
    if (
      predator &&
      entity.chase > 0 &&
      distance <
        (escortTarget ? rescueIntent?.range || 240 : 115 + species.length)
    ) {
      direction.copy(quarry);
      // 近似体型的猎手迂回侧后方；技能爆发仍保留既有锁向前摇与可躲避速度。
      if (!escortTarget && edible && distance < 80) {
        playerFacing.set(0, 0, -1).applyQuaternion(avatar.quaternion);
        const flank = entity.seed % 2 < 1 ? -1 : 1;
        aimPredatorFlank(
          direction,
          playerFacing,
          species.length,
          player.length,
          flank,
        );
      }
      direction.sub(mesh.position).normalize();
      moveSpeed =
        species.chaseSpeed || Math.min(25, Math.max(15, species.speed || 16));
      const rank = distance / (species.length * 0.35 + 4);
      if (!escortTarget && rank < bestThreat) {
        bestThreat = rank;
        threat = { entity, distance };
      }
    } else if (
      edible &&
      (distance < (learning ? 3.5 : nurseryResident ? 6 : 12) ||
        defensiveInk) &&
      entity.cooldown <= 0
    ) {
      direction.copy(mesh.position).sub(position).normalize();
      moveSpeed =
        species.escapeSpeed ??
        Math.min(10, moveSpeed + (nurseryResident ? 0.8 : 1.5));
    } else if (entity.school) {
      const target = entityTarget.copy(entity.school.center);
      if (entity.school.leadsToArch) guideLagoonSchool(target, player.elapsed);
      if (
        species.formation &&
        species.flying &&
        entity.school.habitat.depthMin < 0
      ) {
        aerialFormationPose(
          entity.school,
          entity.slot,
          elapsed,
          target,
          aerialTangent,
        );
      } else
        target
          .add(entity.slot)
          .add(
            entityOffset.set(
              Math.sin(elapsed * 0.2 + entity.school.seed) *
                (learning || nurseryResident ? 2.4 : 8),
              Math.sin(elapsed * 0.35 + entity.seed) *
                (learning || nurseryResident ? 0.45 : 1.5),
              Math.cos(elapsed * 0.2 + entity.school.seed) *
                (learning || nurseryResident ? 2.4 : 8),
            ),
          );
      direction.copy(target).sub(mesh.position);
      if (
        species.formation &&
        species.flying &&
        entity.school.habitat.depthMin < 0
      ) {
        const error = direction.length();
        direction
          .multiplyScalar(0.32)
          .addScaledVector(aerialTangent, species.speed * 0.85)
          .normalize();
        moveSpeed =
          species.speed * 0.85 + Math.min(species.speed * 0.25, error * 0.12);
      } else direction.normalize();
      if (
        !(
          species.formation &&
          species.flying &&
          entity.school.habitat.depthMin < 0
        )
      )
        moveSpeed = species.speed * 0.75;
      if (species.formation && !species.flying)
        moveSpeed = Math.min(
          moveSpeed,
          mesh.position.distanceTo(target) * 1.4 + (species.flying ? 1.7 : 0),
        );
    } else {
      entity.heading += Math.sin(elapsed * 0.18 + entity.seed) * dt * 0.17;
      direction.set(
        Math.sin(entity.heading),
        Math.sin(elapsed * 0.32 + entity.seed) * 0.08,
        -Math.cos(entity.heading),
      );
    }
    if (species.elusive) {
      entity.elusiveState ??= {};
      moveSpeed = steerElusiveRare(
        entity.elusiveState,
        dt,
        mesh.position,
        position,
        direction,
        entity.seed,
        species,
      );
    }
    if (learning) moveSpeed = Math.min(moveSpeed, 2.6);
    // 接近领地边缘时提前转回，最终钳制仅防止高速技能跨进安全区。
    if (territory) {
      const margin = 24;
      direction.x +=
        Clamp((territory.minX + margin - mesh.position.x) / margin, 0, 1) * 3;
      direction.x -=
        Clamp((mesh.position.x - territory.maxX + margin) / margin, 0, 1) * 3;
      direction.z +=
        Clamp((territory.minZ + margin - mesh.position.z) / margin, 0, 1) * 3;
      direction.z -=
        Clamp((mesh.position.z - territory.maxZ + margin) / margin, 0, 1) * 3;
    }
    const previousPhase = entity.hunter.phase;
    const hunter = tickHunter(entity.hunter, dt, {
      hunting:
        (predator &&
          entity.chase > 0 &&
          (!rescueIntent || rescueIntent.canAttack)) ||
        defensiveInk ||
        defensiveShock,
      distance: shockContact?.eligible ? shockContact.distance : distance,
      lineOfSight: sight,
      playerAlive: !player.dead && !player.won,
    });
    if (predator && entity.chase > 0) moveSpeed *= hunter.speedMultiplier;
    else if (defensiveInk || defensiveShock)
      moveSpeed =
        hunter.phase === "active"
          ? hunter.ability.activeSpeed
          : moveSpeed * hunter.speedMultiplier;
    if (hunter.phase === "windup" && previousPhase !== "windup") {
      notify(hunter.tell, hunter.phaseDuration + 1);
      audio.hunter?.(species.kind);
      entity.attackHeading = direction.clone();
    }
    if (entity.telegraph && ["windup", "active"].includes(hunter.phase)) {
      entity.telegraph.visible = mesh.visible;
      entity.telegraph.position.copy(mesh.position);
      if (hunter.type === "shock")
        entity.telegraph.rotation.set(-Math.PI / 2, 0, 0);
      else entity.telegraph.lookAt(camera.position);
      const phase = hunter.timer / hunter.phaseDuration;
      entity.telegraph.scale.setScalar(
        hunter.type === "shock"
          ? hunter.effectRadius
          : species.length *
              (hunter.phase === "windup" ? 0.38 + (1 - phase) * 0.2 : 0.38),
      );
      entity.telegraph.material.opacity =
        hunter.phase === "windup" ? 0.35 + phase * 0.55 : 0.2;
    }
    if (hunter.justTriggered) {
      // 电场在移动和真实捕食判定后释放，特效与最终伤害使用同一源点。
      if (hunter.type === "ink") {
        effects.spawnInk(
          mesh.position,
          hunter.effectRadius,
          hunter.effectDuration,
        );
        notify("章鱼喷墨 · 横向游出黑色云团", 2.5);
      } else if (hunter.type === "lure") {
        effects.flash(mesh.position, 0xc4ddff, 10);
        if (distance < hunter.effectRadius && sight)
          lureFlash = hunter.effectDuration;
      } else if (hunter.type === "heavy_bite") {
        entity.cooldown = 0;
        effects.bite(
          mesh.position
            .clone()
            .addScaledVector(direction, species.length * 0.35),
          direction,
          species.length,
        );
      }
    }
    // 白鲨爆发时只缓慢修正方向，预警后的横向闪避确实能够躲开。
    if (
      hunter.type === "burst" &&
      hunter.phase === "active" &&
      entity.attackHeading
    ) {
      entity.attackHeading.lerp(direction, Math.min(1, dt * 0.65)).normalize();
      direction.copy(entity.attackHeading);
      if (Math.random() < dt * 18) burst(mesh.position, 1);
    }
    // 咬中后追尾等待；新一轮特殊攻击仍保留锁向前摇与可躲避轨迹。
    const tailFollowing = tailEligible && tailFollowReady(hunter);
    if (tailFollowing) {
      moveSpeed = steerTailFollow(
        hunter.tailFollow,
        dt,
        {
          predator: mesh.position,
          predatorLength: species.length,
          player: position,
          playerLength: player.length,
          forward: playerFacing
            .set(0, 0, -1)
            .applyQuaternion(avatar.quaternion),
          velocity: hunterPlayerVelocity,
          cooldown: entity.cooldown,
          maxSpeed: moveSpeed,
        },
        direction,
      );
    }
    // 特定巢穴追兵只改变路线意图；咬击/技能锁向/转身/实体接触仍沿用普通链路。
    if (lairIntent?.target && !["windup", "active"].includes(hunter.phase)) {
      direction.copy(lairIntent.target).sub(mesh.position);
      if (direction.lengthSq() > 1e-8) direction.normalize();
      if (lairIntent.hold) moveSpeed = 0;
    }
    if (rescueIntent?.hold) moveSpeed = 0;
    const schoolLayer = entity.school?.habitat;
    const layeredSchool = schoolLayer && schoolLayer !== species;
    const habitat =
      entity.chase > 0 &&
      species.depthMin < 100 &&
      !species.flying &&
      !species.groundbound
        ? { ...species, depthMin: Math.max(5, species.depthMin - 10) }
        : schoolLayer || species;
    const residentDirection = steerResidentHabitat(
      species,
      entity.populationIndex,
      mesh.position,
      direction,
      (predator && entity.chase > 0) || !!lairIntent?.returning,
    );
    direction.set(
      residentDirection.x,
      residentDirection.y,
      residentDirection.z,
    );
    const steered = steerWithinHabitat(
      mesh.position,
      direction,
      habitat,
      activeSeabedHeight,
    );
    direction.set(steered.x, steered.y, steered.z);
    if (entity.chase <= 0) entity.heading = Math.atan2(steered.x, -steered.z);
    // 捕食者会绕行岩柱；视线中断后追击记忆逐渐消失。
    if (hasRocks)
      steerFromStaticSpheres(
        direction,
        mesh.position,
        species.length * 0.25 + 4,
        ocean.obstacles,
      );
    direction.normalize();
    if (species.flying) aerialSpacing.steer(entity, direction);
    if (
      !species.groundbound &&
      !species.benthic &&
      !species.flying &&
      entity.swimAvoidUntil > elapsed
    )
      direction.copy(entity.swimAvoidHeading);
    moveSpeed = swimmingSpacing.steer(entity, direction, moveSpeed);
    previousHabitatPosition.copy(mesh.position);
    if (species.benthic || species.groundbound) direction.y = 0;
    let groundMotion = null;
    if (species.groundbound) {
      entity.groundState ??= {};
      const previousPhase = entity.groundState.phase;
      groundMotion = stepGroundCreature(entity.groundState, dt, {
        hunting: entity.chase > 0,
        distance,
        targetHeight: position.y,
        groundHeight: activeGroundHeight(mesh.position.x, mesh.position.z),
        length: species.length,
      });
      if (
        entity.groundState.retreatRemaining > 0 &&
        entity.groundState.phase === "walk"
      ) {
        const h = entity.groundState.retreatHeading;
        entity.velocity.set(h.x, 0, h.z);
        groundMotion.speed = -0.7;
      } else {
        if (entity.groundState.avoidUntil > elapsed)
          direction.copy(entity.groundState.avoidHeading);
        direction.copy(
          steerGroundTerrain(
            mesh.position,
            direction,
            habitat,
            activeGroundHeight,
            entity.groundState,
            elapsed,
            entity.groundBlocked,
          ),
        );
        stepGroundHeading(entity.velocity, direction, dt, entity.groundState);
      }
      if (groundMotion.warning && previousPhase !== "windup") {
        effects.flash(mesh.position, 0xd9aa65, Math.min(18, species.length));
        if (distance < 100) notify("走兽蓄势跃击 · 上升或侧向避开", 2);
      }
    } else if (species.swimClearance > 0) {
      turnSwimmingBody(entity, direction, dt);
    } else {
      entity.velocity.lerp(
        direction,
        Math.min(1, dt * (species.elusive ? 4 : tailFollowing ? 5 : 2)),
      );
      if (species.elusive) entity.velocity.normalize();
      if (!species.flying && !species.benthic) {
        // 保留普通惯性、稀有追逃与尾随响应；先确定可见朝向，再沿同一
        // 朝向移动胶囊，不能在碰撞接受位置后才把身体转进墙里。
        const speed = entity.velocity.length();
        updateCreatureAttitude(
          mesh.quaternion,
          entity.velocity,
          dt,
          creaturePitchLimit(species, mesh.userData),
        );
        entity.velocity.set(0, 0, -speed).applyQuaternion(mesh.quaternion);
      }
    }
    if (species.benthic) entity.velocity.y = 0;
    mesh.position.addScaledVector(
      entity.velocity,
      moveSpeed * dt * (groundMotion?.speed ?? 1),
    );
    if (layeredSchool) pushFromRocks(mesh.position, species.length * 0.12);
    let floor = swimmingFloorHeight(
      mesh.position.x,
      mesh.position.z,
      species,
      activeSeabedHeight,
      species.benthic
        ? species.floorOffset
        : Math.max(
            species.groundClearance ?? species.length * 0.28 + 2,
            species.length * (species.swimClearance || 0) + 0.15,
          ),
    );
    mesh.position.x = Clamp(
      mesh.position.x,
      activeWorld().minX + 8,
      activeWorld().maxX - 8,
    );
    mesh.position.z = Clamp(
      mesh.position.z,
      activeWorld().minZ + 8,
      activeWorld().maxZ - 8,
    );
    // 深海生物遇到浅坡时退回可容纳的水层，不能被海床一路推到浅滩。
    if (
      (habitat.depthMin >= 100 || layeredSchool) &&
      floor > -habitat.depthMin &&
      !species.groundbound
    ) {
      mesh.position.copy(previousHabitatPosition);
      floor = swimmingFloorHeight(
        mesh.position.x,
        mesh.position.z,
        species,
        activeSeabedHeight,
        species.length * 0.28 + 2,
      );
      entity.heading += Math.PI * 0.6;
      entity.velocity.z = -Math.abs(entity.velocity.z);
    } else {
      mesh.position.y = Clamp(
        mesh.position.y,
        floor,
        species.flying || species.groundbound
          ? (species.worldBounds?.maxAltitude ?? -habitat.depthMin)
          : -Math.max(
              species.kind === "flying_fish" ? 1 : 4,
              species.length * 0.25,
            ),
      );
      if (habitat.depthMin >= 100 || layeredSchool)
        mesh.position.y = Math.min(mesh.position.y, -habitat.depthMin);
    }
    if (entity.chase <= 0 && !species.groundbound) {
      const desired = Clamp(
        mesh.position.y,
        -(habitat.depthMax ?? 270),
        -(habitat.depthMin ?? 5),
      );
      // 固定水层的中型鱼不能被追逐或地形挤回浅滩，普通鱼仍保留平滑回游。
      mesh.position.y = layeredSchool
        ? Math.max(floor, desired)
        : THREE.MathUtils.damp(
            mesh.position.y,
            Math.max(floor, desired),
            1,
            dt,
          );
    }
    if (layeredSchool) {
      // 水层钳制可能将刚推出岩石的鱼再次压入岩面；回退一次，避免反复投影抖动。
      const overlapsRock =
        hasRocks &&
        overlapsStaticSpheres(
          mesh.position,
          species.length * 0.12,
          ocean.obstacles,
          1e-8,
        );
      if (overlapsRock) {
        mesh.position.copy(previousHabitatPosition);
        entity.heading += Math.PI * 0.6;
        entity.velocity.multiplyScalar(-1);
      }
    } else pushFromRocks(mesh.position, species.length * 0.12);
    constrainPredatorTerritory(
      species,
      entity.populationIndex,
      mesh.position,
      entity.velocity,
    );
    if (species.groundbound) {
      const ground = activeSeabedHeight(mesh.position.x, mesh.position.z);
      mesh.position.y =
        ground +
        (species.groundClearance ?? species.length * 0.28 + 2) +
        groundMotion.height;
      resolveGroundTerrain(
        previousHabitatPosition,
        mesh.position,
        entity.velocity,
        habitat,
        activeGroundHeight,
        entity.groundState,
        groundMotion.height,
        entity.groundBlocked,
      );
      entity.mesh.userData.groundPhase = entity.groundState.phase;
    }
    const navigationColliders =
      ocean.navigationColliders || ocean.city?.colliders;
    if (navigationColliders) {
      // 地图按能力提供真实静态导航体；未启用的海域保留原有礁石导航。
      const contact = resolveCreatureMotion(
        previousHabitatPosition,
        mesh.position,
        entity.velocity,
        habitat,
        {
          colliders: navigationColliders,
          dynamicContacts: ocean.dynamicContacts,
          heightAt: species.groundbound
            ? activeGroundHeight
            : activeSeabedHeight,
          territory,
          // 旧胶囊端帽只到0.42L，普通模型鼻尖可达0.5L；补齐纵向包络，
          // 不改变半径、栖息深度、模型尺寸或既有宽体配置。
          bodyLength:
            !species.groundbound &&
            !species.benthic &&
            !species.flying &&
            !(species.swimClearance > 0)
              ? species.length / 0.84
              : species.length,
        },
      );
      if (contact) {
        mesh.position.copy(contact.position);
        if (species.groundbound)
          commitGroundTerrain(
            previousHabitatPosition,
            mesh.position,
            entity.velocity,
            habitat,
            activeGroundHeight,
            entity.groundState,
            groundMotion.height,
            entity.groundBlocked,
          );
        if (contact.blocked) {
          if (
            !species.groundbound &&
            !species.benthic &&
            !species.flying &&
            !(entity.swimAvoidUntil > elapsed)
          ) {
            entity.swimAvoidHeading ??= new THREE.Vector3();
            entity.swimAvoidHeading.copy(contact.direction);
            entity.swimAvoidUntil = elapsed + 0.8;
          }
          if (species.groundbound) {
            // 碰墙后的下一步逐渐绕行，不能覆盖已锁定的跃击朝向使身体瞬间反转。
            entity.groundState.terrainBlocked = true;
            entity.groundState.avoidHeading ??= new THREE.Vector3();
            entity.groundState.avoidHeading.copy(contact.direction);
            entity.groundState.avoidUntil = elapsed + 0.65;
          } else entity.velocity.copy(contact.direction);
          entity.heading = Math.atan2(
            contact.direction.x,
            -contact.direction.z,
          );
        }
      }
    }
    swimmingSpacing.constrain(entity, previousHabitatPosition, mesh.position);
    if (species.swimClearance > 0) {
      entityUnitVelocity.subVectors(mesh.position, previousHabitatPosition);
      if (entityUnitVelocity.lengthSq() > 1e-8) {
        const floorProjectionBoost =
          !species.flying &&
          !species.groundbound &&
          !species.benthic &&
          entityUnitVelocity.lengthSq() > (moveSpeed * dt) ** 2 + 1e-6;
        predatorFacing.set(0, 0, -1).applyQuaternion(mesh.quaternion);
        // Rock resolution may slide backwards/sideways. Wait and turn toward
        // the safe tangent instead of rendering a fish travelling tail-first.
        if (
          floorProjectionBoost ||
          entityUnitVelocity.normalize().dot(predatorFacing) < 0.94
        ) {
          entityUnitVelocity.normalize();
          if (!(entity.swimAvoidUntil > elapsed)) {
            entity.swimAvoidHeading ??= new THREE.Vector3();
            entity.swimAvoidHeading.copy(
              swimmerRecoveryDirection(entity, entityUnitVelocity, steered),
            );
            entity.swimAvoidUntil = elapsed + 0.8;
          }
          mesh.position.copy(previousHabitatPosition);
        }
      }
    }
    if (species.benthic) {
      const floorPoint =
        activeSeabedHeight(mesh.position.x, mesh.position.z) +
        (species.floorOffset ?? 0);
      mesh.position.y = floorPoint;
      if (
        floorPoint > -habitat.depthMin ||
        floorPoint < -habitat.depthMax ||
        blockedBetween(
          previousHabitatPosition,
          mesh.position,
          species.length * 0.15,
        )
      ) {
        mesh.position.copy(previousHabitatPosition);
        entity.heading += Math.PI * 0.6;
        entity.velocity.multiplyScalar(-1);
      }
    }
    if (species.groundbound)
      trackGroundProgress(
        entity.groundState,
        previousHabitatPosition,
        mesh.position,
        dt,
        moveSpeed * dt,
      );
    if (species.groundbound) {
      entity.groundState.safeDirection ??= { x: 0, y: 0, z: -1 };
      entity.groundState.safeDirection.x = entity.velocity.x;
      entity.groundState.safeDirection.z = entity.velocity.z;
      // 视觉朝向与真实平面位移完全一致，不能在锁向跃击中再滞后旋转身体。
      mesh.quaternion.copy(
        uprightHeadingQuaternion(
          entityOrientation,
          entity.velocity,
          mesh.rotation.y,
        ),
      );
    } else if (
      !(species.swimClearance > 0) &&
      (species.benthic || species.flying)
    )
      updateCreatureAttitude(
        mesh.quaternion,
        entity.velocity,
        dt,
        creaturePitchLimit(species, mesh.userData),
      );
    mesh.userData.updateRareShimmer?.(
      elapsed,
      distance,
      reducedMotionQuery.matches,
    );
    if (mesh.visible && !(species.swimClearance > 0)) {
      // 只有章鱼以实际位移判断停留/游进；碰撞减速不能仍使用名义巡游速度。
      const octopusMotion =
        species.kind === "octopus"
          ? (entity.octopusMotion ??= { travelSpeed: 0 })
          : undefined;
      if (octopusMotion)
        octopusMotion.travelSpeed =
          mesh.position.distanceTo(previousPreyPosition) / Math.max(dt, 0.001);
      const camerocerasMotion =
        species.kind === "cameroceras"
          ? (entity.camerocerasMotion ??= { travelSpeed: 0, hunting: false })
          : undefined;
      if (camerocerasMotion) {
        camerocerasMotion.travelSpeed =
          mesh.position.distanceTo(previousPreyPosition) / Math.max(dt, 0.001);
        camerocerasMotion.hunting = predator && entity.chase > 0;
      }
      mesh.userData.setHunterPhase?.(
        hunter.phase,
        hunter.timer,
        hunter.phaseDuration,
        reducedMotionQuery.matches,
      );
      mesh.userData.animate?.(
        elapsed + entity.seed,
        moveSpeed / 6,
        species.groundbound
          ? groundGaitState(
              entity.groundState,
              Math.hypot(
                mesh.position.x - previousHabitatPosition.x,
                mesh.position.z - previousHabitatPosition.z,
              ),
              species.length,
              dt,
            )
          : (camerocerasMotion ?? octopusMotion),
      );
    }
    const ateEntity = eatEntity(entity, mouth, previousPreyPosition, dt);
    if (hunter.type === "shock" && hunter.justTriggered) {
      const captured = ateEntity || feeding.has(mesh) || entity.hiddenFor > 0;
      if (!captured) {
        effects.electricDischarge(mesh.position, hunter.effectRadius);
        audio.bossAbility(species.kind, "lightning", {
          owner: entity,
          distance: mesh.position.distanceTo(position),
          duration: 0.8,
          strength: 0.5,
        });
      }
      if (
        settleRiverShock(entity, {
          player,
          position,
          forward,
          blocked: blockedBetween,
          captured,
          out: (entity.riverShockContact ??= {}),
          damage: (amount) => takeDamage(player, amount),
        })
      ) {
        onCreatureHit(0.5);
        audio.hit();
        notify("电击命中 · 保持距离", 2.5);
      }
    }
    const interceptionNose = rescueIntent
      ? europaEscortRamNose({
          playerPosition: position,
          previousPlayer: playerMovementStart,
          forward,
          previousForward: playerMovementFacing,
          playerLength: player.length,
        })
      : null;
    const intercepted =
      !ateEntity &&
      rescueIntent &&
      interceptionNose &&
      ocean.rescue?.intercept(entity, {
        sprinting: playerBoosting && (keys.has("Space") || touchBoost),
        speed: currentTravelSpeed,
        playerLength: player.length,
        playerPosition: position,
        forward,
        noseStart: interceptionNose.start,
        noseEnd: interceptionNose.end,
        predatorPrevious: previousPreyPosition,
        predatorPosition: mesh.position,
        blocked: blockedBetween,
      });
    const escortContact =
      !intercepted &&
      !ateEntity &&
      escortTarget &&
      predator &&
      sight &&
      entity.cooldown <= 0
        ? ocean.rescue.bite(
            entity,
            {
              previousPredator: previousPreyPosition,
              previousPredatorForward: previousPredatorFacing,
              predator: mesh.position,
              predatorForward: mesh.userData.getPredatorForward
                ? mesh.userData.getPredatorForward(predatorFacing)
                : predatorFacing.set(0, 0, -1).applyQuaternion(mesh.quaternion),
              predatorLength: species.length,
            },
            {
              player: {
                position,
                previous: playerMovementStart,
                forward,
                previousForward: playerMovementFacing,
                length: player.length,
              },
              blocked: blockedBetween,
            },
          )
        : null;
    if (escortContact?.kind === "capsule") entity.cooldown = 2.2;
    if (
      !intercepted &&
      !ateEntity &&
      (!rescueIntent || rescueIntent.canAttack) &&
      escortContact?.kind !== "capsule" &&
      canPredatorRetaliate(
        player.length,
        species.length,
        species.threatCeilingLength,
      ) &&
      predator &&
      sight &&
      entity.cooldown <= 0 &&
      predatorBiteContact({
        previousPredator: previousPreyPosition,
        previousPredatorForward: previousPredatorFacing,
        predator: mesh.position,
        predatorForward: mesh.userData.getPredatorForward
          ? mesh.userData.getPredatorForward(predatorFacing)
          : predatorFacing.set(0, 0, -1).applyQuaternion(mesh.quaternion),
        predatorLength: species.length,
        previousPlayer: playerMovementStart,
        previousPlayerForward: playerMovementFacing,
        player: position,
        playerForward: playerFacing
          .set(0, 0, -1)
          .applyQuaternion(avatar.quaternion),
        playerLength: player.length,
        edible,
      })
    ) {
      if (
        takeDamage(
          player,
          (species.damage || (species.length > 20 ? 48 : 28)) *
            hunter.damageMultiplier,
        )
      ) {
        audio.bitten();
        onCreatureHit(0.85);
        effects.bite(position, direction, species.length);
        burst(position, 8);
        notify(message`${species.label} 咬伤！冲刺脱离攻击范围`, 2);
        position.addScaledVector(direction, 5);
        if (tailEligible)
          beginTailFollow(hunter, moveSpeed * entity.velocity.length());
      }
      entity.cooldown = 2.2;
    }
    if (escortContact) entity.cooldown = 2.2;
    // 咬击先按真实扫掠结算；随后躯干阻挡独立于伤害无敌和攻击冷却。
    if (
      stopOrdinaryAtPlayer(
        entity,
        previousPreyPosition,
        position,
        forward,
        player.length,
      )
    ) {
      const safe = resolveCreatureMotion(
        previousPreyPosition,
        mesh.position,
        !species.groundbound &&
          !species.benthic &&
          !species.flying &&
          !(species.swimClearance > 0)
          ? predatorFacing.set(0, 0, -1).applyQuaternion(mesh.quaternion)
          : entity.velocity,
        habitat,
        {
          colliders: navigationColliders || ocean.colliders,
          dynamicContacts: ocean.dynamicContacts,
          heightAt: activeSeabedHeight,
          territory,
          bodyLength:
            !species.groundbound &&
            !species.benthic &&
            !species.flying &&
            !(species.swimClearance > 0)
              ? species.length / 0.84
              : species.length,
        },
      );
      const w = activeWorld();
      const outside =
        mesh.position.x < w.minX + 8 ||
        mesh.position.x > w.maxX - 8 ||
        mesh.position.z < w.minZ + 8 ||
        mesh.position.z > w.maxZ - 8 ||
        mesh.position.y <
          swimmingFloorHeight(
            mesh.position.x,
            mesh.position.z,
            species,
            activeSeabedHeight,
            species.groundClearance ?? species.length * 0.28 + 2,
          ) ||
        (!species.groundbound &&
          !species.flying &&
          mesh.position.y > -Math.max(4, species.length * 0.25));
      if (safe?.blocked || outside) mesh.position.copy(previousPreyPosition);
      else if (safe) mesh.position.copy(safe.position);
    }
    swimmingSpacing.constrain(entity, previousPreyPosition, mesh.position);
    if (mesh.visible && species.swimClearance > 0) {
      const motion = (entity.swimmingMotion ??= {
        dt: 0,
        travelSpeed: 0,
        cruiseSpeed: species.speed,
      });
      motion.dt = dt;
      motion.travelSpeed =
        mesh.position.distanceTo(previousPreyPosition) / Math.max(dt, 0.001);
      mesh.userData.setHunterPhase?.(
        hunter.phase,
        hunter.timer,
        hunter.phaseDuration,
      );
      mesh.userData.animate?.(elapsed + entity.seed, moveSpeed / 6, motion);
    }
    ocean.rescue?.constrainEntity(entity, previousPreyPosition, (candidate) => {
      const safe = resolveCreatureMotion(
        previousPreyPosition,
        candidate,
        !species.groundbound &&
          !species.benthic &&
          !species.flying &&
          !(species.swimClearance > 0)
          ? predatorFacing.set(0, 0, -1).applyQuaternion(mesh.quaternion)
          : entity.velocity,
        habitat,
        {
          colliders: navigationColliders || ocean.colliders,
          dynamicContacts: ocean.dynamicContacts,
          heightAt: activeSeabedHeight,
          territory,
          bodyLength:
            !species.groundbound &&
            !species.benthic &&
            !species.flying &&
            !(species.swimClearance > 0)
              ? species.length / 0.84
              : species.length,
        },
      );
      return (
        safe &&
        !safe.blocked &&
        new THREE.Vector3().copy(safe.position).distanceTo(candidate) < 0.03
      );
    });
    // 只在玩家已进入合法水层时补充附近猎手，远处生成点仍在可见半径之外。
    if (
      !entity.school &&
      !(species.residentRadius > 0) &&
      distance > 260 &&
      sharesHabitat(species, position) &&
      Math.random() < dt * 0.055
    ) {
      const next = habitatPosition(species, {
        heightAt: activeSeabedHeight,
        colliders: ocean.colliders,
        playerPosition: position,
        forward,
        near: true,
        highQuality,
        populationIndex: entity.populationIndex,
      });
      if (next) mesh.position.copy(next);
    }
  }
}
function updatePickups(dt) {
  for (const pickup of pickups) {
    if (pickup.disabled) {
      pickup.mesh.visible = false;
      continue;
    }
    if (pickup.cooldown > 0) {
      pickup.cooldown -= dt;
      pickup.mesh.visible = false;
      if (pickup.cooldown <= 0) pickup.mesh.visible = true;
      continue;
    }
    pickup.mesh.userData.core.rotation.y = elapsed * 0.8;
    const pickupDistance = pickup.mesh.position.distanceTo(position);
    pickup.mesh.visible = pickupDistance < 150;
    pickup.mesh.userData.label.visible = pickupDistance < 75;
    pickup.mesh.position.y =
      pickup.baseY + Math.sin(elapsed * 1.5) * REWARD_BOB_AMPLITUDE;
    if (
      pickup.mesh.position.distanceTo(position) <
      player.length * 0.28 + 1.8
    ) {
      collectPickup(player, pickup.kind);
      pickup.cooldown = 45;
      pickup.mesh.visible = false;
      audio.pickup(pickup.kind);
      notify(
        message`${REWARDS[pickup.kind].symbol} ${REWARDS[pickup.kind].name} · ${REWARDS[pickup.kind].effect}`,
      );
      burst(pickup.mesh.position, 15);
    }
  }
}
const wreckFacing = new THREE.Vector3();
function followCameraPose() {
  const ratio = player.length / 6;
  const aimContext = mechanicalAimContext();
  const airAim = isMechanicalAirAim(aimContext);
  // 幼年镜头按体型拉近；桌面端再轻微缩短距离，触屏维持原有视野。
  const juvenileRatio = Clamp(ratio, 0.4, 1);
  const closeView = THREE.MathUtils.lerp(
    0.88,
    1,
    Clamp((player.length - 3) / 3, 0, 1),
  );
  const offset = new THREE.Vector3(
    0,
    4.8 * juvenileRatio + ratio * 1.4,
    (13 * juvenileRatio + ratio * 4) * closeView,
  ).multiplyScalar(touchPointer.matches ? 1 : 0.9);
  offset.applyEuler(
    new THREE.Euler(
      airAim
        ? mechanicalAimCameraPitch(pitch, offset.y, offset.z)
        : (waterMotion?.posePitch ?? pitch) * 0.35,
      yaw,
      0,
      "YXZ",
    ),
  );
  // 分裂时平滑容纳本尊与真实仆从；竖屏稍微后移，不切换相机或暂停操作。
  const birthFrame = minion?.presentation;
  if (birthFrame)
    offset.multiplyScalar(
      1 + (camera.aspect < 1 ? 0.32 : 0.1) * birthFrame.weight,
    );
  // 巨影从头顶横穿时降低跟随视点，把头部留在抬头显示器下方。
  const visitor = ocean.wreckPass?.focus;
  if (
    visitor?.weight &&
    !reducedMotionQuery.matches &&
    player.characterId !== "mechanical_shark"
  ) {
    const alignment = wreckFacing
      .copy(visitor.position)
      .sub(position)
      .normalize()
      .dot(forward);
    // 浅水时抬高视点，让前景主角与下方的远景巨鱼在画面中错开。
    const rise = ocean.wreckPass.state.shelf
      ? Math.min(
          Math.max(0, -position.y - offset.y - 3),
          5 *
            THREE.MathUtils.smoothstep(
              position.y - visitor.position.y,
              -12,
              34,
            ),
        )
      : -4.5;
    offset.y +=
      rise *
      juvenileRatio *
      visitor.weight *
      THREE.MathUtils.smoothstep(alignment, 0.48, 0.82);
  }
  const desired = position.clone().add(offset);
  desired.y = Math.max(desired.y, floorAt(desired.x, desired.z, 2));
  shortenCamera(desired);
  const target = position
    .clone()
    .addScaledVector(
      airAim ? mechanicalAimDirection(weaponAimDirection, aimContext) : forward,
      9 * juvenileRatio + ratio * 2,
    )
    .add(new THREE.Vector3(0, 1.1, 0));
  if (birthFrame)
    target.lerp(
      position.clone().lerp(birthFrame.position, 0.45),
      birthFrame.weight * 0.65,
    );
  frameBermudaWreckPass(target, desired, ocean.wreckPass?.focus, {
    reducedMotion: reducedMotionQuery.matches,
    aiming: player.characterId === "mechanical_shark",
  });
  return { position: desired, target };
}
function clipCameraToScenery(point) {
  const hit = queryWorldSegment(position, point, 0.6);
  if (hit)
    point
      .copy(hit.point)
      .addScaledVector(new THREE.Vector3().copy(hit.normal), 0.04);
}
function shortenCamera(point) {
  clipCameraToScenery(point);
  point.copy(clipTerrainCamera(position, point, activeContactSurface()));
  if (expedition.region.id === "amazon") {
    const guardian = encounters.bosses.find(
      (entry) =>
        entry.enabled &&
        entry.mesh.visible &&
        !entry.state.defeated &&
        entry.mesh.userData.cameraClearance,
    );
    // 保持玩家的跟随距离，仅在近裁剪面碰到守卫时让镜头越过皮肤。
    const originalHeight = point.y;
    guardian?.mesh.userData.cameraClearance.lift(
      point,
      elapsed,
      Math.max(0.7, camera.near * (1 + camera.aspect)),
    );
    for (const stalker of ocean.stalkers || [])
      liftAmazonStalkerCamera(
        point,
        stalker.mesh,
        elapsed,
        Math.max(0.7, camera.near * (1 + camera.aspect)),
      );
    if (point.y > originalHeight) {
      clipCameraToScenery(point);
      point.copy(clipTerrainCamera(position, point, activeContactSurface()));
    }
  }
}
function updateCamera(dt) {
  // 插值前移除上一帧的表现偏移，避免震颤累积漂移。
  camera.position.sub(titanCameraOffset);
  const desired = followCameraPose();
  const breach =
    expedition.region.id === "bermuda" &&
    surface.airborne &&
    !reducedMotionQuery.matches &&
    player.characterId !== "mechanical_shark";
  if (breach) desired.position.lerp(position, 0.24);
  camera.position.lerp(
    desired.position,
    1 - Math.exp(-(breach ? 5.8 : 3.5) * dt),
  );
  shortenCamera(camera.position);
  lookTarget.lerp(desired.target, 1 - Math.exp(-5 * dt));
  const titanState = ocean.titanQuest?.state;
  // 起身时稍稍打开视野，角色仍由玩家操控，瞄准方向也由玩家决定。
  const awakeningFov =
    titanState?.relicHeld && !titanState.escaped && !reducedMotionQuery.matches
      ? 9 * Math.max(0, 1 - titanState.wakeElapsed / 5)
      : 0;
  const visitor = ocean.wreckPass;
  let viewAngle = breach ? 57 : speed > 18 ? 69 : 60;
  // 让横穿的完整侧影停在角色上方，转身脱离时平滑恢复冲刺视野。
  if (
    !breach &&
    visitor?.state.shelf &&
    visitor.focus.weight &&
    camera.aspect > 1.2 &&
    player.characterId !== "mechanical_shark"
  ) {
    const facing = wreckFacing
      .copy(visitor.focus.position)
      .sub(position)
      .normalize()
      .dot(forward);
    const weight =
      visitor.focus.weight *
      THREE.MathUtils.smoothstep(facing, 0.7, 0.96) *
      (1 - THREE.MathUtils.smoothstep(visitor.state.phase, 0.42, 0.75));
    viewAngle = THREE.MathUtils.lerp(viewAngle, 51, weight);
  }
  camera.fov = THREE.MathUtils.damp(
    camera.fov,
    viewAngle + awakeningFov,
    2.5,
    dt,
  );
  const aimContext = mechanicalAimContext();
  if (isMechanicalAirAim(aimContext)) {
    cameraAimPoint.copy(position);
    avatar.userData.getTorpedoMuzzle?.(cameraAimPoint);
    cameraAimPoint.addScaledVector(
      mechanicalAimDirection(weaponAimDirection, aimContext),
      80,
    );
    // 墙体缩短与插值完成后，保持真实炮口射线在视野内，不裁剪准星位置。
    frameMechanicalAimTarget(lookTarget, {
      cameraPosition: camera.position,
      preferredTarget: lookTarget,
      aimPoint: cameraAimPoint,
      fov: camera.fov,
      aspect: camera.aspect,
    });
  }
  titanCameraBase.copy(camera.position);
  const tremor = titanPickupTremor.step(dt, {
    reducedMotion: reducedMotionQuery.matches,
  });
  titanCameraOffset.set(tremor.x, tremor.y, tremor.z);
  camera.position.add(titanCameraOffset);
  // 震颤沿用跟随相机的真实墙体与地形裁剪。
  shortenCamera(camera.position);
  titanCameraOffset.copy(camera.position).sub(titanCameraBase);
  titanCameraTarget.copy(lookTarget).add(titanCameraOffset);
  camera.lookAt(titanCameraTarget);
  camera.updateProjectionMatrix();
  // HUD在渲染前投影；旋转后的视图逆矩阵不能等到渲染器下一帧才更新。
  camera.updateMatrixWorld();
}
/** 动态海面渲染、雾与后处理共用真实波高，避免波峰处提前切换介质。 */
function cameraAboveWater() {
  return (
    expedition.region.surfaceMode !== "ice" &&
    camera.position.y >
      (["odyssey", "bermuda"].includes(expedition.region.id)
        ? ocean.waterHeightAt(camera.position.x, camera.position.z, elapsed)
        : WORLD.surfaceY)
  );
}

const amazonAtmosphereSample = {};
const titanMoltenHaze = new THREE.Color(0x713a28);
const wreckAtmosphereSample = {};
const shelfWater = new THREE.Color(0x176076);
function atmosphere(dt) {
  const aether = expedition.region.surfaceMode === "aether";
  const odyssey = expedition.region.id === "odyssey";
  const river = expedition.region.surfaceMode === "river";
  const riverOptics = river
    ? sampleAmazonAtmosphere(
        position,
        amazonAtmosphereSample,
        ocean.siltDrift?.densityAt(position),
      )
    : null;
  const depth = -position.y;
  const blend = Clamp((depth - 25) / 350, 0, 1);
  const night = expedition.region.id === "atlantis";
  const storm = expedition.region.id === "bermuda";
  const wreckOptics = storm
    ? sampleBermudaWreckAtmosphere(position, wreckAtmosphereSample)
    : null;
  // 洞中稍清的冷水勾出远处的肩背，墨汁仍能遮蔽视线。
  const titanLair =
    storm && ocean.titan
      ? 1 -
        THREE.MathUtils.smoothstep(
          position.distanceTo(ocean.titan.pose.position),
          175,
          340,
        )
      : 0;
  const trench = expedition.region.id === "mariana";
  const refugeGlow =
    trench && depth > 2500
      ? 1 -
        Clamp(
          Math.hypot(
            position.x - MARIANA_REFUGE.x,
            position.y - MARIANA_REFUGE.y,
            position.z - MARIANA_REFUGE.z,
          ) / 250,
          0,
          1,
        )
      : 0;
  const city = night ? cityLightBlend(position) : 0;
  const color = new THREE.Color(night ? "#103847" : "#155568").lerp(
    new THREE.Color(night ? "#040f1b" : "#030e1c"),
    blend,
  );
  if (night) color.lerp(new THREE.Color("#174652"), city * 0.72);
  const ice = expedition.region.surfaceMode === "ice";
  const aboveWater = cameraAboveWater();
  if (aboveWater) color.set(night ? "#060d20" : "#a0c7d1");
  if (storm)
    color
      .set(aboveWater ? "#596970" : "#23434d")
      .lerp(new THREE.Color("#081a24"), aboveWater ? 0 : blend * 0.75);
  if (storm && !aboveWater && ocean.wreckPass?.state.shelf) {
    color.lerp(
      shelfWater,
      0.52 *
        ocean.wreckPass.state.visibility *
        (1 - THREE.MathUtils.smoothstep(effects.ink, 0, 0.2)),
    );
  }
  if (storm && ocean.weather?.flash)
    color.lerp(
      new THREE.Color("#91afbd"),
      ocean.weather.flash * (aboveWater ? 0.55 : 0.14),
    );
  const lavaDepth =
    storm && !aboveWater && ocean.titanQuest?.hazards?.lava?.flood?.wetArea > 0
      ? ocean.titanQuest.floodDepthAt(camera.position)
      : null;
  const lavaHeat =
    lavaDepth == null ? 0 : THREE.MathUtils.smoothstep(lavaDepth, -12, 2);
  if (lavaHeat > 0) color.lerp(titanMoltenHaze, lavaHeat * 0.58);
  document.body.classList.toggle("above-water", aboveWater);
  scene.background.lerp(color, Math.min(1, dt * (aboveWater ? 10 : 3)));
  scene.fog.color.copy(scene.background);
  scene.fog.density =
    (aboveWater
      ? night
        ? 0.00075
        : 0.0018
      : night
        ? 0.006 + blend * 0.001 - city * 0.0053
        : 0.008 + blend * 0.003) + (aboveWater ? 0 : effects.ink * 0.115);
  if (storm)
    scene.fog.density =
      (aboveWater
        ? 0.0028
        : 0.0065 -
          blend * 0.0023 -
          titanLair * 0.00145 -
          wreckOptics.fogReduction) +
      (aboveWater ? 0 : effects.ink * 0.115) +
      lavaHeat * 0.009;
  if (trench) {
    const deep = Clamp(depth / 2200, 0, 1);
    color
      .set(aboveWater ? "#aac4cb" : "#103845")
      .lerp(new THREE.Color("#0b142c"), aboveWater ? 0 : deep);
    color.lerp(new THREE.Color("#488b94"), refugeGlow * 0.85);
    scene.background.lerp(color, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.density =
      (aboveWater ? 0.0013 : 0.0027 + deep * 0.0005 - refugeGlow * 0.0014) +
      (aboveWater ? 0 : effects.ink * 0.115);
  }
  if (ice) {
    color
      .set("#163442")
      .lerp(new THREE.Color("#111c32"), Clamp(depth / 850, 0, 1));
    scene.background.lerp(color, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.density = 0.0042 + effects.ink * 0.115;
  }
  if (river) {
    color.set(aboveWater ? "#b9cdb6" : riverOptics.fogColor);
    scene.background.lerp(color, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.density =
      (aboveWater ? 0.0018 : riverOptics.fogDensity) +
      (aboveWater ? 0 : effects.ink * 0.115);
  }
  if (odyssey) {
    color
      .set(aboveWater ? "#abc4ce" : "#296875")
      .lerp(new THREE.Color("#101f34"), aboveWater ? 0 : blend * 0.8);
    scene.background.lerp(color, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.density =
      (aboveWater ? 0.0014 : 0.0045 + blend * 0.0012) +
      (aboveWater ? 0 : effects.ink * 0.115);
  }
  if (aether) {
    color.set(aboveWater ? "#b7cac0" : "#477d78");
    scene.background.lerp(color, Math.min(1, dt * 4));
    scene.fog.color.copy(scene.background);
    scene.fog.density =
      (aboveWater ? 0.0007 : 0.005) + (aboveWater ? 0 : effects.ink * 0.115);
  }
  if (!aboveWater && effects.ink > 0.01) {
    scene.fog.color.lerp(new THREE.Color("#111120"), effects.ink);
    scene.background.lerp(new THREE.Color("#111120"), effects.ink);
  }
  ambient.color.set(night ? 0x95c3eb : 0xc5e5ef);
  ambient.groundColor.set(night ? 0x243842 : 0x3d463e);
  if (night && !aboveWater) {
    ambient.color.lerp(new THREE.Color("#f1e3c1"), city * 0.72);
    ambient.groundColor.lerp(new THREE.Color("#718d8b"), city * 0.85);
  }
  ambient.intensity = night
    ? aboveWater
      ? 0.7
      : 1.0 - blend * 0.58 + city * 2.5
    : aboveWater
      ? 1.6
      : 1.35 - blend * 0.48;
  sun.color.set(night ? 0xc0d6ff : 0xfff2d6);
  if (night && !aboveWater)
    sun.color.lerp(new THREE.Color("#ffe2ad"), city * 0.62);
  sun.intensity = night
    ? aboveWater
      ? 1.15
      : 1.25 - blend * 0.9 + city * 1.1
    : aboveWater
      ? 3.0
      : 2.7 - blend * 2.45;
  if (storm) {
    ambient.color.set(0xa1bdc5);
    ambient.groundColor.set(0x334850);
    ambient.intensity = aboveWater
      ? 1.05
      : 1.3 - blend * 0.35 + titanLair * 0.24;
    sun.color.set(0xb8ced7);
    sun.intensity =
      (aboveWater
        ? 1.25
        : 1.5 - blend * 0.9 + titanLair * 0.57 + wreckOptics.sunBoost) +
      (ocean.weather?.flash || 0) * 0.7;
  }
  if (trench && aboveWater) {
    ambient.color.set(0xb6c9d4);
    ambient.intensity = 1.6;
    sun.color.set(0xc5d5e0);
    sun.intensity = 1.3;
  }
  if (trench && !aboveWater) {
    ambient.color.set(0x9cbbd9);
    ambient.groundColor.set(0x394761);
    ambient.intensity = 1.45 - Clamp(depth / 2000, 0, 1) * 0.32;
    ambient.color.lerp(new THREE.Color("#fff2d0"), refugeGlow);
    ambient.groundColor.lerp(new THREE.Color("#829c8c"), refugeGlow);
    ambient.intensity += refugeGlow * 0.97;
    sun.color.set(0xb3cbdc);
    sun.intensity = 0.8 - Clamp(depth / 900, 0, 1) * 0.58;
    sun.color.lerp(new THREE.Color("#ffe6ad"), refugeGlow);
    sun.intensity += refugeGlow * 0.4;
  }
  if (odyssey) {
    ambient.color.set("#b7dce1");
    ambient.groundColor.set("#485f63");
    ambient.intensity = aboveWater ? 1.6 : 1.5 - blend * 0.25;
    sun.color.set("#ffe5bf");
    sun.intensity = aboveWater ? 2.3 : 1.9 - blend * 1.1;
  }
  if (river) {
    ambient.color.set(0xe0dfb9);
    ambient.groundColor.set(0x596444);
    ambient.intensity = aboveWater
      ? 1.75
      : (1.65 - blend * 0.3) * riverOptics.ambientMultiplier;
    sun.color.set(0xffe2a0);
    sun.intensity = aboveWater
      ? 3.3
      : (2.1 - blend * 1.1) * riverOptics.sunMultiplier;
  }
  rim.intensity = night ? 0.55 + city * 0.55 : 0.85 - blend * 0.35;
  if (storm && aboveWater) rim.intensity = 1.2;
  if (storm && !aboveWater) rim.intensity += wreckOptics.rimBoost;
  if (night) sun.position.copy(position).addScaledVector(MOON_DIRECTION, 140);
  else sun.position.set(position.x - 50, position.y + 105, position.z + 50);
  sun.target.position.copy(position);
  sun.castShadow = highQuality && depth < 100;
  playerLight.intensity = 7 + blend * 21;
  // 出水后由风暴天空照亮角色，避免随身灯在海面上留下人造青色光柱。
  if (storm && aboveWater) playerLight.intensity = 0.8;
  if (ice) {
    ambient.color.set(0xa1bdcf);
    ambient.groundColor.set(0x33415a);
    ambient.intensity = 1.65 - blend * 0.28;
    sun.color.set(0x9db5c6);
    sun.intensity = 0.65;
    sun.castShadow = false;
    rim.intensity = 0.65;
    playerLight.intensity = 12;
  }
  if (aether) {
    ambient.color.set(0xd8e3ce);
    ambient.groundColor.set(0x57786b);
    ambient.intensity = aboveWater ? 1.3 : 1.5;
    sun.color.set(0xffe9c0);
    sun.intensity = aboveWater ? 1.85 : 1.6;
    rim.intensity = 0.65;
    playerLight.intensity = 5;
  }
}

function resetTorpedoAim() {
  aimPreview = null;
  $("torpedo-aim").hidden = $("torpedo-aim-point").hidden = true;
  $("reticle").classList.remove(
    "aim-assisted",
    "aim-ineligible",
    "mechanical-sight",
  );
  $("reticle").style.left = $("reticle").style.top = "50%";
}

function updateTorpedoAim() {
  const aiming =
    player.characterId === "mechanical_shark" && mode === "playing";
  const reticle = $("reticle");
  reticle.classList.toggle("mechanical-sight", aiming);
  if (aiming) {
    avatar.userData.getTorpedoMuzzle?.(aimOrigin);
    const direction = mechanicalAimDirection(
      weaponAimDirection,
      mechanicalAimContext(),
    );
    aimPreview = mechanicalUnderwater()
      ? torpedoes.previewAim(aimOrigin, direction, player)
      : null;
    // 准星投影到炮口前方80米处，不把追尾相机的视线当作发射线。
    aimProjection
      .copy(aimOrigin)
      .addScaledVector(direction, 80)
      .project(camera);
    reticle.style.left = (aimProjection.x * 0.5 + 0.5) * innerWidth + "px";
    reticle.style.top = (-aimProjection.y * 0.5 + 0.5) * innerHeight + "px";
  } else {
    aimPreview = null;
    reticle.style.left = reticle.style.top = "50%";
  }
  const aim = aimPreview;
  const aimAlive =
    aim &&
    (aim.impactOnly
      ? aim.entity.alive && aim.entity.mesh.visible
      : aim.boss
        ? aim.entity.enabled && !aim.entity.state.defeated
        : aim.entity.hiddenFor <= 0);
  const aimBossFeedback =
    aimAlive && aim.boss
      ? bossAttackFeedback(aim.entity.state, player, { ranged: true })
      : null;
  const aimDamageReady =
    aim?.eligible && (!aimBossFeedback || aimBossFeedback.canDamage);
  $("reticle").classList.toggle("aim-assisted", Boolean(aimAlive));
  $("reticle").classList.toggle(
    "aim-ineligible",
    Boolean(aimAlive && !aimDamageReady),
  );
  $("torpedo-aim").hidden = !aimAlive;
  $("torpedo-aim-point").hidden = true;
  if (aimAlive) {
    const species = aim.boss ? aim.entity.state.species : aim.entity.species;
    const hits = aim.boss
      ? aim.entity.state.validatedHits
      : aim.entity.torpedoHits || 0;
    const totalHits = aim.boss
      ? bossRequiredHits(species)
      : MECHANICAL_RULES.giantHits;
    const needed =
      aim.boss || species.length >= player.length
        ? Math.max(1, totalHits - hits)
        : 1;
    $("torpedo-aim").querySelector("b").textContent = t(species.label);
    $("torpedo-aim").querySelector("small").textContent = t(
      aim.impactOnly
        ? aim.entity.state.clock < aim.entity.state.immuneUntil
          ? "不死追猎者 · 正在抵抗冲击"
          : "不死追猎者 · 只能暂时击退"
        : aimBossFeedback && !aimDamageReady
          ? aimBossFeedback.title
          : aim.eligible
            ? tr`目标锁定 · 预计${needed}发 · ${Math.round(aim.distance)}m`
            : aim.boss && aim.entity.state.locked
              ? "四象护阵未解 · 先击败四神兽"
              : "领主体型门槛 · 需25米",
    );
    $("torpedo-aim").classList.toggle("ineligible", !aimDamageReady);
    aimProjection
      .copy(
        aim.boss && species.damageTarget === "eye"
          ? aim.point
          : aim.entity.mesh.position,
      )
      .project(camera);
    if (
      aimProjection.z >= -1 &&
      aimProjection.z <= 1 &&
      Math.abs(aimProjection.x) < 0.88 &&
      Math.abs(aimProjection.y) < 0.6
    ) {
      const marker = $("torpedo-aim-point");
      marker.hidden = false;
      marker.classList.toggle("ineligible", !aimDamageReady);
      marker.style.left = (aimProjection.x * 0.5 + 0.5) * innerWidth + "px";
      marker.style.top = (-aimProjection.y * 0.5 + 0.5) * innerHeight + "px";
      const label = $("torpedo-aim"),
        margin = innerWidth <= 600 ? 93 : 138;
      label.style.left =
        Clamp(
          (aimProjection.x * 0.5 + 0.5) * innerWidth,
          margin,
          innerWidth - margin,
        ) + "px";
      label.style.top =
        (-aimProjection.y * 0.5 + 0.5) * innerHeight + 18 + "px";
    } else {
      $("torpedo-aim").hidden = true;
    }
  }
  keepTargetClear($("torpedo-aim-point"));
  if ($("torpedo-aim-point").hidden || effects.ink > 0.35)
    $("torpedo-aim").hidden = true;
  keepTargetClear($("torpedo-aim"));
  // 窄屏上目标在雷达旁边时，保留真实方框，将文字收回准星下方。
  if (
    aimAlive &&
    !$("torpedo-aim-point").hidden &&
    effects.ink <= 0.35 &&
    $("torpedo-aim").hidden
  ) {
    const label = $("torpedo-aim");
    label.hidden = false;
    label.style.left = "50%";
    label.style.top = "calc(50% + 22px)";
    keepTargetClear(label);
  }
}

function updateHud() {
  const passState = ocean.wreckPass?.state;
  $("hud-overview").classList.toggle(
    "wreck-crossing",
    reducedMotionQuery.matches &&
      passState?.stage === "passing" &&
      passState.visibility > 0.1,
  );
  if (mode !== "playing" || player.dead || player.timedOut || player.won) {
    ocean.lightSeal?.hide();
    ocean.muralPath?.hide();
  }
  waterwheelUI.update(
    ocean.waterwheel,
    mode === "playing",
    !player.dead && !player.timedOut && !player.won,
    player.invulnerable <= 0,
  );
  tideUI.update(
    ocean.windTrial,
    mode === "playing" && !player.dead && !player.timedOut && !player.won,
    Boolean(
      activeBoss && ["windup", "attack"].includes(activeBoss.state.phase),
    ),
  );
  const cap = vitalLimit(player) === 150 ? "150" : "100";
  if ($("hud").dataset.vitalCap !== cap) $("hud").dataset.vitalCap = cap;
  for (const key of ["health", "stamina", "hunger"]) {
    $(key + "-value").textContent =
      vitalLimit(player) === 150
        ? `${Math.ceil(player[key])}/150`
        : t(Math.ceil(player[key]));
    $(key + "-value").title =
      `${t("生命、体力与饥饿上限")} ${vitalLimit(player)}`;
    $(key + "-bar").style.width =
      (player[key] / vitalLimit(player)) * 100 + "%";
    $(key + "-bar").parentElement.classList.toggle(
      "low-vital",
      player[key] < 20,
    );
  }
  const remaining = Math.max(0, Math.ceil(ROUND_DURATION - player.elapsed));
  const pressure =
    hungerDrainRate(
      player.length,
      -position.y,
      expedition.region.hungerProfile,
    ) / hungerDrainRate(player.length, 0, expedition.region.hungerProfile);
  $("hunger-pressure").textContent =
    pressure > 1.05 ? tr`深潜 ×${pressure.toFixed(1)}` : "";
  $("round-clock").textContent = t(
    tr`远征 ${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`,
  );
  $("round-clock").classList.toggle("urgent", remaining <= 120);
  const rescueActive =
    expedition.region.id === "europa" &&
    !["idle", "rescued", "failed"].includes(
      ocean.rescue?.status.phase || "idle",
    );
  const zone = regionZone(expedition.region.id, -position.y, position);
  if (zone.name !== lastZone) {
    if (lastZone && !rescueActive && elapsed >= keyNavigationNoticeUntil)
      notify(message`${zone.name}\n${zone.description}`, 4);
    lastZone = zone.name;
  }
  const nursery = isNursery(position);
  if (lastNursery !== null && lastNursery !== nursery) {
    // 铭文路线与入口确认保留阅读时间；真正的攻击、受伤通知仍可正常覆盖。
    if (!rescueActive && elapsed >= keyNavigationNoticeUntil)
      notify(
        nursery
          ? expedition.region.surfaceMode === "ice"
            ? "回到冰穹育幼湾 · 猎手停止追击"
            : expedition.region.id === "penglai"
              ? encounters.bosses.some(
                  (b) =>
                    b.enabled && b.state.pursuitStarted && !b.state.defeated,
                )
                ? "回到莲池 · 御剑真君仍在追击"
                : "回到莲池育幼湾 · 猎手停止追击"
              : expedition.region.id === "amazon"
                ? "回到浮叶育幼湾 · 猎手停止追击"
                : "回到安全浅滩 · 猎手停止追击"
          : expedition.region.surfaceMode === "ice"
            ? "离开冰穹育幼湾 · 沿盐脉寻找大一些的猎物"
            : expedition.region.id === "penglai"
              ? "离开莲池 · 可在低空寻找翼鱼，成长后探索仙山"
              : expedition.region.id === "amazon"
                ? "离开浮叶育幼湾 · 沿沉根寻找大一些的猎物"
                : expedition.region.startLength
                  ? "离开安全浅滩 · 沿岩壁捕捉大鱼，25米后挑战守关领主"
                  : "离开安全浅滩 · 外礁有少量猎手，建议4米后探索",
        4,
      );
  }
  lastNursery = nursery;
  $("hud").dataset.nursery = String(nursery);
  $("zone-name").textContent = t(
    nursery
      ? expedition.region.surfaceMode === "aether"
        ? "莲池育幼湾"
        : expedition.region.surfaceMode === "ice"
          ? "冰穹育幼湾"
          : expedition.region.id === "amazon"
            ? "浮叶育幼湾"
            : "安全浅滩"
      : zone.name,
  );
  $("zone-code").textContent = t(
    nursery
      ? expedition.region.surfaceMode === "ice"
        ? "ICE CRADLE"
        : expedition.region.id === "amazon"
          ? "RIVER NURSERY"
          : "NURSERY LAGOON"
      : zone.code ||
          {
            reef: "SUNLIT REEF",
            twilight: "THE TWILIGHT",
            abyss: "MIDNIGHT ZONE",
            hadal: "VOLCANIC ABYSS",
          }[zone.id] ||
          "INTO THE BLUE",
  );
  document.querySelector(".depth small").textContent = t(
    surface.mode === "aether" && position.y > WORLD.surfaceY
      ? "m / 高度"
      : "m / 深度",
  );
  $("depth").textContent = t(
    Math.max(
      0,
      Math.round(
        (surface.mode === "aether" && position.y > WORLD.surfaceY
          ? position.y - WORLD.surfaceY
          : -position.y) * WORLD.displayDepthScale,
      ),
    ),
  );
  $("length").textContent = t(player.length.toFixed(1));
  $("eaten").textContent = t(tr`已捕食 ${player.eaten}`);
  $("growth").style.width = getProgress(player) + "%";
  $("speed").textContent = t(
    Math.round(ocean.currents?.state.speed > 0 ? currentTravelSpeed : speed),
  );
  document.querySelector(".depth-rail span").textContent = t(
    surface.mode === "aether" && position.y > WORLD.surfaceY ? "高度" : "深度",
  );
  $("depth-dot").style.top =
    Clamp(
      (surface.mode === "aether" && position.y > WORLD.surfaceY
        ? 1 - position.y / activeWorld().maxAltitude
        : -position.y / activeWorld().maxDepth) * 100,
      0,
      100,
    ) + "%";
  $("objective").textContent = t(
    surface.mode === "aether"
      ? player.length < 10
        ? "沿莲池与低空觅食 · 成长后探索仙山"
        : player.length < 25
          ? "寻找山间大食物 · 25米后挑战四象"
          : activeObjectiveHint()
      : expedition.region.id === "amazon" && player.length < 25
        ? player.length < 6
          ? "沿浮叶捕食 · 成长后探索支流"
          : player.length < 16
            ? "狩猎河道猎手 · 沿曲流与回湾补给"
            : "寻找深潭巨兽 · 25米后挑战河道主宰"
        : expedition.region.surfaceMode === "ice" && player.length < 25
          ? player.length < 6
            ? "捕食冰下游体 · 成长后沿盐脉探索"
            : player.length < 16
              ? "寻找更大的外星猎物 · 探索悬生花园"
              : "在热泉附近补给 · 成长至25米挑战外星领主"
          : nursery && player.length < 4
            ? "安心吃鱼群 · 成长至 4 米"
            : nursery && player.length < 6
              ? "已能探索外礁 · 留意单独猎手"
              : player.length < 10
                ? "捕食鱼群，成长至 10 米"
                : player.length < 16
                  ? "狩猎海洋霸主，探索深水区"
                  : player.length < 25
                    ? "挑战远古巨兽，成长至 25 米"
                    : activeObjectiveHint(),
  );
  if (
    objectiveState.regionId === "atlantis" &&
    (objectiveState.clueRead || objectiveState.keyCollected)
  )
    $("objective").textContent = t(activeObjectiveHint());
  if (ocean.progress) {
    const { opened, next, passage } = ocean.progress;
    $("objective").textContent = t(
      passage
        ? tr`穿过${passage.name} · 沿微光继续下潜`
        : player.length < 25
          ? "沿岩壁觅食 · 25米后挑战首位守卫"
          : next
            ? tr`击败守卫 ${opened + 1}/${MARIANA_GATES.length} · ${next.guideToGuardian ? "深水海德拉" : next.name}`
            : "四道关卡已开 · 成长至30米，抵达海沟底部",
    );
  }
  // 观察提示借用现有任务行，持续八秒，不被一次捕食通知立即覆盖。
  if (elapsed < surfaceWildlifeHintUntil && isNursery(position))
    $("objective").textContent = t("表层有飞鱼群 · 向上游近，观察破水滑翔");
  // 取宝后的撤离/封洞不受体长限制，也不能被育幼湾观察提示覆盖。
  const priorityHint = prioritizeTitanEscapeHint(
    ocean.titanQuest?.state,
    $("objective").textContent,
    titanHazardAdvice(ocean.titanQuest),
  );
  if (priorityHint !== $("objective").textContent)
    $("objective").textContent = t(priorityHint);
  if (
    ocean.seedRun?.state &&
    ocean.seedRun.state.phase !== "complete" &&
    (!nursery || ocean.seedRun.state.phase !== "seek")
  )
    $("objective").textContent = t(ocean.seedRun.hint(position));
  amazonSeedHud.update(ocean.seedRun, position, activeWorld());
  const rescue = ocean.rescue;
  const rescueNavigation = rescue?.navigation(position);
  rescueNavigationUI.update(rescueNavigation, {
    position,
    forward,
    world: activeWorld(),
  });
  $("europa-rescue-status").hidden =
    !rescue?.visible ||
    (rescueNavigation?.active &&
      ["departing", "waiting", "evacuating"].includes(rescueNavigation.stage));
  if (rescue?.visible) {
    const state = rescue.state,
      status = rescue.status,
      transportStage = status.transportStage,
      departing = state.phase === "escort" && transportStage === "departing",
      departureProgress = Math.max(
        0,
        Math.min(1, status.departureProgress || 0),
      ),
      stage =
        transportStage === "departing"
          ? "救生舱自动出舱"
          : transportStage === "waiting"
            ? "救生舱等待会合"
            : "固定航线护航";
    $("europa-rescue-label").textContent = t(
      state.phase === "defend"
        ? message`船舱破裂倒计时 ${Math.ceil(state.remaining)}秒`
        : state.phase === "escort"
          ? departing
            ? message`${stage} ${Math.floor(departureProgress * 100)}% · 完整度 ${state.integrity}%`
            : message`${stage} · 完整度 ${state.integrity}%`
          : state.phase === "failed"
            ? "船员营救失败"
            : state.phase === "rescued"
              ? "船员已安全接应"
              : "船员营救",
    );
    $("europa-rescue-meter").style.width =
      (state.phase === "defend"
        ? Math.min(100, (state.remaining / (120 + state.extensions * 10)) * 100)
        : departing
          ? departureProgress * 100
          : state.integrity) + "%";
    $("europa-rescue-status").dataset.phase = state.phase;
    $("europa-rescue-status").dataset.transportStage = transportStage;
    if (state.phase !== "idle")
      $("objective").textContent = t(rescue.hint(player));
  }
  $("notification").style.opacity = elapsed < notificationUntil ? "1" : "0";
  setMarkup(
    $("buffs"),
    Object.entries(player.buffs)
      .filter(([, v]) => v > 0)
      .map(([k, v]) =>
        k === "flow"
          ? tr`<span>${"洋流之息"} ${Math.ceil(v)}s</span>`
          : tr`<span>${"深渊狂食 · 吸食"} ${Math.ceil(v)}s</span>`,
      )
      .join(""),
  );
  const ghostThreat = surface.ghostThreat;
  const submarineThreat = humans.defense.threat;
  const showGhost = ghostThreat && (ghostThreat.charging || !threat);
  $("threat").hidden = !threat && !ghostThreat && !submarineThreat;
  $("threat").classList.toggle("spectral-threat", !!showGhost);
  $("threat").dataset.urgent = String(
    Boolean(
      ghostThreat?.charging ||
        submarineThreat ||
        (threat && ["windup", "active"].includes(threat.entity.hunter.phase)),
    ),
  );
  if (showGhost) {
    $("threat-title").textContent = t("飞翔的荷兰人号");
    $("threat-detail").textContent = t(
      ghostThreat.charging
        ? "五炮齐射即将来袭 · 立即横向避开"
        : "敌舰航域 · 深潜至280米以下脱离锁定",
    );
    $("threat-distance").textContent = t(
      ghostThreat.charging ? "锁定" : "危险",
    );
  } else if (submarineThreat) {
    $("threat-title").textContent = t("潜艇鱼雷反击");
    $("threat-detail").textContent = t(
      submarineThreat.phase === "windup"
        ? "鱼雷正在锁定 · 准备横向闪避"
        : "直航鱼雷来袭 · 转向或借实体掩护",
    );
    $("threat-distance").textContent = t(
      submarineThreat.phase === "windup"
        ? `${submarineThreat.remaining.toFixed(1)}s`
        : `${Math.round(submarineThreat.distance)}m`,
    );
  } else if (threat) {
    const hunter = threat.entity.hunter;
    $("threat-title").textContent = t(
      tr`${threat.entity.species.label} · ${hunter.phase === "windup" ? "技能蓄力" : hunter.phase === "active" ? threat.entity.species.ability || hunter.ability.label : "正在追击"}`,
    );
    $("threat-detail").textContent = t(
      hunter.phase === "windup"
        ? hunter.tell
        : hunter.phase === "recover"
          ? "突袭已结束 · 趁恢复期拉开距离"
          : "保留冲刺，借岩石遮挡与横向变向脱险",
    );
    $("threat-distance").textContent = t(Math.round(threat.distance) + "m");
  }
  let target = null,
    targetScore = Infinity;
  const showTarget =
    markersEnabled &&
    !aimPreview &&
    effects.ink <= 0.35 &&
    !sonar.snapshot.active;
  for (const e of showTarget ? entities : []) {
    if (!e.mesh.visible) continue;
    const d = e.mesh.position.distanceTo(position);
    if (d > 100) continue;
    const p = entityScreenPoint.copy(e.mesh.position).project(camera);
    if (p.z > 1 || Math.abs(p.x) > 0.82 || Math.abs(p.y) > 0.7) continue;
    const score = p.x * p.x + p.y * p.y + d * 0.001;
    if (score < targetScore && !blockedBetween(position, e.mesh.position)) {
      targetScore = score;
      target = { e, p: targetScreenPoint.copy(p), d };
    }
  }
  $("target").hidden = !target;
  $("target").classList.toggle(
    "is-rare",
    !!target && isRegionalRare(target.e.species),
  );
  if (target) {
    const { e, p, d } = target,
      edible = canEat(player, e.species.length),
      retaliates = canSpeciesHarmPlayer(player.length, e.species);
    $("target").style.left = (p.x * 0.5 + 0.5) * innerWidth + "px";
    $("target").style.top = (-p.y * 0.5 + 0.5) * innerHeight - 18 + "px";
    $("target").style.color = isRegionalRare(e.species)
      ? "var(--rare-marker-color)"
      : edible
        ? retaliates
          ? "#f3d36d"
          : "#9ef5d3"
        : e.species.predator
          ? "#ffad8a"
          : "#c1d8dd";
    if (!$("target").firstElementChild)
      $("target").append(document.createElement("span"));
    $("target").firstElementChild.textContent = t(
      tr`${{ shoal: "Ⅰ 浅海鱼群", hunter: "Ⅱ 海洋霸主", ancient: "Ⅲ 远古巨兽", alien: "外星生命", mythic: "神话生灵", rare: "专属珍兽" }[e.species.category] || "海洋生物"} · ${e.species.label} · ${e.species.length}m${e.torpedoHits ? tr` · 爆炸伤害${e.torpedoHits}/${MECHANICAL_RULES.giantHits}` : ""} · ${edible ? (retaliates ? "可捕食 · 会反击" : "可捕食") : e.species.predator ? "危险" : "暂不可吞食"} / ${Math.round(d)}m`,
    );
  }
  $("boss-panel").hidden = !activeBoss;
  if (!activeBoss) bossHudEntry = null;
  if (activeBoss) {
    const { state, tip } = activeBoss;
    if (bossHudEntry !== activeBoss.entry) {
      bossHudEntry = activeBoss.entry;
      bossHudEnteredAt = elapsed;
    }
    const pursuitCount = lordLockFeedback.count;
    $("boss-pursuit-count").hidden = pursuitCount < 2;
    $("boss-pursuit-count").textContent =
      pursuitCount > 1 ? t(message`${pursuitCount}位追击`) : "";
    $("boss-name").textContent = t(state.species.label);
    $("boss-health").style.width = (state.health / state.maxHealth) * 100 + "%";
    $("boss-hp").textContent = t(
      Math.ceil(state.health) + " / " + state.maxHealth,
    );
    const bossTip = state.locked
      ? "四象护阵未解 · 先击败四神兽"
      : activeBoss.entry?.grapple.escapeCost > 0
        ? tip
        : player.length < state.species.minAttackLength
          ? "体型不足 · 借地形与技能间隙撤出领地"
          : tip;
    $("boss-tip").textContent = t(bossTip);
    const danger =
      activeBoss.entry?.grapple.escapeCost > 0 ||
      ["windup", "attack"].includes(state.phase) ||
      (state.phase === "recover" &&
        ["warning", "strike"].includes(
          recoveryGuardStatus(activeBoss.entry.recovery.startedAt, state.timer),
        ));
    // 战斗只有一个行动区；本次交战前的区域通知不再占用它。
    const feedback = compactBossFeedback(state, player, {
      ranged: player.characterId === "mechanical_shark",
      tip: bossTip,
      danger,
      recentAttack: activeBoss.entry?.attackFeedback,
      now: player.elapsed,
      notification:
        elapsed < notificationUntil &&
        notificationStartedAt > bossHudEnteredAt &&
        $("threat").hidden &&
        effects.ink < 0.08
          ? currentNotification
          : null,
    });
    $("boss-weakness").hidden = false;
    $("boss-weakness").dataset.state = feedback.code;
    $("boss-weakness").dataset.tone = feedback.tone;
    $("boss-weakness").dataset.feedback = feedback.feedback ?? "";
    $("boss-attack-state").textContent = t(feedback.title);
    $("boss-attack-advice").textContent = t(feedback.advice);
    const phaseLabel =
      {
        hunt: state.species.pursuitOnUnlock ? "全域追猎" : "领地主宰",
        windup: "危险 · 技能蓄力",
        attack: "技能释放",
        recover:
          state.openingSpent ||
          (state.species.counterHabitat &&
            state.habitat !== state.species.counterHabitat)
            ? "护甲重整"
            : "弱点暴露",
        disoriented: "墨汁迷失",
        return: "已脱离领地",
      }[state.phase] || "领地边界";
    const habitatLabel = state.species.habitatLabels?.[state.habitat];
    $("boss-phase").textContent = habitatLabel
      ? tr`${habitatLabel} · ${phaseLabel}`
      : t(phaseLabel);
  }
  const recovery = healthRecoveryStatus(player);
  $("feeding-mode").textContent = recovery.boosted
    ? t("进食恢复")
    : t(
        player.health >= vitalLimit(player)
          ? "健康成长"
          : player.hunger <= 0
            ? "饥饿失血"
            : "缓慢恢复",
      );
  $("recovery-rate").textContent = tr`恢复 +${recovery.rate}/秒`;
  $("recovery-count").textContent = `${recovery.stacks}/3`;
  $("health-recovery").dataset.state =
    recovery.rate === 0 ? "inactive" : recovery.boosted ? "stacked" : "base";
  $("health-recovery").setAttribute(
    "aria-label",
    tr`每秒恢复${recovery.rate}生命，${recovery.stacks}层进食恢复，最多3层`,
  );
  for (let i = 0; i < 3; i++) {
    const layer = $("recovery-layer-" + i);
    layer.classList.toggle("active", i < recovery.stacks);
    layer.style.setProperty("--recovery-fill", recovery.layers[i] || 0);
  }
  $("breach-hint").hidden =
    ["ice", "aether"].includes(surface.mode) ||
    position.y < -35 ||
    !!activeBoss;
  const charge = waterMotion?.charge || 0;
  $("breach-hint").textContent = t(
    surface.airborne
      ? "破浪跃起 · 靠惯性捕食海鸥"
      : waterMotion?.divingRequired
        ? "先潜下水面，重新积蓄破浪动量"
        : charge >= 0.99
          ? "破浪已就绪 · 保持冲刺向上游"
          : tr`水下蓄势 ${Math.round(charge * 100)}% · 持续冲刺后向上破水`,
  );
  $("ink-status").hidden = effects.ink < 0.08;
  $("ink-status").textContent = t(
    effects.ink > 0.35 ? "墨云遮蔽 · 横向游出云团" : "墨云正在散开",
  );
  if (effects.ink > 0.35 || sonar.snapshot.active) $("target").hidden = true;
  keepTargetClear();
}
function keepTargetClear(label = $("target")) {
  if (label.hidden) return;
  const bounds = label.getBoundingClientRect();
  // 世界锚定标签遇到重要面板时暂时隐藏，避免挪动后误指向另一条鱼。
  for (const panel of targetPanels) {
    if (
      panel.hidden ||
      (panel.id === "notification" && elapsed >= notificationUntil) ||
      !panel.getClientRects().length
    )
      continue;
    const rect = panel.getBoundingClientRect();
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      bounds.left < rect.right + 4 &&
      bounds.right > rect.left - 4 &&
      bounds.top < rect.bottom + 4 &&
      bounds.bottom > rect.top - 4
    ) {
      label.hidden = true;
      break;
    }
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const roundDt = Math.max(0, (now - lastTime) / 1000);
  const dt = Math.min(roundDt, 0.04);
  // 同帧排队的 RAF 时间戳可能早于刚完成的初始化，不能让时钟倒退。
  lastTime = Math.max(lastTime, now);
  // 图鉴打开时只渲染独立标本，避免两套海洋场景同时消耗图形资源。
  if (
    graphicsRecovery?.pending ||
    guide.isOpen ||
    runRecords.isOpen ||
    regionLoading ||
    document.hidden
  )
    return;
  // 暂停及结算是静止画面；进入、尺寸或画质变化才重绘，不持续提交 GPU 工作。
  const animatedWorld = [
    "menu",
    "launching",
    "playing",
    "epilogue",
    "titan_collapse",
  ].includes(mode);
  if (!animatedWorld && !worldRenderDirty) return;
  if (mode === "menu") {
    elapsed += dt;
    // 首页展示独立构图；开始游戏后按真实体长恢复缩放。
    avatar.position.set(
      innerWidth >= 900 ? 9 : 6,
      innerWidth >= 900 ? -15.5 : -18,
      68,
    );
    avatar.scale.setScalar(innerWidth >= 900 ? 10 : 6);
    avatar.rotation.set(0.05, -0.65 + Math.sin(elapsed * 0.13) * 0.12, -0.05);
    avatar.userData.animate?.(elapsed, 0.6);
    camera.position.set(18, -12, 85);
    camera.lookAt(-0.5, -17, 61);
    position.set(0, -18, 75);
    atmosphere(dt);
    for (const e of entities) {
      e.mesh.visible = e.mesh.position.distanceTo(position) < 120;
      if (e.mesh.visible) e.mesh.userData.animate?.(elapsed + e.seed, 0.5);
    }
    ocean.update(
      elapsed,
      position,
      dt,
      highQuality,
      camera.position,
      reducedMotionQuery.matches,
    );
    surface.update(dt, elapsed, player, position, camera, false, highQuality);
  } else if (mode === "launching") {
    elapsed += dt;
    updateLaunch(roundDt);
    for (const e of entities) {
      if (e.mesh.visible) e.mesh.userData.animate?.(elapsed + e.seed, 0.5);
    }
    atmosphere(dt);
    ocean.update(
      elapsed,
      position,
      dt,
      highQuality,
      camera.position,
      reducedMotionQuery.matches,
    );
    surface.update(dt, elapsed, player, position, camera, false, highQuality);
    audio.update(elapsed, 0, { depth: -position.y });
  } else if (mode === "playing") {
    elapsed += dt;
    updatePlayer(dt, roundDt);
    if (player.timedOut) {
      showOverlay("timeup");
      updateHud();
      visuals.render();
      return;
    }
    const beforeEntities = position.clone();
    const beforeFeedingLength = player.length;
    minion.beforePreyMotion();
    torpedoes.beforePreyMotion();
    ocean.stalker?.update(dt, {
      player,
      position,
      movementStart: playerMovementStart,
      playerForward: forward,
      previousPlayerForward: playerMovementFacing,
      deferDamage: true,
      speed,
      boosting: playerBoosting,
      ink: effects.ink,
      blocked: blockedBetween,
      movementBodies: (from, to, length) =>
        encounters.bodyColliders(to, length, from),
      heightAt: activeContactSurface(),
      reducedMotion: reducedMotionQuery.matches,
      audio,
      notify,
      damage(amount) {
        if (!takeDamage(player, amount)) return;
        onCreatureHit(0.85);
        audio.hit();
      },
    });
    if (ocean.stalker?.prepared && ocean.stalker.distance < player.length + 75)
      resolvePlayerMotion(beforeEntities, true);
    ocean.rescue?.beforeEntities(dt, {
      player,
      position,
      forward,
      entities,
      blocked: blockedBetween,
      guardianBodies: encounters.bodyColliders(
        ocean.rescue.escort.position,
        EUROPA_ESCORT_BODY.length,
        ocean.rescue.escort.previous,
      ),
    });
    updateEntities(dt);
    torpedoes.update(dt, player);
    // 猎手击退与捕食成长也在本帧约束，不能等下一帧再把穿入实体的鱼推出。
    if (
      !position.equals(beforeEntities) ||
      player.length !== beforeFeedingLength ||
      hasNearbyOrdinaryBodies(entities, position, player.length)
    )
      resolvePlayerMotion(beforeEntities, true);
    updatePickups(dt);
    humans.update(dt, player.elapsed, player, position, forward, { speed });
    const beforeMinionLength = player.length;
    minion.update(dt, player, position, forward, entities, humans.entities);
    ocean.stalker?.settleAttack();
    if (player.length !== beforeMinionLength)
      resolvePlayerMotion(position, true);
    const beforeEncounter = position.clone();
    const beforeBossLength = player.length;
    activeBoss = encounters.update(
      dt,
      player.elapsed,
      player,
      position,
      forward,
      {
        blockedBetween,
        // 接触攻击跟随可见姿态；物理移动仍使用原来的逻辑朝向。
        attackForward: playerLordAttackForward
          .set(0, 0, -1)
          .applyQuaternion(avatar.quaternion),
        // 只有亚马逊追加游荡巨兽实体；攻击视线与静态地形索引保持原有语义。
        movementBodies: ocean.stalker
          ? () => ocean.stalker.bodyColliders()
          : undefined,
        boosting: playerBoosting,
        movementStart: playerMovementStart,
      },
    );
    ocean.updateProgress?.(player, position, encounters.bosses, notify);
    if (ocean.windTrial) {
      resolvePlayerMotion(beforeEncounter, true);
      avatar.position.copy(position);
      avatar.scale.setScalar(player.length);
    }
    ocean.windTrial?.update(
      roundDt,
      player,
      position,
      forward,
      avatar,
      encounters.bosses,
      notify,
      audio,
      {
        blocked: blockedBetween,
        damage(amount) {
          if (!takeDamage(player, amount)) return false;
          effects.hurt(position, player.length);
          audio.bitten();
          hitFlash = 0.65;
          return true;
        },
      },
    );
    const relicPosition = swallowPoint.set(
      ATLANTIS_RELIC.x,
      ATLANTIS_RELIC.y,
      ATLANTIS_RELIC.z,
    );
    const relicContact =
      expedition.region.id === "atlantis" &&
      capturePoint(captureContact).distanceToSquared(relicPosition) <
        (ATLANTIS_RELIC.radius + player.length * 0.06) ** 2 &&
      !blockedBetween(position, relicPosition);
    const waterwheel = ocean.mechanism;
    if (waterwheel) {
      waterwheel.sense(position, player.length, blockedBetween, {
        from: playerMovementStart,
        forward: playerFacing.set(0, 0, -1).applyQuaternion(avatar.quaternion),
        previousForward: playerMovementFacing,
        active: !player.dead && !player.timedOut && !player.won,
      });
      const event = waterwheel.step(dt, {
        active: !player.dead && !player.timedOut && !player.won,
        vulnerable: player.invulnerable <= 0,
      });
      if (event?.kind === "failed") {
        const resistance =
          getCharacter(player.characterId).passive.resistance || 1;
        if (
          takeDamage(
            player,
            event.damage *
              (objectiveState.mechanismKind === "mural" ? 1 : resistance),
          )
        ) {
          hitFlash = 0.8;
          effects.hurt(position, player.length);
          audio.hit();
          notify(
            objectiveState.mechanismKind === "mural"
              ? "符号错误 · 受到惩罚，已通过进度保留，请重试当前符印"
              : "试闸失败 · 损失30生命，六阀已关闭，水箱正在排空",
            5,
          );
        }
      } else if (event?.kind === "blocked" && ocean.muralPath) {
        notify("符印暂不判定 · 请稍后重新从入口通过", 3);
      } else if (event?.kind === "passed") {
        notify(message`第${event.index}道符印已通过 · 下一道已标在小地图`, 3);
      } else if (event?.kind === "solved") {
        notify(
          objectiveState.mechanismKind === "mural"
            ? "五道符印已解除 · 波塞冬神像正在苏醒"
            : objectiveState.mechanismKind === "light"
              ? "光照封印已解除 · 波塞冬神像正在苏醒"
              : "水轮已转动 · 波塞冬神像正在苏醒",
          6,
        );
      }
    }
    const titanEvents =
      ocean.titanQuest?.step(dt, {
        active:
          !player.dead &&
          !player.timedOut &&
          !player.won &&
          (ocean.caves.records[0].contains(position, 0) ||
            (ocean.titanQuest.state.relicHeld &&
              !ocean.titanQuest.state.secured &&
              !ocean.titanQuest.state.entombed)),
        activeTimeDt: roundDt,
        position,
        intakePoint: (() => {
          if (player.characterId !== "squid") return feedingMouth(swallowPoint);
          const relic = ocean.titanQuest.records.relic;
          capturePoint(entityMouth);
          capturePoint(entityFrontIntake, 1);
          return entityFrontIntake.distanceToSquared(relic) <
            entityMouth.distanceToSquared(relic)
            ? entityFrontIntake
            : entityMouth;
        })(),
        previous: playerMovementStart,
        previousForward: playerMovementFacing,
        forward: playerFacing.set(0, 0, -1).applyQuaternion(avatar.quaternion),
        playerLength: player.length,
      }) || [];
    const warnedRock = ocean.titanQuest?.hazards?.rocks.find(
      (rock) =>
        rock.phase === "warning" &&
        Math.hypot(
          rock.warningPoint.x - position.x,
          rock.warningPoint.z - position.z,
        ) < 70,
    );
    if (warnedRock && warnedRock.id !== titanRockWarningKey && !player.dead) {
      titanRockWarningKey = warnedRock.id;
      audio.bossAttack("karkinos", "fault");
    }
    for (const event of titanEvents) {
      if (ocean.titan.mouth.distanceTo(position) < 180) {
        if (event.kind === "phase" && event.phase === "charging")
          audio.bossAttack("leviathan", "breath");
        else if (event.kind === "breath_pulse")
          audio.bossAbility("leviathan", "breath", {
            owner: ocean.titan.root,
            distance: ocean.titan.mouth.distanceTo(position),
            duration: 0.58,
            strength: 0.7,
          });
      }
      if (event.kind === "sleep_snore") audio.titanSnore(event.strength);
      if (event.damage && takeDamage(player, event.damage)) {
        hitFlash = 0.8;
        effects.hurt(position, player.length);
        audio.hit();
      }
      if (event.kind === "discovered")
        notify("巨兽仍在沉睡 · 读石碑，寻找三枚封印", 5);
      else if (event.kind === "tablet")
        notify("依次触碰波纹、骨纹、火纹，解开晶核封印", 7);
      else if (event.kind === "seal_wrong")
        notify("封印顺序错误 · 已受惩罚，先前进度保留", 3);
      else if (event.kind === "seal")
        notify(message`巢穴封印 ${event.completed}/3 · 进度已保存`, 3);
      else if (event.kind === "barrier_open") {
        audio.quest("mechanism");
        notify("三枚封印已解除 · 等前爪松掌，取宝后立即退开", 5);
      } else if (event.kind === "relic_locked")
        notify("宝物仍被封印 · 先按石碑顺序解除三枚符印", 4);
      else if (event.kind === "relic_guarded")
        notify("前爪仍压护晶核 · 等松掌再进入", 3);
      else if (event.kind === "relic_held") {
        ocean.titanQuest.heartAsset.showCarriedBy(
          avatar,
          preyCaptureOffsets(player.characterId)[0],
        );
        audio.titanAwaken();
        titanPickupTremor.trigger();
        effects.flash(position, 0xe6b76a, 12);
        notify("晶核已取出 · 顺流上坡，30秒内游出北洞口！", 5);
      } else if (event.kind === "escaped")
        notify("已游出洞口 · 保持在外，岩门即将封闭", 3);
      else if (event.kind === "escape_returned")
        notify("你又进入了洞穴 · 立即游出出口", 3);
      else if (event.kind === "secured") {
        ocean.titanQuest.heartAsset.clearCarrier();
        notify("晶核已安全带出 · 巢穴封闭，夺宝目标完成", 5);
      } else if (event.kind === "entombed") {
        // 封洞是任务失败，不能被普通受击无敌、护甲或临时增益抵消。
        player.health = 0;
        player.dead = true;
        player.titanEntombed = true;
        titanCollapseRemaining = 1.2;
        mode = "titan_collapse";
        resetInput();
        $("pause").disabled = true;
        audio.hit();
        audio.bossAbility("leviathan", "breath", {
          owner: ocean.titan.root,
          distance: 0,
          duration: 1.2,
          strength: 1,
        });
        effects.hurt(position, player.length);
      }
    }
    if (ocean.siltDrift?.step(dt, position, reducedMotionQuery.matches))
      notify("外弯涌起泥沙 · 上浮或沿内侧绕过", 3);
    if (ocean.seedRun) {
      const event = ocean.seedRun.step(dt, {
        player,
        sprint: movementFeedback.sprintState === "active",
        position,
        slow: keys.has("KeyK") || touchSlow,
        blocked: blockedBetween,
        mouthStart: captureStart,
        mouthEnd: capturePoint(seedMouth),
        armStart: captureFrontStart,
        armEnd:
          player.characterId === "squid" ? capturePoint(seedArm, 1) : null,
      });
      if (event === "rustle") {
        notify("果岸传来沙沙声 · 靠近水面的涟漪", 3);
      }
      if (event === "gathered") {
        notify("接到两粒种子 · 按固定播种标记运往远处对岸", 5);
        audio.quest("key");
      }
      if (event === "dropped")
        notify("受到攻击，种子掉了 · 游回雷达标记处拾取", 5);
      if (event === "recovered") {
        notify(
          ocean.seedRun.state.phase === "travel"
            ? "捡回种子 · 继续前往小地图的固定播种标记"
            : "捡回种子 · 继续前往播种点",
          4,
        );
        audio.quest("key");
      }
      if (event === "missed") notify("这批果实漂走了 · 留在果岸等下一批", 3);
      if (event === "located") {
        notify("进入播种河湾 · 寻找种仁地标，调整到标记深度", 5);
        audio.quest("key");
      }
      if (event === "opened") {
        notify("积叶已冲散 · 到露出的泥床上方按住缓游", 4);
        audio.quest("mechanism");
      }
      if (event === "washed")
        notify("种子仍在 · 按住缓游（K），绿环亮起时松手", 2);
      if (event === "planted") {
        notify("第一处播种成功 1/2 · 先上浮到河心，过弯再下潜", 5);
        audio.quest("mechanism");
      }
      if (event === "restored") {
        notify("播种任务完成 2/2 · 继续成长至30米，并击败四位领主", 7);
        audio.quest("chest");
      }
    }
    handleEuropaRescueEvents(
      ocean.rescue?.step(roundDt, {
        player,
        position,
        guardian: encounters.bosses.find((boss) => boss.id === "europa_lumen"),
        slow: keys.has("KeyK") || touchSlow,
        capturePoints: preyCaptureOffsets(player.characterId).map((_, i) =>
          capturePoint(new THREE.Vector3(), i),
        ),
        blocked: blockedBetween,
      }) || [],
    );
    const touchingKeyClue =
      ocean.relic?.keyArt.clues.some(
        (site) =>
          position.distanceToSquared(site.point) < 16 ** 2 &&
          !blockedBetween(position, site.point),
      ) || false;
    const objectiveEvent = advanceExpeditionObjective(
      objectiveState,
      player,
      encounters.bosses,
      {
        relicContact: relicContact && !!ocean.relic?.opened,
        mechanismSolved: !!waterwheel?.state.solved,
        keyContact: (() => {
          const point = ocean.relic?.keyArt.getPoint(objectiveState.keySiteId);
          return (
            !!point &&
            captureContact.distanceToSquared(point) <
              (4 + player.length * 0.06) ** 2 &&
            !blockedBetween(position, point)
          );
        })(),
        clueContact: touchingKeyClue,
        trenchArrived: !!ocean.progress?.arrived,
        titanRelicCollected: !!ocean.titanQuest?.state.secured,
        floodSeedsPlanted: ocean.seedRun?.state?.planted,
        windTrial: ocean.windTrial?.status,
        europaRescue: ocean.rescue?.status,
      },
    );
    ocean.relic?.setState(objectiveState);
    if (
      ocean.relic?.openNear(
        position,
        player,
        !blockedBetween(position, relicPosition),
      )
    )
      audio.quest("chest");
    if (
      touchingKeyClue &&
      !keyClueContact &&
      !objectiveState.keyCollected &&
      !player.dead &&
      !player.timedOut &&
      !player.won
    ) {
      notify(atlantisKeyClue(objectiveState.keySiteId), 12);
      keyNavigationNoticeUntil = notificationUntil;
    }
    keyClueContact = touchingKeyClue;
    const keyArrivalNotice = keyArrival.update(
      objectiveState,
      ocean.relic?.keyArt.getGuidancePoint(objectiveState.keySiteId),
      position,
      {
        active:
          !player.dead &&
          !player.timedOut &&
          !player.won &&
          elapsed >= notificationUntil,
        blockedBetween,
      },
    );
    if (keyArrivalNotice && !objectiveEvent.clueFound) {
      notify(keyArrivalNotice, 8);
      keyNavigationNoticeUntil = notificationUntil;
    }
    if (objectiveEvent.keyFound) {
      keyNavigationNoticeUntil = 0;
      audio.quest("key");
      notify("海螺钥匙已找到 · 保留至神庙地宫开启宝箱", 6);
    }
    if (objectiveEvent.mechanismCompleted) audio.quest("mechanism");
    if (objectiveEvent.guardianFound) audio.quest("guardian");
    if (objectiveEvent.unlocked)
      notify("钥匙、机关与守宝印记齐全 · 前往波塞冬地宫开启宝箱", 6);
    if (objectiveEvent.collected) {
      audio.pickup();
      notify("圣珠已吞食 · 亚特兰蒂斯的秘密已解开", 6);
    }
    if (
      !position.equals(beforeEncounter) ||
      player.length !== beforeBossLength ||
      encounters.bodyColliders(position, player.length).length
    )
      resolvePlayerMotion(beforeEncounter, true);
    avatar.position.copy(position);
    avatar.scale.setScalar(player.length);
    ocean.wreckPass?.update(dt, elapsed, position, {
      active: !player.dead && !player.won && !player.timedOut,
      highQuality,
      reducedMotion: reducedMotionQuery.matches,
      cameraPosition: camera.position,
      playerLength: player.length,
      playerSpeed: speed,
      forward,
    });
    updateCamera(dt);
    ocean.wreckPass?.guardCamera(camera.position);
    surface.update(dt, elapsed, player, position, camera, true, highQuality);
    avatar.userData.setCaptureTarget?.(null);
    feeding.update(dt, {
      mouth: feedingMouth(swallowPoint),
      direction: feedingDirection
        .copy(forward)
        .multiplyScalar(player.characterId === "squid" ? -1 : 1),
    });
    effects.update(dt, camera.position, position);
    const intakePosition = capturePoint(captureContact);
    frenzyEffect.update({
      active:
        player.buffs.frenzy > 0 &&
        !surface.airborne &&
        (surface.mode === "aether" || intakePosition.y < WORLD.surfaceY),
      dt,
      time: elapsed,
      position: intakePosition,
      length: player.length,
      highQuality,
    });
    updateSonar();
    $("ink-overlay").style.opacity = effects.ink * 0.83;
    lureFlash = Math.max(0, lureFlash - dt);
    $("lure-flash").style.opacity = Math.min(0.4, lureFlash * 0.18);
    atmosphere(dt);
    ocean.update(
      elapsed,
      position,
      dt,
      highQuality,
      camera.position,
      reducedMotionQuery.matches,
      effects.ink,
    );
    if (player.dead || player.won || player.timedOut) lordLockFeedback.reset();
    else
      lordLockFeedback.update(
        roundDt,
        encounters.bosses,
        position,
        reducedMotionQuery.matches,
        characterLockFocus,
      );
    const bossCombat =
      activeBoss &&
      ["hunt", "windup", "attack", "recover", "disoriented"].includes(
        activeBoss.state.phase,
      );
    audio.update(
      elapsed,
      bossCombat
        ? 0.85
        : threat
          ? Clamp(1 - threat.distance / 90, 0.1, 1)
          : surface.danger || humans.defense.threat
            ? 0.6
            : 0,
      {
        boss: !!bossCombat,
        bossKind: bossCombat ? activeBoss.state.species.kind : null,
        pursuing: !!threat || !!surface.danger || !!humans.defense.threat,
        ink: effects.ink,
        depth: -position.y,
        aboveWater: cameraAboveWater(),
        cave: !!ocean.caves?.records[0].contains(position, 0),
        escaping:
          !!ocean.titanQuest?.state.relicHeld &&
          !ocean.titanQuest.state.secured &&
          !ocean.titanQuest.state.entombed,
        stalker: !!ocean.stalker?.getMusicActive(),
      },
    );
    uiClock += dt;
    if (uiClock > 0.07) {
      updateHud();
      uiClock = 0;
    }
    // 携种与绿环动作提示逐帧同步；通用HUD仍保留原有节流，避免受击后慢一拍。
    amazonSeedHud.update(ocean.seedRun, position, activeWorld());
    amazonStalkerHud.update(
      ocean.stalker,
      player,
      position,
      stalkerObservation.snapshot,
    );
    updateTorpedoAim();
    if (player.dead && mode !== "titan_collapse") showOverlay("dead");
    else if (player.won) showOverlay("won");
  }
  if (mode === "titan_collapse") {
    // 倒计时到零时已经扣至零血、锁输入和封门；此处仅让真实灾难画面可见。
    const presentationDt = Math.max(0, Math.min(roundDt, 0.25));
    titanCollapseRemaining = Math.max(
      0,
      titanCollapseRemaining - presentationDt,
    );
    elapsed += presentationDt;
    ocean.titanQuest?.presentTerminal(presentationDt);
    updateHud();
    effects.update(dt, camera.position, position);
    atmosphere(dt);
    ocean.update(
      elapsed,
      position,
      0,
      highQuality,
      camera.position,
      reducedMotionQuery.matches,
    );
    $("notification").hidden = true;
    $("objective").textContent = t("熔岩与落石淹没洞穴 · 未能及时逃离");
    audio.update(elapsed, 1, {
      cave: true,
      escaping: true,
      pursuing: true,
      depth: -position.y,
      aboveWater: false,
    });
    if (titanCollapseRemaining <= 0) {
      $("pause").disabled = false;
      showOverlay("dead");
    }
  }
  if (mode === "epilogue") {
    elapsed += dt;
    updatePlayer(dt, 0);
    avatar.position.copy(position);
    updateCamera(dt);
    atmosphere(dt);
    ocean.update(
      elapsed,
      position,
      dt,
      highQuality,
      camera.position,
      reducedMotionQuery.matches,
    );
    minimap.update({
      lordEncounters: encounters.bosses,
      lordRegionId: expedition.region.id,
      discoverLords: mode === "playing",
      riverPaths:
        ocean.windTrial?.mapPaths(ocean.radarPaths) || ocean.radarPaths,
      currentRoutes: ocean.currents?.routes,
      currentOpacity: ocean.currents?.state.opacity ?? 0,
      position,
      forward,
      spawn: expedition.region.spawn,
      contacts: [],
      sonarActive: false,
      world: activeWorld(),
      waypoints: [{ ...MARIANA_REFUGE, open: false, final: true }],
    });
    updateHud();
    $("objective").textContent = t(
      "通关后游览 · 深海海盗宝藏 · 用暂停键返回结算",
    );
    $("pause").textContent = t("返回结算");
  }
  if (mode === "playing" || mode === "menu") {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.velocity, dt);
      b.mesh.scale.setScalar(Math.max(0.1, b.life));
      if (b.life <= 0) {
        scene.remove(b.mesh);
        bursts.splice(i, 1);
      }
    }
    hitFlash = Math.max(0, hitFlash - dt * 1.6);
    $("damage").style.opacity = hitFlash;
  }
  worldBoundary.update(
    elapsed,
    position,
    activeWorld(),
    mode === "playing" || mode === "paused",
    ocean.rockyBoundarySides === true,
  );
  visuals.update({
    time: elapsed,
    depth: -position.y,
    position,
    aboveWater: cameraAboveWater(),
    ink: effects.ink,
    night: expedition.region.id === "atlantis",
    ice: expedition.region.surfaceMode === "ice",
    storm: expedition.region.id === "bermuda",
  });
  visuals.render();
  worldRenderDirty = false;
}

onLanguageChange(() => {
  updateRegionPresentation();
  $("sound").textContent = t(audio.enabled ? "声音 · 开" : "声音 · 关");
  $("quality").textContent = t(highQuality ? "画质 · 高" : "画质 · 流畅");
  $("notification").textContent = t(currentNotification);
  const selected =
    mode === "menu" ? setup.getSelection().character : expedition.character;
  document.querySelector(".specimen strong").textContent = t(
    specimenCaption(selected),
  );
  occlusionsAt = -Infinity;
  if (["paused", "won", "dead", "timeup"].includes(mode)) renderOverlay(mode);
  renderMovementHud(
    { ...movementFeedback, label: movementLabel },
    movementHudElements,
  );
  if (mode !== "menu") {
    updateHud();
    updateSonar();
  }
});

$("start").addEventListener("click", () => {
  if (mode !== "menu") return;
  startGame({
    transition: !reducedMotionQuery.matches,
  });
});
$("resume").addEventListener("click", resumeGame);
$("return-menu").addEventListener("click", returnToMenu);
$("visit-refuge").addEventListener("click", visitRefuge);
$("pause").addEventListener("click", togglePause);
$("sound").addEventListener("click", () => {
  $("sound").textContent = t(audio.toggle() ? "声音 · 开" : "声音 · 关");
});
$("quality").addEventListener("click", () => {
  worldRenderDirty = true;
  highQuality = !highQuality;
  try {
    localStorage.setItem("abyssal_quality", highQuality ? "high" : "smooth");
  } catch {}
  renderer.setPixelRatio(highQuality ? Math.min(devicePixelRatio, 1.5) : 0.8);
  renderer.shadowMap.enabled = highQuality;
  visuals.setQuality(highQuality);
  $("quality").textContent = t(highQuality ? "画质 · 高" : "画质 · 流畅");
});
window.addEventListener("resize", () => {
  worldRenderDirty = true;
  occlusionsAt = -Infinity;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  visuals.resize();
});
window.addEventListener("keydown", (e) => {
  if (regionLoading) {
    e.preventDefault();
    return;
  }
  if (guide.isOpen || runRecords.isOpen) return;
  if (!$("overlay").hidden && e.code === "Tab") {
    // 暂停及结算时只在面板内循环，隐藏的重开按钮不参与焦点顺序。
    const buttons = [
      ...$("overlay").querySelectorAll(
        'input, button, select, textarea, summary, [tabindex="0"]',
      ),
    ].filter((button) => !button.disabled && button.getClientRects().length);
    const index = buttons.indexOf(document.activeElement);
    const next =
      index < 0
        ? e.shiftKey
          ? buttons.length - 1
          : 0
        : (index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    e.preventDefault();
    buttons[next].focus({ preventScroll: true });
    return;
  }
  if (
    e.target instanceof Element &&
    e.target.closest("input, select, textarea")
  )
    return;
  // 按钮保留原生空格激活；开始或继续后焦点回到画布，下一次空格正常冲刺。
  if (
    e.code === "Space" &&
    e.target instanceof Element &&
    e.target.closest("button, input, select, textarea")
  )
    return;
  if (
    (mode === "playing" || mode === "epilogue") &&
    ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
      e.code,
    )
  )
    e.preventDefault();
  if (e.repeat) return;
  if (e.code === "Escape" || e.code === "KeyP") togglePause();
  else if (mode === "playing" && e.code === "KeyJ") activateCharacterSkill();
  else if (mode === "playing" || mode === "epilogue") keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => {
  resetInput();
  if (mode === "epilogue") return showOverlay("won");
  if (mode === "playing" || mode === "launching") showOverlay("paused");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "epilogue") return showOverlay("won");
  if (document.hidden && (mode === "playing" || mode === "launching"))
    showOverlay("paused");
});
$("touch-boost").addEventListener("pointerdown", (e) => {
  if (mode !== "playing") return;
  e.preventDefault();
  boostPointerId = e.pointerId;
  e.currentTarget.setPointerCapture(e.pointerId);
  touchBoost = true;
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  $("touch-boost").addEventListener(event, () => {
    boostPointerId = null;
    touchBoost = false;
  });
// 慢游使用独立触点，不与键盘K互相覆盖；移出按钮后松手也会释放。
$("touch-slow").addEventListener("pointerdown", (e) => {
  if ((mode !== "playing" && mode !== "epilogue") || slowPointerId !== null)
    return;
  e.preventDefault();
  slowPointerId = e.pointerId;
  e.currentTarget.setPointerCapture(e.pointerId);
  touchSlow = true;
  e.currentTarget.setAttribute("aria-pressed", "true");
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  $("touch-slow").addEventListener(event, (e) => {
    if (e.pointerId !== slowPointerId) return;
    if (event !== "pointerup" && !keys.has("KeyK"))
      ocean.seedRun?.cancelSowing();
    slowPointerId = null;
    touchSlow = false;
    e.currentTarget.setAttribute("aria-pressed", "false");
  });
for (const id of ["touch-sonar", "sonar-control"]) {
  $(id).addEventListener("click", () => {
    activateCharacterSkill();
    canvas.focus({ preventScroll: true });
  });
}
const joystick = $("joystick");
let joystickId = null,
  boostPointerId = null,
  slowPointerId = null;
/** 暂停与回首页共同释放旧触点，避免旧手指在下一局继续转向或冲刺。 */
function resetInput() {
  ocean.seedRun?.cancelSowing();
  keys.clear();
  touchBoost = false;
  touchSlow = false;
  movementFeedback = {
    ...movementFeedback,
    sprintState: "idle",
    pressed: false,
  };
  resetMovementHud(movementHudElements);
  $("touch-slow").setAttribute("aria-pressed", "false");
  pointer.x = pointer.y = 0;
  const captured = [
    [joystick, joystickId],
    [$("touch-boost"), boostPointerId],
    [$("touch-slow"), slowPointerId],
  ];
  joystickId = boostPointerId = slowPointerId = null;
  for (const [control, id] of captured)
    if (id !== null && control.hasPointerCapture(id))
      control.releasePointerCapture(id);
  joystick.firstElementChild.style.transform = "";
}
function moveJoystick(e) {
  const r = joystick.getBoundingClientRect();
  pointer.x = Clamp((e.clientX - r.left - r.width / 2) / 40, -1, 1);
  pointer.y = Clamp((e.clientY - r.top - r.height / 2) / 40, -1, 1);
  joystick.firstElementChild.style.transform = tr`translate(${pointer.x * 28}px,${pointer.y * 28}px)`;
}
joystick.addEventListener("pointerdown", (e) => {
  if (mode !== "playing" && mode !== "epilogue") return;
  e.preventDefault();
  joystickId = e.pointerId;
  joystick.setPointerCapture(e.pointerId);
  moveJoystick(e);
});
joystick.addEventListener("pointermove", (e) => {
  if (e.pointerId === joystickId) moveJoystick(e);
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  joystick.addEventListener(event, () => {
    joystickId = null;
    pointer.x = 0;
    pointer.y = 0;
    joystick.firstElementChild.style.transform = "";
  });
// 游戏区域不参与文本选择和长按菜单；真正的编辑框仍保留原生操作。
for (const name of [
  "contextmenu",
  "selectstart",
  "copy",
  "cut",
  "paste",
  "dragstart",
]) {
  document.addEventListener(name, (event) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest(
        'textarea, input:not([type="checkbox"]), [contenteditable="true"]',
      )
    )
      event.preventDefault();
  });
}
graphicsRecovery = createGraphicsRecovery(canvas, {
  onLost() {
    visuals.invalidate();
    releaseLostSceneResources(renderer, [
      scene,
      ...avatarCache.values(),
      ...[...populationCache.values()].flatMap((population) =>
        population.map((entity) => entity.mesh),
      ),
    ]);
    if (mode === "playing" || mode === "launching") showOverlay("paused");
    $("resume").disabled = true;
    $("loading").hidden = false;
    $("loading").textContent = t(
      "图形上下文已中断，正在尝试恢复。若未恢复，请刷新页面。",
    );
  },
  async restore(isCurrent) {
    visuals.restore();
    await visuals.prepare();
    if (!isCurrent()) return;
    if (renderer.getContext().isContextLost())
      throw Error("Graphics context lost during recovery");
    // 用现有相机和冻结的世界重建可见纹理/几何及后处理，再开放继续按钮。
    visuals.render();
  },
  onReady() {
    worldRenderDirty = true;
    $("resume").disabled = false;
    $("loading").hidden = true;
    lastTime = performance.now();
  },
  onError(error) {
    console.error("Graphics recovery failed", error);
  },
});

seedPopulation();
seedPickups();
updateRegionPresentation();
regionLoader.stage("正在准备光影…", 82);
await regionLoader.paint();
await waitForMaterials([
  prepareOrcaMaterials({ priority: 10 }),
  prepareSquidMaterials({ priority: 10 }),
  prepareZombieSharkMaterials({ priority: 10 }),
  prepareMechanicalSharkMaterials({ priority: 10 }),
]);
await visuals.prepare();
requestAnimationFrame(frame);
await regionLoader.paint();
regionLoader.end();
lastTime = performance.now();
// 开发环境提供状态观察与场景跳转，用于验证终局与边界；生产构建不导出。
if (import.meta.env.DEV)
  window.__ABYSSAL__ = {
    get player() {
      return player;
    },
    get regionLoading() {
      return regionLoading;
    },
    get mode() {
      return mode;
    },
    entities,
    encounters,
    effects,
    minion,
    frenzyEffect,
    feeding,
    guide,
    get surface() {
      return surface;
    },
    audio,
    pickups,
    get elapsed() {
      return elapsed;
    },
    get activeBoss() {
      return activeBoss;
    },
    position,
    renderer,
    visuals,
    scene,
    startGame,
    returnToMenu,
    toggleMarkers,
    sonar,
    sonarMarkers,
    sonarWave,
    minimap,
    setMarkers,
    activateSonar,
    activateCharacterSkill,
    torpedoes,
    get inkAbility() {
      return inkAbility;
    },
    get avatar() {
      return avatar;
    },
    humans,
    camera,
    get ocean() {
      return ocean;
    },
    forward,
    get markersEnabled() {
      return markersEnabled;
    },
    getCapturePoint: () => capturePoint(new THREE.Vector3()),
    getCaptureStart: () => captureStart.clone(),
    getCapturePoints: () =>
      preyCaptureOffsets(player.characterId).map((_, index) =>
        capturePoint(new THREE.Vector3(), index),
      ),
    getFeedingMouth: () => feedingMouth(new THREE.Vector3()),
    get controls() {
      return {
        yaw,
        pitch,
        speed,
        pointer: { ...pointer },
        groundRecovering,
        iceRecovering,
      };
    },
    get lastCollision() {
      return lastCollision;
    },
    get objective() {
      return objectiveState;
    },
    get expedition() {
      return expedition;
    },
    setPosition(x, y, z) {
      groundRecovering = iceRecovering = false;
      position.set(x, y, z);
      camera.position.set(x, y + 6, z + 18);
      lookTarget.set(x, y + 1, z - 10);
      avatar.position.copy(position);
      recordCaptureStart();
    },
    setFacing(nextYaw, nextPitch = 0) {
      yaw = nextYaw;
      pitch = nextPitch;
      forward.set(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
      avatar.rotation.set(pitch, yaw, 0, "YXZ");
      recordCaptureStart();
    },
    setLength(length) {
      player.length = length;
      player.mass = (length / 6) ** 3;
    },
    takeDamage: (amount) => takeDamage(player, amount),
    collectPickup: (kind) => collectPickup(player, kind),
  };
