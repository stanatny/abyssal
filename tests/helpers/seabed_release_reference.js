import assert from "node:assert/strict";

// 冻结地板仍锁定拓扑、XZ、UV 和宿主变换；仅授权的高程、重算法线和 HF 表面可改变。
export function assertSeabedFloorRevision(
  actual,
  reference,
  {
    region,
    heightAt,
    referenceHeightAt,
    maximumDelta,
    normalMode = "triangles",
    allowCellDiagonal = false,
  },
) {
  assert.ok(actual?.isMesh && reference?.isMesh, `${region}: floor meshes`);
  assert.equal(actual.name, reference.name);
  assert.deepEqual(actual.matrix.toArray(), reference.matrix.toArray());
  assert.deepEqual(actual.position.toArray(), reference.position.toArray());
  assert.deepEqual(actual.quaternion.toArray(), reference.quaternion.toArray());
  assert.deepEqual(actual.scale.toArray(), reference.scale.toArray());
  const geometry = actual.geometry,
    old = reference.geometry,
    position = geometry.attributes.position,
    prior = old.attributes.position;
  assert.deepEqual(
    Object.keys(geometry.attributes),
    Object.keys(old.attributes),
  );
  assert.equal(position.count, prior.count);
  if (allowCellDiagonal) {
    const indices = geometry.index.array,
      before = old.index.array;
    assert.equal(indices.length, before.length);
    assert.equal(indices.length % 6, 0);
    const boundary = (values) => {
      const edges = new Map();
      for (let i = 0; i < 6; i += 3)
        for (const [a, b] of [
          [0, 1],
          [1, 2],
          [2, 0],
        ]) {
          const key = [values[i + a], values[i + b]]
            .sort((x, y) => x - y)
            .join(",");
          edges.set(key, (edges.get(key) || 0) + 1);
        }
      return [...edges]
        .filter(([, count]) => count === 1)
        .map(([key]) => key)
        .sort();
    };
    for (let i = 0; i < indices.length; i += 6) {
      const current = Array.from(indices.subarray(i, i + 6)),
        prior = Array.from(before.subarray(i, i + 6));
      if (current.every((value, j) => value === prior[j])) continue;
      // 只可在原四顶点单元内改选另一条对角线，边界、面数、绕序都不变。
      assert.deepEqual(
        [...new Set(current)].sort((a, b) => a - b),
        [...new Set(prior)].sort((a, b) => a - b),
      );
      assert.equal(new Set(current).size, 4);
      assert.deepEqual(boundary(current), boundary(prior));
      for (let j = 0; j < 6; j += 3) {
        const [a, b, c] = current.slice(j, j + 3);
        const y =
          (position.getZ(b) - position.getZ(a)) *
            (position.getX(c) - position.getX(a)) -
          (position.getX(b) - position.getX(a)) *
            (position.getZ(c) - position.getZ(a));
        assert.ok(y > 0, `${region}: upward triangle winding`);
      }
      const ids = [...new Set(prior)],
        x = ids.reduce((sum, id) => sum + position.getX(id), 0) / 4,
        z = ids.reduce((sum, id) => sum + position.getZ(id), 0) / 4;
      assert.ok(
        ids.some(
          (id) => position.getY(id) !== old.attributes.position.getY(id),
        ) || heightAt(x, z) !== referenceHeightAt(x, z),
        `${region}: diagonal changes only in a relieved cell`,
      );
    }
  } else assert.deepEqual(geometry.index?.array, old.index?.array);
  let changed = 0;
  for (let i = 0; i < position.count; i++) {
    assert.equal(position.getX(i), prior.getX(i), `${region}: floor X ${i}`);
    assert.equal(position.getZ(i), prior.getZ(i), `${region}: floor Z ${i}`);
    const y = position.getY(i),
      before = prior.getY(i);
    const x = position.getX(i),
      z = position.getZ(i),
      delta = heightAt(x, z) - referenceHeightAt(x, z);
    if (delta === 0)
      assert.equal(y, before, `${region}: untouched floor Y ${i}`);
    else
      assert.ok(
        Math.abs(y - Math.fround(before + delta)) <= 0.0002,
        `${region}: exact authorized sampler delta at vertex ${i}`,
      );
    assert.ok(
      Math.abs(y - before) <= maximumDelta,
      `${region}: bounded authorized floor Y ${i}`,
    );
    if (y !== before) changed++;
  }
  assert.ok(changed > 0, `${region}: actual localized relief`);
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    assert.equal(attribute.itemSize, old.attributes[name].itemSize);
    assert.equal(attribute.normalized, old.attributes[name].normalized);
    if (!["position", "normal", "color"].includes(name))
      assert.deepEqual(attribute.array, old.attributes[name].array);
    if (name === "color")
      assert.ok(
        attribute.array.every(
          (value) => Number.isFinite(value) && value >= 0 && value <= 1,
        ),
        `${region}: finite bounded floor pigment`,
      );
  }
  if (normalMode === "sampler") {
    const normal = geometry.attributes.normal,
      oldNormal = old.attributes.normal;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i),
        probes = [
          [x - 0.05, z],
          [x + 0.05, z],
          [x, z - 0.05],
          [x, z + 0.05],
        ],
        values = probes.map(([px, pz]) => heightAt(px, pz));
      if (
        probes.every(([px, pz], j) => values[j] === referenceHeightAt(px, pz))
      ) {
        for (let axis = 0; axis < 3; axis++)
          assert.equal(
            normal.array[i * 3 + axis],
            oldNormal.array[i * 3 + axis],
          );
      } else {
        const nx = values[0] - values[1],
          nz = values[2] - values[3],
          inverse = 1 / Math.hypot(nx, 0.1, nz);
        assert.ok(
          Math.hypot(
            normal.getX(i) - nx * inverse,
            normal.getY(i) - 0.1 * inverse,
            normal.getZ(i) - nz * inverse,
          ) < 0.0002,
          `${region}: sampler normals at vertex ${i}`,
        );
      }
    }
  } else {
    const recomputed = geometry.clone();
    try {
      recomputed.computeVertexNormals();
      assert.deepEqual(
        geometry.attributes.normal.array,
        recomputed.attributes.normal.array,
        `${region}: normals follow final triangles`,
      );
    } finally {
      recomputed.dispose();
    }
  }
  assert.equal(actual.material.userData.seabedSurface?.region, region);
  assert.equal(actual.material.transparent, false);
  return { vertices: position.count, changed };
}

// 历史礁石碰撞仍逐字段锁定；实例只可沿 Y 与它自己的冻结碰撞中心同步重贴地形。
export function assertGroundedOutcropMatrices(root, colliders) {
  const rocks = colliders.filter(
    (collider) => collider.kind === "atlantis_reef",
  );
  const lookup = new Map(
    rocks.map((row) => [`${Math.fround(row.x)},${Math.fround(row.z)}`, row]),
  );
  let count = 0;
  root.traverse((node) => {
    if (
      !node.isInstancedMesh ||
      node.parent?.name !== "atlantis_outcrop_clusters"
    )
      return;
    const matrices = node.instanceMatrix.array;
    for (let i = 0; i < node.count; i++) {
      const offset = i * 16,
        row = lookup.get(`${matrices[offset + 12]},${matrices[offset + 14]}`);
      assert.ok(row, "Outcrop instance retains a frozen collider XZ");
      assert.equal(matrices[offset + 13], Math.fround(row.y));
      count++;
    }
  });
  assert.equal(count, rocks.length);
  assert.equal(count, 64);
}
