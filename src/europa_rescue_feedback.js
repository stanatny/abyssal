import * as THREE from "three";
import { castIndexedSegment } from "./static_collider_grid.js";

const RANGE = 36;
const SPREAD = 0.14;

/** 中心与四个锥边采样均检查建筑和海床；有限采样不是逐像素阴影。 */
export function clipEuropaRescueBeam(
  origin,
  quaternion,
  { colliders = [], heightAt, range = RANGE } = {},
) {
  let distance = range;
  const end = new THREE.Vector3(),
    sample = new THREE.Vector3();
  for (const [x, y] of [
    [0, 0],
    [-SPREAD, 0],
    [SPREAD, 0],
    [0, -SPREAD],
    [0, SPREAD],
  ]) {
    const direction = new THREE.Vector3(x, y, -1)
      .normalize()
      .applyQuaternion(quaternion);
    end.copy(origin).addScaledVector(direction, range);
    const hit = castIndexedSegment(origin, end, { staticColliders: colliders });
    let limit = hit ? range * hit.time : range;
    if (heightAt) {
      let previous = 0;
      for (let i = 0; i <= 8; i++) {
        const t = (limit * i) / 8;
        sample.copy(origin).addScaledVector(direction, t);
        if (sample.y <= heightAt(sample.x, sample.z) + 0.08) {
          let lo = previous,
            hi = t;
          for (let j = 0; j < 6; j++) {
            const mid = (lo + hi) / 2;
            sample.copy(origin).addScaledVector(direction, mid);
            if (sample.y <= heightAt(sample.x, sample.z) + 0.08) hi = mid;
            else lo = mid;
          }
          limit = hi;
          break;
        }
        previous = t;
      }
    }
    distance = Math.min(distance, limit / Math.sqrt(1 + x * x + y * y));
  }
  return Math.max(0, distance - 0.12);
}

/** 光束和排水是非实体的独立场景节点；固定池不参与营救碰撞或食物规则。 */
export function createEuropaRescueFeedback({
  parent,
  capsuleGroup,
  headlamps,
  colliders,
  heightAt,
}) {
  const root = new THREE.Group();
  root.name = "europa_capsule_transport_effects";
  root.userData.visualOnly = true;
  parent.add(root);
  // 效果节点仍使用世界米；只缩放发射口与尾流尺寸，不把有限探照灯距离放大。
  const size = capsuleGroup.scale.x,
    lampAnchors = headlamps.map((point) => point.clone().multiplyScalar(size));
  const resources = [];
  const keep = (v) => (resources.push(v), v);
  const beamMaterial = keep(
    new THREE.ShaderMaterial({
      name: "capsule_finite_headlight_scatter",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { strength: { value: 0 } },
      vertexShader:
        "varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader:
        "varying vec2 vUv; uniform float strength; void main(){float fade=pow(clamp(1.0-vUv.y,0.0,1.0),1.4);gl_FragColor=vec4(0.63,0.86,1.0,strength*(0.12+0.88*fade));}",
    }),
  );
  const beamGeometry = keep(new THREE.CylinderGeometry(1, 0, 1, 16, 1, true));
  beamGeometry.rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  const beams = lampAnchors.map((point, i) => {
    const mesh = new THREE.Mesh(beamGeometry, beamMaterial);
    mesh.name = `capsule_forward_searchlight_beam_${i + 1}`;
    mesh.position.copy(point);
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });
  // 始终保持一个无阴影方向光槽，停船只改强度，不在攻击/护送中增删着色器灯数。
  const lamp = new THREE.SpotLight(0xa7dcff, 0, RANGE, 0.18, 0.75, 2);
  lamp.name = "capsule_bounded_forward_surface_light";
  lamp.castShadow = false;
  root.add(lamp, lamp.target);
  const lampOrigin = lampAnchors[0]
    .clone()
    .add(lampAnchors[1])
    .multiplyScalar(0.5);
  lamp.position.copy(lampOrigin);
  lamp.target.position.copy(lampOrigin).add(new THREE.Vector3(0, 0, -1));
  const jetMaterial = keep(
    new THREE.MeshBasicMaterial({
      name: "capsule_actual_drive_water",
      color: 0x8fdcff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  // 尾流沿实际排水方向柔和消散，不画成不透明的发光直杆。
  jetMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying float vWaterWake;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWaterWake=uv.y;",
      );
    shader.fragmentShader =
      "varying float vWaterWake;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "diffuseColor.a *= pow(1.0-clamp(vWaterWake,0.0,1.0),1.7);\n#include <opaque_fragment>",
      );
  };
  jetMaterial.customProgramCacheKey = () => "capsule_soft_water_wake_v1";
  const jetGeometry = keep(
    new THREE.CylinderGeometry(0.07, 0.21, 1, 10, 1, true),
  );
  jetGeometry.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const jets = [-1, 1].map((sign) => {
    const mesh = new THREE.Mesh(jetGeometry, jetMaterial);
    mesh.name = "capsule_resolved_motion_jet";
    mesh.position.set(sign * 1.34 * size, 0.43 * size, 2.56 * size);
    root.add(mesh);
    return mesh;
  });
  const points = new Float32Array(24 * 3);
  const bubblesGeometry = keep(new THREE.BufferGeometry());
  bubblesGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage),
  );
  // 固定小径向透明贴图将点精灵柔化成水泡；不逐帧创建纹理或材质。
  const spritePixels = new Uint8Array(16 * 16 * 4);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const r = Math.hypot((x + 0.5 - 8) / 8, (y + 0.5 - 8) / 8);
      const i = (y * 16 + x) * 4;
      spritePixels.set(
        [255, 255, 255, Math.round(Math.max(0, 1 - r) ** 1.4 * 255)],
        i,
      );
    }
  const bubbleSprite = keep(
    new THREE.DataTexture(spritePixels, 16, 16, THREE.RGBAFormat),
  );
  bubbleSprite.name = "capsule_private_radial_water_sprite";
  bubbleSprite.needsUpdate = true;
  const bubbleMaterial = keep(
    new THREE.PointsMaterial({
      name: "capsule_fixed_water_wake",
      map: bubbleSprite,
      color: 0xc7eeff,
      size: 0.11 * size,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const bubbles = new THREE.Points(bubblesGeometry, bubbleMaterial);
  bubbles.name = "capsule_fixed_24_bubble_wake";
  bubbles.frustumCulled = false;
  root.add(bubbles);
  let clock = 0,
    speed = 0,
    thrust = 0,
    disposed = false,
    phase = "idle",
    mode = "off";
  const lengths = [0, 0],
    origin = new THREE.Vector3();
  const update = (
    state,
    {
      dt = 0,
      motion = { speed: 0, thrust: 0 },
      active = true,
      reducedMotion = false,
    } = {},
  ) => {
    if (disposed) return;
    root.position.copy(capsuleGroup.position);
    root.quaternion.copy(capsuleGroup.quaternion);
    phase = state.phase;
    // 暂停的零步长重绘保留已显示的灯束/尾流，不再次读取旧位移，也不推进动画。
    const terminal = ["rescued", "failed"].includes(phase);
    if (!(dt > 0) && !terminal) return;
    const escort = phase === "escort" && active;
    speed = escort ? motion.speed : 0;
    thrust = escort ? motion.thrust : 0;
    const powered = phase === "boarding" || escort;
    mode = powered
      ? thrust > 0
        ? "driving"
        : "holding"
      : phase === "rescued"
        ? "delivered"
        : "off";
    clock += dt > 0 && active ? dt : 0;
    for (let i = 0; i < 2; i++) {
      origin
        .copy(lampAnchors[i])
        .applyQuaternion(root.quaternion)
        .add(root.position);
      lengths[i] = powered
        ? clipEuropaRescueBeam(origin, root.quaternion, { colliders, heightAt })
        : 0;
      beams[i].scale.set(lengths[i] * SPREAD, lengths[i] * SPREAD, lengths[i]);
      beams[i].visible = powered && lengths[i] > 0.18;
    }
    beamMaterial.uniforms.strength.value = powered ? 0.11 : 0;
    lamp.distance = Math.max(0.1, Math.min(...lengths));
    lamp.intensity = powered && lamp.distance > 0.3 ? 2200 : 0;
    jets.forEach((mesh) => {
      mesh.visible = thrust > 0;
      mesh.scale.set(
        (0.65 + thrust * 0.35) * size,
        (0.65 + thrust * 0.35) * size,
        (0.25 + thrust * 2.2) * size,
      );
    });
    jetMaterial.opacity = thrust * 0.38;
    bubbles.visible = thrust > 0 && !reducedMotion;
    bubbleMaterial.opacity = thrust * 0.6;
    if (bubbles.visible) {
      for (let i = 0; i < 24; i++) {
        const age = (clock * 1.7 + i / 24) % 1,
          sign = i % 2 ? 1 : -1;
        points[i * 3] =
          (sign * 1.34 + Math.sin(i * 2.4 + age * 4) * age * 0.25) * size;
        points[i * 3 + 1] =
          (0.43 + age * age * 0.5 + Math.cos(i * 1.7) * age * 0.15) * size;
        points[i * 3 + 2] = (2.65 + age * (1 + thrust * 4)) * size;
      }
      bubblesGeometry.attributes.position.needsUpdate = true;
    }
    root.userData.motion = {
      speed,
      thrust,
      clock,
      phase,
      mode,
      beamLengths: [...lengths],
      lightIntensity: lamp.intensity,
      bubbleCount: bubbles.visible ? 24 : 0,
    };
  };
  const reset = () => {
    clock = speed = thrust = 0;
    mode = "off";
    phase = "idle";
    beams.forEach((v) => (v.visible = false));
    jets.forEach((v) => (v.visible = false));
    bubbles.visible = false;
    lamp.intensity = 0;
    lengths.fill(0);
    root.userData.motion = {
      speed,
      thrust,
      clock,
      phase,
      mode,
      beamLengths: [0, 0],
      lightIntensity: 0,
      bubbleCount: 0,
    };
  };
  reset();
  return {
    root,
    lamp,
    beams,
    jets,
    bubbles,
    update,
    reset,
    snapshot: () => ({
      ...root.userData.motion,
      beamLengths: [...root.userData.motion.beamLengths],
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      lamp.dispose();
      resources.forEach((v) => v.dispose());
      root.removeFromParent();
    },
  };
}
