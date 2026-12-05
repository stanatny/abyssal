import assert from "node:assert/strict";
import test from "node:test";
import skin from "../src/assets/models/bermuda_caldera_hf_skin.json" with { type: "json" };

const body = skin.parts.find((part) => part.tag === "body");
function unpack(encoded, ArrayType) {
  const bytes = Uint8Array.from(Buffer.from(encoded, "base64"));
  return new ArrayType(bytes.buffer);
}

for (const lod of ["near", "far"]) {
  test(`the ${lod} torso is a closed shell after coordinate quantization`, () => {
    const coords = unpack(body.pos, Int16Array);
    const triangles = unpack(body[lod], Uint16Array);
    const coordinateIds = new Map();
    const ids = [];
    for (let i = 0; i < coords.length; i += 3) {
      const key = coords.subarray(i, i + 3).join(",");
      if (!coordinateIds.has(key)) coordinateIds.set(key, coordinateIds.size);
      ids.push(coordinateIds.get(key));
    }
    const edgeUses = new Map();
    const faces = new Set();
    for (let i = 0; i < triangles.length; i += 3) {
      const face = [
        ids[triangles[i]],
        ids[triangles[i + 1]],
        ids[triangles[i + 2]],
      ];
      assert.equal(new Set(face).size, 3, "Collapsed face");
      const id = face.toSorted((a, b) => a - b).join("/");
      assert.ok(!faces.has(id), "Duplicate face");
      faces.add(id);
      for (let j = 0; j < 3; j++) {
        const a = face[j],
          b = face[(j + 1) % 3];
        const key = Math.min(a, b) * coordinateIds.size + Math.max(a, b);
        edgeUses.set(key, (edgeUses.get(key) || 0) + 1);
      }
    }
    assert.ok(
      [...edgeUses.values()].every((count) => count === 2),
      "Open or non-manifold shell",
    );
  });
}
