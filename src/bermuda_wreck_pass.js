import {
  SHELF_PASS,
  leavingShelf,
  planShelfPass,
} from "./bermuda_shelf_pass.js";
import { createWreckSwim } from "./bermuda_wreck_swim.js";
import * as THREE from "three";
import { createCalderaSwimmer } from "./bermuda_caldera_swimmer.js";
import {
  BERMUDA_WRECK_PASS,
  bermudaWreckPassClear,
  canTriggerBermudaWreckPass,
  planBermudaWreckPass,
  sampleBermudaWreckPass,
} from "./bermuda_wreck_pass_rules.js";

/** 一轮一次的环境巨物；独立蒙皮实例不加入猎物、领主或碰撞列表。 */
export function createBermudaWreckPass(parent, options = {}) {
  const rules = BERMUDA_WRECK_PASS,
    root = new THREE.Group(),
    model = options.createModel
      ? options.createModel(rules.kind, rules.length, 791)
      : createCalderaSwimmer(rules.length, options.titan),
    focus = { position: new THREE.Vector3(), weight: 0 },
    previous = new THREE.Vector3(),
    direction = new THREE.Vector3(),
    previousCamera = new THREE.Vector3(),
    cameraStart = new THREE.Vector3(),
    velocity = new THREE.Vector3(),
    approach = {},
    projected = new THREE.Vector3(),
    localStart = new THREE.Vector3(),
    localEnd = new THREE.Vector3(),
    bounds = new THREE.Vector3(
      rules.halfLength,
      rules.halfHeight,
      rules.halfWidth,
    ),
    prior = {},
    forecast = Array.from({ length: 8 }, () => ({})),
    future = forecast[forecast.length - 1],
    horizon = 1.6,
    axis = new THREE.Vector3(0, 0, -1),
    sample = { position: [0, 0, 0], direction: [0, 0, -1] },
    state = {
      stage: "waiting",
      shelf: false,
      phase: 0,
      age: 0,
      lift: 0,
      rate: 1,
      visibility: 0,
      started: false,
      prepared: false,
      texturesReady: false,
    };
  root.name = "bermuda_wreck_giant_pass";
  root.visible = false;
  root.add(model);
  parent.add(root);
  // 工厂保留原资产；独立骨架和访客专用蒙皮副本随事件销毁。
  root.userData.environmentalOnly = true;
  model.userData.environmentalOnly = true;
  let swim = null;
  let task,
    disposed = false,
    hasPrevious = false,
    waitingAge = 0,
    retryAfter = 0,
    materialRetryAfter = 0,
    breakaway = null,
    swimTime = 0,
    pursuit = 1,
    fadeRate = 0,
    fadeProgress = 0,
    fadeFrom = 0,
    frameStep = 0,
    hasCamera = false,
    plan = null;

  // 把玩家或镜头的位置投影到该时刻鱼身的长、高、宽三根轴上。
  function localPoint(out, point, pose) {
    const [x, y, z] = pose.position,
      [dx, , dz] = pose.direction,
      px = point.x - x,
      pz = point.z - z;
    const along = px * dx + pz * dz,
      vertical = point.y - y;
    if (!pose.pitch) return out.set(along, vertical, pz * dx - px * dz);
    const c = Math.cos(pose.pitch),
      s = Math.sin(pose.pitch);
    return out.set(
      along * c + vertical * s,
      vertical * c - along * s,
      pz * dx - px * dz,
    );
  }

  // 对两帧之间的相对位移做三轴区间裁剪，覆盖镜头裁切点突变与高速穿越。
  function entryTime(start, end, padding) {
    let enter = 0,
      leave = 1;
    for (let i = 0; i < 3; i++) {
      const h = bounds.getComponent(i) + padding,
        a = start.getComponent(i),
        delta = end.getComponent(i) - a;
      if (Math.abs(delta) < 1e-8) {
        if (Math.abs(a) > h) return Infinity;
        continue;
      }
      const t0 = (-h - a) / delta,
        t1 = (h - a) / delta;
      enter = Math.max(enter, Math.min(t0, t1));
      leave = Math.min(leave, Math.max(t0, t1));
      if (enter > leave) return Infinity;
    }
    return enter;
  }

  function finish() {
    state.stage = "complete";
    root.visible = false;
    state.visibility = focus.weight = 0;
  }

  // 只看玩家的实际位移。提前覆盖下一次抬头的余量，镜头摇摆不会惊动巨鱼。
  function anticipate(position, radius) {
    if (breakaway || fadeRate || state.phase >= rules.departurePhase) return;
    velocity.subVectors(position, previous).divideScalar(frameStep);
    const speedSq = velocity.lengthSq();
    if ((speedSq < 16 ** 2 && velocity.y <= 2) || speedSq > 100 ** 2) return;
    localPoint(localStart, previous, prior);
    const along = THREE.MathUtils.clamp(
      localStart.x,
      -rules.halfLength,
      rules.halfLength,
    );
    projected
      .fromArray(prior.position)
      .addScaledVector(direction.fromArray(prior.direction), along);
    if (velocity.dot(projected.sub(previous)) <= 0) return;
    for (let i = 1; i <= 9; i++) {
      const t = i * 0.5;
      projected.copy(previous).addScaledVector(velocity, t);
      sampleBermudaWreckPass(plan, state.phase + t / rules.duration, approach);
      localPoint(localEnd, projected, approach);
      if (entryTime(localStart, localEnd, radius + 18) !== Infinity) {
        // 不横移出探过地形的走廊，也不追随玩家反复改向。仅从下方赶来时上浮。
        const y = prior.position[1];
        breakaway = {
          start: state.age,
          lift:
            previous.y < y - 12 ? THREE.MathUtils.clamp(-50 - y, 0, 100) : 0,
        };
        return;
      }
      localStart.copy(localEnd);
    }
  }

  // 同一条解析曲线用于实际移动和前视检测，升速与上浮在两端平滑衔接。
  function track(age, out) {
    if (plan.shelf) {
      // 预测也沿用加速积分，避免把短时喷射误判成会撞上尚未转身的鱼尾。
      const dt = age - state.age;
      const coast = THREE.MathUtils.smoothstep(state.phase, 0.39, 0.63);
      const target = 1 + (pursuit - 1) * (1 - 0.54 * coast);
      const rate = THREE.MathUtils.damp(state.rate, target, 4, dt);
      const travel = target * dt + (state.rate - rate) / 4;
      const phase = Math.min(1, state.phase + travel / SHELF_PASS.duration);
      sampleBermudaWreckPass(plan, phase, out);
      const d = out.direction;
      out.pitch = Math.asin(d[1]);
      const h = Math.hypot(d[0], d[2]);
      d[0] /= h;
      d[1] = 0;
      d[2] /= h;
      out.phase = phase;
      out.rate = rate;
      out.lift = 0;
      return;
    }
    const t = breakaway ? Math.max(0, age - breakaway.start) : 0;
    const ramp = Math.min(1, t / 2);
    // 积分 smoothstep，满速后每秒多走 1.45 秒的航程。
    const extra = 1.45 * (ramp ** 3 * (2 - ramp) + Math.max(0, t - 2));
    const phase = Math.min(1, (age + extra) / rules.duration);
    sampleBermudaWreckPass(plan, phase, out);
    out.lift = breakaway
      ? breakaway.lift * THREE.MathUtils.smoothstep(t, 0, 5.5)
      : 0;
    out.position[1] += out.lift;
    // 抬头时尾端也要留在原有的安全水层内，临近水面前回正。
    out.pitch = Math.min(
      0.13 * Math.sin(Math.PI * Math.min(1, t / 5.5)),
      out.lift / rules.halfLength,
      Math.max(0, -50 - out.position[1]) / rules.halfLength,
    );
    out.phase = phase;
    out.rate = 1 + 1.45 * THREE.MathUtils.smoothstep(ramp, 0, 1);
  }

  function guard(before, point, radius) {
    if (state.stage === "complete") return;
    localPoint(localStart, before, prior);
    localPoint(localEnd, point, sample);
    if (entryTime(localStart, localEnd, radius + 3) !== Infinity) {
      finish();
      return;
    }
    // 预判只启动一次淡出，回头或减速不再显形。硬边界另行逐帧检查。
    // 上浮时弧线中段可能比首尾连线更接近玩家。玩家和最终镜头复用每帧的分段预测。
    velocity.subVectors(point, before).divideScalar(frameStep);
    const segment = horizon / forecast.length;
    for (let i = 0; i < forecast.length; i++) {
      projected.copy(point).addScaledVector(velocity, (i + 1) * segment);
      localPoint(localStart, projected, forecast[i]);
      const hit = entryTime(localEnd, localStart, radius + 5);
      if (hit !== Infinity) {
        if (!fadeRate) {
          fadeRate = 1 / 1.45;
          fadeFrom = state.visibility;
        }
        const remaining = (i + hit) * segment;
        fadeRate = Math.max(
          fadeRate,
          (1 - fadeProgress) / Math.max(frameStep, remaining * 0.66),
        );
        return;
      }
      localEnd.copy(localStart);
    }
  }

  // 跟随镜头完成插值、地形及船体裁切后，再检查渲染帧将使用的实际位置。
  function guardCamera(point) {
    if (
      disposed ||
      !plan ||
      !frameStep ||
      !point ||
      state.stage === "complete" ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      !Number.isFinite(point.z)
    )
      return;
    if (!hasCamera) cameraStart.copy(point);
    guard(cameraStart, point, 1);
    previousCamera.copy(point);
    hasCamera = true;
  }

  function prepare() {
    if (disposed) return Promise.resolve(false);
    if (state.texturesReady) return Promise.resolve(true);
    if (!task)
      task = Promise.resolve()
        .then(() =>
          disposed ? false : model.userData.prepareMaterials?.({ priority: 2 }),
        )
        .catch(() => false)
        .then((ready) => {
          if (disposed) return false;
          if (ready === true) swim ??= createWreckSwim(model);
          state.prepared = state.texturesReady = ready === true;
          materialRetryAfter = waitingAge + 5;
          return state.texturesReady;
        })
        .finally(() => {
          task = null;
        });
    return task;
  }

  function update(dt, elapsed, position, frame = {}) {
    frameStep = 0;
    if (
      disposed ||
      !frame.active ||
      !position ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      !Number.isFinite(position.z)
    ) {
      focus.weight = 0;
      return;
    }
    const step = Number.isFinite(dt) ? THREE.MathUtils.clamp(dt, 0, 0.12) : 0;
    if (step === 0) return;
    if (state.stage === "waiting") {
      waitingAge += step;
      if (!state.prepared && waitingAge >= materialRetryAfter && !task)
        prepare();
      const ready =
        state.prepared &&
        hasPrevious &&
        waitingAge >= retryAfter &&
        frame.forward;
      const shelf = ready && leavingShelf(position, previous, frame.forward);
      if (
        shelf ||
        (ready && canTriggerBermudaWreckPass(position, previous, frame.forward))
      ) {
        retryAfter = waitingAge + 1;
        if (shelf)
          plan = planShelfPass(position, frame.forward, (route) =>
            bermudaWreckPassClear(route, options.heightAt),
          );
        else
          plan = planBermudaWreckPass(position, {
            forward: frame.forward,
            cameraPosition: frame.cameraPosition,
            playerLength: frame.playerLength,
            heightAt: options.heightAt,
            reducedMotion: frame.reducedMotion,
          });
        if (plan) {
          state.stage = "passing";
          state.started = true;
          state.shelf = !!plan.shelf;

          options.onStart?.(state);
        }
      }
      if (!plan) {
        previous.copy(position);
        hasPrevious = true;
        return;
      }
    }
    if (state.stage === "complete") return;
    frameStep = step;
    const radius = Math.max(2, Number(frame.playerLength) || 6) * 0.5;
    track(state.age, prior);
    // 用玩家实际靠近的速度带动划水，沿预检航线加快一次。转身、停游和镜头抖动都不会把它拉回来。
    if (plan.shelf) {
      velocity.subVectors(position, previous).divideScalar(step);
      projected.fromArray(prior.position).sub(previous).normalize();
      const closing =
        velocity.dot(projected) > 0 ? Math.hypot(velocity.x, velocity.z) : 0;
      const pace = THREE.MathUtils.clamp(
        (closing * SHELF_PASS.duration) / 300,
        1,
        6,
      );
      pursuit = Math.max(pursuit, pace);
    } else anticipate(position, radius);
    track(state.age + step, sample);
    state.age += step;
    state.phase = sample.phase;
    state.lift = sample.lift;
    state.rate = sample.rate;
    const depart = plan.shelf ? SHELF_PASS.depart : rules.departurePhase;
    state.stage = state.phase < depart ? "passing" : "departing";
    for (let i = 0; i < forecast.length; i++)
      track(state.age + (horizon * (i + 1)) / forecast.length, forecast[i]);
    model.position.fromArray(sample.position);
    direction.fromArray(sample.direction);
    model.quaternion.setFromUnitVectors(axis, direction);
    model.rotateX(sample.pitch);
    guard(previous, position, radius);
    previous.copy(position);
    cameraStart.copy(previousCamera);
    guardCamera(frame.cameraPosition);
    if (state.stage === "complete") return;
    const bend =
      direction.z * future.direction[0] - direction.x * future.direction[2];
    // 先加快鳍和尾柄的划水，再让躯干跟上，避免突然改变骨骼相位。
    const effort = plan.shelf
      ? THREE.MathUtils.smoothstep(state.rate, 1, 3)
      : breakaway
        ? THREE.MathUtils.smoothstep(state.age - breakaway.start, 0, 1.15)
        : 0;
    swimTime += step * (1 + 0.65 * effort);
    if (swim) swim.pose(swimTime, bend * 8);
    else model.userData.animate?.(swimTime, 0.55);
    model.updateMatrixWorld(true);
    focus.position.copy(model.position);
    const onset = THREE.MathUtils.smoothstep(state.age, 0.5, 3),
      departure =
        1 -
        THREE.MathUtils.smoothstep(state.phase, depart, plan.shelf ? 1 : 0.68);
    fadeProgress = Math.min(1, fadeProgress + step * fadeRate);
    state.visibility = onset * departure;
    if (fadeRate)
      state.visibility = Math.min(
        state.visibility,
        fadeFrom * (1 - THREE.MathUtils.smoothstep(fadeProgress, 0, 1)),
      );
    root.visible = state.visibility > 0;
    focus.weight = frame.reducedMotion ? 0 : state.visibility;
    if (departure === 0 || (fadeRate && !root.visible)) finish();
  }

  function reset() {
    if (disposed) return;
    state.stage = "waiting";
    state.phase = state.age = 0;
    state.started = false;
    state.shelf = false;
    plan = null;
    breakaway = null;
    state.lift = swimTime = 0;
    state.rate = pursuit = 1;
    hasPrevious = false;
    waitingAge = retryAfter = 0;
    materialRetryAfter = 0;
    root.visible = false;
    focus.position.set(0, 0, 0);
    focus.weight = 0;
    state.visibility = fadeFrom = frameStep = 0;
    fadeRate = fadeProgress = 0;
    hasCamera = false;
    model.position.set(0, 0, 0);
    model.quaternion.identity();
    if (swim) swim.pose(0);
    else model.userData.animate?.(0, 0.55);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    state.stage = "disposed";
    state.visibility = 0;
    root.visible = false;
    focus.weight = 0;
    model.userData.disposeLocalMotion?.();
    root.removeFromParent();
    root.clear();
  }

  return {
    root,
    model,
    state,
    focus,
    prepare,
    update,
    guardCamera,
    reset,
    dispose,
  };
}
