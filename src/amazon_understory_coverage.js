import { Box3, Matrix4, Vector3 } from "three";

/** 离线/测试用实际叶面投影验收；只统计三角形并集，不以实例数或包围盒代替覆盖。 */
export function measureUnderstoryCoverage(
  meshes,
  samples,
  {
    cellSize = 16,
    windowSize = 32,
    minHeight = -0.12,
    maxHeight = 3,
    deform,
    maxHorizontalDeform = deform ? Infinity : 0,
  } = {},
) {
  if (!(cellSize > 0 && windowSize > 0 && maxHeight >= minHeight))
    throw new RangeError("Invalid coverage dimensions");
  const covered = new Uint8Array(samples.length),
    buckets = new Map(),
    key = (x, z) => `${x}/${z}`;
  samples.forEach((sample, index) => {
    if (
      ![sample.x, sample.y, sample.z].every(Number.isFinite) ||
      !((sample.normalY ?? 1) > 0 && (sample.normalY ?? 1) <= 1)
    )
      throw new TypeError("Coverage samples must be finite world positions");
    const cell = key(
      Math.floor(sample.x / cellSize),
      Math.floor(sample.z / cellSize),
    );
    if (!buckets.has(cell)) buckets.set(cell, []);
    buckets.get(cell).push(index);
  });
  const instance = new Matrix4(),
    world = new Matrix4(),
    bounds = new Box3(),
    origin = new Vector3(),
    vertex = new Vector3();
  let triangleCount = 0,
    testedTriangles = 0,
    instanceCount = 0;
  for (const mesh of meshes) {
    if (!mesh.isMesh || mesh.isSkinnedMesh)
      throw new TypeError("Coverage expects static or instanced leaf meshes");
    const position = mesh.geometry.attributes.position,
      indices = mesh.geometry.index,
      count = indices?.count ?? position.count,
      vertices = Array.from({ length: position.count }, () => new Vector3());
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
    for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(copy, instance);
        world.multiplyMatrices(mesh.matrixWorld, instance);
      } else world.copy(mesh.matrixWorld);
      instanceCount++;
      triangleCount += count / 3;
      if (Number.isFinite(maxHorizontalDeform)) {
        bounds.copy(mesh.geometry.boundingBox).applyMatrix4(world);
        let nearby = false;
        for (
          let x = Math.floor((bounds.min.x - maxHorizontalDeform) / cellSize);
          x <= Math.floor((bounds.max.x + maxHorizontalDeform) / cellSize) &&
          !nearby;
          x++
        )
          for (
            let z = Math.floor((bounds.min.z - maxHorizontalDeform) / cellSize);
            z <= Math.floor((bounds.max.z + maxHorizontalDeform) / cellSize);
            z++
          )
            if (buckets.has(key(x, z))) {
              nearby = true;
              break;
            }
        if (!nearby) continue;
      }
      origin.setFromMatrixPosition(world);
      const context = { mesh, instanceIndex: copy, origin, matrixWorld: world };
      for (let i = 0; i < vertices.length; i++) {
        vertex.fromBufferAttribute(position, i).applyMatrix4(world);
        deform?.(vertex, context);
        vertices[i].copy(vertex);
      }
      for (let i = 0; i < count; i += 3) {
        const a = vertices[indices ? indices.getX(i) : i],
          b = vertices[indices ? indices.getX(i + 1) : i + 1],
          c = vertices[indices ? indices.getX(i + 2) : i + 2];
        testedTriangles++;
        const abX = b.x - a.x,
          abZ = b.z - a.z,
          acX = c.x - a.x,
          acZ = c.z - a.z,
          determinant = abX * acZ - abZ * acX;
        if (Math.abs(determinant) < 1e-12) continue;
        const minX = Math.floor(Math.min(a.x, b.x, c.x) / cellSize),
          maxX = Math.floor(Math.max(a.x, b.x, c.x) / cellSize),
          minZ = Math.floor(Math.min(a.z, b.z, c.z) / cellSize),
          maxZ = Math.floor(Math.max(a.z, b.z, c.z) / cellSize);
        for (let x = minX; x <= maxX; x++)
          for (let z = minZ; z <= maxZ; z++) {
            const candidates = buckets.get(key(x, z));
            if (!candidates) continue;
            for (const index of candidates) {
              if (covered[index]) continue;
              const sample = samples[index],
                dx = sample.x - a.x,
                dz = sample.z - a.z,
                u = (dx * acZ - dz * acX) / determinant,
                v = (abX * dz - abZ * dx) / determinant;
              if (u < -1e-10 || v < -1e-10 || u + v > 1 + 1e-10) continue;
              const y = a.y + u * (b.y - a.y) + v * (c.y - a.y),
                normalY = sample.normalY ?? 1,
                height = (y - sample.y) * normalY;
              if (height >= minHeight && height <= maxHeight)
                covered[index] = 1;
            }
          }
      }
    }
  }
  const empty = () => ({ samples: 0, covered: 0, area: 0, coveredArea: 0 }),
    total = empty(),
    regions = new Map(),
    windows = new Map();
  function accumulate(row, sample, hit) {
    const weight = sample.weight ?? 1;
    if (!(weight > 0 && Number.isFinite(weight)))
      throw new RangeError("Coverage area weights must be finite and positive");
    row.samples++;
    row.covered += hit;
    row.area += weight;
    row.coveredArea += hit * weight;
  }
  samples.forEach((sample, index) => {
    const region = sample.region ?? "all",
      window = `${region}/${key(Math.floor(sample.x / windowSize), Math.floor(sample.z / windowSize))}`;
    if (!regions.has(region)) regions.set(region, empty());
    if (!windows.has(window)) windows.set(window, empty());
    for (const row of [total, regions.get(region), windows.get(window)])
      accumulate(row, sample, covered[index]);
  });
  const finish = (row) => ({
    ...row,
    coverage: row.area ? row.coveredArea / row.area : 0,
    projectedCoverage: row.samples ? row.covered / row.samples : 0,
  });
  return {
    ...finish(total),
    instances: instanceCount,
    triangles: triangleCount,
    testedTriangles,
    byRegion: Object.fromEntries(
      [...regions].map(([name, row]) => [name, finish(row)]),
    ),
    windows: [...windows].map(([name, row]) => ({ name, ...finish(row) })),
    coveredMask: covered,
  };
}
