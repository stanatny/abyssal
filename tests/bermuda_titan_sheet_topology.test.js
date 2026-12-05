import test from "node:test";
import assert from "node:assert/strict";
import {
  createTitanLavaSheet,
  createTitanLavaPool,
  sliceTitanLavaSheet,
} from "../src/bermuda_titan_hazards.js";
import { getTitanLavaSheetTopology } from "../src/bermuda_titan_sheet_topology.js";

const FACES = [
    [1, 2, 3],
    [0, 3, 2],
    [0, 1, 3],
    [0, 2, 1],
  ],
  CUBE = [
    [0, 1, 3, 7],
    [0, 1, 5, 7],
    [0, 2, 3, 7],
    [0, 2, 6, 7],
    [0, 4, 5, 7],
    [0, 4, 6, 7],
  ],
  sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }),
  dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function bounds(vertices) {
  const min = { x: Infinity, y: Infinity, z: Infinity },
    max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of vertices)
    for (const key of ["x", "y", "z"]) {
      min[key] = Math.min(min[key], p[key]);
      max[key] = Math.max(max[key], p[key]);
    }
  return { min, max };
}

// 独立保留优化前的完整Map消面算法，不用模板或新的边界位图构造oracle。
function legacyTopology(vertices, rows, columns, rowParameters, cube = CUBE) {
  const idx = (r, c, l = 0) => l * rows * columns + r * columns + c,
    tetrahedra = [],
    cells = [],
    faces = new Map();
  for (let row = 0; row < rows - 1; row++)
    for (let column = 0; column < columns - 1; column++) {
      const ids = [
          idx(row, column),
          idx(row, column + 1),
          idx(row + 1, column),
          idx(row + 1, column + 1),
          idx(row, column, 1),
          idx(row, column + 1, 1),
          idx(row + 1, column, 1),
          idx(row + 1, column + 1, 1),
        ],
        cv = ids.map((i) => vertices[i]);
      cells.push({
        row: Math.floor(rowParameters[row] + 1e-8),
        gridRow: row,
        column,
        vertices: cv,
        tetrahedra: cube,
        bounds: bounds(cv),
        nearMouth: rowParameters[row] < 1 - 1e-8,
        allowLanding: rowParameters[row] >= 11,
      });
      for (const local of cube) {
        let tet = local.map((i) => ids[i]);
        const v = tet.map((i) => vertices[i]);
        if (dot(sub(v[1], v[0]), cross(sub(v[2], v[0]), sub(v[3], v[0]))) < 0)
          tet = [tet[1], tet[0], tet[2], tet[3]];
        tetrahedra.push(tet);
        for (let opposite = 0; opposite < 4; opposite++) {
          const face = FACES[opposite].map((i) => tet[i]),
            a = vertices[face[0]],
            b = vertices[face[1]],
            c = vertices[face[2]];
          if (
            dot(cross(sub(b, a), sub(c, a)), sub(vertices[tet[opposite]], a)) >
            0
          )
            [face[1], face[2]] = [face[2], face[1]];
          const key = [...face].sort((a, b) => a - b).join("/");
          if (faces.has(key)) faces.delete(key);
          else faces.set(key, face);
        }
      }
    }
  return { tetrahedra, cells, boundary: [...faces.values()].flat() };
}
function check(sheet, cube = CUBE) {
  assert.ok(sheet);
  const expected = legacyTopology(
    sheet.vertices,
    sheet.rows,
    sheet.columns,
    sheet.rowParameters,
    cube,
  );
  for (const key of ["tetrahedra", "cells", "boundary"])
    assert.deepEqual(sheet[key], expected[key], key);
  return sheet;
}
const mouth = { x: -123, y: 30, z: -1590 },
  direction = { x: 1, y: 0, z: 0 },
  site = {
    id: "target",
    impact: { x: 21, y: 0.12, z: -1580 },
    normal: { x: 0, y: 1, z: 0 },
    floorAt: (x, z) => Math.sin(x / 17) * 0.4 + Math.cos(z / 13) * 0.2,
  };

test("Sheet, rounded clips and cooling pools preserve every original cell, tetra and boundary index in order", () => {
  for (const width of [18, 48, 64, 153, 180])
    for (const lift of [8, 20])
      for (const seed of [1, 71523]) {
        const sheet = check(
          createTitanLavaSheet(mouth, direction, site, { width, lift, seed }),
        );
        for (const [from, to] of [
          [0, 0.15],
          [0, 6.3],
          [2.25, 8.6],
          [0.15, 12],
          [0, 12],
          [6.3, 12],
          [11.7, 14],
          [12, 14],
        ])
          check(sliceTitanLavaSheet(sheet, from, to));
        for (const temperature of [1, 0.75, 0.250001, 0.1, 0.00000101])
          check(
            createTitanLavaPool(sheet, { temperature, floorAt: site.floorAt }),
          );
        assert.equal(sliceTitanLavaSheet(sheet, 3, 3), null);
        check(
          createTitanLavaPool(sheet, { temperature: 0, floorAt: site.floorAt }),
        );
      }
});

test("Actual-pose orientation signs, flat degeneracy and non-finite vertex values retain legacy outcomes", () => {
  for (const rows of [2, 3, 7, 15, 19])
    for (const columns of [2, 3, 11])
      for (const mode of [0, 1, -1, 2, 3, 4]) {
        const vertices = [];
        for (let layer = 0; layer < 2; layer++)
          for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
              const x = row * 5 + Math.sin(column * 0.4),
                z = column * 3 + Math.cos(row * 0.3),
                y =
                  mode === 0
                    ? 0
                    : mode === 3
                      ? NaN
                      : mode === 4
                        ? Infinity
                        : layer *
                            (mode === 2 ? Math.sin(row + column) : mode) *
                            2 +
                          Math.sin(row * 0.9 + column * 0.5);
              vertices.push({ x, y, z });
            }
        const sheet = {
          id: "synthetic",
          rows,
          columns,
          vertices,
          rowDistances: Array.from({ length: rows }, (_, i) => i * 5),
          impactHeight: 4,
        };
        check(sliceTitanLavaSheet(sheet, 0, rows - 1));
      }
});

test("Returned public arrays remain independently owned while the private bounded template is immutable", () => {
  const first = check(createTitanLavaSheet(mouth, direction, site)),
    saved = structuredClone({
      tetrahedra: first.tetrahedra,
      boundary: first.boundary,
      cells: first.cells,
    });
  check(createTitanLavaSheet(mouth, direction, site, { width: 180, seed: 8 }));
  assert.deepEqual(
    {
      tetrahedra: first.tetrahedra,
      boundary: first.boundary,
      cells: first.cells,
    },
    saved,
  );
  first.tetrahedra[0][0] = -999;
  first.boundary[0] = -999;
  first.cells[0].vertices[0] = { x: 1, y: 2, z: 3 };
  check(createTitanLavaSheet(mouth, direction, site));
  const template = getTitanLavaSheetTopology(15, 11, CUBE, FACES);
  assert.strictEqual(getTitanLavaSheetTopology(15, 11, CUBE, FACES), template);
  assert.throws(() => {
    template[0].ids[0] = -1;
  }, TypeError);
  assert.throws(() => {
    template[0].tetrahedra[0].boundaryMask = 0;
  }, TypeError);
  for (let rows = 2; rows <= 27; rows++)
    getTitanLavaSheetTopology(rows, 3, CUBE, FACES);
  assert.notStrictEqual(
    getTitanLavaSheetTopology(15, 11, CUBE, FACES),
    template,
  );
});

test("Unusual dimensions and publicly modified legacy cell topology fall back to the original algorithm", () => {
  assert.equal(getTitanLavaSheetTopology(1, 11, CUBE, FACES), null);
  assert.equal(getTitanLavaSheetTopology(100, 100, CUBE, FACES), null);
  const sheet = createTitanLavaSheet(mouth, direction, site),
    cube = sheet.cells[0].tetrahedra,
    previous = cube[0][0];
  try {
    cube[0][0] = 2;
    assert.equal(getTitanLavaSheetTopology(15, 11, cube, FACES), null);
    check(createTitanLavaSheet(mouth, direction, site), cube);
  } finally {
    cube[0][0] = previous;
  }
});
