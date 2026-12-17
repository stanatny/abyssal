// 牙面、腭面和鳃裂用雕塑的静止局部坐标着色，形变时纹路随骨骼一起走。
export function detailColossusTissues({ skin, horn, lining, vents, palate }) {
  for (const [material, kind] of [
    [skin, "palm"],
    [horn, "horn"],
    [lining, "lining"],
    [vents, "vent"],
    [palate, "palate"],
  ]) {
    material.customProgramCacheKey = () => "titan_tissue_2_" + kind;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 tissueMeters;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntissueMeters=position*280.;",
        );
      const common = `
        varying vec3 tissueMeters;
        float tissueHash(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float tissueNoise(vec3 p){
          vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(mix(tissueHash(i),tissueHash(i+vec3(1,0,0)),f.x),mix(tissueHash(i+vec3(0,1,0)),tissueHash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(tissueHash(i+vec3(0,0,1)),tissueHash(i+vec3(1,0,1)),f.x),mix(tissueHash(i+vec3(0,1,1)),tissueHash(i+vec3(1,1,1)),f.x),f.y),f.z);
        }
      `;
      const surface =
        kind === "palm"
          ? `
        vec3 p=tissueMeters;
        // Rest-space creases wrap around the bearing surface and flex with the real wrist.
        float grain=tissueNoise(p*vec3(.50,.78,.43));
        float lateral=(p.x+36.)*.083;
        float axial=p.z+.24*p.y-.95*lateral*lateral+1.3*grain;
        float wrist=abs(axial+80.+.85*lateral);
        float mid=abs(axial+88.-.80*lateral);
        float distal=abs(axial+96.-1.18*lateral);
        float folds=min(wrist,min(mid,distal));
        float crease=1.-smoothstep(.05,.85,folds);
        float rim=1.-smoothstep(.20,1.5,abs(folds-1.22));
        float flex=smoothstep(-104.,-93.,p.z);
        float grainRidge=.5+.5*sin(axial*2.5+lateral+grain*4.);
        float wear=(1.-smoothstep(-30.,-16.,p.y));
        float tissueRidge=.58*flex*(.58*rim-crease)+.18*grainRidge+.24*grain;
        diffuseColor.rgb*=mix(vec3(.42,.43,.45),vec3(.94,.91,.85),
          clamp(.31+.36*grain+.20*wear+.13*grainRidge,0.,1.));
        diffuseColor.rgb*=1.+flex*(.12*rim-.47*crease);
      `
          : kind === "horn"
            ? `
        vec3 p=tissueMeters;
        float grain=tissueNoise(p*.78);
        float growth=.5+.5*sin(p.y*2.8+p.z*.37+grain*2.8);
        float cleft=smoothstep(.78,.99,tissueNoise(p*vec3(6.5,.72,3.0)));
        float tissueRidge=grain*.55+growth*.28-cleft*.65;
        diffuseColor.rgb*=mix(vec3(.37,.29,.22),vec3(1.07,1.01,.84),.24+.63*grain+.13*growth);
        diffuseColor.rgb*=1.-.55*cleft;
      `
            : `
        vec3 p=tissueMeters;
        float grain=tissueNoise(p*vec3(.37,.87,.43));
        float fold=.5+.5*cos(p.x*1.05+p.z*.73+sin(p.z*.36)*1.6+grain*4.);
        float fissure=smoothstep(.53,.94,fold);
        float tissueRidge=grain*.36+.64*fissure;
        diffuseColor.rgb*=mix(vec3(.13,.095,.08),vec3(.66,.42,.37),.17+.53*fissure+.30*grain);
      `;
      shader.fragmentShader =
        common +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            "#include <color_fragment>\n" + surface,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor*(.94+.29*tissueRidge),.24,.96);`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
          vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
          vec3 U=cross(py,normal),V=cross(normal,px);
          float det=dot(px,U);
          float ridgeHeight=${kind === "palm" ? ".29*(length(px)+length(py))/max(.000001,length(dFdx(tissueMeters))+length(dFdy(tissueMeters)))" : ".049"};
          vec3 bump=(U*dFdx(tissueRidge)+V*dFdy(tissueRidge))*ridgeHeight;
          if(abs(det)>.0000005) normal=normalize(normal-sign(det)*bump/abs(det));`,
          );
      if (kind === "palate" || kind === "vent") {
        const warmth =
          kind === "vent"
            ? "(.13+.62*(1.-fissure))*(.78+.22*grain)"
            : "(.018+.50*smoothstep(-128.,-93.,p.z))*(.22+.78*fissure)";
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=" +
            warmth +
            ";",
        );
      }
    };
  }
}
