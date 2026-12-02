import {
  AMAZON_BIOMES,
  AMAZON_LAYOUT,
  amazonIslandBounds,
} from "./amazon_config.js";
import { EUROPA_HABITATS, europaWorldY } from "./europa_config.js";
import * as THREE from "three";
import { getZone } from "./simulation.js";
import { atlantisDistrict } from "./atlantis_city_plan.js";
import { BERMUDA_CAVE_SITES } from "./bermuda_cave_config.js";

const ATLANTIS_ZONES = {
  reef: {
    name: "月辉浅滩",
    code: "MOONLIT LAGOON",
    description: "在月光下的安全鱼群中成长，再前往沉没城区。",
  },
  twilight: {
    name: "沉没外城",
    code: "SUNKEN OUTSKIRTS",
    description: "穿过残墙与列柱，寻找更大的猎物。",
  },
  abyss: {
    name: "波塞冬古城",
    code: "CITY OF POSEIDON",
    description:
      "沿珠光探索古城住宅与波塞冬神殿，穿过祭殿中央的开口进入地宫；留意克拉肯。",
  },
  hadal: {
    name: "星渊裂谷",
    code: "STARLESS RIFT",
    description: "离开城中光源便是暗渊，记得预留返程补给。",
  },
};

/** 海域仅改变区域展示，深度阈值与饥饿计算仍由共享规则决定。 */
export function regionZone(regionId, depth, position = null) {
  const zone = getZone(depth);
  if (regionId === "odyssey") {
    const row =
      depth < 60
        ? ["伊萨卡浅湾", "ITHACAN SHALLOWS"]
        : depth < 310
          ? ["海妖花园", "NEREID GARDENS"]
          : depth < 670
            ? ["断桅遗迹", "BROKEN-MAST RUINS"]
            : depth < 980
              ? ["六首峡口", "SIX-HEADED STRAIT"]
              : ["吞潮深潭", "TIDE-SWALLOWING BASIN"];
    return {
      ...zone,
      name: row[0],
      code: row[1],
      description:
        "沿贝园与古代航路成长；先击败守卫，再转动石盘连接全部四个风纹，到试潮石验证。每解一门，水下风神像升起一级。",
    };
  }
  if (
    regionId === "penglai" &&
    position?.z < -820 &&
    position.z > -1280 &&
    Math.abs(position.x) < 330 &&
    position.y < -65
  )
    return {
      ...zone,
      name: "玄冥深潭",
      code: "XUANMING DEEP BASIN",
      description:
        "道观北侧是玄冥深潭，岸边驮碑石龟面向道观；下潜寻找玄武，留意深处巡游的寒潭虎蛟。",
    };
  if (regionId === "penglai")
    return {
      ...zone,
      name:
        !position || position.z > -150
          ? "莲池育幼湾"
          : position.y < 4
            ? "蓬莱莲池"
            : position.y > 230
              ? "九霄云海"
              : "桃林仙山",
      code:
        !position || position.z > -150
          ? "LOTUS NURSERY"
          : position.y < 4
            ? "LOTUS WATERS"
            : position.y > 230
              ? "CELESTIAL CLOUDS"
              : "PEACH MOUNTAINS",
      description:
        "在浅水与云海间自由游动，寻找神话生灵；25米后挑战四神兽与御剑真君。",
    };
  if (regionId === "amazon") {
    const bounds = position && amazonIslandBounds(position.z);
    const underIsland =
      bounds &&
      position.x > bounds.left &&
      position.x < bounds.right &&
      depth > 38;
    let id = "nursery";
    if (position && position.z <= -150) {
      const basin = AMAZON_LAYOUT.basins.find(
        (site) =>
          Math.hypot(
            (position.x - site.home[0]) / (site.outerHalfWidth + 20),
            (position.z - site.z) / site.outerHalfLength,
          ) < 1 && depth > -site.home[1] - 120,
      );
      const loop = AMAZON_LAYOUT.sidePools.find((site) => {
        const biomeId = site.side < 0 ? "west_oxbow" : "east_loop";
        const anchor = AMAZON_BIOMES.find((b) => b.id === biomeId).anchor;
        return (
          Math.hypot(
            (position.x - anchor[0]) / 130,
            (position.z - site.z) / site.halfLength,
          ) < 1
        );
      });
      id = basin
        ? {
            thunderbarbel: "root_vault",
            yacumama: "serpent_pool",
            rootjaw: "rootjaw_pool",
          }[basin.kind]
        : position.z < -2200
          ? "backwater"
          : loop
            ? loop.side < 0
              ? "west_oxbow"
              : "east_loop"
            : underIsland
              ? "root_vault"
              : position.x < 0
                ? "roots"
                : "floodforest";
    }
    const biome = AMAZON_BIOMES.find((b) => b.id === id);
    return {
      ...zone,
      name: biome.name,
      code: {
        nursery: "WATER-LILY NURSERY",
        roots: "ROOTBOUND MEANDERS",
        floodforest: "FLOODED FOREST",
        root_vault: "STORMWATER ROOT HALL",
        west_oxbow: "DROWNED OXBOW",
        east_loop: "BLACKWATER LOOP",
        backwater: "DISTANT BACKWATER",
        serpent_pool: "SERPENT POOL",
        rootjaw_pool: "ROOTJAW BASIN",
      }[id],
      description:
        "沿沉根与鱼群深入曲流，四条根拱横道连接分汊；浑水河湾藏有猎手，宽阔深潭留出绕行与反击空间。",
    };
  }
  if (regionId === "europa") {
    const index =
      depth < -europaWorldY(-60)
        ? 0
        : depth < -europaWorldY(-180)
          ? 1
          : depth < -europaWorldY(-400)
            ? 2
            : depth < -europaWorldY(-650)
              ? 3
              : 4;
    return {
      ...zone,
      name: EUROPA_HABITATS[index].name,
      code: [
        "ICE CRADLE",
        "BRINE ARCHES",
        "SUSPENDED GARDEN",
        "THERMAL BASIN",
        "WEAVER’S HOLLOW",
      ][index],
      description: "冰下幻想生态；沿盐脉、悬生群落与热泉寻找食物。",
    };
  }
  if (regionId === "mariana") {
    const row =
      depth < 80
        ? [
            "珍珠浅棚",
            "PACIFIC SHELF",
            "从15米起步，沿岩壁寻找大鱼；首层深水有三头巨龙。",
          ]
        : depth < 650
          ? [
              "三首浮雕岩谷",
              "THREE-HEAD CANYON",
              "沿三首浮雕与岩廊寻找大鱼，25米后挑战海德拉。",
            ]
          : depth < 1000
            ? [
                "回声穹窟",
                "ECHO VAULT",
                "穿过回声穹窟，留意巨型鱼龙；下潜前补足饥饿。",
              ]
            : depth < 1375
              ? [
                  "紫晶化石花园",
                  "VIOLET FOSSIL GARDEN",
                  "紫晶与化石标记第三层，沿已开启的通道退回补给。",
                ]
              : depth < 2150
                ? [
                    "巨柱裂渊",
                    "GIANT-COLUMN CHASM",
                    "巨柱之间有绕行岩廊，先补给再挑战最后的守卫。",
                  ]
                : [
                    "海盗藏宝地",
                    "THE CAPTAIN’S HOARD",
                    "循海盗旗抵达海沟藏宝地，突破四关并成长至30米即可获胜。",
                  ];
    return { ...zone, name: row[0], code: row[1], description: row[2] };
  }
  if (regionId === "bermuda" && position && depth > 45) {
    const cave = BERMUDA_CAVE_SITES.find((site) => {
      const dx = position.x - site.x,
        dz = position.z - site.z,
        c = Math.cos(site.yaw),
        s = Math.sin(site.yaw),
        x = dx * c - dz * s,
        z = dx * s + dz * c;
      return (
        Math.abs(x) < site.width / 2 + 24 &&
        Math.abs(z) < site.depth / 2 + 24 &&
        position.y < site.floorMax + site.height + 24 &&
        position.y > site.floorMin - 12
      );
    });
    if (cave)
      return {
        ...zone,
        name: cave.name,
        code: cave.code,
        description: cave.description,
      };
    const district =
      position.z < -1180
        ? [
            "南境残骸盆地",
            "SOUTHERN WRECK BASIN",
            "货船残骸与缆机标记南部回环，补给后再挑战深渊领主。",
          ]
        : position.x < -300 && position.z < -200
          ? [
              "西境礁廊",
              "WESTERN REEF CORRIDOR",
              "沿双礁门绕行，礁外鱼群连接沉船西侧与深水航路。",
            ]
          : position.x > 300 && position.z < -200
            ? [
                "东境失踪航路",
                "EASTERN LOST-FLIGHT ROUTE",
                "失踪机群散落在东侧坡面，沿鱼群继续向南探索。",
              ]
            : null;
    if (district)
      return {
        ...zone,
        name: district[0],
        code: district[1],
        description: district[2],
      };
  }
  if (regionId === "bermuda")
    return {
      ...zone,
      ...{
        reef: {
          name: "风暴礁湾",
          code: "SHELTERED REEF",
          description: "在安全礁湾成长，外海各水层都藏着危险。",
        },
        twilight: {
          name: "迷雾外海",
          code: "STORMBOUND SEA",
          description: "表层海德拉、幽灵炮击与旋风阻断航路。",
        },
        abyss: {
          name: "失落邮轮",
          code: "THE LOST LINER",
          description: "从破口和中庭进入沉船，警惕外围的巨兽。",
        },
        hadal: {
          name: "百慕大深沟",
          code: "BERMUDA TRENCH",
          description: "远古猎手与深渊领主分守幽暗海沟。",
        },
      }[zone.id],
    };
  if (regionId !== "atlantis") return zone;
  // 地理城区独立于饥饿深度分带；浅水上方仍使用海洋分带名称。
  const district =
    position && depth > 75 ? atlantisDistrict(position.x, position.z) : null;
  if (district)
    return {
      ...zone,
      ...ATLANTIS_ZONES[zone.id],
      name: district.name,
      code: district.en,
    };
  return { ...zone, ...ATLANTIS_ZONES[zone.id] };
}

/** 城市主体拥有常驻照明，外城暗巷保留深海明暗对比。 */
export function cityLightBlend(position) {
  const lateral =
    1 - THREE.MathUtils.smoothstep(Math.abs(position.x), 215, 292);
  const longitudinal =
    THREE.MathUtils.smoothstep(-position.z, 85, 155) *
    (1 - THREE.MathUtils.smoothstep(-position.z, 1030, 1135));
  const avenue = 1 - THREE.MathUtils.smoothstep(Math.abs(position.x), 95, 215);
  const depth = THREE.MathUtils.smoothstep(-position.y, 100, 240);
  return lateral * longitudinal * depth * (0.65 + 0.35 * avenue);
}
