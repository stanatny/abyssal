import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import {
  createTitanEscapeCurrent,
  titanCurrentTravel,
} from "../src/bermuda_titan_escape_current.js";

test("outgoing water follows the bend uphill and lets swimmers leave the current", () => {
  const at = (x, y, z) => new Vector3(x, y, z);
  const channel = createTitanEscapeCurrent([
    at(0, 0, 0),
    at(100, 0, 0),
    at(100, 60, 60),
  ]);
  assert.equal(channel(at(15, 0, 0), at(1, 0, 0)), 1);
  assert.equal(channel(at(15, 0, 0), at(-1, 0, 0)), 0);
  assert.equal(channel(at(15, 0, 0), at(0, 1, 0)), 0);
  assert.equal(channel(at(15, 60, 0), at(1, 0, 0)), 0);
  assert.equal(channel(at(100, 45, 45), at(0, 1, 1).normalize()), 1);
  // The thirty-second active clock measures seconds, not rendered frames.
  for (const hz of [10, 15, 30, 60]) {
    const wall = 1 / hz,
      sim = Math.min(0.04, wall);
    assert.ok(
      Math.abs(hz * (12 * sim + titanCurrentTravel(1, 12, sim, wall)) - 20) <
        1e-8,
    );
  }
  assert.equal(titanCurrentTravel(0, 12, 0.04, 0.12), 0);
  assert.ok(titanCurrentTravel(1, 32, 0.04, 2) < 6);
});
