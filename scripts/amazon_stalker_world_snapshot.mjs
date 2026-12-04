import * as T from "three";

const TYPES = { Float32Array, Float64Array, Uint16Array, Uint32Array };
function arrayFrom(record) {
  const Type = TYPES[record?.type],
    encoded = record?.bytesBase64 ?? record?.data;
  if (!Type || typeof encoded !== "string")
    throw new TypeError("Unsupported physical snapshot array");
  const bytes = Uint8Array.from(Buffer.from(encoded, "base64"));
  if (bytes.length % Type.BYTES_PER_ELEMENT)
    throw new RangeError("Physical snapshot array byte length is invalid");
  return new Type(bytes.buffer);
}

/** Recreate only captured contact surfaces and exact static shapes, without any art construction. */
export function restoreStalkerPhysicalWorld(snapshot) {
  const root = new T.Group(),
    material = new T.MeshBasicMaterial(),
    geometries = [];
  try {
    const rows = snapshot.terrain ?? snapshot.meshes;
    if (!Array.isArray(rows) || !rows.length || rows.length > 2000)
      throw new TypeError("Missing captured terrain");
    for (const [order, row] of rows.entries()) {
      const metadata = row.metadata ?? row,
        position = arrayFrom(row.position),
        spec = metadata.position,
        geometry = new T.BufferGeometry();
      geometries.push(geometry);
      if (metadata.order !== order || typeof metadata.name !== "string")
        throw new TypeError("Physical snapshot order is invalid");
      if (
        !Number.isInteger(spec.itemSize) ||
        spec.itemSize < 3 ||
        !Number.isInteger(spec.count) ||
        spec.count <= 0 ||
        position.length !== spec.count * spec.stride
      )
        throw new RangeError(
          "Physical snapshot position dimensions are invalid",
        );
      const attribute =
        spec.offset || spec.stride !== spec.itemSize
          ? new T.InterleavedBufferAttribute(
              new T.InterleavedBuffer(position, spec.stride),
              spec.itemSize,
              spec.offset,
              spec.normalized,
            )
          : new T.BufferAttribute(position, spec.itemSize, spec.normalized);
      geometry.setAttribute("position", attribute);
      if (row.index) {
        const indices = arrayFrom(row.index),
          index = metadata.index;
        if (indices.length !== index.count * index.itemSize)
          throw new RangeError(
            "Physical snapshot index dimensions are invalid",
          );
        geometry.setIndex(
          new T.BufferAttribute(indices, index.itemSize, index.normalized),
        );
      }
      const matrix = arrayFrom(row.matrixWorld ?? row.matrix);
      if (matrix.length !== 16 || !matrix.every(Number.isFinite))
        throw new RangeError("Physical snapshot world matrix is invalid");
      const mesh = new T.Mesh(geometry, material);
      mesh.name = metadata.name;
      mesh.userData.terrainContact = true;
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      mesh.matrixWorld.fromArray(matrix);
      root.add(mesh);
    }
    if (!Array.isArray(snapshot.colliders))
      throw new TypeError("Missing captured static colliders");
    const dispose = () => {
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
      root.clear();
    };
    const vector = (value) =>
      Array.isArray(value)
        ? {
            x: value[0],
            y: value[1],
            z: value[2],
            ...(value.length > 3 ? { w: value[3] } : {}),
          }
        : value;
    const colliders = snapshot.colliders.map((source) => {
      if (!Array.isArray(source.position)) return structuredClone(source);
      const collider = Object.fromEntries(
        Object.entries(source).filter(
          ([key, value]) => key !== "position" && value !== null,
        ),
      );
      [collider.x, collider.y, collider.z] = source.position;
      for (const key of ["x", "y", "z"])
        if (collider[key] === null) delete collider[key];
      for (const key of ["halfSize", "axes", "rotation", "a", "b"])
        if (collider[key]) collider[key] = vector(collider[key]);
      return collider;
    });
    return { root, colliders, dispose };
  } catch (error) {
    for (const geometry of geometries) geometry.dispose();
    material.dispose();
    throw error;
  }
}
