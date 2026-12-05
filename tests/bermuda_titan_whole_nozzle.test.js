import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createBermudaTitanColossus } from "../src/bermuda_titan_colossus.js";
import { actualWorldGeometry } from "./helpers/titan_crystal_geometry.js";
import {
  BERMUDA_TITAN_HAZARDS,
  createTitanLavaSheet,
  titanLavaContact,
} from "../src/bermuda_titan_hazards.js";
import { mouthSectionIntrusions } from "./helpers/titan_mouth_geometry.js";

test("The lava outlet and its first two spans clear the opened jaw of the actual colossus", () => {
  const titan = createBermudaTitanColossus(new T.Group());
  titan.setWakeState({
    relicHeld: true,
    sleeping: false,
    wakeElapsed: 7,
    phase: "breath",
    remaining: 2,
    phaseDuration: 3,
  });
  const { position: mouth, direction, aperture } = titan.getMouthPose(),
    skin = actualWorldGeometry(titan.near);
  try {
    for (const width of [18, 48])
      for (const yaw of [0, -0.2, 0.2]) {
        const forward = direction
            .clone()
            .setY(0)
            .normalize()
            .applyAxisAngle(new T.Vector3(0, 1, 0), yaw),
          impact = mouth.clone().addScaledVector(forward, 65);
        impact.y -= 25;
        const s = createTitanLavaSheet(
            mouth,
            direction,
            {
              id: "gape",
              impact,
              normal: { x: 0, y: 1, z: 0 },
              floorAt: () => impact.y - 0.12,
            },
            { width, seed: 81, lift: 20, aperture },
          ),
          proof = mouthSectionIntrusions(skin, s, 1);
        assert.equal(
          proof.hits.length,
          0,
          `Actual first-two-row intrusion at width ${width}/yaw ${yaw}: ${JSON.stringify(proof.hits.slice(0, 3))}`,
        );
        assert.ok(aperture.halfWidth > 12 && aperture.halfHeight > 5);
        const edgeColumn = s.columns + 1,
          upperOffset = s.rows * s.columns,
          edge = new T.Vector3()
            .copy(s.vertices[edgeColumn])
            .lerp(s.vertices[edgeColumn + upperOffset], 0.5),
          axis = new T.Vector3()
            .copy(s.vertices[s.columns * 2 - 1])
            .sub(s.vertices[s.columns])
            .setY(0)
            .normalize(),
          outside = edge.clone().addScaledVector(axis, -aperture.halfWidth);
        assert.ok(
          titanLavaContact([s], edge, edge, { radius: 0.08 }),
          "The wide lip section must deal damage at the visible cheek-side stream.",
        );
        assert.equal(
          titanLavaContact([s], outside, outside, { radius: 0.08 }),
          false,
          "Outside the visible stream there must be no damage.",
        );
        assert.equal(
          titanLavaContact([s], edge, edge, { radius: 0.08 }, () => true),
          false,
          "A solid obstacle must shield this same off-axis body.",
        );

        assert.equal(s.cells.length, 140);
        assert.equal(s.tetrahedra.length, 840);
        assert.ok(
          new T.Vector3().copy(s.points[0]).distanceTo(mouth) < 1e-10,
          "The outlet may not move outside the actual mouth",
        );
        assert.ok(
          new T.Vector3()
            .copy(s.points[1])
            .sub(mouth)
            .normalize()
            .distanceTo(direction) < 1e-10,
        );
      }
  } finally {
    skin.dispose();
    titan.dispose();
  }
});

test("The round lava jet stays bundled through most of its flight and widens near the bed", () => {
  const mouth = new T.Vector3(0, 30, 0),
    direction = new T.Vector3(0.8, -0.6, 0),
    site = {
      id: "ground",
      impact: new T.Vector3(65, 0.12, 0),
      normal: { x: 0, y: 1, z: 0 },
      floorAt: () => 0,
    },
    s = createTitanLavaSheet(mouth, direction, site, {
      width: 48,
      lift: 20,
      seed: 81,
    });
  const rowWidth = (row) =>
    Math.hypot(
      s.vertices[row * 11].x - s.vertices[row * 11 + 10].x,
      s.vertices[row * 11].z - s.vertices[row * 11 + 10].z,
    );
  assert.ok(
    Math.abs(rowWidth(0) - 2.4) < 1e-10 && Math.abs(rowWidth(1) - 2.4) < 1e-10,
  );
  assert.ok(rowWidth(8) < 12 && rowWidth(12) < 29);
  assert.ok(rowWidth(13) > rowWidth(12) && rowWidth(14) > 47);
  assert.ok(s.vertices.slice(0, 99).every((p) => p.y > 0));
  assert.equal(BERMUDA_TITAN_HAZARDS.lavaDamage, 40);
  assert.equal(BERMUDA_TITAN_HAZARDS.hitInterval, 1);
});
