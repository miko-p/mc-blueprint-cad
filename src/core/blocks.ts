import { parseBlockState } from "./blockStates";
import { classifyBlockCategory, translateBlockIdToZh } from "./blockTranslator";
import type { DiscoveredBlockMeta } from "./tauriBridge";

export type BlockShape =
  | "cube"
  | "stairs"
  | "slab"
  | "pillar"
  | "lantern"
  | "rod"
  | "torch"
  | "wall"
  | "fence"
  | "fence_gate"
  | "trapdoor"
  | "door"
  | "button"
  | "pressure_plate"
  | "pane"
  | "carpet"
  | "rail"
  | "cross";

export interface BlockTextures {
  all?: string;
  top?: string;
  bottom?: string;
  side?: string;
}

export type BlockCategory =
  | "建筑方块"
  | "楼梯与台阶"
  | "染色方块"
  | "照明与灯具"
  | "门窗栏杆与饰件"
  | "红石与机关"
  | "功能与工作台"
  | "自然与植物";

export interface BlockDef {
  id: string;
  name: string;
  enName?: string;
  category: BlockCategory;
  color: string;
  shape?: BlockShape;
  defaultProperties?: Record<string, string>;
  isTransparent?: boolean;
  textures: BlockTextures;
}

function makeStair(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "楼梯与台阶",
    color,
    shape: "stairs",
    defaultProperties: { facing: "north", half: "bottom" },
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeSlab(
  id: string,
  name: string,
  color: string,
  tex: string | BlockTextures
): BlockDef {
  return {
    id,
    name,
    category: "楼梯与台阶",
    color,
    shape: "slab",
    defaultProperties: { type: "bottom" },
    isTransparent: true,
    textures: typeof tex === "string" ? { all: tex } : tex,
  };
}

function makeWall(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "wall",
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeFence(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "fence",
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeFenceGate(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "fence_gate",
    defaultProperties: { facing: "north", open: "false" },
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeTrapdoor(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "trapdoor",
    defaultProperties: { facing: "north", half: "bottom", open: "false" },
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeDoor(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "door",
    defaultProperties: { facing: "north", half: "lower", hinge: "left", open: "false" },
    isTransparent: true,
    textures: { all: tex },
  };
}

function makePane(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "门窗栏杆与饰件",
    color,
    shape: "pane",
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeCarpet(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "染色方块",
    color,
    shape: "carpet",
    isTransparent: true,
    textures: { all: tex },
  };
}

function makeButton(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "红石与机关",
    color,
    shape: "button",
    defaultProperties: { facing: "north", face: "floor" },
    isTransparent: true,
    textures: { all: tex },
  };
}

function makePlate(id: string, name: string, color: string, tex: string): BlockDef {
  return {
    id,
    name,
    category: "红石与机关",
    color,
    shape: "pressure_plate",
    isTransparent: true,
    textures: { all: tex },
  };
}

export const BLOCK_CATALOG: BlockDef[] = [
  // ==================== 1. 建筑方块 ====================
  { id: "minecraft:stone_bricks", name: "石砖", category: "建筑方块", color: "#7f8285", textures: { all: "stone_bricks" } },
  { id: "minecraft:cracked_stone_bricks", name: "裂纹石砖", category: "建筑方块", color: "#777a7d", textures: { all: "cracked_stone_bricks" } },
  { id: "minecraft:mossy_stone_bricks", name: "苔石砖", category: "建筑方块", color: "#6e7d67", textures: { all: "mossy_stone_bricks" } },
  { id: "minecraft:chiseled_stone_bricks", name: "雕纹石砖", category: "建筑方块", color: "#7b7e82", textures: { all: "chiseled_stone_bricks" } },
  { id: "minecraft:stone", name: "石头", category: "建筑方块", color: "#8c8c8c", textures: { all: "stone" } },
  { id: "minecraft:smooth_stone", name: "平滑石头", category: "建筑方块", color: "#a1a1a1", textures: { all: "smooth_stone" } },
  { id: "minecraft:cobblestone", name: "圆石", category: "建筑方块", color: "#7a7a7a", textures: { all: "cobblestone" } },
  { id: "minecraft:mossy_cobblestone", name: "苔石", category: "建筑方块", color: "#67775f", textures: { all: "mossy_cobblestone" } },
  { id: "minecraft:andesite", name: "安山岩", category: "建筑方块", color: "#898c8f", textures: { all: "andesite" } },
  { id: "minecraft:polished_andesite", name: "磨制安山岩", category: "建筑方块", color: "#8f9396", textures: { all: "polished_andesite" } },
  { id: "minecraft:diorite", name: "闪长岩", category: "建筑方块", color: "#c9c9cb", textures: { all: "diorite" } },
  { id: "minecraft:polished_diorite", name: "磨制闪长岩", category: "建筑方块", color: "#d4d4d6", textures: { all: "polished_diorite" } },
  { id: "minecraft:granite", name: "花岗岩", category: "建筑方块", color: "#9a6c5a", textures: { all: "granite" } },
  { id: "minecraft:polished_granite", name: "磨制花岗岩", category: "建筑方块", color: "#a47461", textures: { all: "polished_granite" } },
  { id: "minecraft:bricks", name: "红砖块", category: "建筑方块", color: "#9c5646", textures: { all: "bricks" } },
  { id: "minecraft:mud_bricks", name: "泥砖", category: "建筑方块", color: "#8c6f59", textures: { all: "mud_bricks" } },
  { id: "minecraft:packed_mud", name: "泥坯", category: "建筑方块", color: "#8e6a4f", textures: { all: "packed_mud" } },
  { id: "minecraft:sandstone", name: "砂岩", category: "建筑方块", color: "#dbcfa1", textures: { top: "sandstone_top", bottom: "sandstone_bottom", side: "sandstone" } },
  { id: "minecraft:smooth_sandstone", name: "平滑砂岩", category: "建筑方块", color: "#dfd3a7", textures: { all: "sandstone_top" } },
  { id: "minecraft:cut_sandstone", name: "切制砂岩", category: "建筑方块", color: "#dcd0a3", textures: { top: "sandstone_top", bottom: "sandstone_top", side: "cut_sandstone" } },
  { id: "minecraft:red_sandstone", name: "红砂岩", category: "建筑方块", color: "#b5611f", textures: { top: "red_sandstone_top", bottom: "red_sandstone_bottom", side: "red_sandstone" } },
  { id: "minecraft:quartz_block", name: "石英块", category: "建筑方块", color: "#ece7df", textures: { top: "quartz_block_top", bottom: "quartz_block_bottom", side: "quartz_block_side" } },
  { id: "minecraft:quartz_bricks", name: "石英砖", category: "建筑方块", color: "#eae5dd", textures: { all: "quartz_bricks" } },
  { id: "minecraft:quartz_pillar", name: "石英柱", category: "建筑方块", color: "#e8e3da", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "quartz_pillar_top", bottom: "quartz_pillar_top", side: "quartz_pillar" } },
  { id: "minecraft:chiseled_quartz_block", name: "雕纹石英块", category: "建筑方块", color: "#eae4db", textures: { top: "chiseled_quartz_block_top", bottom: "chiseled_quartz_block_top", side: "chiseled_quartz_block" } },
  { id: "minecraft:calcite", name: "方解石", category: "建筑方块", color: "#e0e1dd", textures: { all: "calcite" } },
  { id: "minecraft:tuff", name: "凝灰岩", category: "建筑方块", color: "#6c6d66", textures: { all: "tuff" } },
  { id: "minecraft:polished_tuff", name: "磨制凝灰岩", category: "建筑方块", color: "#676b66", textures: { all: "polished_tuff" } },
  { id: "minecraft:tuff_bricks", name: "凝灰岩砖", category: "建筑方块", color: "#626661", textures: { all: "tuff_bricks" } },
  { id: "minecraft:chiseled_tuff_bricks", name: "雕纹凝灰岩砖", category: "建筑方块", color: "#606460", textures: { all: "chiseled_tuff_bricks" } },
  { id: "minecraft:end_stone_bricks", name: "末地石砖", category: "建筑方块", color: "#dbe0a5", textures: { all: "end_stone_bricks" } },
  { id: "minecraft:prismarine", name: "海晶石", category: "建筑方块", color: "#629b91", textures: { all: "prismarine" } },
  { id: "minecraft:prismarine_bricks", name: "海晶石砖", category: "建筑方块", color: "#63a396", textures: { all: "prismarine_bricks" } },
  { id: "minecraft:dark_prismarine", name: "暗海晶石", category: "建筑方块", color: "#345c4c", textures: { all: "dark_prismarine" } },
  { id: "minecraft:purpur_block", name: "紫珀块", category: "建筑方块", color: "#aa7eaa", textures: { all: "purpur_block" } },
  { id: "minecraft:purpur_pillar", name: "紫珀柱", category: "建筑方块", color: "#ac81ac", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "purpur_pillar_top", bottom: "purpur_pillar_top", side: "purpur_pillar" } },
  { id: "minecraft:deepslate", name: "深板岩", category: "建筑方块", color: "#505054", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "deepslate_top", bottom: "deepslate_top", side: "deepslate" } },
  { id: "minecraft:deepslate_bricks", name: "深板岩砖", category: "建筑方块", color: "#4a4b4f", textures: { all: "deepslate_bricks" } },
  { id: "minecraft:cracked_deepslate_bricks", name: "裂纹深板岩砖", category: "建筑方块", color: "#444549", textures: { all: "cracked_deepslate_bricks" } },
  { id: "minecraft:deepslate_tiles", name: "深板岩瓦", category: "建筑方块", color: "#3b3c40", textures: { all: "deepslate_tiles" } },
  { id: "minecraft:chiseled_deepslate", name: "雕纹深板岩", category: "建筑方块", color: "#414246", textures: { all: "chiseled_deepslate" } },
  { id: "minecraft:polished_deepslate", name: "磨制深板岩", category: "建筑方块", color: "#505257", textures: { all: "polished_deepslate" } },
  { id: "minecraft:cobbled_deepslate", name: "深板岩圆石", category: "建筑方块", color: "#4e5054", textures: { all: "cobbled_deepslate" } },
  { id: "minecraft:blackstone", name: "黑石", category: "建筑方块", color: "#2d2830", textures: { top: "blackstone_top", bottom: "blackstone_top", side: "blackstone" } },
  { id: "minecraft:polished_blackstone", name: "磨制黑石", category: "建筑方块", color: "#36313a", textures: { all: "polished_blackstone" } },
  { id: "minecraft:polished_blackstone_bricks", name: "磨制黑石砖", category: "建筑方块", color: "#342f38", textures: { all: "polished_blackstone_bricks" } },
  { id: "minecraft:chiseled_polished_blackstone", name: "雕纹磨制黑石", category: "建筑方块", color: "#38333c", textures: { all: "chiseled_polished_blackstone" } },
  { id: "minecraft:gilded_blackstone", name: "镶金黑石", category: "建筑方块", color: "#493b2f", textures: { all: "gilded_blackstone" } },
  { id: "minecraft:basalt", name: "玄武岩", category: "建筑方块", color: "#525257", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "basalt_top", bottom: "basalt_top", side: "basalt_side" } },
  { id: "minecraft:polished_basalt", name: "磨制玄武岩", category: "建筑方块", color: "#616166", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "polished_basalt_top", bottom: "polished_basalt_top", side: "polished_basalt_side" } },
  { id: "minecraft:smooth_basalt", name: "平滑玄武岩", category: "建筑方块", color: "#49494f", textures: { all: "smooth_basalt" } },
  { id: "minecraft:nether_bricks", name: "下界砖块", category: "建筑方块", color: "#30181c", textures: { all: "nether_bricks" } },
  { id: "minecraft:red_nether_bricks", name: "红色下界砖块", category: "建筑方块", color: "#4a0a0d", textures: { all: "red_nether_bricks" } },
  { id: "minecraft:obsidian", name: "黑曜石", category: "建筑方块", color: "#1d1529", textures: { all: "obsidian" } },
  { id: "minecraft:crying_obsidian", name: "哭泣的黑曜石", category: "建筑方块", color: "#2b1644", textures: { all: "crying_obsidian" } },
  { id: "minecraft:oak_planks", name: "橡木木板", category: "建筑方块", color: "#a98a58", textures: { all: "oak_planks" } },
  { id: "minecraft:spruce_planks", name: "云杉木板", category: "建筑方块", color: "#765734", textures: { all: "spruce_planks" } },
  { id: "minecraft:birch_planks", name: "白桦木板", category: "建筑方块", color: "#c9ba83", textures: { all: "birch_planks" } },
  { id: "minecraft:jungle_planks", name: "丛林木板", category: "建筑方块", color: "#a47654", textures: { all: "jungle_planks" } },
  { id: "minecraft:acacia_planks", name: "金合欢木板", category: "建筑方块", color: "#ad5d32", textures: { all: "acacia_planks" } },
  { id: "minecraft:dark_oak_planks", name: "深色橡木木板", category: "建筑方块", color: "#462d17", textures: { all: "dark_oak_planks" } },
  { id: "minecraft:mangrove_planks", name: "红树木板", category: "建筑方块", color: "#7a3934", textures: { all: "mangrove_planks" } },
  { id: "minecraft:cherry_planks", name: "樱花木板", category: "建筑方块", color: "#e3b2bd", textures: { all: "cherry_planks" } },
  { id: "minecraft:bamboo_planks", name: "竹板", category: "建筑方块", color: "#c9b355", textures: { all: "bamboo_planks" } },
  { id: "minecraft:bamboo_mosaic", name: "竹马赛克", category: "建筑方块", color: "#bfa84a", textures: { all: "bamboo_mosaic" } },
  { id: "minecraft:crimson_planks", name: "绯红木板", category: "建筑方块", color: "#68324a", textures: { all: "crimson_planks" } },
  { id: "minecraft:warped_planks", name: "诡异木板", category: "建筑方块", color: "#2b6b66", textures: { all: "warped_planks" } },
  { id: "minecraft:oak_log", name: "橡木原木", category: "建筑方块", color: "#6f5634", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "oak_log_top", bottom: "oak_log_top", side: "oak_log" } },
  { id: "minecraft:spruce_log", name: "云杉原木", category: "建筑方块", color: "#3d2914", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "spruce_log_top", bottom: "spruce_log_top", side: "spruce_log" } },
  { id: "minecraft:birch_log", name: "白桦原木", category: "建筑方块", color: "#d6d3cb", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "birch_log_top", bottom: "birch_log_top", side: "birch_log" } },
  { id: "minecraft:dark_oak_log", name: "深色橡木原木", category: "建筑方块", color: "#3a2d1e", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "dark_oak_log_top", bottom: "dark_oak_log_top", side: "dark_oak_log" } },
  { id: "minecraft:cherry_log", name: "樱花原木", category: "建筑方块", color: "#4a3038", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "cherry_log_top", bottom: "cherry_log_top", side: "cherry_log" } },
  { id: "minecraft:mangrove_log", name: "红树原木", category: "建筑方块", color: "#574337", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "mangrove_log_top", bottom: "mangrove_log_top", side: "mangrove_log" } },
  { id: "minecraft:stripped_oak_log", name: "去皮橡木原木", category: "建筑方块", color: "#b4915a", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "stripped_oak_log_top", bottom: "stripped_oak_log_top", side: "stripped_oak_log" } },
  { id: "minecraft:stripped_spruce_log", name: "去皮云杉原木", category: "建筑方块", color: "#755834", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "stripped_spruce_log_top", bottom: "stripped_spruce_log_top", side: "stripped_spruce_log" } },
  { id: "minecraft:stripped_birch_log", name: "去皮白桦原木", category: "建筑方块", color: "#cbb97e", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "stripped_birch_log_top", bottom: "stripped_birch_log_top", side: "stripped_birch_log" } },
  { id: "minecraft:stripped_dark_oak_log", name: "去皮深色橡木", category: "建筑方块", color: "#4d3822", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "stripped_dark_oak_log_top", bottom: "stripped_dark_oak_log_top", side: "stripped_dark_oak_log" } },
  { id: "minecraft:stripped_cherry_log", name: "去皮樱花原木", category: "建筑方块", color: "#da929c", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "stripped_cherry_log_top", bottom: "stripped_cherry_log_top", side: "stripped_cherry_log" } },
  { id: "minecraft:iron_block", name: "铁块", category: "建筑方块", color: "#dcdcdc", textures: { all: "iron_block" } },
  { id: "minecraft:gold_block", name: "金块", category: "建筑方块", color: "#f6d03d", textures: { all: "gold_block" } },
  { id: "minecraft:diamond_block", name: "钻石块", category: "建筑方块", color: "#62ede4", textures: { all: "diamond_block" } },
  { id: "minecraft:emerald_block", name: "绿宝石块", category: "建筑方块", color: "#2cc965", textures: { all: "emerald_block" } },
  { id: "minecraft:netherite_block", name: "下界合金块", category: "建筑方块", color: "#423e42", textures: { all: "netherite_block" } },
  { id: "minecraft:copper_block", name: "铜块", category: "建筑方块", color: "#c06b4f", textures: { all: "copper_block" } },
  { id: "minecraft:cut_copper", name: "切制铜块", category: "建筑方块", color: "#bf694d", textures: { all: "cut_copper" } },
  { id: "minecraft:exposed_copper", name: "斑驳的铜块", category: "建筑方块", color: "#a17d67", textures: { all: "exposed_copper" } },
  { id: "minecraft:weathered_copper", name: "锈蚀的铜块", category: "建筑方块", color: "#64a077", textures: { all: "weathered_copper" } },
  { id: "minecraft:oxidized_copper", name: "氧化的铜块", category: "建筑方块", color: "#52a284", textures: { all: "oxidized_copper" } },
  { id: "minecraft:oxidized_cut_copper", name: "氧化切制铜块", category: "建筑方块", color: "#4f9b7e", textures: { all: "oxidized_cut_copper" } },

  // ==================== 2. 楼梯与台阶 ====================
  makeStair("minecraft:stone_brick_stairs", "石砖楼梯", "#7f8285", "stone_bricks"),
  makeStair("minecraft:mossy_stone_brick_stairs", "苔石砖楼梯", "#6e7d67", "mossy_stone_bricks"),
  makeStair("minecraft:stone_stairs", "石头楼梯", "#8c8c8c", "stone"),
  makeStair("minecraft:cobblestone_stairs", "圆石楼梯", "#7a7a7a", "cobblestone"),
  makeStair("minecraft:andesite_stairs", "安山岩楼梯", "#898c8f", "andesite"),
  makeStair("minecraft:polished_andesite_stairs", "磨制安山岩楼梯", "#8f9396", "polished_andesite"),
  makeStair("minecraft:diorite_stairs", "闪长岩楼梯", "#c9c9cb", "diorite"),
  makeStair("minecraft:polished_diorite_stairs", "磨制闪长岩楼梯", "#d4d4d6", "polished_diorite"),
  makeStair("minecraft:granite_stairs", "花岗岩楼梯", "#9a6c5a", "granite"),
  makeStair("minecraft:polished_granite_stairs", "磨制花岗岩楼梯", "#a47461", "polished_granite"),
  makeStair("minecraft:deepslate_brick_stairs", "深板岩砖楼梯", "#4a4b4f", "deepslate_bricks"),
  makeStair("minecraft:deepslate_tile_stairs", "深板岩瓦楼梯", "#3b3c40", "deepslate_tiles"),
  makeStair("minecraft:polished_deepslate_stairs", "磨制深板岩楼梯", "#505257", "polished_deepslate"),
  makeStair("minecraft:cobbled_deepslate_stairs", "深板岩圆石楼梯", "#4e5054", "cobbled_deepslate"),
  makeStair("minecraft:blackstone_stairs", "黑石楼梯", "#2d2830", "blackstone"),
  makeStair("minecraft:polished_blackstone_stairs", "磨制黑石楼梯", "#36313a", "polished_blackstone"),
  makeStair("minecraft:polished_blackstone_brick_stairs", "磨制黑石砖楼梯", "#342f38", "polished_blackstone_bricks"),
  makeStair("minecraft:tuff_stairs", "凝灰岩楼梯", "#6c6d66", "tuff"),
  makeStair("minecraft:polished_tuff_stairs", "磨制凝灰岩楼梯", "#676b66", "polished_tuff"),
  makeStair("minecraft:tuff_brick_stairs", "凝灰岩砖楼梯", "#626661", "tuff_bricks"),
  makeStair("minecraft:brick_stairs", "红砖楼梯", "#9c5646", "bricks"),
  makeStair("minecraft:mud_brick_stairs", "泥砖楼梯", "#8c6f59", "mud_bricks"),
  makeStair("minecraft:sandstone_stairs", "砂岩楼梯", "#dbcfa1", "sandstone"),
  makeStair("minecraft:smooth_sandstone_stairs", "平滑砂岩楼梯", "#dfd3a7", "sandstone_top"),
  makeStair("minecraft:red_sandstone_stairs", "红砂岩楼梯", "#b5611f", "red_sandstone"),
  makeStair("minecraft:quartz_stairs", "石英楼梯", "#ece7df", "quartz_block_side"),
  makeStair("minecraft:smooth_quartz_stairs", "平滑石英楼梯", "#efeae2", "quartz_block_bottom"),
  makeStair("minecraft:nether_brick_stairs", "下界砖楼梯", "#30181c", "nether_bricks"),
  makeStair("minecraft:red_nether_brick_stairs", "红下界砖楼梯", "#4a0a0d", "red_nether_bricks"),
  makeStair("minecraft:prismarine_stairs", "海晶石楼梯", "#629b91", "prismarine"),
  makeStair("minecraft:prismarine_brick_stairs", "海晶石砖楼梯", "#63a396", "prismarine_bricks"),
  makeStair("minecraft:dark_prismarine_stairs", "暗海晶石楼梯", "#345c4c", "dark_prismarine"),
  makeStair("minecraft:purpur_stairs", "紫珀楼梯", "#aa7eaa", "purpur_block"),
  makeStair("minecraft:end_stone_brick_stairs", "末地石砖楼梯", "#dbe0a5", "end_stone_bricks"),
  makeStair("minecraft:cut_copper_stairs", "切制铜楼梯", "#bf694d", "cut_copper"),
  makeStair("minecraft:oxidized_cut_copper_stairs", "氧化切制铜楼梯", "#52a284", "oxidized_cut_copper"),
  makeStair("minecraft:oak_stairs", "橡木楼梯", "#a98a58", "oak_planks"),
  makeStair("minecraft:spruce_stairs", "云杉楼梯", "#765734", "spruce_planks"),
  makeStair("minecraft:birch_stairs", "白桦楼梯", "#c9ba83", "birch_planks"),
  makeStair("minecraft:jungle_stairs", "丛林木楼梯", "#a47654", "jungle_planks"),
  makeStair("minecraft:acacia_stairs", "金合欢楼梯", "#ad5d32", "acacia_planks"),
  makeStair("minecraft:dark_oak_stairs", "深色橡木楼梯", "#462d17", "dark_oak_planks"),
  makeStair("minecraft:mangrove_stairs", "红树楼梯", "#7a3934", "mangrove_planks"),
  makeStair("minecraft:cherry_stairs", "樱花木楼梯", "#e3b2bd", "cherry_planks"),
  makeStair("minecraft:bamboo_stairs", "竹楼梯", "#c9b355", "bamboo_planks"),
  makeStair("minecraft:crimson_stairs", "绯红木楼梯", "#68324a", "crimson_planks"),
  makeStair("minecraft:warped_stairs", "诡异木楼梯", "#2b6b66", "warped_planks"),

  makeSlab("minecraft:stone_brick_slab", "石砖台阶", "#7f8285", "stone_bricks"),
  makeSlab("minecraft:stone_slab", "石头台阶", "#8c8c8c", "stone"),
  makeSlab("minecraft:smooth_stone_slab", "平滑石台阶", "#a1a1a1", { top: "smooth_stone", bottom: "smooth_stone", side: "smooth_stone_slab_side" }),
  makeSlab("minecraft:cobblestone_slab", "圆石台阶", "#7a7a7a", "cobblestone"),
  makeSlab("minecraft:polished_andesite_slab", "磨制安山岩台阶", "#8f9396", "polished_andesite"),
  makeSlab("minecraft:polished_diorite_slab", "磨制闪长岩台阶", "#d4d4d6", "polished_diorite"),
  makeSlab("minecraft:polished_granite_slab", "磨制花岗岩台阶", "#a47461", "polished_granite"),
  makeSlab("minecraft:deepslate_brick_slab", "深板岩砖台阶", "#4a4b4f", "deepslate_bricks"),
  makeSlab("minecraft:deepslate_tile_slab", "深板岩瓦台阶", "#3b3c40", "deepslate_tiles"),
  makeSlab("minecraft:polished_deepslate_slab", "磨制深板岩台阶", "#505257", "polished_deepslate"),
  makeSlab("minecraft:blackstone_slab", "黑石台阶", "#2d2830", "blackstone"),
  makeSlab("minecraft:polished_blackstone_brick_slab", "磨制黑石砖台阶", "#342f38", "polished_blackstone_bricks"),
  makeSlab("minecraft:tuff_brick_slab", "凝灰岩砖台阶", "#626661", "tuff_bricks"),
  makeSlab("minecraft:brick_slab", "红砖台阶", "#9c5646", "bricks"),
  makeSlab("minecraft:mud_brick_slab", "泥砖台阶", "#8c6f59", "mud_bricks"),
  makeSlab("minecraft:sandstone_slab", "砂岩台阶", "#dbcfa1", "sandstone"),
  makeSlab("minecraft:quartz_slab", "石英台阶", "#ece7df", "quartz_block_side"),
  makeSlab("minecraft:nether_brick_slab", "下界砖台阶", "#30181c", "nether_bricks"),
  makeSlab("minecraft:prismarine_brick_slab", "海晶石砖台阶", "#63a396", "prismarine_bricks"),
  makeSlab("minecraft:dark_prismarine_slab", "暗海晶石台阶", "#345c4c", "dark_prismarine"),
  makeSlab("minecraft:cut_copper_slab", "切制铜台阶", "#bf694d", "cut_copper"),
  makeSlab("minecraft:oxidized_cut_copper_slab", "氧化切制铜台阶", "#52a284", "oxidized_cut_copper"),
  makeSlab("minecraft:oak_slab", "橡木台阶", "#a98a58", "oak_planks"),
  makeSlab("minecraft:spruce_slab", "云杉台阶", "#765734", "spruce_planks"),
  makeSlab("minecraft:birch_slab", "白桦台阶", "#c9ba83", "birch_planks"),
  makeSlab("minecraft:jungle_slab", "丛林木台阶", "#a47654", "jungle_planks"),
  makeSlab("minecraft:acacia_slab", "金合欢台阶", "#ad5d32", "acacia_planks"),
  makeSlab("minecraft:dark_oak_slab", "深色橡木台阶", "#462d17", "dark_oak_planks"),
  makeSlab("minecraft:mangrove_slab", "红树台阶", "#7a3934", "mangrove_planks"),
  makeSlab("minecraft:cherry_slab", "樱花木台阶", "#e3b2bd", "cherry_planks"),
  makeSlab("minecraft:bamboo_slab", "竹台阶", "#c9b355", "bamboo_planks"),
  makeSlab("minecraft:crimson_slab", "绯红木台阶", "#68324a", "crimson_planks"),
  makeSlab("minecraft:warped_slab", "诡异木台阶", "#2b6b66", "warped_planks"),

  // ==================== 3. 照明与灯具 ====================
  { id: "minecraft:lantern", name: "灯笼", category: "照明与灯具", color: "#f5b041", shape: "lantern", defaultProperties: { hanging: "false" }, isTransparent: true, textures: { all: "lantern" } },
  { id: "minecraft:soul_lantern", name: "灵魂灯笼", category: "照明与灯具", color: "#48d1cc", shape: "lantern", defaultProperties: { hanging: "false" }, isTransparent: true, textures: { all: "soul_lantern" } },
  { id: "minecraft:torch", name: "火把", category: "照明与灯具", color: "#ffbf47", shape: "torch", isTransparent: true, textures: { all: "torch" } },
  { id: "minecraft:soul_torch", name: "灵魂火把", category: "照明与灯具", color: "#45e6e0", shape: "torch", isTransparent: true, textures: { all: "soul_torch" } },
  { id: "minecraft:end_rod", name: "末地烛", category: "照明与灯具", color: "#f8f4e3", shape: "rod", defaultProperties: { facing: "up" }, isTransparent: true, textures: { all: "end_rod" } },
  { id: "minecraft:sea_lantern", name: "海晶灯", category: "照明与灯具", color: "#b1d6cf", textures: { all: "sea_lantern" } },
  { id: "minecraft:glowstone", name: "萤石", category: "照明与灯具", color: "#d6b05c", textures: { all: "glowstone" } },
  { id: "minecraft:shroomlight", name: "菌光体", category: "照明与灯具", color: "#e59a4a", textures: { all: "shroomlight" } },
  { id: "minecraft:redstone_lamp", name: "红石灯", category: "照明与灯具", color: "#a5693d", textures: { all: "redstone_lamp_on" } },
  { id: "minecraft:copper_bulb", name: "铜灯", category: "照明与灯具", color: "#d47c4a", defaultProperties: { lit: "true" }, textures: { all: "copper_bulb_lit" } },
  { id: "minecraft:oxidized_copper_bulb", name: "氧化铜灯", category: "照明与灯具", color: "#5cb393", defaultProperties: { lit: "true" }, textures: { all: "oxidized_copper_bulb_lit" } },
  { id: "minecraft:ochre_froglight", name: "赭黄蛙明灯", category: "照明与灯具", color: "#f5e39d", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "ochre_froglight_top", bottom: "ochre_froglight_top", side: "ochre_froglight_side" } },
  { id: "minecraft:pearlescent_froglight", name: "珠光蛙明灯", category: "照明与灯具", color: "#e7d3ee", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "pearlescent_froglight_top", bottom: "pearlescent_froglight_top", side: "pearlescent_froglight_side" } },
  { id: "minecraft:verdant_froglight", name: "青翠蛙明灯", category: "照明与灯具", color: "#c2ebd0", shape: "pillar", defaultProperties: { axis: "y" }, textures: { top: "verdant_froglight_top", bottom: "verdant_froglight_top", side: "verdant_froglight_side" } },
  { id: "minecraft:jack_o_lantern", name: "南瓜灯", category: "照明与灯具", color: "#e08e26", textures: { top: "pumpkin_top", bottom: "pumpkin_top", side: "jack_o_lantern" } },
  { id: "minecraft:beacon", name: "信标", category: "照明与灯具", color: "#78e0dc", isTransparent: true, textures: { all: "beacon" } },
  { id: "minecraft:magma_block", name: "岩浆块", category: "照明与灯具", color: "#b8441c", textures: { all: "magma" } },

  // ==================== 4. 门窗栏杆与饰件 ====================
  makeDoor("minecraft:oak_door", "橡木门", "#a98a58", "oak_door_top"),
  makeDoor("minecraft:spruce_door", "云杉门", "#765734", "spruce_door_top"),
  makeDoor("minecraft:dark_oak_door", "深色橡木门", "#462d17", "dark_oak_door_top"),
  makeDoor("minecraft:birch_door", "白桦门", "#c9ba83", "birch_door_top"),
  makeDoor("minecraft:cherry_door", "樱花木门", "#e3b2bd", "cherry_door_top"),
  makeDoor("minecraft:iron_door", "铁门", "#dcdcdc", "iron_door_top"),
  makeDoor("minecraft:copper_door", "铜门", "#c06b4f", "copper_door_top"),
  makeTrapdoor("minecraft:oak_trapdoor", "橡木活板门", "#a98a58", "oak_trapdoor"),
  makeTrapdoor("minecraft:spruce_trapdoor", "云杉活板门", "#765734", "spruce_trapdoor"),
  makeTrapdoor("minecraft:dark_oak_trapdoor", "深色橡木活板门", "#462d17", "dark_oak_trapdoor"),
  makeTrapdoor("minecraft:birch_trapdoor", "白桦活板门", "#c9ba83", "birch_trapdoor"),
  makeTrapdoor("minecraft:cherry_trapdoor", "樱花活板门", "#e3b2bd", "cherry_trapdoor"),
  makeTrapdoor("minecraft:iron_trapdoor", "铁活板门", "#dcdcdc", "iron_trapdoor"),
  makeTrapdoor("minecraft:copper_trapdoor", "铜活板门", "#c06b4f", "copper_trapdoor"),
  makeWall("minecraft:stone_brick_wall", "石砖墙", "#7f8285", "stone_bricks"),
  makeWall("minecraft:cobblestone_wall", "圆石墙", "#7a7a7a", "cobblestone"),
  makeWall("minecraft:andesite_wall", "安山岩墙", "#898c8f", "andesite"),
  makeWall("minecraft:deepslate_brick_wall", "深板岩砖墙", "#4a4b4f", "deepslate_bricks"),
  makeWall("minecraft:deepslate_tile_wall", "深板岩瓦墙", "#3b3c40", "deepslate_tiles"),
  makeWall("minecraft:blackstone_wall", "黑石墙", "#2d2830", "blackstone"),
  makeWall("minecraft:polished_blackstone_brick_wall", "磨制黑石砖墙", "#342f38", "polished_blackstone_bricks"),
  makeWall("minecraft:tuff_brick_wall", "凝灰岩砖墙", "#626661", "tuff_bricks"),
  makeWall("minecraft:brick_wall", "红砖墙", "#9c5646", "bricks"),
  makeWall("minecraft:mud_brick_wall", "泥砖墙", "#8c6f59", "mud_bricks"),
  makeWall("minecraft:sandstone_wall", "砂岩墙", "#dbcfa1", "sandstone"),
  makeWall("minecraft:nether_brick_wall", "下界砖墙", "#30181c", "nether_bricks"),
  makeFence("minecraft:oak_fence", "橡木栅栏", "#a98a58", "oak_planks"),
  makeFence("minecraft:spruce_fence", "云杉栅栏", "#765734", "spruce_planks"),
  makeFence("minecraft:birch_fence", "白桦栅栏", "#c9ba83", "birch_planks"),
  makeFence("minecraft:dark_oak_fence", "深色橡木栅栏", "#462d17", "dark_oak_planks"),
  makeFence("minecraft:cherry_fence", "樱花木栅栏", "#e3b2bd", "cherry_planks"),
  makeFence("minecraft:bamboo_fence", "竹栅栏", "#c9b355", "bamboo_planks"),
  makeFence("minecraft:nether_brick_fence", "下界砖栅栏", "#30181c", "nether_bricks"),
  makeFenceGate("minecraft:oak_fence_gate", "橡木栅栏门", "#a98a58", "oak_planks"),
  makeFenceGate("minecraft:spruce_fence_gate", "云杉栅栏门", "#765734", "spruce_planks"),
  makeFenceGate("minecraft:dark_oak_fence_gate", "深色橡木栅栏门", "#462d17", "dark_oak_planks"),
  makePane("minecraft:glass_pane", "玻璃板", "#a8d8ea", "glass"),
  makePane("minecraft:white_stained_glass_pane", "白色玻璃板", "#e5edf2", "white_stained_glass"),
  makePane("minecraft:light_blue_stained_glass_pane", "淡蓝玻璃板", "#6ab3de", "light_blue_stained_glass"),
  makePane("minecraft:gray_stained_glass_pane", "灰色玻璃板", "#575c61", "gray_stained_glass"),
  makePane("minecraft:black_stained_glass_pane", "黑色玻璃板", "#232529", "black_stained_glass"),
  { id: "minecraft:iron_bars", name: "铁栏杆", category: "门窗栏杆与饰件", color: "#8a8f96", shape: "pane", isTransparent: true, textures: { all: "iron_bars" } },
  { id: "minecraft:iron_chain", name: "铁锁链 (26.3+)", category: "门窗栏杆与饰件", color: "#3d4452", shape: "rod", defaultProperties: { axis: "y" }, isTransparent: true, textures: { all: "iron_chain" } },
  { id: "minecraft:chain", name: "锁链 (旧版)", category: "门窗栏杆与饰件", color: "#3d4452", shape: "rod", defaultProperties: { axis: "y" }, isTransparent: true, textures: { all: "chain" } },
  { id: "minecraft:lightning_rod", name: "避雷针", category: "门窗栏杆与饰件", color: "#c96e4b", shape: "rod", defaultProperties: { facing: "up" }, isTransparent: true, textures: { all: "copper_block" } },
  { id: "minecraft:copper_grate", name: "铜格栅", category: "门窗栏杆与饰件", color: "#c06b4f", isTransparent: true, textures: { all: "copper_grate" } },
  { id: "minecraft:oxidized_copper_grate", name: "氧化铜格栅", category: "门窗栏杆与饰件", color: "#52a284", isTransparent: true, textures: { all: "oxidized_copper_grate" } },

  // ==================== 5. 染色方块 ====================
  { id: "minecraft:glass", name: "玻璃", category: "染色方块", color: "#a8d8ea", isTransparent: true, textures: { all: "glass" } },
  { id: "minecraft:white_stained_glass", name: "白色染色玻璃", category: "染色方块", color: "#e5edf2", isTransparent: true, textures: { all: "white_stained_glass" } },
  { id: "minecraft:light_gray_stained_glass", name: "淡灰色玻璃", category: "染色方块", color: "#9da3a8", isTransparent: true, textures: { all: "light_gray_stained_glass" } },
  { id: "minecraft:gray_stained_glass", name: "灰色玻璃", category: "染色方块", color: "#575c61", isTransparent: true, textures: { all: "gray_stained_glass" } },
  { id: "minecraft:black_stained_glass", name: "黑色玻璃", category: "染色方块", color: "#232529", isTransparent: true, textures: { all: "black_stained_glass" } },
  { id: "minecraft:light_blue_stained_glass", name: "淡蓝色玻璃", category: "染色方块", color: "#6ab3de", isTransparent: true, textures: { all: "light_blue_stained_glass" } },
  { id: "minecraft:cyan_stained_glass", name: "青色玻璃", category: "染色方块", color: "#4e929e", isTransparent: true, textures: { all: "cyan_stained_glass" } },
  { id: "minecraft:blue_stained_glass", name: "蓝色玻璃", category: "染色方块", color: "#3d4fa6", isTransparent: true, textures: { all: "blue_stained_glass" } },
  { id: "minecraft:yellow_stained_glass", name: "黄色玻璃", category: "染色方块", color: "#ded24e", isTransparent: true, textures: { all: "yellow_stained_glass" } },
  { id: "minecraft:red_stained_glass", name: "红色玻璃", category: "染色方块", color: "#a83838", isTransparent: true, textures: { all: "red_stained_glass" } },
  { id: "minecraft:tinted_glass", name: "遮光玻璃", category: "染色方块", color: "#36303d", isTransparent: true, textures: { all: "tinted_glass" } },
  { id: "minecraft:white_concrete", name: "白色混凝土", category: "染色方块", color: "#cfd5d6", textures: { all: "white_concrete" } },
  { id: "minecraft:light_gray_concrete", name: "淡灰色混凝土", category: "染色方块", color: "#7d7d73", textures: { all: "light_gray_concrete" } },
  { id: "minecraft:gray_concrete", name: "灰色混凝土", category: "染色方块", color: "#36393d", textures: { all: "gray_concrete" } },
  { id: "minecraft:black_concrete", name: "黑色混凝土", category: "染色方块", color: "#15171c", textures: { all: "black_concrete" } },
  { id: "minecraft:cyan_concrete", name: "青色混凝土", category: "染色方块", color: "#157788", textures: { all: "cyan_concrete" } },
  { id: "minecraft:light_blue_concrete", name: "淡蓝混凝土", category: "染色方块", color: "#2489c7", textures: { all: "light_blue_concrete" } },
  { id: "minecraft:blue_concrete", name: "蓝色混凝土", category: "染色方块", color: "#2c2e8f", textures: { all: "blue_concrete" } },
  { id: "minecraft:red_concrete", name: "红色混凝土", category: "染色方块", color: "#8e2020", textures: { all: "red_concrete" } },
  { id: "minecraft:orange_concrete", name: "橙色混凝土", category: "染色方块", color: "#e06100", textures: { all: "orange_concrete" } },
  { id: "minecraft:yellow_concrete", name: "黄色混凝土", category: "染色方块", color: "#f0af15", textures: { all: "yellow_concrete" } },
  { id: "minecraft:green_concrete", name: "绿色混凝土", category: "染色方块", color: "#495b24", textures: { all: "green_concrete" } },
  { id: "minecraft:brown_concrete", name: "棕色混凝土", category: "染色方块", color: "#603b1f", textures: { all: "brown_concrete" } },
  { id: "minecraft:terracotta", name: "陶瓦", category: "染色方块", color: "#985e43", textures: { all: "terracotta" } },
  { id: "minecraft:white_terracotta", name: "白色陶瓦", category: "染色方块", color: "#d1b2a1", textures: { all: "white_terracotta" } },
  { id: "minecraft:light_gray_terracotta", name: "淡灰陶瓦", category: "染色方块", color: "#876a61", textures: { all: "light_gray_terracotta" } },
  { id: "minecraft:cyan_terracotta", name: "青色陶瓦", category: "染色方块", color: "#565b5b", textures: { all: "cyan_terracotta" } },
  { id: "minecraft:red_terracotta", name: "红色陶瓦", category: "染色方块", color: "#8f3d2e", textures: { all: "red_terracotta" } },
  { id: "minecraft:brown_terracotta", name: "棕色陶瓦", category: "染色方块", color: "#4d3323", textures: { all: "brown_terracotta" } },
  { id: "minecraft:white_wool", name: "白色羊毛", category: "染色方块", color: "#e9ecec", textures: { all: "white_wool" } },
  { id: "minecraft:red_wool", name: "红色羊毛", category: "染色方块", color: "#a12722", textures: { all: "red_wool" } },
  { id: "minecraft:blue_wool", name: "蓝色羊毛", category: "染色方块", color: "#35399d", textures: { all: "blue_wool" } },
  makeCarpet("minecraft:white_carpet", "白色地毯", "#ececec", "white_wool"),
  makeCarpet("minecraft:red_carpet", "红色地毯", "#a32828", "red_wool"),
  makeCarpet("minecraft:blue_carpet", "蓝色地毯", "#343aa3", "blue_wool"),
  makeCarpet("minecraft:gray_carpet", "灰色地毯", "#42464a", "gray_wool"),
  makeCarpet("minecraft:black_carpet", "黑色地毯", "#1d1f24", "black_wool"),
  makeCarpet("minecraft:moss_carpet", "覆地苔藓", "#618432", "moss_block"),

  // ==================== 6. 红石与机关 ====================
  { id: "minecraft:redstone_block", name: "红石块", category: "红石与机关", color: "#b41c0d", textures: { all: "redstone_block" } },
  { id: "minecraft:piston", name: "活塞", category: "红石与机关", color: "#9c8767", textures: { top: "piston_top", bottom: "piston_bottom", side: "piston_side" } },
  { id: "minecraft:sticky_piston", name: "粘性活塞", category: "红石与机关", color: "#7ca857", textures: { top: "piston_top_sticky", bottom: "piston_bottom", side: "piston_side" } },
  { id: "minecraft:observer", name: "侦测器", category: "红石与机关", color: "#69696b", textures: { top: "observer_top", bottom: "observer_top", side: "observer_front" } },
  { id: "minecraft:dispenser", name: "发射器", category: "红石与机关", color: "#7c7c7c", textures: { top: "furnace_top", bottom: "furnace_top", side: "dispenser_front" } },
  { id: "minecraft:dropper", name: "投掷器", category: "红石与机关", color: "#787878", textures: { top: "furnace_top", bottom: "furnace_top", side: "dropper_front" } },
  { id: "minecraft:hopper", name: "漏斗", category: "红石与机关", color: "#4e4e52", textures: { top: "hopper_top", bottom: "hopper_outside", side: "hopper_outside" } },
  { id: "minecraft:note_block", name: "音符盒", category: "红石与机关", color: "#784c35", textures: { all: "note_block" } },
  { id: "minecraft:target", name: "标靶", category: "红石与机关", color: "#d6c5ad", textures: { top: "target_top", bottom: "target_top", side: "target_side" } },
  { id: "minecraft:tnt", name: "TNT", category: "红石与机关", color: "#d14132", textures: { top: "tnt_top", bottom: "tnt_bottom", side: "tnt_side" } },
  { id: "minecraft:repeater", name: "红石中继器", category: "红石与机关", color: "#9e9896", shape: "rail", isTransparent: true, textures: { all: "repeater" } },
  { id: "minecraft:comparator", name: "红石比较器", category: "红石与机关", color: "#a19c9a", shape: "rail", isTransparent: true, textures: { all: "comparator" } },
  { id: "minecraft:rail", name: "铁轨", category: "红石与机关", color: "#8f7e65", shape: "rail", isTransparent: true, textures: { all: "rail" } },
  { id: "minecraft:powered_rail", name: "动力铁轨", category: "红石与机关", color: "#c99a3a", shape: "rail", isTransparent: true, textures: { all: "powered_rail" } },
  makeButton("minecraft:stone_button", "石头按钮", "#8c8c8c", "stone"),
  makeButton("minecraft:oak_button", "橡木按钮", "#a98a58", "oak_planks"),
  makePlate("minecraft:stone_pressure_plate", "石头压力板", "#8c8c8c", "stone"),
  makePlate("minecraft:oak_pressure_plate", "橡木压力板", "#a98a58", "oak_planks"),

  // ==================== 7. 功能与工作台 ====================
  { id: "minecraft:bookshelf", name: "书架", category: "功能与工作台", color: "#8c6c46", textures: { top: "oak_planks", bottom: "oak_planks", side: "bookshelf" } },
  { id: "minecraft:barrel", name: "木桶", category: "功能与工作台", color: "#7f5d38", textures: { top: "barrel_top", bottom: "barrel_bottom", side: "barrel_side" } },
  { id: "minecraft:crafting_table", name: "工作台", category: "功能与工作台", color: "#8e603b", textures: { top: "crafting_table_top", bottom: "oak_planks", side: "crafting_table_front" } },
  { id: "minecraft:furnace", name: "熔炉", category: "功能与工作台", color: "#767676", textures: { top: "furnace_top", bottom: "furnace_top", side: "furnace_front" } },
  { id: "minecraft:blast_furnace", name: "高炉", category: "功能与工作台", color: "#5c5c61", textures: { top: "blast_furnace_top", bottom: "blast_furnace_top", side: "blast_furnace_front" } },
  { id: "minecraft:smoker", name: "烟熏炉", category: "功能与工作台", color: "#685c51", textures: { top: "smoker_top", bottom: "smoker_bottom", side: "smoker_front" } },
  { id: "minecraft:smithing_table", name: "锻造台", category: "功能与工作台", color: "#3d3d4a", textures: { top: "smithing_table_top", bottom: "smithing_table_bottom", side: "smithing_table_front" } },
  { id: "minecraft:enchanting_table", name: "附魔台", category: "功能与工作台", color: "#6e293d", shape: "slab", defaultProperties: { type: "bottom" }, isTransparent: true, textures: { top: "enchanting_table_top", bottom: "enchanting_table_bottom", side: "enchanting_table_side" } },
  { id: "minecraft:cauldron", name: "炼药锅", category: "功能与工作台", color: "#44444a", textures: { top: "cauldron_top", bottom: "cauldron_bottom", side: "cauldron_side" } },
  { id: "minecraft:lodestone", name: "磁石", category: "功能与工作台", color: "#8e9094", textures: { top: "lodestone_top", bottom: "lodestone_top", side: "lodestone_side" } },

  // ==================== 8. 自然与植物 ====================
  { id: "minecraft:grass_block", name: "草方块", category: "自然与植物", color: "#689e47", textures: { top: "grass_block_top", bottom: "dirt", side: "grass_block_side" } },
  { id: "minecraft:dirt", name: "泥土", category: "自然与植物", color: "#866043", textures: { all: "dirt" } },
  { id: "minecraft:coarse_dirt", name: "砂土", category: "自然与植物", color: "#77553b", textures: { all: "coarse_dirt" } },
  { id: "minecraft:moss_block", name: "苔藓块", category: "自然与植物", color: "#597d27", textures: { all: "moss_block" } },
  { id: "minecraft:sand", name: "沙子", category: "自然与植物", color: "#dbcfa3", textures: { all: "sand" } },
  { id: "minecraft:gravel", name: "沙砾", category: "自然与植物", color: "#84807f", textures: { all: "gravel" } },
  { id: "minecraft:snow_block", name: "雪块", category: "自然与植物", color: "#f3fafa", textures: { all: "snow" } },
  { id: "minecraft:packed_ice", name: "浮冰", category: "自然与植物", color: "#8cb4f5", textures: { all: "packed_ice" } },
  { id: "minecraft:blue_ice", name: "蓝冰", category: "自然与植物", color: "#74a7fd", textures: { all: "blue_ice" } },
  { id: "minecraft:amethyst_block", name: "紫水晶块", category: "自然与植物", color: "#8561bf", textures: { all: "amethyst_block" } },
  { id: "minecraft:oak_leaves", name: "橡树树叶", category: "自然与植物", color: "#537e32", isTransparent: true, textures: { all: "oak_leaves" } },
  { id: "minecraft:spruce_leaves", name: "云杉树叶", category: "自然与植物", color: "#3d613d", isTransparent: true, textures: { all: "spruce_leaves" } },
  { id: "minecraft:cherry_leaves", name: "樱花树叶", category: "自然与植物", color: "#e5a3bc", isTransparent: true, textures: { all: "cherry_leaves" } },
  { id: "minecraft:azalea_leaves", name: "杜鹃树叶", category: "自然与植物", color: "#617c32", isTransparent: true, textures: { all: "azalea_leaves" } },
  { id: "minecraft:poppy", name: "罂粟", category: "自然与植物", color: "#d93232", shape: "cross", isTransparent: true, textures: { all: "poppy" } },
  { id: "minecraft:dandelion", name: "蒲公英", category: "自然与植物", color: "#f5d742", shape: "cross", isTransparent: true, textures: { all: "dandelion" } },
  { id: "minecraft:water", name: "水 (装饰池)", category: "自然与植物", color: "#3468d9", isTransparent: true, textures: { all: "water_still" } },
];

export const BLOCK_MAP: Map<string, BlockDef> = new Map(
  BLOCK_CATALOG.map((b) => [b.id, b])
);

export const BLOCK_CATEGORIES: BlockCategory[] = [
  "建筑方块",
  "楼梯与台阶",
  "染色方块",
  "照明与灯具",
  "门窗栏杆与饰件",
  "红石与机关",
  "功能与工作台",
  "自然与植物",
];

// Dynamically registered blocks discovered from user's Minecraft .jar (blockstates + models)
const dynamicBlocks: BlockDef[] = [];

const VALID_SHAPES = new Set<BlockShape>([
  "cube",
  "stairs",
  "slab",
  "pillar",
  "lantern",
  "rod",
  "torch",
  "wall",
  "fence",
  "fence_gate",
  "trapdoor",
  "door",
  "button",
  "pressure_plate",
  "pane",
  "carpet",
  "rail",
  "cross",
]);

function inferColorForStem(stem: string): string {
  if (stem.includes("white") || stem.includes("quartz") || stem.includes("snow")) return "#e2e8f0";
  if (stem.includes("black") || stem.includes("obsidian") || stem.includes("netherite")) return "#27272a";
  if (stem.includes("deepslate") || stem.includes("gray")) return "#475569";
  if (stem.includes("red") || stem.includes("brick") || stem.includes("crimson")) return "#a63a33";
  if (stem.includes("orange") || stem.includes("copper") || stem.includes("acacia")) return "#c96e42";
  if (stem.includes("yellow") || stem.includes("gold") || stem.includes("sand") || stem.includes("bamboo")) return "#d9b95b";
  if (stem.includes("green") || stem.includes("lime") || stem.includes("moss") || stem.includes("emerald") || stem.includes("oxidized")) return "#4f8a5b";
  if (stem.includes("cyan") || stem.includes("prismarine") || stem.includes("warped")) return "#3d858a";
  if (stem.includes("blue") || stem.includes("lapis") || stem.includes("ice") || stem.includes("diamond")) return "#4979c2";
  if (stem.includes("purple") || stem.includes("magenta") || stem.includes("amethyst") || stem.includes("purpur")) return "#8b5da8";
  if (stem.includes("pink") || stem.includes("cherry")) return "#de9bb0";
  if (stem.includes("spruce") || stem.includes("dark_oak") || stem.includes("brown") || stem.includes("mud")) return "#6e4e35";
  if (stem.includes("oak") || stem.includes("birch") || stem.includes("jungle")) return "#a88757";
  return "#7c8594";
}

function defaultPropsForShape(shape: BlockShape): Record<string, string> | undefined {
  switch (shape) {
    case "stairs":
      return { facing: "north", half: "bottom" };
    case "slab":
      return { type: "bottom" };
    case "pillar":
      return { axis: "y" };
    case "lantern":
      return { hanging: "false" };
    case "trapdoor":
      return { facing: "north", half: "bottom", open: "false" };
    case "door":
      return { facing: "north", half: "lower", hinge: "left", open: "false" };
    case "fence_gate":
      return { facing: "north", open: "false" };
    case "button":
      return { facing: "north", face: "floor" };
    default:
      return undefined;
  }
}

/**
 * Registers ALL buildable vanilla blocks discovered from a Minecraft .jar's
 * assets/minecraft/blockstates/*.json + models/block/*.json + zh_cn.json.
 * Updates existing catalog entries with official zh_name/enName & textures if richer,
 * and adds all remaining (~700-800+) blocks seamlessly into Creative categories.
 */
export function registerDiscoveredBlocks(
  discovered: DiscoveredBlockMeta[]
): { addedCount: number; totalCount: number } {
  let addedCount = 0;

  for (const item of discovered) {
    const shape: BlockShape = VALID_SHAPES.has(item.shape as BlockShape)
      ? (item.shape as BlockShape)
      : "cube";
    const textures: BlockTextures = {
      all: item.all ?? undefined,
      top: item.top ?? undefined,
      bottom: item.bottom ?? undefined,
      side: item.side ?? undefined,
    };

    const existing = BLOCK_MAP.get(item.id);
    if (existing) {
      if (item.en_name && !existing.enName) existing.enName = item.en_name;
      if (item.zh_name && existing.name.includes(" ")) existing.name = item.zh_name;
      continue;
    }

    const stem = item.id.replace("minecraft:", "");
    const displayName = item.zh_name || translateBlockIdToZh(item.id);
    const category = classifyBlockCategory(item.id, shape);
    const isNonFullCube = shape !== "cube" && shape !== "pillar";
    const isTransparent =
      isNonFullCube ||
      stem.includes("glass") ||
      stem.includes("leaves") ||
      stem.includes("grate") ||
      stem.includes("ice") ||
      stem.includes("water") ||
      stem.includes("beacon");

    const def: BlockDef = {
      id: item.id,
      name: displayName,
      enName: item.en_name ?? stem.replace(/_/g, " "),
      category,
      color: inferColorForStem(stem),
      shape,
      defaultProperties: defaultPropsForShape(shape),
      isTransparent,
      textures,
    };

    BLOCK_MAP.set(item.id, def);
    dynamicBlocks.push(def);
    addedCount++;
  }

  return {
    addedCount,
    totalCount: BLOCK_CATALOG.length + dynamicBlocks.length,
  };
}

/** Fallback registration from bare texture stems (when loading texture-only resource packs without blockstates) */
export function registerDiscoveredJarBlocks(textureStems: string[]): BlockDef[] {
  const added: BlockDef[] = [];
  for (const stem of textureStems) {
    if (
      /(_top|_bottom|_side|_front|_back|_end|_stage\d+|_inner|_outer|_overlay|_particle|_still|_flow|_on|_off|_lit|_unlit|_base|_head|_foot|_inside|_outside|_conditional)$/.test(
        stem
      )
    ) {
      continue;
    }
    const id = `minecraft:${stem}`;
    if (BLOCK_MAP.has(id)) continue;

    const shape: BlockShape = stem.endsWith("_stairs")
      ? "stairs"
      : stem.endsWith("_slab")
      ? "slab"
      : stem.endsWith("_wall")
      ? "wall"
      : stem.endsWith("_fence_gate")
      ? "fence_gate"
      : stem.endsWith("_fence")
      ? "fence"
      : stem.endsWith("_trapdoor")
      ? "trapdoor"
      : stem.endsWith("_door")
      ? "door"
      : stem.endsWith("_button")
      ? "button"
      : stem.endsWith("_pressure_plate")
      ? "pressure_plate"
      : stem.endsWith("_carpet")
      ? "carpet"
      : stem.endsWith("_lantern")
      ? "lantern"
      : stem.endsWith("_torch")
      ? "torch"
      : stem.endsWith("_pane")
      ? "pane"
      : stem.endsWith("_rail")
      ? "rail"
      : stem.endsWith("_log") || stem.endsWith("_pillar")
      ? "pillar"
      : "cube";

    const def: BlockDef = {
      id,
      name: translateBlockIdToZh(id),
      enName: stem.replace(/_/g, " "),
      category: classifyBlockCategory(id, shape),
      color: inferColorForStem(stem),
      shape,
      defaultProperties: defaultPropsForShape(shape),
      isTransparent: shape !== "cube" && shape !== "pillar",
      textures: { all: stem },
    };
    BLOCK_MAP.set(id, def);
    dynamicBlocks.push(def);
    added.push(def);
  }
  return added;
}

export function getAllBlocks(): BlockDef[] {
  return [...BLOCK_CATALOG, ...dynamicBlocks];
}

export function getBlockDef(idOrState: string): BlockDef {
  const { blockId } = parseBlockState(idOrState);
  return (
    BLOCK_MAP.get(blockId) ?? {
      id: blockId,
      name: translateBlockIdToZh(blockId),
      category: classifyBlockCategory(blockId),
      color: inferColorForStem(blockId),
      textures: { all: blockId.replace("minecraft:", "") },
    }
  );
}

export function getAllRequestedTextureStems(): string[] {
  const stems = new Set<string>();
  for (const b of BLOCK_CATALOG) {
    if (b.textures.all) stems.add(b.textures.all);
    if (b.textures.top) stems.add(b.textures.top);
    if (b.textures.bottom) stems.add(b.textures.bottom);
    if (b.textures.side) stems.add(b.textures.side);
  }
  return Array.from(stems);
}

/**
 * Normalizes cross-version Minecraft block IDs when exporting schematics.
 * E.g. MC 1.21.9+ / 26.3 (DataVersion >= 4500) renamed minecraft:chain -> minecraft:iron_chain.
 */
export function normalizeBlockIdForDataVersion(
  blockId: string,
  mcDataVersion: number
): string {
  if (mcDataVersion >= 4500) {
    if (blockId === "minecraft:chain") return "minecraft:iron_chain";
  } else {
    if (blockId === "minecraft:iron_chain") return "minecraft:chain";
  }
  return blockId;
}
