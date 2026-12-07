import * as THREE from "three";
import { BlockDef, getAllBlocks, getBlockDef } from "./blocks";
import { parseBlockState } from "./blockStates";
import { CompositeWorld, coordKey, parseCoordKey } from "./voxelEngine";

export type RenderStyle = "textured" | "clay" | "blueprint";

export interface AtlasUV {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface TextureAtlasData {
  texture: THREE.CanvasTexture;
  uvMap: Map<string, AtlasUV>;
  hasLoadedPack: boolean;
}

export async function buildTextureAtlas(
  texturesByStem: Record<string, string>
): Promise<TextureAtlasData> {
  const tileSize = 16;
  const stems = new Set<string>();
  const allBlocks = getAllBlocks();
  for (const b of allBlocks) {
    if (b.textures.all) stems.add(b.textures.all);
    if (b.textures.top) stems.add(b.textures.top);
    if (b.textures.bottom) stems.add(b.textures.bottom);
    if (b.textures.side) stems.add(b.textures.side);
  }
  for (const k of Object.keys(texturesByStem)) {
    stems.add(k);
  }

  const stemList = Array.from(stems);
  const cols = Math.max(1, Math.ceil(Math.sqrt(stemList.length)));
  const rows = Math.max(1, Math.ceil(stemList.length / cols));

  const canvas = document.createElement("canvas");
  canvas.width = cols * tileSize;
  canvas.height = rows * tileSize;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const stemColor = new Map<string, string>();
  for (const b of allBlocks) {
    if (b.textures.all) stemColor.set(b.textures.all, b.color);
    if (b.textures.top) stemColor.set(b.textures.top, b.color);
    if (b.textures.bottom) stemColor.set(b.textures.bottom, b.color);
    if (b.textures.side) stemColor.set(b.textures.side, b.color);
  }

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const uvMap = new Map<string, AtlasUV>();
  let loadedCount = 0;

  const epsU = 0.02 / canvas.width;
  const epsV = 0.02 / canvas.height;

  await Promise.all(
    stemList.map(async (stem, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const px = col * tileSize;
      const py = row * tileSize;

      const dataUrl = texturesByStem[stem];
      let drawn = false;
      if (dataUrl) {
        const img = await loadImage(dataUrl);
        if (img) {
          const frameSize = Math.min(img.width, img.height);
          ctx.drawImage(img, 0, 0, frameSize, frameSize, px, py, tileSize, tileSize);
          if (stem === "grass_block_top" || stem === "oak_leaves") {
            ctx.globalCompositeOperation = "multiply";
            ctx.fillStyle = stem === "grass_block_top" ? "#7cbd48" : "#64a438";
            ctx.fillRect(px, py, tileSize, tileSize);
            ctx.globalCompositeOperation = "source-over";
          }
          loadedCount++;
          drawn = true;
        }
      }

      if (!drawn) {
        ctx.fillStyle = stemColor.get(stem) ?? "#64748b";
        ctx.fillRect(px, py, tileSize, tileSize);
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);
      }

      const u0 = px / canvas.width + epsU;
      const u1 = (px + tileSize) / canvas.width - epsU;
      const v1 = 1 - py / canvas.height - epsV;
      const v0 = 1 - (py + tileSize) / canvas.height + epsV;
      uvMap.set(stem, { u0, v0, u1, v1 });
    })
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return {
    texture,
    uvMap,
    hasLoadedPack: loadedCount > 0,
  };
}

interface FaceSpec {
  dir: [number, number, number];
  kind: "top" | "bottom" | "side";
  axis: "x" | "y" | "z";
  shade: number;
  corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number]
  ];
}

const FACES: FaceSpec[] = [
  {
    dir: [0, 1, 0],
    kind: "top",
    axis: "y",
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    kind: "bottom",
    axis: "y",
    shade: 0.62,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: [1, 0, 0],
    kind: "side",
    axis: "x",
    shade: 0.8,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    dir: [-1, 0, 0],
    kind: "side",
    axis: "x",
    shade: 0.78,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, 0, 1],
    kind: "side",
    axis: "z",
    shade: 0.9,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    dir: [0, 0, -1],
    kind: "side",
    axis: "z",
    shade: 0.86,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

interface GeometryBucket {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBucket(): GeometryBucket {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function finalizeBucket(bucket: GeometryBucket): THREE.BufferGeometry | null {
  if (bucket.indices.length === 0) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(bucket.positions, 3));
  geom.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.normals, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uvs, 2));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(bucket.colors, 3));
  geom.setIndex(bucket.indices);
  geom.computeBoundingSphere();
  return geom;
}

/** Local sub-box within [0..1]^3 for stairs & slabs */
interface SubBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

function hasConnectableNeighbor(
  world: CompositeWorld,
  nx: number,
  ny: number,
  nz: number,
  matchShape: "wall" | "fence" | "pane"
): boolean {
  const nb = world.voxels.get(coordKey(nx, ny, nz));
  if (!nb) return false;
  const nd = getBlockDef(nb.blockId);
  if (nd.shape === matchShape) return true;
  // Connect to any full solid block
  return !nd.shape || nd.shape === "cube" || nd.shape === "pillar";
}

function getSubBoxesForBlock(
  def: BlockDef,
  properties: Record<string, string>,
  world: CompositeWorld,
  x: number,
  y: number,
  z: number
): SubBox[] | null {
  if (def.shape === "slab") {
    const t = properties.type ?? "bottom";
    if (t === "double") return null;
    if (t === "top") {
      return [{ x0: 0, y0: 0.5, z0: 0, x1: 1, y1: 1, z1: 1 }];
    }
    return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.5, z1: 1 }];
  }

  if (def.shape === "stairs") {
    const facing = properties.facing ?? "north";
    const half = properties.half ?? "bottom";
    const baseBox: SubBox =
      half === "top"
        ? { x0: 0, y0: 0.5, z0: 0, x1: 1, y1: 1, z1: 1 }
        : { x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.5, z1: 1 };

    const sy0 = half === "top" ? 0 : 0.5;
    const sy1 = half === "top" ? 0.5 : 1;
    let stepBox: SubBox;
    switch (facing) {
      case "south":
        stepBox = { x0: 0, y0: sy0, z0: 0.5, x1: 1, y1: sy1, z1: 1 };
        break;
      case "east":
        stepBox = { x0: 0.5, y0: sy0, z0: 0, x1: 1, y1: sy1, z1: 1 };
        break;
      case "west":
        stepBox = { x0: 0, y0: sy0, z0: 0, x1: 0.5, y1: sy1, z1: 1 };
        break;
      case "north":
      default:
        stepBox = { x0: 0, y0: sy0, z0: 0, x1: 1, y1: sy1, z1: 0.5 };
        break;
    }
    return [baseBox, stepBox];
  }

  if (def.shape === "lantern") {
    const hanging = properties.hanging === "true";
    const dy = hanging ? 0.125 : 0;
    const boxes: SubBox[] = [
      // Lantern body
      { x0: 0.3125, y0: dy, z0: 0.3125, x1: 0.6875, y1: dy + 0.4375, z1: 0.6875 },
      // Lantern top cap
      { x0: 0.375, y0: dy + 0.4375, z0: 0.375, x1: 0.625, y1: dy + 0.5625, z1: 0.625 },
    ];
    if (hanging) {
      // Hanging chain segment
      boxes.push({
        x0: 0.45,
        y0: dy + 0.5625,
        z0: 0.45,
        x1: 0.55,
        y1: 1.0,
        z1: 0.55,
      });
    }
    return boxes;
  }

  if (def.shape === "torch") {
    return [{ x0: 0.4375, y0: 0, z0: 0.4375, x1: 0.5625, y1: 0.625, z1: 0.5625 }];
  }

  if (def.shape === "rod") {
    const axis = properties.axis;
    if (axis === "x") {
      return [{ x0: 0, y0: 0.42, z0: 0.42, x1: 1, y1: 0.58, z1: 0.58 }];
    }
    if (axis === "z") {
      return [{ x0: 0.42, y0: 0.42, z0: 0, x1: 0.58, y1: 0.58, z1: 1 }];
    }
    return [{ x0: 0.42, y0: 0, z0: 0.42, x1: 0.58, y1: 1, z1: 0.58 }];
  }

  if (def.shape === "carpet" || def.shape === "rail") {
    return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.0625, z1: 1 }];
  }

  if (def.shape === "pressure_plate") {
    return [{ x0: 0.0625, y0: 0, z0: 0.0625, x1: 0.9375, y1: 0.0625, z1: 0.9375 }];
  }

  if (def.shape === "button") {
    return [{ x0: 0.3125, y0: 0, z0: 0.375, x1: 0.6875, y1: 0.125, z1: 0.625 }];
  }

  if (def.shape === "door") {
    const facing = properties.facing ?? "north";
    switch (facing) {
      case "south":
        return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 0.1875 }];
      case "east":
        return [{ x0: 0, y0: 0, z0: 0, x1: 0.1875, y1: 1, z1: 1 }];
      case "west":
        return [{ x0: 0.8125, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
      case "north":
      default:
        return [{ x0: 0, y0: 0, z0: 0.8125, x1: 1, y1: 1, z1: 1 }];
    }
  }

  if (def.shape === "fence_gate") {
    const facing = properties.facing ?? "north";
    const alongX = facing === "north" || facing === "south";
    if (alongX) {
      return [
        { x0: 0, y0: 0.3125, z0: 0.4375, x1: 0.125, y1: 1.0, z1: 0.5625 },
        { x0: 0.875, y0: 0.3125, z0: 0.4375, x1: 1.0, y1: 1.0, z1: 0.5625 },
        { x0: 0.125, y0: 0.375, z0: 0.4375, x1: 0.875, y1: 0.9375, z1: 0.5625 },
      ];
    }
    return [
      { x0: 0.4375, y0: 0.3125, z0: 0, x1: 0.5625, y1: 1.0, z1: 0.125 },
      { x0: 0.4375, y0: 0.3125, z0: 0.875, x1: 0.5625, y1: 1.0, z1: 1.0 },
      { x0: 0.4375, y0: 0.375, z0: 0.125, x1: 0.5625, y1: 0.9375, z1: 0.875 },
    ];
  }

  if (def.shape === "trapdoor") {
    const open = properties.open === "true";
    const half = properties.half ?? "bottom";
    const facing = properties.facing ?? "north";
    if (!open) {
      return half === "top"
        ? [{ x0: 0, y0: 0.8125, z0: 0, x1: 1, y1: 1, z1: 1 }]
        : [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 0.1875, z1: 1 }];
    }
    switch (facing) {
      case "south":
        return [{ x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 0.1875 }];
      case "east":
        return [{ x0: 0, y0: 0, z0: 0, x1: 0.1875, y1: 1, z1: 1 }];
      case "west":
        return [{ x0: 0.8125, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }];
      case "north":
      default:
        return [{ x0: 0, y0: 0, z0: 0.8125, x1: 1, y1: 1, z1: 1 }];
    }
  }

  if (def.shape === "wall") {
    const boxes: SubBox[] = [
      { x0: 0.25, y0: 0, z0: 0.25, x1: 0.75, y1: 1, z1: 0.75 },
    ];
    if (hasConnectableNeighbor(world, x, y, z - 1, "wall")) {
      boxes.push({ x0: 0.3125, y0: 0, z0: 0, x1: 0.6875, y1: 0.875, z1: 0.5 });
    }
    if (hasConnectableNeighbor(world, x, y, z + 1, "wall")) {
      boxes.push({ x0: 0.3125, y0: 0, z0: 0.5, x1: 0.6875, y1: 0.875, z1: 1 });
    }
    if (hasConnectableNeighbor(world, x - 1, y, z, "wall")) {
      boxes.push({ x0: 0, y0: 0, z0: 0.3125, x1: 0.5, y1: 0.875, z1: 0.6875 });
    }
    if (hasConnectableNeighbor(world, x + 1, y, z, "wall")) {
      boxes.push({ x0: 0.5, y0: 0, z0: 0.3125, x1: 1, y1: 0.875, z1: 0.6875 });
    }
    return boxes;
  }

  if (def.shape === "fence") {
    const boxes: SubBox[] = [
      { x0: 0.375, y0: 0, z0: 0.375, x1: 0.625, y1: 1, z1: 0.625 },
    ];
    const addRail = (x0: number, z0: number, x1: number, z1: number) => {
      boxes.push({ x0, y0: 0.375, z0, x1, y1: 0.5625, z1 });
      boxes.push({ x0, y0: 0.75, z0, x1, y1: 0.9375, z1 });
    };
    if (hasConnectableNeighbor(world, x, y, z - 1, "fence")) {
      addRail(0.4375, 0, 0.5625, 0.5);
    }
    if (hasConnectableNeighbor(world, x, y, z + 1, "fence")) {
      addRail(0.4375, 0.5, 0.5625, 1);
    }
    if (hasConnectableNeighbor(world, x - 1, y, z, "fence")) {
      addRail(0, 0.4375, 0.5, 0.5625);
    }
    if (hasConnectableNeighbor(world, x + 1, y, z, "fence")) {
      addRail(0.5, 0.4375, 1, 0.5625);
    }
    return boxes;
  }

  if (def.shape === "pane") {
    const boxes: SubBox[] = [
      { x0: 0.4375, y0: 0, z0: 0.4375, x1: 0.5625, y1: 1, z1: 0.5625 },
    ];
    if (hasConnectableNeighbor(world, x, y, z - 1, "pane")) {
      boxes.push({ x0: 0.4375, y0: 0, z0: 0, x1: 0.5625, y1: 1, z1: 0.5 });
    }
    if (hasConnectableNeighbor(world, x, y, z + 1, "pane")) {
      boxes.push({ x0: 0.4375, y0: 0, z0: 0.5, x1: 0.5625, y1: 1, z1: 1 });
    }
    if (hasConnectableNeighbor(world, x - 1, y, z, "pane")) {
      boxes.push({ x0: 0, y0: 0, z0: 0.4375, x1: 0.5, y1: 1, z1: 0.5625 });
    }
    if (hasConnectableNeighbor(world, x + 1, y, z, "pane")) {
      boxes.push({ x0: 0.5, y0: 0, z0: 0.4375, x1: 1, y1: 1, z1: 0.5625 });
    }
    return boxes;
  }

  return null;
}

function getTextureStemForFace(
  def: BlockDef,
  properties: Record<string, string>,
  face: FaceSpec
): string | undefined {
  if (def.shape === "pillar" && properties.axis) {
    // Log rings appear on the two faces perpendicular to the pillar's axis
    if (face.axis === properties.axis) {
      return def.textures.top ?? def.textures.all;
    }
    return def.textures.side ?? def.textures.all;
  }
  return face.kind === "top"
    ? def.textures.top ?? def.textures.all
    : face.kind === "bottom"
    ? def.textures.bottom ?? def.textures.all
    : def.textures.side ?? def.textures.all;
}

function emitBoxFace(
  bucket: GeometryBucket,
  edgePositions: number[],
  wx: number,
  wy: number,
  wz: number,
  box: SubBox,
  face: FaceSpec,
  uv: AtlasUV,
  color: THREE.Color,
  emitEdges: boolean
) {
  const baseVertex = bucket.positions.length / 3;
  const cr = color.r * face.shade;
  const cg = color.g * face.shade;
  const cb = color.b * face.shade;

  const quadUvs: [number, number][] = [
    [uv.u0, uv.v0],
    [uv.u1, uv.v0],
    [uv.u1, uv.v1],
    [uv.u0, uv.v1],
  ];

  const corners: [number, number, number][] = face.corners.map(([cx, cy, cz]) => [
    wx + (cx === 0 ? box.x0 : box.x1),
    wy + (cy === 0 ? box.y0 : box.y1),
    wz + (cz === 0 ? box.z0 : box.z1),
  ]);

  for (let i = 0; i < 4; i++) {
    const c = corners[i];
    bucket.positions.push(c[0], c[1], c[2]);
    bucket.normals.push(face.dir[0], face.dir[1], face.dir[2]);
    bucket.uvs.push(quadUvs[i][0], quadUvs[i][1]);
    bucket.colors.push(cr, cg, cb);
  }

  bucket.indices.push(
    baseVertex,
    baseVertex + 1,
    baseVertex + 2,
    baseVertex,
    baseVertex + 2,
    baseVertex + 3
  );

  if (emitEdges) {
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      edgePositions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
  }
}

export interface BuiltWorldGeometries {
  opaque: THREE.BufferGeometry | null;
  emissive: THREE.BufferGeometry | null;
  transparent: THREE.BufferGeometry | null;
  ghost: THREE.BufferGeometry | null;
  wireframeEdges: THREE.BufferGeometry | null;
}

export function isEmissiveBlock(blockId: string): boolean {
  const stem = blockId.replace("minecraft:", "");
  return (
    stem === "glowstone" ||
    stem === "sea_lantern" ||
    stem === "lantern" ||
    stem === "soul_lantern" ||
    stem === "end_rod" ||
    stem === "shroomlight" ||
    stem === "jack_o_lantern" ||
    stem === "redstone_lamp" ||
    stem === "beacon" ||
    stem === "magma_block" ||
    stem.includes("froglight") ||
    stem.includes("torch") ||
    stem.includes("campfire")
  );
}

const FULL_BOX: SubBox = { x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 };

export function buildWorldGeometries(
  world: CompositeWorld,
  atlas: TextureAtlasData | null,
  renderStyle: RenderStyle
): BuiltWorldGeometries {
  const opaqueBucket = createBucket();
  const emissiveBucket = createBucket();
  const transparentBucket = createBucket();
  const ghostBucket = createBucket();
  const edgePositions: number[] = [];

  const tmpColor = new THREE.Color();

  for (const [k, voxel] of world.voxels.entries()) {
    const [x, y, z] = parseCoordKey(k);
    const parsed = parseBlockState(voxel.blockId);
    const def = getBlockDef(parsed.blockId);
    const subBoxes = getSubBoxesForBlock(def, parsed.properties, world, x, y, z);

    // Non-cube solid architectural shapes render in the opaque bucket; glass & glass panes render translucent;
    // light-emitting blocks go into emissiveBucket for Day/Sunset/Night glowing shaders.
    const isTranslucentGlass =
      Boolean(def.isTransparent) &&
      (def.id.includes("glass") || def.id.includes("water") || def.id.includes("leaves"));
    const isEmissive = isEmissiveBlock(def.id);
    const bucket = voxel.ghostXRay
      ? ghostBucket
      : isEmissive
      ? emissiveBucket
      : isTranslucentGlass
      ? transparentBucket
      : opaqueBucket;

    const useTexture =
      renderStyle === "textured" && atlas !== null && atlas.hasLoadedPack;

    if (renderStyle === "blueprint") {
      tmpColor.set("#0f2c59");
    } else if (renderStyle === "clay") {
      tmpColor.set(def.color);
      tmpColor.lerp(new THREE.Color("#cbd5e1"), 0.25);
    } else if (useTexture) {
      tmpColor.set("#ffffff");
    } else {
      tmpColor.set(def.color);
    }

    const emitEdges = renderStyle === "blueprint" || voxel.ghostXRay;

    // Cross-shaped plants, flowers, saplings, ferns: two intersecting diagonal quads
    if (def.shape === "cross") {
      const stem = def.textures.all ?? def.textures.side ?? def.textures.top;
      const uv =
        stem && atlas?.uvMap.get(stem)
          ? atlas.uvMap.get(stem)!
          : { u0: 0, v0: 0, u1: 1, v1: 1 };
      const diagQuads: [number, number, number][][] = [
        [
          [x + 0.15, y, z + 0.15],
          [x + 0.85, y, z + 0.85],
          [x + 0.85, y + 0.9, z + 0.85],
          [x + 0.15, y + 0.9, z + 0.15],
        ],
        [
          [x + 0.85, y, z + 0.15],
          [x + 0.15, y, z + 0.85],
          [x + 0.15, y + 0.9, z + 0.85],
          [x + 0.85, y + 0.9, z + 0.15],
        ],
      ];
      const targetBucket = voxel.ghostXRay ? ghostBucket : transparentBucket;
      for (const quad of diagQuads) {
        const bv = targetBucket.positions.length / 3;
        const quvs: [number, number][] = [
          [uv.u0, uv.v0],
          [uv.u1, uv.v0],
          [uv.u1, uv.v1],
          [uv.u0, uv.v1],
        ];
        for (let i = 0; i < 4; i++) {
          targetBucket.positions.push(quad[i][0], quad[i][1], quad[i][2]);
          targetBucket.normals.push(0, 1, 0);
          targetBucket.uvs.push(quvs[i][0], quvs[i][1]);
          targetBucket.colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
        targetBucket.indices.push(bv, bv + 1, bv + 2, bv, bv + 2, bv + 3);
      }
      continue;
    }

    if (subBoxes) {
      // Stairs & Slabs: emit solid sub-boxes (all 6 faces per sub-box for crisp silhouette)
      for (const box of subBoxes) {
        for (const face of FACES) {
          const stem = getTextureStemForFace(def, parsed.properties, face);
          const uv =
            stem && atlas?.uvMap.get(stem)
              ? atlas.uvMap.get(stem)!
              : { u0: 0, v0: 0, u1: 1, v1: 1 };
          emitBoxFace(
            bucket,
            edgePositions,
            x,
            y,
            z,
            box,
            face,
            uv,
            tmpColor,
            emitEdges
          );
        }
      }
      continue;
    }

    // Standard full cubes: fast 6-neighbor face culling
    for (const face of FACES) {
      const nx = x + face.dir[0];
      const ny = y + face.dir[1];
      const nz = z + face.dir[2];
      const neighbor = world.voxels.get(coordKey(nx, ny, nz));

      if (neighbor) {
        const neighborDef = getBlockDef(neighbor.blockId);
        const neighborIsFullOpaque =
          !neighborDef.isTransparent &&
          (!neighborDef.shape ||
            neighborDef.shape === "cube" ||
            neighborDef.shape === "pillar");
        if (!voxel.ghostXRay && !neighbor.ghostXRay) {
          if (neighborIsFullOpaque) continue;
          if (isTranslucentGlass && neighbor.blockId === voxel.blockId) continue;
        } else if (
          voxel.ghostXRay &&
          neighbor.ghostXRay &&
          neighbor.blockId === voxel.blockId
        ) {
          continue;
        }
      }

      const stem = getTextureStemForFace(def, parsed.properties, face);
      const uv =
        stem && atlas?.uvMap.get(stem)
          ? atlas.uvMap.get(stem)!
          : { u0: 0, v0: 0, u1: 1, v1: 1 };

      emitBoxFace(
        bucket,
        edgePositions,
        x,
        y,
        z,
        FULL_BOX,
        face,
        uv,
        tmpColor,
        emitEdges
      );
    }
  }

  let wireframeEdges: THREE.BufferGeometry | null = null;
  if (edgePositions.length > 0) {
    wireframeEdges = new THREE.BufferGeometry();
    wireframeEdges.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(edgePositions, 3)
    );
  }

  return {
    opaque: finalizeBucket(opaqueBucket),
    emissive: finalizeBucket(emissiveBucket),
    transparent: finalizeBucket(transparentBucket),
    ghost: finalizeBucket(ghostBucket),
    wireframeEdges,
  };
}
