// 救生舱外观、完整碰撞体、泊位和推进锚点共用尺寸，不能只放大可见模型。
export const EUROPA_CAPSULE_SCALE = 1.5;
export const EUROPA_ESCORT_BODY = Object.freeze({ length: 12, radius: 3.6 });

// 航线速度低于角色巡航；显示距离沿用海域倍率，规则始终使用世界坐标。
export const EUROPA_EVACUATION_RULES = Object.freeze({
  speed: 8,
  meetingRadius: 75,
  escortRadius: 100,
  warningSeconds: 3,
  repelSeconds: 6,
  hunterReach: 700,
  maxCharges: 3,
});
