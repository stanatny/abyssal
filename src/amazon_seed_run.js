import * as THREE from "three";
import {
  amazonChannels,
  amazonIslandBounds,
  amazonIslandCeiling,
  amazonSeabedHeight,
  AMAZON_WORLD,
} from "./amazon_config.js";
import { message } from "./i18n.js";

export const SEED_RUN_RULES = Object.freeze({
  approach: 74,
  warning: 2.4,
  drift: 14,
  pickup: 4.6,
  recoverDelay: 0.8,
  regionReach: 120,
  plantRadius: 16,
  plugRadius: 10,
  slowSeconds: 0.7,
  eddyRadius: 22,
  eddyApproach: 66,
  bendDepth: 40,
  steadySeconds: 0.45,
  pulseSeconds: 4,
  calmStart: 1.65,
  calmEnd: 3.2,
  beds: 2,
});

export const SEED_RUN_GUIDE = Object.freeze({
  id: "amazon_seed_run",
  kind: "amazon_seed_run",
  regionIds: ["amazon"],
  category: "hazard",
  role: "洪泛林任务",
  name: "洪林播种",
  latin: "FLOOD-FOREST SEED RUN",
  symbol: "❧",
  color: "#e6ac58",
  length: 0,
  size: "两处泥床",
  habitat: "上游果岸与淹没支流",
  effect: "收集落果 · 在两处泥床播种",
  text: "洪水漫进亚马逊森林时，吃果实的鱼会把种子带往别处，种子可在退水后发芽。在游戏中，嫩苗出现表示播种成功。每次远征，东岸或西岸的一处果树会结果。跟随雷达果实标记，在水面下接住漂来的红果；错过一批可以等下一批。",
  counter:
    "一簇红果有两粒种子，携带数量会持续显示。跟随小地图的固定标记，沿河道绕行，靠近泥床时再按提示调整深度。绕过林岛，前往对岸的播种区。第一处对准积叶进水口按冲刺，冲开后到泥床按住缓游播种。第一粒播下后，先上浮到河心，过弯再下潜到第二处回流泥床。到达后按住缓游稳住种子，绿色水纹亮起时松开缓游，嫩苗长出才算完成。太早松手仍保留种子，可以重试。运送或播种时受击，未播种的种子会掉落；先按小地图的掉落标记游回拾取，再继续运送。用空格冲刺、K缓游，或用屏幕上的同名按钮。成长至30米、播种两处并击败四位领主可完成亚马逊远征。",
});

// 四条路线的落果水面、漂流带和播种水层按成年体长、八个朝向与实际河岸碰撞挑选。
const COURSES = [
  [
    {
      source: [-307, 0.69],
      plug: [-438.26, 0.594, 12],
      beds: [
        [-465, 0.62],
        [-640, 0.62],
      ],
    },
    {
      source: [-840, 0.73],
      plug: [-497.5, 0.666, 14],
      beds: [
        [-523, 0.62],
        [-705, 0.62],
      ],
    },
  ],
  [
    {
      source: [-295, 0.76],
      plug: [-439, 0.687528664, 20],
      beds: [
        [-487, 0.62],
        [-618, 0.62],
      ],
    },
    {
      source: [-870, 0.73],
      plug: [-518.64, 0.6454, 12],
      beds: [
        [-545, 0.57],
        [-705, 0.62],
      ],
    },
  ],
];
const draw = (random) => Math.min(0.999999, Math.max(0, Number(random()) || 0));
export function seedRunCourse(side, variant) {
  const fruitBank = COURSES[side === 1 ? 1 : 0][variant];
  const destinationSide = -side;
  const planting = COURSES[destinationSide === 1 ? 1 : 0][variant];
  const station = ([z, fraction, clearance = 10], bankSide, submerged) => {
    const c = amazonChannels(z).find((channel) => channel.side === bankSide);
    const x = c.center + bankSide * c.halfWidth * fraction;
    return new THREE.Vector3(
      x,
      submerged ? amazonSeabedHeight(x, z) + clearance : -6,
      z,
    );
  };
  return {
    side,
    destinationSide,
    source: station(fruitBank.source, side, false),
    plug: station(planting.plug, destinationSide, true),
    beds: planting.beds.map((v) => station(v, destinationSide, true)),
  };
}

function inSeedWater(p) {
  if (
    !p ||
    !Number.isFinite(p.x) ||
    !Number.isFinite(p.y) ||
    !Number.isFinite(p.z) ||
    p.x < AMAZON_WORLD.minX ||
    p.x > AMAZON_WORLD.maxX ||
    p.z < AMAZON_WORLD.minZ ||
    p.z > AMAZON_WORLD.maxZ ||
    p.y >= AMAZON_WORLD.surfaceY - 0.5 ||
    p.y <= amazonSeabedHeight(p.x, p.z) + 0.6
  )
    return false;
  const island = amazonIslandBounds(p.z);
  return (
    !island ||
    p.x < island.left ||
    p.x > island.right ||
    p.y < amazonIslandCeiling(p.x, p.z) - 0.6
  );
}

/** 一次落果提供两份种子。收获检测与画面共用果实轨迹，两处泥床分别响应冲刺和回流间隙。 */
export function createAmazonSeedRun(random = Math.random) {
  const rules = SEED_RUN_RULES;
  let state = null;
  const fruit = new THREE.Vector3(),
    previousFruit = new THREE.Vector3(),
    relativeStart = new THREE.Vector3(),
    relativeEnd = new THREE.Vector3();
  let nearBed = false;
  const trail = Array.from({ length: 9 }, () => new THREE.Vector3());
  const looseSeed = new THREE.Vector3();
  const previousSwimmer = new THREE.Vector3();
  let trailSize = 0,
    trailHead = 0;
  let resumePhase, announceDrop, furthestFromSeed;

  // 按游过的距离采样，跃出水面时也能把种子落在刚经过的安全水域。
  function rememberWater(position) {
    if (trailSize && trail[trailHead].distanceToSquared(position) < 3 ** 2)
      return;
    if (!inSeedWater(position)) return;
    trailHead = (trailHead + 1) % trail.length;
    trail[trailHead].copy(position);
    trailSize = Math.min(trailSize + 1, trail.length);
  }

  function dropOnHit(position) {
    if (state?.phase !== "travel" && state?.phase !== "plant") return;
    const at = inSeedWater(position) ? position : trail[trailHead];
    looseSeed.copy(at);
    for (let age = 0; age < trailSize; age++) {
      const prior = trail[(trailHead - age + trail.length) % trail.length];
      const distance = prior.distanceToSquared(at);
      // 瞬移等不连续位移不能把种子送回远处。
      if (distance > 24 ** 2) break;
      if (distance >= 12 ** 2) {
        looseSeed.copy(prior);
        break;
      }
    }
    resumePhase = state.phase;
    state.phase = "dropped";
    state.elapsed = 0;
    cancelSowing();
    nearBed = false;
    announceDrop = true;
    previousSwimmer.copy(at);
    furthestFromSeed = at.distanceTo(looseSeed);
    return "dropped";
  }

  function reset() {
    state = {
      ...seedRunCourse(draw(random) < 0.5 ? -1 : 1, draw(random) < 0.5 ? 0 : 1),
      phase: "seek",
      elapsed: 0,
      planted: 0,
      hold: 0,
      plugCleared: false,
      pulse: 0,
      retryFlash: 0,
      batch: 0,
      driftZ: 0,
    };
    fruit.copy(state.source);
    previousFruit.copy(fruit);
    nearBed = false;
    trailSize = 0;
    rememberWater(state.source);
    resumePhase = undefined;
    announceDrop = false;
  }
  function beginDrop() {
    state.phase = "warning";
    state.batch++;
    state.elapsed = 0;
    state.driftZ = (draw(random) - 0.5) * 16;
    fruit.copy(state.source);
    previousFruit.copy(fruit);
  }
  function fruitPath() {
    const t = Math.min(1, state.elapsed / 3);
    const drift = Math.min(1, state.elapsed / rules.drift);
    fruit.set(
      state.source.x - state.side * (6 * t + 9 * drift),
      2 - 8 * t - 5 * drift,
      state.source.z + state.driftZ * t + 9 * drift,
    );
  }
  function pickupDistanceSq(start, end, from, to) {
    if (!end) return Infinity;
    relativeStart.copy(start || end).sub(from);
    relativeEnd.copy(end).sub(to).sub(relativeStart);
    const k = THREE.MathUtils.clamp(
      -relativeStart.dot(relativeEnd) / (relativeEnd.lengthSq() || 1),
      0,
      1,
    );
    return relativeStart.addScaledVector(relativeEnd, k).lengthSq();
  }
  function recover(
    dt,
    position,
    mouthStart,
    mouthEnd,
    armStart,
    armEnd,
    blocked,
  ) {
    if (announceDrop) {
      announceDrop = false;
      return "dropped";
    }
    state.elapsed = Math.min(rules.recoverDelay, state.elapsed + dt);
    const range = position.distanceTo(looseSeed);
    const closest = Math.sqrt(
      pickupDistanceSq(previousSwimmer, position, looseSeed, looseSeed),
    );
    const returning =
      furthestFromSeed >= rules.pickup + 1 && furthestFromSeed - closest >= 2;
    furthestFromSeed = Math.max(furthestFromSeed, range);
    previousSwimmer.copy(position);
    if (
      state.elapsed < rules.recoverDelay ||
      !returning ||
      position.y >= AMAZON_WORLD.surfaceY
    )
      return;
    const contact =
      closest <= rules.pickup ||
      pickupDistanceSq(mouthStart, mouthEnd, looseSeed, looseSeed) <=
        rules.pickup ** 2 ||
      pickupDistanceSq(armStart, armEnd, looseSeed, looseSeed) <=
        rules.pickup ** 2;
    if (!contact || blocked(position, looseSeed)) return;
    state.phase = resumePhase;
    state.elapsed = 0;
    rememberWater(position);
    return "recovered";
  }

  function calm() {
    return (
      state?.phase === "plant" &&
      state.planted === 1 &&
      state.pulse >= rules.calmStart &&
      state.pulse < rules.calmEnd
    );
  }
  function cancelSowing() {
    if (state) state.hold = 0;
  }
  function sow(dt, position, slow, sprint, blocked) {
    const first = state.planted === 0;
    const wet = position.y < AMAZON_WORLD.surfaceY;
    if (first && !state.plugCleared) {
      if (
        sprint &&
        wet &&
        position.distanceToSquared(state.plug) <= rules.plugRadius ** 2 &&
        !blocked(position, state.plug)
      ) {
        state.plugCleared = true;
        return "opened";
      }
      return;
    }
    // 玩家根据上一张已显示的水纹松手；不能用本帧刚切换的颜色判定失手。
    const wasCalm = calm();
    if (!first) {
      state.pulse = (state.pulse + dt) % rules.pulseSeconds;
      state.retryFlash = Math.max(0, state.retryFlash - dt);
    }
    const bed = state.beds[state.planted];
    const radius = first ? rules.plantRadius : rules.eddyRadius;
    nearBed =
      wet &&
      position.distanceToSquared(bed) <= radius ** 2 &&
      !blocked(position, bed);
    if (!nearBed || sprint) {
      cancelSowing();
      return;
    }
    if (first) {
      state.hold = slow ? state.hold + dt : 0;
      if (state.hold < rules.slowSeconds) return;
      state.planted = 1;
      nearBed = false;
      cancelSowing();
      return "planted";
    }
    if (slow) {
      state.hold = Math.min(rules.steadySeconds, state.hold + dt);
      return;
    }
    if (state.hold === 0) return;
    const steady = state.hold >= rules.steadySeconds;
    cancelSowing();
    if (!steady || !wasCalm) {
      state.retryFlash = 1.25;
      return "washed";
    }
    state.planted = rules.beds;
    state.phase = "complete";
    state.retryFlash = 0;
    nearBed = false;
    return "restored";
  }
  function step(
    dt,
    {
      player,
      position,
      mouthStart,
      mouthEnd,
      armStart,
      armEnd,
      slow = false,
      sprint = false,
      blocked,
    },
  ) {
    if (
      !state ||
      state.phase === "complete" ||
      player.dead ||
      player.timedOut ||
      player.won ||
      !(dt > 0)
    )
      return;
    if (state.phase === "dropped")
      return recover(
        dt,
        position,
        mouthStart,
        mouthEnd,
        armStart,
        armEnd,
        blocked,
      );
    if (state.phase === "travel" || state.phase === "plant")
      rememberWater(position);
    if (state.phase === "plant")
      return sow(dt, position, slow, sprint, blocked);
    const wet = position.y < AMAZON_WORLD.surfaceY;
    if (state.phase === "travel") {
      if (!wet || Math.abs(position.z - state.plug.z) > rules.regionReach)
        return;
      const arm = amazonChannels(position.z)[state.destinationSide < 0 ? 0 : 1];
      if (
        Math.abs(position.x - arm.center) > arm.halfWidth ||
        position.y < amazonSeabedHeight(position.x, position.z)
      )
        return;
      state.phase = "plant";
      return "located";
    }
    const close =
      wet && position.distanceToSquared(state.source) <= rules.approach ** 2;
    if (state.phase === "seek") {
      if (close) {
        beginDrop();
        return "rustle";
      }
      return;
    }
    state.elapsed += dt;
    if (state.phase === "warning") {
      if (state.elapsed >= rules.warning) {
        state.elapsed = 0;
        state.phase = "drift";
        fruitPath();
        previousFruit.copy(fruit);
        return "fall";
      }
      return;
    }
    previousFruit.copy(fruit);
    fruitPath();
    if (
      close &&
      (pickupDistanceSq(mouthStart, mouthEnd, previousFruit, fruit) <=
        rules.pickup ** 2 ||
        pickupDistanceSq(armStart, armEnd, previousFruit, fruit) <=
          rules.pickup ** 2) &&
      !blocked(position, fruit)
    ) {
      state.phase = "travel";
      state.elapsed = 0;
      rememberWater(position);
      return "gathered";
    }
    if (state.elapsed >= rules.drift) {
      state.phase = "seek";
      state.elapsed = 0;
      return close ? "missed" : undefined;
    }
  }
  // 终点在河心外约 56–61 米。离第二床还远时先引导走河心上层，避免向泥脊下潜。
  function crossingBend(position) {
    if (
      state?.phase !== "plant" ||
      !state.plugCleared ||
      state.planted !== 1 ||
      nearBed ||
      !position
    )
      return false;
    const bed = state.beds[1];
    return (
      (position.x - bed.x) ** 2 + (position.z - bed.z) ** 2 >
      rules.eddyApproach ** 2
    );
  }
  function bendHint(position) {
    if (!crossingBend(position)) return "";
    return position.y < -rules.bendDepth
      ? "先上浮到河心，过弯再下潜"
      : "沿河心过弯，靠近②再下潜";
  }
  function hint(position) {
    if (!state || state.phase === "complete") return "";
    if (state.phase === "dropped") return "种子掉落 · 跟随雷达，游近种子拾回";
    if (state.phase === "travel")
      return "携带种子 · 沿河道绕过林岛，前往固定播种标记";
    if (state.phase === "plant") {
      if (!state.plugCleared) {
        if (
          position &&
          position.distanceToSquared(state.plug) > rules.plugRadius ** 2
        )
          return "前往积叶进水口 · 沿河道游近，再调整到目标深度";
        return "落叶堵住进水口 · 对准叶塞按冲刺（空格）";
      }
      if (state.planted === 0) {
        if (state.hold > 0)
          return message`种子沉入泥床 ${Math.min(99, Math.floor((100 * state.hold) / rules.slowSeconds))}% · 保持缓游`;
        return nearBed
          ? "位于第一处泥床 · 按住缓游（K）播种"
          : "前往第一处泥床 · 沿河道游近，再调整到目标深度";
      }
      if (!nearBed)
        return (
          bendHint(position) ||
          "携带最后一粒 · 沿河道前往终点，再调整到目标深度"
        );
      if (state.hold > 0) {
        if (state.hold < rules.steadySeconds)
          return "稳住最后一粒 · 继续按住缓游（K）";
        return calm()
          ? "绿色水纹亮起 · 现在松开缓游（K）播种"
          : "按住缓游（K）· 等待绿色水纹亮起再松手";
      }
      if (state.retryFlash > 0)
        return "种子仍在 · 再按住缓游（K），绿环亮起时松手";
      return "到达终点 · 按住缓游（K），绿环亮起时松手";
    }
    if (state.phase === "warning") return "果枝摇动 · 在水面下等候落果";
    if (state.phase === "drift") return "红果正在漂流 · 游近并触碰果簇";
    return state.side === 1
      ? "洪林播种 · 沿东支流游向果实标记"
      : "洪林播种 · 沿西支流游向果实标记";
  }
  return {
    reset,
    cancelSowing,
    dropOnHit,
    step,
    hint,
    bendHint,
    get state() {
      return state;
    },
    get fruit() {
      return fruit;
    },
    get calm() {
      return calm();
    },
    get nearBed() {
      return nearBed;
    },
    get target() {
      if (!state || state.phase === "complete") return null;
      if (state.phase === "travel") return state.plug;
      if (state.phase === "dropped") return looseSeed;
      if (state.phase === "plant")
        return state.plugCleared ? state.beds[state.planted] : state.plug;
      return state.phase === "drift" ? fruit : state.source;
    },
  };
}
