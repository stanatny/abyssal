import { message } from "./i18n.js";

/** 撤离与封洞的即时目标优先于普通成长、领主或观察提示。 */
export function prioritizeTitanEscapeHint(
  state,
  ordinaryHint,
  hazardAdvice = null,
) {
  if (state?.entombed) return "熔岩与落石淹没洞穴 · 未能及时逃离";
  if (state?.relicHeld && !state.secured) {
    if (state.escaped)
      return message`已逃出 · 洞口封闭中 ${Math.ceil(state.sealingRemaining)}秒`;
    const fallback =
      state.escapeRemaining <= 12
        ? "熔岩即将封洞，立即游出北洞口"
        : "巨兽正在苏醒，向洞口冲刺";
    return message`北洞口 · 剩 ${Math.ceil(state.escapeRemaining)}秒 · ${hazardAdvice || fallback}`;
  }
  if (state?.sleeping && hazardAdvice) return hazardAdvice;
  return ordinaryHint;
}
