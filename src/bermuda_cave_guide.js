import { BERMUDA_CAVE_SITES } from "./bermuda_cave_config.js";

const DETAILS = {
  kaiju_lair: {
    latin: "TITAN LAIR",
    effect: "沉眠巨兽 · 夺宝惊醒",
    habitat: "百慕大南部深海",
    text: "从泰坦尼克号向南，沿海床微光找到北洞口。巨兽打鼾时会朝你连吐火球。嘴边亮起时准备侧游，岩柱也能挡住火球。依次触碰波纹、骨纹、火纹三枚封印，等前爪卸重、轻翻掌，再游到爪下取走晶核。巨兽惊醒后，熔岩会从低处漫上山腰，沿途的落石越来越密。顺流向上冲刺，30秒内穿过北洞口。全身游出北洞口，安全带出晶核并击败四位领主即可获胜。",
  },
  luminous_grotto: {
    latin: "LUMINOUS GROTTO",
    effect: "微光群落 · 双向穿行",
    habitat: "百慕大西部深水坡",
    text: "岩壁上的微光和海绵群落标记通道，真实洞顶覆盖内部水域，两端保留开口。观察水层中的鱼群，在继续深潜前补给。",
  },
  fossil_passage: {
    latin: "FOSSIL PASSAGE",
    effect: "巨骨遗迹 · 深海穿行",
    habitat: "百慕大东南深海",
    text: "古老巨兽的残骸与岩层交错，形成深海中的骨廊。沿洞内水道从另一端游出，留意开阔水域中的大型捕猎者。",
  },
};

/** 洞穴沿用非生物资料卡，不把环境遗迹注册成新增领主。 */
export function bermudaCaveGuideEntries() {
  return BERMUDA_CAVE_SITES.map((site) => ({
    id: site.id,
    kind: site.id,
    name: site.name,
    ...DETAILS[site.theme],
    category: "hazard",
    role: "深海洞穴",
    symbol: "⌒",
    color: site.theme === "kaiju_lair" ? "#76c9dd" : "#a6c9a8",
    length: 0,
    size: "可进入的岩厅与通道",
    ability: DETAILS[site.theme].effect,
    regionIds: ["bermuda"],
    counter:
      site.id === "kaiju_lair"
        ? "取宝前先补食，记住北洞口的位置。等前爪卸重、轻翻掌时取核。听到吸气声就留心嘴边火光，侧游躲开接连飞来的火球。取核后顺流向北洞口冲刺，绕开地上的落石标记，从熔岩上方通过。"
        : "两个洞口相通，可从另一侧离开。食物遵循各自水层，较深的洞底上方也有补给；抬升观察，预留返程饥饿值。",
  }));
}
