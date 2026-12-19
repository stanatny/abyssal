import * as THREE from "three";
import { sampleBermudaWreckAtmosphere } from "./bermuda_wreck_atmosphere.js";

// 在原有鳞甲、虹膜和口腔着色之后叠加水下侧光。暖色区域少受冷光影响，
// 眼睛和鳃部原有的自发光保持原强度。独立作用域避免与原材质的局部变量冲突。
const passLight = `
  {
    vec3 passNormal=inverseTransformDirection(normal,viewMatrix);
    vec3 passPoint=inverseTransformDirection(normalize(-vViewPosition),viewMatrix)*length(vViewPosition)+cameraPosition;
    float passRim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    float passUp=smoothstep(-.5,.96,passNormal.y-.32*passNormal.x);
    float passRipple=.86+.14*sin(passPoint.x*.24+passPoint.z*.16+sin(passPoint.z*.45+passTime*.33)+passTime*.5);
    float passWarm=smoothstep(.008,.092,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
    vec3 passTint=mix(vec3(.32,.82,.89),vec3(.93,.69,.42),passWarm);
    outgoingLight+=passTint*(diffuseColor.rgb*passRipple*(.19+1.06*passUp)+(.009+.134*passUp)*passRim);
  }
  #include <opaque_fragment>`;

function passingMaterial(base, clock, keep) {
  const skin = keep(base.clone());
  skin.transparent = true;
  skin.depthWrite = true;
  skin.opacity = 0;
  skin.forceSinglePass = true;
  skin.customProgramCacheKey = () =>
    base.customProgramCacheKey() + "_passing_light_v4";
  skin.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.uniforms.passTime = clock;
    shader.fragmentShader =
      "uniform float passTime;\n" +
      shader.fragmentShader
        .replace("#include <opaque_fragment>", passLight)
        .replace(
          "#include <fog_fragment>",
          `#ifdef FOG_EXP2
      float passDepth=vFogDepth*mix(.51, 1., smoothstep(.0065,.010,fogDensity));
      ${THREE.ShaderChunk.fog_fragment.replaceAll("vFogDepth", "passDepth")}
      #else
      #include <fog_fragment>
      #endif`,
        );
  };
  return skin;
}

// 巨影只拥有参与绘制的材质副本，原模型负责贴图加载和释放。
export function createWreckLight(root, pass, keep) {
  const mesh = pass.model.userData.hfRig?.mesh,
    shared = mesh?.material;
  if (!shared) return null;
  const clock = { value: 0 },
    strength = { value: 0 },
    sample = {},
    order = mesh.renderOrder,
    layers = [];
  function wrap(base) {
    const skin = passingMaterial(base, clock, keep);
    layers.push({ base, skin });
    return skin;
  }
  if (Array.isArray(shared)) {
    const used = new Set(mesh.geometry.groups.map((g) => g.materialIndex));
    mesh.material = shared.map((base, index) =>
      base && (!used.size || used.has(index)) ? wrap(base) : base,
    );
  } else mesh.material = wrap(shared);
  mesh.renderOrder = -2;
  // 冷色天光由海面向深层过渡。用宽阔的散射亮区衬出背棘，不沿镜头铺重复条纹。
  const water = keep(
    new THREE.ShaderMaterial({
      uniforms: { uStrength: strength },
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vRay;
    void main(){vRay=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float uStrength;
    varying vec3 vRay;
    void main(){
      vec3 d=normalize(vRay);
      float rise=smoothstep(-.45,.58,d.y);
      float glow=pow(max(0.,dot(d,normalize(vec3(.26,.48,-.83)))),5.);
      vec3 tint=mix(vec3(.001,.011,.018),vec3(.008,.126,.142),rise);
      gl_FragColor=vec4(tint*.6+vec3(.009,.076,.086)*glow,uStrength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 32, 16)), water);
  sky.renderOrder = -12;
  sky.visible = false;
  root.add(sky);
  return {
    update(elapsed, camera, reduced, ink = 0) {
      for (let i = 0; i < layers.length; i++) {
        const { base, skin } = layers[i];
        if (
          skin.map !== base.map ||
          skin.roughnessMap !== base.roughnessMap ||
          skin.vertexColors !== base.vertexColors
        ) {
          skin.map = base.map;
          skin.roughnessMap = base.roughnessMap;
          skin.vertexColors = base.vertexColors;
          skin.needsUpdate = true;
        }
        skin.emissiveIntensity = base.emissiveIntensity;
        skin.opacity = base.opacity * pass.state.visibility;
      }
      clock.value = reduced ? 0 : elapsed;
      strength.value =
        sampleBermudaWreckAtmosphere(camera, sample).weight *
        (1 - THREE.MathUtils.smoothstep(ink, 0, 0.2));
      sky.visible = strength.value > 0.001;
      if (sky.visible) {
        sky.position.copy(camera);
        sky.scale.setScalar(Math.min(320, -camera.y * 0.9));
      }
    },
    dispose() {
      mesh.material = shared;
      mesh.renderOrder = order;
      sky.removeFromParent();
    },
  };
}
