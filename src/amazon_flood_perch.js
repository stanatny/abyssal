import { amazonSeabedHeight, AMAZON_WORLD } from "./amazon_config.js";

// 河面、干岸和大木棉共用战区坐标；后两个点按脚底而非模型中心计高。
export const AMAZON_FLOOD_PERCH = Object.freeze({
  swim: Object.freeze([432, AMAZON_WORLD.surfaceY, -495]),
  bank: Object.freeze([508, amazonSeabedHeight(508, -495), -495]),
  branch: Object.freeze([481, 45.35, -525]),
  branchYaw: Math.PI / 2,
});
