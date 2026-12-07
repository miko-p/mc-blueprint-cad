import { formatBlockState, parseBlockState } from "./blockStates";
import { coordKey } from "./voxelEngine";

export interface GeneratedVoxel {
  x: number;
  y: number;
  z: number;
  blockState: string;
}

export type RoofStyle = "gable" | "hip" | "spire" | "onion_dome";

export interface RoofGeneratorParams {
  originX: number;
  originY: number;
  originZ: number;
  style: RoofStyle;
  spanX: number;
  spanZ: number;
  height: number;
  overhang?: number;
  mainBlock?: string;
  stairBlock?: string;
  slabBlock?: string;
  trimBlock?: string;
}

export type ArchStyle = "semicircular" | "gothic" | "flying_buttress";

export interface ArchGeneratorParams {
  originX: number;
  originY: number;
  originZ: number;
  style: ArchStyle;
  axis: "X" | "Z"; // direction the arch spans along
  span: number;
  height: number;
  depth: number;
  mainBlock?: string;
  stairBlock?: string;
  trimBlock?: string;
}

export interface SpiralStairParams {
  originX: number;
  originY: number;
  originZ: number;
  radius: number;
  height: number;
  clockwise?: boolean;
  pillarBlock?: string;
  stepSlabBlock?: string;
  railingBlock?: string;
}

export type TreeStyle = "broadleaf" | "pine" | "weeping";

export interface TreeGeneratorParams {
  originX: number;
  originY: number;
  originZ: number;
  style: TreeStyle;
  height: number;
  canopyRadius: number;
  trunkBlock?: string;
  leafBlock?: string;
  seed?: number;
}

function inferStairId(baseBlock: string, explicitStair?: string): string {
  if (explicitStair) return parseBlockState(explicitStair).blockId;
  const id = parseBlockState(baseBlock).blockId;
  if (id.endsWith("_stairs")) return id;
  if (id.endsWith("_planks")) return id.replace("_planks", "_stairs");
  if (id.endsWith("_bricks")) return id.replace("_bricks", "_brick_stairs");
  if (id.endsWith("_tiles")) return id.replace("_tiles", "_tile_stairs");
  if (id.endsWith("_block")) return id.replace("_block", "_stairs");
  return "minecraft:deepslate_tile_stairs";
}

function inferSlabId(baseBlock: string, explicitSlab?: string): string {
  if (explicitSlab) return parseBlockState(explicitSlab).blockId;
  const id = parseBlockState(baseBlock).blockId;
  if (id.endsWith("_slab")) return id;
  if (id.endsWith("_planks")) return id.replace("_planks", "_slab");
  if (id.endsWith("_bricks")) return id.replace("_bricks", "_brick_slab");
  if (id.endsWith("_tiles")) return id.replace("_tiles", "_tile_slab");
  if (id.endsWith("_block")) return id.replace("_block", "_slab");
  return "minecraft:deepslate_tile_slab";
}

function hash2D(x: number, y: number, z: number, seed: number): number {
  let h =
    (Math.imul(x, 374761393) +
      Math.imul(y, 668265263) +
      Math.imul(z, 2147483647) +
      Math.imul(seed, 1597334677)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

/**
 * Generates architectural roofs: gable, hip, spire, or Russian onion dome.
 */
export function generateRoof(params: RoofGeneratorParams): GeneratedVoxel[] {
  const map = new Map<string, GeneratedVoxel>();
  const put = (x: number, y: number, z: number, blockState: string) => {
    map.set(coordKey(x, y, z), { x, y, z, blockState });
  };

  const ox = Math.round(params.originX);
  const oy = Math.round(params.originY);
  const oz = Math.round(params.originZ);
  const spanX = Math.max(3, Math.min(64, Math.round(params.spanX)));
  const spanZ = Math.max(3, Math.min(64, Math.round(params.spanZ)));
  const height = Math.max(2, Math.min(48, Math.round(params.height)));
  const overhang = Math.max(0, Math.min(3, Math.round(params.overhang ?? 1)));

  const main = parseBlockState(params.mainBlock || "minecraft:deepslate_tiles").blockId;
  const stair = inferStairId(main, params.stairBlock);
  const slab = inferSlabId(main, params.slabBlock);
  const trim = parseBlockState(params.trimBlock || "minecraft:stone_brick_stairs").blockId;
  const trimIsStair = trim.endsWith("_stairs");

  const halfX = Math.floor(spanX / 2) + overhang;
  const halfZ = Math.floor(spanZ / 2) + overhang;

  if (params.style === "gable") {
    // Ridge runs along Z; slopes descend along -X and +X
    const steps = Math.max(1, halfX);
    for (let z = -halfZ; z <= halfZ; z++) {
      const isGableEdge = z === -halfZ || z === halfZ;
      for (let dx = -halfX; dx <= halfX; dx++) {
        const distFromRidge = Math.abs(dx);
        const rawY = Math.round(((steps - distFromRidge) / steps) * height);
        const y = oy + Math.max(0, rawY);
        const x = ox + dx;
        const wz = oz + z;

        if (dx === 0) {
          put(x, y, wz, formatBlockState(slab, { type: "bottom" }));
          put(x, y - 1, wz, main);
        } else {
          const facing = dx < 0 ? "east" : "west";
          const useStair = isGableEdge && trimIsStair ? trim : stair;
          put(x, y, wz, formatBlockState(useStair, { facing, half: "bottom" }));
          // Fill subtle underside support so roof has zero diagonal daylight leaks
          if (y > oy) {
            put(x, y - 1, wz, isGableEdge ? main : main);
          }
        }
      }
      // Close gable triangle walls at front & back (inside overhang)
      if (Math.abs(z) === Math.max(0, halfZ - overhang)) {
        const innerHalfX = Math.max(1, halfX - overhang);
        for (let dx = -innerHalfX; dx <= innerHalfX; dx++) {
          const topY =
            oy + Math.max(0, Math.round(((steps - Math.abs(dx)) / steps) * height)) - 1;
          for (let y = oy; y <= topY; y++) {
            put(ox + dx, y, oz + z, main);
          }
        }
      }
    }
  } else if (params.style === "hip") {
    // 4-slope pyramid/hipped roof
    const maxStep = Math.max(halfX, halfZ);
    for (let layer = 0; layer <= height; layer++) {
      const shrink = Math.floor((layer / Math.max(1, height)) * Math.min(halfX, halfZ));
      const rx = Math.max(0, halfX - shrink);
      const rz = Math.max(0, halfZ - shrink);
      const y = oy + layer;

      if (rx === 0 && rz === 0) {
        put(ox, y, oz, formatBlockState(slab, { type: "bottom" }));
        break;
      }

      for (let dx = -rx; dx <= rx; dx++) {
        for (let dz = -rz; dz <= rz; dz++) {
          const onEdgeX = Math.abs(dx) === rx;
          const onEdgeZ = Math.abs(dz) === rz;
          if (!onEdgeX && !onEdgeZ) {
            if (layer === height || rx <= 1 || rz <= 1) {
              put(ox + dx, y, oz + dz, formatBlockState(slab, { type: "bottom" }));
            }
            continue;
          }
          if (onEdgeX && onEdgeZ) {
            put(ox + dx, y, oz + dz, layer === height ? slab : main);
          } else if (onEdgeX) {
            const facing = dx < 0 ? "east" : "west";
            put(ox + dx, y, oz + dz, formatBlockState(stair, { facing, half: "bottom" }));
          } else {
            const facing = dz < 0 ? "south" : "north";
            put(ox + dx, y, oz + dz, formatBlockState(stair, { facing, half: "bottom" }));
          }
        }
      }
      if (layer === maxStep && rx <= 1 && rz <= 1) break;
    }
  } else if (params.style === "spire") {
    // Concave pagoda / gothic needle spire
    const baseR = Math.max(2, Math.round(Math.min(spanX, spanZ) / 2));
    for (let dy = 0; dy <= height; dy++) {
      const t = dy / Math.max(1, height);
      const r = baseR * Math.pow(1 - t, 1.45);
      const y = oy + dy;
      if (r < 0.55) {
        put(ox, y, oz, dy >= height - 2 ? "minecraft:lightning_rod" : "minecraft:stone_brick_wall");
        continue;
      }
      const ir = Math.ceil(r);
      for (let dx = -ir; dx <= ir; dx++) {
        for (let dz = -ir; dz <= ir; dz++) {
          const dist = Math.hypot(dx, dz);
          if (dist <= r + 0.25 && dist >= r - 1.05) {
            const isOuter = dist >= r - 0.45;
            if (isOuter && dy < height - 2) {
              const facing =
                Math.abs(dx) >= Math.abs(dz)
                  ? dx < 0
                    ? "east"
                    : "west"
                  : dz < 0
                  ? "south"
                  : "north";
              put(ox + dx, y, oz + dz, formatBlockState(stair, { facing, half: "bottom" }));
            } else {
              put(ox + dx, y, oz + dz, main);
            }
          }
        }
      }
    }
  } else {
    // onion_dome (Russian / Baroque bulbous cupola)
    const baseR = Math.max(2.5, Math.min(spanX, spanZ) / 2);
    for (let dy = 0; dy <= height; dy++) {
      const t = dy / Math.max(1, height);
      // Bulbous profile: swells near t=0.28, pinches to sharp finial at t=1
      let r: number;
      if (t < 0.32) {
        r = baseR * (0.78 + 0.34 * Math.sin((t / 0.32) * (Math.PI / 2)));
      } else {
        const u = (t - 0.32) / 0.68;
        r = baseR * 1.12 * Math.pow(Math.max(0, 1 - u), 1.65);
      }
      const y = oy + dy;
      if (r < 0.65) {
        put(ox, y, oz, dy === height ? "minecraft:end_rod" : "minecraft:gold_block");
        continue;
      }
      const ir = Math.ceil(r);
      for (let dx = -ir; dx <= ir; dx++) {
        for (let dz = -ir; dz <= ir; dz++) {
          const dist = Math.hypot(dx, dz);
          if (dist <= r + 0.2 && dist >= r - 1.05) {
            const rib = (Math.abs(dx) === 0 || Math.abs(dz) === 0) && dy > 0 && dy < height - 2;
            put(ox + dx, y, oz + dz, rib && !trimIsStair ? trim : main);
          }
        }
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Generates semicircular Roman arches, pointed Gothic arches, or flying buttresses.
 */
export function generateArch(params: ArchGeneratorParams): GeneratedVoxel[] {
  const map = new Map<string, GeneratedVoxel>();
  const put = (x: number, y: number, z: number, blockState: string) => {
    map.set(coordKey(x, y, z), { x, y, z, blockState });
  };

  const ox = Math.round(params.originX);
  const oy = Math.round(params.originY);
  const oz = Math.round(params.originZ);
  const span = Math.max(3, Math.min(48, Math.round(params.span)));
  const height = Math.max(3, Math.min(48, Math.round(params.height)));
  const depth = Math.max(1, Math.min(12, Math.round(params.depth)));
  const main = parseBlockState(params.mainBlock || "minecraft:stone_bricks").blockId;
  const stair = inferStairId(main, params.stairBlock);
  const trim = parseBlockState(params.trimBlock || "minecraft:chiseled_stone_bricks").blockId;

  const halfSpan = Math.floor(span / 2);
  const placeAxis = (u: number, y: number, d: number, st: string) => {
    if (params.axis === "X") {
      put(ox + u, oy + y, oz + d, st);
    } else {
      put(ox + d, oy + y, oz + u, st);
    }
  };

  const faceNeg = params.axis === "X" ? "west" : "north";
  const facePos = params.axis === "X" ? "east" : "south";

  if (params.style === "flying_buttress") {
    // Sloped gothic flying buttress rising from u=0..span, y=0..height
    for (let d = 0; d < depth; d++) {
      // Outer pier at u=0
      for (let y = 0; y <= Math.floor(height * 0.72); y++) {
        placeAxis(0, y, d, y === 0 ? trim : main);
        placeAxis(1, y, d, main);
      }
      // Pinnacle cap on pier
      placeAxis(0, Math.floor(height * 0.72) + 1, d, "minecraft:stone_brick_wall");
      placeAxis(0, Math.floor(height * 0.72) + 2, d, "minecraft:stone_brick_wall");

      // Sweeping parabolic flyer arch bridging to main wall at u=span
      for (let u = 1; u <= span; u++) {
        const t = u / span;
        const archY = Math.round(height * (0.35 + 0.65 * Math.pow(t, 0.75)));
        placeAxis(u, archY, d, main);
        placeAxis(
          u,
          archY + 1,
          d,
          formatBlockState(stair, { facing: facePos, half: "bottom" })
        );
        if (archY > 1) {
          placeAxis(
            u,
            archY - 1,
            d,
            formatBlockState(stair, { facing: faceNeg, half: "top" })
          );
        }
      }
    }
    return Array.from(map.values());
  }

  // Semicircular or Pointed Gothic Arch
  const springY = Math.max(1, Math.floor(height * (params.style === "gothic" ? 0.45 : 0.52)));
  const archH = Math.max(2, height - springY);

  for (let d = 0; d < depth; d++) {
    // Side pillars
    for (let y = 0; y <= height; y++) {
      placeAxis(-halfSpan, y, d, y === 0 || y === springY ? trim : main);
      placeAxis(halfSpan, y, d, y === 0 || y === springY ? trim : main);
    }

    // Spandrel & arch curve across u = -halfSpan..halfSpan
    for (let u = -halfSpan + 1; u <= halfSpan - 1; u++) {
      const norm = Math.abs(u) / Math.max(1, halfSpan);
      let curveY: number;
      if (params.style === "gothic") {
        // Pointed lancet curve
        curveY = springY + Math.round(archH * Math.pow(Math.max(0, 1 - norm), 0.72));
      } else {
        // Semicircle
        curveY = springY + Math.round(archH * Math.sqrt(Math.max(0, 1 - norm * norm)));
      }

      // Fill spandrel above arch curve up to height
      for (let y = curveY; y <= height; y++) {
        if (y === curveY && u !== 0) {
          // Inverted stair intrados for smooth arch curve
          const facing = u < 0 ? faceNeg : facePos;
          placeAxis(u, y, d, formatBlockState(stair, { facing, half: "top" }));
        } else if (y === curveY && u === 0) {
          placeAxis(u, y, d, trim); // Keystone
        } else {
          placeAxis(u, y, d, main);
        }
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Generates a playable spiral staircase with central stone pillar, slab treads, and outer railing.
 */
export function generateSpiralStaircase(params: SpiralStairParams): GeneratedVoxel[] {
  const map = new Map<string, GeneratedVoxel>();
  const put = (x: number, y: number, z: number, blockState: string) => {
    map.set(coordKey(x, y, z), { x, y, z, blockState });
  };

  const ox = Math.round(params.originX);
  const oy = Math.round(params.originY);
  const oz = Math.round(params.originZ);
  const radius = Math.max(2, Math.min(8, Math.round(params.radius)));
  const height = Math.max(3, Math.min(48, Math.round(params.height)));
  const dir = params.clockwise === false ? -1 : 1;

  const pillar = parseBlockState(params.pillarBlock || "minecraft:stone_bricks").blockId;
  const slab = inferSlabId(params.stepSlabBlock || "minecraft:oak_slab", params.stepSlabBlock);
  const railing = parseBlockState(params.railingBlock || "minecraft:oak_fence").blockId;

  // Central pillar
  for (let y = 0; y <= height + 1; y++) {
    put(ox, oy + y, oz, pillar);
  }

  // Two half-steps per vertical block for smooth walking
  const totalHalfSteps = height * 2;
  const anglePerHalfStep = (Math.PI * 2) / Math.max(10, radius * 4);

  for (let i = 0; i < totalHalfSteps; i++) {
    const theta = dir * i * anglePerHalfStep;
    const y = oy + Math.floor(i / 2);
    const isTopHalf = i % 2 === 1;
    const slabState = formatBlockState(slab, { type: isTopHalf ? "top" : "bottom" });

    // Sweep radial tread from r=1 to radius
    const samples = radius * 3;
    for (let s = 1; s <= samples; s++) {
      const r = 0.8 + ((radius - 0.8) * s) / samples;
      // Small angular fan so there are no gaps between treads
      for (const dAng of [-0.14, 0, 0.14]) {
        const x = ox + Math.round(Math.cos(theta + dAng) * r);
        const z = oz + Math.round(Math.sin(theta + dAng) * r);
        if (x === ox && z === oz) continue;
        put(x, y, z, slabState);
      }
    }

    // Outer railing post
    const rx = ox + Math.round(Math.cos(theta) * (radius + 0.4));
    const rz = oz + Math.round(Math.sin(theta) * (radius + 0.4));
    if (rx !== ox || rz !== oz) {
      put(rx, y + 1, rz, railing);
    }
  }

  return Array.from(map.values());
}

/**
 * Generates organic Minecraft trees: broadleaf oak, layered conifer pine, or weeping willow/cherry.
 */
export function generateOrganicTree(params: TreeGeneratorParams): GeneratedVoxel[] {
  const map = new Map<string, GeneratedVoxel>();
  const put = (x: number, y: number, z: number, blockState: string, overwrite = true) => {
    const k = coordKey(x, y, z);
    if (!overwrite && map.has(k)) return;
    map.set(k, { x, y, z, blockState });
  };

  const ox = Math.round(params.originX);
  const oy = Math.round(params.originY);
  const oz = Math.round(params.originZ);
  const height = Math.max(5, Math.min(28, Math.round(params.height)));
  const radius = Math.max(2, Math.min(9, Math.round(params.canopyRadius)));
  const seed = Math.round(params.seed ?? 42);

  const trunk = parseBlockState(
    params.trunkBlock ||
      (params.style === "pine" ? "minecraft:spruce_log" : "minecraft:oak_log")
  ).blockId;
  const leaf = parseBlockState(
    params.leafBlock ||
      (params.style === "pine"
        ? "minecraft:spruce_leaves"
        : params.style === "weeping"
        ? "minecraft:cherry_leaves"
        : "minecraft:oak_leaves")
  ).blockId;

  const trunkState = formatBlockState(trunk, { axis: "y" });
  const leafState = formatBlockState(leaf, { persistent: "true" });

  // Flared roots for tall trees
  if (height >= 8) {
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (hash2D(dx, 0, dz, seed) > 0.25) {
        put(ox + dx, oy, oz + dz, trunkState);
      }
    }
  }

  if (params.style === "pine") {
    // Straight conifer trunk
    for (let y = 0; y < height; y++) {
      put(ox, oy + y, oz, trunkState);
    }
    const startY = Math.max(2, Math.floor(height * 0.25));
    for (let y = startY; y <= height + 1; y++) {
      const t = (y - startY) / Math.max(1, height + 1 - startY);
      const tierPulse = (y - startY) % 2 === 0 ? 1.0 : 0.72;
      const r = Math.max(0, (1 - t) * radius * tierPulse);
      if (r < 0.6) {
        put(ox, oy + y, oz, leafState);
        continue;
      }
      const ir = Math.ceil(r);
      for (let dx = -ir; dx <= ir; dx++) {
        for (let dz = -ir; dz <= ir; dz++) {
          const dist = Math.hypot(dx, dz);
          const jitter = (hash2D(ox + dx, oy + y, oz + dz, seed) - 0.5) * 0.55;
          if (dist <= r + jitter) {
            put(ox + dx, oy + y, oz + dz, leafState, false);
          }
        }
      }
    }
  } else {
    // Broadleaf or Weeping tree with gentle organic trunk sway + branches
    let cx = ox;
    let cz = oz;
    const canopyCenterY = oy + Math.floor(height * 0.72);
    for (let y = 0; y < height - 1; y++) {
      if (y > 2 && y < height - 2 && hash2D(cx, y, cz, seed + 7) > 0.78) {
        cx += hash2D(cx, y, cz, seed + 13) > 0.5 ? 1 : -1;
      }
      put(cx, oy + y, cz, trunkState);
    }

    // 3-4 leaf sub-clusters for realistic natural silhouette
    const lobes = [
      { x: cx, y: canopyCenterY + 1, z: cz, r: radius },
      { x: cx + Math.max(1, Math.floor(radius * 0.55)), y: canopyCenterY, z: cz, r: radius * 0.72 },
      { x: cx - Math.max(1, Math.floor(radius * 0.55)), y: canopyCenterY, z: cz + 1, r: radius * 0.72 },
      { x: cx, y: canopyCenterY, z: cz - Math.max(1, Math.floor(radius * 0.55)), r: radius * 0.7 },
    ];

    for (const lobe of lobes) {
      const ir = Math.ceil(lobe.r);
      for (let dx = -ir; dx <= ir; dx++) {
        for (let dy = -Math.ceil(lobe.r * 0.75); dy <= Math.ceil(lobe.r * 0.75); dy++) {
          for (let dz = -ir; dz <= ir; dz++) {
            const norm = Math.sqrt(
              (dx * dx) / (lobe.r * lobe.r) +
                (dy * dy) / (lobe.r * 0.72 * (lobe.r * 0.72)) +
                (dz * dz) / (lobe.r * lobe.r)
            );
            const jitter = (hash2D(lobe.x + dx, lobe.y + dy, lobe.z + dz, seed) - 0.5) * 0.35;
            if (norm <= 1.0 + jitter) {
              put(lobe.x + dx, lobe.y + dy, lobe.z + dz, leafState, false);
            }
          }
        }
      }
    }

    // Weeping hanging vines/leaves around canopy rim
    if (params.style === "weeping") {
      const rim = Math.max(2, radius);
      for (let dx = -rim; dx <= rim; dx++) {
        for (let dz = -rim; dz <= rim; dz++) {
          const dist = Math.hypot(dx, dz);
          if (dist >= rim - 1.1 && dist <= rim + 0.4) {
            const hRand = hash2D(cx + dx, canopyCenterY, cz + dz, seed + 99);
            if (hRand > 0.38) {
              const dropLen = 2 + Math.floor(hRand * Math.min(5, height - 3));
              for (let k = 1; k <= dropLen; k++) {
                const wy = canopyCenterY - k;
                if (wy >= oy + 1) {
                  put(cx + dx, wy, cz + dz, leafState, false);
                }
              }
            }
          }
        }
      }
    }
  }

  return Array.from(map.values());
}
