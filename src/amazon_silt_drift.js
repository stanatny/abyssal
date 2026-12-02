import * as THREE from "three";
import { amazonChannels, amazonSeabedHeight } from "./amazon_config.js";

// 两岸各选一段水下冲刷坡。沙团离开岸脚后逐渐消散，内弯和上层保持通行。
export function createAmazonSiltDrift(root, resources, random = Math.random) {
  const count = 90;
  const offsets = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const r = Math.sqrt(1 - (2 * u - 1) ** 2);
    const distance = 0.3 + 0.7 * ((i * 0.61803) % 1);
    offsets[i * 3] = distance * r * Math.cos(i * 2.4) * 22;
    offsets[i * 3 + 1] = distance * (2 * u - 1) * 13;
    offsets[i * 3 + 2] = distance * r * Math.sin(i * 2.4) * 34;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(offsets, 3));
  geometry.computeBoundingSphere();
  const material = new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    vertexShader: `void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(2400./max(4.,-v.z),3.,68.);}`,
    fragmentShader: `uniform float strength;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.12,1.,d))*strength*.13;if(a<.004)discard;gl_FragColor=vec4(.32,.24,.14,a);
      #include <colorspace_fragment>
    }`,
    transparent: true,
    depthWrite: false,
  });
  resources.add(geometry);
  resources.add(material);
  const cloud = new THREE.Points(geometry, material);
  cloud.name = "amazon_bend_silt_drift";
  root.add(cloud);
  let sites, active, age, strength, cooldown;
  const event = {
    reset() {
      sites = [-1, 1].map((side) => {
        const z =
          side < 0
            ? random() < 0.5
              ? -850
              : -1120
            : random() < 0.5
              ? -1120
              : -1420;
        const bank = amazonChannels(z).find((c) => c.side === side);
        const x = bank.center + side * bank.halfWidth * 0.91;
        return {
          side,
          anchor: new THREE.Vector3(x, amazonSeabedHeight(x, z) + 10, z),
        };
      });
      active = null;
      age = 0;
      strength = 0;
      cooldown = 0;
      cloud.visible = false;
    },
    step(dt, player, reducedMotion = false) {
      if (!(dt > 0)) return false;
      cooldown = Math.max(0, cooldown - dt);
      let began = false;
      if (!active && !cooldown) {
        active = sites.find(
          (site) => site.anchor.distanceToSquared(player) < 74 ** 2,
        );
        if (active) {
          age = 0;
          began = true;
        }
      }
      if (!active) return false;
      age += dt;
      if (age >= 16) {
        active = null;
        cooldown = 32 + random() * 20;
        strength = 0;
        cloud.visible = false;
        return false;
      }
      const t = age / 16;
      strength = Math.min(1, age / 3, (16 - age) / 4);
      cloud.position.copy(active.anchor);
      cloud.position.x -= active.side * 22 * t;
      cloud.position.y += 7 * t;
      cloud.position.z += 28 * t;
      cloud.scale.setScalar(0.55 + 0.75 * t);
      material.uniforms.strength.value = strength;
      cloud.visible =
        !reducedMotion && cloud.position.distanceToSquared(player) < 145 ** 2;
      return began;
    },
    densityAt(p) {
      if (!active) return 0;
      const x = (p.x - cloud.position.x) / 42,
        y = (p.y - cloud.position.y) / 21,
        z = (p.z - cloud.position.z) / 55;
      return strength * Math.max(0, 1 - x * x - y * y - z * z);
    },
    get sites() {
      return sites;
    },
  };
  event.reset();
  return event;
}
