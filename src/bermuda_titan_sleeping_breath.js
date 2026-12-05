import * as T from "three";
import { bodyOffsets } from "./collision.js";

export const TITAN_SLEEP_BREATH = Object.freeze({
  audibleRange: 105,
  warning: 2.25,
  followupWarning: 1.7,
  lockWindow: 0.95,
  shotRest: 0.45,
  radius: 1.35,
  speed: 23,
  gravity: 1.7,
  jetDecay: 0.31,
  range: 127,
  damage: 20,
  exhaleDuration: 1.65,
});

const settings = TITAN_SLEEP_BREATH;
const v = (point) => new T.Vector3().copy(point);
const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;

function sleepingBreathVisuals(parent) {
  const root = new T.Group();
  parent.add(root);
  root.name = "titan_sleeping_breath";
  const stone = new T.IcosahedronGeometry(1, 2);
  const surface = stone.attributes.position,
    colors = [];
  const basalt = new T.Color(0x713b25),
    core = new T.Color(0xff9d32),
    c = new T.Color();
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i),
      y = surface.getY(i),
      z = surface.getZ(i);
    const fracture = Math.abs(
      Math.sin(4.8 * x + 2.1 * y + 1.5 * Math.cos(4.3 * z)) *
        Math.sin(3.2 * y - 4.2 * z),
    );
    c.copy(core).lerp(basalt, smooth(fracture, 0.04, 0.45));
    colors.push(c.r, c.g, c.b);
  }
  stone.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const stoneMat = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const embers = Array.from({ length: 3 }, (_, i) => {
    const ember = new T.Mesh(stone, stoneMat);
    ember.name = i ? "titan_sleep_ember_" + (i + 1) : "titan_sleep_ember";
    ember.visible = false;
    root.add(ember);
    return ember;
  });
  const mote = new T.IcosahedronGeometry(1, 1);
  const sparks = new T.MeshBasicMaterial({
    color: 0xff9a3d,
    toneMapped: false,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const mist = new T.MeshBasicMaterial({
    color: 0xb5d6c8,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const object = new T.Object3D(),
    axis = new T.Vector3(0, 0, 1),
    dir = new T.Vector3();
  function instances(name, count, material) {
    const mesh = new T.InstancedMesh(mote, material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  const exhalation = instances("titan_sleep_exhalation", 12, mist);
  const sparksMesh = instances("titan_sleep_mouth_sparks", 7, sparks);
  const trails = instances("titan_sleep_flight_sparks", 21, sparks);
  const impact = instances("titan_sleep_impact", 33, mist);
  const motes = (mesh, evaluate) => {
    for (let i = 0; i < mesh.count; i++) {
      evaluate(i);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  function update(s, mouth, direction) {
    const warning = s.phase === "warning";
    root.visible = s.exhale > 0 || s.phase !== "idle";
    if (!root.visible) return;
    exhalation.visible = s.exhale > 0;
    if (exhalation.visible) {
      const age = s.breathAge / settings.exhaleDuration;
      exhalation.position.copy(mouth);
      exhalation.quaternion.setFromUnitVectors(
        axis,
        dir.copy(direction).normalize(),
      );
      motes(exhalation, (i) => {
        const t = clamp((age - i * 0.038) * 1.45, 0, 1),
          angle = i * 2.4;
        object.position.set(
          Math.cos(angle) * (0.5 + 1.9 * t),
          Math.sin(angle) * (0.4 + t) + 3.2 * t * t,
          0.7 + t * (8 + i * 0.34),
        );
        object.scale.setScalar((0.13 + 0.33 * t) * Math.sin(Math.PI * t));
      });
    }
    sparksMesh.visible = warning;
    if (warning) {
      sparksMesh.position.copy(mouth);
      const strength = 0.3 + 0.7 * smooth(s.age, 0, s.warningDuration);
      motes(sparksMesh, (i) => {
        const t = (s.age * 0.8 + i / 7) % 1,
          angle = i * 2.4;
        const timeAhead = 0.035 + (s.locked ? 0.62 : 0.36) * t;
        const jet =
          settings.jetDecay * (1 - Math.exp(-timeAhead / settings.jetDecay));
        object.position
          .copy(s.direction)
          .multiplyScalar((timeAhead - jet) * settings.speed)
          .addScaledVector(direction, jet * settings.speed);
        object.position.x += Math.cos(angle) * (0.25 + 0.5 * t);
        object.position.z += Math.sin(angle) * (0.25 + 0.5 * t);
        object.position.y +=
          t * t - 0.5 * settings.gravity * timeAhead * timeAhead;
        object.scale.setScalar(
          (s.locked ? 0.72 : 0.53) * strength * Math.sin(Math.PI * t),
        );
      });
    }
    trails.count = 0;
    impact.count = 0;
    for (let n = 0; n < s.shots.length; n++) {
      const shot = s.shots[n],
        ember = embers[n];
      ember.visible = shot.phase === "flight";
      if (ember.visible) {
        ember.position.copy(shot.position);
        ember.scale.setScalar(settings.radius);
        ember.rotation.set(shot.age * 1.6, shot.age * 2.2, n + 0.15);
        dir.copy(shot.velocity).normalize();
        for (let i = 0; i < 7; i++) {
          const t = (shot.age * 1.9 + i / 7) % 1,
            angle = i * 2.4;
          object.position.copy(shot.position).addScaledVector(dir, -4 * t);
          object.position.x += Math.cos(angle) * t;
          object.position.y += t * t;
          object.position.z += Math.sin(angle) * t;
          object.scale.setScalar(0.34 * Math.sin(Math.PI * t));
          object.updateMatrix();
          trails.setMatrixAt(trails.count++, object.matrix);
        }
      } else if (shot.phase === "impact") {
        const t = clamp(shot.age / 0.8, 0, 1);
        for (let i = 0; i < 11; i++) {
          const angle = i * 2.4;
          object.position.copy(shot.position);
          object.position.x += Math.cos(angle) * t * (1 + (i % 3));
          object.position.y += t * (2 + (i % 4));
          object.position.z += Math.sin(angle) * t * (1 + (i % 3));
          object.scale.setScalar((0.22 + 0.55 * t) * (1 - t * t));
          object.updateMatrix();
          impact.setMatrixAt(impact.count++, object.matrix);
        }
      }
    }
    for (const mesh of [trails, impact]) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    root,
    update,
    dispose() {
      root.removeFromParent();
      for (const m of [exhalation, sparksMesh, trails, impact]) m.dispose();
      for (const r of [stone, mote, stoneMat, sparks, mist]) r.dispose();
    },
  };
}

// Continuous relative-time sweep of the glowing stone and the player's normal body spheres.
function bodyHitFraction(from, to, previous, position, body, limit, obstruct) {
  const radius = body.radius ?? Math.max(0.65, (body.length ?? 3) * 0.13);
  const bodyReach =
    settings.radius + Math.max(radius, (body.length ?? 0) * 0.5);
  for (const axis of ["x", "y", "z"]) {
    if (
      Math.min(from[axis], to[axis]) >
        Math.max(previous[axis], position[axis]) + bodyReach ||
      Math.max(from[axis], to[axis]) <
        Math.min(previous[axis], position[axis]) - bodyReach
    )
      return Infinity;
  }
  const before = bodyOffsets({
    ...body,
    radius,
    forward: body.previousForward ?? body.forward,
  });
  const after = bodyOffsets({ ...body, radius });
  const sum = radius + settings.radius;
  let earliest = Infinity;
  for (let i = 0; i < after.length; i++) {
    const oldCenter = v(previous).add(before[i]),
      newCenter = v(position).add(after[i]);
    const a = oldCenter.clone().sub(from),
      d = newCenter.clone().sub(to).sub(a);
    const c = a.lengthSq() - sum * sum;
    let t = 0;
    if (c > 0) {
      const speed = d.lengthSq(),
        b = a.dot(d),
        disc = b * b - speed * c;
      if (speed <= 1e-10 || b >= 0 || disc < 0) continue;
      t = (-b - Math.sqrt(disc)) / speed;
    }
    if (t < 0 || t > limit || t >= earliest) continue;
    const contact = v(from).lerp(to, t),
      surfaceCenter = oldCenter.lerp(newCenter, t);
    // Even a grazing limb or a backlit silhouette must be on the same side of a thin wall.
    if (!obstruct(contact, surfaceCenter, 0.025, { originGrace: false }))
      earliest = t;
  }
  return earliest;
}

// Predict only during the telegraph. The locked point is a water coordinate; after
// release the ember has ordinary gravity and never turns to follow the swimmer.
function aimAtPlayer(
  origin,
  nozzle,
  position,
  motion,
  lockAhead,
  aimPoint,
  direction,
) {
  const displacement = v(position).sub(origin);
  let travel = displacement.length() / settings.speed;
  const aim = new T.Vector3();
  for (let i = 0; i < 4; i++) {
    aim
      .copy(motion)
      .multiplyScalar(travel + lockAhead)
      .clampLength(0, 32);
    aimPoint.copy(position).add(aim);
    const jetTime =
      settings.jetDecay * (1 - Math.exp(-travel / settings.jetDecay));
    aim
      .subVectors(aimPoint, origin)
      .addScaledVector(nozzle, -settings.speed * jetTime);
    aim.y += 0.5 * settings.gravity * travel * travel;
    travel = aim.length() / settings.speed + jetTime;
  }
  if (aim.lengthSq() > 1e-8) direction.copy(aim).normalize();
}

function advanceShot(shot, elapsed, previous, position, body, obstruct) {
  shot.age += elapsed;
  if (shot.phase === "impact") {
    if (shot.age >= 0.8) shot.phase = "idle";
    return null;
  }
  // The first impulse carries each stone out between the lips before the curved
  // mouth jet loses its force. Both velocities are fixed at release, including for side shots.
  const jetBefore = Math.exp(-(shot.age - elapsed) / settings.jetDecay);
  const jetAfter = Math.exp(-shot.age / settings.jetDecay);
  const next = shot.position
    .clone()
    .addScaledVector(shot.course, elapsed)
    .addScaledVector(shot.jetDelta, settings.jetDecay * (jetBefore - jetAfter));
  next.y -= 0.5 * settings.gravity * elapsed * elapsed;
  shot.course.y -= settings.gravity * elapsed;
  shot.velocity.copy(shot.course).addScaledVector(shot.jetDelta, jetAfter);
  const length = shot.position.distanceTo(next);
  // Only the initial two metres clear the emitting skin; rock and bed block the entire path.
  let barrier;
  const graceLength = clamp(2 - shot.distance, 0, length);
  if (graceLength > 0) {
    const first = shot.position.clone().lerp(next, graceLength / length);
    barrier = obstruct(shot.position, first, settings.radius, {
      originGrace: true,
    })?.distance;
    if (barrier === undefined && graceLength < length) {
      const hit = obstruct(first, next, settings.radius, {
        originGrace: false,
      });
      if (hit) barrier = graceLength + hit.distance;
    }
  } else
    barrier = obstruct(shot.position, next, settings.radius, {
      originGrace: false,
    })?.distance;
  const wall = barrier === undefined ? Infinity : clamp(barrier / length, 0, 1);
  const limit = clamp((settings.range - shot.distance) / length, 0, 1);
  const hit = bodyHitFraction(
    shot.position,
    next,
    previous,
    position,
    body,
    Math.min(limit, wall),
    obstruct,
  );
  if (
    hit < wall ||
    wall !== Infinity ||
    shot.distance + length >= settings.range
  ) {
    shot.position.lerp(next, Math.min(hit, wall, limit));
    shot.phase = "impact";
    shot.age = 0;
    if (hit < wall)
      return {
        kind: "sleep_fireball_hit",
        damage: settings.damage,
        position: shot.position.clone(),
        shotIndex: shot.shotIndex,
      };
  } else {
    shot.position.copy(next);
    shot.distance += length;
  }
  return null;
}

export function createTitanSleepingBreath(
  parent,
  { obstruct = () => null } = {},
) {
  const visuals = sleepingBreathVisuals(parent);
  const shots = Array.from({ length: 3 }, () => ({
    phase: "idle",
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    course: new T.Vector3(),
    jetDelta: new T.Vector3(),
    age: 0,
    distance: 0,
    shotIndex: 0,
  }));
  const s = {
    phase: "idle",
    age: 0,
    breathAge: Infinity,
    exhale: 0,
    position: new T.Vector3(),
    direction: new T.Vector3(1, 0, 0),
    velocity: new T.Vector3(),
    lockedPoint: new T.Vector3(),
    locked: false,
    shotIndex: 0,
    volleySize: 0,
    warningDuration: settings.warning,
    shots,
  };
  let seed,
    untilSnore,
    untilVolley,
    untilNextShot,
    warningAge,
    priorState = null,
    latest = null;
  const motion = new T.Vector3(),
    velocitySample = new T.Vector3();
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function cancelVolley() {
    s.shotIndex = s.volleySize = 0;
    warningAge = -1;
    untilNextShot = 0;
    s.locked = false;
  }
  function stop() {
    cancelVolley();
    latest = null;
    s.phase = "idle";
    s.breathAge = Infinity;
    s.age = s.exhale = 0;
    for (const shot of shots) shot.phase = "idle";
    motion.set(0, 0, 0);
    visuals.root.visible = false;
    if (priorState) {
      priorState.sleepExhale = 0;
      priorState.sleepCough = 0;
    }
  }
  function reset(initial = 1) {
    stop();
    seed = initial >>> 0;
    untilSnore = 0.55;
    untilVolley = 4 + rand() * 1.5;
  }
  reset();
  function step(
    dt,
    {
      active = true,
      state,
      mouth,
      direction,
      position,
      previous = position,
      body = {},
      nearLair = true,
    } = {},
  ) {
    if (!active) return [];
    priorState = state;
    if (
      !state?.sleeping ||
      state.relicHeld ||
      state.entombed ||
      state.secured ||
      !mouth ||
      !position ||
      !direction
    ) {
      stop();
      return [];
    }
    if (!Number.isFinite(dt) || dt <= 0) return [];
    const range = v(position).distanceTo(mouth),
      near = nearLair && range < settings.audibleRange;
    if (!near) {
      if (s.volleySize) untilVolley = 9;
      cancelVolley();
      untilSnore = Math.min(untilSnore, 0.85);
      if (shots.every((shot) => shot.phase === "idle")) {
        stop();
        return [];
      }
    }
    const elapsed = Math.min(dt, 0.25),
      events = [];
    velocitySample
      .subVectors(position, previous)
      .divideScalar(dt)
      .clampLength(0, 13);
    motion.lerp(velocitySample, 1 - Math.exp(-6 * elapsed));
    for (const shot of shots) {
      if (shot.phase === "idle") continue;
      const hit = advanceShot(
        shot,
        elapsed,
        previous,
        position,
        body,
        obstruct,
      );
      if (hit) events.push(hit);
    }
    s.breathAge += elapsed;
    if (near) {
      untilSnore -= elapsed;
      untilVolley -= elapsed;
      if (untilSnore <= 0 && !s.volleySize) {
        s.breathAge = 0;
        untilSnore = 5.4 + rand() * 1.4;
        events.push({
          kind: "sleep_snore",
          strength: 1 - smooth(range, 18, settings.audibleRange),
        });
        if (untilVolley <= 0) {
          s.volleySize = rand() < 0.5 ? 2 : 3;
          s.shotIndex = 0;
          untilNextShot = 0;
        }
      }
      if (s.volleySize && warningAge < 0) {
        untilNextShot -= elapsed;
        if (untilNextShot <= 0) {
          s.shotIndex++;
          s.warningDuration =
            s.shotIndex === 1 ? settings.warning : settings.followupWarning;
          warningAge = 0;
          s.locked = false;
          s.direction.copy(direction).normalize();
          events.push({
            kind: "sleep_fireball_warning",
            shotIndex: s.shotIndex,
            volleySize: s.volleySize,
          });
        }
      }
      if (warningAge >= 0) {
        warningAge += elapsed;
        if (!s.locked) {
          aimAtPlayer(
            mouth,
            direction,
            position,
            motion,
            Math.max(0, s.warningDuration - warningAge),
            s.lockedPoint,
            s.direction,
          );
          if (warningAge >= s.warningDuration - settings.lockWindow)
            s.locked = true;
        }
        if (warningAge >= s.warningDuration) {
          // A burst contains at most three stones. The quiet interval exceeds their maximum lifetime.
          latest = shots[s.shotIndex - 1];
          latest.phase = "flight";
          latest.age = latest.distance = 0;
          latest.shotIndex = s.shotIndex;
          latest.position.copy(mouth);
          latest.course.copy(s.direction).multiplyScalar(settings.speed);
          latest.velocity
            .copy(direction)
            .normalize()
            .multiplyScalar(settings.speed);
          latest.jetDelta.subVectors(latest.velocity, latest.course);
          events.push({
            kind: "sleep_fireball_launched",
            shotIndex: s.shotIndex,
            volleySize: s.volleySize,
          });
          warningAge = -1;
          s.locked = false;
          if (s.shotIndex === s.volleySize) {
            s.volleySize = 0;
            untilVolley = 9 + rand() * 3;
          } else untilNextShot = settings.shotRest;
        }
      }
    }
    const visibleShot =
      latest && latest.phase !== "idle"
        ? latest
        : shots.find((shot) => shot.phase !== "idle");
    s.phase = warningAge >= 0 ? "warning" : (visibleShot?.phase ?? "idle");
    s.age = warningAge >= 0 ? warningAge : (visibleShot?.age ?? 0);
    if (visibleShot) {
      s.position.copy(visibleShot.position);
      s.velocity.copy(visibleShot.velocity);
    }
    s.exhale =
      s.breathAge >= settings.exhaleDuration
        ? 0
        : Math.sin((Math.PI * s.breathAge) / settings.exhaleDuration);
    state.sleepExhale = s.exhale;
    state.sleepCough =
      warningAge >= 0
        ? smooth(warningAge, 0, s.warningDuration)
        : latest?.phase === "flight"
          ? 1 - smooth(latest.age, 0, 0.6)
          : 0;
    visuals.update(s, mouth, direction);
    return events;
  }
  return {
    root: visuals.root,
    snapshot: s,
    step,
    reset,
    dispose() {
      stop();
      visuals.dispose();
    },
  };
}
