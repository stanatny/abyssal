import * as THREE from "three";
import { createMaterialPreparation } from "./material_loading.js";

const url = new URL(
  "./assets/textures/atlantis_weathered_algae_hf.webp",
  import.meta.url,
);

/** 一张有界跨图缓存；可释放构件的订阅随其材质dispose移除。 */
export function createAtlantisWeatheringRegistry(
  prepareMaterial = createMaterialPreparation,
) {
  const subscribers = new Map();
  let disposed = false;
  const uniforms = { map: { value: null }, ready: { value: 0 } };
  const prepare = prepareMaterial(
    [
      {
        name: "weathered_algae",
        url,
        colorSpace: THREE.SRGBColorSpace,
        apply(texture) {
          if (disposed) return;
          // 镜像重复令源图边缘连续；世界尺度与宏观斑块打散整齐拼砖感。
          texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
          texture.anisotropy = 4;
          uniforms.map.value = texture;
          uniforms.ready.value = 1;
        },
      },
    ],
    (ready) => {
      if (!disposed) uniforms.ready.value = ready ? 1 : 0;
    },
  );

  function apply(material) {
    if (disposed) throw Error("Atlantis weathering registry disposed");
    if (material.userData.atlantisWeathering) return material;
    material.userData.atlantisWeathering = true;
    const onDispose = () => {
      subscribers.delete(material);
      material.removeEventListener("dispose", onDispose);
    };
    subscribers.set(material, onDispose);
    material.addEventListener("dispose", onDispose);
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.atlWeatherMap = uniforms.map;
      shader.uniforms.atlWeatherReady = uniforms.ready;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vAtlWeatherPosition;
varying vec3 vAtlWeatherNormal;`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
vec4 atlWeatherPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
atlWeatherPosition = instanceMatrix * atlWeatherPosition;
#endif
vAtlWeatherPosition = (modelMatrix * atlWeatherPosition).xyz;
vAtlWeatherNormal = inverseTransformDirection(transformedNormal, viewMatrix);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform sampler2D atlWeatherMap;
uniform float atlWeatherReady;
varying vec3 vAtlWeatherPosition;
varying vec3 vAtlWeatherNormal;
float atlWeatherMoss = 0.0;
float atlWeatherHeight = 0.0;`,
        )
        .replace(
          "#include <alphatest_fragment>",
          `#include <alphatest_fragment>
if (atlWeatherReady > 0.5) {
  vec3 n = normalize(vAtlWeatherNormal);
  vec3 w = pow(abs(n), vec3(4.0));
  w /= max(dot(w, vec3(1.0)), 0.00001);
  vec3 p = vAtlWeatherPosition / 9.0;
  vec3 weather = texture2D(atlWeatherMap, p.zy).rgb * w.x
               + texture2D(atlWeatherMap, p.xz).rgb * w.y
               + texture2D(atlWeatherMap, p.xy).rgb * w.z;
  float mineral = dot(weather, vec3(0.2126, 0.7152, 0.0722));
  float green = weather.g - max(weather.r, weather.b);
  float colony = 0.70 + 0.30 * sin(vAtlWeatherPosition.x * 0.041
                                + sin(vAtlWeatherPosition.z * 0.057)
                                + vAtlWeatherPosition.y * 0.029);
  atlWeatherMoss = smoothstep(0.012, 0.13, green) * colony
                * (0.62 + 0.38 * max(n.y, 0.0));
  vec3 erosion = mix(vec3(0.66), vec3(1.03), clamp(mineral * 1.9, 0.0, 1.0));
  diffuseColor.rgb *= mix(vec3(1.0), erosion, 0.62);
  vec3 algae = clamp(weather * vec3(0.64, 0.78, 0.57), vec3(0.025), vec3(0.42));
  diffuseColor.rgb = mix(diffuseColor.rgb, algae, atlWeatherMoss * 0.76);
  atlWeatherHeight = mineral * 0.025;
}`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.97),
                      atlWeatherReady * (0.30 + 0.70 * atlWeatherMoss));`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
if (atlWeatherReady > 0.5) {
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1);
  vec3 gradient = sign(det) * (dFdx(atlWeatherHeight) * r1
                             + dFdy(atlWeatherHeight) * r2);
  vec3 agedNormal = abs(det) * normal - gradient;
  if (dot(agedNormal, agedNormal) > 0.000000000001) normal = normalize(agedNormal);
}`,
        );
    };
    material.customProgramCacheKey = () => `${key}_atl_weathering_hf_v1`;
    return material;
  }
  return {
    apply,
    prepare: (options) =>
      disposed ? Promise.resolve(false) : prepare(options),
    get subscriberCount() {
      return subscribers.size;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const [material, listener] of subscribers)
        material.removeEventListener("dispose", listener);
      subscribers.clear();
      prepare.dispose();
      uniforms.map.value = null;
      uniforms.ready.value = 0;
    },
  };
}

let shared;
const registry = () => (shared ??= createAtlantisWeatheringRegistry());

/** 只用于静态石材；觉醒骨骼雕像、铜饰、灯纹和任务物不使用世界投影。 */
export const applyAtlantisWeathering = (material) => registry().apply(material);
export const prepareAtlantisWeathering = (options) =>
  registry().prepare(options);
