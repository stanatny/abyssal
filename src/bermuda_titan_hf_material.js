import * as T from "three";
import { createMaterialPreparation } from "./material_loading.js";

const textures = [
  new URL("./assets/models/bermuda_caldera_hf_body.webp", import.meta.url),
  new URL("./assets/models/bermuda_caldera_hf_head.webp", import.meta.url),
  new URL("./assets/models/bermuda_caldera_hf_paw.webp", import.meta.url),
];

// Each layer was rasterized directly from the high-resolution, textured scan. Looking
// up color in its original anatomical coordinates keeps scutes intact across reduced
// triangle UV seams and follows the elbow and jaw when they leave the scan's rest pose.
function projectScan(material, layer, open, heat) {
  const head = layer === 1;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.titanEyeOpen = open;
    shader.uniforms.titanGillHeat = heat;
    shader.vertexShader =
      `
      attribute vec3 titanScan, titanScanNormal, titanScanTint, titanAnatomy;
      varying vec3 restPoint, restNormal, surfaceTint, feature;
      ${layer === 0 ? "varying vec3 shellPoint, shellNormal;" : ""}
    ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      restPoint=titanScan; restNormal=titanScanNormal; surfaceTint=titanScanTint; feature=titanAnatomy;
      ${layer === 0 ? "shellPoint=position; shellNormal=normal;" : ""}`,
      );
    shader.fragmentShader =
      `
      varying vec3 restPoint, restNormal, surfaceTint, feature;
      ${layer === 0 ? "varying vec3 shellPoint, shellNormal;" : ""}
      uniform float titanEyeOpen, titanGillHeat;
      // Linear-light pigments shared by the hide, mineral shields and worn claws.
      const vec3 deepInk=vec3(.015,.034,.066);
      const vec3 petrolHide=vec3(.025,.095,.112);
      const vec3 ironOxide=vec3(.175,.042,.028);
      const vec3 wornCopper=vec3(.397,.175,.079);
      const vec3 hornIvory=vec3(.435,.335,.217);
      vec4 readPlate(sampler2D atlas, vec2 projected, float axis, float direction, float depth) {
        float tile=float(textureSize(atlas,0).x)/3.;
        vec2 uv=(vec2(axis, direction<0.?1.:0.)+(.5+projected*(tile-1.))/tile)/vec2(3.,2.);
        vec4 hit=texture2D(atlas,uv);
        float measured=(hit.a*255.-5.)/247.;
        float expected=direction<0.?1.-depth:depth;
        float clear=1.-smoothstep(.025,.115,abs(expected-measured));
        return vec4(hit.rgb,clear);
      }
    ` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
        vec3 scanPigment=surfaceTint;
        #ifdef USE_MAP
        vec3 f=clamp(restPoint,0.,1.);vec3 n=normalize(restNormal+vec3(.000001));vec3 weight=pow(abs(n),vec3(2.5));
        vec4 a=readPlate(map,vec2(f.z,1.-f.y),0.,n.x,f.x);
        vec4 b=readPlate(map,vec2(f.x,1.-f.z),1.,n.y,f.y);
        vec4 c=readPlate(map,vec2(f.x,1.-f.y),2.,n.z,f.z);
        weight*=vec3(a.a,b.a,c.a);float total=dot(weight,vec3(1.));
        vec3 registered=(a.rgb*weight.x+b.rgb*weight.y+c.rgb*weight.z)/max(total,.00001);
        // 背甲保留原有外形，降低相邻投影方向差异过大的区域对着色的影响。
        float coverage=smoothstep(.015,.31,total);
        ${layer === 0 ? "coverage*=.22+.36*smoothstep(.54,.96,total);" : ""}
        scanPigment=mix(surfaceTint,registered,coverage);
        #endif
        float luma=dot(scanPigment,vec3(.2126,.7152,.0722));
        float sourceWarmth=smoothstep(.014,.16,scanPigment.r-max(scanPigment.g,scanPigment.b)*1.18);
        ${
          layer === 0
            ? `
          // 支板与压叠缝来自实际雕塑，两档网格共用同一套标记。
          float detail=(luma-.021)/(luma+.021);
          vec3 shellHue=clamp((scanPigment+.027)/(luma+.027),vec3(.86),vec3(1.14));
          float scute=smoothstep(.08,.76,feature.x);
          float dorsal=smoothstep(-.06,.135,shellPoint.y);
          float oxidized=scute*mix(.32,1.,dorsal);
          float edge=smoothstep(.32,.68,feature.x)*(1.-smoothstep(.69,.88,feature.x));
          float weather=smoothstep(.76,.96,feature.x)*smoothstep(.20,.85,restPoint.y);
          vec3 hide=mix(deepInk,petrolHide,smoothstep(-.16,.25,shellPoint.z+.48*abs(shellPoint.x)));
          vec3 plate=mix(ironOxide,wornCopper,.48*weather+.36*edge);
          vec3 base=mix(hide,plate,oxidized);
          // Sheathed upper limbs connect with the underside instead of ending in a color band.
          base*=mix(.76,1.,smoothstep(-.105,.08,shellPoint.y));
          float grain=0.;
          #ifdef USE_ROUGHNESSMAP
          vec3 blend=abs(shellNormal);
          blend*=blend; blend/=max(.00001,blend.x+blend.y+blend.z);
          vec3 sampleAt=shellPoint*vec3(4.6,5.3,3.5);
          grain=dot(blend,vec3(texture2D(roughnessMap,sampleAt.yz).r,
            texture2D(roughnessMap,sampleAt.xz+vec2(.27,.39)).r,
            texture2D(roughnessMap,sampleAt.xy+vec2(.68,.16)).r))*2.-1.;
          #endif
          float sheltered=1.-.57*smoothstep(.05,.70,feature.y);
          scanPigment=base*sheltered*(1.+.44*detail)*(1.+.136*grain)*mix(vec3(.97,1.,1.),shellHue,.55);
        `
            : head
              ? `
          vec3 face=clamp(restPoint,0.,1.);
          float crown=smoothstep(.55,.84,face.y+.055*face.x);
          float glaze=.36+1.09*smoothstep(.0001,.079,luma);
          vec3 hide=mix(deepInk,petrolHide,.24+.69*smoothstep(.33,.98,face.x));
          vec3 mineral=mix(ironOxide,wornCopper,.49*smoothstep(.028,.135,luma));
          vec3 skin=mix(hide,mineral,crown);
          // 颚内的负值标出新封口，绝不把脸侧的硬甲投到口腔里。
          float inside=smoothstep(.05,.86,-feature.z);
          float throat=1.-smoothstep(.51,.93,face.x);
          float folds=.5+.5*cos(88.*face.x+22.*pow(abs(face.z-.5),1.4)+2.*sin(15.*face.y));
          vec3 lining=mix(vec3(.011,.002,.003),vec3(.113,.016,.011),.51+.23*folds-.42*throat);
          float gill=max(0.,feature.z)*sourceWarmth;
          scanPigment=mix(mix(skin*glaze,scanPigment,.16+.73*gill),lining,inside);
          // 眼眶以重建后的眉骨为基准，开合时逐渐露出红铜虹膜和竖向瞳孔。
          vec2 orbit=feature.xy;
          float eyeRadius=length(orbit);
          float eyelid=(1.-smoothstep(.56,1.015,eyeRadius))*smoothstep(.19,.33,abs(face.z-.5));
          float opened=smoothstep(abs(orbit.y)-.065,abs(orbit.y)+.065,titanEyeOpen)*titanEyeOpen;
          float pupil=smoothstep(.7,1.35,length(vec2(orbit.x*6.8,orbit.y*1.35)));
          float ocular=eyelid*opened;
          scanPigment=mix(scanPigment,vec3(.009,.006,.004),eyelid);
          scanPigment=mix(scanPigment,vec3(.73,.18,.018),ocular*pupil);
        `
              : `
          float nail=clamp(feature.x,0.,1.);
          float wrist=smoothstep(.36,.82,restPoint.y)*(1.-smoothstep(.54,.86,restPoint.z));
          float sheen=smoothstep(.11,.30,luma);
          vec3 hide=mix(deepInk,petrolHide,.6);
          vec3 carpal=mix(ironOxide,wornCopper,.34*sheen);
          vec3 keratin=mix(vec3(.14,.096,.062),hornIvory,smoothstep(.23,.96,nail));
          vec3 pigment=mix(mix(hide,carpal,.87*wrist),keratin,smoothstep(.045,.84,nail));
          // Leave photographed dark skin between the long tendons and fine lines in the horn.
          float relief=.59+.71*sqrt(clamp(luma/.064,0.,1.8));
          scanPigment=mix(pigment*relief,scanPigment,.14);
        `
        }
        diffuseColor.rgb*=scanPigment;
      `,
        )
        // 背甲边缘和爪尖由重建网格标出，转动时的高光沿着甲片走。
        .replace(
          "#include <roughnessmap_fragment>",
          layer === 0
            ? `float roughnessFactor=mix(.54,.685,scute)-.14*edge;
               roughnessFactor=clamp(roughnessFactor-.04*grain,.38,.68);`
            : head
              ? `float roughnessFactor=mix(.555,.645,crown)-.23*ocular-.07*inside;`
              : `#include <roughnessmap_fragment>
            roughnessFactor=mix(.58,.43,clamp(feature.x,0.,1.));`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          layer !== 0
            ? "#include <normal_fragment_maps>"
            : `#include <normal_fragment_maps>
            vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
            vec3 tx=cross(dy,normal),ty=cross(normal,dx);
            float det=dot(dx,tx);
            // 用静止姿态的连续法线混合采样，控制细纹斜率，避免掠射角下的高光跳变。
            float relief=mix(.000071,.000135,scute)*length(dx)/max(.0000001,length(dFdx(shellPoint)));
            if(abs(det)>.000000001) normal=normalize(normal-sign(det)*relief*
              (tx*dFdx(grain)+ty*dFdy(grain))/abs(det));`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*.095;
        ${
          head
            ? `totalEmissiveRadiance+=vec3(1.,.145,.009)*titanGillHeat*(gill+.40*inside*throat*(.5+folds));
          totalEmissiveRadiance+=vec3(1.,.35,.032)*ocular*pupil*(1.62-1.21*smoothstep(.38,1.1,eyeRadius));`
            : ""
        }
      `,
        );
  };
  material.customProgramCacheKey = () =>
    [
      "bermuda_hf_body_reprojection_4",
      "bermuda_hf_iris_reprojection_3",
      "bermuda_hf_armor_reprojection_4",
    ][layer];
}
export function prepareColossusSurfaces(materials, open, heat) {
  materials.forEach((m, i) => projectScan(m, i, open, heat));
  return createMaterialPreparation(
    [
      ...textures.map((url, i) => ({
        name: ["trunk", "skull", "guarded wrist"][i],
        url,
        colorSpace: T.SRGBColorSpace,
        apply(t) {
          t.anisotropy = 4;
          const m = materials[i];
          m.map = t;
          m.needsUpdate = true;
        },
      })),
      {
        name: "carapace grain",
        url: new URL(
          "./assets/models/bermuda_caldera_armor_grain.webp",
          import.meta.url,
        ),
        colorSpace: T.NoColorSpace,
        apply(t) {
          t.wrapS = t.wrapT = T.RepeatWrapping;
          t.anisotropy = 4;
          materials[0].roughnessMap = t;
          materials[0].needsUpdate = true;
        },
      },
    ],
    () => {},
  );
}
