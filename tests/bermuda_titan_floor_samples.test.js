import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { createBermudaTitanQuest } from "../src/bermuda_titan_quest.js";

// 优化前完整quest在相同公开步骤下的Float64LE(x,z)序列，不用新采样算法生成oracle。
const CASES = [
  [
    "flat",
    1,
    177177,
    "789391f60f1f265b6e12c7ebbffef42b99a84998d35cec9e16324669abce8a09",
  ],
  [
    "flat",
    71523,
    177153,
    "6e1a5f443c855f00dcbb4371ce84871b1593d1336db11ebe1640f85105b8ff08",
  ],
  [
    "sloped",
    1,
    177163,
    "3f704ef8ecc2b1fd5b5149e6dc54ddd2bc4d2f24717a5cf3e23d5e22ff25bcb4",
  ],
  [
    "sloped",
    71523,
    177197,
    "9c9dc2d04cd35d0db8ab7a29820551e5b8f6074438b9f651792c91302c34aea5",
  ],
  [
    "rolling",
    1,
    177279,
    "5b928cc3a000e94f71b1af48e4458a3c74e02828f54fb311ace9eed3cd1ff5ae",
  ],
  [
    "rolling",
    71523,
    177181,
    "e7e9c4c69327c2cc5ed3ca3bb97461c6bc268d1065175d398461b3a59ed612cb",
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
    Object.assign(quest.state, { completed: 3, barrierOpen: true });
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
        "Sampling must not recreate three vectors for each of over 177,000 floor calls",
      );
    } finally {
      THREE.Vector3.prototype.clone = originalClone;
      quest.dispose();
    }
  });
