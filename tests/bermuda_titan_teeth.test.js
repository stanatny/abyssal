import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  sculptTitan,
  TITAN_MATS,
} from "../src/bermuda_titan_colossus_sculpt.js";

for (const distant of [false, true]) {
  test(`Sleeping titan carries seated teeth on the ${distant ? "far" : "near"} jaws`, () => {
    const g = sculptTitan({ distant });
    const enamel = g.groups.filter(
      (group) => group.materialIndex === TITAN_MATS.teeth,
    );
    assert.equal(enamel.length, 1);
    const { position, skinIndex } = g.attributes;
    const sides = distant ? 4 : 7;
    const rings = distant ? 3 : 5;
    const stride = sides * rings;
    const start = g.index.getX(enamel[0].start);
    // A closed crown with V vertices has 2V - 4 triangles.
    assert.equal(enamel[0].count, 54 * (2 * stride - 4) * 3);
    // Test the actual decoded upper and lower jaw shells, including their
    // independent simplification, rather than an authored row of sample heights.
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
    g.groups = g.groups.filter(
      (group) => group.materialIndex === TITAN_MATS.head,
    );
    const mesh = new T.Mesh(g, Array(TITAN_MATS.head + 1).fill(material));
    const ray = new T.Raycaster();
    ray.ray.direction.set(0, 1, 0);
    function inside(index, own) {
      ray.ray.origin.fromBufferAttribute(position, index);
      const bone = skinIndex.getX(index);
      const hits = ray
        .intersectObject(mesh, false)
        .filter(({ face }) => (skinIndex.getX(face.a) === bone) === own);
      return hits.length % 2 === 1;
    }
    try {
      for (let tooth = 0; tooth < 54; tooth++) {
        const base = start + tooth * stride;
        for (let side = 0; side < sides; side++) {
          const tip = base + stride - sides + side;
          assert.ok(
            inside(base + side, true),
            `Exposed root on tooth ${tooth}`,
          );
          assert.equal(skinIndex.getX(base + side), skinIndex.getX(tip));
          assert.ok(
            !inside(tip, false),
            `Tooth ${tooth} pierces the opposite jaw`,
          );
        }
      }
    } finally {
      material.dispose();
      g.dispose();
    }
  });
}
