import * as THREE from "three";
import { createAmazonBedTriangleSampler } from "./amazon_bank_relief.js";

const STEP = Object.freeze({ x: 4, z: 65 / 22 });
const ORIGIN = Object.freeze({ x: -782, z: -2350 - 11 * STEP.z });
const WIDTH = 392;
// 北端到 120m 的完整河床格；不跨入最后 120..140m 的非等距末块。
const HEIGHT = 848;

const SURFACE_GLSL = `
uniform sampler2D amazonPlantHeightfield;
uniform vec2 amazonPlantOrigin;
uniform vec2 amazonPlantStep;
uniform vec2 amazonPlantGridMax;
vec3 amazonPlantBed(vec2 worldXZ) {
  vec2 raw = (worldXZ - amazonPlantOrigin) / amazonPlantStep;
  vec2 grid = clamp(raw, vec2(0.0), amazonPlantGridMax);
  ivec2 cell = ivec2(min(floor(grid), amazonPlantGridMax - 1.0));
  vec2 f = grid - vec2(cell);
  float nw = texelFetch(amazonPlantHeightfield, cell, 0).r;
  float east = texelFetch(amazonPlantHeightfield, cell + ivec2(1, 0), 0).r;
  float south = texelFetch(amazonPlantHeightfield, cell + ivec2(0, 1), 0).r;
  float se = texelFetch(amazonPlantHeightfield, cell + ivec2(1, 1), 0).r;
  vec3 bed;
  if (f.x + f.y <= 1.0) {
    bed = vec3(nw + f.x * (east - nw) + f.y * (south - nw),
      (east - nw) / amazonPlantStep.x, (south - nw) / amazonPlantStep.y);
  } else {
    bed = vec3(se + (1.0 - f.x) * (south - se) + (1.0 - f.y) * (east - se),
      (se - south) / amazonPlantStep.x, (se - east) / amazonPlantStep.y);
  }
  bed.yz *= step(vec2(0.0), raw) * step(raw, amazonPlantGridMax);
  return bed;
}
`;
const NORMAL_GLSL = `
#ifdef USE_INSTANCING
  mat3 amazonPlantLinear = mat3(instanceMatrix);
  float amazonPlantNormalScale = max(length(instanceMatrix[0].xyz), 0.000001);
  mat3 amazonPlantRotation = amazonPlantLinear / amazonPlantNormalScale;
  vec3 amazonPlantVertexWorld = (instanceMatrix * vec4(position, 1.0)).xyz;
  vec3 amazonPlantVertexAt = amazonPlantBed(amazonPlantVertexWorld.xz);
  vec3 amazonPlantVertexRoot = amazonPlantBed(instanceMatrix[3].xz);
  vec3 amazonPlantNormalWorld = amazonPlantRotation * objectNormal;
  amazonPlantNormalWorld.xz -= (amazonPlantVertexAt.yz - amazonPlantVertexRoot.yz) * amazonPlantNormalWorld.y;
  objectNormal = transpose(amazonPlantRotation) * amazonPlantNormalWorld;
#endif
`;
// 低毯床面形变复用同一顶点采样；调用方可在采样前串接根部固定的风摆。
const POSITION_GLSL = `
#ifdef USE_INSTANCING
  float amazonPlantScaleSquared = max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 0.000000000001);
  float amazonPlantPlane = amazonPlantVertexRoot.x + dot(amazonPlantVertexRoot.yz, amazonPlantVertexWorld.xz - instanceMatrix[3].xz);
  transformed += transpose(amazonPlantLinear) * vec3(0.0, amazonPlantVertexAt.x - amazonPlantPlane, 0.0) / amazonPlantScaleSquared;
#endif
`;

/** 分行准备与真实河床同对角线的高度纹理，保持建图可让出执行权。 */
export function* createAmazonPlantSurfaceSteps(resources) {
  const floor = createAmazonBedTriangleSampler();
  const data = new Float32Array(WIDTH * HEIGHT),
    at = {};
  for (let j = 0; j < HEIGHT; j++) {
    for (let i = 0; i < WIDTH; i++)
      data[j * WIDTH + i] = floor(
        ORIGIN.x + i * STEP.x,
        ORIGIN.z + j * STEP.z,
        at,
      ).y;
    if (j % 12 === 11) yield "river-plant-heightfield";
  }
  const texture = new THREE.DataTexture(
    data,
    WIDTH,
    HEIGHT,
    THREE.RedFormat,
    THREE.FloatType,
  );
  texture.name = "amazon_plant_surface_heightfield";
  texture.internalFormat = "R32F";
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  resources.add(texture);
  const decorated = new WeakSet();

  function sample(x, z, out = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(z))
      throw new Error("Plant surface samples require finite coordinates");
    const rawX = (x - ORIGIN.x) / STEP.x,
      rawZ = (z - ORIGIN.z) / STEP.z;
    const gx = THREE.MathUtils.clamp(rawX, 0, WIDTH - 1),
      gz = THREE.MathUtils.clamp(rawZ, 0, HEIGHT - 1);
    const i = Math.min(Math.floor(gx), WIDTH - 2),
      j = Math.min(Math.floor(gz), HEIGHT - 2);
    const a = gx - i,
      b = gz - j;
    const nw = data[j * WIDTH + i],
      east = data[j * WIDTH + i + 1],
      south = data[(j + 1) * WIDTH + i],
      se = data[(j + 1) * WIDTH + i + 1];
    if (a + b <= 1) {
      out.y = nw + a * (east - nw) + b * (south - nw);
      out.dx = (east - nw) / STEP.x;
      out.dz = (south - nw) / STEP.z;
    } else {
      out.y = se + (1 - a) * (south - se) + (1 - b) * (east - se);
      out.dx = (se - south) / STEP.x;
      out.dz = (se - east) / STEP.z;
    }
    if (rawX < 0 || rawX > WIDTH - 1) out.dx = 0;
    if (rawZ < 0 || rawZ > HEIGHT - 1) out.dz = 0;
    return out;
  }

  function bounds(x0, z0, x1, z1, plane = null) {
    if (![x0, z0, x1, z1].every(Number.isFinite))
      throw new Error("Plant surface bounds require finite coordinates");
    if (
      plane &&
      ![plane.x, plane.z, plane.y, plane.dx, plane.dz].every(Number.isFinite)
    )
      throw new Error("Plant surface planes require finite coefficients");
    const loX = Math.min(x0, x1),
      hiX = Math.max(x0, x1),
      loZ = Math.min(z0, z1),
      hiZ = Math.max(z0, z1);
    const clampX = (x) =>
      THREE.MathUtils.clamp(x, ORIGIN.x, ORIGIN.x + (WIDTH - 1) * STEP.x);
    const clampZ = (z) =>
      THREE.MathUtils.clamp(z, ORIGIN.z, ORIGIN.z + (HEIGHT - 1) * STEP.z);
    const firstX = Math.floor((clampX(loX) - ORIGIN.x) / STEP.x),
      lastX = Math.min(
        WIDTH - 1,
        Math.floor((clampX(hiX) - ORIGIN.x) / STEP.x) + 1,
      );
    const firstZ = Math.floor((clampZ(loZ) - ORIGIN.z) / STEP.z),
      lastZ = Math.min(
        HEIGHT - 1,
        Math.floor((clampZ(hiZ) - ORIGIN.z) / STEP.z) + 1,
      );
    let low = Infinity,
      high = -Infinity,
      magnitude = 1;
    for (let j = firstZ; j <= lastZ; j++)
      for (let i = firstX; i <= lastX; i++) {
        const height = data[j * WIDTH + i];
        const tangent = plane
          ? plane.y +
            plane.dx * (ORIGIN.x + i * STEP.x - plane.x) +
            plane.dz * (ORIGIN.z + j * STEP.z - plane.z)
          : 0;
        low = Math.min(low, height - tangent);
        high = Math.max(high, height - tangent);
        magnitude = Math.max(magnitude, Math.abs(height), Math.abs(tangent));
      }
    // 纹理外按边缘钳制，额外保留查询矩形超出边缘后的平面残差。
    if (plane) {
      const dx = [loX - clampX(loX), hiX - clampX(hiX), 0].map(
        (value) => value * plane.dx,
      );
      const dz = [loZ - clampZ(loZ), hiZ - clampZ(hiZ), 0].map(
        (value) => value * plane.dz,
      );
      low -= Math.max(...dx) + Math.max(...dz);
      high -= Math.min(...dx) + Math.min(...dz);
    }
    const roundoff = 0.001 + magnitude * 0.000002;
    return new THREE.Box3(
      new THREE.Vector3(loX, low - roundoff, loZ),
      new THREE.Vector3(hiX, high + roundoff, hiZ),
    );
  }

  return {
    origin: ORIGIN,
    step: STEP,
    width: WIDTH,
    height: HEIGHT,
    texture,
    sample,
    bounds,
    decorate(material) {
      if (decorated.has(material)) return material;
      decorated.add(material);
      const previous = material.onBeforeCompile,
        previousKey = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        Object.assign(shader.uniforms, {
          amazonPlantHeightfield: { value: texture },
          amazonPlantOrigin: { value: new THREE.Vector2(ORIGIN.x, ORIGIN.z) },
          amazonPlantStep: { value: new THREE.Vector2(STEP.x, STEP.z) },
          amazonPlantGridMax: {
            value: new THREE.Vector2(WIDTH - 1, HEIGHT - 1),
          },
        });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\n" + SURFACE_GLSL)
          .replace(
            "#include <beginnormal_vertex>",
            "#include <beginnormal_vertex>\n" + NORMAL_GLSL,
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n" + POSITION_GLSL,
          );
      };
      material.customProgramCacheKey = () =>
        `${previousKey}_amazon_plant_surface_v1`;
      material.needsUpdate = true;
      return material;
    },
  };
}

/** 同步工具入口；真实分阶段建图应使用上面的生成器。 */
export function createAmazonPlantSurface(resources) {
  const steps = createAmazonPlantSurfaceSteps(resources);
  let step;
  do {
    step = steps.next();
  } while (!step.done);
  return step.value;
}
