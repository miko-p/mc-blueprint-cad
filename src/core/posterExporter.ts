import { getBlockDef } from "./blocks";
import { parseBlockState } from "./blockStates";
import { StructureHealthReport } from "./structureHealth";
import { captureViewport3DPng } from "./viewportCapture";
import { CompositeWorld, coordKey } from "./voxelEngine";

export interface PosterViewsBundle {
  iso: string | null;
  front: string | null;
  right: string | null;
  top: string | null;
}

export function captureFourPosterViews(): PosterViewsBundle {
  return {
    iso: captureViewport3DPng("iso"),
    front: captureViewport3DPng("front"),
    right: captureViewport3DPng("right"),
    top: captureViewport3DPng("top"),
  };
}

function loadImage(base64Png: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = `data:image/png;base64,${base64Png}`;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const ir = img.width / Math.max(1, img.height);
  const tr = w / Math.max(1, h);
  let sx = 0,
    sy = 0,
    sw = img.width,
    sh = img.height;
  if (ir > tr) {
    sw = img.height * tr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / tr;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Renders a 1920x1200 dark-blueprint HD Engineering Poster PNG (base64 without prefix)
 * containing 3D Iso + Front + Right + Top views, dimensions, score badge, and Top BOM table.
 */
export async function renderEngineeringPosterPng(
  composite: CompositeWorld,
  projectName: string,
  mcVersion: string,
  health: StructureHealthReport,
  views: PosterViewsBundle
): Promise<string> {
  const W = 1920;
  const H = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // Blueprint dark slate background + subtle engineering grid
  ctx.fillStyle = "#080f1d";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // Outer blueprint frame
  ctx.strokeStyle = "#1e3a5f";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Header Banner
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(26, 26, W - 52, 96);
  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 34px 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText(projectName || "MC-BluePrint CAD 工程蓝图", 52, 74);

  const dims = composite.bounds
    ? `${composite.bounds.sizeX} × ${composite.bounds.sizeY} × ${composite.bounds.sizeZ}`
    : "0 × 0 × 0";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "18px Consolas, 'Microsoft YaHei', monospace";
  ctx.fillText(
    `尺寸: ${dims}   |   总方块: ${composite.totalBlocks.toLocaleString()}   |   材质种类: ${composite.blockCounts.size}   |   微雕密度: ${health.detailRatioPercent}%   |   目标版本: MC ${mcVersion}`,
    52,
    106
  );

  // Architecture Score Badge
  const scoreColor =
    health.architectureScore >= 85
      ? "#10b981"
      : health.architectureScore >= 65
      ? "#38bdf8"
      : "#f59e0b";
  ctx.fillStyle = "#111c33";
  ctx.fillRect(W - 280, 42, 232, 64);
  ctx.strokeStyle = scoreColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(W - 280, 42, 232, 64);
  ctx.fillStyle = scoreColor;
  ctx.font = "bold 30px Consolas, monospace";
  ctx.fillText(`${health.architectureScore}/100`, W - 260, 84);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "14px 'Microsoft YaHei', sans-serif";
  ctx.fillText("建筑综合评分", W - 140, 79);

  // Helper to draw labeled viewport panel
  const drawPanel = async (
    label: string,
    png: string | null,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    ctx.fillStyle = "#0b1324";
    ctx.fillRect(x, y, w, h);
    if (png) {
      try {
        const img = await loadImage(png);
        drawCoverImage(ctx, img, x + 2, y + 2, w - 4, h - 4);
      } catch {
        // leave blank panel
      }
    }
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Label pill
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(x + 12, y + 12, 210, 32);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 12, y + 12, 210, 32);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 15px 'Microsoft YaHei', sans-serif";
    ctx.fillText(label, x + 24, y + 33);
  };

  // Left main 3D Iso + 3 Ortho views underneath
  await drawPanel("3D 等轴测全景 (ISO)", views.iso, 46, 144, 1340, 670);
  await drawPanel("正立面图 (FRONT)", views.front, 46, 834, 434, 316);
  await drawPanel("侧立面图 (RIGHT)", views.right, 499, 834, 434, 316);
  await drawPanel("顶视平面图 (TOP)", views.top, 952, 834, 434, 316);

  // Right sidebar: Top BOM Materials
  const rx = 1408;
  const ry = 144;
  const rw = 466;
  const rh = 1006;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.strokeRect(rx, ry, rw, rh);

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 22px 'Microsoft YaHei', sans-serif";
  ctx.fillText("BOM 工程材料清单 (Top 18)", rx + 22, ry + 42);

  const bom = Array.from(composite.blockCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18);

  let rowY = ry + 84;
  for (const [blockId, count] of bom) {
    const def = getBlockDef(blockId);
    const stacks = Math.floor(count / 64);
    const rem = count % 64;
    const qtyText = stacks > 0 ? `${count} (${stacks}组+${rem})` : `${count}`;

    ctx.fillStyle = "#111c33";
    ctx.fillRect(rx + 18, rowY - 24, rw - 36, 38);
    ctx.fillStyle = def.color;
    ctx.fillRect(rx + 28, rowY - 15, 20, 20);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.strokeRect(rx + 28, rowY - 15, 20, 20);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "15px 'Microsoft YaHei', sans-serif";
    ctx.fillText(def.name.slice(0, 14), rx + 58, rowY);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "14px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(qtyText, rx + rw - 28, rowY);
    ctx.textAlign = "left";

    rowY += 46;
  }

  // Footer signature
  ctx.fillStyle = "#64748b";
  ctx.font = "13px Consolas, sans-serif";
  ctx.fillText(
    `Generated by MC-BluePrint CAD v1.3.0  •  ${new Date().toLocaleString("zh-CN")}`,
    rx + 22,
    ry + rh - 20
  );

  const dataUrl = canvas.toDataURL("image/png");
  return dataUrl.split(",")[1] ?? "";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates an offline, printable HTML Layer-by-Layer Construction Guide
 * with overview images, full BOM table, and interactive per-Y SVG blueprints.
 */
export function buildConstructionGuideHtml(
  composite: CompositeWorld,
  projectName: string,
  mcVersion: string,
  health: StructureHealthReport,
  views: PosterViewsBundle
): string {
  const bounds = composite.bounds;
  const bom = Array.from(composite.blockCounts.entries()).sort((a, b) => b[1] - a[1]);

  const bomRowsHtml = bom
    .map(([bid, count]) => {
      const def = getBlockDef(bid);
      const stacks = Math.floor(count / 64);
      const rem = count % 64;
      const shulkers = (count / (64 * 27)).toFixed(2);
      return `<tr>
        <td><span class="swatch" style="background:${def.color}"></span>${escapeHtml(def.name)}</td>
        <td><code>${escapeHtml(bid)}</code></td>
        <td class="num">${count.toLocaleString()}</td>
        <td class="num">${stacks}组 + ${rem}</td>
        <td class="num">${shulkers} 盒</td>
      </tr>`;
    })
    .join("\n");

  const layerSections: string[] = [];
  if (bounds) {
    const cellSize = Math.max(8, Math.min(20, Math.floor(720 / Math.max(bounds.sizeX, bounds.sizeZ, 1))));
    const svgW = bounds.sizeX * cellSize + 36;
    const svgH = bounds.sizeZ * cellSize + 36;

    for (let y = bounds.minY; y <= bounds.maxY; y++) {
      const rects: string[] = [];
      const sliceCounts = new Map<string, number>();

      for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
        for (let x = bounds.minX; x <= bounds.maxX; x++) {
          const v = composite.voxels.get(coordKey(x, y, z));
          if (!v) continue;
          const baseId = parseBlockState(v.blockId).blockId;
          const def = getBlockDef(baseId);
          sliceCounts.set(baseId, (sliceCounts.get(baseId) ?? 0) + 1);
          const px = 28 + (x - bounds.minX) * cellSize;
          const py = 24 + (z - bounds.minZ) * cellSize;
          rects.push(
            `<rect x="${px}" y="${py}" width="${cellSize - 1}" height="${cellSize - 1}" fill="${def.color}"><title>(${x},${y},${z}) ${escapeHtml(def.name)} ${escapeHtml(v.blockId)}</title></rect>`
          );
        }
      }

      if (rects.length === 0) continue;

      const legendItems = Array.from(sliceCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([bid, cnt]) => {
          const def = getBlockDef(bid);
          return `<span class="chip"><span class="swatch" style="background:${def.color}"></span>${escapeHtml(def.name)} ×${cnt}</span>`;
        })
        .join("");

      layerSections.push(`<section class="layer-card">
        <h3>第 ${y - bounds.minY + 1} 层（Y = ${y}，本层共 ${rects.length} 方块）</h3>
        <div class="legend">${legendItems}</div>
        <div class="svg-wrap">
          <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">
            <rect x="28" y="24" width="${bounds.sizeX * cellSize}" height="${bounds.sizeZ * cellSize}" fill="#0a1222" stroke="#334155" />
            <text x="28" y="16" fill="#94a3b8" font-size="11" font-family="monospace">X: ${bounds.minX} .. ${bounds.maxX} →</text>
            <text x="6" y="38" fill="#94a3b8" font-size="11" font-family="monospace">Z↓</text>
            ${rects.join("")}
          </svg>
        </div>
      </section>`);
    }
  }

  const viewImg = (label: string, b64: string | null) =>
    b64
      ? `<figure><img src="data:image/png;base64,${b64}" alt="${label}" /><figcaption>${label}</figcaption></figure>`
      : "";

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(projectName)} — MC-BluePrint CAD 分层施工图册</title>
<style>
  body { font-family: "Microsoft YaHei", "Segoe UI", sans-serif; background:#0b1220; color:#e2e8f0; margin:0; padding:24px; }
  .wrap { max-width: 1120px; margin: 0 auto; }
  header { background:#0f172a; border:1px solid #334155; border-radius:10px; padding:20px 24px; margin-bottom:20px; }
  h1 { margin:0 0 8px; color:#38bdf8; font-size:26px; }
  .meta { color:#94a3b8; font-size:14px; display:flex; flex-wrap:wrap; gap:18px; }
  .views { display:grid; grid-template-columns: repeat(2, 1fr); gap:14px; margin-bottom:24px; }
  figure { margin:0; background:#0f172a; border:1px solid #1e293b; border-radius:8px; overflow:hidden; }
  figure img { width:100%; display:block; }
  figcaption { padding:8px 12px; font-size:12px; color:#94a3b8; background:#09101d; }
  table { width:100%; border-collapse:collapse; background:#0f172a; border:1px solid #334155; margin-bottom:24px; font-size:13px; }
  th, td { padding:8px 12px; border-bottom:1px solid #1e293b; text-align:left; }
  th { background:#111c33; color:#38bdf8; }
  td.num { text-align:right; font-family:Consolas, monospace; }
  .swatch { display:inline-block; width:12px; height:12px; border-radius:2px; border:1px solid rgba(255,255,255,.3); margin-right:6px; vertical-align:middle; }
  .layer-card { background:#0f172a; border:1px solid #334155; border-radius:10px; padding:16px 20px; margin-bottom:18px; page-break-inside: avoid; }
  .layer-card h3 { margin:0 0 10px; font-size:16px; color:#7dd3fc; }
  .legend { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
  .chip { background:#111c33; border:1px solid #1e293b; border-radius:4px; padding:2px 8px; font-size:12px; }
  .svg-wrap { overflow-x:auto; }
  @media print { body { background:#fff; color:#0f172a; } header, .layer-card, table, figure { border-color:#cbd5e1; background:#fff; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${escapeHtml(projectName || "MC-BluePrint CAD 建筑工程")} — 分层施工图册</h1>
    <div class="meta">
      <span>尺寸：${bounds ? `${bounds.sizeX} × ${bounds.sizeY} × ${bounds.sizeZ}` : "0"}</span>
      <span>总方块：${composite.totalBlocks.toLocaleString()}</span>
      <span>综合评分：${health.architectureScore}/100</span>
      <span>微雕密度：${health.detailRatioPercent}%</span>
      <span>目标版本：MC ${escapeHtml(mcVersion)}</span>
    </div>
  </header>

  <div class="views">
    ${viewImg("3D 等轴测视图 (ISO)", views.iso)}
    ${viewImg("正立面视图 (FRONT)", views.front)}
    ${viewImg("侧立面视图 (RIGHT)", views.right)}
    ${viewImg("顶视平面图 (TOP)", views.top)}
  </div>

  <h2>一、BOM 完整材料统计表</h2>
  <table>
    <thead><tr><th>方块名称</th><th>Minecraft ID</th><th style="text-align:right">数量</th><th style="text-align:right">组数 (64)</th><th style="text-align:right">潜影盒</th></tr></thead>
    <tbody>${bomRowsHtml}</tbody>
  </table>

  <h2>二、逐层 Y 切片平面施工图（共 ${layerSections.length} 层，鼠标悬停方块可查看精确坐标）</h2>
  ${layerSections.join("\n")}
</div>
</body>
</html>`;
}
