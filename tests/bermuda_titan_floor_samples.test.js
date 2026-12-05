import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { BERMUDA_TITAN_RULES } from "../src/bermuda_titan_rules.js";
import { createBermudaTitanQuest } from "../src/bermuda_titan_quest.js";

// 新聚束喷流使用独立逐点 Vector3.clone() 采样器记录的 Float64LE(x,z) 序列。
const CASES = [
  [
    "flat",
    1,
    69417,
    "f6cb502399cbfa422f4b85e83293c1afa21e02726b3767db2d64221f3c41d204",
  ],
  [
    "flat",
    71523,
    69265,
    "cd2a4902006eee4d016b009438ffc5b9abdd6d49a7d2a1257b1cf15b66a1f40c",
  ],
  [
    "sloped",
    1,
    69386,
    "0bcc1312dbd2ebed5a7dc3e6316bbc19f520b3a6ffe22967586c52f3241c127e",
  ],
  [
    "sloped",
    71523,
    69255,
    "ef433e1a8fd8b6fd7ea6f88e9e7870e01805cce091712e80bb88ba43c71da30c",
  ],
  [
    "rolling",
    1,
    69423,
    "d5376c5ca6839857351dbc48846616f2ebd8075c7ec52599d9ff7c69e90f7fbe",
  ],
  [
    "rolling",
    71523,
    69289,
    "053330ba5498115e497c3e1a147ef76c9f972717d284694d1bbbb648754ccb8b",
  ],
];

for (const [variant, seed, expectedCount, expectedHash] of CASES)
  test(`Titan ${variant}/${seed} keeps every floor-sample coordinate bit and order without per-point Vector3 clones`, () => {
    const floor = (x, z) =>
        variant === "flat"
          ? 0
          : variant === "sloped"
            ? 0.003 * x - 0.002 * z
            : Math.sin(x / 17) * 0.15 + Math.cos(z / 13) * 0.2,
      hash = createHash("sha256"),
      bytes = Buffer.alloc(16),
      layout = {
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
      };
    let samples = 0;
    const quest = createBermudaTitanQuest(new THREE.Group(), {
      layout,
      heightAt(x, z) {
        samples++;
        bytes.writeDoubleLE(x, 0);
        bytes.writeDoubleLE(z, 8);
        hash.update(bytes);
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
    const input = {
        position: new THREE.Vector3(-70, 30, 80),
        previous: new THREE.Vector3(-70, 30, 80),
        playerLength: 30,
        forward: new THREE.Vector3(1, 0, 0),
      },
      originalClone = THREE.Vector3.prototype.clone;
    let clones = 0,
      warnings = 0;
    try {
      THREE.Vector3.prototype.clone = function () {
        clones++;
        return originalClone.call(this);
      };
      for (const phase of ["charging", "breath", "cooldown"]) {
        const duration =
          phase === "charging" ? 2.5 : phase === "breath" ? 3 : 8;
        Object.assign(quest.state, {
          phase,
          phaseDuration: duration,
          remaining: duration,
        });
        for (let frame = 0; frame < 10; frame++) {
          quest.step(frame ? 0.125 : 0, input);
          warnings = Math.max(
            warnings,
            quest.hazards.lava.warningSheets.length,
          );
        }
      }
      assert.equal(samples, expectedCount);
      assert.equal(hash.digest("hex"), expectedHash);
      assert.ok(warnings > 0);
      assert.ok(
        clones < 20000,
        "Sampling must not recreate three vectors per terrain sample",
      );
    } finally {
      THREE.Vector3.prototype.clone = originalClone;
      quest.dispose();
    }
  });
