import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const UP = new THREE.Vector3(0, 1, 0);

/** 合并为一次绘制，中心呈白金色，末梢渐细、偏青蓝。局部 +Y 始终指向弹道前方。 */
export function thunderGeometry(charging = false) {
  const pieces = [];
  const add = (path, width, tipWidth, tint) => {
    const color = new THREE.Color(tint);
    for (let i = 1; i < path.length; i++) {
      const a = new THREE.Vector3(...path[i - 1]),
        b = new THREE.Vector3(...path[i]);
      const delta = b.clone().sub(a),
        length = delta.length();
      const radius = (n) =>
        THREE.MathUtils.lerp(width, tipWidth, n / (path.length - 1));
      const tube = new THREE.CylinderGeometry(
        radius(i),
        radius(i - 1),
        length,
        5,
        1,
        true,
      );
      tube.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize()),
      );
      const mid = a.lerp(b, 0.5);
      tube.translate(mid.x, mid.y, mid.z);
      const colors = [];
      for (let v = 0; v < tube.attributes.position.count; v++)
        colors.push(color.r, color.g, color.b);
      tube.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      pieces.push(tube);
    }
  };
  if (charging) {
    add(
      [
        [0, 0, 0],
        [0.1, 0.26, 0.04],
        [-0.08, 0.43, -0.03],
        [0.06, 0.68, 0.08],
        [0, 1, 0],
      ],
      0.046,
      0.032,
      0xb3ffff,
    );
    add(
      [
        [-0.08, 0.43, -0.03],
        [-0.25, 0.53, 0.1],
        [-0.3, 0.7, 0.02],
      ],
      0.034,
      0.008,
      0x37baff,
    );
  } else {
    add(
      [
        [0, 3.8, 0],
        [0.45, 1.7, 0.2],
        [-0.6, -0.1, 0],
        [0.6, -1.9, -0.4],
        [-0.65, -3.7, 0.2],
        [0.25, -5.6, 0],
      ],
      0.34,
      0.1,
      0xfff4b0,
    );
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5 + 0.23,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const arm = (r, y, k = 0) => [r * c - k * s, y, r * s + k * c];
      const root = i % 2 ? [0.45, 1.7, 0.2] : [-0.6, -0.1, 0];
      add(
        [
          root,
          arm(1.3, 0.1),
          arm(1.05, -0.65, 0.25),
          arm(2.55, -1.85),
          arm(3.15, -3.1, 0.35),
        ],
        0.18,
        0.025,
        0x74eaff,
      );
      add(
        [arm(1.05, -0.65, 0.25), arm(1.9, -1.5, 0.9), arm(2.1, -2.7, 1.25)],
        0.105,
        0.022,
        0x3caaff,
      );
    }
  }
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged;
}

export function thunderMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
}

/** 六条活体须端同时向三个发射器汇聚；锁定后变金白，逐发熄灭。 */
export function createBarbelCharge(group) {
  const geometry = thunderGeometry(true),
    material = thunderMaterial();
  const links = Array.from({ length: 6 }, (_, i) => {
    const arc = new THREE.Mesh(geometry, material);
    arc.name = "thunderbarbel_charge_filament_" + i;
    group.add(arc);
    return arc;
  });
  return { links, tip: new THREE.Vector3(), direction: new THREE.Vector3() };
}

export function updateBarbelCharge(
  fx,
  entry,
  phaseT,
  windup,
  time,
  reducedMotion,
) {
  const { links, tip, direction } = fx.barbelCharge;
  const { barbelTips, mouthAnchors } = entry.mesh.userData;
  if (!barbelTips) return;
  const locked =
    !windup ||
    entry.state.phaseDuration - entry.state.timer <=
      entry.state.species.lockWindow;
  for (let i = 0; i < links.length; i++) {
    const link = links[i],
      emitter = i % 3,
      orb = fx.warnOrbs[emitter];
    link.visible = windup || emitter >= entry.volleyShots;
    if (!link.visible) continue;
    barbelTips[i].getWorldPosition(tip);
    fx.group.worldToLocal(tip);
    mouthAnchors[emitter].getWorldPosition(direction);
    fx.group.worldToLocal(direction).sub(tip);
    const length = direction.length();
    link.position.copy(tip);
    link.quaternion.setFromUnitVectors(UP, direction.normalize());
    const twist = reducedMotion ? 0 : Math.sin(4 * time + i) * 0.55;
    link.rotateY(twist + i * 1.85);
    link.scale.set(
      length * (0.4 + phaseT * 0.52),
      length,
      length * (0.4 + phaseT * 0.52),
    );
    orb.material.color.setHex(locked ? 0xffe89a : 0x50e9fb);
    orb.material.opacity = locked ? 0.88 : 0.42 + phaseT * 0.32;
    orb.scale.setScalar(locked ? 5.8 : 1.65 + phaseT * 3.7);
  }
}
