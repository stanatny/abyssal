import * as THREE from "three";
import { BERMUDA_WORLD } from "./bermuda_config.js";
import {
  createStormWaterGeometry,
  STORM_WATER_MESH,
} from "./bermuda_water_geometry.js";

/** 三组长涌浪叠加；船只视觉与水面取同一相位，碰撞随船姿同步。 */
export function stormBaseWaveHeight(x, z, time) {
  return (
    Math.sin(x * 0.042 + z * 0.018 - time * 0.82) * 1.55 +
    Math.sin(x * -0.027 + z * 0.068 - time * 1.12) * 0.85 +
    Math.sin(x * 0.1 - z * 0.085 + time * 1.7) * 0.27
  );
}

/** 原长浪保留，附加两组总幅值不超过0.67米的真实短浪。 */
export function stormWaveHeight(x, z, time) {
  return (
    stormBaseWaveHeight(x, z, time) +
    Math.sin(x * 0.211 + z * 0.076 - time * 1.9) * 0.45 +
    Math.sin(x * -0.196 + z * 0.34 + time * 2.6) * 0.22
  );
}

/** 与权威高度式同相位的世界法线；输出复用对象，不参与船只和角色积分。 */
export function stormWaveNormal(x, z, time, out) {
  const a = Math.cos(x * 0.042 + z * 0.018 - time * 0.82) * 1.55,
    b = Math.cos(x * -0.027 + z * 0.068 - time * 1.12) * 0.85,
    c = Math.cos(x * 0.1 - z * 0.085 + time * 1.7) * 0.27,
    d = Math.cos(x * 0.211 + z * 0.076 - time * 1.9) * 0.45,
    e = Math.cos(x * -0.196 + z * 0.34 + time * 2.6) * 0.22;
  const dx = a * 0.042 - b * 0.027 + c * 0.1 + d * 0.211 - e * 0.196,
    dz = a * 0.018 + b * 0.068 - c * 0.085 + d * 0.076 + e * 0.34,
    inverse = 1 / Math.hypot(dx, 1, dz);
  out.x = -dx * inverse;
  out.y = inverse;
  out.z = -dz * inverse;
  return out;
}

/** 长浪负责真实轮廓；带屏幕足迹过滤的细波与碎沫只改变着色。 */
export function createStormWater(root, keep, time) {
  const detail = { value: 1 };
  const geometries = [
    keep(createStormWaterGeometry(true)),
    keep(createStormWaterGeometry(false)),
  ];
  const center = new THREE.Vector2(
    (BERMUDA_WORLD.minX + BERMUDA_WORLD.maxX) / 2,
    (BERMUDA_WORLD.minZ + BERMUDA_WORLD.maxZ) / 2,
  );
  const material = keep(
    new THREE.MeshStandardMaterial({
      color: "#173c48",
      roughness: 0.29,
      envMapIntensity: 0.72,
      metalness: 0,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
    }),
  );
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stormTime = time;
    shader.uniforms.stormCenter = { value: center };
    shader.uniforms.stormDetail = detail;
    const equation = `
      vec3 stormWave(vec2 p) {
        float a=p.x*.042+p.y*.018-stormTime*.82;
        float b=p.x*-.027+p.y*.068-stormTime*1.12;
        float c=p.x*.10-p.y*.085+stormTime*1.7;
        float d=p.x*.211+p.y*.076-stormTime*1.9;
        float e=p.x*-.196+p.y*.340+stormTime*2.6;
        return vec3(sin(a)*1.55+sin(b)*.85+sin(c)*.27+sin(d)*.45+sin(e)*.22,
          cos(a)*1.55*.042-cos(b)*.85*.027+cos(c)*.27*.10+cos(d)*.45*.211-cos(e)*.22*.196,
          cos(a)*1.55*.018+cos(b)*.85*.068-cos(c)*.27*.085+cos(d)*.45*.076+cos(e)*.22*.340);
      }`;
    const wave = `
      uniform float stormTime;
      uniform vec2 stormCenter;
      varying float vStormCrest;
      varying vec2 vStormOcean;
      ${equation}`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + wave)
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nvec2 stormP=vec2(position.x,-position.y)+stormCenter;vec3 swell=stormWave(stormP);objectNormal=normalize(vec3(-swell.y,swell.z,1.0));",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.z+=swell.x;vStormCrest=swell.x;vStormOcean=stormP;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vStormCrest; varying vec2 vStormOcean;
        uniform float stormTime; uniform float stormDetail;
        ${equation}
        float stormHash(vec2 p) {
          vec3 q=fract(vec3(p.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        vec3 stormNoise(vec2 p) {
          vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f), du=6.*f*(1.-f);
          float a=stormHash(i), b=stormHash(i+vec2(1.,0.));
          float c=stormHash(i+vec2(0.,1.)), d=stormHash(i+vec2(1.,1.));
          float k=a-b-c+d;
          return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,
            ((b-a)+k*u.y)*du.x,((c-a)+k*u.x)*du.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 stormP=vStormOcean;
        vec3 stormAtFragment=stormWave(stormP);
        float stormFootprint=max(length(dFdx(stormP)),length(dFdy(stormP)));
        // 风向贴合短浪，用长波起伏扰动细沫的走向。
        mat2 stormRotation=mat2(.94,-.34,.34,.94);
        vec2 stormWind=stormRotation*stormP;
        vec3 stormLong=stormNoise(stormWind*vec2(.39,.135)+vec2(-stormTime*.37,stormTime*.08));
        vec2 stormRipple=mat2(.54,-.842,.842,.54)*stormP
          +vec2(stormLong.x*1.14+stormAtFragment.x*.81,-stormLong.x*.35);
        vec3 stormMid=stormNoise(stormRipple*vec2(1.85,.48)+vec2(-stormTime*.82,stormTime*.13));
        float stormLongFilter=1.-smoothstep(.4,1.6,stormFootprint*.39);
        float stormMidFilter=1.-smoothstep(.4,1.6,stormFootprint*1.85);
        vec2 stormSlope=mat2(.94,.34,-.34,.94)*(stormLong.yz*vec2(.145,.078))*stormLongFilter;
        stormSlope+=mat2(.54,.842,-.842,.54)*(stormMid.yz*vec2(.119,.049))*stormMidFilter;
        float stormLace=0.;
        if(stormDetail>.5) {
          vec3 stormFine=stormNoise(stormP*vec2(6.7,4.9)+vec2(-stormTime*.6,stormTime*.34));
          float stormFineFilter=1.-smoothstep(.35,1.4,stormFootprint*6.7);
          stormSlope+=stormFine.yz*vec2(.057,.042)*stormFineFilter;
          stormLace=(stormFine.x-.5)*stormFineFilter;
        }
        float stormBreakup=.5+(stormLong.x-.5)*.53*stormLongFilter
          +(stormMid.x-.5)*.47*stormMidFilter+stormLace*.19;
        float stormSlopeWind=dot(stormAtFragment.yz,vec2(.94,.34));
        float stormRidge=smoothstep(-.04,.17,-stormSlopeWind);
        float stormCrest=smoothstep(-.85,2.3,mix(vStormCrest,stormAtFragment.x,.65));
        float stormBreaking=.66*stormCrest+.34*stormRidge;
        float stormFoam=smoothstep(.745,1.02,stormBreakup+.42*stormBreaking)
          *smoothstep(.17,.74,stormBreaking);
        float stormSpindrift=smoothstep(.59,.85,stormMid.x+.21*stormLace)
          *smoothstep(.34,.73,stormLong.x)*stormMidFilter;
        stormFoam=max(stormFoam,stormSpindrift*(.107+.48*stormBreaking));
        // 迎风坡越过短浪顶部的窄带泛白，背坡保留透光。仅改变近景材质。
        float stormLip=(1.-smoothstep(.012,.089,abs(stormSlopeWind+.047+.048*(stormMid.x-.5))))
          *smoothstep(.38,.88,stormCrest)*stormLongFilter;
        float stormShred=smoothstep(.32,.71,stormBreakup+.18*stormLace);
        stormFoam=max(stormFoam,stormLip*stormShred*.87);
        stormSlope+=vec2(.94,.34)*stormLip*(.10+.15*stormShred);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.76+.28*stormLong.x),vec3(.72,.78,.81),stormFoam*.91);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(roughnessFactor+.05*(stormLong.x-.5),.22,.4),.68,stormFoam);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        normal=normalize(mat3(viewMatrix)*vec3(-stormAtFragment.y,1.,-stormAtFragment.z))*faceDirection;
        vec3 stormDx=dFdx(-vViewPosition), stormDy=dFdy(-vViewPosition);
        vec3 stormR1=cross(stormDy,normal), stormR2=cross(normal,stormDx);
        float stormDet=dot(stormDx,stormR1);
        vec3 stormGradient=sign(stormDet)*(dot(stormSlope,dFdx(stormP))*stormR1
          +dot(stormSlope,dFdy(stormP))*stormR2);
        normal=normalize(abs(stormDet)*normal-stormGradient*(1.-stormFoam*.68)+normal*.000001);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `// 以真实波面和观察角估算阴天天光，保留原照明、雾与色调映射。
        if(gl_FrontFacing){
          vec3 stormEye=normalize(vViewPosition);
          float stormNV=clamp(dot(normal,stormEye),0.,1.);
          float stormGrazing=1.-stormNV;
          float stormSky=stormGrazing*stormGrazing;
          float stormLitSide=smoothstep(-.16,.19,stormSlopeWind+stormSlope.x*.69);
          float stormLight=.1+.58*stormSky+.22*stormLitSide+.14*stormCrest;
          vec3 stormReflected=vec3(.09,.118,.14)*stormLight;
          vec3 stormScatter=vec3(.004,.047,.045)*stormCrest*(1.-stormLitSide);
          outgoingLight=outgoingLight*mix(.64,1.,max(stormCrest,stormFoam))
            +(1.-stormFoam)*(stormReflected+stormScatter);
        }
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "bermuda_nearfield_five_wave_foam_v7";
  const setQuality = (high) => {
    detail.value = high ? 1 : 0;
    water.geometry = geometries[high ? 0 : 1];
  };
  material.userData.setQuality = setQuality;
  const water = new THREE.Mesh(geometries[0], material);
  water.rotation.x = -Math.PI / 2;
  water.position.set(center.x, BERMUDA_WORLD.surfaceY, center.y);
  water.name = "bermuda_storm_water";
  root.add(water);
  const setView = (position, high = detail.value > 0.5) => {
    setQuality(high);
    if (
      !position ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.z)
    )
      return;
    // 与当前核心网格整格对齐，避免Smooth半格滚动改变同一点的三角面插值。
    const snap =
      (STORM_WATER_MESH.coreHalfSize * 2) /
      (high ? STORM_WATER_MESH.highSegments : STORM_WATER_MESH.smoothSegments);
    center.set(
      Math.round(position.x / snap) * snap,
      Math.round(position.z / snap) * snap,
    );
    water.position.x = center.x;
    water.position.z = center.y;
  };
  material.userData.setView = setView;
  return { water, material, setQuality, setView };
}
