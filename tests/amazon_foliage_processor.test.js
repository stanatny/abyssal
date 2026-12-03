import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  collectFoliageSource,
  foliageComponents,
  planConnectedFoliage,
} from "../scripts/prepare_amazon_foliage_hf_asset.mjs";

function accessor(values, size) {
  return {
    getCount: () => values.length / size,
    getElementSize: () => size,
    getArray: () => values,
    getElement(i, target) {
      for (let c = 0; c < size; c++) target[c] = values[i * size + c];
      return target;
    },
  };
}

function fixture({
  matrix = new THREE.Matrix4(),
  positions,
  normals,
  material = null,
  uv,
} = {}) {
  const p = positions ?? [0, 0, 0, 2, 0, 0, 0, 4, 0];
  const attributes = {
    POSITION: accessor(p, 3),
    NORMAL: accessor(
      normals ?? Array.from({ length: p.length / 3 }, () => [0, 0, 1]).flat(),
      3,
    ),
    ...(uv ? { TEXCOORD_0: accessor(uv, 2) } : {}),
  };
  const primitive = {
    getMode: () => 4,
    listTargets: () => [],
    getMaterial: () => material,
    getAttribute: (name) => attributes[name],
    getIndices: () => accessor([0, 1, 2], 1),
  };
  const mesh = { getName: () => "leaf", listPrimitives: () => [primitive] };
  const node = {
    getMesh: () => mesh,
    getName: () => "leaf-node",
    getSkin: () => null,
    getExtension: () => null,
    getWorldMatrix: () => matrix.elements,
  };
  const document = {
    getRoot: () => ({ listNodes: () => [node], listMeshes: () => [mesh] }),
  };
  return { document, node, mesh, primitive };
}

test("foliage source retains every node instance and reflected primitive winding", () => {
  const a = fixture(),
    b = fixture({ matrix: new THREE.Matrix4().makeScale(-2, 3, 1) });
  const document = {
    getRoot: () => ({
      listNodes: () => [a.node, b.node],
      listMeshes: () => [a.mesh, b.mesh],
    }),
  };
  const result = collectFoliageSource(document);
  assert.equal(result.primitives.length, 2);
  assert.equal(result.indices.length, 6);
  assert.deepEqual(Array.from(result.indices), [0, 1, 2, 3, 5, 4]);
  assert.deepEqual(result.normalization.originalMin, [-4, 0, 0]);
  assert.deepEqual(result.normalization.originalMax, [2, 12, 0]);
  assert.equal(result.positions[5 * 3 + 1], 1);
  assert.ok(
    new THREE.Vector3()
      .fromArray(result.normals, 9)
      .distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-8,
  );
});

test("foliage root uses the rendered stem base, ignoring an unused accessor outlier", () => {
  const { document } = fixture({
    positions: [0, 0, 0, 2, 0, 0, 0, 4, 0, 1000, -1000, 1000],
    matrix: new THREE.Matrix4().makeTranslation(7, 5, -3),
  });
  const result = collectFoliageSource(document);
  assert.deepEqual(result.normalization.center, [8, 5, -3]);
  assert.equal(result.normalization.scale, 0.25);
  assert.deepEqual(
    Array.from(result.positions.subarray(0, 9)),
    [-0.25, 0, 0, 0.25, 0, 0, -0.25, 1, 0],
  );
});

test("foliage connectivity joins duplicated UV-seam positions while retaining a separate leaf", () => {
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 4, 0, 0, 5, 0, 0, 4,
    1, 0,
  ]);
  const groups = foliageComponents(
    positions,
    new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]),
  );
  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups.map((g) => g.length / 3),
    [2, 1],
  );
});

test("foliage processing rejects unsupported appearance rather than silently dropping it", () => {
  const blend = fixture({
    material: {
      getBaseColorTexture: () => null,
      getBaseColorTextureInfo: () => null,
      getAlphaMode: () => "BLEND",
    },
  });
  assert.throws(() => collectFoliageSource(blend.document), /BLEND material/);
  const tiled = fixture({ uv: [-0.1, 0, 1, 0, 0, 1] });
  assert.throws(() => collectFoliageSource(tiled.document), /UV outside/);
  const morph = fixture();
  morph.primitive.listTargets = () => [{}];
  assert.throws(() => collectFoliageSource(morph.document), /unmorphed/);
});

test("foliage repairs only invalid source normals and keeps valid shading normals", () => {
  const { document } = fixture({ normals: [0, 0, 0, 0, 0, 1, 0, 0, 1] });
  const result = collectFoliageSource(document);
  assert.equal(result.repairedSourceNormals, 1);
  assert.deepEqual(Array.from(result.normals), [0, 0, 1, 0, 0, 1, 0, 0, 1]);
});

test("foliage matte override is explicit and retains original surface provenance", () => {
  const sourceTexture = { getImage: () => Buffer.from("source surface") };
  const { document } = fixture({
    material: {
      getName: () => "generated-metallic-leaf",
      getBaseColorTexture: () => null,
      getBaseColorTextureInfo: () => null,
      getBaseColorFactor: () => [1, 1, 1, 1],
      getAlphaMode: () => "OPAQUE",
      getAlphaCutoff: () => 0.5,
      getMetallicRoughnessTexture: () => sourceTexture,
      getMetallicFactor: () => 0.529,
      getRoughnessFactor: () => 1,
    },
  });
  assert.throws(() => collectFoliageSource(document), /explicitly select/);
  const result = collectFoliageSource(document, 0, { materialPolicy: "matte" });
  assert.equal(result.materials[0].metallicRoughnessTexture, sourceTexture);
  assert.equal(result.materials[0].metallicFactor, 0.529);
});

function bridgeSource() {
  return {
    positions: new Float32Array([
      0, 0, 0, 0.2, 0, 0, 0, 0.2, 0, 0.6, 0, 0, 0.8, 0, 0, 0.6, 0.2, 0,
    ]),
    normals: new Float32Array(
      Array.from({ length: 6 }, () => [0, 0, 1]).flat(),
    ),
    indices: new Uint32Array([0, 1, 2, 1, 3, 2, 2, 3, 5, 3, 4, 5]),
  };
}
const splitBridge = (indices) =>
  new Uint32Array([...indices.subarray(0, 3), ...indices.subarray(-3)]);

test("connected foliage protects an actual source bridge without inventing branch geometry", () => {
  const source = bridgeSource();
  let protectedCall = false;
  const simplifier = {
    simplify: (indices) => [splitBridge(indices), 0],
    simplifyWithAttributes(
      indices,
      _positions,
      _stride,
      _attrs,
      _attrStride,
      _weights,
      locks,
    ) {
      protectedCall = true;
      assert.ok(locks[1] && locks[2] && locks[3]);
      return [indices, 0];
    },
  };
  const result = planConnectedFoliage(
    source,
    { targetTriangles: 2, maxError: 0.01 },
    simplifier,
  );
  assert.equal(protectedCall, true);
  assert.equal(result.structuralRepair.report.main.baselinePieces, 2);
  assert.equal(result.structuralRepair.report.main.pieces, 1);
  assert.equal(result.structuralRepair.report.allSourceComponentsWhole, true);
  assert.ok(
    result.structuralRepair.report.main.passes[0].protectedSourceFaces >= 2,
  );
  const q = new Uint16Array(
    Uint8Array.from(Buffer.from(result.position, "base64")).buffer,
  );
  for (let i = 0; i < q.length; i += 3) {
    const p = new THREE.Vector3(
      ...[0, 1, 2].map(
        (a) =>
          result.min[a] + (q[i + a] / 65535) * (result.max[a] - result.min[a]),
      ),
    );
    assert.ok(
      Array.from({ length: source.positions.length / 3 }, (_, v) =>
        new THREE.Vector3().fromArray(source.positions, v * 3),
      ).some((v) => v.distanceTo(p) < 0.00002),
    );
  }
});

test("connected foliage preserves independent leaves and never averages opposite source normals", () => {
  const source = {
    positions: new Float32Array([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 3, 0, 0, 4, 0, 0, 3,
      1, 0,
    ]),
    normals: new Float32Array([
      0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1,
      0, 0, 1,
    ]),
    indices: new Uint32Array([0, 1, 2, 3, 5, 4, 6, 7, 8]),
  };
  const exact = {
    simplify: (indices) => [indices, 0],
    simplifyWithAttributes: (indices) => [indices, 0],
  };
  const result = planConnectedFoliage(
    source,
    { targetTriangles: 2, maxError: 0.01 },
    exact,
  );
  assert.equal(result.structuralRepair.exactWeldedVertices, 6);
  assert.equal(result.structuralRepair.removedDuplicateFaces, 1);
  assert.equal(result.structuralRepair.report.sourceComponents, 2);
  assert.equal(result.structuralRepair.report.postComponents, 2);
  const ns = new Int16Array(
    Uint8Array.from(Buffer.from(result.normal, "base64")).buffer,
  );
  for (let i = 0; i < ns.length; i += 3)
    assert.ok(Math.hypot(ns[i], ns[i + 1], ns[i + 2]) / 32767 > 0.999);
});

test("connected foliage rejects nonfinite inputs and reports a decimator that still severs the bridge", () => {
  const exact = {
      simplify: (indices) => [indices, 0],
      simplifyWithAttributes: (indices) => [indices, 0],
    },
    source = bridgeSource();
  source.positions[0] = NaN;
  assert.throws(
    () =>
      planConnectedFoliage(
        source,
        { targetTriangles: 2, maxError: 0.01 },
        exact,
      ),
    /Nonfinite/,
  );
  assert.throws(
    () =>
      planConnectedFoliage(
        bridgeSource(),
        { targetTriangles: 2, maxError: Infinity },
        exact,
      ),
    /Invalid bounded/,
  );
  const ignoresLocks = {
    simplify: (indices) => [splitBridge(indices), 0],
    simplifyWithAttributes: (indices) => [splitBridge(indices), 0],
  };
  const result = planConnectedFoliage(
    bridgeSource(),
    { targetTriangles: 2, maxError: 0.01, maxPasses: 1 },
    ignoresLocks,
  );
  assert.equal(result.structuralRepair.report.main.pieces, 2);
  assert.equal(result.structuralRepair.report.allSourceComponentsWhole, false);
});
