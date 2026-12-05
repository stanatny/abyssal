import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { BERMUDA_TITAN_RULES } from "../src/bermuda_titan_rules.js";
import { createBermudaTitanQuest } from "../src/bermuda_titan_quest.js";

// 冻结 e28d326 中减少 Vector3 分配前的三角面遍历。
// 保留原来的采样顺序和逐点 clone 运算，与当前优化循环独立。
const legacyFloorSampler = `
    for (const ids of [
      [0, 1, 3],
      [0, 3, 2],
    ]) {
      const [a, b, c] = ids.map((i) => vec(cell.vertices[i])),
        steps = Math.max(
          1,
          Math.ceil(
            Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / 2,
          ),
        );
      for (let i = 0; i <= steps; i++)
        for (let j = 0; j <= steps - i; j++) {
          const p = a
            .clone()
            .addScaledVector(b.clone().sub(a), i / steps)
            .addScaledVector(c.clone().sub(a), j / steps);
          if (p.y < sampleFloor(p.x, p.z) - (cell.allowLanding ? 0.2 : 0.025))
            return rememberFloor(key, false);
        }
    }
    return rememberFloor(key, true);
`;

// 用当前真实遭遇包围冻结的旧循环，使两个工厂在同一运行时中
// 使用相同的浮点地形与危险区域几何。
const sourceUrl = new URL("../src/bermuda_titan_quest.js", import.meta.url),
  source = readFileSync(sourceUrl, "utf8"),
  start = source.indexOf("    // 下表面以实际地形三角面采样"),
  endMarker = "\n    return rememberFloor(key, true);\n",
  end = source.indexOf(endMarker, start);
assert.ok(start >= 0 && end > start, "Find the actual floor-sampling loop");
assert.ok(
  source.slice(start, end).includes("p.copy(a)"),
  "The production loop must retain its reusable sample vector",
);
const legacySource = (
  source.slice(0, start) +
  legacyFloorSampler +
  source.slice(end + endMarker.length)
).replace(/from "([^"]+)"/g, (_, specifier) => {
  const url = specifier.startsWith(".")
    ? new URL(specifier, sourceUrl).href
    : import.meta.resolve(specifier);
  return `from ${JSON.stringify(url)}`;
});
const { createBermudaTitanQuest: createLegacyQuest } = await import(
  `data:text/javascript;base64,${Buffer.from(legacySource).toString("base64")}`
);

const CASES = [
  ["flat", 1, 69417],
  ["flat", 71523, 69265],
  ["sloped", 1, 69386],
  ["sloped", 71523, 69255],
  ["rolling", 1, 69423],
  ["rolling", 71523, 69289],
];

function fixture(factory, variant, seed) {
  const floor = (x, z) =>
      variant === "flat"
        ? 0
        : variant === "sloped"
          ? 0.003 * x - 0.002 * z
          : Math.sin(x / 17) * 0.15 + Math.cos(z / 13) * 0.2,
    samples = [],
    quest = factory(new THREE.Group(), {
      layout: {
        seals: [
          { id: "wave", point: [-40, 30, 25] },
          { id: "bone", point: [40, 30, 25] },
          { id: "flame", point: [40, 30, -60] },
        ],
        tablet: [-40, 30, 50],
        relic: [0, 30, -55],
        mouth: [0, 30, 0],
        direction: [1, 0, 0],
        range: 100,
      },
      heightAt(x, z) {
        samples.push(x, z);
        return floor(x, z);
      },
      hazardSeed: seed,
      hazardSites: [
        {
          id: "floor",
          impact: { x: 70, y: floor(70, 3) + 0.12, z: 3 },
          normal: { x: 0, y: 1, z: 0 },
          roof: { x: 70, y: 90, z: 3 },
          sector: "east",
          floorAt: floor,
        },
      ],
      canAccessRelic: () => false,
      inLair: () => true,
      dynamicContacts: () => [],
    });
  Object.assign(quest.state, {
    completed: 3,
    barrierOpen: true,
    relicHeld: true,
    escapeRemaining: BERMUDA_TITAN_RULES.escapeDuration,
  });
  return {
    quest,
    samples,
    bytes() {
      const bytes = Buffer.alloc(samples.length * 8);
      for (let i = 0; i < samples.length; i++)
        bytes.writeDoubleLE(samples[i], i * 8);
      return bytes;
    },
  };
}

for (const [variant, seed, expectedCount] of CASES)
  test(`Titan ${variant}/${seed} keeps every floor-sample coordinate bit and order without per-point Vector3 clones`, () => {
    const actual = fixture(createBermudaTitanQuest, variant, seed),
      legacy = fixture(createLegacyQuest, variant, seed),
      input = {
        position: new THREE.Vector3(-70, 30, 80),
        previous: new THREE.Vector3(-70, 30, 80),
        playerLength: 30,
        forward: new THREE.Vector3(1, 0, 0),
      },
      originalClone = THREE.Vector3.prototype.clone;
    let clones = 0,
      warnings = 0;
    try {
      for (const phase of ["charging", "breath", "cooldown"]) {
        const duration =
          phase === "charging" ? 2.5 : phase === "breath" ? 3 : 8;
        for (const { quest } of [actual, legacy])
          Object.assign(quest.state, {
            phase,
            phaseDuration: duration,
            remaining: duration,
          });
        for (let frame = 0; frame < 10; frame++) {
          const dt = frame ? 0.125 : 0;
          THREE.Vector3.prototype.clone = function () {
            clones++;
            return originalClone.call(this);
          };
          const events = actual.quest.step(dt, input);
          THREE.Vector3.prototype.clone = originalClone;
          assert.deepEqual(legacy.quest.step(dt, input), events);
          assert.deepEqual(actual.quest.state, legacy.quest.state);
          assert.deepEqual(actual.quest.hazards, legacy.quest.hazards);
          warnings = Math.max(
            warnings,
            actual.quest.hazards.lava.warningSheets.length,
          );
        }
      }
      assert.equal(actual.samples.length / 2, expectedCount);
      assert.equal(legacy.samples.length, actual.samples.length);
      assert.deepEqual(
        actual.bytes(),
        legacy.bytes(),
        "Every ordered Float64 sample must match the independent clone sampler",
      );
      assert.ok(warnings > 0);
      assert.ok(
        clones < 20000,
        "Sampling must not recreate three vectors per terrain sample",
      );
    } finally {
      THREE.Vector3.prototype.clone = originalClone;
      actual.quest.dispose();
      legacy.quest.dispose();
    }
  });
