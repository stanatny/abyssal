import * as T from "three";
import { AMAZON_STALKER as C } from "./amazon_stalker_rules.js";

const finitePoint = (p) =>
  p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const DIRECTIONS = [
  "前方",
  "右前",
  "右侧",
  "右后",
  "后方",
  "左后",
  "左侧",
  "左前",
];

/** 玩家自己的观察记忆；从不读取怪物保存的玩家最后目击点。快照为复用的只读借用值。 */
export function createAmazonStalkerObservation() {
  const points = Array.from({ length: 3 }, () => new T.Vector3());
  const bodyPoint = new T.Vector3(),
    projected = new T.Vector3();
  const point = { x: 0, y: 0, z: 0 };
  const result = { position: point };
  let region,
    identity,
    lastNow = -Infinity,
    nextVisualAt = -Infinity;
  let observedAt = null,
    observedSource = null,
    visualVisible = false,
    snapshot = null;
  const diagnostics = { visualChecks: 0 };
  const reset = () => {
    region = identity = undefined;
    lastNow = nextVisualAt = -Infinity;
    observedAt = observedSource = null;
    visualVisible = false;
    snapshot = null;
    diagnostics.visualChecks = 0;
  };
  const observe = (location, now, source) => {
    point.x = location.x;
    point.y = location.y;
    point.z = location.z;
    observedAt = now;
    observedSource = source;
  };
  return {
    reset,
    dispose: reset,
    diagnostics,
    get snapshot() {
      return snapshot;
    },
    update({
      now,
      regionId = "amazon",
      roundActive = true,
      sampling = true,
      stalker,
      position,
      forward,
      camera,
      contacts = [],
      sonarActive = false,
      pursuitSignal = false,
      blocked = () => true,
      visualRange = 0,
    } = {}) {
      const actor = Array.isArray(stalker?.actors)
        ? stalker.actors[0]
        : stalker;
      if (
        !roundActive ||
        regionId !== "amazon" ||
        !actor ||
        actor.enabled === false ||
        actor.prepared !== true ||
        !finitePoint(position) ||
        !Number.isFinite(now) ||
        now < 0
      ) {
        reset();
        return null;
      }
      if (region !== regionId || identity !== actor || now < lastNow) {
        reset();
        region = regionId;
        identity = actor;
      }
      lastNow = now;
      // 暂停不把未采样解释成丢失信号，也不推进记忆的时间。
      if (!sampling) return snapshot;
      let live = false,
        source = null;
      const echo =
        sonarActive &&
        contacts.find(
          (c) =>
            c.unkillable === true &&
            c.kind === actor.species?.kind &&
            (c.ownerId === actor.id || c.id === `threat-${actor.id}`) &&
            finitePoint(c.position),
        );
      if (echo) {
        observe(echo.position, now, "sonar");
        live = true;
        source = "sonar";
        visualVisible = false;
      } else if (
        pursuitSignal &&
        actor.state?.phase === "chase" &&
        !actor.state.safe &&
        !actor.state.concealed &&
        finitePoint(actor.mesh?.position) &&
        Math.hypot(
          actor.mesh.position.x - position.x,
          actor.mesh.position.y - position.y,
          actor.mesh.position.z - position.z,
        ) <= C.sightRange
      ) {
        observe(actor.mesh.position, now, "pursuit");
        live = true;
        source = "pursuit";
        visualVisible = false;
      } else {
        if (now >= nextVisualAt) {
          nextVisualAt = now + 0.25;
          visualVisible = false;
          diagnostics.visualChecks++;
          if (camera && actor.mesh?.visible !== false && visualRange > 0) {
            camera.updateMatrixWorld(true);
            let count = 0;
            if (actor.mesh?.userData.getAttackAnchors)
              count = actor.mesh.userData.getAttackAnchors(points).length;
            const bodies = actor.bodyColliders?.();
            const body = bodies?.[0];
            const validBody = body && finitePoint(body);
            if (validBody) bodyPoint.set(body.x, body.y, body.z);
            for (let i = 0; i < count + (validBody ? 1 : 0); i++) {
              const anchor = i < count ? points[i] : bodyPoint;
              if (
                !finitePoint(anchor) ||
                Math.hypot(
                  anchor.x - position.x,
                  anchor.y - position.y,
                  anchor.z - position.z,
                ) > visualRange
              )
                continue;
              projected.copy(anchor).project(camera);
              if (
                !finitePoint(projected) ||
                Math.abs(projected.x) > 1 ||
                Math.abs(projected.y) > 1 ||
                projected.z < -1 ||
                projected.z > 1 ||
                blocked(position, anchor)
              )
                continue;
              observe(anchor, now, "visual");
              visualVisible = true;
              break;
            }
          }
        }
        live = visualVisible && observedSource === "visual";
        source = live ? "visual" : "last_known";
      }
      if (observedAt === null) return null;
      const dx = point.x - position.x,
        dy = point.y - position.y,
        dz = point.z - position.z;
      const forwardX = Number.isFinite(forward?.x) ? forward.x : 0;
      const forwardZ = Number.isFinite(forward?.z) ? forward.z : 0;
      const horizontal = Math.hypot(forwardX, forwardZ);
      const fx = horizontal > 1e-6 ? forwardX / horizontal : 0;
      const fz = horizontal > 1e-6 ? forwardZ / horizontal : -1;
      const bearing = Math.atan2(-dx * fz + dz * fx, dx * fx + dz * fz);
      result.regionId = regionId;
      result.id = actor.id;
      result.kind = actor.species?.kind;
      result.label = actor.species?.label;
      result.length = actor.species?.length;
      result.observedAt = observedAt;
      result.observedSource = observedSource;
      result.age = Math.max(0, now - observedAt);
      result.live = live;
      result.source = source;
      result.bearing = bearing;
      result.direction =
        DIRECTIONS[(Math.round(bearing / (Math.PI / 4)) + 8) % 8];
      result.elevation = dy > 12 ? "上方" : dy < -12 ? "下方" : "同层";
      result.distance = Math.hypot(dx, dy, dz);
      result.verticalOffset = dy;
      snapshot = result;
      return snapshot;
    },
  };
}
