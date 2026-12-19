import * as THREE from "three";
import { CALDERA_SWIMMER } from "./bermuda_caldera_swimmer.js";
export function createWreckSwim(model) {
  const rig = model.userData.hfRig;
  if (rig?.kind !== CALDERA_SWIMMER) return null;
  const { bones, chains } = rig;
  const tail = chains.find((c) => c.type === "tail");
  const pairs = chains.filter((c) => c.type === "fin");
  function pose(time, turn = 0) {
    // 前段划水、后段滑行略长；相位只依赖本次事件的时钟，暂停和复位不受帧率影响。
    const beat = time * 1.52 + 0.19 * Math.sin(time * 0.68);
    const stroke = time * 1.36 + 0.23 * Math.sin(time * 1.36 - 0.7);
    const bank = THREE.MathUtils.clamp(turn, -1, 1);
    bones[0].rotation.set(
      0.008 * Math.sin(stroke - 0.3),
      -0.023 * Math.sin(beat + 0.43),
      0.025 * Math.sin(beat - 0.9) + bank * 0.021,
    );
    // 各节相对母骨转动，侧向摆动从腰传至尾柄，尾扇保持整体。
    for (let i = 0; i < tail.ids.length; i++) {
      const phase = beat - i * 0.89;
      const swing = i === 0 ? 0.081 : i === 5 ? 0.047 : 0.096 + i * 0.021;
      bones[tail.ids[i]].rotation.set(
        0.012 * Math.sin(phase - 0.9),
        swing * Math.sin(phase) - bank * 0.021,
        0.013 * Math.sin(phase + 0.5),
      );
    }
    for (const chain of pairs) {
      const { side, ids } = chain;
      // The inner flipper starts the stroke. The web rolls after it and unfolds on recovery.
      const phase = stroke + side * 0.09;
      for (let i = 0; i < ids.length; i++) {
        const a = phase - i * 0.74;
        bones[ids[i]].rotation.set(
          -0.053 * Math.cos(a - 0.32),
          side * (0.049 * Math.sin(a + 0.31) + 0.009),
          side * ((0.138 - i * 0.012) * Math.cos(a) + 0.035) + bank * 0.015,
        );
      }
    }
  }
  return { pose };
}
