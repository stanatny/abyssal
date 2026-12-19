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
      varying vec3 shellPoint, shellNormal;
    ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      restPoint=titanScan; restNormal=titanScanNormal; surfaceTint=titanScanTint; feature=titanAnatomy;
      shellPoint=position; shellNormal=normal;`,
      );
    shader.fragmentShader =
      `
      varying vec3 restPoint, restNormal, surfaceTint, feature;
      varying vec3 shellPoint, shellNormal;
      uniform float titanEyeOpen, titanGillHeat;
      // Linear-light pigments shared by the hide, mineral shields and worn claws.
      const vec3 deepInk=vec3(.015,.034,.066);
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
        ${layer === 0 ? "coverage*=.68+.32*smoothstep(.54,.96,total);" : ""}
        scanPigment=mix(surfaceTint,registered,coverage);
        #endif
        float scute=smoothstep(.04,.72,restPoint.y);
        float luma=dot(scanPigment,vec3(.2126,.7152,.0722));
          float grain=0., creaseDepth=0.;
          #ifdef USE_ROUGHNESSMAP
          vec3 blend=abs(shellNormal);
          blend*=blend; blend/=max(.00001,blend.x+blend.y+blend.z);
          vec3 sampleAt=shellPoint*vec3(5.8,6.6,4.7);
          grain=dot(blend,vec3(texture2D(roughnessMap,sampleAt.yz).r,
            texture2D(roughnessMap,sampleAt.xz+vec2(.27,.39)).r,
            texture2D(roughnessMap,sampleAt.xy+vec2(.68,.16)).r))*2.-1.;
          #endif
        float sourceWarmth=smoothstep(.014,.16,scanPigment.r-max(scanPigment.g,scanPigment.b)*1.18);
        ${
          layer === 0
            ? `
          float edge=smoothstep(.014,.16,luma);

          float heatTrace=sourceWarmth*smoothstep(.07,.42,scanPigment.r);
          vec3 base=scanPigment*vec3(.91,1.04,1.12)+vec3(.003,.008,.015);
          scanPigment=base*(1.+.17*grain);
        `
            : head
              ? `
          vec3 face=clamp(restPoint,0.,1.);
          float crown=smoothstep(.42,.82,face.y);
          // 颚内的负值标出新封口，绝不把脸侧的硬甲投到口腔里。
          // Project heat onto the inner jaw, leaving the snout and outer lip armoured.
          float inward=smoothstep(.17,.78,abs(restNormal.y))*(1.-smoothstep(.966,.992,face.z));
          float inside=smoothstep(.45,.97,-feature.z)*inward;
          float throat=1.-smoothstep(.875,.982,face.z);
          float folds=.5+.5*cos(137.*face.z+98.*abs(face.x-.5)+2.*sin(51.*face.y));
          vec3 lining=mix(vec3(.011,.002,.003),vec3(.113,.016,.011),.51+.23*folds-.42*throat);
          float gill=sourceWarmth*smoothstep(.055,.38,scanPigment.r);
          float lip=(1.-smoothstep(.422,.487,face.y))*smoothstep(.824,.91,face.z);
          vec3 armor=scanPigment*vec3(.94,1.16,1.2)+vec3(.006,.013,.019);
          armor=mix(armor,vec3(.028,.045,.072)*(.83+.62*grain),lip*(.54+.46*smoothstep(.1,.25,luma)));
          scanPigment=mix(armor*(1.+.36*grain),lining,inside);
          // The closed lids meet along a curved crease. During the lift the
          // moving rim masks a fixed pupil instead of dimming the entire eye.
          vec2 lens=vec2(feature.x*.91,feature.y+feature.x*.24);
          float socket=1.-smoothstep(.92,1.49,length(lens));
          float eyelid=socket*smoothstep(.19,.33,abs(face.z-.5));
          float arch=max(0.,1.-lens.x*lens.x);
          float slit=lens.y+.19*arch-.026*grain;
          float upper=slit-1.02*titanEyeOpen*arch;
          float lower=-slit-.58*titanEyeOpen*arch;
          float rim=max(upper,lower);
          float seam=1.-smoothstep(.025,.145,abs(rim));
          float fold=1.-smoothstep(.025,.23,abs(rim-.21));
          float brow=1.-smoothstep(.06,.39,abs(upper-.52));
          float ocular=eyelid*(1.-smoothstep(-.075,.03,rim))*smoothstep(0.,.22,titanEyeOpen);
          float socketShade=.71-.57*seam+.54*fold+.39*brow;
          scanPigment*=mix(1.,socketShade,eyelid);
          creaseDepth=eyelid*(2.9*fold-1.9*seam+3.5*brow);
          vec2 cornea=vec2((lens.x-.05)*1.68,lens.y-.05);
          float radial=length(cornea);
          float angle=atan(cornea.y,cornea.x+.00001);
          float threads=.13*sin(angle*43.+5.*radial+grain*4.)+.11*sin(angle*71.+grain);
          float irisLight=(1.-smoothstep(.62,.90,radial))*(.77+threads+.36*grain)
            *smoothstep(.84,1.11,length(cornea*vec2(5.7,1.39)))*smoothstep(-.03,.44,-upper);
          vec3 iris=mix(vec3(1.,.47,.068),vec3(.58,.12,.016),smoothstep(.25,.86,radial));
          vec3 glint=vec3(.68,.84,.94)*(1.-smoothstep(.016,.098,length(cornea-vec2(.27,.25))));
          scanPigment=mix(scanPigment,vec3(.009,.014,.019)+iris*irisLight,ocular);
          creaseDepth+=ocular*(1.-smoothstep(.0,.92,radial))*7.;
        `
              : `
          float nail=clamp(feature.x,0.,1.);
          float wrist=smoothstep(.36,.82,restPoint.y)*(1.-smoothstep(.54,.86,restPoint.z));



          vec3 axis=shellPoint*280.;
          float bands=axis.z*.71+axis.y*.71+.37*sin(1.3*axis.x)+.76*grain;
          float groove=smoothstep(.59,.96,cos(bands*2.4));
          float fibre=.5+.5*sin(axis.x*11.+axis.y*2.+grain*2.2);
          float tip=smoothstep(.31,.98,nail+.07*grain);
          vec3 keratin=mix(vec3(.078,.046,.026),hornIvory,tip);
          keratin*=.94+.15*fibre-.135*groove;
          float horn=smoothstep(.18,.92,nail+.08*grain);
          vec3 pigment=mix(mix(deepInk,vec3(.052,.086,.111),.67*wrist),keratin,horn);
          float shellLight=.37+.88*sqrt(clamp(luma/.064,0.,1.8));
          scanPigment=mix(pigment*shellLight,scanPigment,.21)*(1.+.55*grain);
          creaseDepth=horn*(.26*fibre-.57*groove);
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
              ? `float roughnessFactor=mix(.61,.54,crown)-.28*ocular-.13*inside-.09*grain;`
              : `float roughnessFactor=mix(.62,.51,horn)-.09*grain;`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
            vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
            vec3 tx=cross(dy,normal),ty=cross(normal,dx);
            float det=dot(dx,tx);
            // 用静止姿态的连续法线混合采样，控制细纹斜率，避免掠射角下的高光跳变。
            float relief=mix(.000228,.000284,scute)*length(dx)/max(.0000001,length(dFdx(shellPoint)));
            if(abs(det)>.000000001) normal=normalize(normal-sign(det)*relief*
              (tx*dFdx(grain+creaseDepth)+ty*dFdy(grain+creaseDepth))/abs(det));`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*.095;
        ${
          layer === 0
            ? `totalEmissiveRadiance+=vec3(1.,.155,.012)*heatTrace*(.38+titanGillHeat*1.5);`
            : head
              ? `totalEmissiveRadiance+=vec3(1.,.155,.012)*((.38+titanGillHeat*1.5)*gill*(1.-eyelid)*(1.-inside)+.40*titanGillHeat*inside*throat*(.5+folds));
          totalEmissiveRadiance+=ocular*(glint*1.47+iris*irisLight*.84);`
              : ""
        }
      `,
        );
  };
  material.customProgramCacheKey = () =>
    [
      "bermuda_hf_body_reprojection_6",
      "bermuda_hf_iris_reprojection_5",
      "bermuda_hf_armor_reprojection_6",
    ][layer];
}
export function prepareColossusSurfaces(materials, open, heat, owner) {
  materials.forEach((m, i) => projectScan(m, i, open, heat));
  // 两个水域姿态共用地图所有者加载的纹理。独立图鉴仍走自己的加载与释放流程。
  if (owner) {
    let disposed = false;
    const prepare = async (options) => {
      if (disposed || !(await owner.prepare(options)) || disposed) return false;
      for (let i = 0; i < materials.length; i++) {
        const source = owner.near.material[i + 7];
        materials[i].map = source.map;
        materials[i].roughnessMap = source.roughnessMap;
        materials[i].needsUpdate = true;
      }
      return true;
    };
    prepare.dispose = () => {
      disposed = true;
    };
    return prepare;
  }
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
          for (const material of materials) material.roughnessMap = t;
          materials[0].needsUpdate = true;
        },
      },
    ],
    () => {},
  );
}
