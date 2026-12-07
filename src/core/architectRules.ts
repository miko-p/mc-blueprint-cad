export interface ArchitectRuleItem {
  id: string;
  category:
    | "人物尺度"
    | "凹凸轮廓"
    | "材质配色"
    | "结构施工"
    | "内景与夜景"
    | "自定义";
  title: string;
  rule: string;
  enabled: boolean;
  builtin?: boolean;
}

export const DEFAULT_ARCHITECT_RULES: ArchitectRuleItem[] = [
  {
    id: "rule-scale",
    category: "人物尺度",
    title: "以史蒂夫 1.8 格身高为尺度基准",
    rule: "玩家人物高 1.8 格。除非用户明确要求超巨型地标，否则普通民居层高 4~5 格（净高 3~4 格）、巴洛克/古典宫殿层高 5~7 格（净高 4~6 格）、大教堂中殿 8~12 格；门洞至少 2~3 格高、通行主拱 3~5 格高，吊灯必须留足 ≥3 格地面净空防止撞头。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-depth",
    category: "凹凸轮廓",
    title: "三层进深立面浮雕法则（禁止火柴盒平墙）",
    rule: "外立面必须具备至少 2~3 层凹凸进深：进深 0 为主墙体与半格内凹玻璃板（stained_glass_pane）；进深 +1 为楼梯圆拱窗套、倒置楼梯窗台、腰线与纤细石墙（wall）壁柱；进深 +2 为主门厅与转角的独立柱廊、楼梯柱础与多步外挑檐口。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-microdetail",
    category: "凹凸轮廓",
    title: "亚方块微雕占比 ≥ 15%（多用楼梯 / 半砖 / 石墙）",
    rule: "优先使用 stairs、slab、wall、pane、fence、end_rod、iron_bars、lantern 塑造圆拱、山花斜边、镂空女儿墙、雕像与花瓶轮廓，杜绝大面积生硬整块锯齿；综合体检中 detailRatio 建议 ≥ 15%（精雕建筑 ≥ 22%）。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-palette",
    category: "材质配色",
    title: "60-30-10 色板与同类色微渐变",
    rule: "保持 60% 主墙面（可混搭 10%~20% 同色系风化/纹理方块打破呆板）、30% 柱廊/屋顶/框架对比色、10% 鎏金/暖光/点缀色；外围树木/绿植距建筑最外侧柱廊与挑檐必须保留 ≥ 2~3 格空气净空，严禁穿模。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-mc263",
    category: "结构施工",
    title: "严格匹配 Minecraft 26.3 方块 ID 与单 Region 导出",
    rule: "MC 26.3（DataVersion 5023）已将旧版 minecraft:chain 改名为 minecraft:iron_chain（或 copper_chain）。导出 .litematic 时若 CAD 图层包围盒在 3D 空间重叠，必须默认 splitByLayer: false 合并为单 Region，防止 Litematica 空气方块互相覆盖导致缺块。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-workflow",
    category: "结构施工",
    title: "四阶段分层建模 + 体检 + 截图自检闭环",
    rule: "建造前先调用 get_architect_rules / list_style_dna / get_project_state 学习风格与可用组件（Prefab）；按「01_场地与基座 → 02_主体壳体与开洞 → 03_立面凹凸与柱廊 → 04_屋顶挑檐与天际线 → 05+_分层内景」分图层施工；完成后必须调用 check_structure_health（零浮空且评分达标）并调用 capture_viewports 抓取 iso/front/剖切图肉眼核验，发现问题立即返工。",
    enabled: true,
    builtin: true,
  },
  {
    id: "rule-lighting",
    category: "内景与夜景",
    title: "内外兼修与夜景暖光点缀",
    rule: "建筑内部需规划完整楼板、可通行楼梯、家具与主题装饰；立面窗楣、柱头、门厅与花园路灯合理嵌入 glowstone / lantern / sea_lantern 等光源，兼顾夜景层次与防刷怪。",
    enabled: true,
    builtin: true,
  },
];

export function formatRulesAsMarkdown(
  rules: ArchitectRuleItem[],
  activeDnaMarkdown?: string | null
): string {
  const activeRules = rules.filter((r) => r.enabled);
  const lines: string[] = [
    "# MC-BluePrint CAD — AI 建筑大师工程规划规范",
    "",
    "在驱动 MC-BluePrint CAD 建造任何 Minecraft 建筑前，请严格遵守以下规则：",
    "",
  ];
  activeRules.forEach((r, idx) => {
    lines.push(`${idx + 1}. **[${r.category}] ${r.title}**`);
    lines.push(`   ${r.rule}`);
  });

  if (activeDnaMarkdown) {
    lines.push("");
    lines.push("---");
    lines.push("");
    lines.push("## 当前激活的真人建筑参考风格 DNA（请参考其比例、配色与微雕工法）");
    lines.push("");
    lines.push(activeDnaMarkdown);
  }
  return lines.join("\n");
}
