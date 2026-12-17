import * as T from "three";
import { createMaterialPreparation } from "./material_loading.js";
import sources from "./assets/textures/seabed_sources.json" with { type: "json" };

const kits = new WeakMap();
const familyUrls = {
  carbonate: new URL(
    "./assets/textures/seabed_carbonate_color_height.webp",
    import.meta.url,
  ),
  silt: new URL(
    "./assets/textures/seabed_silt_color_height.webp",
    import.meta.url,
  ),
  limestone: new URL(
    "./assets/textures/seabed_limestone_color_height.webp",
    import.meta.url,
  ),
  basalt: new URL(
    "./assets/textures/seabed_basalt_color_height.webp",
    import.meta.url,
  ),
};
const families = {
  hawaii: ["carbonate", "basalt"],
  atlantis: ["carbonate", "limestone"],
  bermuda: ["silt", "basalt"],
  mariana: ["silt", "basalt"],
  europa: ["silt", "basalt"],
  penglai: ["silt", "limestone"],
  odyssey: ["carbonate", "limestone"],
};

/** 每个地图生命周期共用两张纹理，取消与重进时由原有资源所有者释放。 */
function surfaceKit(keep, region) {
  if (!kits.has(keep)) kits.set(keep, new Map());
  const owned = kits.get(keep),
    pair = families[region],
    key = pair.join("_");
  if (owned.has(key)) return owned.get(key);
  const urls = pair.map((family) => familyUrls[family]);
  const slots = urls.map(() => {
    const tex = keep(
      new T.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1),
    );
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return { value: tex };
  });
  const prepare = createMaterialPreparation(
    urls.map((url, i) => ({
      name: ["seabed sediment", "seabed rock"][i],
      url,
      colorSpace: T.SRGBColorSpace,
      bitmapOptions: { premultiplyAlpha: "none", colorSpaceConversion: "none" },
      apply(texture) {
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.minFilter = T.LinearMipmapLinearFilter;
        texture.magFilter = T.LinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 8;
        slots[i].value = texture;
      },
    })),
    () => {},
  );
  keep({ dispose: prepare.dispose });
  const kit = {
    slots,
    prepare,
    luma: pair.map(
      (family) =>
        sources.sources.find((s) => s.family === family).linearMedianLuma,
    ),
  };
  owned.set(key, kit);
  void prepare();
  return kit;
}

const settings = {
  hawaii: { sand: 0.42, rock: 0.095, cover: 0.08, relief: 0.065 },
  atlantis: { sand: 0.4, rock: 0.1, cover: 0.16, relief: 0.055 },
  bermuda: { sand: 0.32, rock: 0.085, cover: 0.2, relief: 0.065 },
  mariana: { sand: 0.3, rock: 0.075, cover: 0.12, relief: 0.055 },
  europa: { sand: 0.3, rock: 0.09, cover: 0.4, relief: 0.075 },
  penglai: { sand: 0.32, rock: 0.085, cover: 0.13, relief: 0.06 },
  odyssey: { sand: 0.42, rock: 0.095, cover: 0.13, relief: 0.06 },
};

const common = `
varying vec3 vSurfaceDetail;
varying vec3 seabedNormal;
uniform sampler2D seabedSand, seabedRock;
float detailHash(vec3 p) {
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float detailNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(detailHash(i),detailHash(i+vec3(1,0,0)),f.x),
    mix(detailHash(i+vec3(0,1,0)),detailHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(detailHash(i+vec3(0,0,1)),detailHash(i+vec3(1,0,1)),f.x),
    mix(detailHash(i+vec3(0,1,1)),detailHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
vec4 seabedProjection(sampler2D atlas, vec3 p, vec3 normal) {
  vec3 w=pow(abs(normal),vec3(4.));w/=max(.0001,w.x+w.y+w.z);
  return texture2D(atlas,p.zy)*w.x+texture2D(atlas,p.xz)*w.y+texture2D(atlas,p.xy)*w.z;
}
`;

/** 只给地板使用连续的世界坐标材质，不改变现有海床或地标的几何与碰撞。 */
export function addSeabedSurface(material, keep, region, options = {}) {
  const config = settings[region];
  if (!config) throw Error("Unknown seabed region");
  const kit = surfaceKit(keep, region);
  material.userData.seabedSurface = {
    region,
    prepare: kit.prepare,
    slots: kit.slots,
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seabedSand = kit.slots[0];
    shader.uniforms.seabedRock = kit.slots[1];
    shader.uniforms.seabedTime = options.time || { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSurfaceDetail;\nvarying vec3 seabedNormal;",
      )
      .replace(
        "#include <defaultnormal_vertex>",
        "#include <defaultnormal_vertex>\nseabedNormal=inverseTransformDirection(transformedNormal,viewMatrix);",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSurfaceDetail=(modelMatrix*vec4(position,1.)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\n" + common + "\nuniform float seabedTime;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 sbP=vSurfaceDetail, sbN=normalize(seabedNormal);
        float sbMacro=detailNoise(vec3(sbP.x*.019,0.,sbP.z*.019));
        float sbPatch=detailNoise(vec3(sbP.x*.072,0.,sbP.z*.072));
        float sbSlope=1.-smoothstep(.48,.91,abs(sbN.y));
        // 局部冲刷露岩与沉积区交错，平地也保留成片的细砂和粗粒层。
        float sbExposure=smoothstep(.53,.77,detailNoise(vec3(sbP.x*.027+17.2,0.,sbP.z*.027-9.4)));
        float sbRockWeight=${options.rockOnly ? "1." : `clamp(sbSlope*.94+(${config.cover}+.48*sbExposure)*smoothstep(.36,.72,sbPatch),0.,1.)`};
        // 平缓沉积面双尺度取样，陡壁由三向岩层接管，避免拉伸砂纹。
        vec4 sbSand=texture2D(seabedSand,sbP.xz*${config.sand});
        vec2 sbSandOffset=mat2(.8,-.6,.6,.8)*sbP.xz*${config.sand * 0.73}+vec2(67.3,19.1);
        sbSand=mix(sbSand,texture2D(seabedSand,sbSandOffset),.25+.2*sbPatch);
        vec4 sbRock=seabedProjection(seabedRock,sbP*${config.rock},sbN);
        vec4 sbOther=seabedProjection(seabedRock,(sbP.zxy*vec3(-1.,1.,1.)+vec3(31.7,17.3,5.9))*${config.rock * 0.57},sbN.zxy);
        sbRock=mix(sbRock,sbOther,.10+.1*sbMacro);
        vec3 sbColor=mix(sbSand.rgb,sbRock.rgb,sbRockWeight);
        float sbLuma=dot(sbColor,vec3(.2126,.7152,.0722));
        float sbReference=mix(${kit.luma[0]},${kit.luma[1]},sbRockWeight);
        float sbContrast=clamp(pow((sbLuma+.04)/(sbReference+.04),.85),.55,1.46);
        vec3 sbChroma=clamp((sbColor+.06)/(sbLuma+.06),vec3(.65),vec3(1.4));
        float sbCoverage=${region === "penglai" ? "1.-smoothstep(-8.,1.,sbP.y)" : "1."};
        ${region === "penglai" && !options.rockOnly ? "diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.14,.225,.185),vec3(.095,.15,.14),sbRockWeight),sbCoverage);" : ""}
        diffuseColor.rgb*=mix(vec3(1.),sbContrast*mix(vec3(1.),sbChroma,.55)*(.91+.14*sbMacro),sbCoverage);
        ${region === "europa" ? "diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.81,.94,1.05),diffuseColor.rgb*vec3(1.13,.97,.79),smoothstep(.33,.76,sbMacro));" : ""}
        float relief=sbCoverage*mix((sbSand.a-.5)*.025,(sbRock.a-.5)*${config.relief},sbRockWeight);
        ${
          region === "hawaii" || region === "atlantis"
            ? `
          float sbShallow=1.-smoothstep(35.,105.,-sbP.y);
          float sbFootprint=max(length(dFdx(sbP)),length(dFdy(sbP)));
          float sbFade=1.-smoothstep(.16,.8,sbFootprint);
          float sbWave=sin(sbP.x*1.6+sbP.z*.23+2.*sin(sbP.z*.12));
          diffuseColor.rgb*=1.+.026*sbWave*sbFade*sbShallow;
          float sbCaustic=sin(sbP.x*.75+sin(sbP.z*.48)+seabedTime*.19)+cos(sbP.z*.83+cos(sbP.x*.55)-seabedTime*.14);
          diffuseColor.rgb+=vec3(.11,.17,.18)*pow(max(0.,1.-abs(sbCaustic)),13.)*.10*sbShallow*sbFade;
        `
            : ""
        }
      `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 sbDx=dFdx(-vViewPosition),sbDy=dFdy(-vViewPosition);
        vec3 sbU=cross(sbDy,normal),sbV=cross(normal,sbDx);
        float sbDet=dot(sbDx,sbU);
        vec3 sbGradient=sign(sbDet)*(sbU*dFdx(relief)+sbV*dFdy(relief));
        normal=normalize(max(abs(sbDet),.00000001)*normal-sbGradient*.45);
      `,
      );
  };
  material.customProgramCacheKey = () =>
    "seabed_surface_" + region + "_hf_v3" + (options.rockOnly ? "_rock" : "");
  return material;
}
