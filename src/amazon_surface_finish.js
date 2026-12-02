import * as THREE from "three";

import { createMaterialPreparation } from "./material_loading.js";

/** 洪泛河床使用一张共享的细泥、叶屑和砂带贴图；场景拥有下载、重试和释放。 */
export function prepareAmazonBedFinish(material) {
  const sediment = { value: null },
    cutbank = { value: null },
    slump = { value: null };
  addAmazonEarthFinish(material, sediment, cutbank, slump);
  const textures = [
    [
      "slump",
      new URL("./assets/textures/amazon_slumped_silt_hf.webp", import.meta.url),
      slump,
    ],
    [
      "sediment",
      new URL(
        "./assets/textures/amazon_flood_sediment_hf.webp",
        import.meta.url,
      ),
      sediment,
    ],
    [
      "cutbank",
      new URL("./assets/textures/amazon_cutbank_clay_hf.webp", import.meta.url),
      cutbank,
    ],
  ];
  return createMaterialPreparation(
    textures.map(([name, url, uniform]) => ({
      name,
      url,
      colorSpace: THREE.SRGBColorSpace,
      apply(texture) {
        texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
        texture.anisotropy = 2;
        uniform.value = texture;
        material.needsUpdate = true;
      },
    })),
    (ready) => {
      material.userData.texturesReady = ready;
    },
  );
}

const rgb = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(6)}, ${c.g.toFixed(6)}, ${c.b.toFixed(6)})`;
};

/** 世界尺度的泥砂层理；不改变河岸、河床或岛下通道的任何顶点。 */
export function addAmazonEarthFinish(
  material,
  sedimentMap,
  cutbankMap,
  slumpMap,
) {
  material.onBeforeCompile = (shader) => {
    const hasSediment = Boolean(sedimentMap?.value);
    if (hasSediment) shader.uniforms.riverSediment = sedimentMap;
    const hasCutbank = Boolean(cutbankMap?.value);
    if (hasCutbank) shader.uniforms.riverCutbank = cutbankMap;
    const hasSlump = Boolean(slumpMap?.value);
    if (hasSlump) shader.uniforms.riverSlump = slumpMap;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vEarthWorld;\nvarying vec3 vEarthNormal;",
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vEarthWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vEarthNormal = inverseTransformDirection(transformedNormal, viewMatrix);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        ${hasSediment ? "uniform sampler2D riverSediment;" : ""}
        ${hasCutbank ? "uniform sampler2D riverCutbank;" : ""}
        ${hasSlump ? "uniform sampler2D riverSlump;" : ""}
        varying vec3 vEarthWorld;
        varying vec3 vEarthNormal;
        float earthHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float earthNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f*f*(3.0-2.0*f);
          return mix(mix(earthHash(i), earthHash(i+vec2(1,0)), f.x),
            mix(earthHash(i+vec2(0,1)), earthHash(i+vec2(1,1)), f.x), f.y);
        }
        float earthGrain(vec3 p) {
          vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          float a=earthNoise(i.xy + i.z * vec2(37.0,17.0) + f.xy);
          float b=earthNoise(i.xy + (i.z+1.0) * vec2(37.0,17.0) + f.xy);
          return mix(a,b,f.z);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 ep = vEarthWorld;
        vec3 en = normalize(vEarthNormal);
        float slope = 1.0 - smoothstep(0.38, 0.9, abs(en.y));
        vec2 face = vec2(ep.x + ep.z * 0.67, ep.y);
        float broad = earthNoise(ep.xz * 0.032 + ep.y * 0.017);
        float erosion = earthNoise(face * vec2(0.23, 0.045));
        vec3 grainUV = ep * 1.7;
        float grainVisibility = 1.0 - smoothstep(0.22, 0.85, length(fwidth(grainUV)));
        float grain = (earthGrain(grainUV) - 0.5) * grainVisibility;
        float sediment = earthNoise(face * vec2(0.055, 0.30) + broad * 1.7);
        float layer = (sediment - 0.5) * slope;
        float damp = 1.0 - smoothstep(4.0, 8.0 + broad * 3.0, ep.y);
        float humus = smoothstep(11.0, 28.0, ep.y) * (0.3 + broad * 0.45);
        vec3 clay = mix(${rgb("#65513f")}, ${rgb("#b29b7d")}, broad * 0.65 + sediment * 0.35);
        clay *= 0.88 + layer * 0.35 + grain * 0.22;
        clay = mix(clay, ${rgb("#485044")}, damp * 0.3);
        clay = mix(clay, ${rgb("#3a422c")}, humus);
        float wetEdge = 1.0 - smoothstep(4.0, 7.5, ep.y);
        clay *= mix(1.0, 0.77, wetEdge);
        diffuseColor.rgb = mix(diffuseColor.rgb, clay, 0.9);
        ${
          hasSediment
            ? `
        float bankRelief = 0.0;
        float submergedBed = (1.0 - smoothstep(-8.0, -1.0, ep.y)) * smoothstep(0.24, 0.70, en.y);
        if (submergedBed > 0.001) {
        vec2 bedUV = ep.xz * 0.085 + vec2(broad * 0.35, broad * 0.52);
        vec3 deposit = texture2D(riverSediment, bedUV).rgb;
        // 缓流处的砂纹间积有深色碎叶；切岸则露出层状冲积黏土。
        float pocket = smoothstep(0.39, 0.72, broad + 0.15 * (erosion - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, deposit, submergedBed * (0.35 + 0.30 * pocket));
        diffuseColor.rgb *= 1.0 - submergedBed * pocket * 0.10;
        }
        float wetFace = (1.0 - smoothstep(-12.0, -2.0, ep.y)) * smoothstep(0.12, 0.78, slope);
        if (wetFace > 0.001) {
          // 由绝对世界坐标作双向投影；斜面转角无拉伸，灰泥始终是主体。
          vec2 side = abs(en.xz);
          float axisMix = side.x / max(0.001, side.x + side.y);
          vec2 warp = vec2(0.17 * erosion, 0.21 * broad);
          mat2 skew = mat2(0.8, 0.6, -0.6, 0.8);
          vec2 uvX = skew * ep.xy * 0.165 + warp;
          vec2 uvZ = skew * ep.zy * 0.165 - warp;
          vec3 rubble = mix(texture2D(${hasSlump ? "riverSlump" : "riverSediment"}, uvX).rgb,
                            texture2D(${hasSlump ? "riverSlump" : "riverSediment"}, uvZ).rgb, axisMix);
          float clods = clamp(dot(rubble, vec3(0.24, 0.65, 0.11)) * 6.0, 0.45, 1.45);
          float slumpMask = smoothstep(0.32, 0.73, broad * 0.58 + erosion * 0.42);
          vec3 cut = diffuseColor.rgb * mix(1.0, clods, 0.24 + 0.45 * slumpMask);
          // 有机表泥脱落后，零散露头才显出沉积纹理，远处只保留土色。
          float patches = earthNoise(vec2(ep.x - 0.61 * ep.z, ep.y + 0.28 * ep.z) * 0.075 + warp);
          float lens = smoothstep(0.61, 0.83, patches * 0.60 + erosion * 0.24 + broad * 0.16)
                     * (1.0 - smoothstep(28.0, 90.0, length(vViewPosition)));
          ${
            hasCutbank
              ? `
          if (lens > 0.01) {
            vec2 layerScale = vec2(0.030, 0.037);
            vec2 layerWarp = vec2(broad * 0.16, erosion * 0.14 + broad * 0.32);
            vec3 reveal = mix(texture2D(riverCutbank, ep.xy * layerScale + layerWarp).rgb,
                              texture2D(riverCutbank, ep.zy * layerScale - layerWarp).rgb, axisMix);
            float strata = clamp(dot(reveal, vec3(0.24, 0.65, 0.11)) * 5.7, 0.48, 1.50);
            cut *= mix(1.0, strata, 0.44 * lens);
          }`
              : ""
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, cut, wetFace);
          bankRelief = wetFace * slumpMask * (clods - 1.0) * 0.105;
        }
        `
            : ""
        }

        float earthRelief = grain * 0.025 + erosion * 0.045 ${hasSediment ? "+ bankRelief" : ""};`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition);
        vec3 er1 = cross(ey, normal), er2 = cross(normal, ex);
        float edet = dot(ex, er1);
        vec3 eg = sign(edet) * (dFdx(earthRelief)*er1 + dFdy(earthRelief)*er2);
        vec3 bumped = abs(edet)*normal - eg * 0.2;
        float magnitude = dot(bumped, bumped);
        if (magnitude > 1e-18) normal = bumped * inversesqrt(magnitude);`,
      );
  };
  material.customProgramCacheKey = () =>
    `amazon_earth_s${Boolean(sedimentMap?.value)}_b${Boolean(cutbankMap?.value)}_m${Boolean(slumpMap?.value)}_v3`;
  return material;
}
