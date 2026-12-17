import assert from "node:assert/strict";
import test from "node:test";
import skin from "../src/assets/models/bermuda_caldera_hf_skin.json" with { type: "json" };

const shells = [
  ["torso", "body", 0],
  ["skull", "head", 1],
  ["jaw", "head", 2],
];

function unpack(encoded, ArrayType) {
  const bytes = Uint8Array.from(Buffer.from(encoded, "base64"));
  return new ArrayType(bytes.buffer);
}

for (const [name, tag, joint] of shells) {
  const part = skin.parts.find(
    (item) => item.tag === tag && item.joint === joint,
  );
  for (const lod of ["near", "far"]) {
    test(`the ${lod} ${name} is a closed shell after coordinate quantization`, () => {
      assert.ok(part);
      const coords = unpack(part.pos, Int16Array);
      const triangles = unpack(part[lod], Uint16Array);
      const coordinateIds = new Map();
      const ids = [];
      for (let i = 0; i < coords.length; i += 3) {
        const key = coords.subarray(i, i + 3).join(",");
        if (!coordinateIds.has(key)) coordinateIds.set(key, coordinateIds.size);
        ids.push(coordinateIds.get(key));
      }
      const directedEdges = new Set();
      const usedVertices = new Set();
      const stride = coordinateIds.size;
      const faces = new Set();
      for (let i = 0; i < triangles.length; i += 3) {
        const face = [
          ids[triangles[i]],
          ids[triangles[i + 1]],
          ids[triangles[i + 2]],
        ];
        assert.ok(!face.includes(undefined), "Index outside vertex buffer");
        assert.equal(new Set(face).size, 3, "Collapsed face");
        const id = face.toSorted((a, b) => a - b).join("/");
        assert.ok(!faces.has(id), "Duplicate face");
        faces.add(id);
        for (let j = 0; j < 3; j++) {
          const a = face[j],
            b = face[(j + 1) % 3];
          usedVertices.add(a);
          const key = a * stride + b;
          assert.ok(
            !directedEdges.has(key),
            "Non-manifold edge or inconsistent winding",
          );
          directedEdges.add(key);
        }
      }
      // 每条边必须由两个相邻面沿相反方向各经过一次。
      for (const key of directedEdges) {
        const reverse = (key % stride) * stride + Math.floor(key / stride);
        assert.ok(directedEdges.has(reverse), "Open shell");
      }
      // 两档共用顶点表，只统计本档用到的顶点。
      assert.equal(
        usedVertices.size - directedEdges.size / 2 + faces.size,
        2,
        "Unexpected shell topology",
      );
    });
  }
}
