import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createBermudaOcean } from "../src/bermuda_ocean.js";

test("Bermuda retains three shader light slots while exact selected sources fade to zero outside their gate", (t) => {
  const scene = new THREE.Scene(),
    ocean = createBermudaOcean(scene);
  t.after(() => ocean.dispose());
  const lights = [];
  ocean.root.traverse((object) => {
    if (object.isPointLight) lights.push(object);
  });
  assert.equal(
    lights.length,
    3,
    "the actual world owns only its original pool",
  );

  // 只观察实际选择器的输入和结果，不替换候选源、照明位置或洞穴规则。
  const selectSources = ocean.lairLighting.selectSources;
  let originalSources,
    selected = [];
  ocean.lairLighting.selectSources = function (candidates, position, ...rest) {
    originalSources ??= candidates.slice();
    assert.deepEqual(candidates, originalSources);
    const actual = selectSources.call(this, candidates, position, ...rest);
    selected = actual.map((source) => ({
      position: source.position.toArray(),
      color: new THREE.Color(source.color).toArray(),
      intensity: source.intensity,
      distance: source.distance,
      active:
        source.position.distanceTo(position) <
        ocean.lairLighting.visibilityDistance(source, position),
    }));
    return actual;
  };

  const origin = ocean.wreck.lightSources[0].position,
    wait = ocean.titan.waitPoint,
    stations = [
      ["outside", new THREE.Vector3(10000, 1000, 10000)],
      ["spawn", new THREE.Vector3(0, -18, 55)],
      ["wreck", origin.clone()],
      [
        "wreck-inside-gate",
        origin.clone().add(new THREE.Vector3(109.999, 0, 0)),
      ],
      ["wreck-on-gate", origin.clone().add(new THREE.Vector3(110, 0, 0))],
      [
        "wreck-outside-gate",
        origin.clone().add(new THREE.Vector3(110.001, 0, 0)),
      ],
      ["cave", wait.clone()],
      ["head", ocean.titan.lightSources[0].position.clone()],
    ],
    rows = [];
  let time = 0;
  for (const phase of ["cooldown", "charging", "breath"])
    for (const highQuality of [true, false]) {
      const state = ocean.titanQuest.state;
      Object.assign(state, {
        completed: 3,
        barrierOpen: true,
        phase,
        relicHeld: true,
        sleeping: false,
        phaseDuration: phase === "charging" ? 2.5 : 3,
        remaining: phase === "charging" ? 1.25 : 1.5,
      });
      ocean.titanQuest.step(0, {
        position: wait,
        previous: wait,
        playerLength: 30,
      });
      for (const [name, position] of stations) {
        time += 0.4;
        ocean.update(time, position, 0, highQuality, position, false);
        const all = [],
          visible = [];
        ocean.root.traverse((object) => {
          if (object.isPointLight) all.push(object);
        });
        ocean.root.traverseVisible((object) => {
          if (object.isPointLight) visible.push(object);
        });
        assert.deepEqual(all, lights, "updates reuse the same three objects");
        rows.push({
          name: `${phase}/${highQuality ? "high" : "smooth"}/${name}`,
          visibleCount: visible.length,
          selected,
          slots: lights.map((light) => ({
            visible: light.visible,
            position: light.position.toArray(),
            color: light.color.toArray(),
            intensity: light.intensity,
            distance: light.distance,
            decay: light.decay,
          })),
        });
      }
    }

  assert.equal(rows.length, 48);
  assert.ok(
    rows.some((row) => !row.selected.some((source) => source.active)),
    "the witness crosses fully dark water",
  );
  assert.ok(
    rows.some((row) =>
      row.selected.some((source) => source.active && source.intensity > 0),
    ),
    "the witness also contains actual active sources",
  );
  for (const row of rows) {
    assert.equal(
      row.visibleCount,
      3,
      `${row.name}: shader slots stay constant`,
    );
    for (let slot = 0; slot < 3; slot++) {
      const actual = row.slots[slot],
        source = row.selected[slot];
      assert.equal(actual.visible, true, `${row.name}/${slot}`);
      assert.equal(
        actual.decay,
        1.4,
        "the physical attenuation stays unchanged",
      );
      assert.equal(
        actual.intensity,
        source?.active ? source.intensity : 0,
        `${row.name}/${slot}: exact intensity or a dark inactive slot`,
      );
      if (!source) continue;
      assert.deepEqual(actual.position, source.position, `${row.name}/${slot}`);
      assert.deepEqual(actual.color, source.color, `${row.name}/${slot}`);
      assert.equal(actual.distance, source.distance, `${row.name}/${slot}`);
    }
  }
});
