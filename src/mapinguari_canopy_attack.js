import * as THREE from "three";
import { createMaterialPreparation } from "./material_loading.js";
import {
  BANK_ECHO_TIME,
  POD_IMPACT,
  podBloomRadius,
  floodPodPosition,
  floodRoarRule,
} from "./mapinguari_attack_rules.js";
const pose = new THREE.Vector3();
/** 抛物线果实使用洪林已有的 HF 果簇美术；爆点和扩展波壳与受击规则共用锁定点和时钟。 */
export function createFloodAttackFx(fx) {
  const target = new THREE.Group();
  target.name = "mapinguari_pod_impact_marker";
  const material = new THREE.MeshBasicMaterial({
    color: 0xffb658,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const geometry = new THREE.TorusGeometry(1, 0.03, 5, 60);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(geometry, material);
    ring.rotation.set(
      i === 0 ? Math.PI / 2 : i === 1 ? 0 : 0.53,
      i === 2 ? Math.PI / 2 : 0,
      0,
    );
    target.add(ring);
    rings.push(ring);
  }
  const fruitMat = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    visible: false,
  });
  const fruit = new THREE.Sprite(fruitMat);
  fruit.name = "mapinguari_canopy_fruit_hf";
  const prepare = createMaterialPreparation(
    [
      {
        name: "pod",
        url: new URL(
          "./assets/textures/amazon_flood_fruit_hf.webp",
          import.meta.url,
        ),
        colorSpace: THREE.SRGBColorSpace,
        apply(texture) {
          texture.repeat.y = -1;
          texture.offset.y = 1;
          fruitMat.map = texture;
          fruitMat.needsUpdate = true;
          fruitMat.visible = true;
        },
      },
    ],
    () => {},
  );
  void prepare();
  const corona = new THREE.Mesh(geometry, material);
  corona.name = "mapinguari_pod_pressure";
  fruit.add(corona);
  fx.group.add(target, fruit);
  return { target, fruit, material, rings, prepare };
}

export function updateFloodAttackFx(fx, entry, windup, phaseT) {
  const { state } = entry,
    rule = floodRoarRule(state),
    { target, fruit, material, rings } = fx.floodAttack;
  const branch = state.habitat === "branch",
    bank = state.habitat === "bank";
  target.visible = branch;
  fruit.visible = branch && !windup && state.timer < POD_IMPACT.flight;
  const tint = bank ? 0xffb459 : 0x8cf1dd;
  fx.warning.visible = windup && !branch;
  // 锥体网格原先按水中的扇幅建立。沿岸收窄，预警底、顶半径与岸上判定同比例缩放。
  const width = rule.spread / state.species.roar.spread;
  fx.warning.scale.set(width, width, 1);
  fx.warning.material.color.setHex(tint);
  fx.warning.material.opacity = 0.042 + phaseT * 0.06;
  fx.rims.forEach((rim, i) => {
    const echo = bank && i === 1,
      trail = bank ? i === 2 : i > 0;
    const clock = state.timer - (echo ? BANK_ECHO_TIME : 0);
    const front = windup
      ? (rule.range * (i + 1)) / 3
      : rule.speed * clock - (trail ? i * 2.8 : 0);
    rim.visible = !branch && front >= 0 && front <= rule.range;
    rim.position.z = Math.max(0, front);
    rim.scale.setScalar(rule.baseRadius + Math.max(0, front) * rule.spread);
    rim.material.color.setHex(bank && i === 1 ? 0xffdd7f : tint);
    rim.material.opacity = windup ? 0.18 + phaseT * 0.22 : trail ? 0.28 : 0.93;
  });
  if (!branch) return;
  if (entry.canopyPodBlocked && !windup) {
    target.visible = fruit.visible = false;
    return;
  }
  target.position.copy(entry.lockTarget);
  fx.group.worldToLocal(target.position);
  target.quaternion.copy(fx.group.quaternion).invert();
  const radius = podBloomRadius(state.timer);
  const flight = THREE.MathUtils.clamp(state.timer / POD_IMPACT.flight, 0, 1);
  target.visible = windup || state.timer < POD_IMPACT.flight || radius >= 0;
  const incoming = windup || state.timer < POD_IMPACT.flight;
  material.opacity = incoming ? 0.36 + 0.22 * (windup ? phaseT : flight) : 0.85;
  const size = incoming ? POD_IMPACT.radius : Math.max(0.4, radius);
  target.scale.setScalar(size);
  rings[0].visible = true;
  rings[1].visible = !incoming;
  rings[2].visible = !incoming;
  if (fruit.visible) {
    floodPodPosition(entry, state.timer, pose);
    fx.group.worldToLocal(pose);
    fruit.position.copy(pose);
    fruit.scale.setScalar(8);
  }
}
