import { tr } from "./i18n.js";
import { EUROPA_WRECK_SITE } from "./europa_research_wreck.js";
import { EUROPA_WORLD } from "./europa_config.js";
import { EUROPA_EVACUATION_RULES } from "./europa_rescue_config.js";

/** 木卫二地标资料卡；不是可食生物，也不参与普通生态刷新。 */
export function europaGuideEntries() {
  return [
    {
      id: "europa_research_wreck",
      kind: "europa_research_wreck",
      name: "坠毁科考船",
      latin: "CRASHED RESEARCH LANDER",
      symbol: "⌖",
      color: "#9faeae",
      habitat: "悬生花园与热泉盆地之间",
      effect: "六个独立舱室与检修回路",
      text: tr`${EUROPA_WRECK_SITE.gallery.length}米长的科考船主舱横卧在冰下岩阶。扩宽的双层大厅覆盖耐压壁板、隔热内衬与沿顶管束。样品档案舱、指挥舱、湿实验舱、生活舱、工程舱与探测器机库由五道隔舱墙分开。五道宽门左右错开，需穿过舱室转弯探索；高位检修支路连接首尾。分析机、岩芯罐、卧铺、压力泵与维修吊架展示它曾经的科研用途，剥落装甲和失效仪器留下坠毁痕迹。`,
      counter: tr`科考船生活舱中还有幸存船员。达到25米后，在求救信标旁按住缓游（K）0.8秒，或对船首的辉渊巡狩者完成一次有效反击，才会开始120秒营救。前两次有效反击各延长10秒，最多20秒；击败守卫立即停止破裂倒计时，救生舱自动离船，在船外会合圈等候。到距它${EUROPA_EVACUATION_RULES.meetingRadius * EUROPA_WORLD.displayDepthScale}米以内且通路开阔的位置接应后，救生舱沿固定撤离航路自主行驶；你负责沿途保护它，无需领航或再次按键释放。雷达与任务栏同时标出下一站和最终撤离站的方位、水平距离与上浮或下潜距离。船舱内没有食物，船员与救生舱不提供营养。`,
    },
    {
      id: "europa_crew_rescue",
      kind: "europa_crew_rescue",
      name: "船员营救",
      latin: "CREW RESCUE",
      symbol: "✚",
      color: "#8acdd2",
      habitat: "科考船生活舱至撤离接应站",
      effect: "限时击败守卫 · 保护救生舱",
      text: tr`圆圈是船外会合点，十字是途中维修站，舱形标记是救生舱，菱形是最终撤离接应站。救生舱沿固定航路行驶，你要伴随保护；距离超过${EUROPA_EVACUATION_RULES.escortRadius * EUROPA_WORLD.displayDepthScale}米时它会停下等候，返回附近后继续。途中有两段猎手伏击，首次冲锋前至少预警${EUROPA_EVACUATION_RULES.warningSeconds}秒。红三角标出来袭猎手，护航栏显示相对方位、高低和锁定剩余时间。按住冲刺，用前端迎头拦截来袭者可暂时驱退它；也可用身体保护救生舱、利用地形避开冲锋，或按角色能力对付猎手，不要求必须击杀。到终点时请让出救生舱前方的青色航道，进入接应站侧泊区，在侧面保护它完成停靠。救生舱完整度为100，每次有效咬击损失20，受击后有2秒共享保护；承受四次有效咬击后仍有20完整度，第五次会摧毁。舱体受损时会停靠维修站等你接近，进行一次自动维修，可恢复35完整度，最多100，每局只可使用一次；全满时不会消耗机会。`,
      counter:
        "营救是木卫二通关的必需目标：活着成长至30米，击败三位本地领主，并将救生舱安全送达。船舱倒计时耗尽或救生舱被摧毁，都会使本局营救永久失败；之后击败领主或到达接应点也无法补救，需要重新开始。暂停与菜单不会消耗营救时间。",
    },
    {
      id: "europa_chemical_habitat",
      kind: "europa_chemical_habitat",
      name: "化学能源栖地",
      latin: "CHEMICAL-ENERGY HABITAT",
      symbol: "≋",
      color: "#9f927b",
      habitat: "热泉盆地及冰下侧坡",
      effect: "矿物沉积 · 温和羽流",
      text: "层叠的浅色矿塔与温和羽流描绘可能的低温渗流环境。水与岩石反应可能产生氢，为化学能食物链提供原料；这里的沉积地貌与生物仍是幻想，尚非木卫二的实测发现。",
      counter:
        "烟囱是实体，羽流是没有额外伤害的景观。三个领主外围各有少量分散的中大型滤食者，可在战斗间隙觅食；它们按正常节奏补充，不会贴身供应。裂谷掠夺者守在前两处外围，虚渊吞吸者巡游织母深窟，30米时仍需提防。科考船舱内没有补给。",
    },
    {
      id: "europa_mineral_crystals",
      kind: "europa_mineral_crystals",
      name: "盐矿晶簇",
      latin: "SALT-MINERAL CLUSTERS",
      symbol: "◇",
      color: "#84a3ab",
      habitat: "各层侧坡与岩根",
      effect: "多棱晶柱 · 附生微光",
      text: "多棱矿物晶柱扎根在岩缝中，浅色盐壳与柔和的附生薄膜构成低亮度地标。晶体反射周围光线，不自行放射强光。",
      counter:
        "较大的晶柱有实体碰撞，主下降通道保持开放。晶簇不能吞食；其形态与发光群落是艺术想象，不是木卫二矿物的实测记录。",
    },
  ].map((entry) => ({
    ...entry,
    category: "hazard",
    role: "冰下地标",
    regionIds: ["europa"],
    length: 0,
    size: "探索景观",
  }));
}
