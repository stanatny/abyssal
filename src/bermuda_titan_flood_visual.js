import * as THREE from "three";
import { createTitanFloodMaterial } from "./bermuda_titan_flood_material.js";

// Each connected cell contains the two triangles the contact sampler uses.
// The rippled, cooling shoreline is rendered within those triangles.
export function createTitanFloodVisual(parent, source) {
  const cellCapacity = 4096,
    vertexCapacity = cellCapacity * 4;
  const geometry = new THREE.BufferGeometry();
  function attribute(name, array, size, normalized = false) {
    const a = new THREE.BufferAttribute(array, size, normalized).setUsage(
      THREE.DynamicDrawUsage,
    );
    geometry.setAttribute(name, a);
    return a;
  }
  const position = attribute(
    "position",
    new Float32Array(vertexCapacity * 3),
    3,
  );
  const fluid = attribute("aFluid", new Float32Array(vertexCapacity * 3), 3);
  const coords = attribute("aCell", new Uint8Array(vertexCapacity * 2), 2);
  const banks = attribute("aBanks", new Uint8Array(vertexCapacity * 4), 4);
  const indices = new Uint16Array(cellCapacity * 6);
  const local = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  for (let i = 0; i < cellCapacity; i++) {
    const start = i * 4;
    indices.set(
      [start, start + 1, start + 2, start + 2, start + 1, start + 3],
      i * 6,
    );
    for (let j = 0; j < 4; j++) coords.setXY(start + j, ...local[j]);
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  const appearance = createTitanFloodMaterial(source);
  const mesh = new THREE.Mesh(geometry, appearance.material);
  mesh.name = "bermuda_titan_accumulating_lava";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  mesh.onBeforeRender = appearance.sync;
  parent.add(mesh);
  let previous = null;
  const occupied = new Set();

  function update(field) {
    mesh.visible = field.patches.length > 0;
    if (field === previous) return;
    previous = field;
    const count = field.patches.length / 2;
    if (!Number.isInteger(count) || count > cellCapacity)
      throw new RangeError("Invalid titan flood cell count");
    if (!count) {
      geometry.setDrawRange(0, 0);
      return;
    }
    const first = field.patches[0];
    const size =
      field.cellSize ??
      Math.abs(field.nodes[first[2]].x - field.nodes[first[0]].x);
    const cellKey = (x, z) =>
      Math.round(x / size) + Math.round(z / size) * 4096;
    appearance.material.uniforms.cellWidth.value = size;
    occupied.clear();
    for (let i = 0; i < count; i++) {
      const n = field.nodes[field.patches[i * 2][0]];
      occupied.add(cellKey(n.x, n.z));
    }
    for (let i = 0; i < count; i++) {
      const [a, c, b] = field.patches[i * 2],
        d = field.patches[i * 2 + 1][2];
      const n = field.nodes[a],
        k = cellKey(n.x, n.z);
      const west = Number(!occupied.has(k - 1)),
        east = Number(!occupied.has(k + 1));
      const south = Number(!occupied.has(k - 4096)),
        north = Number(!occupied.has(k + 4096));
      for (const [j, id] of [a, c, b, d].entries()) {
        const q = field.nodes[id],
          out = i * 4 + j;
        const height = q.height;
        // An inundated cell under a low rock overhang has no free surface there.
        // Interpolate signed headroom to end the surface at the physical rock face.
        const headroom =
          q.roof === undefined
            ? 20
            : q.roof - height + q.wet * Math.min(0, q.roof - field.level);
        position.setXYZ(out, q.x, height, q.z);
        fluid.setXYZ(out, q.wet, height - q.floor, headroom);
        banks.setXYZW(out, west, east, south, north);
      }
    }
    for (const a of [position, fluid, banks]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4 * a.itemSize);
      a.needsUpdate = true;
    }
    geometry.setDrawRange(0, count * 6);
  }
  return {
    mesh,
    update,
    bufferBytes:
      indices.byteLength +
      Object.values(geometry.attributes).reduce(
        (sum, a) => sum + a.array.byteLength,
        0,
      ),
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      appearance.material.dispose();
    },
  };
}
