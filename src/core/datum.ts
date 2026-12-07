export type DatumAxis = "Y" | "X" | "Z";

export interface Vec3i {
  x: number;
  y: number;
  z: number;
}

export interface Vec2i {
  u: number;
  v: number;
}

export interface DatumPlane {
  id: string;
  name: string;
  axis: DatumAxis;
  offset: number;
  visible: boolean;
  color: string;
  isDefault?: boolean;
}

export const DEFAULT_DATUMS: DatumPlane[] = [
  {
    id: "datum-top",
    name: "顶基准面 Top (Y=0)",
    axis: "Y",
    offset: 0,
    visible: true,
    color: "#38bdf8",
    isDefault: true,
  },
  {
    id: "datum-front",
    name: "正基准面 Front (Z=0)",
    axis: "Z",
    offset: 0,
    visible: false,
    color: "#34d399",
    isDefault: true,
  },
  {
    id: "datum-right",
    name: "侧基准面 Right (X=0)",
    axis: "X",
    offset: 0,
    visible: false,
    color: "#fb923c",
    isDefault: true,
  },
];

/** Maps 2D sketch coordinates (u, v) on a DatumPlane to 3D Minecraft world coordinates (x, y, z). */
export function planeToWorld(datum: DatumPlane, u: number, v: number): Vec3i {
  switch (datum.axis) {
    case "Y":
      // Top view: u = X (right), v = Z (down)
      return { x: u, y: datum.offset, z: v };
    case "Z":
      // Front elevation: u = X (right), v = Y (up; canvas handles y-flip)
      return { x: u, y: v, z: datum.offset };
    case "X":
      // Right elevation: u = Z (right), v = Y (up)
      return { x: datum.offset, y: v, z: u };
  }
}

/** Projects 3D world coordinate (x, y, z) onto the given DatumPlane. */
export function worldToPlane(
  datum: DatumPlane,
  x: number,
  y: number,
  z: number
): { u: number; v: number; depth: number } {
  switch (datum.axis) {
    case "Y":
      return { u: x, v: z, depth: y - datum.offset };
    case "Z":
      return { u: x, v: y, depth: z - datum.offset };
    case "X":
      return { u: z, v: y, depth: x - datum.offset };
  }
}

export function datumNormal(axis: DatumAxis): Vec3i {
  switch (axis) {
    case "Y":
      return { x: 0, y: 1, z: 0 };
    case "Z":
      return { x: 0, y: 0, z: 1 };
    case "X":
      return { x: 1, y: 0, z: 0 };
  }
}

export function datumAxisLabels(axis: DatumAxis): {
  uLabel: string;
  vLabel: string;
  depthLabel: string;
  vPointsUp: boolean;
} {
  switch (axis) {
    case "Y":
      return { uLabel: "X", vLabel: "Z", depthLabel: "Y (高度)", vPointsUp: false };
    case "Z":
      return { uLabel: "X", vLabel: "Y", depthLabel: "Z (景深)", vPointsUp: true };
    case "X":
      return { uLabel: "Z", vLabel: "Y", depthLabel: "X (横向)", vPointsUp: true };
  }
}
