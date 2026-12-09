import React, { useEffect, useMemo, useRef, useState } from "react";
import { getBlockDef } from "../core/blocks";
import { mirrorBlockState, parseBlockState } from "../core/blockStates";
import {
  Vec2i,
  datumAxisLabels,
  planeToWorld,
  worldToPlane,
} from "../core/datum";
import { createDefaultFeature } from "../core/parametric";
import { instantiatePrefab, transformVoxelList } from "../core/prefabs";
import { registerViewport2DCapture } from "../core/viewportCapture";
import {
  applySymmetry2D,
  extrudePlanePoints,
  rasterizeArch,
  rasterizeBezierCurve,
  rasterizeCircle,
  rasterizeEllipse,
  rasterizeLine,
  rasterizePolygon,
  rasterizeRect,
} from "../core/sketchAlgorithms";
import { CompositeWorld, coordKey, parseCoordKey } from "../core/voxelEngine";
import { useEditorStore } from "../store/editorStore";

interface Viewport2DProps {
  composite: CompositeWorld;
}

const RULER_SIZE = 24;

export const Viewport2D: React.FC<Viewport2DProps> = ({ composite }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const datums = useEditorStore((s) => s.datums);
  const activeDatumId = useEditorStore((s) => s.activeDatumId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setSelectedBlockId = useEditorStore((s) => s.setSelectedBlockId);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const toolOptions = useEditorStore((s) => s.toolOptions);
  const applyVoxelBatch = useEditorStore((s) => s.applyVoxelBatch);
  const stampPrefabAt = useEditorStore((s) => s.stampPrefabAt);
  const setSelectionBox = useEditorStore((s) => s.setSelectionBox);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const clipboard = useEditorStore((s) => s.clipboard);
  const clipboardRotation = useEditorStore((s) => s.clipboardRotation);
  const clipboardMirrorX = useEditorStore((s) => s.clipboardMirrorX);
  const clipboardMirrorZ = useEditorStore((s) => s.clipboardMirrorZ);
  const pasteClipboardAt = useEditorStore((s) => s.pasteClipboardAt);
  const prefabs = useEditorStore((s) => s.prefabs);
  const selectedPrefabId = useEditorStore((s) => s.selectedPrefabId);
  const prefabRotation = useEditorStore((s) => s.prefabRotation);
  const referenceImages = useEditorStore((s) => s.referenceImages);
  const resourcePack = useEditorStore((s) => s.resourcePack);
  const renderStyle = useEditorStore((s) => s.renderStyle);

  const activeDatum = useMemo(
    () => datums.find((d) => d.id === activeDatumId) ?? datums[0],
    [datums, activeDatumId]
  );
  const axisMeta = useMemo(
    () => datumAxisLabels(activeDatum.axis),
    [activeDatum.axis]
  );

  // Camera state: screen center corresponds to (camU, camV) in datum space
  const [cam, setCam] = useState({ u: 0, v: 0, zoom: 26 });
  const [hoverCell, setHoverCell] = useState<Vec2i | null>(null);
  const [dragStart, setDragStart] = useState<Vec2i | null>(null);
  const [dragCurrent, setDragCurrent] = useState<Vec2i | null>(null);
  const [shiftHeld, setShiftHeld] = useState(false);

  const isPanningRef = useRef(false);
  const panAnchorRef = useRef({ x: 0, y: 0, camU: 0, camV: 0 });
  const brushPointsRef = useRef<Vec2i[]>([]);
  const dragStartRef = useRef<Vec2i | null>(null);
  const dragCurrentRef = useRef<Vec2i | null>(null);
  const altEraseRef = useRef(false);
  const shiftHeldRef = useRef(false);
  const isDrawingRef = useRef(false);

  // Cached HTMLImageElements for 2D block textures & reference underlays
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const refImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [imgTick, setImgTick] = useState(0);

  useEffect(() => {
    const cache = new Map<string, HTMLImageElement>();
    if (referenceImages.length === 0) {
      refImageCacheRef.current = cache;
      setImgTick((t) => t + 1);
      return;
    }
    let pending = referenceImages.length;
    for (const r of referenceImages) {
      const img = new Image();
      img.onload = () => {
        cache.set(r.id, img);
        pending--;
        if (pending === 0) {
          refImageCacheRef.current = cache;
          setImgTick((t) => t + 1);
        }
      };
      img.onerror = () => {
        pending--;
        if (pending === 0) {
          refImageCacheRef.current = cache;
          setImgTick((t) => t + 1);
        }
      };
      img.src = r.dataUrl;
    }
  }, [referenceImages]);

  useEffect(() => {
    const cache = new Map<string, HTMLImageElement>();
    const entries = Object.entries(resourcePack.textures);
    if (entries.length === 0) {
      imageCacheRef.current = cache;
      setImgTick((t) => t + 1);
      return;
    }
    let pending = entries.length;
    for (const [stem, url] of entries) {
      const img = new Image();
      img.onload = () => {
        cache.set(stem, img);
        pending--;
        if (pending === 0) {
          imageCacheRef.current = cache;
          setImgTick((t) => t + 1);
        }
      };
      img.onerror = () => {
        pending--;
        if (pending === 0) {
          imageCacheRef.current = cache;
          setImgTick((t) => t + 1);
        }
      };
      img.src = url;
    }
  }, [resourcePack.textures]);

  // Project composite voxels onto current slice (depth === 0) and onion-skin slice (depth === -1)
  const { currentSlice, onionSlice } = useMemo(() => {
    const curr = new Map<string, { u: number; v: number; blockId: string; ghostXRay: boolean }>();
    const onion = new Map<string, { u: number; v: number; blockId: string }>();

    for (const [k, voxel] of composite.voxels.entries()) {
      const [x, y, z] = parseCoordKey(k);
      const proj = worldToPlane(activeDatum, x, y, z);
      const pk = `${proj.u},${proj.v}`;
      if (proj.depth === 0) {
        curr.set(pk, {
          u: proj.u,
          v: proj.v,
          blockId: voxel.blockId,
          ghostXRay: voxel.ghostXRay,
        });
      } else if (proj.depth === -1) {
        onion.set(pk, { u: proj.u, v: proj.v, blockId: voxel.blockId });
      }
    }
    return { currentSlice: curr, onionSlice: onion };
  }, [composite, activeDatum]);

  // Screen <-> Datum coordinate helpers
  const screenToCell = (clientX: number, clientY: number): Vec2i | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cx = RULER_SIZE + (rect.width - RULER_SIZE) / 2;
    const cy = RULER_SIZE + (rect.height - RULER_SIZE) / 2;

    const u = Math.floor((sx - cx) / cam.zoom + cam.u);
    const vRaw = axisMeta.vPointsUp
      ? Math.floor((cy - sy) / cam.zoom + cam.v)
      : Math.floor((sy - cy) / cam.zoom + cam.v);
    return { u, v: vRaw };
  };

  // Compute live preview cells during shape drag or hover
  const previewCells = useMemo<Vec2i[]>(() => {
    if (isDrawingRef.current && (activeTool === "brush" || activeTool === "eraser")) {
      return applySymmetry2D(brushPointsRef.current, toolOptions);
    }
    if (dragStart && dragCurrent) {
      let raw: Vec2i[] = [];
      if (activeTool === "line") {
        raw = rasterizeLine(
          dragStart.u,
          dragStart.v,
          dragCurrent.u,
          dragCurrent.v,
          shiftHeld || toolOptions.orthoLock
        );
      } else if (activeTool === "rect") {
        raw = rasterizeRect(
          dragStart.u,
          dragStart.v,
          dragCurrent.u,
          dragCurrent.v,
          toolOptions.filled
        );
      } else if (activeTool === "box_erase" || activeTool === "select") {
        raw = rasterizeRect(
          dragStart.u,
          dragStart.v,
          dragCurrent.u,
          dragCurrent.v,
          true
        );
      } else if (activeTool === "circle") {
        const radius = Math.round(
          Math.hypot(dragCurrent.u - dragStart.u, dragCurrent.v - dragStart.v)
        );
        raw = rasterizeCircle(
          dragStart.u,
          dragStart.v,
          radius,
          toolOptions.evenCenter,
          toolOptions.filled
        );
      } else if (activeTool === "ellipse") {
        raw = rasterizeEllipse(
          dragStart.u,
          dragStart.v,
          Math.abs(dragCurrent.u - dragStart.u),
          Math.abs(dragCurrent.v - dragStart.v),
          toolOptions.filled
        );
      } else if (activeTool === "polygon") {
        const radius = Math.max(
          1,
          Math.round(Math.hypot(dragCurrent.u - dragStart.u, dragCurrent.v - dragStart.v))
        );
        raw = rasterizePolygon(
          dragStart.u,
          dragStart.v,
          radius,
          toolOptions.polygonSides,
          0,
          toolOptions.filled
        );
      } else if (activeTool === "arch") {
        raw = rasterizeArch(
          dragStart.u,
          dragStart.v,
          dragCurrent.u,
          dragCurrent.v,
          toolOptions.archStyle,
          toolOptions.filled
        );
      } else if (activeTool === "bezier") {
        const midU = (dragStart.u + dragCurrent.u) / 2;
        const midV = (dragStart.v + dragCurrent.v) / 2;
        const du = dragCurrent.u - dragStart.u;
        const dv = dragCurrent.v - dragStart.v;
        const len = Math.max(1, Math.hypot(du, dv));
        const sign = shiftHeld ? -1 : 1;
        const bulge = toolOptions.bezierBulge * sign;
        const ctrl = {
          u: Math.round(midU - (dv / len) * bulge),
          v: Math.round(midV + (du / len) * bulge),
        };
        raw = rasterizeBezierCurve(dragStart, ctrl, dragCurrent, toolOptions.filled);
      }
      return applySymmetry2D(raw, toolOptions);
    }
    if (hoverCell && activeTool === "prefab") {
      const prefab = prefabs.find((p) => p.id === selectedPrefabId);
      if (!prefab) return [];
      const anchor = planeToWorld(activeDatum, hoverCell.u, hoverCell.v);
      const placed = instantiatePrefab(prefab, anchor, prefabRotation);
      const seen = new Set<string>();
      const out: Vec2i[] = [];
      for (const item of placed) {
        const proj = worldToPlane(
          activeDatum,
          item.coord.x,
          item.coord.y,
          item.coord.z
        );
        const k = `${proj.u},${proj.v}`;
        if (!seen.has(k)) {
          seen.add(k);
          out.push({ u: proj.u, v: proj.v });
        }
      }
      return out;
    }
    if (hoverCell && activeTool === "paste" && clipboard) {
      const anchor = planeToWorld(activeDatum, hoverCell.u, hoverCell.v);
      const placed = transformVoxelList(
        clipboard.voxels,
        anchor,
        clipboardRotation,
        clipboardMirrorX,
        clipboardMirrorZ
      );
      const seen = new Set<string>();
      const out: Vec2i[] = [];
      for (const item of placed) {
        const proj = worldToPlane(
          activeDatum,
          item.coord.x,
          item.coord.y,
          item.coord.z
        );
        const k = `${proj.u},${proj.v}`;
        if (!seen.has(k)) {
          seen.add(k);
          out.push({ u: proj.u, v: proj.v });
        }
      }
      return out;
    }
    if (hoverCell && activeTool !== "eyedropper") {
      return applySymmetry2D([hoverCell], toolOptions);
    }
    return [];
  }, [
    activeTool,
    dragStart,
    dragCurrent,
    hoverCell,
    toolOptions,
    shiftHeld,
    prefabs,
    selectedPrefabId,
    prefabRotation,
    clipboard,
    clipboardRotation,
    clipboardMirrorX,
    clipboardMirrorZ,
    activeDatum,
  ]);

  // Keyboard tracking for Shift ortho-lock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeldRef.current = true;
        setShiftHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeldRef.current = false;
        setShiftHeld(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // Register 2D Datum Sketch PNG capture for AI MCP visual verification
  useEffect(() => {
    registerViewport2DCapture(() => {
      const c = canvasRef.current;
      if (!c) return null;
      const dataUrl = c.toDataURL("image/png");
      const comma = dataUrl.indexOf(",");
      return comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl;
    });
    return () => registerViewport2DCapture(null);
  }, []);

  // Main Canvas draw loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      // Background (blueprint navy or sleek CAD dark)
      ctx.fillStyle = renderStyle === "blueprint" ? "#081c3a" : "#0b1324";
      ctx.fillRect(0, 0, w, h);

      const cx = RULER_SIZE + (w - RULER_SIZE) / 2;
      const cy = RULER_SIZE + (h - RULER_SIZE) / 2;
      const z = cam.zoom;

      const cellToScreen = (u: number, v: number) => {
        const sx = cx + (u - cam.u) * z;
        const sy = axisMeta.vPointsUp
          ? cy - (v - cam.v + 1) * z
          : cy + (v - cam.v) * z;
        return { sx, sy };
      };

      const minU = Math.floor((RULER_SIZE - cx) / z + cam.u) - 1;
      const maxU = Math.ceil((w - cx) / z + cam.u) + 1;
      const minV = axisMeta.vPointsUp
        ? Math.floor((cy - h) / z + cam.v) - 1
        : Math.floor((RULER_SIZE - cy) / z + cam.v) - 1;
      const maxV = axisMeta.vPointsUp
        ? Math.ceil((cy - RULER_SIZE) / z + cam.v) + 1
        : Math.ceil((h - cy) / z + cam.v) + 1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(RULER_SIZE, RULER_SIZE, w - RULER_SIZE, h - RULER_SIZE);
      ctx.clip();

      // 0. Reference Image Underlays bound to this Datum Plane
      for (const refImg of referenceImages) {
        if (!refImg.visible || refImg.datumId !== activeDatum.id) continue;
        const img = refImageCacheRef.current.get(refImg.id);
        if (!img) continue;
        const topLeft = cellToScreen(
          refImg.offsetU - refImg.widthBlocks / 2,
          axisMeta.vPointsUp
            ? refImg.offsetV + refImg.heightBlocks / 2 - 1
            : refImg.offsetV - refImg.heightBlocks / 2
        );
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, refImg.opacity));
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
          img,
          topLeft.sx,
          topLeft.sy,
          refImg.widthBlocks * z,
          refImg.heightBlocks * z
        );
        ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeRect(
          topLeft.sx,
          topLeft.sy,
          refImg.widthBlocks * z,
          refImg.heightBlocks * z
        );
        ctx.restore();
      }

      // 1. Onion Skin Slice (depth = -1)
      if (toolOptions.onionSkin) {
        ctx.globalAlpha = 0.24;
        for (const item of onionSlice.values()) {
          if (item.u < minU || item.u > maxU || item.v < minV || item.v > maxV) continue;
          const { sx, sy } = cellToScreen(item.u, item.v);
          const def = getBlockDef(item.blockId);
          ctx.fillStyle = def.color;
          ctx.fillRect(sx, sy, z, z);
        }
        ctx.globalAlpha = 1;
      }

      // 2. Current Datum Slice Blocks
      for (const item of currentSlice.values()) {
        if (item.u < minU || item.u > maxU || item.v < minV || item.v > maxV) continue;
        const { sx, sy } = cellToScreen(item.u, item.v);
        const def = getBlockDef(item.blockId);
        const texStem =
          activeDatum.axis === "Y"
            ? def.textures.top ?? def.textures.all
            : def.textures.side ?? def.textures.all;
        const img =
          renderStyle === "textured" && texStem
            ? imageCacheRef.current.get(texStem)
            : undefined;

        ctx.globalAlpha = item.ghostXRay ? 0.35 : def.isTransparent ? 0.72 : 1.0;

        if (renderStyle === "blueprint") {
          ctx.fillStyle = "#144272";
          ctx.fillRect(sx, sy, z, z);
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 1;
          ctx.strokeRect(sx + 0.5, sy + 0.5, z - 1, z - 1);
        } else if (img) {
          const frame = Math.min(img.width, img.height);
          ctx.drawImage(img, 0, 0, frame, frame, sx, sy, z, z);
        } else {
          ctx.fillStyle = def.color;
          ctx.fillRect(sx, sy, z, z);
          if (z >= 10) {
            ctx.strokeStyle = "rgba(255,255,255,0.18)";
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, z - 1, z - 1);
          }
        }

        // Draw subtle directional indicator for stairs / slabs / oriented logs when zoomed in
        if (z >= 16 && (def.shape === "stairs" || def.shape === "slab")) {
          const parsed = parseBlockState(item.blockId);
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.font = `bold ${Math.max(9, Math.floor(z * 0.42))}px Consolas, monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          let glyph = "";
          if (def.shape === "stairs") {
            const f = parsed.properties.facing ?? "north";
            glyph = f === "north" ? "↑" : f === "south" ? "↓" : f === "east" ? "→" : "←";
          } else {
            const t = parsed.properties.type ?? "bottom";
            glyph = t === "top" ? "▀" : t === "double" ? "█" : "▄";
          }
          ctx.fillText(glyph, sx + z / 2, sy + z / 2);
        }
      }
      ctx.globalAlpha = 1;

      // 3. CAD Grid Lines
      if (z >= 6) {
        ctx.beginPath();
        ctx.strokeStyle =
          renderStyle === "blueprint"
            ? "rgba(56, 189, 248, 0.16)"
            : "rgba(148, 163, 184, 0.11)";
        ctx.lineWidth = 1;
        for (let u = minU; u <= maxU; u++) {
          const sx = Math.round(cx + (u - cam.u) * z) + 0.5;
          ctx.moveTo(sx, RULER_SIZE);
          ctx.lineTo(sx, h);
        }
        for (let v = minV; v <= maxV; v++) {
          const sy =
            Math.round(
              axisMeta.vPointsUp ? cy - (v - cam.v) * z : cy + (v - cam.v) * z
            ) + 0.5;
          ctx.moveTo(RULER_SIZE, sy);
          ctx.lineTo(w, sy);
        }
        ctx.stroke();
      }

      // Major Chunk Grid (every 8 / 16 blocks)
      const majorStep = z < 10 ? 16 : 8;
      ctx.beginPath();
      ctx.strokeStyle =
        renderStyle === "blueprint"
          ? "rgba(56, 189, 248, 0.35)"
          : "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 1;
      for (let u = Math.floor(minU / majorStep) * majorStep; u <= maxU; u += majorStep) {
        const sx = Math.round(cx + (u - cam.u) * z) + 0.5;
        ctx.moveTo(sx, RULER_SIZE);
        ctx.lineTo(sx, h);
      }
      for (let v = Math.floor(minV / majorStep) * majorStep; v <= maxV; v += majorStep) {
        const sy =
          Math.round(
            axisMeta.vPointsUp ? cy - (v - cam.v) * z : cy + (v - cam.v) * z
          ) + 0.5;
        ctx.moveTo(RULER_SIZE, sy);
        ctx.lineTo(w, sy);
      }
      ctx.stroke();

      // Origin Axes (0, 0)
      const ox = Math.round(cx + (0 - cam.u) * z) + 0.5;
      const oy =
        Math.round(axisMeta.vPointsUp ? cy - (0 - cam.v) * z : cy + (0 - cam.v) * z) +
        0.5;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox, RULER_SIZE);
      ctx.lineTo(ox, h);
      ctx.moveTo(RULER_SIZE, oy);
      ctx.lineTo(w, oy);
      ctx.stroke();

      // Symmetry Axes (dashed magenta)
      if (toolOptions.mirrorU || toolOptions.mirrorV) {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = "#e879f9";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (toolOptions.mirrorU) {
          const sx = cx + (toolOptions.axisU + 0.5 - cam.u) * z;
          ctx.moveTo(sx, RULER_SIZE);
          ctx.lineTo(sx, h);
        }
        if (toolOptions.mirrorV) {
          const sy = axisMeta.vPointsUp
            ? cy - (toolOptions.axisV + 0.5 - cam.v) * z
            : cy + (toolOptions.axisV + 0.5 - cam.v) * z;
          ctx.moveTo(RULER_SIZE, sy);
          ctx.lineTo(w, sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 3.5 Active Selection Box Marquee (projected onto current Datum Plane)
      if (selectionBox) {
        const pMin = worldToPlane(
          activeDatum,
          selectionBox.minX,
          selectionBox.minY,
          selectionBox.minZ
        );
        const pMax = worldToPlane(
          activeDatum,
          selectionBox.maxX,
          selectionBox.maxY,
          selectionBox.maxZ
        );
        const uMin = Math.min(pMin.u, pMax.u);
        const uMax = Math.max(pMin.u, pMax.u);
        const vMin = Math.min(pMin.v, pMax.v);
        const vMax = Math.max(pMin.v, pMax.v);

        const tl = cellToScreen(uMin, axisMeta.vPointsUp ? vMax : vMin);
        const bw = (uMax - uMin + 1) * z;
        const bh = (vMax - vMin + 1) * z;

        ctx.save();
        ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(tl.sx, tl.sy, bw, bh);
        ctx.strokeRect(tl.sx + 0.5, tl.sy + 0.5, bw - 1, bh - 1);
        ctx.restore();
      }

      // 4. Live Drawing Preview Overlay
      if (previewCells.length > 0) {
        const isErase =
          activeTool === "eraser" ||
          activeTool === "box_erase" ||
          altEraseRef.current;
        const isPrefab = activeTool === "prefab";
        const isPaste = activeTool === "paste";
        const isSelect = activeTool === "select";
        ctx.fillStyle = isErase
          ? "rgba(244, 63, 94, 0.38)"
          : isSelect
          ? "rgba(250, 204, 21, 0.28)"
          : isPaste
          ? "rgba(167, 139, 250, 0.42)"
          : isPrefab
          ? "rgba(16, 185, 129, 0.38)"
          : "rgba(56, 189, 248, 0.42)";
        ctx.strokeStyle = isErase
          ? "#fb7185"
          : isSelect
          ? "#facc15"
          : isPaste
          ? "#a78bfa"
          : isPrefab
          ? "#34d399"
          : "#38bdf8";
        ctx.lineWidth = 1.2;
        for (const p of previewCells) {
          const { sx, sy } = cellToScreen(p.u, p.v);
          ctx.fillRect(sx, sy, z, z);
          ctx.strokeRect(sx + 0.5, sy + 0.5, z - 1, z - 1);
        }
      }

      ctx.restore();

      // 5. Top & Left CAD Rulers
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, w, RULER_SIZE);
      ctx.fillRect(0, 0, RULER_SIZE, h);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(RULER_SIZE, 0);
      ctx.lineTo(RULER_SIZE, h);
      ctx.moveTo(0, RULER_SIZE);
      ctx.lineTo(w, RULER_SIZE);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "10px Consolas, monospace";
      const labelStep = z >= 22 ? 2 : z >= 12 ? 4 : 8;

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (
        let u = Math.floor(minU / labelStep) * labelStep;
        u <= maxU;
        u += labelStep
      ) {
        const sx = cx + (u + 0.5 - cam.u) * z;
        if (sx > RULER_SIZE + 8 && sx < w - 8) {
          ctx.fillText(String(u), sx, RULER_SIZE / 2);
        }
      }

      ctx.textAlign = "right";
      for (
        let v = Math.floor(minV / labelStep) * labelStep;
        v <= maxV;
        v += labelStep
      ) {
        const sy = axisMeta.vPointsUp
          ? cy - (v + 0.5 - cam.v) * z
          : cy + (v + 0.5 - cam.v) * z;
        if (sy > RULER_SIZE + 8 && sy < h - 8) {
          ctx.fillText(String(v), RULER_SIZE - 4, sy);
        }
      }

      // Corner Axis Label
      ctx.fillStyle = "#38bdf8";
      ctx.textAlign = "center";
      ctx.fillText(`${axisMeta.uLabel}/${axisMeta.vLabel}`, RULER_SIZE / 2, RULER_SIZE / 2);
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [
    cam,
    currentSlice,
    onionSlice,
    previewCells,
    activeDatum,
    axisMeta,
    toolOptions,
    activeTool,
    renderStyle,
    imgTick,
    referenceImages,
    selectionBox,
  ]);

  // Pointer event handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    // Release focus from any text input/select so Ctrl+Z / tool hotkeys always work
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // Middle or Right button pans
    if (e.button === 1 || e.button === 2) {
      isPanningRef.current = true;
      panAnchorRef.current = {
        x: e.clientX,
        y: e.clientY,
        camU: cam.u,
        camV: cam.v,
      };
      return;
    }

    if (e.button !== 0) return;
    const cell = screenToCell(e.clientX, e.clientY);
    if (!cell) return;

    if (activeTool === "eyedropper") {
      const worldPos = planeToWorld(activeDatum, cell.u, cell.v);
      const hit = composite.voxels.get(coordKey(worldPos.x, worldPos.y, worldPos.z));
      if (hit) {
        const parsed = parseBlockState(hit.blockId);
        setSelectedBlockId(parsed.blockId);
        setActiveTool("brush");
      }
      return;
    }

    if (activeTool === "prefab") {
      const anchor = planeToWorld(activeDatum, cell.u, cell.v);
      stampPrefabAt(anchor);
      return;
    }

    if (activeTool === "paste") {
      const anchor = planeToWorld(activeDatum, cell.u, cell.v);
      pasteClipboardAt(anchor);
      return;
    }

    isDrawingRef.current = true;
    altEraseRef.current = e.altKey;
    dragStartRef.current = cell;
    dragCurrentRef.current = cell;
    setDragStart(cell);
    setDragCurrent(cell);
    if (activeTool === "brush" || activeTool === "eraser") {
      brushPointsRef.current = [cell];
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanningRef.current) {
      const dx = e.clientX - panAnchorRef.current.x;
      const dy = e.clientY - panAnchorRef.current.y;
      setCam((prev) => ({
        ...prev,
        u: panAnchorRef.current.camU - dx / prev.zoom,
        v: axisMeta.vPointsUp
          ? panAnchorRef.current.camV + dy / prev.zoom
          : panAnchorRef.current.camV - dy / prev.zoom,
      }));
      return;
    }

    const cell = screenToCell(e.clientX, e.clientY);
    setHoverCell(cell);
    if (!isDrawingRef.current || !cell) return;

    dragCurrentRef.current = cell;
    if (activeTool === "brush" || activeTool === "eraser") {
      const prev = brushPointsRef.current[brushPointsRef.current.length - 1];
      if (!prev || prev.u !== cell.u || prev.v !== cell.v) {
        const segment = prev
          ? rasterizeLine(prev.u, prev.v, cell.u, cell.v)
          : [cell];
        brushPointsRef.current = [...brushPointsRef.current, ...segment];
        setDragCurrent({ ...cell });
      }
    } else {
      setDragCurrent(cell);
    }
  };

  const finishDrawing = () => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      return;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    const start = dragStartRef.current;
    const curr = dragCurrentRef.current;
    const altErase = altEraseRef.current;
    altEraseRef.current = false;

    // Box Selection Tool: compute exact 3D SelectionBox from 2D drag + Extrude (or full depth)
    if (activeTool === "select" && start && curr) {
      const w0 = planeToWorld(activeDatum, start.u, start.v);
      const w1 = planeToWorld(activeDatum, curr.u, curr.v);
      let minX = Math.min(w0.x, w1.x);
      let maxX = Math.max(w0.x, w1.x);
      let minY = Math.min(w0.y, w1.y);
      let maxY = Math.max(w0.y, w1.y);
      let minZ = Math.min(w0.z, w1.z);
      let maxZ = Math.max(w0.z, w1.z);

      if (toolOptions.selectFullDepth && composite.bounds) {
        if (activeDatum.axis === "Y") {
          minY = composite.bounds.minY;
          maxY = composite.bounds.maxY;
        } else if (activeDatum.axis === "Z") {
          minZ = composite.bounds.minZ;
          maxZ = composite.bounds.maxZ;
        } else {
          minX = composite.bounds.minX;
          maxX = composite.bounds.maxX;
        }
      } else {
        const h = toolOptions.extrudeHeight === 0 ? 1 : Math.trunc(toolOptions.extrudeHeight);
        const span = Math.abs(h) - 1;
        const dir = h > 0 ? 1 : -1;
        if (activeDatum.axis === "Y") {
          const endY = minY + span * dir;
          minY = Math.min(minY, endY);
          maxY = Math.max(maxY, endY);
        } else if (activeDatum.axis === "Z") {
          const endZ = minZ + span * dir;
          minZ = Math.min(minZ, endZ);
          maxZ = Math.max(maxZ, endZ);
        } else {
          const endX = minX + span * dir;
          minX = Math.min(minX, endX);
          maxX = Math.max(maxX, endX);
        }
      }

      setSelectionBox({ minX, minY, minZ, maxX, maxY, maxZ });
      useEditorStore
        .getState()
        .setStatusMessage(
          `已框选 3D 区域：${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}（Ctrl+C 复制 / Ctrl+X 剪切 / Delete 删除）`
        );

      brushPointsRef.current = [];
      dragStartRef.current = null;
      dragCurrentRef.current = null;
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    const isErase =
      activeTool === "eraser" || activeTool === "box_erase" || altErase;
    const store = useEditorStore.getState();
    const activeLayer = store.layers.find((l) => l.id === store.activeLayerId);
    const activeBlockState = store.getActiveBlockState();

    // When SolidWorks Parametric Sketch mode is enabled on the Ribbon,
    // drawing 2D primitives creates live editable ParametricFeatures on the unified layer!
    if (
      toolOptions.sketchAsFeature &&
      activeLayer &&
      !activeLayer.locked &&
      start &&
      curr &&
      (activeTool === "rect" ||
        activeTool === "circle" ||
        activeTool === "line" ||
        activeTool === "ellipse" ||
        activeTool === "polygon" ||
        activeTool === "arch" ||
        activeTool === "bezier" ||
        activeTool === "box_erase")
    ) {
      const isCut = activeTool === "box_erase" || altErase;
      const shape =
        activeTool === "circle"
          ? "circle"
          : activeTool === "line"
          ? "line"
          : activeTool === "ellipse"
          ? "ellipse"
          : activeTool === "polygon"
          ? "polygon"
          : activeTool === "arch"
          ? "arch"
          : activeTool === "bezier"
          ? "bezier"
          : "rect";
      const feat = createDefaultFeature(
        shape,
        activeDatum,
        activeBlockState,
        isCut ? "extrude_cut" : "extrude"
      );
      feat.u0 = start.u;
      feat.v0 = start.v;
      feat.u1 = curr.u;
      feat.v1 = curr.v;
      feat.cu = start.u;
      feat.cv = start.v;
      feat.radius = Math.max(1, Math.round(Math.hypot(curr.u - start.u, curr.v - start.v)));
      feat.rx = Math.abs(curr.u - start.u);
      feat.rv = Math.abs(curr.v - start.v);
      feat.polygonSides = toolOptions.polygonSides;
      feat.archStyle = toolOptions.archStyle;
      if (shape === "bezier") {
        const midU = (start.u + curr.u) / 2;
        const midV = (start.v + curr.v) / 2;
        const du = curr.u - start.u;
        const dv = curr.v - start.v;
        const len = Math.max(1, Math.hypot(du, dv));
        const sign = shiftHeldRef.current ? -1 : 1;
        const bulge = toolOptions.bezierBulge * sign;
        feat.ctrlU = Math.round(midU - (dv / len) * bulge);
        feat.ctrlV = Math.round(midV + (du / len) * bulge);
      }
      feat.evenCenter = toolOptions.evenCenter;
      feat.filled = isCut ? true : toolOptions.filled;
      feat.extrudeHeight = toolOptions.extrudeHeight;
      store.addParametricFeature(activeLayer.id, feat);

      brushPointsRef.current = [];
      dragStartRef.current = null;
      dragCurrentRef.current = null;
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    let raw2D: Vec2i[] = [];
    if (activeTool === "brush" || activeTool === "eraser") {
      raw2D =
        brushPointsRef.current.length > 0
          ? brushPointsRef.current
          : start
          ? [start]
          : [];
    } else if (start && curr) {
      if (activeTool === "line") {
        raw2D = rasterizeLine(
          start.u,
          start.v,
          curr.u,
          curr.v,
          shiftHeldRef.current || toolOptions.orthoLock
        );
      } else if (activeTool === "rect") {
        raw2D = rasterizeRect(start.u, start.v, curr.u, curr.v, toolOptions.filled);
      } else if (activeTool === "box_erase") {
        raw2D = rasterizeRect(start.u, start.v, curr.u, curr.v, true);
      } else if (activeTool === "circle") {
        const radius = Math.round(Math.hypot(curr.u - start.u, curr.v - start.v));
        raw2D = rasterizeCircle(
          start.u,
          start.v,
          radius,
          toolOptions.evenCenter,
          toolOptions.filled
        );
      } else if (activeTool === "ellipse") {
        raw2D = rasterizeEllipse(
          start.u,
          start.v,
          Math.abs(curr.u - start.u),
          Math.abs(curr.v - start.v),
          toolOptions.filled
        );
      } else if (activeTool === "polygon") {
        const radius = Math.max(
          1,
          Math.round(Math.hypot(curr.u - start.u, curr.v - start.v))
        );
        raw2D = rasterizePolygon(
          start.u,
          start.v,
          radius,
          toolOptions.polygonSides,
          0,
          toolOptions.filled
        );
      } else if (activeTool === "arch") {
        raw2D = rasterizeArch(
          start.u,
          start.v,
          curr.u,
          curr.v,
          toolOptions.archStyle,
          toolOptions.filled
        );
      } else if (activeTool === "bezier") {
        const midU = (start.u + curr.u) / 2;
        const midV = (start.v + curr.v) / 2;
        const du = curr.u - start.u;
        const dv = curr.v - start.v;
        const len = Math.max(1, Math.hypot(du, dv));
        const sign = shiftHeldRef.current ? -1 : 1;
        const bulge = toolOptions.bezierBulge * sign;
        const ctrl = {
          u: Math.round(midU - (dv / len) * bulge),
          v: Math.round(midV + (du / len) * bulge),
        };
        raw2D = rasterizeBezierCurve(start, ctrl, curr, toolOptions.filled);
      }
    }

    if (raw2D.length > 0) {
      const toolNames: Record<string, string> = {
        brush: "画笔绘制",
        eraser: "橡皮擦除",
        box_erase: "框选删除",
        line: "直线绘制",
        rect: "矩形绘制",
        circle: "圆形绘制",
        ellipse: "椭圆绘制",
        polygon: "多边形绘制",
        arch: "拱门绘制",
        bezier: "贝塞尔弧绘制",
      };
      const opLabel = altErase ? "Alt 快捷删除" : toolNames[activeTool] ?? "编辑";

      if (isErase || (!toolOptions.mirrorU && !toolOptions.mirrorV)) {
        const pts2D = applySymmetry2D(raw2D, toolOptions);
        const worldCoords = extrudePlanePoints(
          activeDatum,
          pts2D,
          toolOptions.extrudeHeight
        );
        applyVoxelBatch(worldCoords, isErase ? null : activeBlockState, opLabel);
      } else {
        // Smart Symmetry BlockState Mirroring (automatically flips stair facing on mirrored quadrants!)
        const uAxisWorld: "X" | "Z" | null =
          activeDatum.axis === "Y" || activeDatum.axis === "Z" ? "X" : "Z";
        const vAxisWorld: "X" | "Z" | null = activeDatum.axis === "Y" ? "Z" : null;

        const baseCoords = extrudePlanePoints(activeDatum, raw2D, toolOptions.extrudeHeight);
        applyVoxelBatch(baseCoords, activeBlockState, opLabel);

        if (toolOptions.mirrorU) {
          const ptsU = raw2D.map((p) => ({ u: 2 * toolOptions.axisU - p.u, v: p.v }));
          const stU = uAxisWorld
            ? mirrorBlockState(activeBlockState, uAxisWorld)
            : activeBlockState;
          applyVoxelBatch(
            extrudePlanePoints(activeDatum, ptsU, toolOptions.extrudeHeight),
            stU,
            `${opLabel} (镜像U)`
          );
        }
        if (toolOptions.mirrorV) {
          const ptsV = raw2D.map((p) => ({ u: p.u, v: 2 * toolOptions.axisV - p.v }));
          const stV = vAxisWorld
            ? mirrorBlockState(activeBlockState, vAxisWorld)
            : activeBlockState;
          applyVoxelBatch(
            extrudePlanePoints(activeDatum, ptsV, toolOptions.extrudeHeight),
            stV,
            `${opLabel} (镜像V)`
          );
        }
        if (toolOptions.mirrorU && toolOptions.mirrorV) {
          const ptsUV = raw2D.map((p) => ({
            u: 2 * toolOptions.axisU - p.u,
            v: 2 * toolOptions.axisV - p.v,
          }));
          let stUV = activeBlockState;
          if (uAxisWorld) stUV = mirrorBlockState(stUV, uAxisWorld);
          if (vAxisWorld) stUV = mirrorBlockState(stUV, vAxisWorld);
          applyVoxelBatch(
            extrudePlanePoints(activeDatum, ptsUV, toolOptions.extrudeHeight),
            stUV,
            `${opLabel} (双轴镜像)`
          );
        }
      }
    }

    brushPointsRef.current = [];
    dragStartRef.current = null;
    dragCurrentRef.current = null;
    setDragStart(null);
    setDragCurrent(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setCam((prev) => ({
      ...prev,
      zoom: Math.max(6, Math.min(72, prev.zoom * factor)),
    }));
  };

  const hoverWorld = hoverCell
    ? planeToWorld(activeDatum, hoverCell.u, hoverCell.v)
    : null;

  const dragDimText =
    dragStart && dragCurrent
      ? `${Math.abs(dragCurrent.u - dragStart.u) + 1} × ${
          Math.abs(dragCurrent.v - dragStart.v) + 1
        }`
      : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#0b1324] select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-crosshair"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={finishDrawing}
        onMouseLeave={() => {
          setHoverCell(null);
          finishDrawing();
        }}
        onWheel={handleWheel}
      />

      {/* Top-right HUD Badge */}
      <div className="pointer-events-none absolute top-7 right-3 bg-slate-950/85 border border-slate-700/80 rounded px-2.5 py-1 text-[11px] flex items-center gap-2.5 shadow">
        <span className="font-semibold text-sky-300">{activeDatum.name}</span>
        {dragDimText && (
          <span className="text-amber-300 font-mono font-semibold">
            尺寸 {dragDimText}
          </span>
        )}
        {toolOptions.extrudeHeight !== 1 && (
          <span className="text-emerald-300 font-mono">
            拉伸 {toolOptions.extrudeHeight > 0 ? `+${toolOptions.extrudeHeight}` : toolOptions.extrudeHeight}
          </span>
        )}
        {hoverWorld && (
          <span className="font-mono text-slate-300">
            X:{hoverWorld.x} Y:{hoverWorld.y} Z:{hoverWorld.z}
          </span>
        )}
      </div>

      {/* Bottom-left Quick Hint */}
      <div className="pointer-events-none absolute bottom-2 left-8 bg-slate-950/75 border border-slate-800 rounded px-2 py-0.5 text-[10px] text-slate-400">
        左键绘制 · Alt+左键快捷删除 · 右键/中键平移 · 滚轮缩放 · Ctrl+Z 撤回
      </div>
    </div>
  );
};
