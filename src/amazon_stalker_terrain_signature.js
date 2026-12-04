const encoder = new TextEncoder();

async function digest(parts) {
  if (!globalThis.crypto?.subtle)
    throw new Error("SHA-256 is unavailable in this browser context");
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0),
    combined = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    combined.set(part, offset);
    offset += part.byteLength;
  }
  const result = await globalThis.crypto.subtle.digest("SHA-256", combined);
  return [...new Uint8Array(result)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function framed(bytes) {
  const length = new Uint32Array([bytes.byteLength]);
  return [new Uint8Array(length.buffer), bytes];
}

const bytesOf = (array) =>
  new Uint8Array(array.buffer, array.byteOffset, array.byteLength);

/** 与真实地面索引读取同一组网格，包含完整属性字节、索引、顺序和世界矩阵。 */
export async function stalkerTerrainSignature(root) {
  if (!root?.traverse || !root.updateWorldMatrix)
    throw new TypeError("Stalker terrain signature requires a scene root");
  root.updateWorldMatrix(true, true);
  const parts = [encoder.encode("abyssal-stalker-terrain-v1\0")];
  let count = 0;
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.terrainContact !== true) return;
    const position = mesh.geometry?.attributes?.position,
      index = mesh.geometry?.index;
    if (!position) return;
    const array = position.isInterleavedBufferAttribute
        ? position.data.array
        : position.array,
      metadata = {
        order: count++,
        name: mesh.name,
        position: {
          type: array.constructor.name,
          itemSize: position.itemSize,
          count: position.count,
          normalized: position.normalized,
          offset: position.offset ?? 0,
          stride: position.data?.stride ?? position.itemSize,
        },
        index: index
          ? {
              type: index.array.constructor.name,
              count: index.count,
              itemSize: index.itemSize,
              normalized: index.normalized,
            }
          : null,
      };
    parts.push(
      ...framed(encoder.encode(JSON.stringify(metadata))),
      ...framed(bytesOf(new Float64Array(mesh.matrixWorld.elements))),
      ...framed(bytesOf(array)),
    );
    if (index) parts.push(...framed(bytesOf(index.array)));
  });
  if (!count)
    throw new Error("Stalker terrain signature found no contact meshes");
  return digest(parts);
}

const vector = (value, quaternion = false) =>
  value
    ? [
        value.x ?? 0,
        value.y ?? 0,
        value.z ?? 0,
        ...(quaternion ? [value.w ?? 1] : []),
      ]
    : null;

/** 只编码碰撞窄相及静态粗筛真正读取的形状数字，保留原顺序及重复项。 */
export async function stalkerColliderSignature(colliders) {
  if (!Array.isArray(colliders))
    throw new TypeError("Stalker collider signature requires a collider array");
  const records = colliders.map((collider) => ({
    type: collider.type ?? "sphere",
    position: [collider.x ?? null, collider.y ?? null, collider.z ?? null],
    radius: collider.radius ?? null,
    thickness: collider.thickness ?? null,
    boundsRadius: collider.boundsRadius ?? null,
    halfSize: vector(collider.halfSize),
    axes: vector(collider.axes),
    rotation: vector(collider.rotation, true),
    a: vector(collider.a),
    b: vector(collider.b),
  }));
  return digest([
    encoder.encode("abyssal-stalker-colliders-v1\0"),
    encoder.encode(
      JSON.stringify(records, (_key, value) => {
        if (typeof value === "number" && !Number.isFinite(value))
          throw new RangeError(
            "Stalker collider signature contains nonfinite geometry",
          );
        return value;
      }),
    ),
  ]);
}

/** 缓存网络也单独签名；实际地形相同不代表误改过的节点与边仍然可信。 */
export async function stalkerGraphSignature(points, edges) {
  return digest([
    encoder.encode("abyssal-stalker-graph-v1\0"),
    encoder.encode(JSON.stringify([points, edges])),
  ]);
}
