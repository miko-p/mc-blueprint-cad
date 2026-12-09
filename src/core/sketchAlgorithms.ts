import { DatumPlane, Vec2i, Vec3i, datumNormal, planeToWorld } from "./datum";

export interface SymmetryConfig {
  mirrorU: boolean;
  mirrorV: boolean;
  axisU: number;
  axisV: number;
}

function dedupe2D(points: Vec2i[]): Vec2i[] {
  const seen = new Set<string>();
  const out: Vec2i[] = [];
  for (const p of points) {
    const k = `${p.u},${p.v}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(p);
    }
  }
  return out;
}

/** Locks end point to nearest 0/45/90 degree CAD angle when Shift is held. */
export function snapOrtho45(u0: number, v0: number, u1: number, v1: number): Vec2i {
  const du = u1 - u0;
  const dv = v1 - v0;
  if (du === 0 && dv === 0) return { u: u1, v: v1 };
  const angle = Math.atan2(dv, du);
  const octant = Math.round(angle / (Math.PI / 4));
  const dist = Math.max(Math.abs(du), Math.abs(dv));
  const rad = octant * (Math.PI / 4);
  const cos = Math.sign(Math.round(Math.cos(rad) * 10));
  const sin = Math.sign(Math.round(Math.sin(rad) * 10));
  return {
    u: u0 + cos * dist,
    v: v0 + sin * dist,
  };
}

/** Integer Bresenham line algorithm */
export function rasterizeLine(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  orthoLock = false
): Vec2i[] {
  const end = orthoLock ? snapOrtho45(u0, v0, u1, v1) : { u: u1, v: v1 };
  let x0 = Math.round(u0);
  let y0 = Math.round(v0);
  const x1 = Math.round(end.u);
  const y1 = Math.round(end.v);

  const points: Vec2i[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    points.push({ u: x0, v: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return points;
}

/** Integer rectangle (solid fill or 1-block hollow wall outline) */
export function rasterizeRect(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  filled: boolean
): Vec2i[] {
  const minU = Math.min(Math.round(u0), Math.round(u1));
  const maxU = Math.max(Math.round(u0), Math.round(u1));
  const minV = Math.min(Math.round(v0), Math.round(v1));
  const maxV = Math.max(Math.round(v0), Math.round(v1));

  const points: Vec2i[] = [];
  for (let u = minU; u <= maxU; u++) {
    for (let v = minV; v <= maxV; v++) {
      if (filled || u === minU || u === maxU || v === minV || v === maxV) {
        points.push({ u, v });
      }
    }
  }
  return points;
}

/**
 * Minecraft-friendly circle rasterizer supporting both odd-center (1x1 center)
 * and even-center (2x2 center) symmetry.
 */
export function rasterizeCircle(
  cu: number,
  cv: number,
  radius: number,
  evenCenter: boolean,
  filled: boolean
): Vec2i[] {
  const r = Math.max(0, Math.round(radius));
  if (r === 0) {
    return evenCenter
      ? [
          { u: cu, v: cv },
          { u: cu + 1, v: cv },
          { u: cu, v: cv + 1 },
          { u: cu + 1, v: cv + 1 },
        ]
      : [{ u: cu, v: cv }];
  }

  const centerU = evenCenter ? cu + 0.5 : cu;
  const centerV = evenCenter ? cv + 0.5 : cv;
  const minU = Math.floor(centerU - r - 1);
  const maxU = Math.ceil(centerU + r + 1);
  const minV = Math.floor(centerV - r - 1);
  const maxV = Math.ceil(centerV + r + 1);

  const rOuter = r + 0.45;
  const rOuterSq = rOuter * rOuter;
  const rInner = Math.max(0, r - 0.55);
  const rInnerSq = rInner * rInner;

  const inside = new Set<string>();
  const filledPoints: Vec2i[] = [];

  for (let u = minU; u <= maxU; u++) {
    for (let v = minV; v <= maxV; v++) {
      const du = u - centerU;
      const dv = v - centerV;
      const d2 = du * du + dv * dv;
      if (d2 <= rOuterSq) {
        inside.add(`${u},${v}`);
        filledPoints.push({ u, v });
      }
    }
  }

  if (filled) {
    return filledPoints;
  }

  // Keep boundary cells (4-neighbor exposed OR within thin ring)
  const ring: Vec2i[] = [];
  for (const p of filledPoints) {
    const du = p.u - centerU;
    const dv = p.v - centerV;
    const d2 = du * du + dv * dv;
    const isExposed =
      !inside.has(`${p.u + 1},${p.v}`) ||
      !inside.has(`${p.u - 1},${p.v}`) ||
      !inside.has(`${p.u},${p.v + 1}`) ||
      !inside.has(`${p.u},${p.v - 1}`);
    if (isExposed || d2 >= rInnerSq) {
      ring.push(p);
    }
  }
  return ring;
}

/**
 * Integer ellipse rasterizer with 4-neighbor boundary ring when hollow.
 */
export function rasterizeEllipse(
  cu: number,
  cv: number,
  rx: number,
  rv: number,
  filled: boolean
): Vec2i[] {
  const a = Math.max(0, Math.round(rx));
  const b = Math.max(0, Math.round(rv));
  if (a === 0 && b === 0) return [{ u: Math.round(cu), v: Math.round(cv) }];
  if (a === 0) return rasterizeLine(cu, cv - b, cu, cv + b);
  if (b === 0) return rasterizeLine(cu - a, cv, cu + a, cv);

  const cU = Math.round(cu);
  const cV = Math.round(cv);
  const aEff = a + 0.4;
  const bEff = b + 0.4;
  const inside = new Set<string>();
  const filledPoints: Vec2i[] = [];

  for (let u = cU - a - 1; u <= cU + a + 1; u++) {
    for (let v = cV - b - 1; v <= cV + b + 1; v++) {
      const nu = (u - cU) / aEff;
      const nv = (v - cV) / bEff;
      if (nu * nu + nv * nv <= 1) {
        inside.add(`${u},${v}`);
        filledPoints.push({ u, v });
      }
    }
  }

  if (filled) return filledPoints;

  return filledPoints.filter(
    (p) =>
      !inside.has(`${p.u + 1},${p.v}`) ||
      !inside.has(`${p.u - 1},${p.v}`) ||
      !inside.has(`${p.u},${p.v + 1}`) ||
      !inside.has(`${p.u},${p.v - 1}`)
  );
}

/**
 * Regular N-gon rasterizer (sides 3..16), stitching vertices with Bresenham lines
 * and optionally filling interior via point-in-polygon.
 */
export function rasterizePolygon(
  cu: number,
  cv: number,
  radius: number,
  sides = 6,
  rotationDeg = 0,
  filled = false
): Vec2i[] {
  const n = Math.max(3, Math.min(16, Math.round(sides)));
  const r = Math.max(1, Math.round(radius));
  const cU = Math.round(cu);
  const cV = Math.round(cv);
  const baseRad = ((rotationDeg - 90) * Math.PI) / 180;

  const verts: Vec2i[] = [];
  for (let i = 0; i < n; i++) {
    const theta = baseRad + (2 * Math.PI * i) / n;
    verts.push({
      u: Math.round(cU + r * Math.cos(theta)),
      v: Math.round(cV + r * Math.sin(theta)),
    });
  }

  const edgePts: Vec2i[] = [];
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    edgePts.push(...rasterizeLine(a.u, a.v, b.u, b.v));
  }
  const outline = dedupe2D(edgePts);
  if (!filled) return outline;

  const minU = Math.min(...verts.map((p) => p.u));
  const maxU = Math.max(...verts.map((p) => p.u));
  const minV = Math.min(...verts.map((p) => p.v));
  const maxV = Math.max(...verts.map((p) => p.v));

  const out: Vec2i[] = [...outline];
  for (let u = minU; u <= maxU; u++) {
    for (let v = minV; v <= maxV; v++) {
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = verts[i].u;
        const yi = verts[i].v;
        const xj = verts[j].u;
        const yj = verts[j].v;
        const intersect =
          yi > v !== yj > v &&
          u < ((xj - xi) * (v - yi)) / (yj - yi || 1e-9) + xi;
        if (intersect) inside = !inside;
      }
      if (inside) out.push({ u, v });
    }
  }
  return dedupe2D(out);
}

/**
 * Architectural Arch rasterizer (semicircle, Gothic pointed, or flat segmental).
 * Spans [minU..maxU] horizontally and [minV..maxV] vertically (arch crown at maxV).
 */
export function rasterizeArch(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  style: "semicircle" | "pointed" | "flat" = "semicircle",
  filled = false
): Vec2i[] {
  const minU = Math.min(Math.round(u0), Math.round(u1));
  const maxU = Math.max(Math.round(u0), Math.round(u1));
  const minV = Math.min(Math.round(v0), Math.round(v1));
  const maxV = Math.max(Math.round(v0), Math.round(v1));

  const width = maxU - minU;
  const height = maxV - minV;
  if (width <= 0 || height <= 0) {
    return rasterizeRect(minU, minV, maxU, maxV, filled);
  }

  const midU = (minU + maxU) / 2;
  const halfW = Math.max(0.5, width / 2);
  const archRise =
    style === "flat"
      ? Math.max(1, Math.min(height, Math.round(height * 0.35)))
      : Math.max(1, Math.min(height, Math.round(halfW)));
  const springV = maxV - archRise;

  const topAt = (u: number): number => {
    const x = Math.min(1, Math.abs(u - midU) / halfW);
    if (style === "pointed") {
      // Gothic pointed arch: two intersecting circular arcs
      const yNorm = Math.sqrt(Math.max(0, 1 - Math.pow(0.45 * x + 0.55 * x * x, 1.4)));
      return Math.round(springV + archRise * yNorm);
    }
    if (style === "flat") {
      const yNorm = Math.sqrt(Math.max(0, 1 - x * x));
      return Math.round(springV + archRise * yNorm);
    }
    // Semicircle
    const yNorm = Math.sqrt(Math.max(0, 1 - x * x));
    return Math.round(springV + archRise * yNorm);
  };

  if (filled) {
    const pts: Vec2i[] = [];
    for (let u = minU; u <= maxU; u++) {
      const vTop = topAt(u);
      for (let v = minV; v <= vTop; v++) {
        pts.push({ u, v });
      }
    }
    return pts;
  }

  const outline: Vec2i[] = [];
  // Left & right jambs up to springline
  for (let v = minV; v <= Math.max(minV, springV); v++) {
    outline.push({ u: minU, v });
    outline.push({ u: maxU, v });
  }
  // Stitch arch intrados curve cleanly
  let prev: Vec2i | null = null;
  for (let u = minU; u <= maxU; u++) {
    const cur = { u, v: topAt(u) };
    if (prev) {
      outline.push(...rasterizeLine(prev.u, prev.v, cur.u, cur.v));
    } else {
      outline.push(cur);
    }
    prev = cur;
  }
  return dedupe2D(outline);
}

export function sampleQuadraticBezier(
  p0: Vec2i,
  ctrl: Vec2i,
  p1: Vec2i,
  t: number
): { u: number; v: number } {
  const omt = 1 - t;
  return {
    u: omt * omt * p0.u + 2 * omt * t * ctrl.u + t * t * p1.u,
    v: omt * omt * p0.v + 2 * omt * t * ctrl.v + t * t * p1.v,
  };
}

/**
 * Quadratic Bezier rasterizer with dense sampling and Bresenham stitching
 * to guarantee zero diagonal gaps, plus optional closed chord fill.
 */
export function rasterizeBezierCurve(
  p0: Vec2i,
  ctrl: Vec2i,
  p1: Vec2i,
  closedFill = false
): Vec2i[] {
  const d1 = Math.hypot(ctrl.u - p0.u, ctrl.v - p0.v);
  const d2 = Math.hypot(p1.u - ctrl.u, p1.v - ctrl.v);
  const steps = Math.max(16, Math.ceil(2 * (d1 + d2)));

  const curvePts: Vec2i[] = [];
  let prev: Vec2i | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = sampleQuadraticBezier(p0, ctrl, p1, t);
    const cur = { u: Math.round(s.u), v: Math.round(s.v) };
    if (prev) {
      curvePts.push(...rasterizeLine(prev.u, prev.v, cur.u, cur.v));
    } else {
      curvePts.push(cur);
    }
    prev = cur;
  }

  if (!closedFill) return dedupe2D(curvePts);

  // Close chord p1 -> p0 and fill bounded region
  const poly = [...curvePts, ...rasterizeLine(p1.u, p1.v, p0.u, p0.v)];
  const dedupedPoly = dedupe2D(poly);
  const minU = Math.min(...dedupedPoly.map((p) => p.u));
  const maxU = Math.max(...dedupedPoly.map((p) => p.u));
  const minV = Math.min(...dedupedPoly.map((p) => p.v));
  const maxV = Math.max(...dedupedPoly.map((p) => p.v));

  // Build coarse polygon loop from sampled Bezier points for even-odd fill
  const loop: Vec2i[] = [];
  const loopSteps = Math.min(48, steps);
  for (let i = 0; i <= loopSteps; i++) {
    const s = sampleQuadraticBezier(p0, ctrl, p1, i / loopSteps);
    loop.push({ u: s.u, v: s.v });
  }
  const out = [...dedupedPoly];
  for (let u = minU; u <= maxU; u++) {
    for (let v = minV; v <= maxV; v++) {
      let inside = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const xi = loop[i].u;
        const yi = loop[i].v;
        const xj = loop[j].u;
        const yj = loop[j].v;
        const intersect =
          yi > v !== yj > v &&
          u < ((xj - xi) * (v - yi)) / (yj - yi || 1e-9) + xi;
        if (intersect) inside = !inside;
      }
      if (inside) out.push({ u, v });
    }
  }
  return dedupe2D(out);
}

/** Applies U-axis and/or V-axis mirror symmetry in 2D datum space. */
export function applySymmetry2D(points: Vec2i[], sym: SymmetryConfig): Vec2i[] {
  if (!sym.mirrorU && !sym.mirrorV) return dedupe2D(points);

  const out: Vec2i[] = [];
  for (const p of points) {
    out.push(p);
    const mu = 2 * sym.axisU - p.u;
    const mv = 2 * sym.axisV - p.v;
    if (sym.mirrorU) out.push({ u: mu, v: p.v });
    if (sym.mirrorV) out.push({ u: p.u, v: mv });
    if (sym.mirrorU && sym.mirrorV) out.push({ u: mu, v: mv });
  }
  return dedupe2D(out);
}

/**
 * Extrudes 2D datum points along the datum plane's normal vector.
 * height = +4 -> offsets 0, 1, 2, 3 along +normal
 * height = -4 -> offsets 0, -1, -2, -3 along -normal
 */
export function extrudePlanePoints(
  datum: DatumPlane,
  points2D: Vec2i[],
  height: number
): Vec3i[] {
  const h = height === 0 ? 1 : Math.trunc(height);
  const steps = Math.abs(h);
  const dir = h > 0 ? 1 : -1;
  const n = datumNormal(datum.axis);

  const out: Vec3i[] = [];
  const seen = new Set<string>();

  for (const p of points2D) {
    const base = planeToWorld(datum, p.u, p.v);
    for (let s = 0; s < steps; s++) {
      const x = base.x + n.x * s * dir;
      const y = base.y + n.y * s * dir;
      const z = base.z + n.z * s * dir;
      const k = `${x},${y},${z}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x, y, z });
      }
    }
  }
  return out;
}
