import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { getExpedition } from "../src/expedition_config.js";
import { BERMUDA_LORD_SITES } from "../src/bermuda_lord_sites.js";
import {
  OCEAN_CURRENT_RULES,
  oceanCurrentRoutes,
} from "../src/ocean_current_rules.js";

function routeDistance(home, route) {
  const point = new THREE.Vector3(...home),
    closest = new THREE.Vector3();
  let distance = Infinity;
  for (let i = 1; i < route.points.length; i++) {
    new THREE.Line3(route.points[i - 1], route.points[i]).closestPointToPoint(
      point,
      true,
      closest,
    );
    distance = Math.min(distance, closest.distanceTo(point));
  }
  return distance;
}

test("Bermuda transit pipes leave an adult body and a sideways exit outside lord territory", () => {
  // 14米流管外再留成年体横向净空和30米可退出水域，不能靠交通工具免伤掩盖布局。
  const adultHalfWidth = 6,
    exitWater = 30;
  for (const site of BERMUDA_LORD_SITES)
    for (const route of oceanCurrentRoutes("bermuda")) {
      const clearance =
        routeDistance(site.home, route) -
        site.radius -
        OCEAN_CURRENT_RULES.radius -
        adultHalfWidth;
      assert.ok(
        clearance >= exitWater,
        `${site.id}/${route.id}: only ${clearance.toFixed(2)} m of exit water`,
      );
    }
});

test("simultaneous Atlantis and Bermuda territories leave at least50m of neutral water", () => {
  for (const regionId of ["atlantis", "bermuda"]) {
    const sites = getExpedition(regionId).region.bossInstances;
    for (let i = 0; i < sites.length; i++)
      for (const other of sites.slice(i + 1)) {
        const site = sites[i],
          gap =
            new THREE.Vector3(...site.home).distanceTo(
              new THREE.Vector3(...other.home),
            ) -
            site.radius -
            other.radius;
        assert.ok(
          gap >= 50,
          `${regionId} ${site.id}/${other.id}: ${gap.toFixed(2)} m neutral gap`,
        );
      }
  }
});
