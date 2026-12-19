import * as THREE from "three";

// 两次受力传到海床：先是前足撑起，再是咆哮时从颏下推开的水和泥沙。
// 落爪时只借用池的前段。取宝后换成完整的苏醒喷涌，两种布置只各采样一次。
export function createTitanWakeSurge(parent, heightAt) {
  const count = 264;
  const base = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.attributes.position = base.attributes.position;
  geometry.attributes.uv = base.attributes.uv;
  geometry.instanceCount = count;
  const from = new Float32Array(count * 3);
  const to = new Float32Array(count * 3);
  const traits = new Float32Array(count * 4);
  for (const [key, data, size] of [
    ["fromBed", from, 3],
    ["toBed", to, 3],
    ["traits", traits, 4],
  ])
    geometry.setAttribute(key, new THREE.InstancedBufferAttribute(data, size));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 },
      uMotion: { value: 1 },
    },
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec3 fromBed; attribute vec3 toBed; attribute vec4 traits;
      uniform float uTime; uniform float uMotion;
      varying vec2 vUv; varying vec4 vBits;
      void main() {
        float kind=traits.x, roll=traits.y;
        float t=clamp((uTime-traits.z)/traits.w,0.,1.);
        float travel=1.-pow(1.-t,2.);
        vec3 pos=mix(fromBed,toBed,travel);
        float radius, height;
        if(kind<.5){
          height=.6+t*(2.+roll*3.); radius=(2.+5.*travel)*(.6+.8*roll);
        } else if(kind<1.5){
          height=.24+abs(sin(t*6.28))*pow(1.-t,1.6)*(1.5+3.*roll);
          radius=.27+roll*.5;
        } else {
          height=.5+pow(t,1.35)*(7.+roll*9.); radius=(.16+.25*roll)*(1.+.5*t);
        }
        pos.y+=height;
        vec4 mvPosition=modelViewMatrix*vec4(pos,1.);
        float angle=roll*6.28+(kind>.5&&kind<1.5?travel*7.:t*.45);
        vec2 corner=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*position.xy;
        mvPosition.xy+=corner*radius*vec2(kind<.5?1.7:1.,1.);
        gl_Position=projectionMatrix*mvPosition;
        vUv=uv*2.-1.;
        vBits=vec4(kind,roll,t,smoothstep(0.,.12,t)*(1.-smoothstep(.62,1.,t))*uMotion);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec2 vUv; varying vec4 vBits;
      void main(){
        float r=length(vUv), k=vBits.x, a;
        float coarse=sin(vUv.x*6.+vBits.y*41.+sin(vUv.y*5.))*sin(vUv.y*7.+vBits.z*2.);
        vec3 rgb;
        if(k<.5) {
          a=(1.-smoothstep(.18,.99,r+.10*coarse))*(.21+.06*coarse);
          rgb=mix(vec3(.085,.12,.14),vec3(.31,.34,.33),.48+.38*coarse);
        } else if(k<1.5) {
          float edge=max(abs(vUv.x)*.75+abs(vUv.y)*.72,max(-vUv.y,vUv.x*.84+vUv.y*.62));
          a=(1.-smoothstep(.57,.7,edge))*.9;
          rgb=mix(vec3(.034,.047,.054),vec3(.24,.27,.25),step(vUv.x+.32*vUv.y,.11));
        } else {
          a=smoothstep(.5,.82,r)*(1.-smoothstep(.82,1.,r))*.49;
          rgb=mix(vec3(.22,.36,.39),vec3(.76,.85,.80),smoothstep(.1,.97,vUv.y-vUv.x*.45));
        }
        gl_FragColor=vec4(rgb,a*vBits.w);
        if(gl_FragColor.a<.012) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "titan_waking_seabed_surge";
  mesh.frustumCulled = false;
  mesh.visible = false;
  parent.add(mesh);
  let placed = null,
    impact = -Infinity,
    previousGuard = 1;
  const siltCount = 42;
  function place(paw, mouth, settling) {
    const angle = Math.atan2(paw.z - mouth.z, paw.x - mouth.x);
    geometry.instanceCount = settling ? siltCount : count;
    for (let i = 0; i < geometry.instanceCount; i++) {
      const r = ((i + 1) * 0.754877666) % 1;
      const v = ((i + 1) * 0.569840291) % 1;
      const brace = settling || i % 3 === 0;
      const kind = settling
        ? i % 3
          ? 0
          : 1
        : i % 8 < 4
          ? 0
          : i % 8 < 6
            ? 1
            : 2;
      const anchor = brace ? paw : mouth;
      const dir =
        angle + (((i * 0.618033989) % 1) - 0.5) * (brace ? 6.28 : 3.9);
      const dx = Math.cos(dir),
        dz = Math.sin(dir);
      const radius = settling ? 8 + 3 * v : (brace ? 3 : 7) + 8 * v;
      const spread = settling
        ? 3 + 6 * r
        : kind === 2
          ? 3
          : (brace ? 12 : 21) * (0.4 + r);
      const x = anchor.x + dx * radius,
        z = anchor.z + dz * radius;
      const ex = x + dx * spread,
        ez = z + dz * spread;
      from.set([x, heightAt(x, z) + 0.12, z], i * 3);
      to.set([ex, heightAt(ex, ez) + 0.12, ez], i * 3);
      traits.set(
        settling
          ? [kind, r, v * 0.16, 0.58 + 0.72 * r]
          : [kind, r, (brace ? 0.42 : 1.45) + v * 0.65, 1.6 + 2.3 * r],
        i * 4,
      );
    }
    for (const name of ["fromBed", "toBed", "traits"])
      geometry.attributes[name].needsUpdate = true;
    placed = settling ? "silt" : "wake";
  }
  return {
    update(state, near, reducedMotion, paw, mouth) {
      if (
        near &&
        !reducedMotion &&
        state.barrierOpen &&
        state.guardClosing &&
        state.guardAmount >= 0.93 &&
        previousGuard < 0.93
      )
        impact = state.clock;
      previousGuard = state.guardAmount;
      const age = state.clock - impact;
      if (
        near &&
        !reducedMotion &&
        state.sleeping &&
        !state.relicHeld &&
        age >= 0 &&
        age < 1.46
      ) {
        if (placed !== "silt") place(paw, mouth, true);
        material.uniforms.uTime.value = age;
        material.uniforms.uMotion.value = 0.6;
        mesh.visible = true;
        return;
      }
      mesh.visible = !!(
        near &&
        state.relicHeld &&
        !state.entombed &&
        !state.secured &&
        state.wakeElapsed >= 0.42 &&
        state.wakeElapsed <= 6.05
      );
      if (!mesh.visible) return;
      if (placed !== "wake") place(paw, mouth, false);
      material.uniforms.uTime.value = state.wakeElapsed;
      material.uniforms.uMotion.value = reducedMotion ? 0.45 : 1;
    },
    reset() {
      placed = null;
      impact = -Infinity;
      previousGuard = 1;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
