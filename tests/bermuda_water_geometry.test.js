import assert from "node:assert/strict";
import test from "node:test";
import {
  createStormWaterGeometry,
  STORM_WATER_MESH as C,
} from "../src/bermuda_water_geometry.js";

test("Both storm meshes use unique shared seam vertices, upward finite nondegenerate faces and only one outer boundary", () => {
  for (const high of [true, false]) {
    const geometry = createStormWaterGeometry(high),
      p = geometry.attributes.position,
      index = geometry.index,
      edges = new Map(),
      locations = new Set();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        key = `${x},${y}`;
      assert.ok([x, y, z].every(Number.isFinite));
      assert.equal(z, 0);
      assert.ok(!locations.has(key), `Duplicate seam at ${key}`);
      locations.add(key);
    }
    let area = 0;
    for (let i = 0; i < index.count; i += 3) {
      const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      assert.ok(ids.every((v) => v >= 0 && v < p.count));
      const [a, b, c] = ids,
        cross =
          (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) -
          (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a));
      assert.ok(cross > 0, `Inverted or degenerate face ${i / 3}`);
      area += cross * 0.5;
      for (let j = 0; j < 3; j++) {
        const first = ids[j],
          second = ids[(j + 1) % 3],
          key = first < second ? `${first}:${second}` : `${second}:${first}`;
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
    const extent = C.ringRadii.at(-1),
      segments = high ? C.highSegments : C.smoothSegments;
    assert.equal(area, (extent * 2) ** 2);
    let boundary = 0;
    for (const [key, uses] of edges) {
      assert.ok(uses === 1 || uses === 2, `Non-manifold edge ${key}`);
      if (uses === 1) {
        boundary++;
        const [a, b] = key.split(":").map(Number);
        assert.ok(
          (Math.abs(p.getX(a)) === extent && p.getX(a) === p.getX(b)) ||
            (Math.abs(p.getY(a)) === extent && p.getY(a) === p.getY(b)),
          `Interior crack ${key}`,
        );
      }
    }
    assert.equal(boundary, segments * 4);
    assert.equal(
      p.count,
      (segments + 1) ** 2 + C.ringRadii.length * segments * 4,
    );
    assert.ok(index.count / 3 < 88000);
    geometry.dispose();
  }
});

test("Dense near core and independently prebuilt Smooth mesh bound vertex buffers and short-wave silhouette sampling", () => {
  const high = createStormWaterGeometry(true),
    smooth = createStormWaterGeometry(false);
  assert.notEqual(
    high.attributes.position.array,
    smooth.attributes.position.array,
  );
  assert.equal((C.coreHalfSize * 2) / C.highSegments, 2.5);
  assert.equal((C.coreHalfSize * 2) / C.smoothSegments, 5);
  assert.equal(high.index.count / 3, 43008);
  assert.equal(smooth.index.count / 3, 13312);
  const bytes = (g) =>
    Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0) +
    g.index.array.byteLength;
  assert.ok(bytes(high) + bytes(smooth) < 1500000);
  assert.ok(
    high.boundingBox.min.z <= -C.maximumDisplacement &&
      high.boundingBox.max.z >= C.maximumDisplacement,
  );
  high.dispose();
  smooth.dispose();
});
