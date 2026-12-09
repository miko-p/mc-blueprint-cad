import { getAllBlocks } from "./blocks";
import {
  formatBlockState,
  mirrorBlockState,
  parseBlockState,
  rotateBlockStateCW,
  rotateCoordYCW,
} from "./blockStates";
import { DatumAxis, DatumPlane, Vec2i, Vec3i, datumNormal, planeToWorld } from "./datum";
import {
  rasterizeArch,
  rasterizeBezierCurve,
  rasterizeCircle,
  rasterizeEllipse,
  rasterizeLine,
  rasterizePolygon,
  rasterizeRect,
} from "./sketchAlgorithms";
import { coordKey, parseCoordKey } from "./voxelEngine";

export type FeatureOperation =
  | "extrude"
  | "extrude_cut"
  | "revolve"
  | "revolve_cut"
  | "loft"
  | "sweep"
  | "roof_curve"
  | "shell"
  | "chamfer_fillet"
  | "mirror"
  | "pattern";

export type FeatureShape =
  | "rect"
  | "circle"
  | "line"
  | "ellipse"
  | "polygon"
  | "arch"
  | "bezier";

export type ArrayMode = "none" | "linear" | "circular";
export type RoofLayout = "single_slope" | "gable" | "pyramidal" | "hip";
export type RoofCurvePreset =
  | "juzhe"
  | "catenary"
  | "parabolic"
  | "dome"
  | "onion"
  | "bezier";
export type LoftEasing = "linear" | "concave" | "convex" | "s_curve";
export type ArchStyle = "semicircle" | "pointed" | "flat";
export type MirrorMode = "X" | "Z" | "XZ" | "radial4";
export type BevelMode = "chamfer" | "fillet";
export type BevelEdges = "vertical" | "top" | "all";
export type PatternMode = "linear" | "circular";

export const CUT_MARKER = "__CUT__";
export const ERASE_MARKER = "__ERASE__";
const MAX_FEATURE_VOXELS = 65000;

export function isModifierOperation(op: FeatureOperation): boolean {
  return (
    op === "shell" ||
    op === "chamfer_fillet" ||
    op === "mirror" ||
    op === "pattern"
  );
}

export function isSubtractiveOperation(op: FeatureOperation): boolean {
  return op === "extrude_cut" || op === "revolve_cut";
}

export interface ParametricFeature {
  id: string;
  name: string;
  enabled: boolean;
  operation: FeatureOperation;
  shape: FeatureShape;
  datumAxis: DatumAxis;
  datumOffset: number;

  // Geometry parameters (rect / line / arch / bezier / roof footprint)
  u0: number;
  v0: number;
  u1: number;
  v1: number;

  // Geometry parameters (circle / ellipse / polygon)
  cu: number;
  cv: number;
  radius: number;
  evenCenter: boolean;
  rx?: number;
  rv?: number;
  polygonSides?: number;
  polygonRotation?: number;
  archStyle?: ArchStyle;
  ctrlU?: number;
  ctrlV?: number;

  filled: boolean;
  extrudeHeight: number;
  blockState: string;

  // Draft / Tapered Extrude
  draftPerStep?: number;

  // SolidWorks-style Inline Linear / Circular Array (legacy extrude/cut)
  arrayMode: ArrayMode;
  linearCount: number;
  linearStepU: number;
  linearStepV: number;
  linearStepDepth: number;
  circularCount: number;
  circularCenterU: number;
  circularCenterV: number;

  // Revolve
  revolveAxis?: DatumAxis;
  revolveCenterA?: number;
  revolveCenterB?: number;
  revolveAngleDeg?: number;

  // Loft
  loftTopShape?: FeatureShape;
  loftTopScale?: number;
  loftTopOffsetU?: number;
  loftTopOffsetV?: number;
  loftEasing?: LoftEasing;

  // Sweep
  sweepProfileShape?: "rect" | "circle" | "arch" | "polygon";
  sweepProfileRadius?: number;
  sweepRise?: number;

  // Roof Curve (Chinese JuZhe / Catenary / Parabolic / Dome / Onion / Bezier)
  roofLayout?: RoofLayout;
  roofCurvePreset?: RoofCurvePreset;
  roofCurvature?: number;
  roofCornerLift?: number;
  roofBezierCtrlT?: number;
  roofBezierCtrlH?: number;
  roofThickness?: number;
  roofRidgeBlock?: string;
  roofAutoStairs?: boolean;

  // Shell Modifier
  shellThickness?: number;
  shellOpenBottom?: boolean;
  shellOpenTop?: boolean;
  shellOpenSides?: boolean;

  // Chamfer / Fillet Modifier
  bevelMode?: BevelMode;
  bevelRadius?: number;
  bevelEdges?: BevelEdges;

  // Live Mirror / 4-Quadrant Symmetry Modifier
  mirrorMode?: MirrorMode;
  mirrorCenterX?: number;
  mirrorCenterZ?: number;

  // 3D Layer Pattern Modifier
  patternMode?: PatternMode;
  patternCount?: number;
  patternStepX?: number;
  patternStepY?: number;
  patternStepZ?: number;
  patternCenterX?: number;
  patternCenterZ?: number;
  patternAutoRotate?: boolean;
}

const OP_LABELS: Record<FeatureOperation, string> = {
  extrude: "拉伸凸台",
  extrude_cut: "拉伸切除",
  revolve: "旋转凸台",
  revolve_cut: "旋转切除",
  loft: "放样过渡",
  sweep: "路径扫描",
  roof_curve: "屋顶弧线",
  shell: "抽壳",
  chamfer_fillet: "倒角/圆角",
  mirror: "实时镜像",
  pattern: "3D特征阵列",
};

const SHAPE_LABELS: Record<FeatureShape, string> = {
  rect: "矩形",
  circle: "圆形",
  line: "直线",
  ellipse: "椭圆",
  polygon: "多边形",
  arch: "拱门",
  bezier: "贝塞尔弧",
};

export function createDefaultFeature(
  shape: FeatureShape,
  datum: DatumPlane,
  blockState: string,
  operation: FeatureOperation = "extrude"
): ParametricFeature {
  const id = `feat-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const shapeLabel = SHAPE_LABELS[shape] ?? shape;
  const opLabel = OP_LABELS[operation] ?? operation;

  const defaultName =
    operation === "roof_curve"
      ? `屋顶弧线 (${datum.axis}=${datum.offset})`
      : isModifierOperation(operation)
      ? opLabel
      : `${shapeLabel}${opLabel} (${datum.axis}=${datum.offset})`;

  return {
    id,
    name: defaultName,
    enabled: true,
    operation,
    shape,
    datumAxis: datum.axis,
    datumOffset: datum.offset,
    u0: operation === "roof_curve" ? -6 : -4,
    v0: operation === "roof_curve" ? -6 : -4,
    u1: operation === "roof_curve" ? 6 : 4,
    v1: operation === "roof_curve" ? 6 : 4,
    cu: 0,
    cv: 0,
    radius: 6,
    evenCenter: false,
    rx: 6,
    rv: 4,
    polygonSides: 6,
    polygonRotation: 0,
    archStyle: "semicircle",
    ctrlU: 0,
    ctrlV: 6,
    filled:
      operation === "extrude_cut" ||
      operation === "revolve_cut" ||
      operation === "loft",
    extrudeHeight:
      operation === "roof_curve"
        ? 7
        : operation === "loft"
        ? 8
        : operation === "extrude_cut" || operation === "revolve_cut"
        ? 3
        : 4,
    blockState,
    draftPerStep: 0,
    arrayMode: "none",
    linearCount: 3,
    linearStepU: 6,
    linearStepV: 0,
    linearStepDepth: 0,
    circularCount: 6,
    circularCenterU: 0,
    circularCenterV: 0,

    revolveAxis: "Y",
    revolveCenterA: 0,
    revolveCenterB: 0,
    revolveAngleDeg: 360,

    loftTopShape: shape,
    loftTopScale: 0.45,
    loftTopOffsetU: 0,
    loftTopOffsetV: 0,
    loftEasing: "linear",

    sweepProfileShape: "circle",
    sweepProfileRadius: 1,
    sweepRise: 0,

    roofLayout: "pyramidal",
    roofCurvePreset: "juzhe",
    roofCurvature: -0.38,
    roofCornerLift: 2,
    roofBezierCtrlT: 0.5,
    roofBezierCtrlH: 0.25,
    roofThickness: 1,
    roofRidgeBlock: "",
    roofAutoStairs: false,

    shellThickness: 1,
    shellOpenBottom: true,
    shellOpenTop: false,
    shellOpenSides: false,

    bevelMode: "chamfer",
    bevelRadius: 2,
    bevelEdges: "vertical",

    mirrorMode: "radial4",
    mirrorCenterX: 0,
    mirrorCenterZ: 0,

    patternMode: "linear",
    patternCount: 3,
    patternStepX: 8,
    patternStepY: 0,
    patternStepZ: 0,
    patternCenterX: 0,
    patternCenterZ: 0,
    patternAutoRotate: true,
  };
}

function makeEvalDatum(axis: DatumAxis, offset: number): DatumPlane {
  return {
    id: "eval",
    name: "eval",
    axis,
    offset,
    visible: false,
    color: "#38bdf8",
  };
}

/**
 * Rasterizes the 2D sketch of a ParametricFeature, optionally scaling
 * around its own center (used by Draft Extrude and Loft).
 */
export function rasterizeFeatureSketch2D(
  feature: ParametricFeature,
  shapeOverride?: FeatureShape,
  scale = 1,
  offsetU = 0,
  offsetV = 0
): Vec2i[] {
  const shape = shapeOverride ?? feature.shape;
  const s = Math.max(0.05, scale);

  const scaleBounds = () => {
    const minU = Math.min(feature.u0, feature.u1);
    const maxU = Math.max(feature.u0, feature.u1);
    const minV = Math.min(feature.v0, feature.v1);
    const maxV = Math.max(feature.v0, feature.v1);
    const midU = (minU + maxU) / 2 + offsetU;
    const midV = (minV + maxV) / 2 + offsetV;
    const halfU = ((maxU - minU) / 2) * s;
    const halfV = ((maxV - minV) / 2) * s;
    return {
      u0: Math.round(midU - halfU),
      v0: Math.round(midV - halfV),
      u1: Math.round(midU + halfU),
      v1: Math.round(midV + halfV),
    };
  };

  if (shape === "rect") {
    const b = s === 1 && offsetU === 0 && offsetV === 0 ? feature : scaleBounds();
    return rasterizeRect(b.u0, b.v0, b.u1, b.v1, feature.filled);
  }
  if (shape === "circle") {
    const r = Math.max(0, Math.round(feature.radius * s));
    return rasterizeCircle(
      Math.round(feature.cu + offsetU),
      Math.round(feature.cv + offsetV),
      r,
      feature.evenCenter,
      feature.filled
    );
  }
  if (shape === "ellipse") {
    const rx = Math.max(0, Math.round((feature.rx ?? feature.radius) * s));
    const rv = Math.max(0, Math.round((feature.rv ?? Math.max(1, feature.radius - 2)) * s));
    return rasterizeEllipse(
      Math.round(feature.cu + offsetU),
      Math.round(feature.cv + offsetV),
      rx,
      rv,
      feature.filled
    );
  }
  if (shape === "polygon") {
    const r = Math.max(1, Math.round(feature.radius * s));
    return rasterizePolygon(
      Math.round(feature.cu + offsetU),
      Math.round(feature.cv + offsetV),
      r,
      feature.polygonSides ?? 6,
      feature.polygonRotation ?? 0,
      feature.filled
    );
  }
  if (shape === "arch") {
    const b = s === 1 && offsetU === 0 && offsetV === 0 ? feature : scaleBounds();
    return rasterizeArch(
      b.u0,
      b.v0,
      b.u1,
      b.v1,
      feature.archStyle ?? "semicircle",
      feature.filled
    );
  }
  if (shape === "bezier") {
    const midU = (feature.u0 + feature.u1) / 2;
    const midV = (feature.v0 + feature.v1) / 2;
    const p0 = {
      u: Math.round(midU + (feature.u0 - midU) * s + offsetU),
      v: Math.round(midV + (feature.v0 - midV) * s + offsetV),
    };
    const p1 = {
      u: Math.round(midU + (feature.u1 - midU) * s + offsetU),
      v: Math.round(midV + (feature.v1 - midV) * s + offsetV),
    };
    const ctrl = {
      u: Math.round(midU + ((feature.ctrlU ?? midU) - midU) * s + offsetU),
      v: Math.round(midV + ((feature.ctrlV ?? midV + 5) - midV) * s + offsetV),
    };
    return rasterizeBezierCurve(p0, ctrl, p1, feature.filled);
  }
  // line
  const midU = (feature.u0 + feature.u1) / 2;
  const midV = (feature.v0 + feature.v1) / 2;
  return rasterizeLine(
    Math.round(midU + (feature.u0 - midU) * s + offsetU),
    Math.round(midV + (feature.v0 - midV) * s + offsetV),
    Math.round(midU + (feature.u1 - midU) * s + offsetU),
    Math.round(midV + (feature.v1 - midV) * s + offsetV),
    false
  );
}

/**
 * Evaluates normalized roof curve height hNorm in [0, 1] for t in [0, 1] (0=eave, 1=ridge).
 * Shared between 3D roof voxel generator and UI live SVG curve preview.
 */
export function evaluateRoofCurveHeightNormalized(
  tInput: number,
  preset: RoofCurvePreset,
  curvature = -0.38,
  bezierCtrlT = 0.5,
  bezierCtrlH = 0.25
): number {
  const t = Math.max(0, Math.min(1, tInput));
  if (preset === "dome") {
    return Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
  }
  if (preset === "onion") {
    // Classic onion dome: flares gently outward in lower third then sweeps inward to a sharp finial
    const base = Math.sin((t * Math.PI) / 2);
    const bulge = 0.24 * Math.sin(t * Math.PI) * (1 - t);
    return Math.max(0, Math.min(1.05, Math.pow(base, 0.72) + bulge));
  }
  if (preset === "catenary") {
    const k = Math.max(0.4, 2.2 - curvature * 2.0);
    return (Math.cosh(k * t) - 1) / (Math.cosh(k) - 1);
  }
  if (preset === "parabolic") {
    const exp = Math.max(0.35, 1.35 - curvature * 1.15);
    return Math.pow(t, exp);
  }
  if (preset === "bezier") {
    const ct = Math.max(0.05, Math.min(0.95, bezierCtrlT));
    const ch = Math.max(0, Math.min(1.2, bezierCtrlH));
    // Sample quadratic Bezier (0,0) -> (ct, ch) -> (1,1)
    const omt = 1 - t;
    const y = 2 * omt * t * ch + t * t;
    // Slight x-warp adjustment for intuitive visual matching
    const x = 2 * omt * t * ct + t * t;
    return Math.max(0, Math.min(1.15, y * 0.7 + Math.pow(t, Math.max(0.4, 1 + (t - x) * 1.4)) * 0.3));
  }
  // Default: "juzhe" (Chinese concave JuZhe roof curve)
  // Negative curvature = deep concave sag; positive = convex dome-like swell
  const ctrlH = Math.max(0.02, Math.min(0.98, 0.5 + curvature * 0.45));
  const omt = 1 - t;
  return 2 * omt * t * ctrlH + t * t;
}

function applyLoftEasing(t: number, easing: LoftEasing): number {
  const c = Math.max(0, Math.min(1, t));
  if (easing === "concave") return c * c;
  if (easing === "convex") return 1 - (1 - c) * (1 - c);
  if (easing === "s_curve") return c * c * (3 - 2 * c);
  return c;
}

function evaluateExtrude(feature: ParametricFeature): Vec3i[] {
  const dummyDatum = makeEvalDatum(feature.datumAxis, feature.datumOffset);
  const h = feature.extrudeHeight === 0 ? 1 : Math.trunc(feature.extrudeHeight);
  const steps = Math.abs(h);
  const dir = h > 0 ? 1 : -1;
  const n = datumNormal(feature.datumAxis);
  const draft = feature.draftPerStep ?? 0;

  const out: Vec3i[] = [];
  const seen = new Set<string>();

  const pushSlice = (pts: Vec2i[], depthShift: number) => {
    for (const p of pts) {
      const base = planeToWorld(dummyDatum, p.u, p.v);
      const x = base.x + n.x * depthShift;
      const y = base.y + n.y * depthShift;
      const z = base.z + n.z * depthShift;
      const k = coordKey(x, y, z);
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x, y, z });
        if (out.length >= MAX_FEATURE_VOXELS) return;
      }
    }
  };

  // Precompute base 2D if no draft, otherwise evaluate per step
  const base2DStatic =
    draft === 0 ? rasterizeFeatureSketch2D(feature) : [];

  const emitInstance = (
    shiftU: number,
    shiftV: number,
    shiftDepth: number,
    rotCos?: number,
    rotSin?: number,
    rotCx?: number,
    rotCv?: number
  ) => {
    for (let s = 0; s < steps; s++) {
      if (out.length >= MAX_FEATURE_VOXELS) return;
      let pts =
        draft === 0
          ? base2DStatic
          : rasterizeFeatureSketch2D(feature, undefined, Math.max(0.1, 1 + draft * s));

      if (rotCos !== undefined && rotSin !== undefined && rotCx !== undefined && rotCv !== undefined) {
        pts = pts.map((p) => {
          const du = p.u - rotCx;
          const dv = p.v - rotCv;
          return {
            u: Math.round(rotCx + du * rotCos - dv * rotSin),
            v: Math.round(rotCv + du * rotSin + dv * rotCos),
          };
        });
      } else if (shiftU !== 0 || shiftV !== 0) {
        pts = pts.map((p) => ({ u: p.u + shiftU, v: p.v + shiftV }));
      }
      pushSlice(pts, s * dir + shiftDepth);
    }
  };

  if (feature.arrayMode === "linear") {
    const count = Math.max(1, Math.min(32, Math.trunc(feature.linearCount)));
    for (let i = 0; i < count; i++) {
      emitInstance(
        i * Math.trunc(feature.linearStepU),
        i * Math.trunc(feature.linearStepV),
        i * Math.trunc(feature.linearStepDepth)
      );
    }
  } else if (feature.arrayMode === "circular") {
    const count = Math.max(1, Math.min(36, Math.trunc(feature.circularCount)));
    const cx = feature.circularCenterU;
    const cv = feature.circularCenterV;
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count;
      emitInstance(0, 0, 0, Math.cos(angle), Math.sin(angle), cx, cv);
    }
  } else {
    emitInstance(0, 0, 0);
  }

  return out;
}

function evaluateRevolve(feature: ParametricFeature): Vec3i[] {
  const dummyDatum = makeEvalDatum(feature.datumAxis, feature.datumOffset);
  const profile2D = rasterizeFeatureSketch2D(feature);
  if (profile2D.length === 0) return [];

  const profileWorld = profile2D.map((p) => planeToWorld(dummyDatum, p.u, p.v));
  const revAxis = feature.revolveAxis ?? "Y";
  const cA = Math.round(feature.revolveCenterA ?? 0);
  const cB = Math.round(feature.revolveCenterB ?? 0);
  const totalDeg = Math.max(5, Math.min(360, feature.revolveAngleDeg ?? 360));
  const totalRad = (totalDeg * Math.PI) / 180;

  let maxR = 1;
  for (const pt of profileWorld) {
    const a = revAxis === "Y" ? pt.x : revAxis === "Z" ? pt.x : pt.y;
    const b = revAxis === "Y" ? pt.z : revAxis === "Z" ? pt.y : pt.z;
    maxR = Math.max(maxR, Math.hypot(a - cA, b - cB));
  }

  const steps = Math.max(16, Math.min(720, Math.ceil(totalRad * maxR * 2.2)));
  const out: Vec3i[] = [];
  const seen = new Set<string>();

  for (let i = 0; i <= steps; i++) {
    const theta = (totalRad * i) / steps;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (const pt of profileWorld) {
      let x = pt.x;
      let y = pt.y;
      let z = pt.z;
      if (revAxis === "Y") {
        const dx = pt.x - cA;
        const dz = pt.z - cB;
        x = Math.round(cA + dx * cosT - dz * sinT);
        z = Math.round(cB + dx * sinT + dz * cosT);
      } else if (revAxis === "Z") {
        const dx = pt.x - cA;
        const dy = pt.y - cB;
        x = Math.round(cA + dx * cosT - dy * sinT);
        y = Math.round(cB + dx * sinT + dy * cosT);
      } else {
        const dy = pt.y - cA;
        const dz = pt.z - cB;
        y = Math.round(cA + dy * cosT - dz * sinT);
        z = Math.round(cB + dy * sinT + dz * cosT);
      }
      const k = coordKey(x, y, z);
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x, y, z });
        if (out.length >= MAX_FEATURE_VOXELS) return out;
      }
    }
  }
  return out;
}

function evaluateLoft(feature: ParametricFeature): Vec3i[] {
  const dummyDatum = makeEvalDatum(feature.datumAxis, feature.datumOffset);
  const h = feature.extrudeHeight === 0 ? 1 : Math.trunc(feature.extrudeHeight);
  const steps = Math.abs(h);
  const dir = h > 0 ? 1 : -1;
  const n = datumNormal(feature.datumAxis);

  const topScale = Math.max(0.05, Math.min(2.5, feature.loftTopScale ?? 0.45));
  const topOffU = feature.loftTopOffsetU ?? 0;
  const topOffV = feature.loftTopOffsetV ?? 0;
  const easing = feature.loftEasing ?? "linear";
  const topShape = feature.loftTopShape ?? feature.shape;

  const out: Vec3i[] = [];
  const seen = new Set<string>();

  for (let s = 0; s < steps; s++) {
    const tRaw = steps <= 1 ? 0 : s / (steps - 1);
    const t = applyLoftEasing(tRaw, easing);
    const curScale = 1 + (topScale - 1) * t;
    const curU = topOffU * t;
    const curV = topOffV * t;
    const useShape = t >= 0.5 ? topShape : feature.shape;
    const pts = rasterizeFeatureSketch2D(feature, useShape, curScale, curU, curV);

    for (const p of pts) {
      const base = planeToWorld(dummyDatum, p.u, p.v);
      const x = base.x + n.x * s * dir;
      const y = base.y + n.y * s * dir;
      const z = base.z + n.z * s * dir;
      const k = coordKey(x, y, z);
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x, y, z });
        if (out.length >= MAX_FEATURE_VOXELS) return out;
      }
    }
  }
  return out;
}

function evaluateSweep(feature: ParametricFeature): Vec3i[] {
  const dummyDatum = makeEvalDatum(feature.datumAxis, feature.datumOffset);
  const n = datumNormal(feature.datumAxis);

  // Sample path in 2D datum coordinates
  let path2D: Vec2i[] = [];
  if (feature.shape === "bezier") {
    const midU = (feature.u0 + feature.u1) / 2;
    const midV = (feature.v0 + feature.v1) / 2;
    path2D = rasterizeBezierCurve(
      { u: feature.u0, v: feature.v0 },
      { u: feature.ctrlU ?? Math.round(midU), v: feature.ctrlV ?? Math.round(midV + 5) },
      { u: feature.u1, v: feature.v1 },
      false
    );
  } else if (feature.shape === "arch") {
    path2D = rasterizeArch(
      feature.u0,
      feature.v0,
      feature.u1,
      feature.v1,
      feature.archStyle ?? "semicircle",
      false
    );
  } else if (feature.shape === "circle") {
    path2D = rasterizeCircle(feature.cu, feature.cv, feature.radius, feature.evenCenter, false);
  } else {
    path2D = rasterizeLine(feature.u0, feature.v0, feature.u1, feature.v1, false);
  }

  if (path2D.length === 0) return [];

  const profR = Math.max(0, Math.min(6, Math.round(feature.sweepProfileRadius ?? 1)));
  const profShape = feature.sweepProfileShape ?? "circle";
  const rise = feature.sweepRise ?? 0;

  // Build local cross-section offsets (du, dv, dn)
  const profOffsets: { du: number; dv: number; dn: number }[] = [];
  if (profR === 0) {
    profOffsets.push({ du: 0, dv: 0, dn: 0 });
  } else {
    for (let a = -profR; a <= profR; a++) {
      for (let b = -profR; b <= profR; b++) {
        if (profShape === "circle" && a * a + b * b > (profR + 0.4) * (profR + 0.4)) {
          continue;
        }
        if (profShape === "polygon" && Math.abs(a) + Math.abs(b) > profR + 1) {
          continue;
        }
        if (profShape === "arch" && b > 0 && a * a + b * b > (profR + 0.4) * (profR + 0.4)) {
          continue;
        }
        profOffsets.push({ du: a, dv: 0, dn: b });
      }
    }
  }

  const out: Vec3i[] = [];
  const seen = new Set<string>();
  const len = Math.max(1, path2D.length - 1);

  for (let i = 0; i < path2D.length; i++) {
    const p = path2D[i];
    const t = i / len;
    const riseOffset = Math.round(rise * t);
    // Estimate tangent direction in UV to orient cross-section perpendicular-ish
    const prev = path2D[Math.max(0, i - 1)];
    const next = path2D[Math.min(path2D.length - 1, i + 1)];
    const tu = next.u - prev.u;
    const tv = next.v - prev.v;
    const useVSpread = Math.abs(tu) >= Math.abs(tv);

    for (const off of profOffsets) {
      const u = useVSpread ? p.u : p.u + off.du;
      const v = useVSpread ? p.v + off.du : p.v;
      const base = planeToWorld(dummyDatum, u, v);
      const d = riseOffset + off.dn;
      const x = base.x + n.x * d;
      const y = base.y + n.y * d;
      const z = base.z + n.z * d;
      const k = coordKey(x, y, z);
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x, y, z });
        if (out.length >= MAX_FEATURE_VOXELS) return out;
      }
    }
  }
  return out;
}

let cachedStairSet: Set<string> | null = null;
function getStairBlockSet(): Set<string> {
  if (!cachedStairSet) {
    cachedStairSet = new Set(
      getAllBlocks()
        .filter((b) => b.id.endsWith("_stairs"))
        .map((b) => b.id)
    );
  }
  return cachedStairSet;
}

function resolveAutoStairBlock(baseState: string, facing: "north" | "east" | "south" | "west"): string {
  const { blockId } = parseBlockState(baseState);
  const stairsSet = getStairBlockSet();
  if (blockId.endsWith("_stairs") && stairsSet.has(blockId)) {
    return formatBlockState(blockId, { facing, half: "bottom" });
  }
  const candidate =
    blockId.endsWith("_planks")
      ? blockId.replace(/_planks$/, "_stairs")
      : blockId.endsWith("s") && stairsSet.has(blockId.slice(0, -1) + "_stairs")
      ? blockId.slice(0, -1) + "_stairs"
      : `${blockId}_stairs`;
  if (stairsSet.has(candidate)) {
    return formatBlockState(candidate, { facing, half: "bottom" });
  }
  return baseState;
}

function evaluateRoofCurveWithBlocks(feature: ParametricFeature): Map<string, string> {
  const result = new Map<string, string>();
  const minU = Math.min(feature.u0, feature.u1);
  const maxU = Math.max(feature.u0, feature.u1);
  const minV = Math.min(feature.v0, feature.v1);
  const maxV = Math.max(feature.v0, feature.v1);

  const spanU = Math.max(1, maxU - minU);
  const spanV = Math.max(1, maxV - minV);
  const midU = (minU + maxU) / 2;
  const midV = (minV + maxV) / 2;
  const halfU = Math.max(0.5, spanU / 2);
  const halfV = Math.max(0.5, spanV / 2);

  const layout = feature.roofLayout ?? "pyramidal";
  const preset = feature.roofCurvePreset ?? "juzhe";
  const curvature = feature.roofCurvature ?? -0.38;
  const cornerLift = Math.max(0, Math.min(8, feature.roofCornerLift ?? 2));
  const ctrlT = feature.roofBezierCtrlT ?? 0.5;
  const ctrlH = feature.roofBezierCtrlH ?? 0.25;
  const height = Math.max(1, Math.min(48, Math.abs(Math.trunc(feature.extrudeHeight || 7))));
  const thickness = Math.max(1, Math.min(4, Math.trunc(feature.roofThickness ?? 1)));
  const ridgeBlock = feature.roofRidgeBlock?.trim() || "";
  const autoStairs = Boolean(feature.roofAutoStairs);

  const baseDatum = makeEvalDatum("Y", feature.datumAxis === "Y" ? feature.datumOffset : 0);

  for (let u = minU; u <= maxU; u++) {
    for (let v = minV; v <= maxV; v++) {
      const nu = Math.abs(u - midU) / halfU; // 0 at center, 1 at eave
      const nv = Math.abs(v - midV) / halfV;

      let t = 0;
      let isRidge = false;
      let gradX = 0;
      let gradZ = 0;

      if (layout === "single_slope") {
        t = (u - minU) / spanU;
        isRidge = u === maxU;
        gradX = -1;
      } else if (layout === "gable") {
        t = 1 - nu;
        isRidge = nu <= 1 / (halfU * 1.8);
        gradX = u >= midU ? 1 : -1;
      } else if (layout === "hip") {
        // Rectangular hip roof: ridge along longer axis
        if (spanU >= spanV) {
          const ridgeHalf = Math.max(0, halfU - halfV);
          const duRidge = Math.max(0, Math.abs(u - midU) - ridgeHalf);
          const d = Math.max(duRidge / halfV, nv);
          t = Math.max(0, 1 - d);
          isRidge =
            Math.abs(duRidge / halfV - nv) < 0.14 ||
            (duRidge <= 0.5 && nv <= 0.14);
          if (duRidge / halfV >= nv) gradX = u >= midU ? 1 : -1;
          else gradZ = v >= midV ? 1 : -1;
        } else {
          const ridgeHalf = Math.max(0, halfV - halfU);
          const dvRidge = Math.max(0, Math.abs(v - midV) - ridgeHalf);
          const d = Math.max(nu, dvRidge / halfU);
          t = Math.max(0, 1 - d);
          isRidge =
            Math.abs(nu - dvRidge / halfU) < 0.14 ||
            (dvRidge <= 0.5 && nu <= 0.14);
          if (nu >= dvRidge / halfU) gradX = u >= midU ? 1 : -1;
          else gradZ = v >= midV ? 1 : -1;
        }
      } else {
        // pyramidal (四角攒尖)
        t = Math.max(0, 1 - Math.max(nu, nv));
        isRidge = Math.abs(nu - nv) <= 1 / Math.max(2, Math.min(halfU, halfV));
        if (nu >= nv) gradX = u >= midU ? 1 : -1;
        else gradZ = v >= midV ? 1 : -1;
      }

      const hNorm = evaluateRoofCurveHeightNormalized(t, preset, curvature, ctrlT, ctrlH);
      let lift = 0;
      if ((layout === "pyramidal" || layout === "hip") && cornerLift > 0) {
        const cornerFactor = Math.max(0, Math.min(nu, nv));
        lift = cornerLift * Math.pow(cornerFactor, 2.2) * (1 - t * 0.4);
      }

      const surfaceY = Math.round(hNorm * height + lift);

      // Determine block state (ridge override, auto-stairs on sloped non-ridge faces, or base block)
      let chosenState = feature.blockState;
      if (ridgeBlock && isRidge) {
        chosenState = ridgeBlock;
      } else if (autoStairs && !isRidge && t < 0.94) {
        // Stair faces uphill (opposite of outward slope normal)
        const facing =
          Math.abs(gradX) >= Math.abs(gradZ)
            ? gradX > 0
              ? "west"
              : "east"
            : gradZ > 0
            ? "north"
            : "south";
        chosenState = resolveAutoStairBlock(feature.blockState, facing);
      }

      for (let th = 0; th < thickness; th++) {
        const world = planeToWorld(baseDatum, u, v);
        const y = world.y + surfaceY - th;
        const k = coordKey(world.x, y, world.z);
        result.set(k, th === 0 ? chosenState : feature.blockState);
        if (result.size >= MAX_FEATURE_VOXELS) return result;
      }
    }
  }

  return result;
}

/**
 * Evaluates a single generative ParametricFeature into world-space 3D voxel coordinates.
 * Modifier features (shell, chamfer_fillet, mirror, pattern) return [] here since they
 * operate on layer-level voxel sets in evaluateUnifiedLayer.
 */
export function evaluateParametricFeature(feature: ParametricFeature): Vec3i[] {
  if (!feature.enabled || isModifierOperation(feature.operation)) return [];
  if (feature.operation === "revolve" || feature.operation === "revolve_cut") {
    return evaluateRevolve(feature);
  }
  if (feature.operation === "loft") {
    return evaluateLoft(feature);
  }
  if (feature.operation === "sweep") {
    return evaluateSweep(feature);
  }
  if (feature.operation === "roof_curve") {
    const map = evaluateRoofCurveWithBlocks(feature);
    return Array.from(map.keys()).map((k) => {
      const [x, y, z] = parseCoordKey(k);
      return { x, y, z };
    });
  }
  return evaluateExtrude(feature);
}

/**
 * Evaluates a generative feature returning coordinate -> blockState pairs
 * (supports roof_curve ridge/stair overrides and subtractive CUT_MARKER).
 */
export function evaluateGenerativeFeatureWithBlocks(
  feature: ParametricFeature
): Map<string, string> {
  const out = new Map<string, string>();
  if (!feature.enabled || isModifierOperation(feature.operation)) return out;

  if (feature.operation === "roof_curve") {
    return evaluateRoofCurveWithBlocks(feature);
  }

  const coords = evaluateParametricFeature(feature);
  const val = isSubtractiveOperation(feature.operation)
    ? CUT_MARKER
    : feature.blockState;
  for (const c of coords) {
    out.set(coordKey(c.x, c.y, c.z), val);
  }
  return out;
}

function getBoundsOfMap(map: Map<string, string>): {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
} | null {
  if (map.size === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const k of map.keys()) {
    const [x, y, z] = parseCoordKey(k);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function applyShellModifier(
  working: Map<string, string>,
  feature: ParametricFeature
): void {
  const bounds = getBoundsOfMap(working);
  if (!bounds) return;

  const t = Math.max(1, Math.min(5, Math.round(feature.shellThickness ?? 1)));
  const openBottom = feature.shellOpenBottom ?? true;
  const openTop = feature.shellOpenTop ?? false;
  const openSides = feature.shellOpenSides ?? false;

  const toDelete: string[] = [];

  for (const k of working.keys()) {
    const [x, y, z] = parseCoordKey(k);
    // Open faces act as exposed boundaries that should NOT keep a wall unless open
    if (openBottom && y === bounds.minY) {
      toDelete.push(k);
      continue;
    }
    if (openTop && y === bounds.maxY) {
      toDelete.push(k);
      continue;
    }
    if (
      openSides &&
      (x === bounds.minX || x === bounds.maxX || z === bounds.minZ || z === bounds.maxZ)
    ) {
      toDelete.push(k);
      continue;
    }

    // Check whether all neighbors within thickness t along the 6 axial directions (and 3D neighborhood) exist
    let isInterior = true;
    for (let dx = -t; dx <= t && isInterior; dx++) {
      for (let dy = -t; dy <= t && isInterior; dy++) {
        for (let dz = -t; dz <= t && isInterior; dz++) {
          if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > t + 1) continue;
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          // If neighbor is outside an open face, treat it as present (so the shell wall stays near closed faces, or gets carved near open faces)
          if (ny < bounds.minY && openBottom) continue;
          if (ny > bounds.maxY && openTop) continue;
          if (!working.has(coordKey(nx, ny, nz))) {
            isInterior = false;
          }
        }
      }
    }

    if (isInterior) {
      toDelete.push(k);
    }
  }

  for (const k of toDelete) {
    working.delete(k);
  }
}

function applyChamferFilletModifier(
  working: Map<string, string>,
  feature: ParametricFeature
): void {
  const bounds = getBoundsOfMap(working);
  if (!bounds) return;

  const r = Math.max(1, Math.min(6, Math.round(feature.bevelRadius ?? 2)));
  const mode = feature.bevelMode ?? "chamfer";
  const edges = feature.bevelEdges ?? "vertical";
  const toDelete: string[] = [];

  for (const k of working.keys()) {
    const [x, y, z] = parseCoordKey(k);
    const dxMin = x - bounds.minX;
    const dxMax = bounds.maxX - x;
    const dzMin = z - bounds.minZ;
    const dzMax = bounds.maxZ - z;
    const dyMax = bounds.maxY - y;

    const dxEdge = Math.min(dxMin, dxMax);
    const dzEdge = Math.min(dzMin, dzMax);

    let cut = false;

    if (edges === "vertical" || edges === "all") {
      if (dxEdge < r && dzEdge < r) {
        if (mode === "chamfer") {
          if (dxEdge + dzEdge < r) cut = true;
        } else {
          // Fillet: outside circle of radius r centered at (r, r) inward from corner
          const ox = r - dxEdge;
          const oz = r - dzEdge;
          if (ox * ox + oz * oz > r * r + 0.25) cut = true;
        }
      }
    }

    if (!cut && (edges === "top" || edges === "all")) {
      if (dyMax < r && (dxEdge < r || dzEdge < r)) {
        const horizEdge = Math.min(dxEdge, dzEdge);
        if (mode === "chamfer") {
          if (dyMax + horizEdge < r) cut = true;
        } else {
          const oy = r - dyMax;
          const oh = r - horizEdge;
          if (oy * oy + oh * oh > r * r + 0.25) cut = true;
        }
      }
    }

    if (cut) toDelete.push(k);
  }

  for (const k of toDelete) {
    working.delete(k);
  }
}

function applyMirrorModifier(
  working: Map<string, string>,
  cutSet: Set<string>,
  feature: ParametricFeature
): void {
  const mode = feature.mirrorMode ?? "radial4";
  const cx = Math.round(feature.mirrorCenterX ?? 0);
  const cz = Math.round(feature.mirrorCenterZ ?? 0);

  const srcVoxels = Array.from(working.entries());
  const srcCuts = Array.from(cutSet);

  const addPoint = (x: number, y: number, z: number, st: string) => {
    if (working.size >= MAX_FEATURE_VOXELS) return;
    working.set(coordKey(x, y, z), st);
  };

  if (mode === "radial4") {
    for (let steps = 1; steps <= 3; steps++) {
      for (const [k, st] of srcVoxels) {
        if (working.size >= MAX_FEATURE_VOXELS) break;
        const [x, y, z] = parseCoordKey(k);
        const rot = rotateCoordYCW(x, y, z, steps, cx, cz);
        addPoint(rot.x, rot.y, rot.z, rotateBlockStateCW(st, steps));
      }
      for (const k of srcCuts) {
        const [x, y, z] = parseCoordKey(k);
        const rot = rotateCoordYCW(x, y, z, steps, cx, cz);
        cutSet.add(coordKey(rot.x, rot.y, rot.z));
      }
    }
    return;
  }

  const doX = mode === "X" || mode === "XZ";
  const doZ = mode === "Z" || mode === "XZ";

  if (doX) {
    for (const [k, st] of srcVoxels) {
      const [x, y, z] = parseCoordKey(k);
      addPoint(2 * cx - x, y, z, mirrorBlockState(st, "X"));
    }
    for (const k of srcCuts) {
      const [x, y, z] = parseCoordKey(k);
      cutSet.add(coordKey(2 * cx - x, y, z));
    }
  }
  if (doZ) {
    for (const [k, st] of srcVoxels) {
      const [x, y, z] = parseCoordKey(k);
      addPoint(x, y, 2 * cz - z, mirrorBlockState(st, "Z"));
    }
    for (const k of srcCuts) {
      const [x, y, z] = parseCoordKey(k);
      cutSet.add(coordKey(x, y, 2 * cz - z));
    }
  }
  if (doX && doZ) {
    for (const [k, st] of srcVoxels) {
      const [x, y, z] = parseCoordKey(k);
      addPoint(
        2 * cx - x,
        y,
        2 * cz - z,
        mirrorBlockState(mirrorBlockState(st, "X"), "Z")
      );
    }
    for (const k of srcCuts) {
      const [x, y, z] = parseCoordKey(k);
      cutSet.add(coordKey(2 * cx - x, y, 2 * cz - z));
    }
  }
}

function applyPatternModifier(
  working: Map<string, string>,
  cutSet: Set<string>,
  feature: ParametricFeature
): void {
  const mode = feature.patternMode ?? "linear";
  const count = Math.max(1, Math.min(24, Math.round(feature.patternCount ?? 3)));
  if (count <= 1) return;

  const srcVoxels = Array.from(working.entries());
  const srcCuts = Array.from(cutSet);

  if (mode === "linear") {
    const sx = Math.round(feature.patternStepX ?? 8);
    const sy = Math.round(feature.patternStepY ?? 0);
    const sz = Math.round(feature.patternStepZ ?? 0);

    for (let i = 1; i < count; i++) {
      for (const [k, st] of srcVoxels) {
        if (working.size >= MAX_FEATURE_VOXELS) return;
        const [x, y, z] = parseCoordKey(k);
        working.set(coordKey(x + i * sx, y + i * sy, z + i * sz), st);
      }
      for (const k of srcCuts) {
        const [x, y, z] = parseCoordKey(k);
        cutSet.add(coordKey(x + i * sx, y + i * sy, z + i * sz));
      }
    }
    return;
  }

  // Circular 3D pattern around (patternCenterX, patternCenterZ)
  const cx = feature.patternCenterX ?? 0;
  const cz = feature.patternCenterZ ?? 0;
  const autoRotate = feature.patternAutoRotate ?? true;

  for (let i = 1; i < count; i++) {
    const angle = (2 * Math.PI * i) / count;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const rotSteps90 = autoRotate ? Math.round((4 * i) / count) % 4 : 0;

    for (const [k, st] of srcVoxels) {
      if (working.size >= MAX_FEATURE_VOXELS) return;
      const [x, y, z] = parseCoordKey(k);
      const dx = x - cx;
      const dz = z - cz;
      const nx = Math.round(cx + dx * cosA - dz * sinA);
      const nz = Math.round(cz + dx * sinA + dz * cosA);
      working.set(
        coordKey(nx, y, nz),
        rotSteps90 ? rotateBlockStateCW(st, rotSteps90) : st
      );
    }
    for (const k of srcCuts) {
      const [x, y, z] = parseCoordKey(k);
      const dx = x - cx;
      const dz = z - cz;
      const nx = Math.round(cx + dx * cosA - dz * sinA);
      const nz = Math.round(cz + dx * sinA + dz * cosA);
      cutSet.add(coordKey(nx, y, nz));
    }
  }
}

/**
 * Evaluates a Unified Hybrid Layer combining hand-painted/imported voxels,
 * manual erase overrides (ERASE_MARKER), and SolidWorks generative & modifier features.
 */
export function evaluateUnifiedLayer(
  manualVoxels?: Record<string, string>,
  features?: ParametricFeature[]
): Record<string, string> {
  const working = new Map<string, string>();
  const manualErases = new Set<string>();
  const cutSet = new Set<string>();

  if (manualVoxels) {
    for (const [k, v] of Object.entries(manualVoxels)) {
      if (!v || v === "minecraft:air") continue;
      if (v === ERASE_MARKER) {
        manualErases.add(k);
      } else {
        working.set(k, v);
      }
    }
  }

  const featureList = features ?? [];
  let appliedPreMirrorErases = false;

  for (const feat of featureList) {
    if (!feat.enabled) continue;

    if (
      !appliedPreMirrorErases &&
      (feat.operation === "mirror" || feat.operation === "pattern")
    ) {
      for (const ek of manualErases) {
        working.delete(ek);
      }
      appliedPreMirrorErases = true;
    }

    if (feat.operation === "shell") {
      applyShellModifier(working, feat);
    } else if (feat.operation === "chamfer_fillet") {
      applyChamferFilletModifier(working, feat);
    } else if (feat.operation === "mirror") {
      applyMirrorModifier(working, cutSet, feat);
    } else if (feat.operation === "pattern") {
      applyPatternModifier(working, cutSet, feat);
    } else {
      const genMap = evaluateGenerativeFeatureWithBlocks(feat);
      for (const [k, val] of genMap.entries()) {
        if (val === CUT_MARKER) {
          working.delete(k);
          cutSet.add(k);
        } else {
          working.set(k, val);
          cutSet.delete(k);
        }
      }
    }
  }

  for (const ek of manualErases) {
    working.delete(ek);
  }

  const result: Record<string, string> = {};
  for (const [k, v] of working.entries()) {
    result[k] = v;
  }
  for (const ck of cutSet) {
    if (!(ck in result)) {
      result[ck] = CUT_MARKER;
    }
  }
  return result;
}

/**
 * Legacy wrapper for evaluating a pure feature list without manual voxels.
 */
export function evaluateParametricLayer(
  features: ParametricFeature[]
): Record<string, string> {
  return evaluateUnifiedLayer({}, features);
}
