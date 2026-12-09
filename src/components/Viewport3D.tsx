import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  ChevronDown,
  CopyPlus,
  Dices,
  Eraser,
  FlipHorizontal2,
  Layers2,
  MousePointer2,
  MoreHorizontal,
  PlusSquare,
  RotateCw,
  Ruler,
  Scan,
  SlidersHorizontal,
  SquareDashedMousePointer,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { parseBlockState } from "../core/blockStates";
import { DatumAxis, DatumPlane, Vec3i } from "../core/datum";
import { TextureAtlasData, buildWorldGeometries } from "../core/mesher";
import { instantiatePrefab, transformVoxelList } from "../core/prefabs";
import { registerViewport3DCapture } from "../core/viewportCapture";
import { CompositeWorld, coordKey, parseCoordKey } from "../core/voxelEngine";
import {
  LightingPreset,
  Viewport3DMode,
  useEditorStore,
} from "../store/editorStore";

interface Viewport3DProps {
  composite: CompositeWorld;
  atlas: TextureAtlasData | null;
}

interface RayHitInfo {
  hitVoxel: [number, number, number] | null; // null if hit blank datum plane
  placeVoxel: [number, number, number];
  normal: [number, number, number];
  axis: DatumAxis;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({ composite, atlas }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const datums = useEditorStore((s) => s.datums);
  const activeDatumId = useEditorStore((s) => s.activeDatumId);
  const renderStyle = useEditorStore((s) => s.renderStyle);
  const lightingPreset = useEditorStore((s) => s.lightingPreset);
  const setLightingPreset = useEditorStore((s) => s.setLightingPreset);
  const activeTool = useEditorStore((s) => s.activeTool);
  const viewport3DMode = useEditorStore((s) => s.viewport3DMode);
  const setViewport3DMode = useEditorStore((s) => s.setViewport3DMode);
  const sliceClip = useEditorStore((s) => s.sliceClip);
  const setSliceClip = useEditorStore((s) => s.setSliceClip);
  const measurePointA = useEditorStore((s) => s.measurePointA);
  const measurePointB = useEditorStore((s) => s.measurePointB);
  const pickMeasurePoint = useEditorStore((s) => s.pickMeasurePoint);
  const clearMeasure = useEditorStore((s) => s.clearMeasure);
  const selectionBox = useEditorStore((s) => s.selectionBox);
  const selectionKeys = useEditorStore((s) => s.selectionKeys);
  const wandMatchMode = useEditorStore((s) => s.wandMatchMode);
  const setWandMatchMode = useEditorStore((s) => s.setWandMatchMode);
  const symmetry3D = useEditorStore((s) => s.symmetry3D);
  const updateSymmetry3D = useEditorStore((s) => s.updateSymmetry3D);
  const healthHighlightCoords = useEditorStore((s) => s.healthHighlightCoords);
  const cameraFocusTarget = useEditorStore((s) => s.cameraFocusTarget);
  const clipboard = useEditorStore((s) => s.clipboard);
  const clipboardRotation = useEditorStore((s) => s.clipboardRotation);
  const clipboardMirrorX = useEditorStore((s) => s.clipboardMirrorX);
  const clipboardMirrorZ = useEditorStore((s) => s.clipboardMirrorZ);
  const prefabs = useEditorStore((s) => s.prefabs);
  const selectedPrefabId = useEditorStore((s) => s.selectedPrefabId);
  const prefabRotation = useEditorStore((s) => s.prefabRotation);

  const activeDatum = useMemo<DatumPlane>(
    () => datums.find((d) => d.id === activeDatumId) ?? datums[0],
    [datums, activeDatumId]
  );

  // Filter composite voxels when SolidWorks 3D Section View (X/Y/Z) is active
  const visibleWorld = useMemo<CompositeWorld>(() => {
    if (!sliceClip.enabled) return composite;
    const filtered = new Map(composite.voxels);
    const axis = sliceClip.axis ?? "Y";
    const cutoff = axis === "Y" ? sliceClip.offset ?? sliceClip.maxY : sliceClip.offset;
    for (const k of composite.voxels.keys()) {
      const [x, y, z] = parseCoordKey(k);
      const val = axis === "X" ? x : axis === "Z" ? z : y;
      const hide = sliceClip.invert ? val < cutoff : val > cutoff;
      if (hide) {
        filtered.delete(k);
      }
    }
    return {
      ...composite,
      voxels: filtered,
      totalBlocks: filtered.size,
    };
  }, [composite, sliceClip]);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boundsRef = useRef<CompositeWorld["bounds"]>(null);
  boundsRef.current = composite.bounds;
  const voxelGroupRef = useRef<THREE.Group | null>(null);
  const datumGroupRef = useRef<THREE.Group | null>(null);
  const selectionGroupRef = useRef<THREE.Group | null>(null);
  const gizmoGroupRef = useRef<THREE.Group | null>(null);
  const symmetryGroupRef = useRef<THREE.Group | null>(null);
  const healthHighlightGroupRef = useRef<THREE.Group | null>(null);
  const measureGroupRef = useRef<THREE.Group | null>(null);
  const cornerAMarkerRef = useRef<THREE.Mesh | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const nightGlowLightRef = useRef<THREE.PointLight | null>(null);
  const highlightBoxRef = useRef<THREE.Mesh | null>(null);
  const dragBoxRef = useRef<THREE.Mesh | null>(null);
  const faceIndicatorRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragBoxStartRef = useRef<[number, number, number] | null>(null);
  const dragBoxEndRef = useRef<[number, number, number] | null>(null);
  const is3DBoxDraggingRef = useRef(false);
  const [selectCornerA, setSelectCornerA] = useState<[number, number, number] | null>(null);
  const [showTuneDrawer, setShowTuneDrawer] = useState(false);
  const [topPopover, setTopPopover] = useState<null | "symmetry" | "view">(null);
  const [selPopover, setSelPopover] = useState<null | "transform" | "more">(null);

  const gizmoDragRef = useRef<{
    kind: "move" | "resize";
    axis: "x" | "y" | "z";
    resizeFace?: "minX" | "maxX" | "minY" | "maxY" | "minZ" | "maxZ";
    plane: THREE.Plane;
    startOrigin: THREE.Vector3;
    startVal: number;
    lastDelta: number;
    cloneMode: boolean;
  } | null>(null);

  const [hoverInfo, setHoverInfo] = useState<string | null>(null);

  const isStampOrPasteTool = activeTool === "paste" || activeTool === "prefab";
  const isSplitEditMouse =
    viewport3DMode === "build" ||
    viewport3DMode === "box_fill" ||
    viewport3DMode === "box_erase" ||
    viewport3DMode === "select_box" ||
    viewport3DMode === "select_part" ||
    viewport3DMode === "select_plane" ||
    viewport3DMode === "measure" ||
    isStampOrPasteTool;

  // 1. Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#091120");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      1000
    );
    camera.position.set(18, 16, 20);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 3, 0);
    controlsRef.current = controls;

    const ambient = new THREE.AmbientLight(0xffffff, 0.82);
    scene.add(ambient);
    ambientLightRef.current = ambient;

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.55);
    dirLight.position.set(24, 42, 18);
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const nightGlow = new THREE.PointLight(0xffb85c, 0, 120, 1.2);
    nightGlow.position.set(0, 14, 10);
    scene.add(nightGlow);
    nightGlowLightRef.current = nightGlow;

    const groundGrid = new THREE.GridHelper(64, 64, 0x1e3a5f, 0x13223b);
    groundGrid.position.set(0, -0.01, 0);
    scene.add(groundGrid);

    const axesHelper = new THREE.AxesHelper(6);
    scene.add(axesHelper);

    const voxelGroup = new THREE.Group();
    scene.add(voxelGroup);
    voxelGroupRef.current = voxelGroup;

    const datumGroup = new THREE.Group();
    scene.add(datumGroup);
    datumGroupRef.current = datumGroup;

    const selectionGroup = new THREE.Group();
    scene.add(selectionGroup);
    selectionGroupRef.current = selectionGroup;

    const gizmoGroup = new THREE.Group();
    scene.add(gizmoGroup);
    gizmoGroupRef.current = gizmoGroup;

    const symmetryGroup = new THREE.Group();
    scene.add(symmetryGroup);
    symmetryGroupRef.current = symmetryGroup;

    const healthHighlightGroup = new THREE.Group();
    scene.add(healthHighlightGroup);
    healthHighlightGroupRef.current = healthHighlightGroup;

    const measureGroup = new THREE.Group();
    scene.add(measureGroup);
    measureGroupRef.current = measureGroup;

    // Corner-A anchor marker for 2-click cross-camera 3D box select
    const cornerAGeom = new THREE.BoxGeometry(1.12, 1.12, 1.12);
    const cornerAMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const cornerAMesh = new THREE.Mesh(cornerAGeom, cornerAMat);
    cornerAMesh.visible = false;
    cornerAMesh.renderOrder = 998;
    scene.add(cornerAMesh);
    cornerAMarkerRef.current = cornerAMesh;

    // Single voxel hover box (red for erase, cyan for place)
    const hlGeom = new THREE.BoxGeometry(1.03, 1.03, 1.03);
    const hlMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthTest: true,
    });
    const hlMesh = new THREE.Mesh(hlGeom, hlMat);
    hlMesh.visible = false;
    scene.add(hlMesh);
    highlightBoxRef.current = hlMesh;

    // Dynamic 3D Box preview mesh (for 3D Box Fill / Box Erase / Paste / Prefab footprint)
    const dragGeom = new THREE.BoxGeometry(1, 1, 1);
    const dragMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const dragMesh = new THREE.Mesh(dragGeom, dragMat);
    dragMesh.visible = false;
    scene.add(dragMesh);
    dragBoxRef.current = dragMesh;

    // Face indicator for SolidWorks Pick-Face -> Datum
    const faceGeom = new THREE.PlaneGeometry(1.06, 1.06);
    const faceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const faceMesh = new THREE.Mesh(faceGeom, faceMat);
    faceMesh.visible = false;
    scene.add(faceMesh);
    faceIndicatorRef.current = faceMesh;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Register synchronous 3D PNG screenshot capture for AI MCP visual verification
    registerViewport3DCapture((preset) => {
      const r = rendererRef.current;
      const sc = sceneRef.current;
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!r || !sc || !cam || !ctrl) return null;

      const savedPos = cam.position.clone();
      const savedTarget = ctrl.target.clone();
      const b = boundsRef.current;

      if (preset !== "current") {
        const cx = b ? (b.minX + b.maxX + 1) / 2 : 0;
        const cy = b ? (b.minY + b.maxY + 1) / 2 : 2;
        const cz = b ? (b.minZ + b.maxZ + 1) / 2 : 0;
        const dist = b
          ? Math.max(14, Math.max(b.sizeX, b.sizeY, b.sizeZ) * 2.05)
          : 22;

        ctrl.target.set(cx, cy, cz);
        if (preset === "iso") {
          cam.position.set(cx + dist * 0.72, cy + dist * 0.65, cz + dist * 0.78);
        } else if (preset === "top") {
          cam.position.set(cx, cy + dist * 1.25, cz + 0.01);
        } else if (preset === "front") {
          cam.position.set(cx, cy + 1.5, cz + dist * 1.2);
        } else if (preset === "right") {
          cam.position.set(cx + dist * 1.2, cy + 1.5, cz);
        }
        cam.lookAt(cx, cy, cz);
        cam.updateMatrixWorld();
      }

      r.render(sc, cam);
      const dataUrl = r.domElement.toDataURL("image/png");

      // Restore user camera immediately
      cam.position.copy(savedPos);
      ctrl.target.copy(savedTarget);
      ctrl.update();
      r.render(sc, cam);

      const comma = dataUrl.indexOf(",");
      return comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl;
    });

    return () => {
      registerViewport3DCapture(null);
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
      hlGeom.dispose();
      hlMat.dispose();
      dragGeom.dispose();
      dragMat.dispose();
      faceGeom.dispose();
      faceMat.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Auto-split mouse bindings between Orbit mode vs 3D Edit modes
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (isSplitEditMouse) {
      // Edit mode: Left = edit/drag, Right = rotate, Middle = pan
      controls.mouseButtons = {
        LEFT: null as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.ROTATE,
      };
    } else {
      // Orbit mode: Left = rotate, Right = pan, Middle = zoom
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
    }
  }, [isSplitEditMouse]);

  // 3. Scene background & Day / Sunset / Night Lighting update
  useEffect(() => {
    const scene = sceneRef.current;
    const ambient = ambientLightRef.current;
    const dir = dirLightRef.current;
    const nightGlow = nightGlowLightRef.current;
    if (!scene || !ambient || !dir || !nightGlow) return;

    if (renderStyle === "blueprint") {
      scene.background = new THREE.Color("#071a36");
      ambient.color.set("#ffffff");
      ambient.intensity = 0.85;
      dir.color.set("#ffffff");
      dir.intensity = 0.45;
      nightGlow.intensity = 0;
      return;
    }

    const b = composite.bounds;
    if (b) {
      nightGlow.position.set(
        (b.minX + b.maxX) / 2,
        b.minY + Math.max(8, b.sizeY * 0.65),
        b.maxZ + Math.max(8, b.sizeZ * 0.35)
      );
      nightGlow.distance = Math.max(80, Math.max(b.sizeX, b.sizeY, b.sizeZ) * 2.5);
    }

    if (lightingPreset === "sunset") {
      scene.background = new THREE.Color("#21162a");
      ambient.color.set("#d8a7c8");
      ambient.intensity = 0.52;
      dir.color.set("#ff9f5a");
      dir.intensity = 0.85;
      dir.position.set(-40, 18, 28);
      nightGlow.intensity = 0.45;
    } else if (lightingPreset === "night") {
      scene.background = new THREE.Color("#050914");
      ambient.color.set("#4a6696");
      ambient.intensity = 0.28;
      dir.color.set("#7ca4e8");
      dir.intensity = 0.24;
      dir.position.set(16, 38, -22);
      nightGlow.intensity = 0.72;
    } else {
      scene.background = new THREE.Color("#0f1b2e");
      ambient.color.set("#ffffff");
      ambient.intensity = 0.84;
      dir.color.set("#fffdf5");
      dir.intensity = 0.58;
      dir.position.set(24, 42, 18);
      nightGlow.intensity = 0;
    }
  }, [renderStyle, lightingPreset, composite.bounds]);

  // 4. Rebuild culled voxel meshes (with dedicated self-illuminated emissive bucket for glowstone/lanterns!)
  useEffect(() => {
    const group = voxelGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const obj = group.children.pop()!;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    }

    const built = buildWorldGeometries(visibleWorld, atlas, renderStyle);
    const useTex =
      renderStyle === "textured" && atlas !== null && atlas.hasLoadedPack;

    if (built.opaque) {
      const mat = new THREE.MeshLambertMaterial({
        vertexColors: true,
        map: useTex ? atlas.texture : null,
      });
      group.add(new THREE.Mesh(built.opaque, mat));
    }

    if (built.emissive) {
      // Unlit self-illuminating material so glowstone / lanterns / sea_lanterns glow vividly in Night & Sunset modes!
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        map: useTex ? atlas.texture : null,
        color:
          lightingPreset === "night"
            ? new THREE.Color("#fff4d6")
            : lightingPreset === "sunset"
            ? new THREE.Color("#fffaea")
            : new THREE.Color("#ffffff"),
      });
      group.add(new THREE.Mesh(built.emissive, mat));
    }

    if (built.transparent) {
      const mat = new THREE.MeshLambertMaterial({
        vertexColors: true,
        map: useTex ? atlas.texture : null,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(built.transparent, mat));
    }

    if (built.ghost) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      group.add(new THREE.Mesh(built.ghost, mat));
    }

    if (built.wireframeEdges) {
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: renderStyle === "blueprint" ? 0.78 : 0.45,
      });
      group.add(new THREE.LineSegments(built.wireframeEdges, lineMat));
    }
  }, [visibleWorld, atlas, renderStyle, lightingPreset]);

  // 5. Render SolidWorks-style glowing Datum Planes
  useEffect(() => {
    const group = datumGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const obj = group.children.pop()!;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    }

    const planeSize = 32;
    for (const d of datums) {
      if (!d.visible && d.id !== activeDatumId) continue;
      const isActive = d.id === activeDatumId;
      const color = new THREE.Color(d.color);

      const geom = new THREE.PlaneGeometry(planeSize, planeSize);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isActive ? 0.11 : 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geom, mat);

      const borderGeom = new THREE.EdgesGeometry(geom);
      const borderMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: isActive ? 0.85 : 0.35,
      });
      const border = new THREE.LineSegments(borderGeom, borderMat);

      if (d.axis === "Y") {
        mesh.rotation.x = -Math.PI / 2;
        border.rotation.x = -Math.PI / 2;
        mesh.position.set(0, d.offset + 0.01, 0);
        border.position.set(0, d.offset + 0.01, 0);
      } else if (d.axis === "Z") {
        mesh.position.set(0, 8, d.offset + 0.01);
        border.position.set(0, 8, d.offset + 0.01);
      } else {
        mesh.rotation.y = Math.PI / 2;
        border.rotation.y = Math.PI / 2;
        mesh.position.set(d.offset + 0.01, 8, 0);
        border.position.set(d.offset + 0.01, 8, 0);
      }

      group.add(mesh);
      group.add(border);
    }

    // SolidWorks 3D Section Cut Plane visualization
    if (sliceClip.enabled && sliceClip.showPlane) {
      const ax = sliceClip.axis ?? "Y";
      const off = ax === "Y" ? sliceClip.offset ?? sliceClip.maxY : sliceClip.offset;
      const planePos = off + (sliceClip.invert ? 0 : 1);
      const secGeom = new THREE.PlaneGeometry(42, 42);
      const secMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const secMesh = new THREE.Mesh(secGeom, secMat);
      const secEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(secGeom),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 })
      );
      if (ax === "Y") {
        secMesh.rotation.x = -Math.PI / 2;
        secEdge.rotation.x = -Math.PI / 2;
        secMesh.position.set(0, planePos, 0);
        secEdge.position.set(0, planePos, 0);
      } else if (ax === "Z") {
        secMesh.position.set(0, 12, planePos);
        secEdge.position.set(0, 12, planePos);
      } else {
        secMesh.rotation.y = Math.PI / 2;
        secEdge.rotation.y = Math.PI / 2;
        secMesh.position.set(planePos, 12, 0);
        secEdge.position.set(planePos, 12, 0);
      }
      group.add(secMesh);
      group.add(secEdge);
    }
  }, [datums, activeDatumId, sliceClip]);

  // 5b. Render 3D Measure Ruler endpoints & delta helper lines
  useEffect(() => {
    const group = measureGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const obj = group.children.pop()!;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }

    const addSphere = (pt: [number, number, number], hex: number) => {
      const g = new THREE.SphereGeometry(0.32, 16, 16);
      const m = new THREE.MeshBasicMaterial({ color: hex, depthTest: false });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(pt[0] + 0.5, pt[1] + 0.5, pt[2] + 0.5);
      mesh.renderOrder = 999;
      group.add(mesh);
    };

    if (measurePointA) addSphere(measurePointA, 0x34d399);
    if (measurePointB) addSphere(measurePointB, 0xfbbf24);

    if (measurePointA && measurePointB) {
      const pA = new THREE.Vector3(measurePointA[0] + 0.5, measurePointA[1] + 0.5, measurePointA[2] + 0.5);
      const pB = new THREE.Vector3(measurePointB[0] + 0.5, measurePointB[1] + 0.5, measurePointB[2] + 0.5);
      const lineGeom = new THREE.BufferGeometry().setFromPoints([pA, pB]);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x34d399, depthTest: false });
      const mainLine = new THREE.Line(lineGeom, lineMat);
      mainLine.renderOrder = 999;
      group.add(mainLine);

      // Axis-aligned delta helper path A -> (Bx,Ay,Az) -> (Bx,Ay,Bz) -> B
      const pX = new THREE.Vector3(pB.x, pA.y, pA.z);
      const pXZ = new THREE.Vector3(pB.x, pA.y, pB.z);
      const helperGeom = new THREE.BufferGeometry().setFromPoints([pA, pX, pXZ, pB]);
      const helperMat = new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.4,
        gapSize: 0.25,
        depthTest: false,
      });
      const helperLine = new THREE.Line(helperGeom, helperMat);
      helperLine.computeLineDistances();
      helperLine.renderOrder = 998;
      group.add(helperLine);
    }
  }, [measurePointA, measurePointB]);

  // 6. Render 3D Golden Selection Bounding Box + Interactive RGB 3-Axis Translation Gizmo!
  useEffect(() => {
    const group = selectionGroupRef.current;
    const gizmo = gizmoGroupRef.current;
    if (!group || !gizmo) return;

    const clearThreeGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const obj = g.children.pop()!;
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    };

    clearThreeGroup(group);
    clearThreeGroup(gizmo);
    if (!selectionBox) return;

    const sx = selectionBox.maxX - selectionBox.minX + 1;
    const sy = selectionBox.maxY - selectionBox.minY + 1;
    const sz = selectionBox.maxZ - selectionBox.minZ + 1;
    const cx = selectionBox.minX + sx / 2;
    const cy = selectionBox.minY + sy / 2;
    const cz = selectionBox.minZ + sz / 2;

    const geom = new THREE.BoxGeometry(sx + 0.05, sy + 0.05, sz + 0.05);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, fillMat);
    mesh.position.set(cx, cy, cz);

    const edgesGeom = new THREE.EdgesGeometry(geom);
    const edgesMat = new THREE.LineBasicMaterial({ color: 0xfacc15 });
    const wire = new THREE.LineSegments(edgesGeom, edgesMat);
    wire.position.set(cx, cy, cz);

    group.add(mesh);
    group.add(wire);

    // Build interactive 3-Axis RGB Translation Gizmo centered above/at the selection box
    const arrowLen = Math.max(3.5, Math.min(12, Math.max(sx, sy, sz) * 0.55));
    const shaftRadius = Math.max(0.12, arrowLen * 0.032);
    const coneRadius = shaftRadius * 2.6;
    const coneLen = Math.max(0.75, arrowLen * 0.22);

    const axes: { axis: "x" | "y" | "z"; color: number; dir: THREE.Vector3 }[] = [
      { axis: "x", color: 0xef4444, dir: new THREE.Vector3(1, 0, 0) },
      { axis: "y", color: 0x22c55e, dir: new THREE.Vector3(0, 1, 0) },
      { axis: "z", color: 0x3b82f6, dir: new THREE.Vector3(0, 0, 1) },
    ];

    const gizmoOrigin = new THREE.Vector3(cx, selectionBox.maxY + 1.15, cz);
    for (const ax of axes) {
      const mat = new THREE.MeshBasicMaterial({
        color: ax.color,
        depthTest: false,
        transparent: true,
        opacity: 0.92,
      });

      const shaftGeom = new THREE.CylinderGeometry(shaftRadius, shaftRadius, arrowLen, 10);
      const shaft = new THREE.Mesh(shaftGeom, mat);
      const coneGeom = new THREE.ConeGeometry(coneRadius, coneLen, 12);
      const cone = new THREE.Mesh(coneGeom, mat.clone());

      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax.dir);
      shaft.quaternion.copy(quat);
      cone.quaternion.copy(quat);

      shaft.position.copy(gizmoOrigin).addScaledVector(ax.dir, arrowLen / 2);
      cone.position.copy(gizmoOrigin).addScaledVector(ax.dir, arrowLen + coneLen / 2);

      shaft.userData.gizmoAxis = ax.axis;
      cone.userData.gizmoAxis = ax.axis;
      shaft.renderOrder = 999;
      cone.renderOrder = 999;

      gizmo.add(shaft);
      gizmo.add(cone);
    }

    // Center pivot sphere
    const hubGeom = new THREE.SphereGeometry(coneRadius * 0.72, 12, 12);
    const hubMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, depthTest: false });
    const hub = new THREE.Mesh(hubGeom, hubMat);
    hub.position.copy(gizmoOrigin);
    hub.renderOrder = 999;
    gizmo.add(hub);

    // 6 Interactive Face Resize Handles on the 6 faces of selectionBox!
    const handleSize = Math.max(0.42, Math.min(1.15, Math.max(sx, sy, sz) * 0.08));
    const faceHandles: {
      face: "minX" | "maxX" | "minY" | "maxY" | "minZ" | "maxZ";
      axis: "x" | "y" | "z";
      color: number;
      pos: [number, number, number];
    }[] = [
      { face: "minX", axis: "x", color: 0xf87171, pos: [selectionBox.minX - 0.12, cy, cz] },
      { face: "maxX", axis: "x", color: 0xef4444, pos: [selectionBox.maxX + 1.12, cy, cz] },
      { face: "minY", axis: "y", color: 0x4ade80, pos: [cx, selectionBox.minY - 0.12, cz] },
      { face: "maxY", axis: "y", color: 0x22c55e, pos: [cx, selectionBox.maxY + 1.12, cz] },
      { face: "minZ", axis: "z", color: 0x60a5fa, pos: [cx, cy, selectionBox.minZ - 0.12] },
      { face: "maxZ", axis: "z", color: 0x3b82f6, pos: [cx, cy, selectionBox.maxZ + 1.12] },
    ];
    for (const fh of faceHandles) {
      const hGeom = new THREE.BoxGeometry(handleSize, handleSize, handleSize);
      const hMat = new THREE.MeshBasicMaterial({
        color: fh.color,
        depthTest: false,
        transparent: true,
        opacity: 0.92,
      });
      const knob = new THREE.Mesh(hGeom, hMat);
      knob.position.set(fh.pos[0], fh.pos[1], fh.pos[2]);
      knob.userData.resizeFace = fh.face;
      knob.userData.gizmoAxis = fh.axis;
      knob.renderOrder = 1000;
      gizmo.add(knob);
    }
  }, [selectionBox]);

  // 6.2 Render Corner-A Anchor Marker when waiting for Corner-B in 2-click 3D Box Select
  useEffect(() => {
    const m = cornerAMarkerRef.current;
    if (!m) return;
    if (selectCornerA && viewport3DMode === "select_box") {
      m.position.set(selectCornerA[0] + 0.5, selectCornerA[1] + 0.5, selectCornerA[2] + 0.5);
      m.visible = true;
    } else {
      m.visible = false;
    }
  }, [selectCornerA, viewport3DMode]);

  // Clear Corner-A when leaving select_box mode
  useEffect(() => {
    if (viewport3DMode !== "select_box" && selectCornerA) {
      setSelectCornerA(null);
    }
  }, [viewport3DMode, selectCornerA]);

  // 6.4 Render 3D Mirror Symmetry Plane Guides
  useEffect(() => {
    const group = symmetryGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const obj = group.children.pop()!;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }
    if (!symmetry3D.showPlanes || (!symmetry3D.mirrorX && !symmetry3D.mirrorZ)) return;

    const span = composite.bounds
      ? Math.max(36, Math.max(composite.bounds.sizeX, composite.bounds.sizeZ) + 16)
      : 48;
    const height = composite.bounds ? Math.max(20, composite.bounds.sizeY + 10) : 24;
    const cy = composite.bounds ? composite.bounds.minY + height / 2 : height / 2;

    if (symmetry3D.mirrorX) {
      const g = new THREE.PlaneGeometry(span, height);
      const m = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(symmetry3D.axisX + 0.5, cy, symmetry3D.axisZ + 0.5);
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(g),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.7 })
      );
      edge.rotation.y = Math.PI / 2;
      edge.position.copy(mesh.position);
      group.add(mesh, edge);
    }
    if (symmetry3D.mirrorZ) {
      const g = new THREE.PlaneGeometry(span, height);
      const m = new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(symmetry3D.axisX + 0.5, cy, symmetry3D.axisZ + 0.5);
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(g),
        new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7 })
      );
      edge.position.copy(mesh.position);
      group.add(mesh, edge);
    }
  }, [symmetry3D, composite.bounds]);

  // 6.6 Render Health Inspector Red Alert Highlights & Smooth Camera Focus
  useEffect(() => {
    const group = healthHighlightGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const obj = group.children.pop()!;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }
    if (healthHighlightCoords.length === 0) return;

    const capped = healthHighlightCoords.slice(0, 400);
    const geom = new THREE.BoxGeometry(1.12, 1.12, 1.12);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.48,
      depthTest: false,
    });
    const inst = new THREE.InstancedMesh(geom, mat, capped.length);
    const dummy = new THREE.Object3D();
    capped.forEach((c, idx) => {
      dummy.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.renderOrder = 995;
    group.add(inst);
  }, [healthHighlightCoords]);

  useEffect(() => {
    if (!cameraFocusTarget || !cameraRef.current || !controlsRef.current) return;
    const { x, y, z } = cameraFocusTarget;
    controlsRef.current.target.set(x + 0.5, y + 0.5, z + 0.5);
    cameraRef.current.position.set(x + 12, y + 10, z + 12);
    controlsRef.current.update();
  }, [cameraFocusTarget]);

  // 7. Keyboard arrow / PageUp / PageDown nudging when 3D selectionBox is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      const st = useEditorStore.getState();
      if (!st.selectionBox) return;

      const step = e.shiftKey ? 5 : 1;
      if (e.key === "Escape") {
        st.setSelectionBox(null);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        st.translateSelection(composite, step, 0, 0, e.altKey);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        st.translateSelection(composite, -step, 0, 0, e.altKey);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        st.translateSelection(composite, 0, 0, step, e.altKey);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        st.translateSelection(composite, 0, 0, -step, e.altKey);
      } else if (e.key === "PageUp") {
        e.preventDefault();
        st.translateSelection(composite, 0, step, 0, e.altKey);
      } else if (e.key === "PageDown") {
        e.preventDefault();
        st.translateSelection(composite, 0, -step, 0, e.altKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composite]);

  /**
   * Raycasts existing voxels first; if `allowBlankDatum` is true and no voxel is hit,
   * intersects the infinite mathematical plane of `activeDatum` so users can build
   * directly on empty space!
   */
  const raycastTarget = (
    clientX: number,
    clientY: number,
    allowBlankDatum: boolean,
    fallbackY?: number
  ): RayHitInfo | null => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const voxelGroup = voxelGroupRef.current;
    if (!container || !camera || !voxelGroup) return null;

    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(ndc, camera);
    const meshes = voxelGroup.children.filter((c) => c instanceof THREE.Mesh);
    const hits = raycasterRef.current.intersectObjects(meshes, false);

    if (hits.length > 0) {
      const hit = hits[0];
      const nVec = hit.face?.normal ?? new THREE.Vector3(0, 1, 0);
      const nx = Math.round(nVec.x);
      const ny = Math.round(nVec.y);
      const nz = Math.round(nVec.z);

      const pInside = hit.point.clone().addScaledVector(nVec, -0.02);
      const hx = Math.floor(pInside.x);
      const hy = Math.floor(pInside.y);
      const hz = Math.floor(pInside.z);

      const axis: DatumAxis =
        Math.abs(ny) >= Math.abs(nx) && Math.abs(ny) >= Math.abs(nz)
          ? "Y"
          : Math.abs(nz) >= Math.abs(nx)
          ? "Z"
          : "X";

      return {
        hitVoxel: [hx, hy, hz],
        placeVoxel: [hx + nx, hy + ny, hz + nz],
        normal: [nx, ny, nz],
        axis,
      };
    }

    if (!allowBlankDatum) return null;

    // If a fallback horizontal Y plane is provided (e.g. during 3D Box Select over gaps/air), intersect that first
    if (fallbackY !== undefined) {
      const yPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -fallbackY);
      const ptY = new THREE.Vector3();
      if (raycasterRef.current.ray.intersectPlane(yPlane, ptY) && ptY.length() <= 256) {
        const px = Math.floor(ptY.x);
        const pz = Math.floor(ptY.z);
        return {
          hitVoxel: null,
          placeVoxel: [px, fallbackY, pz],
          normal: [0, 1, 0],
          axis: "Y",
        };
      }
    }

    // Fallback: intersect infinite activeDatum plane
    const plane =
      activeDatum.axis === "Y"
        ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -activeDatum.offset)
        : activeDatum.axis === "Z"
        ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -activeDatum.offset)
        : new THREE.Plane(new THREE.Vector3(1, 0, 0), -activeDatum.offset);

    const pt = new THREE.Vector3();
    if (!raycasterRef.current.ray.intersectPlane(plane, pt)) return null;
    if (pt.length() > 256) return null;

    const px =
      activeDatum.axis === "X" ? activeDatum.offset : Math.floor(pt.x);
    const py =
      activeDatum.axis === "Y" ? activeDatum.offset : Math.floor(pt.y);
    const pz =
      activeDatum.axis === "Z" ? activeDatum.offset : Math.floor(pt.z);

    return {
      hitVoxel: null,
      placeVoxel: [px, py, pz],
      normal:
        activeDatum.axis === "Y"
          ? [0, 1, 0]
          : activeDatum.axis === "Z"
          ? [0, 0, 1]
          : [1, 0, 0],
      axis: activeDatum.axis,
    };
  };

  const updateDragBoxVisual = (
    a: [number, number, number],
    b: [number, number, number],
    hexColor: number
  ) => {
    const mesh = dragBoxRef.current;
    if (!mesh) return;
    const minX = Math.min(a[0], b[0]);
    const minY = Math.min(a[1], b[1]);
    const minZ = Math.min(a[2], b[2]);
    const maxX = Math.max(a[0], b[0]);
    const maxY = Math.max(a[1], b[1]);
    const maxZ = Math.max(a[2], b[2]);

    const sx = maxX - minX + 1;
    const sy = maxY - minY + 1;
    const sz = maxZ - minZ + 1;
    mesh.scale.set(sx + 0.04, sy + 0.04, sz + 0.04);
    mesh.position.set(minX + sx / 2, minY + sy / 2, minZ + sz / 2);
    (mesh.material as THREE.MeshBasicMaterial).color.set(hexColor);
    mesh.visible = true;
    return { minX, minY, minZ, maxX, maxY, maxZ, sx, sy, sz };
  };

  const hideOverlays = () => {
    if (highlightBoxRef.current) highlightBoxRef.current.visible = false;
    if (dragBoxRef.current) dragBoxRef.current.visible = false;
    if (faceIndicatorRef.current) faceIndicatorRef.current.visible = false;
    setHoverInfo(null);
  };

  const raycastGizmoAxis = (
    clientX: number,
    clientY: number
  ): {
    kind: "move" | "resize";
    axis: "x" | "y" | "z";
    resizeFace?: "minX" | "maxX" | "minY" | "maxY" | "minZ" | "maxZ";
    point: THREE.Vector3;
  } | null => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const gizmo = gizmoGroupRef.current;
    if (!container || !camera || !gizmo || gizmo.children.length === 0) return null;
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(ndc, camera);
    const hits = raycasterRef.current.intersectObjects(gizmo.children, false);
    for (const h of hits) {
      const resizeFace = h.object.userData?.resizeFace as
        | "minX"
        | "maxX"
        | "minY"
        | "maxY"
        | "minZ"
        | "maxZ"
        | undefined;
      const axis = h.object.userData?.gizmoAxis as "x" | "y" | "z" | undefined;
      if (resizeFace && axis) {
        return { kind: "resize", axis, resizeFace, point: h.point.clone() };
      }
      if (axis) {
        return { kind: "move", axis, point: h.point.clone() };
      }
    }
    return null;
  };

  const handlePointerMove = (e: React.MouseEvent) => {
    const hlBox = highlightBoxRef.current;
    const dragBox = dragBoxRef.current;
    const faceMesh = faceIndicatorRef.current;
    if (!hlBox || !dragBox || !faceMesh) return;

    // 0. Ongoing 3-Axis Gizmo Translation / Alt-Clone OR 6-Face Resize Handle Drag!
    if (gizmoDragRef.current && selectionBox && mountRef.current && cameraRef.current) {
      const g = gizmoDragRef.current;
      g.cloneMode = e.altKey;
      const rect = mountRef.current.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(ndc, cameraRef.current);
      const hitPt = new THREE.Vector3();
      if (raycasterRef.current.ray.intersectPlane(g.plane, hitPt)) {
        const curVal = g.axis === "x" ? hitPt.x : g.axis === "y" ? hitPt.y : hitPt.z;
        const delta = Math.round(curVal - g.startVal);
        g.lastDelta = delta;

        if (g.kind === "resize" && g.resizeFace) {
          const preview = { ...selectionBox };
          preview[g.resizeFace] = selectionBox[g.resizeFace] + delta;
          const dims = updateDragBoxVisual(
            [preview.minX, preview.minY, preview.minZ],
            [preview.maxX, preview.maxY, preview.maxZ],
            0x34d399
          );
          if (dims) {
            setHoverInfo(
              `拉伸选区边界 (${g.resizeFace})：Δ${delta >= 0 ? "+" : ""}${delta} → ${dims.sx}×${dims.sy}×${dims.sz}（松开左键确认）`
            );
          }
        } else {
          const dx = g.axis === "x" ? delta : 0;
          const dy = g.axis === "y" ? delta : 0;
          const dz = g.axis === "z" ? delta : 0;
          updateDragBoxVisual(
            [selectionBox.minX + dx, selectionBox.minY + dy, selectionBox.minZ + dz],
            [selectionBox.maxX + dx, selectionBox.maxY + dy, selectionBox.maxZ + dz],
            g.cloneMode ? 0x22d3ee : 0xfacc15
          );
          setHoverInfo(
            `${g.cloneMode ? "Alt 复制并平移" : "3D 轴向平移"}：Δ${g.axis.toUpperCase()} = ${delta >= 0 ? "+" : ""}${delta}（松开左键提交，按住 Alt 复制）`
          );
        }
      }
      hlBox.visible = false;
      faceMesh.visible = false;
      return;
    }

    // Ongoing 3D Box Fill / Box Erase / 3D Box Select drag
    if (is3DBoxDraggingRef.current && dragBoxStartRef.current) {
      const isBoxErase = viewport3DMode === "box_erase";
      const isBoxSelect = viewport3DMode === "select_box";
      const fallbackY = isBoxSelect ? dragBoxStartRef.current[1] : undefined;
      const hit = raycastTarget(e.clientX, e.clientY, !isBoxErase, fallbackY);
      const endPos =
        isBoxErase || isBoxSelect
          ? hit?.hitVoxel ?? hit?.placeVoxel
          : hit?.placeVoxel;
      if (endPos) {
        dragBoxEndRef.current = endPos;
        const dims = updateDragBoxVisual(
          dragBoxStartRef.current,
          endPos,
          isBoxErase ? 0xf43f5e : isBoxSelect ? 0xfacc15 : 0x38bdf8
        );
        if (dims) {
          setHoverInfo(
            `${isBoxErase ? "3D 框删" : isBoxSelect ? "3D 立体框选" : "3D 框填"}：${dims.sx} × ${dims.sy} × ${dims.sz}（松开左键确认）`
          );
        }
      }
      hlBox.visible = false;
      faceMesh.visible = false;
      return;
    }

    // Hover feedback when hovering over RGB Gizmo arrows or 6-Face Resize Handles
    if (selectionBox) {
      const gHit = raycastGizmoAxis(e.clientX, e.clientY);
      if (gHit) {
        hlBox.visible = false;
        faceMesh.visible = false;
        setHoverInfo(
          gHit.kind === "resize"
            ? `拖拽 ${gHit.resizeFace} 边界手柄，精准伸缩 3D 选区范围`
            : `拖动 ${gHit.axis.toUpperCase()} 轴平移选区（按住 Alt 拖动 = 原地复制并平移）`
        );
        return;
      }
    }

    // 3D Planar Surface Wand hover preview (shows clicked face normal!)
    if (viewport3DMode === "select_plane") {
      dragBox.visible = false;
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (!hit || !hit.hitVoxel) {
        hlBox.visible = false;
        faceMesh.visible = false;
        setHoverInfo("3D 面选墙体：将鼠标指向任意墙面或地板，左键一键选中整面同材质平面");
        return;
      }
      const [hx, hy, hz] = hit.hitVoxel;
      const [nx, ny, nz] = hit.normal;
      hlBox.position.set(hx + 0.5, hy + 0.5, hz + 0.5);
      (hlBox.material as THREE.MeshBasicMaterial).color.set(0x14b8a6);
      hlBox.visible = true;

      faceMesh.position.set(hx + 0.5 + nx * 0.52, hy + 0.5 + ny * 0.52, hz + 0.5 + nz * 0.52);
      faceMesh.rotation.set(0, 0, 0);
      if (ny !== 0) faceMesh.rotation.x = Math.PI / 2;
      else if (nx !== 0) faceMesh.rotation.y = Math.PI / 2;
      (faceMesh.material as THREE.MeshBasicMaterial).color.set(0x2dd4bf);
      faceMesh.visible = true;
      setHoverInfo(
        `3D 面选墙体 (${hx}, ${hy}, ${hz}) · 法线 ${hit.axis} · 左键一键选中整面同色墙/地面`
      );
      return;
    }

    // 3D Select Box (zero-deadzone + 2-click Corner-A preview) / Magic Wand hover highlight
    if (viewport3DMode === "select_box" || viewport3DMode === "select_part") {
      faceMesh.visible = false;
      const isBox = viewport3DMode === "select_box";
      const hit = raycastTarget(
        e.clientX,
        e.clientY,
        isBox,
        isBox && selectCornerA ? selectCornerA[1] : undefined
      );
      const pos = isBox ? hit?.hitVoxel ?? hit?.placeVoxel : hit?.hitVoxel;
      if (!pos) {
        hlBox.visible = false;
        dragBox.visible = false;
        setHoverInfo(null);
        return;
      }
      const [hx, hy, hz] = pos;
      hlBox.position.set(hx + 0.5, hy + 0.5, hz + 0.5);
      (hlBox.material as THREE.MeshBasicMaterial).color.set(
        viewport3DMode === "select_part" ? 0xc084fc : 0xfacc15
      );
      hlBox.visible = true;

      if (isBox && selectCornerA) {
        const dims = updateDragBoxVisual(selectCornerA, pos, 0xfacc15);
        setHoverInfo(
          dims
            ? `3D 两点框选：起点 (${selectCornerA.join(",")}) → 终点 (${hx},${hy},${hz}) · 尺寸 ${dims.sx}×${dims.sy}×${dims.sz}（左键确认，可先右键旋转视角，Esc 取消）`
            : `3D 两点框选终点 (${hx}, ${hy}, ${hz})`
        );
      } else {
        dragBox.visible = false;
        setHoverInfo(
          viewport3DMode === "select_part"
            ? `3D 魔棒选部件 (${hx}, ${hy}, ${hz}) · 左键点击一键选中整个${wandMatchMode === "connected" ? "同层连通部件" : "同材质连通块"}`
            : `3D 框选 (${hx}, ${hy}, ${hz}) · 拖拽拉框，或点选起点 A 后自由旋转视角再点终点 B（空气/空隙也可精准选点）`
        );
      }
      return;
    }

    // 1. 3D Paste or Prefab Stamp preview
    if (activeTool === "paste" && clipboard) {
      faceMesh.visible = false;
      hlBox.visible = false;
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (!hit) {
        dragBox.visible = false;
        setHoverInfo(null);
        return;
      }
      const placed = transformVoxelList(
        clipboard.voxels,
        { x: hit.placeVoxel[0], y: hit.placeVoxel[1], z: hit.placeVoxel[2] },
        clipboardRotation,
        clipboardMirrorX,
        clipboardMirrorZ
      );
      if (placed.length > 0) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (const p of placed) {
          if (p.coord.x < minX) minX = p.coord.x;
          if (p.coord.y < minY) minY = p.coord.y;
          if (p.coord.z < minZ) minZ = p.coord.z;
          if (p.coord.x > maxX) maxX = p.coord.x;
          if (p.coord.y > maxY) maxY = p.coord.y;
          if (p.coord.z > maxZ) maxZ = p.coord.z;
        }
        updateDragBoxVisual([minX, minY, minZ], [maxX, maxY, maxZ], 0xa78bfa);
        setHoverInfo(
          `3D 粘贴落位 (${hit.placeVoxel.join(",")}) · 旋转 ${clipboardRotation * 90}° · 左键粘贴 / Tab旋转`
        );
      }
      return;
    }

    if (activeTool === "prefab") {
      faceMesh.visible = false;
      hlBox.visible = false;
      const prefab = prefabs.find((p) => p.id === selectedPrefabId);
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (!prefab || !hit) {
        dragBox.visible = false;
        setHoverInfo(null);
        return;
      }
      const placed = instantiatePrefab(
        prefab,
        { x: hit.placeVoxel[0], y: hit.placeVoxel[1], z: hit.placeVoxel[2] },
        prefabRotation
      );
      if (placed.length > 0) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (const p of placed) {
          if (p.coord.x < minX) minX = p.coord.x;
          if (p.coord.y < minY) minY = p.coord.y;
          if (p.coord.z < minZ) minZ = p.coord.z;
          if (p.coord.x > maxX) maxX = p.coord.x;
          if (p.coord.y > maxY) maxY = p.coord.y;
          if (p.coord.z > maxZ) maxZ = p.coord.z;
        }
        updateDragBoxVisual([minX, minY, minZ], [maxX, maxY, maxZ], 0x34d399);
        setHoverInfo(
          `3D 放置组件「${prefab.name}」(${hit.placeVoxel.join(",")}) · Tab旋转`
        );
      }
      return;
    }

    dragBox.visible = false;

    // 2. SolidWorks Pick-Face -> Datum
    if (viewport3DMode === "pick_datum") {
      hlBox.visible = false;
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (!hit || !hit.hitVoxel) {
        faceMesh.visible = false;
        setHoverInfo(null);
        return;
      }
      const [hx, hy, hz] = hit.hitVoxel;
      const [nx, ny, nz] = hit.normal;
      faceMesh.position.set(
        hx + 0.5 + nx * 0.52,
        hy + 0.5 + ny * 0.52,
        hz + 0.5 + nz * 0.52
      );
      faceMesh.rotation.set(0, 0, 0);
      if (hit.axis === "Y") faceMesh.rotation.x = -Math.PI / 2;
      else if (hit.axis === "X") faceMesh.rotation.y = Math.PI / 2;
      (faceMesh.material as THREE.MeshBasicMaterial).color.set(
        hit.axis === "Y" ? 0x38bdf8 : hit.axis === "Z" ? 0x34d399 : 0xfb923c
      );
      faceMesh.visible = true;
      const targetOffset = e.shiftKey
        ? hit.axis === "Y"
          ? hy
          : hit.axis === "Z"
          ? hz
          : hx
        : hit.axis === "Y"
        ? hit.placeVoxel[1]
        : hit.axis === "Z"
        ? hit.placeVoxel[2]
        : hit.placeVoxel[0];
      setHoverInfo(
        `点击创建基准面：${hit.axis}=${targetOffset}（${e.shiftKey ? "切入层内" : "贴合外表面，Shift切入层内"}）`
      );
      return;
    }

    faceMesh.visible = false;

    // 3. Erase hover (Alt held OR box_erase mode OR orbit+eraser)
    const isEraseHover =
      e.altKey ||
      viewport3DMode === "box_erase" ||
      (viewport3DMode === "orbit" &&
        (activeTool === "eraser" || activeTool === "box_erase"));
    if (isEraseHover) {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (!hit || !hit.hitVoxel) {
        hlBox.visible = false;
        setHoverInfo(null);
        return;
      }
      const [hx, hy, hz] = hit.hitVoxel;
      hlBox.position.set(hx + 0.5, hy + 0.5, hz + 0.5);
      (hlBox.material as THREE.MeshBasicMaterial).color.set(0xf43f5e);
      hlBox.visible = true;
      setHoverInfo(
        viewport3DMode === "box_erase"
          ? `3D 框删起点：(${hx}, ${hy}, ${hz}) · 左键拖拽拉出删除区域`
          : `3D 点击删除：(${hx}, ${hy}, ${hz})`
      );
      return;
    }

    // 4. 3D Build / 3D Box Fill hover (supports blank datum plane!)
    if (viewport3DMode === "build" || viewport3DMode === "box_fill") {
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (!hit) {
        hlBox.visible = false;
        setHoverInfo(null);
        return;
      }
      const [px, py, pz] = hit.placeVoxel;
      hlBox.position.set(px + 0.5, py + 0.5, pz + 0.5);
      (hlBox.material as THREE.MeshBasicMaterial).color.set(0x38bdf8);
      hlBox.visible = true;
      setHoverInfo(
        viewport3DMode === "box_fill"
          ? `3D 框填起点：(${px}, ${py}, ${pz}) · 左键拖拽拉出 3D 区域`
          : `3D 放置：(${px}, ${py}, ${pz}) · 右键转视角 · Alt+左键删 · Shift+左键吸管`
      );
      return;
    }

    hlBox.visible = false;
    setHoverInfo(null);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (e.button !== 0) return;

    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };

    // 0. Priority: check if user grabbed one of the RGB 3-Axis Gizmo arrows (works in ANY 3D mode!)
    if (selectionBox && cameraRef.current) {
      const gHit = raycastGizmoAxis(e.clientX, e.clientY);
      if (gHit) {
        const axisVec =
          gHit.axis === "x"
            ? new THREE.Vector3(1, 0, 0)
            : gHit.axis === "y"
            ? new THREE.Vector3(0, 1, 0)
            : new THREE.Vector3(0, 0, 1);
        const camDir = new THREE.Vector3();
        cameraRef.current.getWorldDirection(camDir);
        const side = new THREE.Vector3().crossVectors(axisVec, camDir);
        const planeNormal =
          side.lengthSq() > 1e-4
            ? new THREE.Vector3().crossVectors(side, axisVec).normalize()
            : camDir.clone().negate();
        const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          planeNormal,
          gHit.point
        );
        const startVal =
          gHit.axis === "x"
            ? gHit.point.x
            : gHit.axis === "y"
            ? gHit.point.y
            : gHit.point.z;

        gizmoDragRef.current = {
          kind: gHit.kind,
          axis: gHit.axis,
          resizeFace: gHit.resizeFace,
          plane: dragPlane,
          startOrigin: gHit.point.clone(),
          startVal,
          lastDelta: 0,
          cloneMode: e.altKey,
        };
        if (controlsRef.current) controlsRef.current.enabled = false;
        return;
      }
    }

    // Start 3D Box Fill / Box Erase / 3D Box Select drag on Left-Button down
    if (
      !isStampOrPasteTool &&
      (viewport3DMode === "box_fill" ||
        viewport3DMode === "box_erase" ||
        viewport3DMode === "select_box")
    ) {
      const isErase = viewport3DMode === "box_erase";
      const isSelect = viewport3DMode === "select_box";
      // If we already placed Corner-A in 2-click select_box mode, let mouseUp finalize Corner-B cleanly!
      if (isSelect && selectCornerA) {
        return;
      }
      const hit = raycastTarget(e.clientX, e.clientY, !isErase);
      const startPos = isErase
        ? hit?.hitVoxel
        : isSelect
        ? hit?.hitVoxel ?? hit?.placeVoxel
        : hit?.placeVoxel;
      if (startPos) {
        is3DBoxDraggingRef.current = true;
        dragBoxStartRef.current = startPos;
        dragBoxEndRef.current = startPos;
        updateDragBoxVisual(
          startPos,
          startPos,
          isErase ? 0xf43f5e : isSelect ? 0xfacc15 : 0x38bdf8
        );
      }
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (e.button !== 0) return;

    const store = useEditorStore.getState();

    // 0. Finish 3-Axis Gizmo Translation / Alt-Clone OR 6-Face Resize Handle Drag
    if (gizmoDragRef.current) {
      const g = gizmoDragRef.current;
      gizmoDragRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      if (dragBoxRef.current) dragBoxRef.current.visible = false;
      if (g.lastDelta !== 0) {
        if (g.kind === "resize" && g.resizeFace && selectionBox) {
          store.adjustSelectionBounds({
            [g.resizeFace]: selectionBox[g.resizeFace] + g.lastDelta,
          });
        } else {
          const dx = g.axis === "x" ? g.lastDelta : 0;
          const dy = g.axis === "y" ? g.lastDelta : 0;
          const dz = g.axis === "z" ? g.lastDelta : 0;
          store.translateSelection(composite, dx, dy, dz, e.altKey || g.cloneMode);
        }
      }
      pointerDownPosRef.current = null;
      return;
    }

    // 0.5. Two-click Corner-B completion in select_box mode
    if (viewport3DMode === "select_box" && selectCornerA && pointerDownPosRef.current) {
      const moveDist = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y
      );
      pointerDownPosRef.current = null;
      if (moveDist <= 8) {
        const hit = raycastTarget(e.clientX, e.clientY, true, selectCornerA[1]);
        const b = hit?.hitVoxel ?? hit?.placeVoxel;
        if (b) {
          const minX = Math.min(selectCornerA[0], b[0]);
          const minY = Math.min(selectCornerA[1], b[1]);
          const minZ = Math.min(selectCornerA[2], b[2]);
          const maxX = Math.max(selectCornerA[0], b[0]);
          const maxY = Math.max(selectCornerA[1], b[1]);
          const maxZ = Math.max(selectCornerA[2], b[2]);
          store.setSelectionBox({ minX, minY, minZ, maxX, maxY, maxZ }, null);
          store.setStatusMessage(
            `3D 两点框选完成 (${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}) — 可拖动 6 面色块手柄或底部「微调边界」精细调整`
          );
          setSelectCornerA(null);
          if (dragBoxRef.current) dragBoxRef.current.visible = false;
          return;
        }
      }
      return;
    }

    // Finish 3D Box Fill / Box Erase / 3D Box Select drag
    if (is3DBoxDraggingRef.current && dragBoxStartRef.current && dragBoxEndRef.current) {
      const a = dragBoxStartRef.current;
      const b = dragBoxEndRef.current;
      const dragPx = pointerDownPosRef.current
        ? Math.hypot(
            e.clientX - pointerDownPosRef.current.x,
            e.clientY - pointerDownPosRef.current.y
          )
        : 99;
      is3DBoxDraggingRef.current = false;
      dragBoxStartRef.current = null;
      dragBoxEndRef.current = null;
      if (dragBoxRef.current) dragBoxRef.current.visible = false;

      // In select_box mode, a quick click (<8px drag) pins Corner-A so user can orbit freely and click Corner-B!
      if (viewport3DMode === "select_box" && dragPx <= 8) {
        setSelectCornerA(a);
        store.setStatusMessage(
          `已定下 3D 框选起点 A (${a.join(", ")}) — 现在可自由右键旋转镜头，再左键点击对角终点 B（Esc 取消）`
        );
        pointerDownPosRef.current = null;
        return;
      }

      const minX = Math.min(a[0], b[0]);
      const minY = Math.min(a[1], b[1]);
      const minZ = Math.min(a[2], b[2]);
      const maxX = Math.max(a[0], b[0]);
      const maxY = Math.max(a[1], b[1]);
      const maxZ = Math.max(a[2], b[2]);

      if (viewport3DMode === "select_box") {
        store.setSelectionBox({ minX, minY, minZ, maxX, maxY, maxZ }, null);
        store.setStatusMessage(
          `3D 已框选区域 (${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1}) — 拖动三轴箭头平移、拖动 6 面色块手柄伸缩边界`
        );
        pointerDownPosRef.current = null;
        return;
      }

      const coords: Vec3i[] = [];
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          for (let z = minZ; z <= maxZ; z++) {
            coords.push({ x, y, z });
          }
        }
      }

      if (viewport3DMode === "box_erase") {
        store.eraseVoxelBatch(
          coords,
          `3D 框删 (${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1})`,
          undefined,
          true
        );
      } else {
        const blockState = store.getActiveBlockState();
        store.applyVoxelBatch(
          coords,
          blockState,
          `3D 框填 (${maxX - minX + 1}×${maxY - minY + 1}×${maxZ - minZ + 1})`,
          true
        );
      }
      pointerDownPosRef.current = null;
      return;
    }

    if (!pointerDownPosRef.current) return;
    const dx = e.clientX - pointerDownPosRef.current.x;
    const dy = e.clientY - pointerDownPosRef.current.y;
    pointerDownPosRef.current = null;
    if (Math.hypot(dx, dy) > 6) return;

    // 1. 3D Paste or Prefab Stamp on click
    if (activeTool === "paste" && clipboard) {
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (hit) {
        store.pasteClipboardAt({
          x: hit.placeVoxel[0],
          y: hit.placeVoxel[1],
          z: hit.placeVoxel[2],
        });
      }
      return;
    }
    if (activeTool === "prefab") {
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (hit) {
        store.stampPrefabAt({
          x: hit.placeVoxel[0],
          y: hit.placeVoxel[1],
          z: hit.placeVoxel[2],
        });
      }
      return;
    }

    // 1.5. 3D Magic Wand Connected Part Selection & Planar Surface Wand
    if (viewport3DMode === "select_part") {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (hit?.hitVoxel) {
        const [hx, hy, hz] = hit.hitVoxel;
        store.selectConnectedPartAt({ x: hx, y: hy, z: hz }, composite);
      }
      return;
    }
    if (viewport3DMode === "select_plane") {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (hit?.hitVoxel) {
        const [hx, hy, hz] = hit.hitVoxel;
        const count = store.selectPlanarSurfaceAt(
          { x: hx, y: hy, z: hz },
          hit.axis,
          composite,
          true
        );
        if (count > 0 && e.shiftKey) {
          store.setShowRandomizeModal(true);
        }
      }
      return;
    }

    // 2. Measure Ruler in 3D
    if (viewport3DMode === "measure") {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (hit?.hitVoxel) {
        pickMeasurePoint(hit.hitVoxel);
      }
      return;
    }

    // 2b. Pick-Face -> Create Datum Plane
    if (viewport3DMode === "pick_datum") {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (!hit || !hit.hitVoxel) return;
      const [hx, hy, hz] = hit.hitVoxel;
      const [px, py, pz] = hit.placeVoxel;
      const offset = e.shiftKey
        ? hit.axis === "Y"
          ? hy
          : hit.axis === "Z"
          ? hz
          : hx
        : hit.axis === "Y"
        ? py
        : hit.axis === "Z"
        ? pz
        : px;
      store.addDatum(
        hit.axis,
        offset,
        e.shiftKey
          ? `剖切表面 (${hit.axis}=${offset})`
          : `贴合表面 (${hit.axis}=${offset})`
      );
      setViewport3DMode("orbit");
      hideOverlays();
      return;
    }

    // 3. Eyedropper in 3D (Shift+Click in build mode OR activeTool === "eyedropper")
    if (
      (viewport3DMode === "build" && e.shiftKey) ||
      activeTool === "eyedropper"
    ) {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (hit?.hitVoxel) {
        const [hx, hy, hz] = hit.hitVoxel;
        const v = composite.voxels.get(coordKey(hx, hy, hz));
        if (v) {
          const parsed = parseBlockState(v.blockId);
          store.setSelectedBlockId(parsed.blockId);
          store.setStatusMessage(`3D 吸管取色：${parsed.blockId}`);
        }
      }
      return;
    }

    // 4. Erase click (Alt+Click OR orbit+eraser)
    const isErase =
      e.altKey ||
      (viewport3DMode === "orbit" &&
        (activeTool === "eraser" || activeTool === "box_erase"));
    if (isErase) {
      const hit = raycastTarget(e.clientX, e.clientY, false);
      if (hit?.hitVoxel) {
        const [hx, hy, hz] = hit.hitVoxel;
        store.eraseVoxelBatch([{ x: hx, y: hy, z: hz }], "3D 点击删除方块", undefined, true);
        hideOverlays();
      }
      return;
    }

    // 5. 3D Build single-block placement (works on voxel faces AND blank datum plane!)
    if (viewport3DMode === "build") {
      const hit = raycastTarget(e.clientX, e.clientY, true);
      if (hit) {
        const [px, py, pz] = hit.placeVoxel;
        store.applyVoxelBatch(
          [{ x: px, y: py, z: pz }],
          store.getActiveBlockState(),
          "3D 点击放置方块",
          true
        );
      }
    }
  };

  const setCameraPreset = (preset: "iso" | "top" | "front" | "right" | "fit") => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const b = composite.bounds;
    const cx = b ? (b.minX + b.maxX + 1) / 2 : 0;
    const cy = b ? (b.minY + b.maxY + 1) / 2 : 2;
    const cz = b ? (b.minZ + b.maxZ + 1) / 2 : 0;
    const dist = b ? Math.max(16, Math.max(b.sizeX, b.sizeY, b.sizeZ) * 2.1) : 24;

    ctrl.target.set(cx, cy, cz);
    if (preset === "iso" || preset === "fit") {
      cam.position.set(cx + dist * 0.72, cy + dist * 0.65, cz + dist * 0.78);
    } else if (preset === "top") {
      cam.position.set(cx, cy + dist * 1.2, cz + 0.01);
    } else if (preset === "front") {
      cam.position.set(cx, cy + 2, cz + dist * 1.15);
    } else if (preset === "right") {
      cam.position.set(cx + dist * 1.15, cy + 2, cz);
    }
    ctrl.update();
  };

  const dockModes: {
    id: Viewport3DMode;
    label: string;
    hint: string;
    accent: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "orbit",
      label: "观察",
      hint: "观察视角：左键旋转 · 右键平移 · 滚轮缩放",
      accent: "bg-sky-500/25 border-sky-400/70 text-sky-200",
      icon: <MousePointer2 className="w-4 h-4" />,
    },
    {
      id: "select_box",
      label: "3D框选",
      hint: "3D框选：拖拽拉框，或点起点A→转镜头→点终点B（支持空气落点与6面手柄拉伸）",
      accent: "bg-yellow-500/25 border-yellow-400/70 text-yellow-200",
      icon: <SquareDashedMousePointer className="w-4 h-4" />,
    },
    {
      id: "select_part",
      label: "魔棒选件",
      hint: "3D魔棒：一键选中连通部件（可切换同层连通/同材质）",
      accent: "bg-purple-500/25 border-purple-400/70 text-purple-200",
      icon: <Wand2 className="w-4 h-4" />,
    },
    {
      id: "select_plane",
      label: "面选墙体",
      hint: "面选墙体：左键一键选中整面同材质墙/地板（Shift+点击直接打开同色随机）",
      accent: "bg-teal-500/25 border-teal-400/70 text-teal-200",
      icon: <Scan className="w-4 h-4" />,
    },
    {
      id: "build",
      label: "3D点放",
      hint: "3D点放：左键放置方块 · 右键转视角 · Alt+左键删除",
      accent: "bg-amber-500/25 border-amber-400/70 text-amber-200",
      icon: <PlusSquare className="w-4 h-4" />,
    },
    {
      id: "box_fill",
      label: "3D框填",
      hint: "3D框填：拖拽批量填充长方体区域",
      accent: "bg-cyan-500/25 border-cyan-400/70 text-cyan-200",
      icon: <Box className="w-4 h-4" />,
    },
    {
      id: "box_erase",
      label: "3D框删",
      hint: "3D框删：拖拽批量擦除立体区域",
      accent: "bg-rose-500/25 border-rose-400/70 text-rose-200",
      icon: <Eraser className="w-4 h-4" />,
    },
    {
      id: "pick_datum",
      label: "选面建面",
      hint: "选面建面：点击方块表面自动创建对齐的基准面",
      accent: "bg-emerald-500/25 border-emerald-400/70 text-emerald-200",
      icon: <Layers2 className="w-4 h-4" />,
    },
    {
      id: "measure",
      label: "测距尺",
      hint: "3D测距尺：依次点击两个方块测量 ΔX/ΔY/ΔZ 与直线距离",
      accent: "bg-emerald-500/25 border-emerald-400/70 text-emerald-200",
      icon: <Ruler className="w-4 h-4" />,
    },
  ];

  const lightingIcon =
    lightingPreset === "day" ? "☀️" : lightingPreset === "sunset" ? "🌅" : "🌙";

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#091120]"
      onContextMenu={(e) => e.preventDefault()}
      onMouseMove={handlePointerMove}
      onMouseDown={(e) => {
        if (topPopover) setTopPopover(null);
        if (selPopover) setSelPopover(null);
        handleMouseDown(e);
      }}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        is3DBoxDraggingRef.current = false;
        if (gizmoDragRef.current) {
          gizmoDragRef.current = null;
          if (controlsRef.current) controlsRef.current.enabled = true;
        }
        hideOverlays();
      }}
    >
      <div
        ref={mountRef}
        className={`w-full h-full ${isSplitEditMouse || viewport3DMode === "pick_datum" ? "cursor-crosshair" : ""}`}
      />

      {/* Blender/Figma-Style Left Vertical Icon Tool Dock */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute top-3 left-3 flex items-start gap-2"
      >
        <div className="flex flex-col gap-1 bg-slate-950/88 backdrop-blur-xs border border-slate-700/80 rounded-lg p-1 shadow-xl">
          {dockModes.map((m) => {
            const active = viewport3DMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setViewport3DMode(m.id)}
                title={`${m.label} — ${m.hint}`}
                className={`w-8 h-8 rounded-md flex items-center justify-center border transition ${
                  active
                    ? m.accent
                    : "border-transparent text-slate-400 hover:text-slate-100 hover:bg-slate-800/80"
                }`}
              >
                {m.icon}
              </button>
            );
          })}
        </div>

        {/* Contextual sub-pill only when Magic Wand or 2-Click Corner-A is active */}
        {viewport3DMode === "select_part" && (
          <button
            onClick={() =>
              setWandMatchMode(
                wandMatchMode === "connected" ? "same_material" : "connected"
              )
            }
            className="px-2 py-1 rounded-md bg-slate-950/90 border border-purple-500/50 text-purple-200 text-[11px] shadow-lg hover:bg-purple-950/80"
            title="点击切换魔棒连通匹配方式"
          >
            {wandMatchMode === "connected" ? "魔棒: 同层连通" : "魔棒: 同材质"}
          </button>
        )}
        {selectCornerA && viewport3DMode === "select_box" && (
          <button
            onClick={() => setSelectCornerA(null)}
            className="px-2 py-1 rounded-md bg-amber-950/90 border border-amber-400/60 text-amber-200 text-[11px] shadow-lg"
          >
            起点A ({selectCornerA.join(",")}) · 点终点B 或取消 ✕
          </button>
        )}
      </div>

      {/* Top-Right Compact Glass Capsules: Mirror Symmetry + Camera/Lighting */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute top-3 right-3 flex items-center gap-1.5 text-[11px]"
      >
        {/* 3D Mirror Symmetry Capsule */}
        <div className="relative">
          <button
            onClick={() =>
              setTopPopover((p) => (p === "symmetry" ? null : "symmetry"))
            }
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md border backdrop-blur-xs shadow transition ${
              symmetry3D.mirrorX || symmetry3D.mirrorZ
                ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-200 font-medium"
                : "bg-slate-950/85 border-slate-700/80 text-slate-300 hover:text-white"
            }`}
            title="3D 实时镜像对称建模（X / Z / 四象限）"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span>
              {symmetry3D.mirrorX && symmetry3D.mirrorZ
                ? "四象限对称"
                : symmetry3D.mirrorX
                ? `X=${symmetry3D.axisX}`
                : symmetry3D.mirrorZ
                ? `Z=${symmetry3D.axisZ}`
                : "对称"}
            </span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {topPopover === "symmetry" && (
            <div className="absolute right-0 top-full mt-1.5 w-52 bg-[#0f172a]/95 border border-slate-700 rounded-lg shadow-2xl p-2.5 space-y-2 z-40">
              <div className="text-[10px] text-slate-400 font-medium">
                3D 实时镜像对称轴
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-cyan-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={symmetry3D.mirrorX}
                    onChange={(e) =>
                      updateSymmetry3D({ mirrorX: e.target.checked })
                    }
                    className="accent-cyan-400"
                  />
                  <span>X 轴镜像</span>
                </label>
                <input
                  type="number"
                  value={symmetry3D.axisX}
                  onChange={(e) =>
                    updateSymmetry3D({ axisX: Math.round(Number(e.target.value) || 0) })
                  }
                  className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono text-right text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-purple-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={symmetry3D.mirrorZ}
                    onChange={(e) =>
                      updateSymmetry3D({ mirrorZ: e.target.checked })
                    }
                    className="accent-purple-400"
                  />
                  <span>Z 轴镜像</span>
                </label>
                <input
                  type="number"
                  value={symmetry3D.axisZ}
                  onChange={(e) =>
                    updateSymmetry3D({ axisZ: Math.round(Number(e.target.value) || 0) })
                  }
                  className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono text-right text-slate-100"
                />
              </div>
              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                <button
                  onClick={() => {
                    const b = composite.bounds;
                    if (b) {
                      updateSymmetry3D({
                        axisX: Math.round((b.minX + b.maxX) / 2),
                        axisZ: Math.round((b.minZ + b.maxZ) / 2),
                      });
                    }
                  }}
                  className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  对齐建筑中心
                </button>
                <button
                  onClick={() =>
                    updateSymmetry3D({ showPlanes: !symmetry3D.showPlanes })
                  }
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  {symmetry3D.showPlanes ? "隐面" : "显面"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Camera & Lighting Capsule */}
        <div className="relative">
          <button
            onClick={() => setTopPopover((p) => (p === "view" ? null : "view"))}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/85 border border-slate-700/80 text-slate-200 hover:text-white backdrop-blur-xs shadow transition"
            title="切换视角机位与昼夜光照"
          >
            <span>{lightingIcon}</span>
            <span>视角</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {topPopover === "view" && (
            <div className="absolute right-0 top-full mt-1.5 w-48 bg-[#0f172a]/95 border border-slate-700 rounded-lg shadow-2xl p-2 space-y-2 z-40">
              <div className="text-[10px] text-slate-400">昼夜与自发光光照</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "day", label: "☀️白天" },
                    { id: "sunset", label: "🌅黄昏" },
                    { id: "night", label: "🌙夜晚" },
                  ] as { id: LightingPreset; label: string }[]
                ).map((lp) => (
                  <button
                    key={lp.id}
                    onClick={() => setLightingPreset(lp.id)}
                    className={`py-1 rounded text-[10px] transition ${
                      lightingPreset === lp.id
                        ? "bg-amber-500/25 text-amber-200 font-medium border border-amber-400/50"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {lp.label}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                标准机位预设
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: "iso", label: "等轴测" },
                  { id: "top", label: "顶视" },
                  { id: "front", label: "正视" },
                  { id: "right", label: "侧视" },
                  { id: "fit", label: "一键聚焦" },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    onClick={() => {
                      setCameraPreset(
                        btn.id as "iso" | "top" | "front" | "right" | "fit"
                      );
                      setTopPopover(null);
                    }}
                    className="py-1 rounded bg-slate-900 hover:bg-sky-500/25 text-slate-200 hover:text-sky-200 text-[10px] transition"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Top-Center Hover Info Pill */}
      {hoverInfo && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 max-w-[55%] truncate bg-slate-950/85 backdrop-blur-xs border border-sky-500/35 rounded-full px-3 py-1 text-[11px] text-sky-200 shadow-lg">
          {hoverInfo}
        </div>
      )}

      {/* Slim Floating 3D Selection Action Bar + Popover Drawers */}
      {selectionBox && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[94%]"
        >
          {/* Boundary Precision Tune Drawer */}
          {showTuneDrawer && (
            <div className="bg-slate-950/95 border border-emerald-400/50 rounded-lg px-3 py-2 text-[11px] shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
              {(
                [
                  { label: "X", minK: "minX", maxK: "maxX", color: "text-rose-300" },
                  { label: "Y", minK: "minY", maxK: "maxY", color: "text-emerald-300" },
                  { label: "Z", minK: "minZ", maxK: "maxZ", color: "text-sky-300" },
                ] as const
              ).map((ax) => (
                <div key={ax.label} className="flex items-center gap-1 font-mono">
                  <span className={`${ax.color} font-bold`}>{ax.label}:</span>
                  <button
                    onClick={() =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.minK]: selectionBox[ax.minK] - 1,
                      })
                    }
                    className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    value={selectionBox[ax.minK]}
                    onChange={(e) =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.minK]: Math.round(Number(e.target.value) || 0),
                      })
                    }
                    className="w-11 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-center text-slate-100"
                  />
                  <button
                    onClick={() =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.minK]: selectionBox[ax.minK] + 1,
                      })
                    }
                    className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    +
                  </button>
                  <span className="text-slate-500">..</span>
                  <button
                    onClick={() =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.maxK]: selectionBox[ax.maxK] - 1,
                      })
                    }
                    className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    value={selectionBox[ax.maxK]}
                    onChange={(e) =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.maxK]: Math.round(Number(e.target.value) || 0),
                      })
                    }
                    className="w-11 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-center text-slate-100"
                  />
                  <button
                    onClick={() =>
                      useEditorStore.getState().adjustSelectionBounds({
                        [ax.maxK]: selectionBox[ax.maxK] + 1,
                      })
                    }
                    className="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    +
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  useEditorStore.getState().trimSelectionToContent(composite)
                }
                className="px-2 py-0.5 rounded bg-emerald-600/30 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/45"
              >
                贴合方块
              </button>
              <button
                onClick={() =>
                  useEditorStore.getState().adjustSelectionBounds({
                    minX: selectionBox.minX - 1,
                    maxX: selectionBox.maxX + 1,
                    minY: selectionBox.minY - 1,
                    maxY: selectionBox.maxY + 1,
                    minZ: selectionBox.minZ - 1,
                    maxZ: selectionBox.maxZ + 1,
                  })
                }
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                外扩+1
              </button>
            </div>
          )}

          {/* Transform Popover (Rotate, Mirror, Fine Nudge) */}
          {selPopover === "transform" && (
            <div className="bg-slate-950/95 border border-sky-400/50 rounded-lg px-3 py-2 text-[11px] shadow-2xl flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() =>
                  useEditorStore
                    .getState()
                    .transformSelectionInPlace(composite, "rotate_cw")
                }
                className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200"
              >
                旋转 90°
              </button>
              <button
                onClick={() =>
                  useEditorStore
                    .getState()
                    .transformSelectionInPlace(composite, "mirror_x")
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                镜像 X
              </button>
              <button
                onClick={() =>
                  useEditorStore
                    .getState()
                    .transformSelectionInPlace(composite, "mirror_z")
                }
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                镜像 Z
              </button>
              <span className="w-px h-4 bg-slate-700 mx-0.5" />
              {[
                { label: "X-", d: [-1, 0, 0] },
                { label: "X+", d: [1, 0, 0] },
                { label: "Y-", d: [0, -1, 0] },
                { label: "Y+", d: [0, 1, 0] },
                { label: "Z-", d: [0, 0, -1] },
                { label: "Z+", d: [0, 0, 1] },
              ].map((btn) => (
                <button
                  key={btn.label}
                  onClick={(ev) => {
                    const mult = ev.shiftKey ? 5 : 1;
                    useEditorStore
                      .getState()
                      .translateSelection(
                        composite,
                        btn.d[0] * mult,
                        btn.d[1] * mult,
                        btn.d[2] * mult,
                        ev.altKey
                      );
                  }}
                  title="微移 1 格（Shift=5格，Alt=复制平移）"
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[10px]"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}

          {/* More Actions Popover */}
          {selPopover === "more" && (
            <div className="bg-slate-950/95 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] shadow-2xl flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() => {
                  const st = useEditorStore.getState();
                  st.copySelection(composite);
                  st.beginPasteMode();
                  setSelPopover(null);
                }}
                className="px-2 py-1 rounded bg-violet-500/20 hover:bg-violet-500/35 text-violet-200"
              >
                复制并粘贴
              </button>
              <button
                onClick={() => {
                  useEditorStore.getState().setShowReplaceModal(true);
                  setSelPopover(null);
                }}
                className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200"
              >
                批量换材质
              </button>
              <button
                onClick={() => {
                  useEditorStore.getState().extractSelectionToNewLayer(composite);
                  setSelPopover(null);
                }}
                className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200"
              >
                提取为新图层
              </button>
              <button
                onClick={() => {
                  setSelPopover(null);
                  const name = window.prompt("输入要保存的建筑构件名称：", "精选建筑构件");
                  if (name && name.trim()) {
                    useEditorStore
                      .getState()
                      .saveSelectionAsPrefab(composite, name.trim());
                  }
                }}
                className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200"
              >
                存为 Prefab 构件
              </button>
            </div>
          )}

          {/* Primary Compact Pill (only 6 crisp items!) */}
          <div className="flex items-center gap-1 bg-slate-950/92 backdrop-blur-xs border border-yellow-400/50 rounded-full px-3 py-1 text-[11px] shadow-2xl">
            <span className="font-mono text-yellow-300 font-semibold pr-1.5 border-r border-slate-700">
              {selectionBox.maxX - selectionBox.minX + 1}×
              {selectionBox.maxY - selectionBox.minY + 1}×
              {selectionBox.maxZ - selectionBox.minZ + 1}
              {selectionKeys ? ` (${selectionKeys.length})` : ""}
            </span>

            <button
              onClick={() => setShowTuneDrawer((v) => !v)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition ${
                showTuneDrawer
                  ? "bg-emerald-500/25 text-emerald-200"
                  : "text-slate-200 hover:bg-slate-800"
              }`}
              title="精确调整选区 X/Y/Z 边界或贴合内容"
            >
              <SlidersHorizontal className="w-3 h-3 text-emerald-400" />
              <span>微调</span>
            </button>

            <button
              onClick={() => useEditorStore.getState().setShowRandomizeModal(true)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 font-medium transition"
              title="对选中墙体/平面执行同色系材质随机化"
            >
              <Dices className="w-3 h-3" />
              <span>随机</span>
            </button>

            <button
              onClick={() => useEditorStore.getState().setShowArrayModal(true)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-indigo-500/25 text-indigo-200 transition"
              title="线性或 360° 环形阵列复制"
            >
              <CopyPlus className="w-3 h-3" />
              <span>阵列</span>
            </button>

            <button
              onClick={() =>
                setSelPopover((p) => (p === "transform" ? null : "transform"))
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition ${
                selPopover === "transform"
                  ? "bg-sky-500/25 text-sky-200"
                  : "text-slate-200 hover:bg-slate-800"
              }`}
              title="旋转 90° / 镜像 / 步进微移"
            >
              <RotateCw className="w-3 h-3 text-sky-400" />
              <span>变换</span>
            </button>

            <button
              onClick={() => setSelPopover((p) => (p === "more" ? null : "more"))}
              className={`p-1 rounded-full transition ${
                selPopover === "more"
                  ? "bg-slate-700 text-white"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
              title="复制粘贴 / 换材质 / 提为新层 / 存为Prefab"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-3.5 bg-slate-700 mx-0.5" />

            <button
              onClick={() => useEditorStore.getState().deleteSelection()}
              className="p-1 rounded-full text-rose-300 hover:bg-rose-500/25 transition"
              title="删除选区方块 (Delete)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setShowTuneDrawer(false);
                setSelPopover(null);
                useEditorStore.getState().setSelectionBox(null);
              }}
              className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="取消选区 (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating 3D Measure Ruler HUD */}
      {(viewport3DMode === "measure" || measurePointA) && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-12 left-3 bg-slate-950/90 backdrop-blur-xs border border-emerald-500/45 rounded-lg px-3 py-2 text-[11px] shadow-xl space-y-1 max-w-xs"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1 font-semibold text-emerald-300">
              <Ruler className="w-3.5 h-3.5" />
              <span>3D 工程测距尺</span>
            </span>
            <button
              onClick={clearMeasure}
              className="text-[10px] text-slate-400 hover:text-white"
            >
              清除
            </button>
          </div>
          {!measurePointA ? (
            <div className="text-slate-400">请在 3D 场景点击第一个方块 (起点 A)</div>
          ) : !measurePointB ? (
            <div className="font-mono text-emerald-200">
              A({measurePointA.join(", ")}) → 请点击终点 B
            </div>
          ) : (
            (() => {
              const dx = Math.abs(measurePointB[0] - measurePointA[0]);
              const dy = Math.abs(measurePointB[1] - measurePointA[1]);
              const dz = Math.abs(measurePointB[2] - measurePointA[2]);
              const dist = Math.hypot(dx, dy, dz).toFixed(2);
              const elev = (
                (Math.atan2(measurePointB[1] - measurePointA[1], Math.hypot(dx, dz)) * 180) /
                Math.PI
              ).toFixed(1);
              return (
                <div className="space-y-0.5 font-mono text-[10px]">
                  <div className="text-slate-300">
                    A({measurePointA.join(",")}) → B({measurePointB.join(",")})
                  </div>
                  <div className="text-sky-300">
                    ΔX={dx} · ΔY={dy} · ΔZ={dz} (框 {dx + 1}×{dy + 1}×{dz + 1})
                  </div>
                  <div className="text-amber-300">
                    直线距离: {dist} 格 · 仰角: {elev}°
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* Bottom-Left SolidWorks 3D Section View (X/Y/Z) Bar */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-2.5 left-3 flex items-center gap-1.5 bg-slate-950/90 backdrop-blur-xs border border-slate-700/80 rounded-full px-2.5 py-1 text-[11px] shadow"
      >
        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={sliceClip.enabled}
            onChange={(e) => {
              const enabled = e.target.checked;
              const ax = sliceClip.axis ?? "Y";
              const b = composite.bounds;
              const defaultOff = b
                ? ax === "X"
                  ? b.maxX
                  : ax === "Z"
                  ? b.maxZ
                  : b.maxY
                : sliceClip.offset;
              setSliceClip({
                enabled,
                offset: enabled ? Math.min(sliceClip.offset, defaultOff) : sliceClip.offset,
                maxY: enabled && ax === "Y" ? Math.min(sliceClip.maxY, defaultOff) : sliceClip.maxY,
              });
            }}
            className="accent-cyan-400"
          />
          <span className={sliceClip.enabled ? "text-cyan-300 font-medium" : ""}>
            剖面视图
          </span>
        </label>
        {sliceClip.enabled && (
          <>
            <div className="flex items-center gap-0.5 bg-slate-900 rounded p-0.5 border border-slate-700">
              {(["X", "Y", "Z"] as DatumAxis[]).map((ax) => (
                <button
                  key={ax}
                  onClick={() => {
                    const b = composite.bounds;
                    const mid = b
                      ? Math.round(
                          ax === "X"
                            ? (b.minX + b.maxX) / 2
                            : ax === "Z"
                            ? (b.minZ + b.maxZ) / 2
                            : (b.minY + b.maxY) / 2
                        )
                      : 0;
                    setSliceClip({ axis: ax, offset: mid, maxY: ax === "Y" ? mid : sliceClip.maxY });
                  }}
                  className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                    (sliceClip.axis ?? "Y") === ax
                      ? "bg-cyan-500/30 text-cyan-200"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {ax}
                </button>
              ))}
            </div>
            <button
              onClick={() => setSliceClip({ offset: (sliceClip.offset ?? sliceClip.maxY) - 1 })}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[10px]"
            >
              -1
            </button>
            <input
              type="range"
              min={
                composite.bounds
                  ? (sliceClip.axis ?? "Y") === "X"
                    ? composite.bounds.minX - 1
                    : (sliceClip.axis ?? "Y") === "Z"
                    ? composite.bounds.minZ - 1
                    : composite.bounds.minY - 1
                  : -20
              }
              max={
                composite.bounds
                  ? (sliceClip.axis ?? "Y") === "X"
                    ? composite.bounds.maxX
                    : (sliceClip.axis ?? "Y") === "Z"
                    ? composite.bounds.maxZ
                    : composite.bounds.maxY
                  : 32
              }
              value={sliceClip.offset ?? sliceClip.maxY}
              onChange={(e) => setSliceClip({ offset: Number(e.target.value) })}
              className="w-24 accent-cyan-400"
            />
            <button
              onClick={() => setSliceClip({ offset: (sliceClip.offset ?? sliceClip.maxY) + 1 })}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-[10px]"
            >
              +1
            </button>
            <button
              onClick={() => setSliceClip({ invert: !sliceClip.invert })}
              title="反转剖切方向"
              className={`px-1.5 py-0.5 rounded border text-[10px] ${
                sliceClip.invert
                  ? "bg-amber-500/25 border-amber-400 text-amber-200"
                  : "bg-slate-800 border-slate-700 text-slate-300"
              }`}
            >
              反向
            </button>
            <span className="font-mono text-cyan-300 text-[10px]">
              {sliceClip.axis ?? "Y"}
              {sliceClip.invert ? "≥" : "≤"}
              {sliceClip.offset ?? sliceClip.maxY}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
