import { createBermudaTitanGuideModel } from "./bermuda_titan_guide_model.js";
import { guideLandmarkIconMarkup } from "./guide_landmark_icons.js";
import { oceanCurrentGuideEntry } from "./ocean_current_catalog.js";
import { bermudaCaveGuideEntries } from "./bermuda_cave_guide.js";
import { BERMUDA_TITAN_RULES } from "./bermuda_titan_rules.js";
import {
  createGraphicsRecovery,
  createEnvironmentCache,
  releaseLostSceneResources,
} from "./graphics_recovery.js";
import { deepHazardGuideEntries } from "./deep_hazard_catalog.js";
import { penglaiSkyHazardGuideEntries } from "./penglai_sky_hazard_catalog.js";
import { LORD_RECOVERY } from "./lord_recovery.js";
import { ODYSSEY_LORD_DESCRIPTIONS } from "./odyssey_lords.js";
import { disposePenglaiTigerMotion } from "./creature_penglai_tiger.js";
import { creatureGuideSkills } from "./creature_guide_skills.js";
import { PENGLAI_TRANSFORMATION_FORMS } from "./penglai_transformation_species.js";
import { getCreatureBackground } from "./creature_backgrounds.js";
import { REGIONAL_RARES } from "./regional_rare.js";
import { PENGLAI_LORD_DESCRIPTIONS } from "./penglai_lords.js";
import { AMAZON_LORD_DESCRIPTIONS } from "./amazon_lords.js";
import { SURFACE_BIRDS } from "./surface_birds.js";
import { marianaGuideEntries } from "./mariana_guide.js";
import { MARIANA_GATES } from "./mariana_config.js";
import {
  t,
  tr,
  setMarkup,
  translateDOM,
  onLanguageChange,
  localizeRecord,
} from "./i18n.js";
import * as THREE from "three";
import { SEED_RUN_GUIDE } from "./amazon_seed_run.js";
import { AMAZON_STALKER } from "./amazon_stalker_rules.js";
import { REGION_OBJECTIVES } from "./expedition_objectives.js";
import { europaGuideEntries } from "./europa_guide.js";
import { createCreature } from "./creatures.js";
import {
  HUNGER_RULES,
  PREY_REWARD_RULES,
  HEALTH_RECOVERY_RULES,
} from "./simulation.js";
import { ALL_SPECIES, getRegionSpecies } from "./region_ecology.js";
import { characterMovement } from "./character_rules.js";
import { HUMAN_CATALOG, createHumanModel } from "./vehicle_models.js";
import {
  BOSS_SPECIES,
  BOSS_BITE_HUNGER,
  bossRequiredHits,
} from "./boss_rules.js";
import { BERMUDA_HAZARDS } from "./bermuda_hazard_rules.js";
import { BERMUDA_WRECK } from "./bermuda_sites.js";
import { WORLD } from "./world_config.js";
import { CHARACTERS, REGIONS, getExpedition } from "./expedition_config.js";
import { getHunterAbility } from "./hunter_rules.js";
import { REWARDS, RANDOM_REWARD_COUNT } from "./reward_config.js";
import { createMarineEnvironment } from "./visual_pipeline.js";
import "./ocean_guide.css";
import { PENGLAI_FLIGHT_HELP } from "./penglai_flight.js";

// 生物按由小到大的探索顺序展示，角色与人类活动单独归档。
const GUIDE_CATEGORIES = [
  { id: "mythic", name: "神话生灵" },
  { id: "alien", name: "外星生命" },
  { id: "shoal", name: "小型鱼与鱼群" },
  { id: "invertebrate", name: "海洋无脊椎" },
  { id: "surface", name: "海面" },
  { id: "hunter", name: "海洋霸主" },
  { id: "ancient", name: "远古巨兽" },
  { id: "lord", name: "深渊领主" },
  { id: "player", name: "可选角色" },
  { id: "human", name: "人类活动" },
  { id: "hazard", name: "海域奇观与危险" },
  { id: "rare", name: "专属珍兽" },
  { id: "reward", name: "海洋奖励" },
];
const CATEGORY_ORDER = new Map(
  GUIDE_CATEGORIES.map((entry, index) => [entry.id, index]),
);
const CHARACTER_ORDER = new Map(
  CHARACTERS.map((entry, index) => [entry.id, index]),
);

/** 角色沿用菜单顺序；不死领主压轴，其他同类按体长排序，不随语言切换跳位。 */
function compareCatalogEntries(a, b) {
  return (
    (CATEGORY_ORDER.get(a.category) ?? 99) -
      (CATEGORY_ORDER.get(b.category) ?? 99) ||
    (a.category === "player" && b.category === "player"
      ? (CHARACTER_ORDER.get(a.characterId) ?? CHARACTERS.length) -
        (CHARACTER_ORDER.get(b.characterId) ?? CHARACTERS.length)
      : 0) ||
    (a.category === "lord" && b.category === "lord"
      ? Number(Boolean(a.unkillable)) - Number(Boolean(b.unkillable))
      : 0) ||
    Number(Boolean(a.closesLordArchive)) -
      Number(Boolean(b.closesLordArchive)) ||
    (a.length || 0) - (b.length || 0) ||
    a.id.localeCompare(b.id)
  );
}

/** 活体威胁沿用真实模型；静态奇观和奖励继续使用已有图形卡。 */
export function guideUsesStaticPreview(entry) {
  return (
    entry?.category === "reward" ||
    (entry?.category === "hazard" && !entry.modelPreview)
  );
}

/** 将已筛选的档案分组；列表标题与键盘浏览共用同一顺序。 */
export function groupOceanCatalog(catalog) {
  return GUIDE_CATEGORIES.map((group) => ({
    ...group,
    entries: catalog
      .filter((entry) => entry.category === group.id)
      .sort(compareCatalogEntries),
  })).filter((group) => group.entries.length);
}

const DESCRIPTIONS = {
  brine_regent: {
    name: "盐晶君王",
    latin: "EUROPA LIFEFORM L-03",
    category: "lord",
    role: "盐脉主宰",
    color: "#e6c894",
    ability: "盐晶震层",
    appearance:
      "分节矿化甲壳包覆连续外套，六瓣口器向前张合，三对层鳍与双叶尾推动庞大身躯。琥珀色感压器在冰下盐脉间显现。",
    text: "盘踞悬生花园下方的盐脉水层。感压器蓄光后释放水平扩张的盐环，警示水层锁定后不再随玩家升降。原创外星生命设定，不是木卫二存在生命的证据。",
    counter:
      "看到水平盐环后上浮或下潜，也可借真实岩拱阻断冲击；恢复期接近身体反击，25米后每个破绽只结算一次伤害。",
  },
  ...ODYSSEY_LORD_DESCRIPTIONS,
  ...PENGLAI_LORD_DESCRIPTIONS,
  ...AMAZON_LORD_DESCRIPTIONS,
  lumen_stalker: {
    name: "辉渊巡狩者",
    latin: "EUROPA LIFEFORM L-02",
    category: "lord",
    role: "辉渊主宰",
    color: "#94d8e9",
    ability: "辉腕穿刺",
    appearance:
      "八条无分叉长腕向外舒展后回卷，足以围拢大型船体；集中发光腔与腕上光点勾勒暗色肌体，腹面腕根层叠，形成冰下巨兽的庞大剪影。",
    text: "发光腔先亮起，三条长腕依次刺向预警光圈，不再用整副身躯直线冲撞。巨大的腕冠守护着热泉与残骸，攻击后慢慢收腕。",
    counter:
      "光圈锁定后横向或升降闪避；借岩拱阻断触腕，收腕后接近躯干侧翼。不要沿刺击方向直退。",
    realSize: "幻想外星海怪，不代表木卫二存在大型生命的证据。",
  },
  abyss_weaver: {
    name: "星渊织母",
    latin: "EUROPA LIFEFORM L-01",
    category: "lord",
    role: "冰下主宰",
    color: "#bd98cb",
    ability: "潮汐织网",
    appearance:
      "三叶外套包围脉动器官，六条分叉长腕沿压力纹路舒展，腹面放射口器缓慢开合。",
    text: "六条分叉腕围出温暖暗窟，展开时把潮流织成高低错落的三条压力带，随后缓缓扫过腕间的水层。",
    counter:
      "看清紫色压力带的上下边框，绕过扇区或升降避开，借岩拱遮挡；收网时从躯干侧翼反击。",
    realSize: "幻想外星海怪，不代表木卫二存在大型生命的证据。",
  },
  kraken: {
    name: "克拉肯",
    latin: "KRAKEN",
    category: "lord",
    role: "漩涡主宰",
    color: "#c5a0ff",
    ability: "深渊漩涡 · 缠腕绞咬",
    appearance:
      "北欧海怪传说中的巨兽：厚重外套连接八条肌肉腕，腕内吸盘随卷曲起伏；中央口腔张开吸水，长腕收拢后上下鹰喙猛然咬合。",
    text: "先在预计路线上聚起漩涡，再伸出八腕围捕目标。向外冲刺可一次性挣脱，越靠近巨口所需体力越多；未及时脱身会被延迟绞咬，岩柱可以阻断触腕。",
    counter:
      "预警时尽早离开；漩涡生效后，向外冲刺按距离额外消耗体力，口器附近需要超过普通上限的储备。先看战斗提示的费用，也可横向绕岩柱断开触腕。成功挣脱后本轮不再束缚；绞咬结束后从侧翼反击。",
  },
  mayan: {
    name: "格兰玛雅",
    latin: "GRAN MAJA",
    category: "lord",
    role: "遗迹主宰",
    color: "#a7b2b9",
    ability: "遗迹脉冲",
    text: "灰银色宽头、额前六枚蓝眼与宽口密齿，连接布满不规则皮褶的蛇形长躯。蓄力时锁定你所在水层，向外发出高速脉冲；追击会压缩你和障碍物之间的空间。",
    counter:
      "观察锁定水层，在预警末段上浮或下潜；冲击环结束后的3秒恢复期，转向躯干侧翼发动接触攻击。",
  },
  hydra: {
    name: "三头海德拉",
    latin: "HYDRA",
    category: "lord",
    role: "三首主宰",
    color: "#8be5d2",
    ability: "三重吐息",
    appearance:
      "借鉴希腊多首水蛇的蜿蜒长颈，保留本作三头设定。修长吻部、后掠角冠与腹甲相连，三个头会独立巡视。",
    text: "三个头以0.45秒间隔依次发射吐息，并根据你的移动预判落点。连续射击会逼迫你多次改变路线，已射出的弹丸不会转弯追踪。",
    counter:
      "连续侧向变向或利用岩石挡住三轮吐息，不要躲过第一发就直线前进。齐射后的3秒恢复期可从身体侧翼反击。",
  },
  leviathan: {
    name: "利维坦",
    latin: "LEVIATHAN",
    category: "lord",
    role: "深渊主宰",
    color: "#efb88c",
    ability: "毁灭冲锋",
    appearance:
      "以古代海怪传说为灵感：巨颚、层叠甲脊与三对鳍肢连接修长蛇尾，尾部侧摆推进；这是本作的幻想诠释，并非真实动物复原。",
    text: "深渊中体型最大的领主，会拦截你的逃跑路线，蓄力末段锁定方向后以100米/秒高速冲撞。普通冲刺无法直线甩开。",
    counter:
      "等待最后的路线锁定提示，立即侧向避开冲撞；冲锋后3秒恢复期从躯干侧面向内切入，咬中后拉开再进攻。",
  },
};

/**
 * 构建完整图鉴，当前海域物种的数值使用实际生成配置。
 * @param {string} [regionId] 当前海域；省略时使用完整目录的基础配置。
 * @returns {object[]} 带实际海域归属、营养和双语检索词的档案。
 */
export function buildOceanCatalog(regionId) {
  const titanLength = 432; // 游戏中沉睡姿态的首尾长度，单位为米。
  const startingLength = (entry) =>
    regionId
      ? getExpedition(regionId, entry.id).startLength
      : entry.startLength;
  const regionalSpecies = new Map(
    (regionId ? getRegionSpecies(regionId) : []).map((entry) => [
      entry.kind,
      entry,
    ]),
  );
  return [
    ...CHARACTERS.map((entry) => ({
      id: tr`player_${entry.id}`,
      kind: entry.kind,
      name: entry.name,
      latin:
        entry.latin ||
        (entry.kind === "orca" ? "ORCINUS ORCA" : "ARCHITEUTHIS DUX"),
      category: "player",
      role: "可选角色",
      color: entry.color || (entry.kind === "orca" ? "#a1e8d5" : "#c2a5e8"),
      appearance:
        entry.kind === "mechanical_shark"
          ? "机械鲨鱼：层叠银灰装甲包覆深色承力骨架，咬合钢颌、液压关节与铜色散热结构构成重装机械猛兽。胸鳍绕轴承调姿，分节尾驱推动整片尾叶；躯干两侧的双推进器在冲刺时喷出修长的淡蓝色尾焰，腹部挂架携带一枚鱼雷，发射后在冷却期间从腹甲内降出新弹并锁紧；钢颌专司捕食。"
          : entry.kind === "zombie_shark"
            ? "亡灵鲨鱼：头颌、侧腹、背脊和尾柄有不规则撕裂与裸露骨架，伤口内层肌肉也有深裂口与断裂纤维，深处保留暗红组织，破颌内有口腔组织；断鳍与伤口带有血迹，低压眉骨与尖牙呈现凶狠神态。"
            : entry.kind === "orca"
              ? "虎鲸：黑白体色、眼后白斑、灰色鞍斑、厚实桨状胸鳍和完整水平尾鳍；尾柄带动尾鳍上下推进，转向时胸鳍微调，冲刺时向后收拢。"
              : "大王乌贼：铜褐斑纹外套膜、巨大的侧眼与尾端双鳍，八条带吸盘的腕围成腕冠，两条捕食触腕更长；巡游鳍波舒展，冲刺时腕足末端加大错相游曳，喷射时外套膜收缩、腕足顺流收束。行进前端和腕部都能捕获可食猎物，前端捕获后由长触腕沿体侧收向腕冠中的嘴部。",
      length: startingLength(entry),
      size: tr`${startingLength(entry)}—30 m（成长玩法）`,
      habitat: regionId === "penglai" ? "蓬莱浅水与云海" : "本作海洋全域",
      ability: entry.active.name,
      text: entry.description,
      activeSkill: entry.active,
      passiveSkill: entry.passive,
      counter:
        regionId === "penglai"
          ? PENGLAI_FLIGHT_HELP
          : regionId === "europa"
            ? "冰壳下的海洋没有大气出口，无法跃出水面。陡角度接触冰顶会短暂回到平游；技能、捕食与岩拱碰撞规则不变。"
            : entry.kind === "mechanical_shark"
              ? "先留足生命与体力再开火，利用掩体和射程压制。爆炸不穿墙；击杀的普通生物立即计为主角吞噬，未击杀不发放收益。不比自己小的普通生物需两次有效命中；普通领主需三次有效命中，御剑真君需五次收势反击，且必须达到25米。"
              : entry.kind === "zombie_shark"
                ? "先备好食物和退路再献祭。开局即可分裂，普通猎物捕食上限至少3米，珍兽仍需比本尊小。召唤2秒后才能下令尸爆，优先追击附近符合挑战条件的领主；尸爆吞食仍需比本尊小。爆炸在仆从最后位置发生，不穿墙；领主仍需25米和未用过的破绽，御剑真君只在收势可受伤。"
                : entry.kind === "orca"
                  ? "用声呐判断前方猎物体长和捕食资格，雷达保留周围回声。高速冲刺可追捕猎物或拉开距离，水下连续蓄势后才能破水。"
                  : "遇到猎手追击时在水下喷墨脱身，提前把头朝向安全出口；喷射会受到礁石和船体阻挡。松开冲刺可发挥灵活转向的被动。",
      characterId: entry.id,
      realSize:
        "其他海域3米幼年起步，马里亚纳与蓬莱15米起步；起始尺寸、30米体长上限与技能强度属于游戏设定。",
      habitatNote:
        "可选角色共享自动接触捕食；特殊技能使用J或手机技能按钮。陡角度低头撞到海床或地板时，会短暂平滑抬头到平游；仍可向上和左右转向，开阔水域不自动回正。",
    })),
    ...[...ALL_SPECIES, ...PENGLAI_TRANSFORMATION_FORMS]
      .map((entry) => regionalSpecies.get(entry.kind) || entry)
      .map((config) => ({
        id: config.kind,
        kind: config.kind,
        formSourceKind: config.formSourceKind,
        skills: creatureGuideSkills(config, config),
        name: config.label,
        latin: config.latin,
        category: config.category,
        color: config.color,
        role:
          config.category === "mythic"
            ? config.predator
              ? "神话猎手"
              : "神话游灵"
            : config.category === "alien"
              ? {
                  hunter: "外星猎手",
                  giant: "外星巨游",
                  grazer: "外星滤食者",
                  resident: "外星底栖",
                }[config.trophicRole]
              : config.category === "ancient"
                ? "远古巨兽"
                : config.category === "hunter"
                  ? config.freshwater
                    ? "河道猎手"
                    : "海洋霸主"
                  : config.freshwater
                    ? "淡水猎物"
                    : "海洋猎物",
        length: config.length,
        nutrition: config.nutrition,
        growth: config.growth,
        speed: config.speed,
        schoolSize: config.schoolSize,
        size: tr`${config.length} m`,
        habitat:
          config.habitatLabel ||
          tr`${Math.round(config.depthMin * WORLD.displayDepthScale)}—${Math.round(config.depthMax * WORLD.displayDepthScale)} m（本作水层）`,
        hunterAbility: config.hunterAbility,
        ability: config.hunterAbility
          ? config.ability
          : getHunterAbility(config)?.label || config.ability,
        text: config.description,
        counter: config.counter,
        tier: config.tier,
        realSize: config.realSize,
        habitatNote: config.schoolProfiles?.some((group) => group.cityResident)
          ? tr`${config.habitatNote} ${tr`亚特兰蒂斯另有鱼群栖息在古城街巷、上下柱廊、月湾古港地下厅、沉没市集内庭和波塞冬地宫。该深水分布为幻想生态；小鱼主要供较小角色补给，成年角色应寻找城区内的中大型猎物。普通住宅宝箱与陶器是探索陈设；公共建筑隐藏着海螺钥匙；需钥匙、本局机关印记与真正守宝者的印记才能打开神庙地宫宝箱，箱中圣珠是本海域的胜利宝物。`}`
          : config.habitatNote,
      })),
    ...SURFACE_BIRDS.map((b) => ({
      ...b,
      id: b.kind,
      category: "surface",
      role: "水面猎物",
      habitat: "海面上空",
      counter:
        "从水下提前蓄速上冲，出水后靠惯性接近；浮在水面才按加速无法起飞。",
    })),
    ...BOSS_SPECIES.map((config) => ({
      id: config.kind,
      kind: config.kind,
      ...DESCRIPTIONS[config.kind],
      skills: creatureGuideSkills(config, DESCRIPTIONS[config.kind]),
      requiredHits: bossRequiredHits(config),
      counterPhases: config.counterPhases,
      counterHabitat: config.counterHabitat,
      damageTarget: config.damageTarget,
      text:
        (config.damageTarget === "eye"
          ? tr`定点巨人以独眼警戒水域，会踏步转身面向已发现的角色；身体中心不会移动。`
          : config.pursuitOnUnlock
            ? tr`四象护阵未解时留守道观，解锁后立即开始全域追击。`
            : tr`未交战时也会在自己的领地内缓慢巡游，靠近时才发动追猎。`) +
        " " +
        (DESCRIPTIONS[config.kind].appearance
          ? t(DESCRIPTIONS[config.kind].appearance) + " "
          : "") +
        (config.western
          ? ""
          : config.mythic
            ? t(DESCRIPTIONS[config.kind].text)
            : config.freshwater
              ? tr`${DESCRIPTIONS[config.kind].text} ${t(REGION_OBJECTIVES.amazon.summary)}`
              : config.alien
                ? tr`${DESCRIPTIONS[config.kind].text} ${tr`成长至30米，击败全部三位冰下深渊领主。`}`
                : regionId === "mariana"
                  ? config.kind === "hydra"
                    ? tr`${DESCRIPTIONS.hydra.text} ${tr`三头巨龙海德拉守卫首层深水岩谷，是第一道压力帘的必经守卫。达到25米后，从侧面完成三次独立咬击，击败它即可开启2600米处的第一道压力帘；本局不再复活。`}`
                    : tr`${DESCRIPTIONS[config.kind].text} ${tr`本海域的守关领主被击败后不再复活，压力帘随之开启。需成长至30米、突破四关并抵达海沟底部。`}`
                  : regionId === "bermuda"
                    ? tr`${DESCRIPTIONS[config.kind].text} ${tr`本海域必须击败全部四位深渊领主；各领主只出现一次。`}`
                    : regionId === "atlantis" && config.kind === "kraken"
                      ? tr`${DESCRIPTIONS.kraken.text} ${tr`亚特兰蒂斯有三只克拉肯，分别守卫西侧城区、中庭和后城；每只拥有独立领地与生命值。每局随机由其中一只守护波塞冬地宫的圣珠，身份不会预先公开。先在城区公共建筑寻找海螺钥匙。每局只出现引水机关、光照封印或壁画寻路其中一种；海螺铭文提示钥匙入口与本局机关位置；集齐钥匙、机关印记与真正守宝者的印记，波塞冬地宫宝箱才会开启。达到30米并吞食箱中圣珠才能胜利。所有领主本局不再复活。`}`
                      : tr`${DESCRIPTIONS[config.kind].text} ${tr`每局击败后不再复活。夏威夷成长至30米并击败任意一位即可胜利。`}`),
      length: config.length,
      size: tr`${config.length} m`,
      tier: 3,
      habitat: config.habitatLabel
        ? t(config.habitatLabel)
        : config.western
          ? "神话海路与四位守卫的风门领地"
          : config.mythic
            ? "蓬莱仙山与云海领地"
            : regionId === "mariana" && config.kind === "hydra"
              ? "首层深水岩谷，第一道压力帘上方"
              : regionId === "mariana" &&
                  MARIANA_GATES.some((g) => g.kind === config.kind)
                ? tr`${MARIANA_GATES.find((g) => g.kind === config.kind).depth * 4} m（幻想领地）`
                : regionId === "bermuda"
                  ? getExpedition("bermuda").region.bossInstances.find(
                      (site) => site.kind === config.kind,
                    )?.habitat
                  : tr`${Math.round(config.depthMin * WORLD.displayDepthScale)}—${Math.round(config.depthMax * WORLD.displayDepthScale)} m（幻想领地）`,
    })),
    {
      id: "atlantis_key_chest",
      kind: "atlantis_key_chest",
      name: "海螺钥匙与神庙宝箱",
      latin: "CONCH KEY & TEMPLE CHEST",
      category: "hazard",
      role: "遗迹解谜",
      regionIds: ["atlantis"],
      color: "#e5c589",
      symbol: "⚿",
      size: "任务宝物",
      length: 0,
      habitat: "古城公共建筑与波塞冬地宫",
      effect: "寻钥匙 · 解封 · 寻宝",
      text: "海螺钥匙随机藏在与机关分开的公共建筑中，铭文会分别指出建筑入口。市集柱廊北段下层有六阀水位锁：碑文标明目标，六个阀门各有不同刻数。用角色头部碰触铜轮开启分阀，离开后再碰可关闭；开阀加入定量水，关阀退回。自行计算组合，使总量恰好等于目标，水位稳定后碰触右侧总阀试闸。没有自动求和或正确提示。只调节不扣血；试闸偏高或偏低都扣30生命，同时关闭全部分阀并排空水箱，题目不变。3秒后可重试；必须离开总阀再碰，贴住不会连续扣血。集齐钥匙、机关印记与真正守宝者印记后开启地宫宝箱；30米时吞食圣珠获胜。",
      counter:
        "铭文说明藏钥建筑的方位、外形与入口层级。阅读后，海图的金色钥匙标记和独立指引会持续指向建筑入口；到达后进入建筑自行寻找。钥匙不提供营养，也不能替代机关与守宝者印记；新局重新抽取藏点。",
    },
    {
      id: "atlantis_mural_path",
      kind: "atlantis_key_chest",
      name: "壁画寻路",
      latin: "MURAL MEMORY PATH",
      category: "hazard",
      role: "遗迹解谜",
      regionIds: ["atlantis"],
      color: "#e5c589",
      symbol: "Ⅴ",
      size: "五道符印",
      length: 0,
      habitat: "月湾古港至神庙前庭",
      effect: "记忆顺序 · 等待符号 · 依次通过",
      text: "壁画寻路：在月湾圣所上层记住五个符号，按小地图依次前往五道符印。每道只有当前机关激活，符号每4秒轮换；角色前端从入口穿过时判定，记对且时机正确才会激活下一道。错一次受30基础伤害，保留已通过的符印，3秒后重试当前符印；受伤保护时暂不判定。壁画与顺序不变，第五道通过即得机关印记。",
      counter:
        "每局只出现一种机关。壁画寻路不与引水机关、光照封印同时出现。可从侧面绕行，休眠机关不判定；钥匙和守宝者战果不会因失败丢失。任一种机关通关后，波塞冬神像双眼亮起，并举起三叉戟；每局只触发一次。",
    },
    {
      id: "deep_thermal_vents",
      kind: "deep_thermal_vents",
      category: "hazard",
      name: "深海热流",
      latin: "THERMAL SURGES",
      role: "地形危险",
      symbol: "♨",
      color: "#dca77b",
      size: "局部喷流",
      length: 0,
      regionIds: ["hawaii", "atlantis", "bermuda", "mariana", "europa"],
      ability: "观察预兆 · 绕行",
      habitat: "深海岩床与台地边缘",
      text: "喷口先出现3秒微弱的橙色热流预兆，再喷发4秒，随后安静17秒。进入喷流会损失12点生命，同一喷口至少间隔2.5秒才能再次造成伤害，体型再大也不能免疫。",
      counter:
        "喷流仅覆盖喷口上方约42米、半径10米的水体；横向绕行即可避开。它们不封锁守关入口、古城宝藏或育幼区，也不会提供食物。",
    },
    oceanCurrentGuideEntry(),
    ...deepHazardGuideEntries(),
    ...penglaiSkyHazardGuideEntries(),
    ...REGIONAL_RARES.map((config) => ({
      ...config,
      id: config.kind,
      name: config.label,
      role: "专属珍兽",
      skills: creatureGuideSkills(config, config),
      size: `${config.length} m`,
      habitat: config.habitatLabel,
      text: config.description,
      regionIds: [config.regionId],
    })),
    ...HUMAN_CATALOG,
    ...bermudaGuideEntries(),
    {
      id: "bermuda_caldera_titan",
      kind: "bermuda_caldera_titan",
      name: "沉眠巨兽",
      latin: "BERMUDA CALDERA TITAN",
      keywords: "Sleeping Titan Wreck giant Lost liner Shelf giant Deep call",
      category: "lord",
      role: "晶核守护者 · 不可击败",
      regionIds: ["bermuda"],
      color: "#d98958",
      unkillable: true,
      modelPreview: true,
      length: titanLength,
      listSize: `${titanLength} m`,
      size: t("约{0}米（幻想尺度）", [titanLength]),
      habitat: "百慕大南部 · 沉眠巢穴深处",
      ability: "鼾息火球与苏醒喷发",
      text: "巨兽把前爪覆在晶核上，合眼时仍会循着你的方向连吐两到三枚火球。你一取走晶核，它便睁眼抬头，张口喷出宽阔的熔流。熔岩沿洞底向上漫，头顶的落石也越来越密。",
      counter: t(
        "嘴边泛光时准备横游，也可躲到岩柱后。依次触碰波纹、骨纹、火纹三枚封印，等它松爪再取核。顺着上升水流避开落石标记，在{0}秒内让全身游出北洞口。",
        [BERMUDA_TITAN_RULES.escapeDuration],
      ),
      combat: "夺取晶核并逃生。四位可击败的领主另行计数。",
    },
    ...marianaGuideEntries(),
    SEED_RUN_GUIDE,
    {
      id: "amazon_ipupiara",
      kind: AMAZON_STALKER.kind,
      name: AMAZON_STALKER.label,
      latin: "IPUPIARA / ORIGINAL AQUATIC CREATION",
      category: "lord",
      unkillable: true,
      modelPreview: true,
      closesLordArchive: true,
      regionIds: ["amazon"],
      role: "终极领主 · 不可击败",
      color: "#bb8156",
      length: AMAZON_STALKER.length,
      size: t("约{0}米（幻想尺度）", [AMAZON_STALKER.length]),
      habitat: "浅滩外的主河道、林岛下方与深水河谷",
      ability: "追猎 · 隐蔽 · 脱身",
      appearance:
        "靛蓝与紫灰肌体配合铜橙色鳃盾，宽阔冠状头骨、成对胸鳍和渐细长尾勾勒出庞大的水生轮廓。此形象为游戏原创设计。",
      text: "受伊皮乌拉传说启发的原创水生怪兽，并非现实物种或传说形象的还原。地图中只有一只，没有固定巢穴，会在浅滩外连通的河道和不同深度间巡游；发现角色后持续追猎，失去目标后搜寻最后目击处，再恢复全域游荡。它不计入四位领主的击败目标或通关条件，无需将它击败。",
      counter: t(
        "巡游{0} m/s，追击{1} m/s；快于角色普通游动、慢于有效冲刺。保持体力以便拉开距离，回到浅滩也能避开它。",
        [AMAZON_STALKER.cruiseSpeed, AMAZON_STALKER.chaseSpeed],
      ),
      combat: "不可击败 · 不计入通关目标",
      trackingNote:
        "声呐可以标出伊皮乌拉，但它不能被吞噬或击败。目击、声呐或追击时会在小地图定位它；失去信号后，空心标记停留在最后发现位置，并显示经过时间。",
      skills: [
        {
          id: "ipupiara_outpaced",
          type: "passive",
          name: "冲刺脱战",
          description:
            "保持有效冲刺并真正拉开距离，可以让它放弃直追，转而搜索最后位置；仅按住冲刺键或顶着墙冲刺无效。",
          counter:
            "它会搜索{0}秒后离开；继续远离，不要重新靠近。这段脱离期最多{1}秒，近处仍会被重新发现，期限届满恢复远距发现。",
          values: [
            AMAZON_STALKER.searchDuration,
            AMAZON_STALKER.escapeReacquireDelay,
          ],
        },
        {
          id: "ipupiara_deathless",
          type: "passive",
          name: "永生躯壳",
          description:
            "无论角色多大，咬击、鱼雷和尸爆都无法伤害或杀死它，也没有生命条与击败奖励。",
          counter:
            "鱼雷或尸爆可使它停顿{0}秒；从本次有效冲击起{1}秒内再次爆炸不会刷新停顿。",
          values: [
            AMAZON_STALKER.staggerDuration,
            AMAZON_STALKER.impactImmunity,
          ],
        },
        {
          id: "ipupiara_concealment",
          type: "passive",
          name: "水草隐蔽",
          description:
            "真正进入高密水草覆盖并保持低速，才能避开它的视线；单独按缓游键、贴近裸露河床或在草中冲刺都不算隐蔽。",
          counter:
            "丢失视线后，它只在最后目击处搜寻{0}秒，再恢复游荡；藏好并保持缓游（K），等它离开。",
          values: [AMAZON_STALKER.searchDuration],
        },
      ],
    },
    ...europaGuideEntries(),
  ]
    .map((entry) => ({
      ...localizeRecord({ ...entry, ...getCreatureBackground(entry.kind) }),
      regionIds: catalogRegionIds(entry),
      searchText: [
        entry.name,
        entry.ability,
        ...(entry.kind === "bermuda_caldera_titan"
          ? ["沉船巨鱼", "邮轮巨影", "失落邮轮", "外礁巨影", "深海巨鱼"]
          : []),
        entry.passiveSkill?.name || "",
        ...(entry.skills || []).map((skill) => skill.name),
      ]
        .flatMap((text) => [text, t(text, [], "en")])
        .join(" "),
    }))
    .sort(compareCatalogEntries);
}
/** 技能卡只使用实际注册的能力；普通习性继续显示在独立正文中。 */
function renderCreatureSkillCards(entry) {
  if (!entry.skills?.length) return "";
  return `<div class="guide-creature-skills">${entry.skills
    .map((skill) => {
      const timing = Number.isFinite(skill.windup)
        ? t("预警{0}秒 · 恢复窗口{1}秒", [skill.windup, skill.recovery])
        : "";
      const cooldown = Number.isFinite(skill.cooldownMin)
        ? t("冷却{0}—{1}秒追击时间", [skill.cooldownMin, skill.cooldownMax])
        : "";
      return tr`<section class="guide-creature-skill" data-skill-id="${skill.id}" data-skill-type="${skill.type}"><span class="guide-skill-type">${skill.type === "active" ? "主动技能 · 自动发动" : "被动特性"}</span><h4>${skill.name}</h4><p>${t(skill.description, skill.values || [])}</p><p class="guide-skill-response"><b>应对方式</b> ${t(skill.counter, skill.values || [])}</p>${timing || cooldown ? tr`<small class="guide-skill-cooldown">${[timing, cooldown].filter(Boolean).join(" · ")}</small>` : ""}</section>`;
    })
    .join("")}</div>`;
}

export let OCEAN_CATALOG = buildOceanCatalog();

/** 归属直接沿用可玩海域的实际物种与领主名册，不把全量注册等同于生成。 */
function catalogRegionIds(entry) {
  return REGIONS.filter((region) => {
    if (!region.available) return false;
    if (entry.category === "rare") return entry.regionIds.includes(region.id);
    if (entry.category === "hazard")
      return entry.regionIds
        ? entry.regionIds.includes(region.id)
        : region.id === "bermuda";
    if (entry.category === "human") {
      const key = {
        swimmer: "swimmers",
        diver: "divers",
        submarine: "submarines",
        attack_torpedo: "submarines",
        torpedo: "mines",
      }[entry.kind];
      return region.humanActivity?.[key] !== false;
    }
    if (entry.category === "lord")
      // 图鉴中的不死领主沿用独立海域归属，不进入可击败领主名册。
      return entry.unkillable
        ? entry.regionIds?.includes(region.id)
        : region.bossKinds.includes(entry.kind);
    if (
      [
        "shoal",
        "hunter",
        "ancient",
        "invertebrate",
        "alien",
        "mythic",
      ].includes(entry.category)
    )
      return region.speciesKinds.includes(entry.formSourceKind || entry.kind);
    if (entry.category === "surface")
      return (
        SURFACE_BIRDS.find((b) => b.kind === entry.kind)?.regions.includes(
          region.id,
        ) ?? false
      );
    return true;
  }).map((region) => region.id);
}

/**
 * 组合海域、类别与双语关键词筛选，供列表与键盘浏览共用。
 * @param {object[]} catalog 档案目录。
 * @param {{regionId?:string,category?:string,search?:string}} filters 筛选条件。
 * @returns {object[]} 满足全部条件的档案。
 */
export function filterOceanCatalog(
  catalog,
  { regionId, category = "all", search = "" } = {},
) {
  const query = search.trim().toLowerCase();
  return catalog
    .filter(
      (entry) =>
        (!regionId || entry.regionIds.includes(regionId)) &&
        (category === "all" || entry.category === category) &&
        `${entry.name}${entry.ability}${entry.latin}${entry.keywords || ""}${entry.searchText || ""}`
          .toLowerCase()
          .includes(query),
    )
    .sort(compareCatalogEntries);
}

/** 根据海域的完整名册决定分类，不跟随搜索结果隐藏入口。 */
export function guideCategoryIds(catalog, regionId) {
  return new Set([
    "all",
    ...filterOceanCatalog(catalog, { regionId }).map((entry) => entry.category),
  ]);
}

/** 地图危险采用资料卡，不为非生物生成错误的鱼形标本。 */
function bermudaGuideEntries() {
  return [
    ...bermudaCaveGuideEntries(),
    {
      id: "bermuda_wreck",
      kind: "bermuda_wreck",
      name: "失落远洋邮轮",
      latin: "THE LOST OCEAN LINER",
      role: "可探索沉船",
      symbol: "⚓",
      effect: "餐厅、客舱、机舱与多层中庭",
      habitat: "沉船海床",
      text: tr`${BERMUDA_WRECK.length}米长的四烟囱邮轮沉在深水中。可由右舷大破口、艉部中央开口或敞开的中庭进入，餐厅、沙龙、客舱、行李货舱和锅炉机舱沿两翼布置。中央通道与多层中庭贯通。`,
      counter:
        "先声呐观察外围巨兽，在中央宽阔通道穿行；侧舱更适合小角色。船内贝珠微光帮助辨认入口。",
      color: "#86bcb9",
    },
    {
      id: "bermuda_ghost",
      kind: "bermuda_ghost",
      name: "飞翔的荷兰人号",
      latin: "THE FLYING DUTCHMAN",
      role: "表层危险",
      symbol: "☠",
      effect: "锁定炮击",
      habitat: "东北侧外海海面",
      text: tr`戴维琼斯的飞翔的荷兰人号在${BERMUDA_HAZARDS.ghostRange}米内锁定目标。${BERMUDA_HAZARDS.ghostWindup}秒预警后五炮齐射，炮弹不追踪；直接命中或近距离爆炸造成${BERMUDA_HAZARDS.ghostDamage}点伤害，每${BERMUDA_HAZARDS.ghostCooldown}秒最多发起一轮。`,
      counter:
        "绿色预警圈先跟随你，在开火前0.6秒固定落点；横向冲刺避开，或下潜到显示深度280米以下。岩石和实体船壳能遮挡炮击与爆炸，鬼船不能被撞沉。",
      color: "#7ce0bc",
    },
    {
      id: "bermuda_spout",
      kind: "bermuda_spout",
      name: "龙卷水柱",
      latin: "WATERSPOUT",
      role: "风暴危险",
      symbol: "↟",
      effect: "卷起与落水",
      habitat: "浅滩外的风暴海面",
      text: tr`近海面进入水柱会被旋风卷起，造成${BERMUDA_HAZARDS.spoutDamage}点伤害并抛向空中，随后落回水中。同次接触有${BERMUDA_HAZARDS.spoutCooldown}秒冷却，安全浅滩不受影响。`,
      counter:
        "绕开灰白漏斗及水面泡沫圈，也可以从显示深度100米以下经过。不要在风暴中直线贴水面冲刺。",
      color: "#a2b9c4",
    },
    {
      id: "bermuda_rig",
      kind: "bermuda_rig",
      name: "外海钻井平台",
      latin: "OFFSHORE PLATFORM",
      role: "外海地标",
      symbol: "▥",
      effect: "海床支撑钢架",
      habitat: "东侧外海",
      text: "钻井架的支柱贯穿海面与海床，钢结构具有碰撞。远洋货轮与油轮缓慢行驶，沿用18米角色三次独立高速撞击规则；这一海域没有游泳者和潜水员。",
      counter:
        "从支柱之间穿过，利用船体遮挡追击与炮击；深潜前先确认自己的位置。",
      color: "#d0b28f",
    },
  ].map((entry) => ({
    ...entry,
    category: "hazard",
    length: 0,
    ability: entry.effect,
    size: entry.size || "—",
  }));
}

// 奖励使用静态档案卡，沿用图鉴的检索与键盘切换，不创建额外三维上下文。
function buildRewardDetails() {
  return {
    stamina: {
      latin: "VITALITY SUPPLY",
      role: "即时恢复",
      keywords: "医疗 恢复 补充 生命 体力 饥饿",
      text: "触碰后立即恢复50点生命、50点体力和50点饥饿值，各项不超过当前上限，并解除体力耗尽后的疲惫状态。",
      counter:
        "受伤、疲惫或饥饿时拾取，能同时补充三项生存状态。生命、体力和饥饿都充足时，可记住位置留待需要时再来。",
    },
    flow: {
      latin: "OCEAN CURRENT",
      role: "超级加速",
      keywords: "超级加速 冲刺 洋流",
      text: tr`拾取后立即回满体力并解除疲惫，之后${REWARDS.flow.duration}秒内冲刺不消耗体力。仍需按住冲刺键或触屏冲刺按钮，适合持续追捕或快速穿越危险海域。重复拾取会再次回满体力，并将效果刷新为${REWARDS.flow.duration}秒，不累加时长。`,
      counter:
        "被猎手追击时利用这段时间转向、绕开礁石并拉开距离。领主有特殊技能，不宜只靠直线冲刺逃脱。",
    },
    frenzy: {
      latin: "ABYSSAL FRENZY",
      role: "近距吸食",
      keywords: "吞噬 狂食 捕食 吸食 范围",
      text: tr`持续${REWARDS.frenzy.duration}秒：扩大近身吞噬范围，将附近无遮挡、原本就可捕食的水下生物吸向嘴部，珍兽也会被吸引。不会临时变大，也不能越级捕食；普通进食加快渐进回血并沿用成长规则，珍兽结算本局恩赐。`,
      counter: tr`沿着鱼群边缘游过，吸食可以减少反复对准。出生浅滩固定放置生命补给与洋流之息各一枚；百慕大出生点前方偏右另有一枚固定狂食，需要游过去拾取；该地图的随机狂食不会出现在安全浅滩。其余${RANDOM_REWARD_COUNT}枚奖励每局随机分布，其他地图仍可能在浅滩偶遇随机狂食。拾取后45秒在本局原位刷新，再次拾取狂食只刷新${REWARDS.frenzy.duration}秒效果。大于或等于自己体长的生物、水雷、潜艇和领主不会被吸入；礁石与船体会阻挡吸食。领主仍需真实体长25米；普通领主三次有效命中，御剑真君五次收势反击。`,
    },
  };
}
function buildRewardCatalog() {
  const REWARD_DETAILS = buildRewardDetails();
  return Object.entries(REWARDS)
    .map(([id, reward]) => ({
      id: tr`reward_${id}`,
      kind: tr`reward_${id}`,
      category: "reward",
      ...reward,
      ...REWARD_DETAILS[id],
      ability: reward.effect,
      size: reward.duration ? tr`${reward.duration} 秒` : "即时",
    }))
    .map((entry) => ({
      ...localizeRecord(entry),
      regionIds: catalogRegionIds(entry),
      searchText: `${entry.name} ${entry.keywords} ${t(entry.name, [], "en")} ${t(entry.keywords, [], "en")}`,
    }));
}
let REWARD_CATALOG = buildRewardCatalog();
onLanguageChange(() => {
  OCEAN_CATALOG = buildOceanCatalog();
  REWARD_CATALOG = buildRewardCatalog();
});

function feedingProgressionNote() {
  const rules = PREY_REWARD_RULES;
  return tr`${rules.startLength}米后，中大型猎物的收益随成长提高；到${rules.fullLength}米，成长收益最高为原来的${rules.maxGrowthMultiplier}倍，营养最高${rules.maxNutritionMultiplier}倍。小鱼仍有体型衰减。非饥饿时每秒缓慢恢复${HEALTH_RECOVERY_RULES.baseRate}生命；每份食物提供每秒${HEALTH_RECOVERY_RULES.mealRate}的独立恢复效果，最多${HEALTH_RECOVERY_RULES.maxStacks}层，即每秒2、4、6生命，不会立即回血。营养决定单层${HEALTH_RECOVERY_RULES.minDuration}—${HEALTH_RECOVERY_RULES.maxDuration}秒的时长；满层只补充最早到期的一层，不延长其他层。满血时效果仍独立消退，饥饿时不回血，暂停冻结效果。生命补给、珍兽恩赐保留特殊恢复效果；领主与补给奖励不受成年收益加成影响。`;
}

/**
 * 创建首页海洋图鉴：分类检索、三维标本、奖励效果与生存建议。
 * @param {HTMLButtonElement} trigger 打开图鉴的首页按钮。
 * @returns {{open:Function,close:Function,setRegion:Function,isOpen:boolean}} 对话框控制器；setRegion接收可用海域ID。
 */
export function createOceanGuide(trigger) {
  const dialog = document.createElement("dialog");
  dialog.className = "ocean-guide";
  dialog.id = "ocean-guide";
  dialog.setAttribute("aria-labelledby", "guide-title");
  setMarkup(
    dialog,
    tr`<div class="guide-heading"><div><div class="guide-eyebrow">THE OCEAN ARCHIVE / 海洋档案</div><h2 id="guide-title">海洋图鉴</h2></div><button class="guide-close" autofocus aria-label="关闭海洋图鉴">关闭 <kbd>ESC</kbd></button></div><div class="guide-filters" role="group" aria-label="按档案分类筛选"></div><div class="guide-content"><aside class="guide-sidebar"><label for="guide-search">检索生物与奖励</label><input id="guide-search" type="search" placeholder="生物、奖励或能力" autocomplete="off"><div class="guide-list" aria-label="档案列表"></div></aside><section class="guide-detail" aria-label="当前档案资料"><div class="guide-preview" aria-label="生物三维展示"><span class="guide-specimen-tag">LIVE SPECIMEN / 可拖动旋转</span><div class="guide-variant-controls" role="group" aria-label="预览成年人物" hidden><span>人物外观</span><button type="button" data-human-sex="male" aria-pressed="true">男性</button><button type="button" data-human-sex="female" aria-pressed="false">女性</button></div><div class="guide-reward-display" hidden><div class="guide-eyebrow">OCEAN REWARDS / 海洋奖励</div><div class="guide-reward-orb" aria-hidden="true"><span></span></div><div class="guide-landmark-symbol" aria-hidden="true" hidden></div><b class="guide-reward-effect"></b><small>在海洋中触碰拾取</small></div></div><div class="guide-info" aria-live="polite"></div></section></div><div class="guide-footer">本作生态、幻想生物与海洋奖励<span>← → 切换档案 · 生物可拖动旋转</span></div>`,
  );
  document.body.append(dialog);
  const regionRow = document.createElement("div");
  regionRow.className = "guide-region-row";
  setMarkup(
    regionRow,
    `<label for="guide-region">海域范围</label><select id="guide-region" aria-label="筛选图鉴海域"></select>`,
  );
  dialog.querySelector(".guide-filters").after(regionRow);
  const regionIntro = document.createElement("details");
  regionIntro.className = "guide-region-intro";
  regionRow.after(regionIntro);
  const regionSelect = regionRow.querySelector("select");
  const filters = [
    { id: "all", name: "全部" },
    { id: "rare", name: "专属珍兽" },
    { id: "alien", name: "外星生命" },
    { id: "mythic", name: "神话生灵" },
    { id: "player", name: "可选角色" },
    { id: "reward", name: "海洋奖励" },
    { id: "shoal", name: "小型鱼与鱼群" },
    { id: "hunter", name: "海洋霸主" },
    { id: "ancient", name: "远古巨兽" },
    { id: "lord", name: "深渊领主" },
    { id: "invertebrate", name: "海洋无脊椎" },
    { id: "surface", name: "海面" },
    { id: "human", name: "人类活动" },
    { id: "hazard", name: "海域奇观与危险" },
  ];
  const list = dialog.querySelector(".guide-list"),
    info = dialog.querySelector(".guide-info"),
    preview = dialog.querySelector(".guide-preview"),
    variants = dialog.querySelector(".guide-variant-controls"),
    rewardDisplay = dialog.querySelector(".guide-reward-display"),
    rewardOrb = dialog.querySelector(".guide-reward-orb"),
    landmarkSymbol = dialog.querySelector(".guide-landmark-symbol"),
    input = dialog.querySelector("input");
  let selectedRegion = "hawaii",
    regionScope = "current",
    regionalCatalog = buildOceanCatalog(selectedRegion),
    category = "all",
    selected = OCEAN_CATALOG[0],
    humanSex = "male",
    visible = OCEAN_CATALOG,
    renderer,
    environment,
    graphicsRecovery,
    previewLights,
    scene,
    camera,
    model,
    loop = 0,
    lastTime = 0,
    rotation = 0,
    dragging = false,
    pointerX = 0,
    lastInteraction = 0;
  const modelCache = new Map();
  const textureStatus = document.createElement("button");
  textureStatus.type = "button";
  textureStatus.className = "guide-texture-status";
  textureStatus.hidden = true;
  textureStatus.setAttribute("aria-live", "polite");
  preview.append(textureStatus);
  let textureRequest = 0;
  async function preparePreview(owner, retry = false) {
    const request = ++textureRequest;
    const prepare = owner?.userData.prepareMaterials;
    textureStatus.hidden = !prepare || prepare.state === "ready";
    if (!prepare) return;
    textureStatus.disabled = true;
    textureStatus.textContent = t("正在加载外观…");
    const ready = await prepare({ priority: 20, retry });
    if (request !== textureRequest || owner !== model) return;
    textureStatus.hidden = ready;
    textureStatus.disabled = false;
    textureStatus.textContent = t("外观未加载 · 点击重试");
  }
  textureStatus.addEventListener("click", () => preparePreview(model, true));
  window.addEventListener("online", () => {
    if (dialog.open && model?.visible) preparePreview(model, true);
  });

  function syncRegionControl() {
    const region = REGIONS.find((entry) => entry.id === selectedRegion);
    setMarkup(
      regionSelect,
      tr`<option value="current">${tr`当前海域 · ${region.name}`}</option>${REGIONS.filter(
        (entry) => entry.available,
      )
        .map((entry) => tr`<option value="${entry.id}">${entry.name}</option>`)
        .join("")}<option value="all">全部海域</option>`,
    );
    regionSelect.value = regionScope;
  }
  function setRegion(regionId) {
    if (!REGIONS.some((region) => region.id === regionId && region.available))
      throw new Error(`Unknown guide region: ${regionId}`);
    if (selectedRegion === regionId) return false;
    selectedRegion = regionId;
    regionScope = "current";
    regionalCatalog = buildOceanCatalog(regionId);
    syncRegionControl();
    if (dialog.open) renderList();
    return true;
  }
  syncRegionControl();
  regionSelect.addEventListener("change", () => {
    regionScope = regionSelect.value;
    // 图鉴只切换资料配置；不调用远征选择或重建海域。
    regionalCatalog = buildOceanCatalog(
      regionScope === "current"
        ? selectedRegion
        : regionScope === "all"
          ? undefined
          : regionScope,
    );
    renderList();
  });
  for (const button of variants.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      humanSex = button.dataset.humanSex;
      select(selected);
    });
  }
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const themeQuery = matchMedia("(prefers-color-scheme: dark)");
  const touchQuery = matchMedia("(pointer: coarse)");
  function syncSearchInput() {
    // 触屏只通过海域、分类和条目浏览；姓名以外不提供可唤起键盘的编辑框。
    const touch = touchQuery.matches;
    const wasFocused = document.activeElement === input;
    if (touch) {
      input.blur();
      input.value = "";
    }
    input.disabled = touch;
    input.hidden = touch;
    dialog.querySelector('label[for="guide-search"]').hidden = touch;
    if (dialog.open) {
      renderList();
      if (touch && wasFocused)
        dialog.querySelector(".guide-close").focus({ preventScroll: true });
    }
  }
  touchQuery.addEventListener("change", syncSearchInput);
  syncSearchInput();
  // 系统主题变化只更新现有灯光；不重建模型、环境贴图或动画循环。
  function syncTheme() {
    const dark = themeQuery.matches;
    dialog.dataset.theme = dark ? "dark" : "light";
    if (!renderer || !previewLights) return;
    renderer.toneMappingExposure = dark ? 0.94 : 1;
    scene.environmentIntensity = dark ? 0.42 : 0.35;
    previewLights.fill.color.setHex(dark ? 0xc1dcdf : 0xc9e3e1);
    previewLights.fill.groundColor.setHex(dark ? 0x38505b : 0x677b71);
    previewLights.fill.intensity = dark ? 1.45 : 1.3;
    previewLights.key.color.setHex(dark ? 0xe6eee1 : 0xfff3dc);
    previewLights.key.intensity = dark ? 2.25 : 2.4;
    previewLights.rim.color.setHex(dark ? 0x9ed5e4 : 0x87cbd0);
    previewLights.rim.intensity = dark ? 1.65 : 1.2;
  }
  themeQuery.addEventListener("change", syncTheme);
  syncTheme();
  for (const filter of filters) {
    const button = document.createElement("button");
    button.textContent = t(filter.name);
    button.dataset.category = filter.id;
    button.setAttribute("aria-pressed", String(filter.id === category));
    button.addEventListener("click", () => {
      category = filter.id;
      renderList();
    });
    dialog.querySelector(".guide-filters").append(button);
  }
  function renderList() {
    const regionId = regionScope === "current" ? selectedRegion : regionScope;
    const categories = guideCategoryIds(
      [...regionalCatalog, ...REWARD_CATALOG],
      regionId === "all" ? undefined : regionId,
    );
    // 切换海域后，原分类若已不存在，回到总览，避免留下空列表和隐藏选中态。
    if (!categories.has(category)) category = "all";
    const region = REGIONS.find((r) => r.id === regionId);
    const commonRules = tr`<h4>通用生存规则</h4><p>可被捕食不代表安全：黄色标记表示可捕食但会反击，红色标记表示危险猎手。体长优势不足5米时，猎手仍会追击，并能从侧后方咬伤你。正面用嘴捕获优先结算；至少大出5米后它才不再反击。</p><p>基础营养为游戏数值，实际收益随相对体型和鱼群规则调整；进食提供独立恢复效果并用于成长。</p><p>${feedingProgressionNote()}</p>`;
    setMarkup(
      regionIntro,
      region
        ? tr`<summary>${region.name}<span>${region.objective.difficulty} · ${tr`${region.speciesKinds.length} 种生物`}</span></summary><p>${region.description}</p><p><b>远征目标</b> · ${region.objective.summary}</p><p>${region.objective.food}</p>${commonRules}`
        : tr`<summary>远征海域<span>探索 · 生存 · 独立结局</span></summary><p>选择一个海域，查看它的独有生物、食物层级与胜利条件。可击败的深渊领主击败后本局不再刷新；不死游荡领主不计入通关目标。</p>${commonRules}`,
    );
    for (const filter of filters) {
      const button = dialog.querySelector(`[data-category="${filter.id}"]`);
      if (button) {
        const hadFocus = document.activeElement === button;
        button.hidden = !categories.has(filter.id);
        if (button.hidden && hadFocus)
          dialog.querySelector('[data-category="all"]').focus();
        button.textContent = t(
          regionId === "amazon" && filter.id === "hunter"
            ? "河道猎手"
            : filter.name,
        );
      }
    }
    const search = input.value.trim().toLowerCase();
    // 默认“全部”保留生物总览；输入关键词时，也可直接找到奖励档案。
    const catalog =
      category === "reward"
        ? REWARD_CATALOG
        : category === "all" && search
          ? [...regionalCatalog, ...REWARD_CATALOG]
          : regionalCatalog;
    visible = filterOceanCatalog(catalog, {
      category,
      search,
      regionId:
        regionScope === "current"
          ? selectedRegion
          : regionScope === "all"
            ? undefined
            : regionScope,
    });
    list.replaceChildren();
    for (const button of dialog.querySelectorAll(".guide-filters button"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.category === category),
      );
    for (const group of groupOceanCatalog(visible)) {
      const section = document.createElement("section");
      section.className = "guide-group";
      section.dataset.guideCategory = group.id;
      section.setAttribute("aria-labelledby", `guide-group-${group.id}`);
      const heading = document.createElement("h3");
      heading.className = "guide-group-heading";
      heading.id = `guide-group-${group.id}`;
      setMarkup(
        heading,
        tr`<span>${regionId === "amazon" && group.id === "hunter" ? "河道猎手" : group.name}</span><small>${group.entries.length}</small>`,
      );
      const entries = document.createElement("div");
      entries.className = "guide-group-entries";
      section.append(heading, entries);
      list.append(section);
      for (const entry of group.entries) {
        const button = document.createElement("button");
        button.className = "guide-entry";
        button.dataset.kind = entry.kind;
        button.dataset.catalogId = entry.id;
        button.style.setProperty("--specimen", entry.color);
        setMarkup(
          button,
          tr`<i></i><span><b>${entry.name}</b><small>${entry.role}</small></span><em>${entry.listSize || entry.size}</em>`,
        );
        const landmarkIcon =
          entry.category === "hazard" ? guideLandmarkIconMarkup(entry.id) : "";
        if (landmarkIcon) {
          button.classList.add("is-landmark-entry");
          const marker = button.querySelector("i");
          marker.className = "guide-entry-landmark";
          marker.setAttribute("aria-hidden", "true");
          setMarkup(marker, landmarkIcon);
        }
        button.addEventListener("click", () => select(entry));
        entries.append(button);
      }
    }
    if (!visible.length) {
      list.textContent = t("没有找到档案，试试生物、奖励或能力关键词。");
      setMarkup(info, t("当前筛选无结果。"));
      preview.hidden = true;
      setMarkup(landmarkSymbol, "");
      landmarkSymbol.hidden = true;
      if (model) model.visible = false;
      return;
    }
    select(visible.find((entry) => entry.id === selected.id) || visible[0]);
  }
  function setupRenderer() {
    if (renderer) return;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // 透明画布让CSS展台背景随系统主题切换，避免深色页内残留白色矩形。
      renderer.setClearColor(0x000000, 0);
      scene = new THREE.Scene();
      environment = createEnvironmentCache(() =>
        createMarineEnvironment(renderer),
      );
      scene.environment = environment.select();
      graphicsRecovery = createGraphicsRecovery(renderer.domElement, {
        onLost() {
          environment.invalidate();
          releaseLostSceneResources(renderer, [scene, ...modelCache.values()]);
        },
        async restore(isCurrent) {
          renderer.setRenderTarget(null);
          scene.environment = environment.restore();
          await renderer.compileAsync(scene, camera);
          if (!isCurrent()) return;
          if (renderer.getContext().isContextLost())
            throw Error("Guide context lost during recovery");
          if (dialog.open) renderer.render(scene, camera);
        },
        onError(error) {
          console.error("Guide graphics recovery failed", error);
        },
      });
      previewLights = {
        fill: new THREE.HemisphereLight(),
        key: new THREE.DirectionalLight(),
        rim: new THREE.DirectionalLight(),
      };
      previewLights.key.position.set(4, 6, -5);
      previewLights.rim.position.set(-4, 2, 5);
      scene.add(previewLights.fill, previewLights.key, previewLights.rim);
      syncTheme();
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
      preview.append(renderer.domElement);
    } catch {
      preview.querySelector(".guide-specimen-tag").textContent = t(
        "当前设备无法展示三维标本，仍可阅读资料",
      );
    }
  }
  function showRegionalFacts(entry) {
    // 重选同一档案时setMarkup会复用内容，先清理本轮补充行以免重复。
    for (const detail of info.querySelectorAll(
      ".guide-availability, .guide-extra-fact",
    ))
      detail.remove();
    const availability = document.createElement("div");
    availability.className = "guide-availability";
    const regionNames = REGIONS.filter((region) =>
      entry.regionIds.includes(region.id),
    )
      .map((region) => t(region.name))
      .join(" / ");
    setMarkup(
      availability,
      tr`<small>出现海域</small><span>${regionNames}</span>`,
    );
    info.querySelector(".guide-name-row").after(availability);
    if (!Number.isFinite(entry.nutrition)) return;
    const nutrition = document.createElement("div");
    nutrition.className = "guide-extra-fact";
    setMarkup(
      nutrition,
      tr`<small>基础营养</small><b>${Number(entry.nutrition.toFixed(2))}</b>`,
    );
    const speed = document.createElement("div");
    speed.className = "guide-extra-fact";
    setMarkup(speed, tr`<small>基础游速</small><b>${entry.speed} m/s</b>`);
    const facts = info.querySelector(".guide-facts");
    facts.append(nutrition, speed);
  }
  function select(entry) {
    selected = entry;
    for (const button of list.querySelectorAll("button")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.catalogId === entry.id),
      );
      if (button.dataset.catalogId === entry.id) {
        // 只修正档案列表的滚动，不把手机资料页或标本展台拉走。
        const row = button.getBoundingClientRect();
        const bounds = list.getBoundingClientRect();
        if (list.scrollWidth > list.clientWidth) {
          if (row.right > bounds.right)
            list.scrollLeft += row.right - bounds.right;
          else if (row.left < bounds.left)
            list.scrollLeft += row.left - bounds.left;
        }
        if (list.scrollHeight > list.clientHeight) {
          if (row.bottom > bounds.bottom)
            list.scrollTop += row.bottom - bounds.bottom;
          else if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
        }
      }
    }
    dialog.style.setProperty("--specimen", entry.color);
    preview.hidden = false;
    const isHazard = entry.category === "hazard";
    const landmarkIcon = isHazard ? guideLandmarkIconMarkup(entry.id) : "";
    const isReward = guideUsesStaticPreview(entry);
    preview.classList.toggle("is-landmark", Boolean(landmarkIcon));
    landmarkSymbol.hidden = !landmarkIcon;
    rewardOrb.hidden = Boolean(landmarkIcon);
    setMarkup(landmarkSymbol, landmarkIcon);
    const isPerson = ["swimmer", "diver"].includes(entry.kind);
    variants.hidden = !isPerson;
    preview.classList.toggle("has-variants", isPerson);
    for (const button of variants.querySelectorAll("button"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.humanSex === humanSex),
      );
    preview.classList.toggle("is-reward", isReward);
    preview.setAttribute(
      "aria-label",
      t(
        isHazard
          ? [entry.name, t("海域奇观与危险")].join(" · ")
          : isReward
            ? tr`${entry.name}奖励标识`
            : isPerson
              ? tr`${entry.name} · ${humanSex === "female" ? "女性" : "男性"}模型`
              : "生物三维展示",
      ),
    );
    rewardDisplay.hidden = !isReward;
    dragging = false;
    if (isReward) {
      const effect = entry.effect || entry.ability || entry.role || entry.name;
      textureRequest++;
      textureStatus.hidden = true;
      if (model) model.visible = false;
      rewardDisplay.querySelector(".guide-eyebrow").textContent = t(
        isHazard ? "海域奇观与危险" : "OCEAN REWARDS / 海洋奖励",
      );
      rewardDisplay.querySelector("small").textContent = t(
        isHazard ? entry.habitat : "在海洋中触碰拾取",
      );
      rewardDisplay.querySelector(".guide-reward-orb span").textContent = t(
        entry.symbol,
      );
      rewardDisplay.querySelector(".guide-reward-effect").textContent =
        t(effect);
      setMarkup(
        info,
        tr`<div class="guide-eyebrow">${entry.latin}</div><div class="guide-name-row"><h3>${entry.name}</h3><span>${entry.role}</span></div><div class="guide-facts"><div><small>持续时间</small><b>${entry.size}</b></div><div><small>获取方式</small><b>触碰拾取</b></div></div><h4>${effect}</h4><p>${entry.text}</p><div class="guide-advice"><b>使用建议</b><p>${entry.counter}</p></div>`,
      );
      if (isHazard)
        setMarkup(
          info,
          tr`<div class="guide-eyebrow">${entry.latin}</div><div class="guide-name-row"><h3>${entry.name}</h3><span>${entry.role}</span></div><h4>${effect}</h4><p>${entry.text}</p><div class="guide-advice"><b>生存建议</b><p>${entry.counter}</p></div>`,
        );
      showRegionalFacts(entry);
      return;
    }
    const combat =
      entry.combat ||
      (entry.category === "lord"
        ? tr`${entry.damageTarget === "eye" ? tr`25米可交战 · ${entry.requiredHits}次分轮眼部命中。只有投石后的收势期，攻击真实独眼才会造成伤害；身体和侧背均不受伤。咬击、鱼雷与尸爆共享每轮一次的眼部窗口，命中后需脱离。` : entry.counterHabitat ? tr`25米可交战 · 只在落水或水中咆哮收势时开放反击。岸上、枝头和跃动中都受保护；三次分轮命中即可击败。` : entry.counterPhases ? tr`25米可交战 · ${entry.requiredHits}次分轮反击。只有技能后的收势期能伤到本体，正面命中也有效。每轮最多一次，咬击与鱼雷共用；实体阻挡穿行，命中后需脱离。` : tr`25米可交战 · ${entry.requiredHits}次独立命中。身体侧面、背部是弱点；攻击后的收势期，正面咬中身体也有效。每轮最多一次有效伤害，需等下一轮技能结束再进攻；鱼雷共用这个间隔。身体会阻挡穿行，命中后需脱离再接近。`} · ${tr`每次有效咬击恢复${BOSS_BITE_HUNGER}点饱食（不超过当前上限），不额外回血或成长；击败奖励另计。`}`
        : entry.category === "player"
          ? tr`巡游 ${characterMovement(entry.characterId).cruiseSpeed} m/s · 冲刺 ${characterMovement(entry.characterId).sprintSpeed} m/s`
          : entry.role);
    const victoryReward =
      entry.category === "lord" && !entry.unkillable
        ? tr`<p class="guide-recovery">击败领主后生命立即补满，原有印记与成长奖励保留。</p>`
        : entry.trackingNote
          ? tr`<p class="guide-recovery">${entry.trackingNote}</p>`
          : "";
    const survival =
      entry.category === "player"
        ? tr`<div class="guide-advice guide-survival"><b>成长与深潜</b><p>幼年先在安全浅滩补给；体型越大，小鱼的营养与成长收益越低，逐步转向外礁中型猎物和深海巨兽。</p><p>${feedingProgressionNote()}</p><p>${tr`显示深度${HUNGER_RULES.shallowDepth * WORLD.displayDepthScale}米内没有深水加成；到${HUNGER_RULES.fullDepth * WORLD.displayDepthScale}米，3米幼年消耗为浅海的${1 + HUNGER_RULES.maxDepthBonus + HUNGER_RULES.juvenileDepthBonus}倍，${HUNGER_RULES.acclimatedLength}米及以上为${1 + HUNGER_RULES.maxDepthBonus}倍，中间平滑变化。深潜前吃饱，空体力不扣生命；饱食耗尽才会失血，回浅海会降低消耗。`}</p></div>`
        : "";
    const abilities =
      entry.category === "player"
        ? tr`<div class="guide-player-skills"><section class="guide-player-skill" data-skill-type="active"><span class="guide-skill-type">主动技能</span><h4>${entry.activeSkill.name}</h4><p>${entry.activeSkill.description}</p><small class="guide-skill-cooldown">${entry.activeSkill.cooldown > 0 ? tr`冷却${entry.activeSkill.cooldown}秒` : "无冷却"} · ${"J / 手机技能键"}</small></section><section class="guide-player-skill" data-skill-type="passive"><span class="guide-skill-type">被动技能</span><h4>${entry.passiveSkill.name}</h4><p>${entry.passiveSkill.description}</p></section></div>`
        : renderCreatureSkillCards(entry);
    const background = entry.background
      ? tr`<section class="guide-background"><h4>${entry.backgroundType}</h4><p>${entry.background}</p></section>`
      : "";
    const behavior = ["player", "rare"].includes(entry.category)
      ? ""
      : tr`<h4>${entry.skills?.length ? "遭遇与习性" : entry.ability}</h4><p>${entry.text}</p>`;
    setMarkup(
      info,
      tr`<div class="guide-eyebrow">${entry.latin}</div><div class="guide-name-row"><h3>${entry.name}</h3><span>${entry.role}</span></div><div class="guide-facts"><div><small>本作尺度</small><b>${entry.size}</b></div><div><small>活动水层</small><b>${entry.habitat}</b></div></div>${entry.category === "player" && entry.appearance ? tr`<p class="guide-appearance">${entry.appearance}</p>` : ""}${entry.unkillable ? background : ""}${abilities}${entry.unkillable ? "" : background}${behavior}<div class="guide-advice"><b>生存建议</b><p>${entry.counter}</p></div><small class="guide-combat">${combat}</small>${entry.category === "lord" && !entry.unkillable && entry.damageTarget === "eye" ? tr`<p class="guide-recovery">${tr`定点巨人在收势期仍可能近身戒备：预警${LORD_RECOVERY.warning}秒后，反击锁定的正前方120度，单轮最多一次。改变深度或离开标记避开；戒备不关闭真实眼部窗口，身体仍没有破绽。`}</p>` : ""}${entry.category === "lord" && !entry.unkillable && entry.damageTarget !== "eye" ? tr`<p class="guide-recovery">${tr`收势时领主仍会绕位，命中后加快重整。近身戒备先预警${LORD_RECOVERY.warning}秒，再反击锁定的正面120度，每轮最多一次。绕到侧背或升降离开标记，咬中后及时脱离；戒备不关闭本轮身体破绽。`}</p>` : ""}${victoryReward}${survival}${entry.realSize ? tr`<div class="guide-advice"><b>生态注记</b><p>${entry.realSize} ${entry.habitatNote || ""}</p></div>` : ""}`,
    );
    showRegionalFacts(entry);
    if (!renderer) return;
    if (model) scene.remove(model);
    const modelKey = isPerson ? tr`${entry.kind}_${humanSex}` : entry.kind;
    model = modelCache.get(modelKey);
    rotation = 0.2;
    if (!model) {
      // 每种标本只创建一次，避免重复选择时累积非共享的GPU几何缓冲。
      model =
        entry.kind === "bermuda_caldera_titan"
          ? createBermudaTitanGuideModel({
              reducedMotion: reduceMotion,
              onGeometry(owner) {
                if (model === owner) resize();
              },
            })
          : entry.category === "human"
            ? createHumanModel(entry.kind, 1, humanSex)
            : createCreature(entry.kind, 1, 24);
      model.rotation.y = rotation;
      const box = new THREE.Box3().setFromObject(model);
      model.position.sub(box.getCenter(new THREE.Vector3()));
      modelCache.set(modelKey, model);
    }
    preparePreview(model);
    model.rotation.y = rotation;
    model.visible = true;
    scene.add(model);
    resize();
  }
  function resize() {
    if (
      !renderer ||
      !model ||
      !dialog.open ||
      preview.hidden ||
      guideUsesStaticPreview(selected)
    )
      return;
    const width = preview.clientWidth,
      // 人物切换有独立底部槽位，不覆盖模型，也不新增画布或动画循环。
      height = preview.clientHeight - (variants.hidden ? 0 : 58);
    if (!width || !height) return;
    renderer.setSize(width, height);
    const aspect = width / height;
    const size = new THREE.Box3()
      .setFromObject(model)
      .getSize(new THREE.Vector3());
    const fit = model.userData.guideFit;
    const half = fit
      ? Math.max(fit.halfHeight, fit.halfWidth / aspect)
      : Math.max(
          0.33,
          size.y * 0.75,
          size.length() * 0.23,
          0.6 / aspect,
          (model.userData.guideRadius || 0) / Math.min(1, aspect),
        );
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.position.set(3, 1, -2.5);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  function frame(now) {
    if (!dialog.open) return;
    const dt = Math.min((now - lastTime) / 1000, 0.04);
    lastTime = now;
    if (
      !graphicsRecovery?.pending &&
      model?.visible &&
      renderer &&
      !guideUsesStaticPreview(selected)
    ) {
      if (!dragging && !reduceMotion && now - lastInteraction > 1200)
        rotation += dt * 0.14;
      model.rotation.y = rotation;
      model.userData.animate?.(now / 1000, 0.5);
      renderer.render(scene, camera);
    }
    loop = requestAnimationFrame(frame);
  }
  function open() {
    if (dialog.open) return;
    dialog.showModal();
    setupRenderer();
    renderList();
    lastTime = performance.now();
    loop = requestAnimationFrame(frame);
    dialog.querySelector(".guide-close").focus({ preventScroll: true });
  }
  function close() {
    dialog.close();
  }
  onLanguageChange(() => {
    const selectedId = selected.id;
    regionalCatalog = buildOceanCatalog(
      regionScope === "current"
        ? selectedRegion
        : regionScope === "all"
          ? undefined
          : regionScope,
    );
    selected =
      [...regionalCatalog, ...REWARD_CATALOG].find(
        (entry) => entry.id === selectedId,
      ) || OCEAN_CATALOG[0];
    for (const filter of filters) {
      dialog.querySelector(`[data-category="${filter.id}"]`).textContent = t(
        filter.name,
      );
    }
    translateDOM(dialog);
    syncRegionControl();
    if (dialog.open) renderList();
  });
  trigger.addEventListener("click", open);
  dialog.querySelector(".guide-close").addEventListener("click", close);
  dialog.addEventListener("close", () => {
    cancelAnimationFrame(loop);
    dragging = false;
    trigger.focus();
  });
  input.addEventListener("input", renderList);
  dialog.addEventListener("keydown", (event) => {
    if (
      event.target === input ||
      event.target === regionSelect ||
      event.target.closest(".guide-variant-controls") ||
      !["ArrowLeft", "ArrowRight"].includes(event.key) ||
      !visible.length
    )
      return;
    event.preventDefault();
    select(
      visible[
        (visible.indexOf(selected) +
          (event.key === "ArrowRight" ? 1 : visible.length - 1)) %
          visible.length
      ],
    );
  });
  preview.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    if (
      guideUsesStaticPreview(selected) ||
      event.target.closest(".guide-variant-controls")
    )
      return;
    dragging = true;
    pointerX = event.clientX;
    preview.setPointerCapture(event.pointerId);
  });
  preview.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    rotation += (event.clientX - pointerX) * 0.008;
    pointerX = event.clientX;
    lastInteraction = performance.now();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    preview.addEventListener(event, () => {
      dragging = false;
    });
  new ResizeObserver(resize).observe(preview);
  window.addEventListener("pagehide", (event) => {
    // 图鉴关闭保留模型和环境缓存；页面真正离开时释放独立的反射渲染目标。
    if (!event.persisted) {
      themeQuery.removeEventListener("change", syncTheme);
      touchQuery.removeEventListener("change", syncSearchInput);
      graphicsRecovery?.dispose();
      environment?.dispose();
      for (const cachedModel of modelCache.values()) {
        cachedModel.userData.disposeLocalMotion?.();
        disposePenglaiTigerMotion(cachedModel);
      }
    }
  });
  return {
    // 仅开发环境提供只读预览引用，用实际图鉴渲染完整动作周期。
    ...(import.meta.env.DEV
      ? { inspectPreview: () => ({ model, renderer, scene, camera }) }
      : {}),
    open,
    close,
    setRegion,
    get isOpen() {
      return dialog.open;
    },
  };
}
