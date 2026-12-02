import * as THREE from "three";

// 预警叶片共用一份折面和一个实例批次，在腹口之前沿螺旋吸入。
export function createMapinguariLeaves(
  name = "mapinguari_belly_intake_leaves",
) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0, 1.45, 0, -0.53, 0.15, 0, 0, 0.05, 0.23, 0.48, -0.25, 0, 0, -1.35,
        0.08,
      ],
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 2, 3, 0, 1, 4, 2, 2, 4, 3]);
  const leaves = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    20,
  );
  leaves.name = name;
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 22), 39);
  const color = new THREE.Color();
  const palette = [0xeb9e4e, 0xaeb255, 0xaf6237, 0xe6c873];
  for (let i = 0; i < leaves.count; i++)
    leaves.setColorAt(i, color.setHex(palette[i % palette.length]));
  return leaves;
}
const leaf = new THREE.Object3D();

export function updateMapinguariLeaves(
  leaves,
  phase,
  time,
  reducedMotion = false,
) {
  leaves.count = reducedMotion ? 6 : leaves.instanceMatrix.count;
  if (reducedMotion) time *= 0.4;
  for (let i = 0; i < leaves.count; i++) {
    const depth = 1 - ((i / leaves.count + time * (0.44 + 0.18 * phase)) % 1),
      angle = i * 2.39996 + depth * 2.4 + time * 0.75,
      radius = 1 + depth * (13 + (i % 4) * 2);
    leaf.position.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      depth * 43,
    );
    leaf.rotation.set(angle + 1.2, time * 2.3 + i, angle * 0.8);
    leaf.scale.setScalar(0.3 + Math.sin(depth * Math.PI) * 1.35);
    leaf.updateMatrix();
    leaves.setMatrixAt(i, leaf.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
}
