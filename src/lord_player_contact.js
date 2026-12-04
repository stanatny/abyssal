import { Vector3 } from "three";

export const LORD_PLAYER_CONTACT = Object.freeze({
  forwardOffset: 0.38,
  // 真实外套膜前帽的三维测量需要至少0.413106；只校准乌贼，不改半径或后方口腕。
  squidForwardOffset: 0.414,
  radiusFraction: 0.09,
  minimumRadius: 0.4,
});

/** 领主近战使用当前可见姿态的前端，普通猎物吞咽锚点不参与此判定。 */
export function lordPlayerContactPoint(
  player,
  position,
  attackForward,
  out = new Vector3(),
) {
  const fraction =
    player.characterId === "squid"
      ? LORD_PLAYER_CONTACT.squidForwardOffset
      : LORD_PLAYER_CONTACT.forwardOffset;
  return out
    .copy(position)
    .addScaledVector(attackForward, player.length * fraction);
}

/** 四角色保留原有接触小球宽度；锚点校准不扩大半径。 */
export function lordPlayerContactRadius(length) {
  return Math.max(
    LORD_PLAYER_CONTACT.minimumRadius,
    length * LORD_PLAYER_CONTACT.radiusFraction,
  );
}
