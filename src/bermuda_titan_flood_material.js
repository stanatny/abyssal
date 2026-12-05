import * as THREE from "three";

// The lava deposit and the flood use the same HF colour / roughness-height-heat pair.
// Bind by reference so either order of asynchronous texture preparation is supported.
export function createTitanFloodMaterial(source) {
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    colorAtlas: { value: null },
    surfaceAtlas: { value: null },
    haveMaps: { value: 0 },
    cellWidth: { value: 1 },
    clock: source.userData.lavaUniforms.uLavaClock,
    motion: source.userData.lavaUniforms.uLavaMotion,
  };
  const material = new THREE.ShaderMaterial({
    name: "bermuda_flood_hf_basalt",
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 aFluid; // simulation wetness, depth above bed, room below the overhang
      attribute vec2 aCell;
      attribute vec4 aBanks; // west/east/south/north open boundaries of the connected cell
      varying vec3 vWorld;
      varying vec3 vFluid;
      varying vec2 vCell;
      varying vec4 vBanks;
      void main() {
        vWorld = (modelMatrix * vec4(position,1.)).xyz;
        vFluid = aFluid; vCell = aCell; vBanks = aBanks;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D colorAtlas, surfaceAtlas;
      uniform float clock, motion, haveMaps, cellWidth;
      varying vec3 vWorld;
      varying vec3 vFluid;
      varying vec2 vCell;
      varying vec4 vBanks;
      vec2 hash2(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        p3 += dot(p3,p3.yzx+33.33);
        return fract((p3.xx+p3.yz)*p3.zy);
      }
      float noise2(vec2 p) {
        vec2 base=floor(p), f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash2(base).x,hash2(base+vec2(1.,0.)).x,f.x),
                   mix(hash2(base+vec2(0.,1.)).x,hash2(base+1.).x,f.x),f.y);
      }
      void main() {
        // The same triangle interpolation and .12 boundary govern a swimming body's contact.
        if(vFluid.x<=.12 || vFluid.y<=0. || vFluid.z<=-.02) discard;
        vec3 p=vWorld-vec3(-200.,-610.,-1590.);
        vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 w=pow(abs(n),vec3(4.));
        w/=max(dot(w,vec3(1.)),.00001);
        float t=clock*motion;
        mat2 rotate=mat2(.840,-.543,.543,.840);
        vec2 drift=.018*vec2(sin(p.z*.086+t*.17),cos(p.x*.071-t*.13));
        vec2 xUV=rotate*(p.zy*.061)+vec2(.31,.13)+drift;
        vec2 yUV=rotate*(p.xz*.061)+vec2(.11,.57)+drift;
        vec2 zUV=rotate*(p.xy*.061)+vec2(.74,.39)+drift;
        vec3 rock=vec3(.20,.107,.055), geol=vec3(.37,.61,.52);
        if(haveMaps>.5){
          rock=texture2D(colorAtlas,xUV).rgb*w.x + texture2D(colorAtlas,yUV).rgb*w.y + texture2D(colorAtlas,zUV).rgb*w.z;
          geol=texture2D(surfaceAtlas,xUV).rgb*w.x + texture2D(surfaceAtlas,yUV).rgb*w.y + texture2D(surfaceAtlas,zUV).rgb*w.z;
        }
        // A flowing insulating skin buckles into folded ribbons. Domain warping keeps the
        // incandescent seams sinuous and branching, rather than a tessellation of polygons.
        vec2 surf=(p.xz+vec2(.39,-.56)*p.y)*.085;
        vec2 eddy=vec2(noise2(surf*.53+vec2(8.,2.)),noise2(surf*.58-vec2(5.,4.)))-.5;
        vec2 flow=rotate*surf + eddy*1.9 + (geol.rg-.5)*.43;
        flow+=.042*vec2(sin(t*.17),cos(t*.12));
        float meander=noise2(flow*1.14+vec2(.09*sin(t*.07),6.));
        float fine=noise2(flow*3.2+geol.rb*.5);
        float fold=abs(sin(4.8*flow.y+6.2*meander+2.4*sin(flow.x*1.2+flow.y*.53)+1.0*fine));
        float joint=1.-smoothstep(.05,.34+geol.b*.19,fold);
        float braid=1.-smoothstep(.018,.16,abs(sin(flow.y*9.8+5.3*meander+3.2*fine)));
        float pools=smoothstep(.47,.72,meander);
        float fissures=smoothstep(.41,.78,geol.b*.68+fine*.32);
        float ripple=.5+.5*sin(p.x*.44+p.z*.31+geol.r*5.+t*.16);
        vec4 edges=mix(vec4(25.),cellWidth*vec4(vCell.x,1.-vCell.x,vCell.y,1.-vCell.y),vBanks);
        vec2 side=vec2(min(edges.x,edges.y),min(edges.z,edges.w));
        float margin=noise2(p.xz*.31+vec2(.2,4.));
        float cornerRadius=2.+1.8*margin;
        vec2 corner=max(vec2(cornerRadius)-side,0.);
        float bank=min(min(side.x,side.y),cornerRadius-length(corner));
        float waterline=min(bank,min((vFluid.x-.12)*11.,vFluid.y*2.));
        float shore=smoothstep(.0,1.55+1.15*margin,waterline);
        float ceiling=smoothstep(-.02,1.6,vFluid.z);
        float slope=smoothstep(.17,.81,abs(n.y));
        float heat=clamp(.15 + joint*(.28+.30*pools) + braid*.13
                   + fissures*(.19+.25*pools) + pools*.18,0.,1.);
        heat*=mix(.35,1.,shore)*mix(.45,1.,ceiling)*mix(.45,1.,slope);
        float stone=clamp(geol.r*.64+dot(rock,vec3(.27,.54,.19))*.56,0.,1.);
        vec3 basalt=mix(vec3(.018,.022,.023),vec3(.104,.082,.064),stone);
        vec3 warm=mix(vec3(.135,.021,.008),vec3(1.02,.134,.009),smoothstep(.34,.78,heat));
        vec3 molten=mix(warm,vec3(1.36,.39,.056),smoothstep(.76,.97,heat));
        vec3 rgb=mix(basalt,molten,smoothstep(.14,.69,heat));
        rgb+=vec3(.014,.009,.006)*ripple*geol.g;
        // Around a barrier the last metre is darker, translucent wet crust. The
        // visual remains strictly inside the connected cell on the simulation side.
        float alpha=smoothstep(-.012,.68+margin*.72,waterline)*ceiling;
        if(alpha<.035) discard;
        gl_FragColor=vec4(rgb,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  return {
    material,
    sync() {
      uniforms.colorAtlas.value = source.map;
      uniforms.surfaceAtlas.value =
        source.userData.lavaUniforms.uLavaSurface.value;
      uniforms.haveMaps.value =
        uniforms.colorAtlas.value && uniforms.surfaceAtlas.value ? 1 : 0;
    },
  };
}
