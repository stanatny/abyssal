import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { addLeafDetail } from "../src/ocean_visuals.js";
import { amazonSeabedHeight } from "../src/amazon_config.js";
const module = await import("../src/amazon_plant_surface.js").catch((error) => {
  if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  return {
    createAmazonPlantSurface: () => ({ decorate: (material) => material }),
  };
});
const owned = new Set();
const surface = module.createAmazonPlantSurface(owned);
after(() => {
  for (const item of owned) item.dispose();
  owned.clear();
});

test("plant material retains real leaf detail and adds heightfield position and Jacobian normal correction", () => {
  const material = addLeafDetail(new T.MeshStandardMaterial());
  surface.decorate(material);
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  surface.decorate(material);
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.customProgramCacheKey(), key);
  const shader = {
    uniforms: {},
    vertexShader:
      "#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>",
  };
  material.onBeforeCompile(shader, {});
  assert.match(shader.vertexShader, /texelFetch/);
  assert.equal(
    (shader.vertexShader.match(/amazonPlantBed\(/g) || []).length,
    3,
    "one declaration and only two four-texel samples are shared by normal and position",
  );
  assert.match(shader.vertexShader, /amazonPlantNormalWorld\.xz -=/);
  assert.match(shader.vertexShader, /transpose\(amazonPlantLinear\)/);
  assert.match(shader.fragmentShader, /vLeafDetail/);
  assert.equal(shader.uniforms.amazonPlantHeightfield.value, surface.texture);
  assert.match(key, /amazon_plant_surface/);
  material.dispose();
});

function rawCell(i, j, a, b) {
  const data = surface.texture.image.data,
    w = surface.width;
  const nw = data[j * w + i],
    east = data[j * w + i + 1],
    south = data[(j + 1) * w + i],
    se = data[(j + 1) * w + i + 1];
  return a + b <= 1
    ? {
        y: nw + a * (east - nw) + b * (south - nw),
        dx: (east - nw) / surface.step.x,
        dz: (south - nw) / surface.step.z,
      }
    : {
        y: se + (1 - a) * (south - se) + (1 - b) * (east - se),
        dx: (se - south) / surface.step.x,
        dz: (se - east) / surface.step.z,
      };
}
test("Float32 texture samples use the actual floor diagonal and gradients on both triangles", () => {
  assert.equal(surface.texture.format, T.RedFormat);
  assert.equal(surface.texture.type, T.FloatType);
  assert.equal(surface.texture.internalFormat, "R32F");
  assert.equal(surface.texture.minFilter, T.NearestFilter);
  assert.equal(surface.texture.magFilter, T.NearestFilter);
  assert.equal(surface.texture.generateMipmaps, false);
  assert.equal(surface.texture.flipY, false);
  for (const [i, j] of [
    [80, 100],
    [155, 360],
    [300, 680],
    [225, 500],
  ]) {
    for (const [a, b] of [
      [0.2, 0.3],
      [0.8, 0.7],
      [0, 0],
      [1, 1],
    ]) {
      const actual = surface.sample(
        surface.origin.x + (i + a) * surface.step.x,
        surface.origin.z + (j + b) * surface.step.z,
      );
      const expected = rawCell(i, j, a, b);
      assert.ok(Math.abs(actual.y - expected.y) < 1e-8);
      if (a !== 1 && b !== 1) {
        assert.ok(Math.abs(actual.dx - expected.dx) < 1e-8);
        assert.ok(Math.abs(actual.dz - expected.dz) < 1e-8);
      }
    }
  }
});

test("CPU heightfield agrees with actual Float32 rendered bed triangles", () => {
  let worstHeight = 0,
    worstSlope = 0;
  for (const [tileX, requestedZ] of [
    [-510, -1050],
    [-270, -1570],
    [210, -1380],
    [-30, -220],
    [-30, 75],
    [-270, 100],
    [450, -1830],
  ]) {
    const tileZ = -2350 + Math.floor((requestedZ + 2350) / 65) * 65;
    const geometry = new T.PlaneGeometry(240, 65, 60, 22);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(tileX + 120, 0, tileZ + 32.5);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setY(i, amazonSeabedHeight(p.getX(i), p.getZ(i)));
    const index = geometry.index,
      a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      normal = new T.Vector3();
    for (let k = 0; k < index.count; k += 3 * 47) {
      a.fromBufferAttribute(p, index.getX(k));
      b.fromBufferAttribute(p, index.getX(k + 1));
      c.fromBufferAttribute(p, index.getX(k + 2));
      const point = a
        .clone()
        .multiplyScalar(0.23)
        .addScaledVector(b, 0.31)
        .addScaledVector(c, 0.46);
      const sample = surface.sample(point.x, point.z);
      new T.Triangle(a, b, c).getNormal(normal);
      worstHeight = Math.max(worstHeight, Math.abs(sample.y - point.y));
      worstSlope = Math.max(
        worstSlope,
        Math.abs(sample.dx + normal.x / normal.y),
        Math.abs(sample.dz + normal.z / normal.y),
      );
    }
    geometry.dispose();
  }
  assert.ok(worstHeight < 0.01, `rendered vertex precision: ${worstHeight}`);
  assert.ok(worstSlope < 0.02, `rendered gradient precision: ${worstSlope}`);
});

test("tangent-plane residual preserves tilted uniform-instance centers and normal fields", () => {
  const up = new T.Vector3(0, 1, 0),
    matrix = new T.Matrix4(),
    q = new T.Quaternion(),
    spin = new T.Quaternion();
  for (const [x, z] of [
    [316, -1341],
    [-330, -810],
    [220, -1850],
  ]) {
    const anchor = surface.sample(x, z),
      normal = new T.Vector3(-anchor.dx, 1, -anchor.dz).normalize();
    q.setFromUnitVectors(up, normal).multiply(spin.setFromAxisAngle(up, 0.8));
    matrix.compose(
      new T.Vector3(x, anchor.y + 0.035, z),
      q,
      new T.Vector3(3, 3, 3),
    );
    for (const local of [
      new T.Vector3(),
      new T.Vector3(0.2, 0.14, 0.6),
      new T.Vector3(-0.1, 0.08, 1),
    ]) {
      const world = local.clone().applyMatrix4(matrix),
        at = surface.sample(world.x, world.z);
      const delta =
        at.y -
        (anchor.y + anchor.dx * (world.x - x) + anchor.dz * (world.z - z));
      const inverse = new T.Matrix3()
        .setFromMatrix4(matrix)
        .transpose()
        .multiplyScalar(1 / 9);
      const deformed = local
        .clone()
        .add(new T.Vector3(0, delta, 0).applyMatrix3(inverse))
        .applyMatrix4(matrix);
      assert.ok(Math.abs(deformed.y - world.y - delta) < 1e-9);
      assert.ok(Math.hypot(deformed.x - world.x, deformed.z - world.z) < 1e-9);
      if (local.lengthSq() === 0)
        assert.ok(Math.abs(deformed.y - anchor.y - 0.035) < 1e-9);
      const originalNormal = normal.clone(),
        adjusted = originalNormal.clone();
      adjusted.x -= (at.dx - anchor.dx) * originalNormal.y;
      adjusted.z -= (at.dz - anchor.dz) * originalNormal.y;
      assert.ok(
        adjusted.normalize().dot(new T.Vector3(-at.dx, 1, -at.dz).normalize()) >
          1 - 1e-12,
      );
    }
  }
});

test("rectangle bounds conservatively contain absolute heights and tangent-plane residuals", () => {
  for (const [x, z] of [
    [316, -1341],
    [-330, -810],
    [220, -1850],
  ]) {
    const center = surface.sample(x, z),
      plane = { x, z, ...center };
    const absolute = surface.bounds(x - 11, z - 12, x + 13, z + 14);
    const residual = surface.bounds(x - 11, z - 12, x + 13, z + 14, plane);
    for (let ix = 0; ix <= 25; ix++)
      for (let iz = 0; iz <= 25; iz++) {
        const px = x - 11 + (24 * ix) / 25,
          pz = z - 12 + (26 * iz) / 25,
          at = surface.sample(px, pz);
        assert.ok(at.y >= absolute.min.y && at.y <= absolute.max.y);
        const r = at.y - (plane.y + plane.dx * (px - x) + plane.dz * (pz - z));
        assert.ok(r >= residual.min.y && r <= residual.max.y);
      }
  }
});

test("heightfield has one owned texture and decoration does not duplicate its disposal", () => {
  assert.equal(owned.size, 1);
  assert.ok(owned.has(surface.texture));
  let disposed = 0;
  surface.texture.addEventListener("dispose", () => disposed++);
  for (const resource of owned) resource.dispose();
  owned.clear();
  assert.equal(disposed, 1);
});

test("nursery samples retain actual northern terrain rather than clamping an older texture edge", () => {
  assert.equal(surface.origin.z + (surface.height - 1) * surface.step.z, 120);
  for (const z of [0, 45, 75, 100, 115]) {
    const actual = surface.sample(0, z);
    assert.ok(
      Math.abs(actual.y - amazonSeabedHeight(0, z)) < 0.1,
      `nursery ${z}: ${actual.y}`,
    );
  }
});

test("staged preparation can cancel before owning any GPU texture", () => {
  const resources = new Set();
  const steps = module.createAmazonPlantSurfaceSteps(resources);
  assert.equal(steps.next().value, "river-plant-heightfield");
  assert.equal(resources.size, 0);
  steps.return();
  assert.equal(resources.size, 0);
});
