import {
  europaRescueCapsuleColliders,
  createEuropaRescueContactGuard,
} from "./europa_rescue_contacts.js";
import { nearbyOrdinaryBodies, updateOrdinaryBody } from "./ordinary_body.js";
import { castBodySegment } from "./collision.js";
import { EUROPA_EVACUATION_RULES as R } from "./europa_rescue_config.js";
import {
  createEuropaRescueEncounters,
  europaEscortInterception,
} from "./europa_rescue_encounters.js";
import { queryStaticColliders } from "./static_collider_grid.js";
import * as THREE from "three";
import {
  createEuropaRescueState,
  resetEuropaRescue,
  startEuropaRescue,
  stepEuropaRescue,
  boardEuropaRescueCapsule,
  hitEuropaRescueCapsule,
  repairEuropaRescueCapsule,
  completeEuropaRescue,
} from "./europa_rescue_rules.js";
import { createEuropaRescueScene } from "./europa_rescue_scene.js";
import {
  createEuropaRescueEscort,
  selectEuropaEscortHunters,
  europaEscortBiteContact,
  EUROPA_ESCORT_BODY,
} from "./europa_rescue_escort.js";
import { EUROPA_WORLD } from "./europa_config.js";
import { bodyTerrainFloor } from "./terrain_contact.js";
import { message } from "./i18n.js";
import { measureEuropaRescueMotion } from "./europa_rescue_motion.js";

/** 营救实体独立于食物和人类刷新池；只在真实游玩帧推进规则与护送。 */
export function createEuropaRescue(ocean) {
  const art = createEuropaRescueScene(ocean);
  const state = createEuropaRescueState();
  const contactGuard = createEuropaRescueContactGuard();
  const sites = art.sites;
  let dynamicBodies = [];
  const escort = createEuropaRescueEscort({
    colliders: (a, b, dimensions) => [
      ...queryStaticColliders(ocean.colliders, a, b, dimensions),
      ...dynamicBodies,
    ],
    route: art.route,
    floorHeight: (x, z) =>
      bodyTerrainFloor(x, z, {
        heightAt: ocean.heightAt,
        ...EUROPA_ESCORT_BODY,
        forward: escort.forward,
        margin: 0.4,
      }),
    bounds: { ...EUROPA_WORLD, minY: -EUROPA_WORLD.maxDepth + 3, maxY: -12 },
  });
  const evacuationRoute = art.evacuationRoute || [
    sites.rally,
    sites.refuge,
    sites.rendezvous,
  ];
  const evacuationLength = evacuationRoute
    .slice(1)
    .reduce((sum, point, i) => sum + point.distanceTo(evacuationRoute[i]), 0);
  const routeEncounters = createEuropaRescueEncounters({
    sites: art.encounterSites || [],
    pathClear: (a, b, entity) => {
      const forward = b.clone().sub(a).normalize();
      const length = entity.species.length;
      const radius = Math.max(
        length * 0.13,
        length * (entity.species.swimClearance || 0.13),
      );
      const dimensions = { length, radius, forward };
      return !castBodySegment(a, b, {
        ...dimensions,
        colliders: queryStaticColliders(ocean.colliders, a, b, dimensions),
        bounds: {
          ...EUROPA_WORLD,
          minY: -EUROPA_WORLD.maxDepth + 3,
          maxY: -12,
        },
        floorHeight: (x, z) =>
          bodyTerrainFloor(x, z, {
            heightAt: ocean.heightAt,
            ...dimensions,
            margin: 0.4,
          }),
      });
    },
  });
  const orientation = new THREE.Quaternion(),
    targetOrientation = new THREE.Quaternion(),
    alignOrientation = new THREE.Quaternion(),
    visualForward = new THREE.Vector3(),
    axis = new THREE.Vector3(0, 0, -1);
  let selected = new Set(),
    hold = 0,
    previousHits = 0,
    attackSequence = 0;
  let alive = false,
    disposed = false,
    nearest = Infinity,
    released = false;
  let transportStage = "docked",
    releaseWarmup = 0,
    departureDistance = 0;
  let pausedForEscort = false,
    repairHold = false,
    refugeVisited = false,
    lastHitClock = -Infinity;
  const releaseSeconds = 0.8;
  const pending = [];
  function reset() {
    resetEuropaRescue(state);
    routeEncounters.reset();
    pausedForEscort = repairHold = refugeVisited = false;
    lastHitClock = -Infinity;
    contactGuard.reset();
    dynamicBodies.length = 0;
    selected.clear();
    pending.length = 0;
    hold = previousHits = attackSequence = 0;
    alive = false;
    nearest = Infinity;
    released = false;
    transportStage = "docked";
    releaseWarmup = departureDistance = 0;
    escort.reset(
      sites.capsuleDock,
      axis.clone().applyQuaternion(art.dockQuaternion),
    );
    orientation.copy(art.dockQuaternion);
    art.reset?.();
  }
  function status() {
    return {
      regionId: "europa",
      phase: state.phase,
      rescued: state.phase === "rescued",
      failed: state.phase === "failed",
      remaining: state.remaining,
      integrity: state.integrity,
      transportStage,
      pausedForEscort,
      routeProgress:
        transportStage === "evacuating"
          ? THREE.MathUtils.clamp(
              1 -
                escort.snapshot().remainingDistance /
                  Math.max(1, evacuationLength),
              0,
              1,
            )
          : state.phase === "rescued"
            ? 1
            : 0,
      encounter: routeEncounters.snapshot(),
      departureProgress:
        transportStage === "departing" && departureDistance > 0
          ? THREE.MathUtils.clamp(
              1 - escort.snapshot().remainingDistance / departureDistance,
              0,
              1,
            )
          : ["waiting", "evacuating"].includes(transportStage)
            ? 1
            : 0,
    };
  }
  function close(point, playerPosition, radius, blocked) {
    return (
      point.distanceToSquared(playerPosition) <= radius * radius &&
      !blocked?.(playerPosition, point, 0.1)
    );
  }
  function beforeEntities(
    dt,
    { player, position, forward, entities, blocked, guardianBodies = [] },
  ) {
    alive = !player.dead && !player.timedOut && !player.won;
    nearest = position.distanceTo(sites.beacon);
    if (!alive || state.phase !== "escort" || !Number.isFinite(dt) || dt < 0) {
      if (!alive || ["rescued", "failed"].includes(state.phase))
        routeEncounters.stop();
      selected.clear();
      return;
    }
    dynamicBodies = [
      ...nearbyOrdinaryBodies(entities, escort.position, 8),
      ...guardianBodies,
    ];
    pausedForEscort =
      transportStage === "evacuating" &&
      position.distanceTo(escort.position) > R.escortRadius;
    if (transportStage === "waiting") {
      // 会合只验证通路，出发后不把玩家绕行轨迹接到固定撤离航线上。
      if (
        dt > 0 &&
        close(sites.rally, position, R.meetingRadius, blocked) &&
        escort.canConnect(position)
      ) {
        escort.launch(evacuationRoute);
        transportStage = "evacuating";
        pending.push({ kind: "rescue_following" });
      }
    }
    routeEncounters.step(dt, {
      active: transportStage === "evacuating",
      entities,
      capsule: escort,
      progress: status().routeProgress,
    });
    pending.push(...routeEncounters.events());
    repairHold =
      transportStage === "evacuating" &&
      !refugeVisited &&
      state.repairUsed === 0 &&
      state.integrity < 100 &&
      escort.position.distanceTo(sites.refuge) < 8;
    const waitForThreat =
      transportStage === "evacuating" && routeEncounters.holdCapsule();
    if (transportStage === "departing" && releaseWarmup > 0) {
      releaseWarmup = Math.max(0, releaseWarmup - Math.max(0, dt));
      escort.step(0, { playerPosition: position });
    } else if (transportStage !== "waiting") {
      escort.step(dt, {
        playerPosition: position,
        playerForward: forward,
        playerLength: player.length,
        active: true,
        speedLimit:
          transportStage === "evacuating"
            ? pausedForEscort || repairHold || waitForThreat
              ? 0
              : R.speed
            : 16,
      });
    } else escort.step(0, { playerPosition: position });
    if (
      transportStage === "departing" &&
      releaseWarmup === 0 &&
      escort.snapshot().remainingDistance < 0.05 &&
      escort.position.distanceTo(sites.rally) < 0.15
    ) {
      transportStage = "waiting";
      escort.stop();
      pending.push({ kind: "rescue_rally" });
    }
    const previousSelected = selected;
    const scripted = routeEncounters.selected;
    if (transportStage === "evacuating") {
      routeEncounters.registerAmbient(
        selectEuropaEscortHunters(
          entities.filter(
            (e) =>
              !routeEncounters.reserved.has(e) &&
              !routeEncounters.isPlannedResident(e),
          ),
          escort,
          { previous: selected, maxHunters: Math.max(0, 2 - scripted.size) },
        ),
      );
      pending.push(...routeEncounters.events());
      selected = new Set(routeEncounters.selected);
    } else selected = new Set();
    let index = 0;
    for (const entity of selected) {
      if (!previousSelected.has(entity))
        entity.cooldown = Math.max(entity.cooldown || 0, 0.8 + index * 0.9);
      index++;
    }
  }
  function step(
    dt,
    { player, position, guardian, slow = false, capturePoints = [], blocked },
  ) {
    alive = !player.dead && !player.timedOut && !player.won;
    if (!alive) {
      routeEncounters.stop();
      selected.clear();
      return [];
    }
    if (!(dt >= 0) || !Number.isFinite(dt)) return [];
    const hits = guardian?.state.validatedHits || 0;
    const defeated = guardian?.state.defeated === true;
    if (state.phase === "idle") {
      const nearby = close(sites.beacon, position, 15, blocked);
      hold = nearby && slow && player.length >= 25 ? hold + dt : 0;
      const combat = hits > previousHits;
      if (hold >= 0.8 || combat || defeated)
        pending.push(
          ...startEuropaRescue(state, {
            playerLength: player.length,
            reason: combat || defeated ? "combat" : "beacon",
            guardianHits: previousHits,
            guardianDefeated: defeated,
          }),
        );
    }
    previousHits = hits;
    pending.push(
      ...stepEuropaRescue(state, dt, {
        guardianHits: hits,
        guardianDefeated: defeated,
      }),
    );
    if (state.phase === "boarding" && !released) {
      pending.push(...boardEuropaRescueCapsule(state));
      hold = 0;
      released = true;
      transportStage = "departing";
      releaseWarmup = releaseSeconds;
      escort.launch(art.departureRoute);
      departureDistance = escort.snapshot().remainingDistance;
    }
    if (state.phase === "escort") {
      if (
        transportStage === "evacuating" &&
        close(sites.refuge, escort.position, 12, blocked) &&
        close(sites.refuge, position, 35, blocked)
      ) {
        pending.push(...repairEuropaRescueCapsule(state));
        refugeVisited = true;
        repairHold = false;
      }
      if (
        transportStage === "evacuating" &&
        close(sites.rendezvous, escort.position, 0.15, blocked) &&
        escort.snapshot().remainingDistance < 0.1 &&
        routeEncounters.snapshot().cleared ===
          routeEncounters.snapshot().total &&
        close(sites.rendezvous, position, 28, blocked)
      ) {
        pending.push(...completeEuropaRescue(state));
        escort.stop();
        selected.clear();
      }
    }
    const events = pending.splice(0);
    if (state.phase === "failed") {
      routeEncounters.stop();
      escort.stop();
      selected.clear();
    }
    return events;
  }
  function bite(entity, poses, { player, blocked }) {
    if (!alive || state.phase !== "escort" || !selected.has(entity))
      return null;
    const intent = routeEncounters.intent(entity);
    if (
      routeEncounters.reserved.has(entity) &&
      (!intent?.canAttack || entity.hunter?.phase !== "active")
    )
      return null;
    const contact = europaEscortBiteContact({
      ...poses,
      capsule: escort,
      player,
      worldBlocked: blocked,
    });
    if (!contact) return null;
    if (contact.kind === "capsule") {
      const hits = hitEuropaRescueCapsule(state, {
        attackId: ++attackSequence,
      });
      if (hits.some((e) => e.kind === "rescue_capsule_hit"))
        lastHitClock = state.clock;
      pending.push(...hits);
    }
    return contact;
  }
  function intercept(entity, options) {
    if (
      !alive ||
      state.phase !== "escort" ||
      transportStage !== "evacuating" ||
      !routeEncounters.intent(entity)
    )
      return null;
    const contact = europaEscortInterception({
      ...options,
      bodyColliders: updateOrdinaryBody(entity.mesh),
    });
    if (!contact || !routeEncounters.repel(entity)) return null;
    pending.push(...routeEncounters.events());
    return contact;
  }
  function navigation(position) {
    const snapshot = status(),
      remaining = escort.snapshot().remainingDistance;
    let target = sites.beacon,
      targetName = "科考船求救信标";
    if (state.phase === "escort") {
      if (["departing", "waiting"].includes(transportStage)) {
        target = sites.rally;
        targetName = "船外集合点";
      } else if (
        pausedForEscort ||
        repairHold ||
        routeEncounters.holdCapsule() ||
        remaining < 0.1
      ) {
        target = repairHold ? sites.refuge : escort.position;
        targetName = repairHold ? "中途维修站" : "救生舱";
      } else if (remaining < 100) {
        target =
          art.reception?.playerReceivingPoint ||
          sites.rendezvous.clone().add(new THREE.Vector3(0, 0, -12));
        targetName = "接应站侧泊区";
      } else {
        target = escort.nextWaypoint?.() || sites.rendezvous;
        targetName = "固定撤离航路";
      }
    }
    const markers = [
      { position: escort.position, role: "pod", name: "救生舱" },
      { position: sites.rally, role: "rally", name: "船外集合点" },
      { position: sites.refuge, role: "repair", name: "中途维修站" },
      { position: sites.rendezvous, role: "destination", name: "撤离接应站" },
      ...snapshot.encounter.threats.map((t) => ({
        position: t.position,
        role: "ambush",
        name: t.name,
      })),
    ];
    return {
      active: alive && !["idle", "rescued", "failed"].includes(state.phase),
      stage: state.phase === "escort" ? transportStage : state.phase,
      target,
      targetName,
      destination: sites.rendezvous,
      destinationName: "撤离接应站",
      podPosition: escort.position,
      route: evacuationRoute,
      routeProgress: snapshot.routeProgress,
      departureProgress: snapshot.departureProgress,
      departureRemainingDistance:
        transportStage === "departing" ? remaining : 0,
      remainingDistance:
        transportStage === "evacuating" ? remaining : evacuationLength,
      podDistance: position.distanceTo(escort.position),
      pausedForEscort,
      waitingForEscort: transportStage === "waiting" || pausedForEscort,
      escortStopDistance: R.escortRadius,
      meetingRadius: R.meetingRadius,
      integrity: state.integrity,
      repairHold,
      blocked: escort.snapshot().blocked,
      damaged: state.clock - lastHitClock < 1.5,
      encounter: snapshot.encounter,
      markers,
    };
  }
  function bodyColliders() {
    return europaRescueCapsuleColliders(escort, {
      phase: state.phase,
      includeDocked: true,
    });
  }
  function beginEntityMotion(entity) {
    contactGuard.begin(entity, escort, {
      phase: state.phase,
      includeDocked: true,
    });
  }
  function constrainEntity(entity, previous, validatePosition) {
    if (entity.hiddenFor > 0) {
      contactGuard.release(entity);
      return false;
    }
    const reach =
      entity.species.length * 0.85 +
      10 +
      previous.distanceTo(entity.mesh.position) +
      escort.previous.distanceTo(escort.position);
    if (
      !entity.mesh.userData.ordinaryBody ||
      entity.species.length < 8 ||
      (entity.mesh.position.distanceToSquared(escort.position) >
        reach * reach &&
        previous.distanceToSquared(escort.previous) > reach * reach)
    )
      return false;
    const contact = contactGuard.resolve(entity, escort, {
      phase: state.phase,
      includeDocked: true,
      validatePosition,
    });
    if (!contact.blocked) return false;
    if (
      contact.captureMissing &&
      !contact.requiresCapsuleStop &&
      !contact.worldRejected
    )
      entity.mesh.position.copy(contact.position);
    if (contact.requiresCapsuleStop) {
      escort.position.copy(escort.previous);
      escort.forward.copy(escort.previousForward);
    }
    return true;
  }
  function hint(player) {
    switch (state.phase) {
      case "defend":
        return message`营救倒计时 ${Math.ceil(state.remaining)}秒 · 击败辉渊巡狩者`;
      case "boarding":
        return "船员准备启动救生舱 · 守卫被击败后自动出舱";
      case "escort":
        if (transportStage === "departing")
          return escort.snapshot().blocked
            ? "救生舱出舱受阻 · 请让开通路并前往青色会合点"
            : "救生舱正在自动出舱 · 前往船外青色会合点接应";
        if (transportStage === "waiting")
          return "救生舱等待会合 · 靠近青色集合点后沿固定航路出发";
        if (repairHold) return "救生舱停靠维修站 · 靠近进行一次自动维修";
        if (pausedForEscort)
          return message`救生舱正在等候 · 返回${R.escortRadius * (EUROPA_WORLD.displayDepthScale || 4)}米护航范围`;
        if (
          routeEncounters.holdCapsule() &&
          routeEncounters.snapshot().threatCount > 0
        )
          return "前方猎食者伏击 · 冲刺迎头拦截，保护救生舱";
        if (escort.snapshot().remainingDistance < 0.1)
          return "已抵达撤离接应站 · 靠近救生舱完成接应";
        return escort.snapshot().blocked || escort.snapshot().disconnected
          ? "救生舱前方受阻 · 请让开青色航道，在侧面护航"
          : "沿固定撤离航线护航 · 救生舱会自动驶向接应站";
      case "rescued":
        return "船员已安全接应 · 成长至30米并击败三位领主";
      case "failed":
        return "船员营救失败 · 本局无法通关，请重新开始";
      default:
        return nearest < 100
          ? player.length < 25
            ? "发现求救信标 · 25米后可启动营救"
            : "靠近求救信标并按住缓游，或反击船首领主启动营救"
          : null;
    }
  }
  function waypoints() {
    if (["rescued", "failed"].includes(state.phase)) return [];
    if (state.phase === "idle")
      return [
        { ...sites.beacon, rescue: true, name: "科考船求救信标", open: false },
      ];
    return navigation(escort.position).markers.map((m) => ({
      ...m.position,
      rescue: true,
      role: m.role,
      name: m.name,
      open: false,
    }));
  }
  function update(time, dt = 0, reducedMotion = false) {
    if (disposed) return;
    if (!released) orientation.copy(art.dockQuaternion);
    else {
      targetOrientation.setFromUnitVectors(axis, escort.forward);
      if (dt > 0) orientation.rotateTowards(targetOrientation, dt * 1.5);
      visualForward.copy(axis).applyQuaternion(orientation);
      alignOrientation.setFromUnitVectors(visualForward, escort.forward);
      orientation.premultiply(alignOrientation);
    }
    art.update(state, {
      time,
      capsulePosition: escort.position,
      capsuleQuaternion: orientation,
      reducedMotion,
      dt,
      active: alive,
      motion: measureEuropaRescueMotion({
        previous: escort.previous,
        position: escort.position,
        dt,
        phase: state.phase,
        active: alive,
      }),
      boardingProgress:
        state.phase === "boarding" ? Math.min(1, hold / 0.5) : 0,
      transportStage,
      releaseProgress: released ? 1 - releaseWarmup / releaseSeconds : 0,
    });
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    routeEncounters.reset();
    selected.clear();
    contactGuard.reset();
    dynamicBodies.length = 0;
    pending.length = 0;
    escort.stop();
    art.dispose();
  }
  reset();
  return {
    state,
    art,
    sites,
    escort,
    get status() {
      return status();
    },
    get selected() {
      return selected;
    },
    get visible() {
      return state.phase !== "idle" || nearest < 100;
    },
    reset,
    beforeEntities,
    step,
    bite,
    intercept,
    navigation,
    intent: (entity) =>
      alive && state.phase === "escort" && transportStage === "evacuating"
        ? routeEncounters.intent(entity)
        : null,
    bodyColliders,
    constrainEntity,
    beginEntityMotion,
    hint,
    waypoints,
    update,
    prepareMaterials: art.prepareMaterials,
    dispose,
  };
}
