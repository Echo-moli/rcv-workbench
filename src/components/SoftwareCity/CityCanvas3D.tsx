import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ApiEndpoint, MiniProgramModule } from '../../types/rcv';
import {
  CATEGORY_COLORS,
  computeCityLayout,
  getModuleColor,
  getTierLabel,
  type CityColorMode,
} from './cityLayout';

interface CityCanvas3DProps {
  modules: MiniProgramModule[];
  apiEndpoints: ApiEndpoint[];
  selectedModuleId: string | null;
  selectedApiId: string | null;
  fogOfWarEnabled: boolean;
  illuminatedModuleIds: Set<string>;
  illuminatedApiIds: Set<string>;
  colorMode: CityColorMode;
  themeMode: 'dark' | 'light';
  simpleMode: boolean;
  autoRotate: boolean;
  showArcs: boolean;
  resetSignal: number;
  onSelectModule: (moduleId: string) => void;
  onSelectApi: (apiId: string) => void;
}

interface HoverInfo {
  kind: 'module' | 'api';
  x: number;
  y: number;
  module?: MiniProgramModule;
  api?: ApiEndpoint;
}

interface BuildingHandle {
  module: MiniProgramModule;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  capMesh: THREE.Mesh;
  capMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  topY: number;
  x: number;
  z: number;
}

interface ApiHandle {
  api: ApiEndpoint;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  pos: THREE.Vector3;
  baseColorInt: number;
}

interface ArcHandle {
  moduleId: string;
  apiId: string;
  lineMat: THREE.LineBasicMaterial;
  pulseMesh: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
  curve: THREE.QuadraticBezierCurve3;
  phase: number;
  speed: number;
}

function createDistrictLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  isLight: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Pill backdrop adapted to dark/light architectural studio theme
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(7, 11, 20, 0.78)';
    ctx.strokeStyle = isLight ? `${accentHex}CC` : `${accentHex}88`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(10, 14, 492, 100, 18);
    ctx.fill();
    ctx.stroke();

    // Accent indicator bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 34, 8, 60);

    // Main label
    ctx.fillStyle = isLight ? '#0F172A' : '#F1F5F9';
    ctx.font = 'bold 34px "Inter", "Noto Sans SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 54, 52);

    // Subtitle
    ctx.fillStyle = isLight ? '#334155' : accentHex;
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, 54, 88);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export const CityCanvas3D: React.FC<CityCanvas3DProps> = ({
  modules,
  apiEndpoints,
  selectedModuleId,
  selectedApiId,
  fogOfWarEnabled,
  illuminatedModuleIds,
  illuminatedApiIds,
  colorMode,
  themeMode,
  simpleMode,
  autoRotate,
  showArcs,
  resetSignal,
  onSelectModule,
  onSelectApi,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const layout = useMemo(() => computeCityLayout(modules, apiEndpoints), [modules, apiEndpoints]);

  // Refs to keep animation loop & event handlers synced without rebuilding WebGL scene
  const hoveredModuleIdRef = useRef<string | null>(null);
  const hoveredApiIdRef = useRef<string | null>(null);
  const selectedModuleIdRef = useRef<string | null>(selectedModuleId);
  const selectedApiIdRef = useRef<string | null>(selectedApiId);
  const fogOfWarRef = useRef<boolean>(fogOfWarEnabled);
  const illuminatedModulesRef = useRef<Set<string>>(illuminatedModuleIds);
  const illuminatedApisRef = useRef<Set<string>>(illuminatedApiIds);
  const colorModeRef = useRef<CityColorMode>(colorMode);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const showArcsRef = useRef<boolean>(showArcs);
  const onSelectModuleRef = useRef(onSelectModule);
  const onSelectApiRef = useRef(onSelectApi);

  selectedModuleIdRef.current = selectedModuleId;
  selectedApiIdRef.current = selectedApiId;
  fogOfWarRef.current = fogOfWarEnabled;
  illuminatedModulesRef.current = illuminatedModuleIds;
  illuminatedApisRef.current = illuminatedApiIds;
  colorModeRef.current = colorMode;
  autoRotateRef.current = autoRotate;
  showArcsRef.current = showArcs;
  onSelectModuleRef.current = onSelectModule;
  onSelectApiRef.current = onSelectApi;

  // Camera spherical state stored in ref for reset button support
  const orbitRef = useRef({
    theta: 0.62,
    phi: 0.94,
    radius: 21.5,
    targetTheta: 0.62,
    targetPhi: 0.94,
    targetRadius: 21.5,
    targetCenter: new THREE.Vector3(0.4, 0.8, -0.4),
  });

  // Reset camera smoothly when resetSignal increments
  useEffect(() => {
    if (resetSignal === 0) return;
    orbitRef.current.targetTheta = 0.62;
    orbitRef.current.targetPhi = 0.94;
    orbitRef.current.targetRadius = 21.5;
  }, [resetSignal]);

  // Handles ref for reactive style updates
  const sceneHandlesRef = useRef<{
    buildings: BuildingHandle[];
    apis: ApiHandle[];
    arcs: ArcHandle[];
    selectionBeacon: THREE.Mesh | null;
    fogRingMat: THREE.MeshBasicMaterial | null;
    applyVisualState: () => void;
  }>({
    buildings: [],
    apis: [],
    arcs: [],
    selectionBeacon: null,
    fogRingMat: null,
    applyVisualState: () => {},
  });

  // Trigger visual state refresh when React props change
  useEffect(() => {
    sceneHandlesRef.current.applyVisualState();
  }, [selectedModuleId, selectedApiId, fogOfWarEnabled, illuminatedModuleIds, illuminatedApiIds, colorMode, showArcs]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;

    const isLight = themeMode === 'light';

    // 1. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: !isLight,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isLight ? 1.05 : 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Scene & Camera
    const scene = new THREE.Scene();
    if (isLight) {
      scene.background = new THREE.Color(0xf1f5f9);
      scene.fog = new THREE.FogExp2(0xf1f5f9, 0.013);
    } else {
      scene.fog = new THREE.FogExp2(0x070b14, 0.018);
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);

    // 3. Lighting (Deep-space obsidian vs architectural light studio)
    const ambientLight = new THREE.AmbientLight(isLight ? 0xffffff : 0x94a3b8, isLight ? 0.95 : 0.72);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(
      isLight ? 0xf8fafc : 0x38bdf8,
      isLight ? 0xcbd5e1 : 0x0f172a,
      isLight ? 0.75 : 0.55
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, isLight ? 1.05 : 1.15);
    keyLight.position.set(14, 24, 16);
    scene.add(keyLight);

    const rimAmber = new THREE.PointLight(0xf59e0b, isLight ? 0.6 : 1.6, 38);
    rimAmber.position.set(12, 9, -10);
    scene.add(rimAmber);

    const rimCyan = new THREE.PointLight(0x06b6d4, isLight ? 0.6 : 1.6, 38);
    rimCyan.position.set(-12, 8, 10);
    scene.add(rimCyan);

    // 4. Floor Telemetry Grid & Radar Rings
    const gridHelper = new THREE.GridHelper(
      34,
      34,
      isLight ? 0x94a3b8 : 0x1e293b,
      isLight ? 0xcbd5e1 : 0x0f172a
    );
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);

    const radarRingGeo = new THREE.RingGeometry(10.8, 10.92, 96);
    const radarRingMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0x0284c7 : 0x06b6d4,
      transparent: true,
      opacity: isLight ? 0.25 : 0.16,
      side: THREE.DoubleSide,
    });
    const radarRing = new THREE.Mesh(radarRingGeo, radarRingMat);
    radarRing.rotation.x = -Math.PI / 2;
    radarRing.position.set(0.4, 0.01, -0.5);
    scene.add(radarRing);

    // Subtle Fog of War atmospheric ring
    const fogRingGeo = new THREE.RingGeometry(0.1, 15.5, 64);
    const fogRingMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xe2e8f0 : 0x0b1222,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fogRing = new THREE.Mesh(fogRingGeo, fogRingMat);
    fogRing.rotation.x = -Math.PI / 2;
    fogRing.position.set(0.4, 0.24, -0.5);
    scene.add(fogRing);

    // 5. District Platforms & Labels
    layout.districts.forEach((d) => {
      const plinthGeo = new THREE.BoxGeometry(d.width, 0.22, d.depth);
      const plinthMat = new THREE.MeshStandardMaterial({
        color: isLight ? 0xffffff : 0x0d1526,
        roughness: isLight ? 0.72 : 0.55,
        metalness: isLight ? 0.12 : 0.45,
        emissive: d.accentInt,
        emissiveIntensity: isLight ? 0.03 : 0.07,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(d.centerX, 0.09, d.centerZ);
      scene.add(plinth);

      // Glowing perimeter frame
      const edgesGeo = new THREE.EdgesGeometry(plinthGeo);
      const edgesMat = new THREE.LineBasicMaterial({
        color: d.accentInt,
        transparent: true,
        opacity: isLight ? 0.85 : 0.55,
      });
      const edges = new THREE.LineSegments(edgesGeo, edgesMat);
      edges.position.copy(plinth.position);
      scene.add(edges);

      // Crisp blueprint label plaque on the front edge of the district
      const labelTex = createDistrictLabelTexture(d.label, d.enLabel, d.accentHex, isLight);
      const labelW = Math.min(d.width * 0.84, 3.8);
      const labelH = labelW * 0.25;
      const labelGeo = new THREE.PlaneGeometry(labelW, labelH);
      const labelMat = new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.rotation.x = -Math.PI / 2;
      labelMesh.position.set(d.centerX, 0.215, d.centerZ + d.depth / 2 + labelH * 0.45);
      scene.add(labelMesh);
    });

    // 6. Buildings
    const pickableMeshes: THREE.Object3D[] = [];
    const buildingHandles: BuildingHandle[] = [];
    const buildingById = new Map<string, BuildingHandle>();

    layout.buildings.forEach((b) => {
      // Stepped foundation pedestal
      const baseGeo = new THREE.BoxGeometry(b.width + 0.14, 0.14, b.depth + 0.14);
      const baseMat = new THREE.MeshStandardMaterial({
        color: isLight ? 0xe2e8f0 : 0x131d33,
        roughness: 0.6,
        metalness: isLight ? 0.15 : 0.5,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.set(b.x, 0.27, b.z);
      scene.add(baseMesh);

      // Main architectural tower
      const bodyGeo = new THREE.BoxGeometry(b.width, b.height, b.depth);
      const initialColor = getModuleColor(b.module, colorModeRef.current).int;
      const bodyMat = new THREE.MeshStandardMaterial({
        color: initialColor,
        roughness: 0.32,
        metalness: 0.35,
        emissive: initialColor,
        emissiveIntensity: 0.24,
        transparent: true,
        opacity: 0.94,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      const centerY = 0.34 + b.height / 2;
      bodyMesh.position.set(b.x, centerY, b.z);
      bodyMesh.userData = { kind: 'module', moduleId: b.module.id, module: b.module };
      scene.add(bodyMesh);
      pickableMeshes.push(bodyMesh);

      // Crisp architectural edge highlight
      const edgeGeo = new THREE.EdgesGeometry(bodyGeo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.24,
      });
      const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLine.position.copy(bodyMesh.position);
      scene.add(edgeLine);

      // Rooftop cap plate
      const capGeo = new THREE.BoxGeometry(b.width * 0.86, 0.08, b.depth * 0.86);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: initialColor,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.6,
        transparent: true,
        opacity: 0.95,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      const topY = 0.34 + b.height;
      capMesh.position.set(b.x, topY + 0.04, b.z);
      capMesh.userData = { kind: 'module', moduleId: b.module.id, module: b.module };
      scene.add(capMesh);
      pickableMeshes.push(capMesh);

      const handle: BuildingHandle = {
        module: b.module,
        bodyMesh,
        bodyMat,
        capMesh,
        capMat,
        edgeMat,
        topY: topY + 0.08,
        x: b.x,
        z: b.z,
      };
      buildingHandles.push(handle);
      buildingById.set(b.module.id, handle);
    });

    // 7. Hovering Selection Beacon Ring
    const beaconGeo = new THREE.TorusGeometry(0.68, 0.045, 12, 36);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.92,
    });
    const selectionBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    selectionBeacon.rotation.x = Math.PI / 2;
    selectionBeacon.visible = false;
    scene.add(selectionBeacon);

    // 8. API Relay Arc & Beacon Crystals
    const apiHandles: ApiHandle[] = [];
    const apiById = new Map<string, ApiHandle>();

    if (layout.apiBeacons.length > 1) {
      const arcPoints = layout.apiBeacons.map((a) => new THREE.Vector3(a.x, 0.14, a.z));
      const relayCurve = new THREE.CatmullRomCurve3(arcPoints);
      const relayGeo = new THREE.BufferGeometry().setFromPoints(relayCurve.getPoints(48));
      const relayMat = new THREE.LineBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.32,
      });
      scene.add(new THREE.Line(relayGeo, relayMat));
    }

    layout.apiBeacons.forEach((a) => {
      // Slender vertical pedestal beam
      const pillarGeo = new THREE.CylinderGeometry(0.03, 0.05, a.y - 0.14, 8);
      const pillarMat = new THREE.MeshBasicMaterial({
        color: a.colorInt,
        transparent: true,
        opacity: 0.35,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(a.x, (a.y + 0.14) / 2, a.z);
      scene.add(pillar);

      // Floating Octahedron API Node
      const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
      const crystalMat = new THREE.MeshStandardMaterial({
        color: a.colorInt,
        emissive: a.colorInt,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.7,
        transparent: true,
        opacity: 0.92,
      });
      const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
      crystalMesh.position.set(a.x, a.y, a.z);
      crystalMesh.userData = { kind: 'api', apiId: a.api.id, api: a.api };
      scene.add(crystalMesh);
      pickableMeshes.push(crystalMesh);

      // Halo ring
      const ringGeo = new THREE.RingGeometry(0.42, 0.48, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: a.colorInt,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.set(a.x, a.y, a.z);
      scene.add(ringMesh);

      const handle: ApiHandle = {
        api: a.api,
        mesh: crystalMesh,
        mat: crystalMat,
        ringMesh,
        ringMat,
        pos: new THREE.Vector3(a.x, a.y, a.z),
        baseColorInt: a.colorInt,
      };
      apiHandles.push(handle);
      apiById.set(a.api.id, handle);
    });

    // 9. Animated 3D Curved Flight-Path Arcs (Module -> API)
    const arcHandles: ArcHandle[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.095, 10, 10);

    layout.buildings.forEach((b, bIdx) => {
      const bHandle = buildingById.get(b.module.id);
      if (!bHandle) return;
      b.module.apiIds.forEach((apiId, aIdx) => {
        const apiHandle = apiById.get(apiId);
        if (!apiHandle) return;

        const start = new THREE.Vector3(bHandle.x, bHandle.topY, bHandle.z);
        const end = apiHandle.pos.clone();
        const mid = start.clone().lerp(end, 0.5);
        const dist = start.distanceTo(end);
        mid.y = Math.max(start.y, end.y) + Math.min(4.2, 1.3 + dist * 0.22);

        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(32);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.14,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        scene.add(line);

        const pulseMat = new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.9,
        });
        const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
        pulseMesh.visible = false;
        scene.add(pulseMesh);

        arcHandles.push({
          moduleId: b.module.id,
          apiId,
          lineMat,
          pulseMesh,
          pulseMat,
          curve,
          phase: ((bIdx * 7 + aIdx * 13) % 100) / 100,
          speed: 0.24 + ((bIdx + aIdx) % 4) * 0.05,
        });
      });
    });

    // 10. Visual State Synchronization Function
    const applyVisualState = () => {
      const selModId = selectedModuleIdRef.current;
      const selApiId = selectedApiIdRef.current;
      const hovModId = hoveredModuleIdRef.current;
      const hovApiId = hoveredApiIdRef.current;
      const fog = fogOfWarRef.current;
      const litMods = illuminatedModulesRef.current;
      const litApis = illuminatedApisRef.current;
      const mode = colorModeRef.current;
      const arcsOn = showArcsRef.current;

      fogRingMat.opacity = fog ? 0.34 : 0;

      // Update buildings
      let selectedHandle: BuildingHandle | null = null;
      buildingHandles.forEach((h) => {
        const isSelected = h.module.id === selModId;
        const isHovered = h.module.id === hovModId;
        const isLit = !fog || litMods.has(h.module.id);
        const baseColor = getModuleColor(h.module, mode).int;

        if (isSelected) selectedHandle = h;

        if (fog && !isLit) {
          // Dormant branch in Fog of War
          h.bodyMat.color.setHex(isLight ? 0xcbd5e1 : 0x1e293b);
          h.bodyMat.emissive.setHex(isLight ? 0x94a3b8 : 0x0f172a);
          h.bodyMat.emissiveIntensity = isSelected || isHovered ? 0.2 : 0.03;
          h.bodyMat.opacity = isSelected || isHovered ? 0.62 : isLight ? 0.34 : 0.22;

          h.capMat.color.setHex(isLight ? 0x94a3b8 : 0x334155);
          h.capMat.emissive.setHex(isLight ? 0x94a3b8 : 0x1e293b);
          h.capMat.emissiveIntensity = 0.05;
          h.capMat.opacity = 0.32;

          h.edgeMat.color.setHex(isSelected ? 0xd97706 : isLight ? 0x94a3b8 : 0x334155);
          h.edgeMat.opacity = isSelected ? 0.8 : isLight ? 0.35 : 0.14;
        } else {
          // Illuminated or normal mode
          h.bodyMat.color.setHex(baseColor);
          h.bodyMat.emissive.setHex(isSelected ? 0xf59e0b : baseColor);
          h.bodyMat.emissiveIntensity = isLight
            ? isSelected
              ? 0.28
              : isHovered
                ? 0.2
                : 0.08
            : isSelected
              ? 0.52
              : isHovered
                ? 0.42
                : fog
                  ? 0.36
                  : 0.22;
          h.bodyMat.opacity = 0.94;

          h.capMat.color.setHex(isSelected ? 0xfef3c7 : 0xf8fafc);
          h.capMat.emissive.setHex(isSelected ? 0xf59e0b : baseColor);
          h.capMat.emissiveIntensity = isLight ? (isSelected ? 0.5 : 0.22) : isSelected ? 0.95 : fog ? 0.8 : 0.55;
          h.capMat.opacity = 0.96;

          h.edgeMat.color.setHex(isSelected ? 0xd97706 : isHovered ? 0x0284c7 : isLight ? 0x334155 : 0xe2e8f0);
          h.edgeMat.opacity = isSelected ? 0.95 : isHovered ? 0.78 : isLight ? 0.35 : 0.24;
        }
      });

      if (selectedHandle) {
        const sh = selectedHandle as BuildingHandle;
        selectionBeacon.visible = true;
        selectionBeacon.position.set(sh.x, sh.topY + 0.38, sh.z);
      } else {
        selectionBeacon.visible = false;
      }

      // Update API beacons
      apiHandles.forEach((a) => {
        const isSelected = a.api.id === selApiId;
        const isHovered = a.api.id === hovApiId;
        const isLit = !fog || litApis.has(a.api.id);

        if (fog && !isLit) {
          a.mat.color.setHex(0x334155);
          a.mat.emissive.setHex(0x0f172a);
          a.mat.emissiveIntensity = 0.1;
          a.mat.opacity = 0.25;
          a.ringMat.opacity = 0.1;
        } else {
          a.mat.color.setHex(isSelected ? 0xf59e0b : a.baseColorInt);
          a.mat.emissive.setHex(isSelected ? 0xf59e0b : a.baseColorInt);
          a.mat.emissiveIntensity = isSelected ? 1.0 : isHovered ? 0.85 : 0.6;
          a.mat.opacity = 0.95;
          a.ringMat.color.setHex(isSelected ? 0xf59e0b : a.baseColorInt);
          a.ringMat.opacity = isSelected ? 0.9 : 0.45;
        }
      });

      // Update 3D flight-path arcs
      arcHandles.forEach((arc) => {
        if (!arcsOn) {
          arc.lineMat.opacity = 0;
          arc.pulseMesh.visible = false;
          return;
        }

        const involvesSelected =
          arc.moduleId === selModId || arc.apiId === selApiId || arc.moduleId === hovModId || arc.apiId === hovApiId;
        const isLitInFog = fog && litMods.has(arc.moduleId) && litApis.has(arc.apiId);

        if (involvesSelected) {
          arc.lineMat.color.setHex(isLight ? 0xd97706 : 0xf59e0b);
          arc.lineMat.opacity = 0.9;
          arc.pulseMat.color.setHex(isLight ? 0xb45309 : 0xfde68a);
          arc.pulseMesh.visible = true;
        } else if (isLitInFog) {
          arc.lineMat.color.setHex(isLight ? 0x0284c7 : 0x06b6d4);
          arc.lineMat.opacity = isLight ? 0.65 : 0.52;
          arc.pulseMat.color.setHex(isLight ? 0x0369a1 : 0x67e8f9);
          arc.pulseMesh.visible = true;
        } else if (fog) {
          arc.lineMat.color.setHex(isLight ? 0x94a3b8 : 0x334155);
          arc.lineMat.opacity = 0.04;
          arc.pulseMesh.visible = false;
        } else {
          arc.lineMat.color.setHex(isLight ? 0x0284c7 : 0x06b6d4);
          arc.lineMat.opacity = isLight ? 0.2 : 0.1;
          arc.pulseMesh.visible = false;
        }
      });
    };

    sceneHandlesRef.current = {
      buildings: buildingHandles,
      apis: apiHandles,
      arcs: arcHandles,
      selectionBeacon,
      fogRingMat,
      applyVisualState,
    };

    applyVisualState();

    // 11. Pointer & Orbit Interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const domEl = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      dragDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      domEl.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = domEl.getBoundingClientRect();
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        dragDistance += Math.hypot(dx, dy);
        lastX = e.clientX;
        lastY = e.clientY;

        orbitRef.current.targetTheta -= dx * 0.0065;
        // Constrained polar angle so users never flip underground or get lost
        orbitRef.current.targetPhi = Math.max(
          0.32,
          Math.min(1.32, orbitRef.current.targetPhi - dy * 0.0055)
        );
        return;
      }

      // Hover raycasting
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickableMeshes, false);

      if (hits.length > 0) {
        const ud = hits[0].object.userData as {
          kind: 'module' | 'api';
          moduleId?: string;
          module?: MiniProgramModule;
          apiId?: string;
          api?: ApiEndpoint;
        };
        domEl.style.cursor = 'pointer';
        if (ud.kind === 'module' && ud.moduleId && ud.module) {
          const changed = hoveredModuleIdRef.current !== ud.moduleId || hoveredApiIdRef.current !== null;
          hoveredModuleIdRef.current = ud.moduleId;
          hoveredApiIdRef.current = null;
          if (changed) applyVisualState();
          setHoverInfo({
            kind: 'module',
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            module: ud.module,
          });
        } else if (ud.kind === 'api' && ud.apiId && ud.api) {
          const changed = hoveredApiIdRef.current !== ud.apiId || hoveredModuleIdRef.current !== null;
          hoveredApiIdRef.current = ud.apiId;
          hoveredModuleIdRef.current = null;
          if (changed) applyVisualState();
          setHoverInfo({
            kind: 'api',
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            api: ud.api,
          });
        }
      } else {
        domEl.style.cursor = 'grab';
        if (hoveredModuleIdRef.current !== null || hoveredApiIdRef.current !== null) {
          hoveredModuleIdRef.current = null;
          hoveredApiIdRef.current = null;
          applyVisualState();
        }
        setHoverInfo(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging) {
        isDragging = false;
        try {
          domEl.releasePointerCapture(e.pointerId);
        } catch {
          // ignore if capture already lost
        }
      }
      // Only treat as click selection if user did not drag orbit
      if (dragDistance < 6) {
        const rect = domEl.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(pickableMeshes, false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData as {
            kind: 'module' | 'api';
            moduleId?: string;
            apiId?: string;
          };
          if (ud.kind === 'module' && ud.moduleId) {
            onSelectModuleRef.current(ud.moduleId);
          } else if (ud.kind === 'api' && ud.apiId) {
            onSelectApiRef.current(ud.apiId);
          }
        }
      }
    };

    const onPointerLeave = () => {
      isDragging = false;
      if (hoveredModuleIdRef.current !== null || hoveredApiIdRef.current !== null) {
        hoveredModuleIdRef.current = null;
        hoveredApiIdRef.current = null;
        applyVisualState();
      }
      setHoverInfo(null);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbitRef.current.targetRadius = Math.max(
        11.5,
        Math.min(34, orbitRef.current.targetRadius + e.deltaY * 0.014)
      );
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    // 12. ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // 13. Animation Loop
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      if (autoRotateRef.current && !isDragging) {
        orbitRef.current.targetTheta += delta * 0.16;
      }

      // Smooth spherical damping
      const o = orbitRef.current;
      o.theta += (o.targetTheta - o.theta) * 0.09;
      o.phi += (o.targetPhi - o.phi) * 0.09;
      o.radius += (o.targetRadius - o.radius) * 0.1;

      const sinPhi = Math.sin(o.phi);
      camera.position.set(
        o.targetCenter.x + o.radius * sinPhi * Math.sin(o.theta),
        o.targetCenter.y + o.radius * Math.cos(o.phi),
        o.targetCenter.z + o.radius * sinPhi * Math.cos(o.theta)
      );
      camera.lookAt(o.targetCenter);

      // Gentle beacon pulse
      if (selectionBeacon.visible) {
        const pulseScale = 1 + Math.sin(elapsed * 3.8) * 0.12;
        selectionBeacon.scale.set(pulseScale, pulseScale, 1);
        selectionBeacon.rotation.z = elapsed * 0.8;
      }

      // Gentle API crystal spin
      apiHandles.forEach((a, idx) => {
        a.mesh.rotation.y = elapsed * 0.9 + idx * 0.4;
        a.mesh.position.y = a.pos.y + Math.sin(elapsed * 2 + idx) * 0.07;
      });

      // Animate glowing energy pulses along active 3D flight-path arcs
      arcHandles.forEach((arc) => {
        if (!arc.pulseMesh.visible) return;
        const t = (elapsed * arc.speed + arc.phase) % 1;
        arc.curve.getPoint(t, arc.pulseMesh.position);
      });

      renderer.render(scene, camera);
    };

    animate();

    // 14. Clean WebGL Disposal on Unmount
    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('wheel', onWheel);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          const mat = obj.material;
          const disposeMat = (m: THREE.Material) => {
            if ('map' in m && m.map instanceof THREE.Texture) {
              m.map.dispose();
            }
            m.dispose();
          };
          if (Array.isArray(mat)) {
            mat.forEach(disposeMat);
          } else if (mat) {
            disposeMat(mat);
          }
        }
      });

      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [layout, themeMode]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl">
      <div ref={containerRef} className="h-full w-full select-none" />

      {/* Raycasting Floating Tooltip */}
      {hoverInfo && (
        <div
          className="glass-panel pointer-events-none absolute z-20 w-64 rounded-xl p-3 text-xs shadow-2xl"
          style={{
            left: Math.min(hoverInfo.x + 16, (containerRef.current?.clientWidth ?? 600) - 272),
            top: Math.max(12, hoverInfo.y - 16),
          }}
        >
          {hoverInfo.kind === 'module' && hoverInfo.module && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase"
                  style={{
                    backgroundColor: `${CATEGORY_COLORS[hoverInfo.module.category].hex}22`,
                    color: CATEGORY_COLORS[hoverInfo.module.category].hex,
                  }}
                >
                  {hoverInfo.module.category}
                </span>
                {fogOfWarEnabled && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                      illuminatedModuleIds.has(hoverInfo.module.id)
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {illuminatedModuleIds.has(hoverInfo.module.id) ? '主路已点亮' : '迷雾沉睡'}
                  </span>
                )}
              </div>
              <div className="mt-1.5 truncate font-mono text-xs font-semibold text-slate-100">
                {hoverInfo.module.name}
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-950/60 p-1.5 font-mono text-[10px]">
                <div>
                  <span className="text-slate-500">{simpleMode ? '行数 ' : 'LOC '}</span>
                  <span className="text-slate-200">{hoverInfo.module.loc}</span>
                </div>
                <div>
                  <span className="text-slate-500">{simpleMode ? '分支 ' : 'CC '}</span>
                  <span className="text-cyan-300">{hoverInfo.module.complexity}</span>
                </div>
                <div>
                  <span className="text-slate-500">{simpleMode ? '可信 ' : 'CONF '}</span>
                  <span className="text-emerald-300">{Math.round(hoverInfo.module.confidence * 100)}%</span>
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>{getTierLabel(hoverInfo.module.heightTier)}</span>
                <span className="text-amber-300">点击选中联动</span>
              </div>
            </>
          )}

          {hoverInfo.kind === 'api' && hoverInfo.api && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {hoverInfo.api.method}
                </span>
                <span className="text-[10px] text-slate-400">{simpleMode ? '后端接口节点' : 'API 契约信标'}</span>
              </div>
              <div className="mt-1 truncate font-mono text-xs font-semibold text-slate-100">
                {hoverInfo.api.path}
              </div>
              <div className="mt-1 text-[11px] text-slate-300">{hoverInfo.api.summary}</div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>置信度 {Math.round(hoverInfo.api.confidence * 100)}%</span>
                <span className="text-amber-300">点击查看关联模块</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
