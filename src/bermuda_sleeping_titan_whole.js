import * as THREE from "three";
import { bermudaTitanJawHollow } from "./bermuda_terrain.js";
import { createBermudaTitanColossus } from "./bermuda_titan_colossus.js";
import { createBermudaTitanPawRock } from "./bermuda_titan_paw_rock.js";
import { bodyRadius, bodyOffsets, isPositionBlocked } from "./collision.js";
import { queryStaticColliders } from "./static_collider_grid.js";

/** The volcanic colossus and its guarding wrist share the same rock shelf and pose space. */
export function createBermudaSleepingWholeTitan(parent, { heightAt }) {
  const root = new THREE.Group();
  root.name = "bermuda_colossal_sleeping_titan";
  parent.add(root);
  const width = 280,
    rotation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -Math.PI / 2,
    ),
    // The wrist and crystal are registered to the established southern approach.
    // Body dimensions come from the new mesh in this frame, not a uniform size multiplier.
    center = new THREE.Vector3(-290, -586.237816154347, -1590),
    front = createBermudaTitanColossus(root, {
      width,
      position: center,
      rotation,
    }),
    colliders = [],
    worldCache = new Map(),
    mouth = new THREE.Vector3(),
    throat = new THREE.Vector3(),
    aperture = { halfWidth: 0, halfHeight: 0 },
    direction = new THREE.Vector3(),
    relicQuaternion = new THREE.Quaternion();
  function worldContact(contact) {
    // The authored transform points local -Z east. Only sphere centers and
    // radii change when a rigid skin patch is expressed in world units.
    return {
      ...contact,
      x: center.x - contact.z * width,
      y: center.y + contact.y * width,
      z: center.z + contact.x * width,
      radius: contact.radius * width,
      titanBreathIgnore: true,
    };
  }
  const setGuardPose = (state) => front.setGuard(state.guardAmount ?? 1),
    treasureRock = createBermudaTitanPawRock(root, {
      near: front.near,
      pose: front.root,
      setPose: setGuardPose,
      heightAt,
      jawHollow: bermudaTitanJawHollow,
    });
  for (const c of treasureRock.contacts) colliders.push(c);
  const relicPoint = treasureRock.relicPoint,
    ray = new THREE.Raycaster(),
    inverse = new THREE.Matrix4(),
    localStart = new THREE.Vector3(),
    localEnd = new THREE.Vector3();
  const movingWorldBounds = front.dynamicBounds
    .clone()
    .applyMatrix4(front.root.matrixWorld);
  // A maximum-length adult can approach the southern wrist from seventeen metres
  // out, descending five degrees toward the visible lip of the crystal.
  const localDock = new THREE.Vector3(-0.1733798, -0.09330924, -0.32714286),
    localForward = new THREE.Vector3(
      Math.cos(Math.PI / 36),
      -Math.sin(Math.PI / 36),
      0,
    ),
    localWait = localDock.clone().addScaledVector(localForward, -17 / width),
    collectionDock = localDock.clone().applyMatrix4(front.root.matrixWorld),
    waitPoint = localWait.clone().applyMatrix4(front.root.matrixWorld),
    approachPoint = waitPoint.clone(),
    approachForward = localForward
      .clone()
      .transformDirection(front.root.matrixWorld),
    turnPoint = null,
    retreatPoint = null,
    retreatForward = approachForward.clone();
  let disposed = false,
    guard = 1;
  function syncAnchors() {
    const pose = front.getMouthPose();
    mouth.copy(pose.position);
    throat.copy(pose.throat);
    Object.assign(aperture, pose.aperture);
    direction.copy(pose.direction);
    front.root.getWorldQuaternion(relicQuaternion);
  }
  syncAnchors();
  function dynamicContacts(
    start,
    end = start,
    { radius = 0, padding = 0, segment = true } = {},
  ) {
    if (disposed) return [];
    const margin = padding + Math.sqrt(3) * radius + 1e-5;
    if (
      Math.max(start.x, end.x) + margin < movingWorldBounds.min.x ||
      Math.min(start.x, end.x) - margin > movingWorldBounds.max.x ||
      Math.max(start.z, end.z) + margin < movingWorldBounds.min.z ||
      Math.min(start.z, end.z) - margin > movingWorldBounds.max.z ||
      (Number.isFinite(start.y) &&
        Number.isFinite(end.y) &&
        (Math.max(start.y, end.y) + margin < movingWorldBounds.min.y ||
          Math.min(start.y, end.y) - margin > movingWorldBounds.max.y))
    )
      return [];
    inverse.copy(front.root.matrixWorld).invert();
    const useY = Number.isFinite(start.y) && Number.isFinite(end.y);
    if (!segment) {
      const box = new THREE.Box3();
      for (const x of [start.x, end.x])
        for (const y of useY ? [start.y, end.y] : [center.y])
          for (const z of [start.z, end.z])
            box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(inverse));
      localStart.copy(box.min);
      localEnd.copy(box.max);
    } else {
      localStart
        .set(start.x, useY ? start.y : center.y, start.z)
        .applyMatrix4(inverse);
      localEnd.set(end.x, useY ? end.y : center.y, end.z).applyMatrix4(inverse);
    }
    if (!useY) {
      localStart.y = NaN;
      localEnd.y = NaN;
    }
    const options = {
      radius: radius / width,
      padding: padding / width,
      segment,
    };
    return front
      .queryDynamicContacts(localStart, localEnd, options)
      .map((c) => {
        const old = worldCache.get(c.index);
        if (old && old.source === c) return old.world;
        const world = worldContact(c);
        worldCache.set(c.index, { source: c, world });
        return world;
      });
  }
  function setPose(state = {}) {
    guard = state.guardAmount ?? 1;
    treasureRock.setGuardLight(guard, state.relicHeld);
    front.setGuard(guard);
    front.setWakeState(state);
    syncAnchors();
    root.userData.sleeping = state.sleeping !== false;
  }
  const prepare = (options) => front.prepare(options);
  root.userData.prepareMaterials = prepare;
  root.userData.sleeping = true;
  root.userData.routeStatus = "Southern wrist approach and north escape";
  return {
    root,
    front,
    near: front.near,
    far: front.far,
    pose: front.root,
    rearPose: null,
    rearNear: null,
    rearFar: null,
    bed: treasureRock.mesh,
    beds: [treasureRock],
    treasureRock,
    floorSurface: treasureRock.floorSurface,
    colliders,
    aperture,
    throat,
    mouth,
    direction,
    relicPoint,
    relicQuaternion,
    approachPoint,
    waitPoint,
    approachForward,
    collectionDock,
    turnPoint,
    retreatPoint,
    retreatForward,
    dynamicContacts,
    setPose,
    model: {
      source: "Bermuda volcanic colossus",
      width:
        front.asset.geometry.boundingBox.getSize(new THREE.Vector3()).z * width,
      oneContinuousBody: true,
      routeStatus: root.userData.routeStatus,
    },
    setBreathLean(yaw, pitch) {
      front.setBreathLean(yaw, pitch);
      syncAnchors();
    },
    canAccessRelic({
      position,
      intakePoint,
      relicPoint: target,
      surfacePoints,
      playerLength,
      forward,
      guardOpen,
      guardAmount,
    }) {
      const actualGuard = Number.isFinite(guardAmount) ? guardAmount : guard;
      if (!guardOpen || actualGuard > 1e-6) return false;
      front.setGuard(actualGuard);
      syncAnchors();
      const radius = bodyRadius(playerLength),
        extent = Math.max(
          ...bodyOffsets({ radius, length: playerLength, forward }).map((p) =>
            Math.hypot(p.x, p.y, p.z),
          ),
        ),
        fixed = queryStaticColliders(colliders, position, position, {
          radius,
          padding: extent,
        }),
        moving = dynamicContacts(position, position, {
          radius,
          padding: extent,
        });
      if (
        isPositionBlocked(position, {
          radius,
          length: playerLength,
          forward,
          colliders: [...fixed, ...moving],
        })
      )
        return false;
      if (new THREE.Vector3().copy(target).distanceTo(intakePoint) > 8.00001)
        return false;
      for (const point of surfacePoints?.length ? surfacePoints : [target]) {
        const delta = new THREE.Vector3().copy(point).sub(intakePoint),
          distance = delta.length();
        if (distance > 8.00001) continue;
        ray.set(new THREE.Vector3().copy(intakePoint), delta.normalize());
        ray.near = 0.01;
        ray.far = Math.max(0.01, distance - 0.0001);
        if (!ray.intersectObject(front.near, false).length) return true;
      }
      return false;
    },
    lightSources: [
      {
        position: mouth.clone().add(new THREE.Vector3(4, 10, 12)),
        color: 0x9ccbd3,
        intensity: 150,
        distance: 110,
      },
      {
        position: center.clone().add(new THREE.Vector3(-30, 18, 0)),
        color: 0x668da5,
        intensity: 60,
        distance: 90,
      },
    ],
    prepare,
    update(elapsed, position, state, { highQuality = true } = {}) {
      if (disposed) return;
      setPose(state);
      const distance = position.distanceTo(center);
      root.visible = distance < 650;
      front.update(elapsed, { distant: distance > (highQuality ? 340 : 250) });
      syncAnchors();
    },
    reset() {
      front.setBreathLean(0, 0);
      setPose();
      worldCache.clear();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      front.dispose();
      treasureRock.dispose();
      worldCache.clear();
      colliders.length = 0;
      root.clear();
      root.removeFromParent();
    },
  };
}
