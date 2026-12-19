import { createWreckSwim } from "./bermuda_wreck_swim.js";
import * as THREE from "three";
import { createCalderaSwimmer } from "./bermuda_caldera_swimmer.js";
import {
  BERMUDA_WRECK_PASS,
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
    projected = new THREE.Vector3(),
    localStart = new THREE.Vector3(),
    localEnd = new THREE.Vector3(),
    bounds = new THREE.Vector3(
      rules.halfLength,
      rules.halfHeight,
      rules.halfWidth,
    ),
    prior = {},
    future = {},
    horizon = 1.25,
    axis = new THREE.Vector3(0, 0, -1),
    sample = { position: [0, 0, 0], direction: [0, 0, -1] },
    state = {
      stage: "waiting",
      phase: 0,
      age: 0,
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
    return out.set(px * dx + pz * dz, point.y - y, pz * dx - px * dz);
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

  function guard(before, point, radius) {
    if (state.stage === "complete") return;
    localPoint(localStart, before, prior);
    localPoint(localEnd, point, sample);
    if (entryTime(localStart, localEnd, radius + 3) !== Infinity) {
      finish();
      return;
    }
    // 预判只启动一次淡出，回头或减速不再显形。硬边界另行逐帧检查。
    projected
      .subVectors(point, before)
      .multiplyScalar(horizon / frameStep)
      .add(point);
    localPoint(localStart, projected, future);
    const hit = entryTime(localEnd, localStart, radius + 5);
    if (hit === Infinity) return;
    if (!fadeRate) {
      fadeRate = 1 / 0.9;
      fadeFrom = state.visibility;
    }
    // 冲刺转向后按触及硬边界的剩余时间加快淡出。只改变后续速率，不重算已走过的进度。
    const contact = entryTime(localEnd, localStart, radius + 3);
    fadeRate = Math.max(
      fadeRate,
      (1 - fadeProgress) / Math.max(frameStep, contact * horizon * 0.85),
    );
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
      if (
        state.prepared &&
        hasPrevious &&
        waitingAge >= retryAfter &&
        canTriggerBermudaWreckPass(position, previous, frame.forward)
      ) {
        retryAfter = waitingAge + 1;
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
    sampleBermudaWreckPass(plan, state.phase, prior);
    state.age = Math.min(rules.duration, state.age + step);
    state.phase = state.age / rules.duration;
    state.stage = state.phase < rules.departurePhase ? "passing" : "departing";
    sampleBermudaWreckPass(plan, state.phase, sample);
    sampleBermudaWreckPass(
      plan,
      (state.age + horizon) / rules.duration,
      future,
    );
    model.position.fromArray(sample.position);
    direction.fromArray(sample.direction);
    model.quaternion.setFromUnitVectors(axis, direction);
    guard(
      previous,
      position,
      Math.max(2, Number(frame.playerLength) || 6) * 0.5,
    );
    previous.copy(position);
    cameraStart.copy(previousCamera);
    guardCamera(frame.cameraPosition);
    if (state.stage === "complete") return;
    const bend =
      direction.z * future.direction[0] - direction.x * future.direction[2];
    if (swim) swim.pose(state.age, bend * 8);
    else model.userData.animate?.(state.age, 0.55);
    model.updateMatrixWorld(true);
    focus.position.copy(model.position);
    const onset = THREE.MathUtils.smoothstep(state.age, 0.5, 3),
      departure =
        1 - THREE.MathUtils.smoothstep(state.phase, rules.departurePhase, 0.68);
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
    plan = null;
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
