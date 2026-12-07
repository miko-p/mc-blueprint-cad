import type { BlockCategory, BlockShape } from "./blocks";

const WORD_ZH: Record<string, string> = {
  // Colors
  white: "白色",
  orange: "橙色",
  magenta: "品红色",
  light_blue: "淡蓝色",
  yellow: "黄色",
  lime: "黄绿色",
  pink: "粉红色",
  gray: "灰色",
  light_gray: "淡灰色",
  cyan: "青色",
  purple: "紫色",
  blue: "蓝色",
  brown: "棕色",
  green: "绿色",
  red: "红色",
  black: "黑色",
  // Modifiers
  waxed: "涂蜡",
  exposed: "斑驳",
  weathered: "锈蚀",
  oxidized: "氧化",
  polished: "磨制",
  chiseled: "雕纹",
  cracked: "裂纹",
  mossy: "苔",
  smooth: "平滑",
  cut: "切制",
  stripped: "去皮",
  cobbled: "圆石",
  dark: "深色",
  pale: "苍白",
  infested: "虫蚀",
  gilded: "镶金",
  crying: "哭泣",
  budding: "发芽",
  tinted: "遮光",
  stained: "染色",
  glazed: "带釉",
  packed: "压制",
  coarse: "砂",
  rooted: "缠根",
  petrified: "石化",
  heavy: "重质",
  light: "轻质",
  weighted: "测重",
  powered: "动力",
  detector: "探测",
  activator: "激活",
  sticky: "粘性",
  dead: "失活",
  // Woods & Materials
  oak: "橡木",
  spruce: "云杉",
  birch: "白桦",
  jungle: "丛林木",
  acacia: "金合欢",
  mangrove: "红树",
  cherry: "樱花",
  bamboo: "竹",
  crimson: "绯红木",
  warped: "诡异木",
  stone: "石头",
  cobblestone: "圆石",
  andesite: "安山岩",
  diorite: "闪长岩",
  granite: "花岗岩",
  deepslate: "深板岩",
  blackstone: "黑石",
  basalt: "玄武岩",
  tuff: "凝灰岩",
  calcite: "方解石",
  dripstone: "滴水石",
  sandstone: "砂岩",
  quartz: "石英",
  prismarine: "海晶石",
  purpur: "紫珀",
  nether: "下界",
  end: "末地",
  obsidian: "黑曜石",
  copper: "铜",
  iron: "铁",
  gold: "金",
  diamond: "钻石",
  emerald: "绿宝石",
  lapis: "青金石",
  coal: "煤炭",
  redstone: "红石",
  netherite: "下界合金",
  amethyst: "紫水晶",
  mud: "泥",
  clay: "粘土",
  brick: "红砖",
  bricks: "砖",
  tile: "瓦",
  tiles: "瓦",
  sand: "沙子",
  gravel: "沙砾",
  dirt: "泥土",
  grass: "草",
  moss: "苔藓",
  snow: "雪",
  ice: "冰",
  magma: "岩浆",
  soul: "灵魂",
  sculk: "幽匿",
  coral: "珊瑚",
  sponge: "海绵",
  honey: "蜂蜜",
  slime: "粘液",
  bone: "骨",
  hay: "干草",
  kelp: "海带",
  mushroom: "蘑菇",
  pumpkin: "南瓜",
  melon: "西瓜",
  bamboo_mosaic: "竹马赛克",
  // Suffixes / Types
  planks: "木板",
  log: "原木",
  wood: "木",
  stem: "菌柄",
  hyphae: "菌核",
  leaves: "树叶",
  sapling: "树苗",
  stairs: "楼梯",
  slab: "台阶",
  wall: "墙",
  fence: "栅栏",
  gate: "门",
  door: "门",
  trapdoor: "活板门",
  button: "按钮",
  pressure: "压力",
  plate: "板",
  carpet: "地毯",
  wool: "羊毛",
  concrete: "混凝土",
  powder: "粉末",
  terracotta: "陶瓦",
  glass: "玻璃",
  pane: "板",
  bars: "栏杆",
  chain: "锁链",
  lantern: "灯笼",
  torch: "火把",
  lamp: "灯",
  bulb: "灯",
  grate: "格栅",
  rod: "烛",
  candle: "蜡烛",
  bed: "床",
  banner: "旗帜",
  shulker: "潜影",
  box: "盒",
  sign: "告示牌",
  hanging: "悬挂式",
  rail: "铁轨",
  ore: "矿石",
  pillar: "柱",
  block: "块",
  chest: "箱子",
  barrel: "木桶",
  furnace: "熔炉",
  anvil: "铁砧",
  cauldron: "炼药锅",
  bookshelf: "书架",
  piston: "活塞",
  observer: "侦测器",
  dropper: "投掷器",
  dispenser: "发射器",
  hopper: "漏斗",
  repeater: "中继器",
  comparator: "比较器",
  lever: "拉杆",
  sensor: "感测体",
  pot: "陶罐",
  flower: "花",
  tulip: "郁金香",
  orchid: "兰花",
  poppy: "罂粟",
  dandelion: "蒲公英",
  fern: "蕨",
  vines: "藤蔓",
  azalea: "杜鹃",
  blossom: "花",
  froglight: "蛙明灯",
  ochre: "赭黄",
  pearlescent: "珠光",
  verdant: "青翠",
};

/**
 * Fallback Chinese translator for Minecraft block IDs when official zh_cn.json is unavailable.
 * Handles compound multi-word phrases (e.g. dark_oak, light_blue, stone_brick) cleanly.
 */
export function translateBlockIdToZh(blockId: string): string {
  const stem = blockId.replace("minecraft:", "");
  // Normalize known multi-word tokens first
  const normalized = stem
    .replace(/^light_blue_/, "light_blue|")
    .replace(/^light_gray_/, "light_gray|")
    .replace(/dark_oak/g, "dark|oak")
    .replace(/pale_oak/g, "pale|oak")
    .replace(/stone_brick/g, "stone|bricks")
    .replace(/fence_gate/g, "fence|gate")
    .replace(/pressure_plate/g, "pressure|plate")
    .replace(/shulker_box/g, "shulker|box")
    .replace(/glazed_terracotta/g, "glazed|terracotta")
    .replace(/stained_glass_pane/g, "stained|glass|pane")
    .replace(/stained_glass/g, "stained|glass")
    .replace(/concrete_powder/g, "concrete|powder")
    .replace(/hanging_sign/g, "hanging|sign");

  const tokens = normalized.split(/[|_]/).filter(Boolean);
  let translatedCount = 0;
  const parts = tokens.map((tok) => {
    const zh = WORD_ZH[tok];
    if (zh) {
      translatedCount++;
      return zh;
    }
    return tok;
  });

  if (translatedCount === 0) {
    return stem.replace(/_/g, " ");
  }
  return parts
    .join("")
    .replace(/石头砖/g, "石砖")
    .replace(/深色橡木/g, "深色橡木")
    .replace(/栅栏门/g, "栅栏门");
}

/**
 * Maps any Minecraft block ID + inferred shape into Minecraft Creative-Mode categories.
 */
export function classifyBlockCategory(
  blockId: string,
  shape?: BlockShape
): BlockCategory {
  const stem = blockId.replace("minecraft:", "");

  if (shape === "stairs" || shape === "slab") {
    return "楼梯与台阶";
  }

  if (
    shape === "lantern" ||
    shape === "torch" ||
    stem.includes("lantern") ||
    stem.includes("froglight") ||
    stem.includes("glowstone") ||
    stem.includes("shroomlight") ||
    stem.includes("redstone_lamp") ||
    stem.includes("copper_bulb") ||
    stem === "end_rod" ||
    stem === "beacon" ||
    stem === "jack_o_lantern" ||
    stem.includes("campfire")
  ) {
    return "照明与灯具";
  }

  if (
    shape === "button" ||
    shape === "pressure_plate" ||
    shape === "rail" ||
    stem.includes("redstone") ||
    stem.includes("piston") ||
    stem.includes("observer") ||
    stem.includes("repeater") ||
    stem.includes("comparator") ||
    stem.includes("dropper") ||
    stem.includes("dispenser") ||
    stem.includes("hopper") ||
    stem === "lever" ||
    stem === "tnt" ||
    stem === "target" ||
    stem === "note_block" ||
    stem === "daylight_detector" ||
    stem === "tripwire_hook" ||
    stem === "crafter" ||
    stem.includes("sculk_sensor") ||
    stem === "calibrated_sculk_sensor" ||
    stem === "sculk_shrieker"
  ) {
    return "红石与机关";
  }

  if (
    shape === "door" ||
    shape === "trapdoor" ||
    shape === "fence" ||
    shape === "fence_gate" ||
    shape === "wall" ||
    shape === "pane" ||
    shape === "rod" ||
    stem.includes("sign") ||
    stem === "ladder" ||
    stem === "scaffolding" ||
    stem.includes("grate")
  ) {
    return "门窗栏杆与饰件";
  }

  if (
    shape === "carpet" ||
    stem.includes("wool") ||
    stem.includes("concrete") ||
    stem.includes("terracotta") ||
    stem.includes("stained_glass") ||
    stem === "glass" ||
    stem === "tinted_glass" ||
    stem.endsWith("_bed") ||
    stem.endsWith("_banner") ||
    stem.includes("shulker_box") ||
    stem.includes("candle")
  ) {
    return "染色方块";
  }

  if (
    stem.includes("furnace") ||
    stem.includes("crafting_table") ||
    stem.includes("chest") ||
    stem.includes("barrel") ||
    stem.includes("anvil") ||
    stem.includes("bookshelf") ||
    stem.includes("cauldron") ||
    stem.includes("table") ||
    stem === "smoker" ||
    stem === "loom" ||
    stem === "stonecutter" ||
    stem === "grindstone" ||
    stem === "brewing_stand" ||
    stem === "composter" ||
    stem === "bell" ||
    stem === "jukebox" ||
    stem === "lectern" ||
    stem === "lodestone" ||
    stem === "respawn_anchor" ||
    stem === "decorated_pot" ||
    stem === "beehive" ||
    stem === "bee_nest"
  ) {
    return "功能与工作台";
  }

  if (
    shape === "cross" ||
    stem.includes("leaves") ||
    stem.includes("sapling") ||
    stem.includes("grass") ||
    stem.includes("dirt") ||
    stem.includes("moss") ||
    stem.includes("sand") && !stem.includes("sandstone") ||
    stem.includes("gravel") ||
    stem.includes("ice") ||
    stem.includes("snow") ||
    stem.includes("coral") ||
    stem.includes("mushroom") ||
    stem.includes("ore") ||
    stem.includes("amethyst") ||
    stem.includes("sculk") ||
    stem.includes("sponge") ||
    stem.includes("flower") ||
    stem.includes("tulip") ||
    stem.includes("azalea") ||
    stem.includes("vine") ||
    stem.includes("kelp") ||
    stem.includes("pumpkin") ||
    stem.includes("melon") ||
    stem.includes("cactus") ||
    stem === "water" ||
    stem === "podzol" ||
    stem === "mycelium" ||
    stem === "mud" ||
    stem === "clay" ||
    stem === "bone_block" ||
    stem === "hay_block"
  ) {
    return "自然与植物";
  }

  return "建筑方块";
}
