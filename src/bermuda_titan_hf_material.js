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
      ${layer === 0 ? "varying vec3 shellPoint;" : ""}
    ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      restPoint=titanScan; restNormal=titanScanNormal; surfaceTint=titanScanTint; feature=titanAnatomy;
      ${layer === 0 ? "shellPoint=position;" : ""}`,
      );
    shader.fragmentShader =
      `
      varying vec3 restPoint, restNormal, surfaceTint, feature;
      ${layer === 0 ? "varying vec3 shellPoint;" : ""}
      uniform float titanEyeOpen, titanGillHeat;
      // Linear-light pigments shared by the hide, mineral shields and worn claws.
      const vec3 deepInk=vec3(.023,.041,.101);
      const vec3 petrolHide=vec3(.015,.109,.143);
      const vec3 ironOxide=vec3(.220,.041,.025);
      const vec3 wornCopper=vec3(.351,.156,.064);
      const vec3 hornIvory=vec3(.435,.335,.217);
      vec4 readPlate(sampler2D atlas, vec2 projected, float axis, float direction, float depth) {
        vec2 uv=(vec2(axis, direction<0.?1.:0.)+(.5+projected*511.)/512.)/vec2(3.,2.);
        vec4 hit=texture2D(atlas,uv);
        float measured=(hit.a*255.-5.)/247.;
        float expected=direction<0.?1.-depth:depth;
        float clear=1.-smoothstep(.018,.09,abs(expected-measured));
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
        scanPigment=mix(surfaceTint,registered,smoothstep(.015,.31,total));
        #endif
        float luma=dot(scanPigment,vec3(.2126,.7152,.0722));
        float sourceWarmth=smoothstep(.014,.16,scanPigment.r-max(scanPigment.g,scanPigment.b)*1.18);
        ${
          layer === 0
            ? `
          // 支板与压叠缝来自实际雕塑，两档网格共用同一套标记。
          float detail=(luma-.085)/(luma+.085);
          vec3 shellHue=clamp((scanPigment+.018)/(luma+.018),vec3(.83),vec3(1.18));
          float scute=smoothstep(.08,.76,feature.x);
          float dorsal=smoothstep(-.06,.135,shellPoint.y);
          float oxidized=scute*smoothstep(.28,.74,feature.x)*mix(.39,1.,dorsal);
          float weather=smoothstep(.76,.96,feature.x)*smoothstep(.20,.85,restPoint.y);
          vec3 hide=mix(deepInk,petrolHide,smoothstep(-.16,.25,shellPoint.z+.48*abs(shellPoint.x)));
          vec3 plate=mix(ironOxide,wornCopper,.76*weather);
          vec3 base=mix(hide,plate,oxidized);
          // Sheathed upper limbs connect with the underside instead of ending in a color band.
          base*=mix(.76,1.,smoothstep(-.105,.08,shellPoint.y));
          float grain=0.;
          #ifdef USE_ROUGHNESSMAP
          vec3 blend=abs(normalize(cross(dFdx(shellPoint),dFdy(shellPoint))+vec3(.0000001)));
          blend*=blend; blend/=max(.00001,blend.x+blend.y+blend.z);
          vec3 sampleAt=shellPoint*7.5;
          grain=dot(blend,vec3(texture2D(roughnessMap,sampleAt.yz).r,
            texture2D(roughnessMap,sampleAt.xz+vec2(.27,.39)).r,
            texture2D(roughnessMap,sampleAt.xy+vec2(.68,.16)).r))*2.-1.;
          #endif
          float sheltered=1.-.69*smoothstep(.06,.73,feature.y);
          scanPigment=base*sheltered*(1.+.44*detail)*(1.+.37*grain)*mix(vec3(.97,1.,1.),shellHue,.55);
        `
            : head
              ? `
          vec3 face=clamp(restPoint,0.,1.);
          float forehead=smoothstep(.54,.81,face.y);
          float brow=smoothstep(.32,.57,face.x)*(1.-smoothstep(.87,1.,face.x));
          float crown=forehead*(.50+.50*brow);
          float horn=smoothstep(.075,.26,luma)*(1.-smoothstep(.12,.50,face.y));
          float wear=smoothstep(.10,.36,luma);
          vec3 hide=mix(deepInk,petrolHide,.30+.48*smoothstep(.28,.78,face.x));
          vec3 mineral=mix(ironOxide,wornCopper,.38*smoothstep(.09,.27,luma));
          vec3 skin=mix(hide,mineral,crown);
          skin=mix(skin,hornIvory,.93*horn);
          // Keep the scanned iris and gill lining as living tissue throughout awakening.
          float eye=(1.-smoothstep(.65,1.35,length(feature.xy)))*sourceWarmth;
          float tissue=max(eye,feature.z*sourceWarmth);
          // Glaze the anatomical pigment while retaining the photographed brightness of the ridges.
          float skinLuma=dot(skin,vec3(.2126,.7152,.0722));
          vec3 glaze=skin*(.007+1.12*luma)/max(.025,skinLuma);
          glaze=mix(glaze,scanPigment,.24);
          vec3 rubbedBone=vec3(1.10,1.02,.85)*luma;
          glaze=mix(glaze,rubbedBone,wear*(1.-.63*crown)*.80);
          scanPigment=mix(glaze,scanPigment,tissue);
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
          float relief=.20+1.02*pow(clamp(luma/.063,0.,1.9),.68);
          scanPigment=mix(pigment*relief,scanPigment,.23);
        `
        }
        diffuseColor.rgb*=scanPigment;
      `,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        float warmth=sourceWarmth;
        float ocular=${head ? "(1.-smoothstep(.7,1.27,length(feature.xy)))*warmth" : "0."};
        float opened=smoothstep(abs(feature.y)-.08,abs(feature.y)+.08,titanEyeOpen);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.060,.048,.041),ocular*(1.-opened));

      `,
        )
        // 背甲边缘和爪尖由重建网格标出，转动时的高光沿着甲片走。
        .replace(
          "#include <roughnessmap_fragment>",
          layer === 0
            ? `float roughnessFactor=mix(roughness,.62,clamp(feature.x,0.,1.));
               roughnessFactor=clamp(roughnessFactor-.13*grain,.45,.98);`
            : head
              ? "#include <roughnessmap_fragment>"
              : `#include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,.64,clamp(feature.x,0.,1.));`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          layer !== 0
            ? "#include <normal_fragment_maps>"
            : `#include <normal_fragment_maps>
            vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
            vec3 tx=cross(dy,normal),ty=cross(normal,dx);
            float det=dot(dx,tx);
            float relief=.00048*length(dx)/max(.0000001,length(dFdx(shellPoint)));
            if(abs(det)>.000000001) normal=normalize(normal-sign(det)*relief*
              (tx*dFdx(grain)+ty*dFdy(grain))/abs(det));`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*.10+vec3(1.,.36,.042)*ocular*opened*titanEyeOpen*.74;
        ${head ? "totalEmissiveRadiance+=vec3(1.,.145,.009)*feature.z*warmth*titanGillHeat;" : ""}
      `,
        );
  };
  material.customProgramCacheKey = () =>
    [
      "bermuda_hf_body_reprojection_3",
      "bermuda_hf_iris_reprojection_2",
      "bermuda_hf_armor_reprojection_3",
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
