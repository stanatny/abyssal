import { Group, Vector3 } from "three";

/** 图鉴共用巢穴模型与骨架；只有选中标本才加载巨兽几何和贴图。 */
export function createBermudaTitanGuideModel({ reducedMotion, onGeometry }) {
  const specimen = new Group();
  specimen.name = "guide_bermuda_caldera_titan";
  let actor,
    building,
    disposed = false;
  let age = 0,
    lastTime;
  const posture = {
    relicHeld: true,
    phase: "charging",
    wakeElapsed: 3,
    phaseDuration: 1,
    remaining: 0.3,
  };
  async function build() {
    const { createBermudaTitanColossus } = await import(
      "./bermuda_titan_colossus.js"
    );
    if (disposed) return;
    // 绑定骨架时保持单位变换，展台旋转不应写入逆绑定矩阵。
    const pivot = new Group();
    actor = createBermudaTitanColossus(pivot, { width: 1 });
    actor.setWakeState(posture);
    const bounds = actor.near.geometry.boundingBox;
    pivot.position.sub(bounds.getCenter(new Vector3()));
    specimen.add(pivot);
    const size = bounds.getSize(new Vector3());
    const radius = Math.hypot(size.x, size.z) / 2;
    // 保留转动时的完整尾尖；相机略俯视，垂直取景还要容纳背脊。
    specimen.userData.guideFit = {
      halfWidth: radius * 1.07,
      halfHeight: (size.y / 2 + radius / Math.sqrt(16.25)) * 1.13,
    };
    onGeometry(specimen);
  }
  async function prepare(options) {
    try {
      if (!actor) {
        building ??= build().finally(() => {
          building = undefined;
        });
        await building;
      }
      return !disposed && (await actor.prepare(options));
    } catch {
      return false;
    }
  }
  Object.defineProperty(prepare, "state", {
    get: () => actor?.prepare.state ?? "idle",
  });
  specimen.userData.prepareMaterials = prepare;
  specimen.userData.animate = (time) => {
    if (!actor || reducedMotion) return;
    if (lastTime !== undefined) age += Math.min(0.04, time - lastTime);
    lastTime = time;
    posture.remaining = 0.4 - 0.28 * Math.cos(age * 0.8);
    actor.setWakeState(posture);
  };
  specimen.userData.disposeLocalMotion = () => {
    disposed = true;
    actor?.dispose();
  };
  return specimen;
}
