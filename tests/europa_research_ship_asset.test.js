import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { acquireEuropaResearchShipSkin } from "../src/europa_research_ship_asset.js";

// 独立保留真实船坞 GLB 来源；不把被拒绝的整船幻觉分支当作六舱的来源。
const RAW_SHA256 =
  "0d9da64874d98400dff064ba51190ad1c6e35aaf4b3b73df197a472651f275f3";
const colorURL = new URL(
  "../src/assets/models/europa_research_bay_hf_color.webp",
  import.meta.url,
);
const surfaceURL = new URL(
  "../src/assets/models/europa_research_bay_hf_metallic_roughness.webp",
  import.meta.url,
);
const rawURL = new URL(
  "../.local/research_ship_redraw_20261128/bay_attempt_01/bay_trellis_raw.glb",
  import.meta.url,
);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const decode = (value, Type) =>
  new Type(Uint8Array.from(Buffer.from(value, "base64")).buffer);

function webpSize(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const kind = bytes.toString("ascii", offset, offset + 4),
      length = bytes.readUInt32LE(offset + 4),
      data = offset + 8;
    assert.ok(data + length <= bytes.length);
    if (kind === "VP8X")
      return {
        width: bytes.readUIntLE(data + 4, 3) + 1,
        height: bytes.readUIntLE(data + 7, 3) + 1,
      };
    if (kind === "VP8L") {
      assert.equal(bytes[data], 0x2f);
      const bits = bytes.readUInt32LE(data + 1);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    if (kind === "VP8 ") {
      assert.equal(bytes.toString("hex", data + 3, data + 6), "9d012a");
      return {
        width: bytes.readUInt16LE(data + 6) & 0x3fff,
        height: bytes.readUInt16LE(data + 8) & 0x3fff,
      };
    }
    offset = data + length + (length % 2);
  }
  throw Error("WebP has no image header");
}
function observeDispose(resource) {
  let count = 0;
  resource.addEventListener("dispose", () => count++);
  return () => count;
}
function textureEnvironment(t, { fail = () => false, decodeBitmap } = {}) {
  const keys = ["window", "createImageBitmap"],
    saved = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key)),
    requests = [],
    images = [];
  globalThis.window = { addEventListener() {} };
  globalThis.createImageBitmap =
    decodeBitmap ||
    (async (blob) => {
      const image = {
        ...webpSize(blob.bytes),
        file: blob.file,
        closed: 0,
        close() {
          this.closed++;
        },
      };
      images.push(image);
      return image;
    });
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input),
      file = url.pathname;
    assert.ok([colorURL.pathname, surfaceURL.pathname].includes(file));
    requests.push(file);
    return {
      ok: !fail(file),
      blob: async () => ({ bytes: await readFile(url), file }),
    };
  });
  t.after(() =>
    keys.forEach((key, i) =>
      saved[i]
        ? Object.defineProperty(globalThis, key, saved[i])
        : delete globalThis[key],
    ),
  );
  return { requests, images };
}
function assertSourceMaterial(asset) {
  const source = asset.data.sourceMaterial,
    material = asset.material;
  assert.ok(source && Array.isArray(source.baseColorFactor));
  assert.deepEqual(
    material.color.toArray(),
    source.baseColorFactor.slice(0, 3),
  );
  assert.equal(material.opacity, source.baseColorFactor[3]);
  assert.equal(material.roughness, source.roughnessFactor);
  assert.equal(material.metalness, source.metallicFactor);
  assert.equal(material.side, THREE.FrontSide);
  assert.equal(material.transparent, source.alphaMode === "BLEND");
  assert.equal(
    material.alphaTest,
    source.alphaMode === "MASK" ? source.alphaCutoff : 0,
  );
}

test("The fitted six-room skin retains the real TRELLIS bay source and two distinct delivered PBR images", async () => {
  const asset = acquireEuropaResearchShipSkin();
  try {
    assert.equal(asset.data.source, "Microsoft TRELLIS.2-4B");
    assert.equal(asset.data.sourceSha256, RAW_SHA256);
    assert.equal(asset.data.fitMetadata.textureBake.sourceSha256, RAW_SHA256);
    assert.equal(
      asset.data.fitMetadata.preparedSourceSha256,
      "a93ea60d7e6cd08a7e2efb810642056554b1c50680ea4b05b527ecd2388721d6",
    );
    const provenance = JSON.parse(
      await readFile(
        new URL(
          "../src/assets/models/europa_research_ship_hf_sources.json",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.equal(provenance.generation.rawGlbSha256, RAW_SHA256);
    assert.equal(
      provenance.conversion.preparedMeshSha256,
      asset.data.fitMetadata.preparedSourceSha256,
    );
    assert.deepEqual(
      provenance.conversion.finalTextureDimensions,
      asset.data.fitMetadata.textureBake.deliveredTextureSize,
    );
    assert.equal(provenance.fit.parts, 6);
    assert.equal(
      provenance.fit.triangles,
      asset.data.parts.reduce((sum, part) => sum + part.triangles, 0),
    );
    assert.equal(
      provenance.fit.vertices,
      asset.data.parts.reduce((sum, part) => sum + part.vertices, 0),
    );
    assert.deepEqual(
      provenance.fit.partCounts,
      asset.data.parts.map((part) => ({
        name: part.name,
        triangles: part.triangles,
        vertices: part.vertices,
      })),
    );
    assert.equal(asset.root.userData.sourceSha256, RAW_SHA256);
    assert.equal(asset.root.userData.fitMetadata, asset.data.fitMetadata);
    assert.equal(asset.data.parts.length, 6);
    assert.equal(asset.root.children.length, 6);
    assert.equal(new Set(asset.root.children.map((part) => part.name)).size, 6);
    assert.deepEqual(
      asset.root.children.map((part) => part.name).sort(),
      [
        "sample_archive",
        "command",
        "wet_laboratory",
        "living_quarters",
        "engineering",
        "probe_hangar",
      ]
        .map((room) => `europa_research_${room}_hf_shell`)
        .sort(),
    );
    const color = await readFile(colorURL),
      surface = await readFile(surfaceURL);
    const dimensions = asset.data.fitMetadata.textureBake.deliveredTextureSize;
    assert.equal(dimensions.length, 2);
    assert.equal(dimensions[0], dimensions[1]);
    assert.ok(dimensions[0] >= 1024 && dimensions[0] <= 2048);
    assert.equal(
      dimensions[0] & (dimensions[0] - 1),
      0,
      "Delivered atlas stays within the power-of-two2K budget",
    );
    assert.deepEqual(webpSize(color), {
      width: dimensions[0],
      height: dimensions[1],
    });
    assert.deepEqual(webpSize(surface), webpSize(color));
    assert.notEqual(hash(color), hash(surface));
    try {
      const raw = await readFile(rawURL);
      assert.equal(raw.toString("ascii", 0, 4), "glTF");
      assert.equal(raw.readUInt32LE(8), raw.length);
      assert.equal(hash(raw), RAW_SHA256);
    } catch (error) {
      // 原件存在时验证实际导出；CI 只依赖提交后的真正图集与受审指纹。
      if (error.code !== "ENOENT") throw error;
    }
  } finally {
    asset.release();
  }
});

test("Every actual generated room has finite physical geometry inside the retained ship envelope and original packed UVs and normals", () => {
  const asset = acquireEuropaResearchShipSkin();
  try {
    for (let room = 0; room < 6; room++) {
      const mesh = asset.root.children[room],
        packed = asset.data.parts[room],
        geometry = mesh.geometry,
        { position, normal, uv, color } = geometry.attributes;
      assert.equal(mesh.isMesh, true);
      assert.equal(mesh.isSkinnedMesh, undefined);
      assert.equal(mesh.name, packed.name);
      assert.equal(mesh.material, asset.material);
      assert.equal(position.count, packed.vertices);
      assert.ok(position.count > 512 && position.count < 65536);
      assert.equal(geometry.index.count, packed.triangles * 3);
      assert.equal(normal.count, position.count);
      assert.equal(uv.count, position.count);
      assert.equal(geometry.getAttribute("skinIndex"), undefined);
      assert.equal(geometry.getAttribute("skinWeight"), undefined);
      assert.deepEqual(normal.array, decode(packed.normal, Int16Array));
      assert.deepEqual(uv.array, decode(packed.uv, Uint16Array));
      assert.equal(normal.normalized, true);
      assert.equal(uv.normalized, true);
      if (packed.color)
        assert.deepEqual(color.array, decode(packed.color, Uint8Array));
      let minZ = Infinity,
        maxZ = -Infinity;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i);
        assert.ok([x, y, z].every(Number.isFinite));
        // 保留的实际耐压壳外包围，来自修改前实体船体，不能由候选自身外界推导。
        assert.ok(Math.abs(x) <= 33.2 && y >= -0.72 && y <= 43.42);
        assert.ok(z >= -81.61 && z <= 81.61);
        assert.ok(
          Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > 0.98,
        );
        assert.ok(
          Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < 1.02,
        );
        assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
        assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      assert.ok(maxZ - minZ > 10, "A real room shell spans its physical cabin");
      for (let i = 0; i < geometry.index.count; i++)
        assert.ok(geometry.index.getX(i) < position.count);
    }
    assertSourceMaterial(asset);
    assert.equal(asset.material.vertexColors, true);
  } finally {
    asset.release();
  }
});

test("Two ship owners share expensive immutable skin resources while keeping separate roots and transforms", () => {
  const a = acquireEuropaResearchShipSkin(),
    b = acquireEuropaResearchShipSkin(),
    geometries = a.root.children.map((part) => part.geometry),
    counts = geometries.map(observeDispose),
    material = a.material,
    materialDisposed = observeDispose(material),
    scene = new THREE.Group();
  scene.add(a.root, b.root);
  try {
    assert.notEqual(a.root, b.root);
    assert.equal(a.material, b.material);
    assert.equal(a.prepare, b.prepare);
    a.root.position.set(17, -9, 11);
    a.root.rotation.y = 0.7;
    assert.deepEqual(b.root.position.toArray(), [0, 0, 0]);
    assert.equal(b.root.rotation.y, 0);
    for (let i = 0; i < geometries.length; i++) {
      assert.notEqual(a.root.children[i], b.root.children[i]);
      assert.equal(b.root.children[i].geometry, geometries[i]);
      assert.equal(b.root.children[i].material, material);
    }
    a.release();
    a.release();
    assert.equal(a.root.parent, null);
    assert.equal(b.root.parent, scene);
    assert.ok(counts.every((count) => count() === 0));
    assert.equal(materialDisposed(), 0);
    b.root.updateMatrixWorld(true);
    assert.ok(new THREE.Box3().setFromObject(b.root).isEmpty() === false);
    b.release();
    b.release();
    assert.ok(counts.every((count) => count() === 1));
    assert.equal(materialDisposed(), 1);
    const fresh = acquireEuropaResearchShipSkin();
    try {
      assert.notEqual(fresh.material, material);
      assert.notEqual(fresh.root.children[0].geometry, geometries[0]);
      a.release();
      assert.equal(fresh.prepare.state, "idle");
    } finally {
      fresh.release();
    }
  } finally {
    a.release();
    b.release();
  }
});

test("Real local atlases load once for shared owners with source factors applied unchanged and MR in linear space", async (t) => {
  const environment = textureEnvironment(t),
    a = acquireEuropaResearchShipSkin(),
    b = acquireEuropaResearchShipSkin();
  try {
    const pending = a.prepare();
    assert.equal(b.prepare({ priority: 10 }), pending);
    assert.equal(await pending, true);
    assert.deepEqual(
      [...environment.requests].sort(),
      [colorURL.pathname, surfaceURL.pathname].sort(),
    );
    const color = a.material.map,
      surface = a.material.metalnessMap;
    assert.ok(color?.isTexture && surface?.isTexture);
    assert.notEqual(color, surface);
    assert.equal(b.material.map, color);
    assert.equal(a.material.roughnessMap, surface);
    assert.equal(color.colorSpace, THREE.SRGBColorSpace);
    assert.equal(surface.colorSpace, THREE.NoColorSpace);
    assert.equal(color.flipY, false);
    assert.equal(surface.flipY, false);
    assert.equal(a.material.vertexColors, false);
    assert.equal(a.material.userData.texturesReady, true);
    assertSourceMaterial(a);
    assert.equal(await a.prepare(), true);
    assert.equal(environment.requests.length, 2);
    const colorDisposed = observeDispose(color),
      surfaceDisposed = observeDispose(surface);
    a.release();
    assert.equal(colorDisposed(), 0);
    assert.equal(surfaceDisposed(), 0);
    assert.ok(environment.images.every((image) => image.closed === 0));
    b.release();
    b.release();
    assert.equal(colorDisposed(), 1);
    assert.equal(surfaceDisposed(), 1);
    assert.ok(environment.images.every((image) => image.closed === 1));
  } finally {
    a.release();
    b.release();
  }
});

test("An unavailable surface keeps the loaded ship color and retries only the missing real atlas", async (t) => {
  let unavailable = true;
  const environment = textureEnvironment(t, {
      fail: (file) => unavailable && file === surfaceURL.pathname,
    }),
    asset = acquireEuropaResearchShipSkin();
  try {
    assert.equal(await asset.prepare(), false);
    const color = asset.material.map;
    assert.ok(color?.isTexture);
    assert.equal(asset.material.metalnessMap, null);
    assert.equal(asset.material.userData.texturesReady, false);
    assert.equal(await asset.prepare(), false);
    assert.equal(
      environment.requests.length,
      3,
      "Cooldown causes no extra request",
    );
    unavailable = false;
    assert.equal(await asset.prepare({ retry: true }), true);
    assert.equal(asset.material.map, color);
    assert.equal(asset.material.metalnessMap, asset.material.roughnessMap);
    assert.equal(
      environment.requests.filter((file) => file === colorURL.pathname).length,
      1,
    );
    assert.equal(
      environment.requests.filter((file) => file === surfaceURL.pathname)
        .length,
      3,
    );
    assertSourceMaterial(asset);
  } finally {
    asset.release();
  }
});

test("A complete network failure retains a visible vertex-colored ship and cannot load after final release", async (t) => {
  const environment = textureEnvironment(t, { fail: () => true }),
    asset = acquireEuropaResearchShipSkin();
  try {
    assert.equal(await asset.prepare(), false);
    assert.equal(asset.material.map, null);
    assert.equal(asset.material.metalnessMap, null);
    assert.equal(asset.material.vertexColors, true);
    assert.equal(environment.requests.length, 4);
    assert.equal(environment.images.length, 0);
    assertSourceMaterial(asset);
    asset.release();
    assert.equal(await asset.prepare({ retry: true }), false);
    assert.equal(environment.requests.length, 4);
  } finally {
    asset.release();
  }
});

test(
  "Late decoding releases private bitmap data without reviving a dead ship or poisoning a fresh owner",
  { timeout: 10000 },
  async (t) => {
    const pending = [],
      images = [];
    let decodersReady;
    const nextDecodersReady = () =>
      new Promise((resolve) => {
        decodersReady = resolve;
      });
    textureEnvironment(t, {
      decodeBitmap: (blob) =>
        new Promise((resolve) => {
          pending.push(() => {
            const image = {
              ...webpSize(blob.bytes),
              file: blob.file,
              closed: 0,
              close() {
                this.closed++;
              },
            };
            images.push(image);
            resolve(image);
          });
          // 每一代都等待两个真实图集进入解码，再验证销毁和新拥有者隔离。
          if (pending.length === 2) decodersReady();
        }),
    });
    const old = acquireEuropaResearchShipSkin(),
      oldMaterial = old.material,
      geometryDisposed = old.root.children.map((part) =>
        observeDispose(part.geometry),
      ),
      materialDisposed = observeDispose(oldMaterial);
    let fresh;
    try {
      const oldDecodersReady = nextDecodersReady();
      const oldPending = old.prepare();
      await oldDecodersReady;
      assert.equal(
        pending.length,
        2,
        "Every requested real atlas reached decode",
      );
      old.release();
      fresh = acquireEuropaResearchShipSkin();
      assert.notEqual(fresh.material, oldMaterial);
      pending.splice(0).forEach((finish) => finish());
      assert.equal(await oldPending, false);
      assert.equal(oldMaterial.map, null);
      assert.equal(oldMaterial.metalnessMap, null);
      assert.equal(oldMaterial.roughnessMap, null);
      assert.ok(geometryDisposed.every((count) => count() === 1));
      assert.equal(materialDisposed(), 1);
      assert.ok(images.every((image) => image.closed === 1));
      assert.equal(fresh.prepare.state, "idle");
      const freshDecodersReady = nextDecodersReady();
      const freshPending = fresh.prepare();
      await freshDecodersReady;
      assert.equal(
        pending.length,
        2,
        "Every requested real atlas reached decode",
      );
      pending.splice(0).forEach((finish) => finish());
      assert.equal(await freshPending, true);
      old.release();
      assert.equal(fresh.prepare.state, "ready");
      assertSourceMaterial(fresh);
      fresh.release();
      assert.ok(images.every((image) => image.closed === 1));
    } finally {
      pending.splice(0).forEach((finish) => finish());
      old.release();
      fresh?.release();
    }
  },
);
