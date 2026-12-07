export type FacingDir = "north" | "east" | "south" | "west";
export type HalfType = "bottom" | "top";
export type SlabType = "bottom" | "top" | "double";
export type AxisDir = "x" | "y" | "z";

export interface ParsedBlockState {
  blockId: string;
  properties: Record<string, string>;
}

/**
 * Serializes a blockId + optional properties into canonical Minecraft block state string:
 * e.g. "minecraft:stone_brick_stairs[facing=north,half=bottom]"
 */
export function formatBlockState(
  blockId: string,
  properties?: Record<string, string>
): string {
  if (!properties) return blockId;
  const keys = Object.keys(properties)
    .filter((k) => properties[k] !== undefined && properties[k] !== "")
    .sort();
  if (keys.length === 0) return blockId;
  const propsStr = keys.map((k) => `${k}=${properties[k]}`).join(",");
  return `${blockId}[${propsStr}]`;
}

/**
 * Parses a canonical block state string back into { blockId, properties }.
 */
export function parseBlockState(stateStr: string): ParsedBlockState {
  const bracketIdx = stateStr.indexOf("[");
  if (bracketIdx === -1 || !stateStr.endsWith("]")) {
    return { blockId: stateStr, properties: {} };
  }
  const blockId = stateStr.slice(0, bracketIdx);
  const inner = stateStr.slice(bracketIdx + 1, -1);
  const properties: Record<string, string> = {};
  if (inner.length > 0) {
    for (const pair of inner.split(",")) {
      const eq = pair.indexOf("=");
      if (eq !== -1) {
        properties[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
      }
    }
  }
  return { blockId, properties };
}

const FACING_CW: FacingDir[] = ["north", "east", "south", "west"];

export function rotateFacingCW(facing: string, steps90 = 1): FacingDir {
  const idx = FACING_CW.indexOf(facing as FacingDir);
  if (idx === -1) return "north";
  const next = (((idx + steps90) % 4) + 4) % 4;
  return FACING_CW[next];
}

export function mirrorFacing(facing: string, mirrorAxis: "X" | "Z"): string {
  // Mirroring across X flips east <-> west (u -> -u when u is X)
  if (mirrorAxis === "X") {
    if (facing === "east") return "west";
    if (facing === "west") return "east";
  }
  // Mirroring across Z flips north <-> south
  if (mirrorAxis === "Z") {
    if (facing === "north") return "south";
    if (facing === "south") return "north";
  }
  return facing;
}

/**
 * Rotates a block's BlockState properties clockwise around the Y axis by steps90 * 90 deg.
 */
export function rotateBlockStateCW(stateStr: string, steps90 = 1): string {
  const norm = ((steps90 % 4) + 4) % 4;
  if (norm === 0) return stateStr;

  const { blockId, properties } = parseBlockState(stateStr);
  if (Object.keys(properties).length === 0) return stateStr;

  const nextProps = { ...properties };
  if (nextProps.facing) {
    nextProps.facing = rotateFacingCW(nextProps.facing, norm);
  }
  if (nextProps.axis && norm % 2 === 1) {
    if (nextProps.axis === "x") nextProps.axis = "z";
    else if (nextProps.axis === "z") nextProps.axis = "x";
  }
  return formatBlockState(blockId, nextProps);
}

/**
 * Mirrors a block's BlockState properties along X (flip X) or Z (flip Z).
 */
export function mirrorBlockState(stateStr: string, mirrorAxis: "X" | "Z"): string {
  const { blockId, properties } = parseBlockState(stateStr);
  if (Object.keys(properties).length === 0) return stateStr;

  const nextProps = { ...properties };
  if (nextProps.facing) {
    nextProps.facing = mirrorFacing(nextProps.facing, mirrorAxis);
  }
  return formatBlockState(blockId, nextProps);
}

/**
 * Rotates a world coordinate (x, y, z) clockwise around the Y axis by steps90 * 90 deg
 * around pivot (px, pz).
 * Note: In Minecraft, +X is East, +Z is South. Clockwise (North -> East -> South -> West)
 * maps (dx, dz) -> (-dz, dx).
 */
export function rotateCoordYCW(
  x: number,
  y: number,
  z: number,
  steps90 = 1,
  pivotX = 0,
  pivotZ = 0
): { x: number; y: number; z: number } {
  const norm = ((steps90 % 4) + 4) % 4;
  let dx = x - pivotX;
  let dz = z - pivotZ;
  for (let i = 0; i < norm; i++) {
    const nx = -dz;
    const nz = dx;
    dx = nx;
    dz = nz;
  }
  return { x: pivotX + dx, y, z: pivotZ + dz };
}
