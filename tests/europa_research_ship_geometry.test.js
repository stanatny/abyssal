import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  clipMeshToBox,
  subtractMeshBox,
} from "../scripts/europa_research_ship_geometry.mjs";

const rectangle = (minX, maxX, minY, maxY, minZ = -0.1, maxZ = 0.1) =>
  new THREE.Box3(
    new THREE.Vector3(minX, minY, minZ),
    new THREE.Vector3(maxX, maxY, maxZ),
  );
function triangle() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-2, -2, 0, 2, -2, 0, 0, 2, 0], 3),
  );
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([1, 0, 1, 0, 1, 1, 0, 0, 1], 3),
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2),
  );
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute([0, 0, 1, 1, 0, 0, 0.5, 1, 0.5], 3),
  );
  geometry.setIndex([0, 1, 2]);
  return geometry;
}
function triangles(g) {
  const p = g.attributes.position,
    index = g.index,
    out = [];
  for (let i = 0; i < (index?.count ?? p.count); i += 3)
    out.push(
      [0, 1, 2].map((k) =>
        new THREE.Vector3().fromBufferAttribute(
          p,
          index ? index.getX(i + k) : i + k,
        ),
      ),
    );
  return out;
}
function area(g) {
  return triangles(g).reduce(
    (sum, [a, b, c]) =>
      sum +
      new THREE.Vector3()
        .crossVectors(b.clone().sub(a), c.clone().sub(a))
        .length() /
        2,
    0,
  );
}
const near = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
function rayHits(g, x, y) {
  const material = new THREE.MeshBasicMaterial(),
    mesh = new THREE.Mesh(g, material);
  mesh.updateMatrixWorld(true);
  try {
    return new THREE.Raycaster(
      new THREE.Vector3(x, y, 3),
      new THREE.Vector3(0, 0, -1),
    ).intersectObject(mesh).length;
  } finally {
    material.dispose();
  }
}
function assertSurfaces(g) {
  assert.equal(g.index, null);
  assert.equal(g.attributes.position.count % 3, 0);
  for (const attribute of Object.values(g.attributes))
    for (const value of attribute.array) assert.ok(Number.isFinite(value));
  for (const [a, b, c] of triangles(g)) {
    const n = new THREE.Vector3().crossVectors(
      b.clone().sub(a),
      c.clone().sub(a),
    );
    assert.ok(n.lengthSq() > 0);
    assert.ok(n.z > 0, "clipping preserves positive source winding");
  }
  const n = g.attributes.normal;
  if (n)
    for (let i = 0; i < n.count; i++)
      near(new THREE.Vector3().fromBufferAttribute(n, i).length(), 1);
}

test("Indexed triangles are cut at every box edge with exact area, affine UV/color and source-barycentric normalized normals", () => {
  const source = triangle(),
    out = clipMeshToBox(source, rectangle(-0.5, 0.5, -0.5, 0.5));
  try {
    near(area(out), 1);
    assertSurfaces(out);
    for (let i = 0; i < out.attributes.position.count; i++) {
      const x = out.attributes.position.getX(i),
        y = out.attributes.position.getY(i);
      assert.ok(
        x >= -0.500001 && x <= 0.500001 && y >= -0.500001 && y <= 0.500001,
      );
      near(out.attributes.uv.getX(i), (x + 2) / 4);
      near(out.attributes.uv.getY(i), (y + 2) / 4);
      near(out.attributes.color.getX(i), (x + 2) / 4);
      near(out.attributes.color.getY(i), (y + 2) / 4);
      near(out.attributes.color.getZ(i), 1 - (x + 2) / 4);
      const c = (y + 2) / 4,
        b = (x + 2 - 2 * c) / 4,
        a = 1 - b - c;
      const expected = new THREE.Vector3(a, b, 1).normalize(),
        actual = new THREE.Vector3().fromBufferAttribute(
          out.attributes.normal,
          i,
        );
      assert.ok(
        actual.distanceTo(expected) < 1e-6,
        "normal interpolation stays barycentric through multiple clip planes before normalization",
      );
    }
  } finally {
    source.dispose();
    out.dispose();
  }
});

test("Subtracting a real door removes triangle interiors even though both source centroids and every corner miss the cutter", () => {
  const source = new THREE.PlaneGeometry(8, 6),
    box = rectangle(-1, 1, -3.5, 1),
    out = subtractMeshBox(source, box);
  try {
    near(area(source), 48);
    near(area(out), 40);
    assertSurfaces(out);
    for (const [x, y] of [
      [0, 0],
      [0.7, -2.5],
      [-0.8, 0.8],
      [0, -2.9],
    ])
      assert.equal(rayHits(out, x, y), 0, `door is open at${x}/${y}`);
    for (const [x, y] of [
      [2, 0.2],
      [-2, -0.7],
      [0.2, 2.5],
      [3.7, -2.4],
    ])
      assert.equal(
        rayHits(out, x, y),
        1,
        `adjacent wall remains solid at${x}/${y}`,
      );
  } finally {
    source.dispose();
    out.dispose();
  }
});

test("Sequential six-plane subtraction emits a disjoint complement, including a cutter face coplanar with the wall", () => {
  for (const z of [
    [-0.2, 0.2],
    [0, 1],
    [-1, 0],
  ]) {
    const source = new THREE.PlaneGeometry(8, 6),
      out = subtractMeshBox(source, rectangle(-1, 1, -1, 1, ...z));
    try {
      near(area(out), 44);
      assertSurfaces(out);
      for (let x = -3.83; x < 3.9; x += 0.43)
        for (let y = -2.79; y < 2.9; y += 0.47) {
          const inside = Math.abs(x) < 1 && Math.abs(y) < 1;
          assert.equal(
            rayHits(out, x, y),
            inside ? 0 : 1,
            `outside pieces neither overlap nor leave holes at${x}/${y}/${z}`,
          );
        }
    } finally {
      source.dispose();
      out.dispose();
    }
  }
});

test("Clipping a sloped three-dimensional surface preserves its plane and oriented area", () => {
  const source = triangle(),
    p = source.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setZ(i, p.getX(i) * 0.3 + p.getY(i) * 0.2);
  const out = clipMeshToBox(source, rectangle(-0.5, 0.5, -0.5, 0.5, -2, 2));
  try {
    near(area(out), Math.sqrt(1.13));
    for (let i = 0; i < out.attributes.position.count; i++)
      near(
        out.attributes.position.getZ(i),
        out.attributes.position.getX(i) * 0.3 +
          out.attributes.position.getY(i) * 0.2,
      );
    assertSurfaces(out);
  } finally {
    source.dispose();
    out.dispose();
  }
});

test("Normalized RGBA vertex colors survive clipping without being confused with integer byte values", () => {
  const source = triangle();
  source.setAttribute(
    "color",
    new THREE.Uint8BufferAttribute(
      [0, 0, 255, 128, 255, 0, 0, 128, 128, 255, 128, 128],
      4,
      true,
    ),
  );
  const out = clipMeshToBox(source, rectangle(-0.5, 0.5, -0.5, 0.5));
  try {
    assert.equal(out.attributes.color.itemSize, 4);
    for (let i = 0; i < out.attributes.color.count; i++) {
      near(out.attributes.color.getW(i), 128 / 255);
      assert.ok(
        out.attributes.color.getX(i) >= 0 && out.attributes.color.getX(i) <= 1,
      );
    }
  } finally {
    source.dispose();
    out.dispose();
  }
});

test("Empty, tangent and disjoint results are finite and never emit degenerate triangles", () => {
  const source = triangle(),
    empty = clipMeshToBox(source, rectangle(8, 9, 8, 9)),
    tangent = clipMeshToBox(source, rectangle(2, 3, -2, -1)),
    unchanged = subtractMeshBox(source, rectangle(8, 9, 8, 9));
  try {
    assert.equal(empty.attributes.position.count, 0);
    assert.equal(tangent.attributes.position.count, 0);
    near(area(unchanged), area(source));
    assertSurfaces(empty);
    assertSurfaces(tangent);
    assertSurfaces(unchanged);
  } finally {
    source.dispose();
    empty.dispose();
    tangent.dispose();
    unchanged.dispose();
  }
});

test("Input arrays, groups and bounds are unchanged; result buffers and disposal belong to the caller", () => {
  const source = new THREE.PlaneGeometry(8, 6);
  source.clearGroups();
  source.addGroup(0, 3, 2);
  source.addGroup(3, 3, 4);
  const arrays = Object.fromEntries(
      Object.entries(source.attributes).map(([name, a]) => [
        name,
        a.array.slice(),
      ]),
    ),
    index = source.index.array.slice(),
    groups = structuredClone(source.groups),
    box = rectangle(-1, 1, -1, 1),
    boxBefore = box.clone();
  let disposed = 0;
  source.addEventListener("dispose", () => disposed++);
  const clipped = clipMeshToBox(source, box),
    cut = subtractMeshBox(source, box);
  try {
    for (const [name, a] of Object.entries(source.attributes)) {
      assert.deepEqual(a.array, arrays[name]);
      assert.notEqual(a.array, clipped.attributes[name].array);
      assert.notEqual(a.array, cut.attributes[name].array);
    }
    assert.deepEqual(source.index.array, index);
    assert.deepEqual(source.groups, groups);
    assert.equal(source.boundingBox, null);
    assert.deepEqual(box, boxBefore);
    assert.ok(cut.groups.length >= 2);
    assert.ok(
      cut.groups.every(
        (g) => [2, 4].includes(g.materialIndex) && g.count % 3 === 0,
      ),
    );
    assert.equal(
      cut.groups.reduce((n, g) => n + g.count, 0),
      cut.attributes.position.count,
    );
    clipped.attributes.position.setXYZ(0, 900, 800, 700);
    assert.deepEqual(source.attributes.position.array, arrays.position);
    clipped.dispose();
    cut.dispose();
    assert.equal(disposed, 0);
  } finally {
    source.dispose();
  }
  assert.equal(disposed, 1);
});

test("Degenerate source faces are removed and a missing normal direction falls back to the source winding", () => {
  const source = triangle();
  source.attributes.normal.array.fill(0);
  const out = clipMeshToBox(source, rectangle(-0.5, 0.5, -0.5, 0.5));
  const line = new THREE.BufferGeometry();
  line.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 2, 0, 0], 3),
  );
  line.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
  );
  line.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 1, 0], 2),
  );
  const removed = subtractMeshBox(line, rectangle(5, 6, 5, 6));
  try {
    assertSurfaces(out);
    assert.equal(removed.attributes.position.count, 0);
  } finally {
    source.dispose();
    out.dispose();
    line.dispose();
    removed.dispose();
  }
});

test("Interleaved source attributes and unbounded cutter axes preserve the same clipped surface", () => {
  const source = triangle(),
    interleaved = new THREE.BufferGeometry(),
    rows = [];
  for (let i = 0; i < 3; i++)
    rows.push(
      ...new THREE.Vector3()
        .fromBufferAttribute(source.attributes.position, i)
        .toArray(),
      0,
      0,
      1,
      source.attributes.uv.getX(i),
      source.attributes.uv.getY(i),
    );
  const buffer = new THREE.InterleavedBuffer(new Float32Array(rows), 8);
  interleaved.setAttribute(
    "position",
    new THREE.InterleavedBufferAttribute(buffer, 3, 0),
  );
  interleaved.setAttribute(
    "normal",
    new THREE.InterleavedBufferAttribute(buffer, 3, 3),
  );
  interleaved.setAttribute(
    "uv",
    new THREE.InterleavedBufferAttribute(buffer, 2, 6),
  );
  interleaved.setIndex([0, 1, 2]);
  const before = buffer.array.slice(),
    clipped = clipMeshToBox(
      interleaved,
      rectangle(-0.5, 0.5, -0.5, 0.5, -Infinity, Infinity),
    );
  const all = rectangle(
      -Infinity,
      Infinity,
      -Infinity,
      Infinity,
      -Infinity,
      Infinity,
    ),
    removed = subtractMeshBox(interleaved, all);
  try {
    near(area(clipped), 1);
    assertSurfaces(clipped);
    assert.equal(removed.attributes.position.count, 0);
    assert.deepEqual(buffer.array, before);
  } finally {
    source.dispose();
    interleaved.dispose();
    clipped.dispose();
    removed.dispose();
  }
});

test("Offline Float64 positions retain small architectural cuts at large coordinate offsets", () => {
  const source = triangle(),
    offset = 1e7,
    values = new Float64Array(source.attributes.position.array);
  for (let i = 0; i < values.length; i += 3) values[i] += offset;
  source.setAttribute("position", new THREE.BufferAttribute(values, 3));
  const out = clipMeshToBox(
    source,
    rectangle(offset - 0.5, offset + 0.5, -0.5, 0.5),
  );
  try {
    assert.ok(out.attributes.position.array instanceof Float64Array);
    near(area(out), 1);
    assertSurfaces(out);
    for (let i = 0; i < out.attributes.position.count; i++)
      near(
        out.attributes.uv.getX(i),
        (out.attributes.position.getX(i) - offset + 2) / 4,
      );
  } finally {
    source.dispose();
    out.dispose();
  }
});

test("Invalid triangle/index data fails explicitly without mutating or disposing the source", () => {
  const source = triangle();
  let disposed = 0;
  source.addEventListener("dispose", () => disposed++);
  try {
    source.setIndex([0, 1, 8]);
    assert.throws(
      () => clipMeshToBox(source, rectangle(-1, 1, -1, 1)),
      /indices/,
    );
    source.setIndex([0, 1, 2]);
    source.attributes.position.setX(0, NaN);
    assert.throws(
      () => subtractMeshBox(source, rectangle(-1, 1, -1, 1)),
      /finite/,
    );
    source.attributes.position.setX(0, -2);
    assert.throws(
      () => clipMeshToBox(source, rectangle(NaN, 1, -1, 1)),
      /bounds/,
    );
    assert.equal(disposed, 0);
  } finally {
    source.dispose();
  }
});
