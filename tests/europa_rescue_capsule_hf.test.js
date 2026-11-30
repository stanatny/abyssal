import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { acquireEuropaRescueCapsuleHull } from "../src/europa_rescue_capsule_hf.js";

// 独立记录已审原始 GLB 的指纹；CI 不依赖被忽略的作者工作文件。
const RAW_SHA256 =
  "54e925c380b54a525cbf4b6254568550abab68baf899b75f1c78897ef918fbb8";
const modelURL = new URL(
  "../src/assets/models/europa_rescue_capsule_hf_mesh.json",
  import.meta.url,
);
const colorURL = new URL(
  "../src/assets/models/europa_rescue_capsule_hf_color.webp",
  import.meta.url,
);
const surfaceURL = new URL(
  "../src/assets/models/europa_rescue_capsule_hf_metallic_roughness.webp",
  import.meta.url,
);
const rawURL = new URL(
  "../.local/capsule_hf_redraw_20261128/capsule_attempt_01/capsule_trellis_raw.glb",
  import.meta.url,
);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function webpSize(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  for (let offset = 12; offset + 8 <= bytes.length; ) {
    const kind = bytes.toString("ascii", offset, offset + 4),
      length = bytes.readUInt32LE(offset + 4),
      data = offset + 8;
    assert.ok(data + length <= bytes.length, "Complete WebP chunk");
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
  throw new Error("WebP has no readable image header");
}
function textureEnvironment(t, { failSurface = () => false, decode } = {}) {
  const keys = ["window", "createImageBitmap"],
    saved = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key));
  const requests = [],
    bitmaps = [];
  globalThis.window = { addEventListener() {} };
  globalThis.createImageBitmap =
    decode ||
    (async (blob) => {
      const image = {
        ...webpSize(blob.bytes),
        file: blob.file,
        closed: 0,
        close() {
          this.closed++;
        },
      };
      bitmaps.push(image);
      return image;
    });
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input),
      file = url.pathname;
    requests.push(file);
    assert.ok(
      [colorURL.pathname, surfaceURL.pathname].includes(file),
      "Only the two owned local texture assets are requested",
    );
    return {
      ok: !(file === surfaceURL.pathname && failSurface()),
      blob: async () => ({ bytes: await readFile(url), file }),
    };
  });
  t.after(() =>
    keys.forEach((key, index) =>
      saved[index]
        ? Object.defineProperty(globalThis, key, saved[index])
        : delete globalThis[key],
    ),
  );
  return { requests, bitmaps };
}
function observeDispose(resource) {
  let count = 0;
  resource.addEventListener("dispose", () => count++);
  return () => count;
}

test("The capsule hull and its two real atlases retain the reviewed TRELLIS source provenance", async () => {
  const asset = acquireEuropaRescueCapsuleHull();
  try {
    const packed = JSON.parse(await readFile(modelURL, "utf8"));
    assert.equal(asset.data.source, "Microsoft TRELLIS.2-4B");
    assert.equal(asset.data.sourceSha256, RAW_SHA256);
    assert.equal(asset.data.textureBake.sourceSha256, RAW_SHA256);
    assert.equal(packed.sourceSha256, asset.data.sourceSha256);
    assert.ok(asset.data.simplification.sourceAttributes.includes("NORMAL"));
    assert.ok(asset.data.simplification.sourceAttributes.includes("POSITION"));
    assert.ok(asset.data.textureBake.method.includes("same-source"));
    const color = await readFile(colorURL),
      surface = await readFile(surfaceURL);
    // unwrap 工作画布可大于交付图；实际两张 PBR 图必须同为受审的 1K 图集。
    assert.deepEqual(webpSize(color), { width: 1024, height: 1024 });
    assert.deepEqual(webpSize(surface), webpSize(color));
    assert.notEqual(
      sha256(color),
      sha256(surface),
      "Albedo and linear surface data are different assets",
    );
    try {
      const raw = await readFile(rawURL);
      assert.equal(raw.toString("ascii", 0, 4), "glTF");
      assert.equal(raw.readUInt32LE(4), 2);
      assert.equal(raw.readUInt32LE(8), raw.length);
      assert.equal(sha256(raw), RAW_SHA256);
    } catch (error) {
      // 本地有原件时检查真实文件；打包与 CI 仍验证受审指纹及已提交图集。
      if (error.code !== "ENOENT") throw error;
    }
  } finally {
    asset.release();
  }
});

test("The actual prepared hull is a detailed finite indexed PBR surface with usable normals and UVs", () => {
  const asset = acquireEuropaRescueCapsuleHull();
  try {
    const geometry = asset.mesh.geometry,
      { position, normal, uv } = geometry.attributes;
    assert.equal(asset.mesh.isMesh, true);
    assert.equal(asset.mesh.isSkinnedMesh, undefined);
    assert.ok(
      position.count > 10000 && position.count < 65536,
      "Detailed complete hull fits the prepared 16-bit vertex format",
    );
    assert.equal(position.count, asset.data.vertices);
    assert.equal(normal.count, position.count);
    assert.equal(uv.count, position.count);
    assert.ok(
      geometry.index.count / 3 > 10000 && geometry.index.count / 3 <= 18000,
      "The accepted hull retains detail within its simplification target",
    );
    assert.equal(geometry.index.count / 3, asset.data.triangles);
    assert.equal(geometry.getAttribute("skinIndex"), undefined);
    assert.equal(geometry.getAttribute("skinWeight"), undefined);
    for (let i = 0; i < position.count; i++) {
      assert.ok(
        [position.getX(i), position.getY(i), position.getZ(i)].every(
          Number.isFinite,
        ),
      );
      const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      assert.ok(length > 0.98 && length < 1.02, `Usable normal at vertex ${i}`);
      assert.ok(
        uv.getX(i) >= 0 &&
          uv.getX(i) <= 1 &&
          uv.getY(i) >= 0 &&
          uv.getY(i) <= 1,
        `Atlas UV at vertex ${i}`,
      );
    }
    for (let i = 0; i < geometry.index.count; i++)
      assert.ok(geometry.index.getX(i) < position.count);
    geometry.computeBoundingBox();
    assert.ok(
      geometry.boundingBox.getSize(new THREE.Vector3()).z > 0.99,
      "Complete source length survives simplification",
    );
    const material = asset.mesh.material;
    assert.equal(material.isMeshStandardMaterial, true);
    assert.equal(material.transparent, false);
    assert.equal(material.side, THREE.FrontSide);
    assert.equal(
      material.vertexColors,
      true,
      "Fallback geometry remains visible before textures arrive",
    );
  } finally {
    asset.release();
  }
});

test("The real six-metre uniformly fitted hull stays inside the unchanged moving-body union in tilted world poses", () => {
  const asset = acquireEuropaRescueCapsuleHull(),
    root = new THREE.Group();
  root.add(asset.mesh);
  try {
    assert.deepEqual(asset.mesh.scale.toArray(), [6, 6, 6]);
    assert.deepEqual(asset.mesh.position.toArray(), [0, -0.15, -0.25]);
    const point = new THREE.Vector3(),
      center = new THREE.Vector3(),
      bounds = new THREE.Box3();
    const centers = [-0.96, -0.48, 0, 0.48, 0.96].map(
      (z) => new THREE.Vector3(0, 0, z),
    );
    let maximum = 0;
    for (const pose of [
      [0, 0, 0],
      [0.31, 1.4, -0.22],
      [-0.55, -2.1, 0.4],
    ]) {
      root.position.set(-130, -655, -1200);
      root.rotation.set(...pose, "YXZ");
      root.updateMatrixWorld(true);
      const worldCenters = centers.map((c) => root.localToWorld(c.clone()));
      const positions = asset.mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        point
          .fromBufferAttribute(positions, i)
          .applyMatrix4(asset.mesh.matrixWorld);
        const nearest = Math.min(
          ...worldCenters.map((c) => point.distanceTo(c)),
        );
        assert.ok(
          nearest <= 2.4 + 1e-5,
          `Real hull vertex ${i} exceeds the unchanged body contact envelope`,
        );
        maximum = Math.max(maximum, nearest);
        if (pose[0] === 0)
          bounds.expandByPoint(root.worldToLocal(point.clone()));
      }
    }
    assert.ok(
      maximum > 2.2 && maximum < 2.4,
      "Detailed hull uses the envelope without exceeding it",
    );
    const size = bounds.getSize(center);
    assert.ok(size.z >= 5.97 && size.z <= 6.001);
    assert.ok(size.x > 3.5 && size.x < 4.0 && size.y > 2.0 && size.y < 2.5);
  } finally {
    asset.release();
  }
});

test("Independent hull instances share immutable GPU resources until the final owner releases them", () => {
  const a = acquireEuropaRescueCapsuleHull(),
    b = acquireEuropaRescueCapsuleHull();
  const geometry = a.mesh.geometry,
    material = a.mesh.material;
  const geometries = observeDispose(geometry),
    materials = observeDispose(material);
  try {
    assert.notEqual(a.mesh, b.mesh);
    assert.equal(a.mesh.geometry, b.mesh.geometry);
    assert.equal(a.mesh.material, b.mesh.material);
    assert.equal(a.prepare, b.prepare);
    a.mesh.position.x += 7;
    a.mesh.scale.x = 2;
    assert.deepEqual(b.mesh.position.toArray(), [0, -0.15, -0.25]);
    assert.deepEqual(b.mesh.scale.toArray(), [6, 6, 6]);
    a.release();
    a.release();
    assert.equal(geometries(), 0);
    assert.equal(materials(), 0);
    b.mesh.geometry.computeBoundingBox();
    assert.ok(b.mesh.geometry.boundingBox.max.z > 0.49);
    b.release();
    b.release();
    assert.equal(geometries(), 1);
    assert.equal(materials(), 1);
    const c = acquireEuropaRescueCapsuleHull();
    try {
      assert.notEqual(c.mesh.geometry, geometry);
      assert.notEqual(c.mesh.material, material);
      assert.equal(c.mesh.material.map, null);
      a.release();
      b.release();
      assert.equal(
        c.prepare.state,
        "idle",
        "An old handle cannot dispose the new generation",
      );
    } finally {
      c.release();
    }
  } finally {
    a.release();
    b.release();
  }
});

test("PBR preparation deduplicates real local atlas requests and gives linear MR its shared channels", async (t) => {
  const environment = textureEnvironment(t),
    a = acquireEuropaRescueCapsuleHull(),
    b = acquireEuropaRescueCapsuleHull();
  try {
    const first = a.prepare();
    assert.equal(b.prepare(), first);
    assert.equal(await first, true);
    assert.deepEqual(
      [...environment.requests].sort(),
      [colorURL.pathname, surfaceURL.pathname].sort(),
    );
    const material = b.mesh.material,
      color = material.map,
      surface = material.metalnessMap;
    assert.ok(color.isTexture && surface.isTexture);
    assert.notEqual(color, surface);
    assert.equal(color.image.file, colorURL.pathname);
    assert.equal(surface.image.file, surfaceURL.pathname);
    assert.equal(material.roughnessMap, surface);
    assert.equal(color.colorSpace, THREE.SRGBColorSpace);
    assert.equal(surface.colorSpace, THREE.NoColorSpace);
    assert.equal(color.flipY, false);
    assert.equal(surface.flipY, false);
    assert.equal(material.roughness, 1);
    assert.equal(material.metalness, 1);
    assert.equal(material.vertexColors, false);
    assert.equal(material.userData.texturesReady, true);
    assert.equal(await a.prepare(), true);
    assert.equal(environment.requests.length, 2);
    const colorDisposed = observeDispose(color),
      surfaceDisposed = observeDispose(surface);
    a.release();
    assert.equal(colorDisposed(), 0);
    assert.equal(surfaceDisposed(), 0);
    assert.ok(environment.bitmaps.every((image) => image.closed === 0));
    b.release();
    b.release();
    assert.equal(colorDisposed(), 1);
    assert.equal(surfaceDisposed(), 1);
    assert.ok(environment.bitmaps.every((image) => image.closed === 1));
  } finally {
    a.release();
    b.release();
  }
});

test("A missing surface atlas preserves the already loaded hull color and retry does not redownload it", async (t) => {
  let fail = true;
  const environment = textureEnvironment(t, { failSurface: () => fail }),
    asset = acquireEuropaRescueCapsuleHull();
  try {
    assert.equal(await asset.prepare(), false);
    const color = asset.mesh.material.map;
    assert.ok(color?.isTexture);
    assert.equal(asset.mesh.material.userData.texturesReady, false);
    assert.equal(asset.mesh.material.metalnessMap, null);
    assert.equal(
      environment.requests.filter((p) => p === colorURL.pathname).length,
      1,
    );
    fail = false;
    assert.equal(await asset.prepare({ retry: true }), true);
    assert.equal(asset.mesh.material.map, color);
    assert.equal(
      environment.requests.filter((p) => p === colorURL.pathname).length,
      1,
    );
    assert.equal(
      asset.mesh.material.metalnessMap,
      asset.mesh.material.roughnessMap,
    );
    assert.equal(asset.mesh.material.userData.texturesReady, true);
  } finally {
    asset.release();
  }
});

test(
  "Late bitmap decoding cannot resurrect a released hull or leak either atlas",
  { timeout: 10000 },
  async (t) => {
    const pending = [],
      images = [];
    let decodersReady;
    const bothDecodersReady = new Promise((resolve) => {
      decodersReady = resolve;
    });
    textureEnvironment(t, {
      decode: () =>
        new Promise((resolve) => {
          pending.push(() => {
            const image = {
              closed: 0,
              close() {
                this.closed++;
              },
            };
            images.push(image);
            resolve(image);
          });
          // 等待真实读取后的两次解码进入，不用事件循环次数猜测磁盘完成时刻。
          if (pending.length === 2) decodersReady();
        }),
    });
    const asset = acquireEuropaRescueCapsuleHull(),
      material = asset.mesh.material;
    const geometryDisposed = observeDispose(asset.mesh.geometry),
      materialDisposed = observeDispose(material);
    try {
      const preparing = asset.prepare();
      await bothDecodersReady;
      assert.equal(
        pending.length,
        2,
        "Both local atlases reached decoder fixture",
      );
      asset.release();
      asset.release();
      pending.splice(0).forEach((finish) => finish());
      assert.equal(await preparing, false);
      assert.equal(material.map, null);
      assert.equal(material.metalnessMap, null);
      assert.equal(material.roughnessMap, null);
      assert.equal(geometryDisposed(), 1);
      assert.equal(materialDisposed(), 1);
      assert.equal(images.length, 2);
      assert.ok(images.every((image) => image.closed === 1));
      assert.equal(await asset.prepare(), false);
    } finally {
      pending.splice(0).forEach((finish) => finish());
      asset.release();
    }
  },
);
