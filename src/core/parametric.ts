import { DatumAxis, DatumPlane, Vec2i, Vec3i, datumNormal, planeToWorld } from "./datum";
import { rasterizeCircle, rasterizeLine, rasterizeRect } from "./sketchAlgorithms";
import { coordKey } from "./voxelEngine";

export type FeatureOperation = "extrude" | "extrude_cut";
export type FeatureShape = "rect" | "circle" | "line";
export type ArrayMode = "none" | "linear" | "circular";

export const CUT_MARKER = "__CUT__";

export interface ParametricFeature {
  id: string;
  name: string;
  enabled: boolean;
  operation: FeatureOperation;
  shape: FeatureShape;
  datumAxis: DatumAxis;
  datumOffset: number;

  // Geometry parameters (rect / line)
  u0: number;
  v0: number;
  u1: number;
  v1: number;

  // Geometry parameters (circle)
  cu: number;
  cv: number;
  radius: number;
  evenCenter: boolean;

  filled: boolean;
  extrudeHeight: number;
  blockState: string;

  // SolidWorks-style Linear / Circular Array
  arrayMode: ArrayMode;
  linearCount: number;
  linearStepU: number;
  linearStepV: number;
  linearStepDepth: number;
  circularCount: number;
  circularCenterU: number;
  circularCenterV: number;
}

export function createDefaultFeature(
  shape: FeatureShape,
  datum: DatumPlane,
  blockState: string,
  operation: FeatureOperation = "extrude"
): ParametricFeature {
  const id = `feat-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const shapeLabel =
    shape === "rect" ? "矩形" : shape === "circle" ? "圆形" : "直线";
  const opLabel = operation === "extrude_cut" ? "切除" : "拉伸";

  return {
    id,
    name: `${shapeLabel}${opLabel} (${datum.axis}=${datum.offset})`,
    enabled: true,
    operation,
    shape,
    datumAxis: datum.axis,
    datumOffset: datum.offset,
    u0: -4,
    v0: -4,
    u1: 4,
    v1: 4,
    cu: 0,
    cv: 0,
    radius: 6,
    evenCenter: false,
    filled: operation === "extrude_cut",
    extrudeHeight: operation === "extrude_cut" ? 3 : 4,
    blockState,
    arrayMode: "none",
    linearCount: 3,
    linearStepU: 6,
    linearStepV: 0,
    linearStepDepth: 0,
    circularCount: 6,
    circularCenterU: 0,
    circularCenterV: 0,
  };
}

/**
 * Evaluates a single ParametricFeature into world-space 3D voxel coordinates,
 * applying Linear or Circular Array instancing and normal extrusion.
 */
export function evaluateParametricFeature(feature: ParametricFeature): Vec3i[] {
  if (!feature.enabled) return [];

  let base2D: Vec2i[] = [];
  if (feature.shape === "rect") {
    base2D = rasterizeRect(
      feature.u0,
      feature.v0,
      feature.u1,
      feature.v1,
      feature.filled
    );
  } else if (feature.shape === "circle") {
    base2D = rasterizeCircle(
      feature.cu,
      feature.cv,
      feature.radius,
      feature.evenCenter,
      feature.filled
    );
  } else if (feature.shape === "line") {
    base2D = rasterizeLine(feature.u0, feature.v0, feature.u1, feature.v1, false);
  }

  if (base2D.length === 0) return [];

  const dummyDatum: DatumPlane = {
    id: "eval",
    name: "eval",
    axis: feature.datumAxis,
    offset: feature.datumOffset,
    visible: false,
    color: "#38bdf8",
  };

  const h = feature.extrudeHeight === 0 ? 1 : Math.trunc(feature.extrudeHeight);
  const steps = Math.abs(h);
  const dir = h > 0 ? 1 : -1;
  const n = datumNormal(feature.datumAxis);

  const out: Vec3i[] = [];
  const seen = new Set<string>();

  const pushInstance = (pts: Vec2i[], depthShift: number) => {
    for (const p of pts) {
      const base = planeToWorld(dummyDatum, p.u, p.v);
      for (let s = 0; s < steps; s++) {
        const d = s * dir + depthShift;
        const x = base.x + n.x * d;
        const y = base.y + n.y * d;
        const z = base.z + n.z * d;
        const k = coordKey(x, y, z);
        if (!seen.has(k)) {
          seen.add(k);
          out.push({ x, y, z });
        }
      }
    }
  };

  if (feature.arrayMode === "linear") {
    const count = Math.max(1, Math.min(32, Math.trunc(feature.linearCount)));
    for (let i = 0; i < count; i++) {
      const du = i * Math.trunc(feature.linearStepU);
      const dv = i * Math.trunc(feature.linearStepV);
      const dd = i * Math.trunc(feature.linearStepDepth);
      pushInstance(
        base2D.map((p) => ({ u: p.u + du, v: p.v + dv })),
        dd
      );
    }
  } else if (feature.arrayMode === "circular") {
    const count = Math.max(1, Math.min(36, Math.trunc(feature.circularCount)));
    const cx = feature.circularCenterU;
    const cy = feature.circularCenterV;
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const rotated = base2D.map((p) => {
        const du = p.u - cx;
        const dv = p.v - cy;
        return {
          u: Math.round(cx + du * cosA - dv * sinA),
          v: Math.round(cy + du * sinA + dv * cosA),
        };
      });
      pushInstance(rotated, 0);
    }
  } else {
    pushInstance(base2D, 0);
  }

  return out;
}

/**
 * Evaluates an ordered list of ParametricFeatures belonging to a parametric layer.
 * Extrude features write blockState; Extrude Cut features write CUT_MARKER (carving both
 * earlier features in this layer AND lower layers during compositing).
 */
export function evaluateParametricLayer(
  features: ParametricFeature[]
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const feat of features) {
    if (!feat.enabled) continue;
    const coords = evaluateParametricFeature(feat);
    const val = feat.operation === "extrude_cut" ? CUT_MARKER : feat.blockState;
    for (const c of coords) {
      result[coordKey(c.x, c.y, c.z)] = val;
    }
  }
  return result;
}
