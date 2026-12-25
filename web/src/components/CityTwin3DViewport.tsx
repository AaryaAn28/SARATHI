import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Loader2, RotateCcw, Sun } from 'lucide-react';
import { CityTwin, SimulationResult } from '../lib/api';
import {
  createAtmosphericCloudSkyMaterial,
  createFresnelShieldMaterial,
  createPhotoscannedRockPbrTextures,
  createPorosityWoodPbrTextures,
  createProceduralBuildingFacadeTexture,
  createRiverWaterMaterial,
  createRoadHeightMapTexture,
  createSunHaloTexture,
  createWaterRippleNormalMap,
  loadRealAsphaltTextures,
  loadRealTerrainTextures,
} from '../lib/cityTextures';
import {
  applyClearcoatFlakeMaterial,
  buildFractalLightningBolt,
  chainOnBeforeCompile,
  createGerstnerOceanMaterial,
  createGodRayShaftMaterial,
  createGpuRainParticleSystem,
  createGpuWindParticleSystem,
  createHeatHazeMaterial,
  createPhotoscannedRockGeometry,
  createSimulatedClothMaterial,
  createVehicleMotionTrailMaterial,
  createVolumetricSmokeMaterial,
  createVoronoiFracturedBuilding,
  injectLeafTranslucencySSS,
  injectParallaxOcclusionAndWetness,
  sampleVesselBuoyancy,
  solveTwoBoneIK,
  type VoronoiFragmentAnim,
} from '../lib/studioRealism';
import { soundEngine } from '../lib/soundEngine';

export type ColorFilterMode = 'classic' | 'vivid' | 'satellite' | 'contrast';
export type ViewportFloodOrigin =
  | 'rain_thunder'
  | 'coastal_tsunami'
  | 'cyclone'
  | 'earthquake'
  | 'east_river'
  | 'west_river'
  | 'north_surge'
  | 'random';

export interface ClickedBuildingInfo {
  name: string;
  category: string;
  roofType: string;
  heightM: number;
  floors: number;
  groundElevM: number;
  lon: number;
  lat: number;
  wx: number;
  wy: number;
  wz: number;
  nearestNodeId: string | null;
  nearestNodeName: string | null;
}

export interface CityTwin3DHandle {
  resetCamera: () => void;
  setPreset: (preset: 'iso' | 'top' | 'lowland' | 'horizon') => void;
  focusNode: (nodeId: string) => void;
  focusWorldPoint: (lon: number, lat: number, elevM?: number, dist?: number, azimuthRad?: number, immediate?: boolean) => void;
  focusCollapsedBuilding: (index?: number) => void;
  nudgeCamera: (action: 'zoom_in' | 'zoom_out' | 'rotate_left' | 'rotate_right' | 'pan_up' | 'pan_down') => void;
  capturePng: () => string | null;
  getCanvas: () => HTMLCanvasElement | null;
}

interface Props {
  twin: CityTwin;
  simulation: SimulationResult | null;
  aiPrediction: any | null;
  optimization: any | null;
  viewMode: 'cascade' | 'ai_risk' | 'after_opt' | 'recovery';
  activeStepFilter: number | 'all' | 'recovery';
  activeSequenceState?: number;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onSelectBuilding?: (building: ClickedBuildingInfo | null) => void;
  floodWaterLevelM: number;
  floodSurgeM: number;
  showTerrain: boolean;
  showBuildings: boolean;
  showRoads: boolean;
  showWaterways: boolean;
  showPopHeatmap: boolean;
  showArcs: boolean;
  showFloodPlane: boolean;
  isLight?: boolean;
  busyLabel?: string | null;
  colorFilter?: ColorFilterMode;
  onColorFilterChange?: (mode: ColorFilterMode) => void;
  floodOrigin?: ViewportFloodOrigin;
  continuousProgress?: number | null;
  showRain?: boolean;
  showHelicopters?: boolean;
  droneActive?: boolean;
  isFullscreen?: boolean;
  hideHudOverlays?: boolean;
  activeNetworkFilter?: string;
  onNetworkFilterChange?: (mode: string) => void;
  onCameraPresetChange?: (preset: 'iso' | 'top' | 'lowland' | 'horizon') => void;
  onTripleTapFullscreen?: () => void;
}

interface PulsePacket {
  curve: THREE.QuadraticBezierCurve3;
  mesh: THREE.Mesh;
  speed: number;
  phase: number;
}

interface TrafficAgent {
  group: THREE.Object3D;
  points: THREE.Vector3[];
  speed: number;
  phase: number;
  isLoop?: boolean;
}

const BASE_WORLD_SPAN = 960;
const GLB_TEMPLATE_CACHE = new Map<string, THREE.Group>();

const GLB_KEYS = [
  'building_residential',
  'building_commercial',
  'building_civic',
  'infra_hospital',
  'infra_substation',
  'infra_power_plant',
  'infra_water_treatment',
  'infra_water_pump',
  'infra_drainage',
  'infra_telecom',
  'infra_fire_station',
  'infra_fuel_depot',
  'infra_bridge',
  'prop_streetlight',
  'vehicle_sedan',
  'vehicle_suv',
  'vehicle_ambulance',
  'vehicle_firetruck',
  'vehicle_bus',
  'foliage_tree',
] as const;

export const CityTwin3DViewport = forwardRef<CityTwin3DHandle, Props>(function CityTwin3DViewport(
  {
    twin,
    simulation,
    aiPrediction,
    optimization,
    viewMode,
    activeStepFilter,
    activeSequenceState,
    selectedNodeId,
    onSelectNode,
    onSelectBuilding,
    floodWaterLevelM,
    floodSurgeM,
    showTerrain,
    showBuildings,
    showRoads,
    showWaterways,
    showPopHeatmap,
    showArcs,
    showFloodPlane,
    isLight = false,
    busyLabel = null,
    colorFilter: externalColorFilter,
    onColorFilterChange,
    floodOrigin = 'rain_thunder',
    continuousProgress = null,
    showRain = false,
    showHelicopters = false,
    droneActive = false,
    isFullscreen = false,
    hideHudOverlays = false,
    activeNetworkFilter: externalNetFilter,
    onNetworkFilterChange,
    onCameraPresetChange,
    onTripleTapFullscreen,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const floodMeshRef = useRef<THREE.Mesh | null>(null);
  const floodedRoadsGroupRef = useRef<THREE.Group | null>(null);
  const nodeMeshesRef = useRef<THREE.Object3D[]>([]);
  const ringMeshesRef = useRef<THREE.Mesh[]>([]);
  const pulsesRef = useRef<PulsePacket[]>([]);
  const vehiclesRef = useRef<TrafficAgent[]>([]);
  const floodedRoadSetRef = useRef<Set<number>>(new Set());
  const roadSegmentsRef = useRef<Array<{ roadIdx: number; pts: THREE.Vector3[]; hw: number }>>([]);
  const templatesRef = useRef<Record<string, THREE.Group> | null>(null);
  const layersRef = useRef<Record<string, THREE.Group>>({});
  const skyShaderRef = useRef<THREE.ShaderMaterial | null>(null);
  const skyDomeMeshRef = useRef<THREE.Mesh | null>(null);
  const riverMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const outerTerrainMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const sunGroupRef = useRef<THREE.Group | null>(null);
  const sunCoronaRef = useRef<THREE.Sprite | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const envRtRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const waterNormalRef = useRef<THREE.CanvasTexture | null>(null);
  const waterWaveTimeRef = useRef<{ value: number }>({ value: 0 });
  const waterFloodYUniformRef = useRef<{ value: number }>({ value: -40 });
  const waterFloodProgressRef = useRef<{ value: number }>({ value: 0 });
  const terrainFloodYUniformRef = useRef<{ value: number }>({ value: -40 });
  const targetFloodYRef = useRef<number>(-40);
  const currentFloodYRef = useRef<number>(-40);
  const targetFloodFactorRef = useRef<number>(0);
  const currentFloodFactorRef = useRef<number>(0);
  const rotorsRef = useRef<THREE.Object3D[]>([]);
  const beaconsRef = useRef<THREE.Mesh[]>([]);
  const shockWavesRef = useRef<Array<{ mesh: THREE.Mesh; phase: number; speed: number; isFlux: boolean }>>([]);
  const crystalsRef = useRef<Array<{ mesh: THREE.Mesh; baseY: number; phase: number }>>([]);
  const shieldMatsRef = useRef<THREE.ShaderMaterial[]>([]);
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [templatesReadyTick, setTemplatesReadyTick] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [sunMood, setSunMood] = useState<'golden' | 'day' | 'dusk'>('day');
  const [reliefMode, setReliefMode] = useState<'viz' | 'true'>('viz');
  const [localNetFilter, setLocalNetFilter] = useState<string>('ALL');
  const activeNetworkFilter = externalNetFilter ?? localNetFilter;
  const setActiveNetworkFilter = (m: string) => {
    setLocalNetFilter(m);
    onNetworkFilterChange?.(m);
  };
  const droneStartRef = useRef<number | null>(null);
  const [localColorFilter, setLocalColorFilter] = useState<ColorFilterMode>('satellite');
  const colorFilter = externalColorFilter ?? localColorFilter;
  const setColorFilter = (m: ColorFilterMode) => {
    setLocalColorFilter(m);
    onColorFilterChange?.(m);
  };
  const rainPointsRef = useRef<THREE.LineSegments | null>(null);
  const splashGroupRef = useRef<THREE.Group | null>(null);
  const lightningGroupRef = useRef<THREE.Group | null>(null);
  const lightningBoltsRef = useRef<THREE.Group[]>([]);
  const lightningActiveBoltRef = useRef<number>(0);
  const lightningLightRef = useRef<THREE.PointLight | null>(null);
  const seaFoamRef = useRef<THREE.Mesh[]>([]);
  const showRainRef = useRef(false);
  const showHelicoptersRef = useRef(false);
  const droneActiveRef = useRef(false);
  const floodOriginRef = useRef<ViewportFloodOrigin>('rain_thunder');
  const waveDirUniformRef = useRef<{ value: THREE.Vector2 }>({ value: new THREE.Vector2(0, 0) });
  const waveModeUniformRef = useRef<{ value: number }>({ value: 0 });
  const oceanMeshRef = useRef<THREE.Mesh | null>(null);
  const tsunamiWallRef = useRef<THREE.Mesh | null>(null);
  const helicoptersRef = useRef<Array<{ group: THREE.Group; mainRotor: THREE.Object3D; tailRotor: THREE.Object3D; beacon: THREE.Mesh; radius: number; speed: number; alt: number; phase: number }>>([]);
  const mapArchetype = useMemo(() => {
    const slug = String(twin.city_slug || '');
    if (slug === 'puri_coastal_plain' || (twin as any).has_coastal_sea || (twin.scene_3d as any)?.has_coastal_sea) return 'coastal_beach';
    if (slug === 'chandaka_mountain_city') return 'mountain_ridge';
    if (slug === 'rourkela_industrial') return 'industrial_colony';
    if (slug === 'kendrapara_basin') return 'lowland_basin';
    if (slug === 'cuttack') return 'delta_floodplain';
    return 'river_valley';
  }, [twin]);
  const hasCoastalSea = mapArchetype === 'coastal_beach';
  const lightningTimerRef = useRef<number>(0);
  const lightningFlashRef = useRef<number>(0);
  const onTripleTapRef = useRef<(() => void) | undefined>(onTripleTapFullscreen);
  onTripleTapRef.current = onTripleTapFullscreen;
  const windPointsRef = useRef<THREE.LineSegments | null>(null);
  const quakeElapsedRef = useRef<number>(0);
  const fallenTreesRef = useRef<Array<{ group: THREE.Group; side: number; delay: number }>>([]);
  const blockedBarriersRef = useRef<THREE.Group | null>(null);
  const quakeGroupRef = useRef<THREE.Group | null>(null);
  const collapseAnimsRef = useRef<
    Array<{
      mesh: THREE.Object3D;
      basePos: THREE.Vector3;
      height: number;
      tiltX: number;
      tiltZ: number;
      delay: number;
      fragments?: VoronoiFragmentAnim[];
      dusts: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; dirX: number; dirZ: number; phase: number }>;
      nodeId?: string;
    }>
  >([]);
  const quakeSoundPlayedRef = useRef<boolean>(false);
  const csmRef = useRef<CSM | null>(null);
  const setupCsmRef = useRef<((mat: THREE.Material) => void) | null>(null);
  const baseSunIntensityRef = useRef<number>(1.95);
  const cubeCamRef = useRef<THREE.CubeCamera | null>(null);
  const dynamicEnvTexRef = useRef<{ value: THREE.Texture | null }>({ value: null });
  const stormUniformRef = useRef<{ value: number }>({ value: 0.0 });
  const windSpeedUniformRef = useRef<{ value: number }>({ value: 0.25 });
  const skySunDirRef = useRef<{ value: THREE.Vector3 }>({ value: new THREE.Vector3(-145, 86, -280).normalize() });
  const oceanAmpScaleRef = useRef<{ value: number }>({ value: 0.85 });
  const rippleCentersRef = useRef<{ value: THREE.Vector4[] }>({
    value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -999, 0)),
  });
  const godRaysGroupRef = useRef<THREE.Group | null>(null);
  const buoyantCraftRef = useRef<Array<{ group: THREE.Group; baseX: number; baseZ: number; baseY: number; yaw: number; phase: number; orbitR: number; speed: number }>>([]);
  const ikCranesRef = useRef<
    Array<{
      shoulderPos: THREE.Vector3;
      targetBase: THREE.Vector3;
      upperArm: THREE.Mesh;
      foreArm: THREE.Mesh;
      grappler: THREE.Mesh;
      len1: number;
      len2: number;
      phase: number;
    }>
  >([]);
  const motionBlurTrailsRef = useRef<THREE.ShaderMaterial[]>([]);
  const cameraFlyTargetRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const buildingPickListRef = useRef<ClickedBuildingInfo[]>([]);
  const buildingFocusRingRef = useRef<THREE.Mesh | null>(null);
  const onSelectBuildingRef = useRef<((b: ClickedBuildingInfo | null) => void) | undefined>(onSelectBuilding);
  onSelectBuildingRef.current = onSelectBuilding;

  const proj = useMemo(() => {
    const [minLon, minLat, maxLon, maxLat] = twin.bbox;
    const dLon = Math.max(1e-5, maxLon - minLon);
    const dLat = Math.max(1e-5, maxLat - minLat);
    const midLatRad = ((minLat + maxLat) * 0.5 * Math.PI) / 180;
    const kmLon = dLon * 111.32 * Math.max(0.25, Math.cos(midLatRad));
    const kmLat = dLat * 110.57;
    const kmMax = Math.max(0.1, kmLon, kmLat);
    const spanX = BASE_WORLD_SPAN * (kmLon / kmMax);
    const spanZ = BASE_WORLD_SPAN * (kmLat / kmMax);
    const elevGrid = twin.scene_3d?.terrain_elevation_m || [[25]];
    let minE = Infinity;
    let maxE = -Infinity;
    for (const row of elevGrid) {
      for (const v of row) {
        if (v < minE) minE = v;
        if (v > maxE) maxE = v;
      }
    }
    if (!Number.isFinite(minE)) {
      minE = 15;
      maxE = 55;
    }
    const eRange = Math.max(8, maxE - minE);
    const metersPerUnit = (kmMax * 1000) / BASE_WORLD_SPAN;
    const trueWorldElev = eRange / Math.max(1, metersPerUnit);
    const boostRatio = Math.max(1.0, Number((56.0 / Math.max(2.0, trueWorldElev)).toFixed(1)));
    const activeReliefMult = reliefMode === 'true' ? 1.0 : boostRatio;
    const elevWorldSpan = trueWorldElev * activeReliefMult;
    const toXZ = (lon: number, lat: number): [number, number] => {
      const nx = (lon - minLon) / dLon - 0.5;
      const nz = 0.5 - (lat - minLat) / dLat;
      return [nx * spanX, nz * spanZ];
    };
    const toY = (elevM: number) => ((elevM - minE) / eRange) * elevWorldSpan;
    return {
      minLon,
      minLat,
      maxLon,
      maxLat,
      dLon,
      dLat,
      minE,
      maxE,
      eRange,
      spanX,
      spanZ,
      kmMax,
      metersPerUnit,
      activeReliefMult,
      elevWorldSpan,
      toXZ,
      toY,
    };
  }, [twin, reliefMode]);

  const setPresetCamera = (preset: 'iso' | 'top' | 'lowland' | 'horizon') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const s = Math.max(proj.spanX, proj.spanZ);
    const lookY = Math.max(3, proj.elevWorldSpan * 0.28);
    if (preset === 'top') {
      cam.position.set(0, s * 0.65, s * 0.03);
      ctrl.target.set(0, lookY, 0);
    } else if (preset === 'lowland') {
      cam.position.set(proj.spanX * 0.20, 44, proj.spanZ * 0.20);
      ctrl.target.set(proj.spanX * 0.03, lookY, proj.spanZ * 0.01);
    } else if (preset === 'horizon') {
      cam.position.set(-proj.spanX * 0.26, 48, proj.spanZ * 0.26);
      ctrl.target.set(0, lookY + 3, -proj.spanZ * 0.14);
    } else {
      // Sweeping city-corridor aerial framing inside the vast continuous metropolis (ZERO small square illusion!)
      cam.position.set(proj.spanX * 0.04, 58, proj.spanZ * 0.22);
      ctrl.target.set(-proj.spanX * 0.02, lookY, -proj.spanZ * 0.12);
    }
    ctrl.update();
    onCameraPresetChange?.(preset);
  };

  useImperativeHandle(ref, () => ({
    resetCamera: () => setPresetCamera('iso'),
    setPreset: setPresetCamera,
    focusNode: (nodeId: string) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      const node = twin.nodes.find((n) => n.node_id === nodeId);
      if (!cam || !ctrl || !node) return;
      cameraFlyTargetRef.current = null;
      const [x, z] = proj.toXZ(node.lon, node.lat);
      const y = proj.toY(node.elevation_m) + 4;
      ctrl.target.set(x, y, z);
      cam.position.set(x + 42, y + 30, z + 48);
      ctrl.update();
    },
    focusWorldPoint: (lon: number, lat: number, elevM = 18, dist = 38, azimuthRad = 0.65, immediate = false) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      const [x, z] = proj.toXZ(lon, lat);
      const y = proj.toY(elevM) + 3.5;
      const look = new THREE.Vector3(x, y, z);
      const pos = new THREE.Vector3(x + Math.cos(azimuthRad) * dist, y + dist * 0.64, z + Math.sin(azimuthRad) * dist);
      if (immediate) {
        cameraFlyTargetRef.current = null;
        ctrl.target.copy(look);
        cam.position.copy(pos);
        ctrl.update();
      } else {
        cameraFlyTargetRef.current = { look, pos };
      }
    },
    focusCollapsedBuilding: (index = 0) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      const items = collapseAnimsRef.current;
      if (!cam || !ctrl || items.length === 0) return;
      const pick = items[Math.min(items.length - 1, Math.max(0, index))];
      const p = pick.basePos;
      cameraFlyTargetRef.current = {
        look: new THREE.Vector3(p.x, p.y + 4, p.z),
        pos: new THREE.Vector3(p.x + 34, p.y + 24, p.z + 40),
      };
    },
    capturePng: () => {
      const r = rendererRef.current;
      const sc = sceneRef.current;
      const cam = cameraRef.current;
      if (!r || !sc || !cam) return null;
      r.render(sc, cam);
      return r.domElement.toDataURL('image/png');
    },
    nudgeCamera: (action) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      cameraFlyTargetRef.current = null;
      const offset = cam.position.clone().sub(ctrl.target);
      if (action === 'zoom_in') {
        offset.multiplyScalar(0.76);
        if (offset.length() < 18) offset.setLength(18);
      } else if (action === 'zoom_out') {
        offset.multiplyScalar(1.32);
        if (offset.length() > 750) offset.setLength(750);
      } else if (action === 'rotate_left' || action === 'rotate_right') {
        const ang = action === 'rotate_left' ? 0.35 : -0.35;
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      } else if (action === 'pan_up' || action === 'pan_down') {
        const fwd = new THREE.Vector3();
        cam.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() > 1e-4) {
          fwd.normalize().multiplyScalar(action === 'pan_up' ? 36 : -36);
          ctrl.target.add(fwd);
        }
      }
      cam.position.copy(ctrl.target).add(offset);
      ctrl.update();
    },
    getCanvas: () => rendererRef.current?.domElement || null,
  }));

  // 1. Initialize WebGL Studio + EffectComposer + Sun Shadows + Load Sculpted Blender GLBs
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    setSceneReady(false);

    const width = container.clientWidth || 920;
    const height = container.clientHeight || 540;
    const isCompactViewport = width < 768;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const initBgHex = isLight ? 0xb9d7ea : 0x263854;
    scene.background = new THREE.Color(initBgHex);
    scene.fog = new THREE.FogExp2(initBgHex, 0.00046);

    // Procedural Raymarched Volumetric Cloud Sky + Visible Solar Disc, Corona Halo & Volumetric God Rays
    const { map: terrainGrassMap, normalMap: terrainGrassNorm } = loadRealTerrainTextures();
    const skyMat = createAtmosphericCloudSkyMaterial();
    if (isCompactViewport && skyMat.uniforms.uRaySteps) {
      skyMat.uniforms.uRaySteps.value = 6.0;
    }
    skyShaderRef.current = skyMat;
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 28), skyMat);
    skyDomeMeshRef.current = skyMesh;
    scene.add(skyMesh);

    const sunGroup = new THREE.Group();
    const sunCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.05, 1.35), fog: false });
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(36, 28, 20), sunCoreMat);
    sunGroup.add(sunCore);
    const sunHaloTex = createSunHaloTexture();
    const coronaSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunHaloTex,
        color: 0xffd288,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    coronaSprite.scale.set(410, 410, 1);
    sunCoronaRef.current = coronaSprite;
    sunGroup.add(coronaSprite);
    const outerGlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunHaloTex,
        color: 0xff9f50,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    outerGlare.scale.set(840, 520, 1);
    sunGroup.add(outerGlare);
    sunGroup.position.set(-360, 185, -660);
    sunGroupRef.current = sunGroup;
    scene.add(sunGroup);

    // Volumetric Crepuscular God Rays streaming diagonally from solar azimuth across towers & canopy ridges
    const gGodRays = new THREE.Group();
    const godRayMat = createGodRayShaftMaterial(stormUniformRef.current, waterWaveTimeRef.current);
    const raySunDir = new THREE.Vector3(-360, 185, -660).normalize();
    const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), raySunDir);
    const shaftAnchors: [number, number, number][] = [
      [-140, 0, -110],
      [45, 0, -90],
      [-55, 0, 55],
      [130, 0, 35],
      [-185, 0, 115],
      [95, 0, 165],
    ];
    for (const [rx, ry, rz] of shaftAnchors) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(8, 38, 360, 12, 1, true), godRayMat);
      cone.quaternion.copy(shaftQuat);
      cone.position.set(rx - raySunDir.x * 110, ry + 145, rz - raySunDir.z * 110);
      gGodRays.add(cone);
    }
    godRaysGroupRef.current = gGodRays;
    scene.add(gGodRays);

    // Continuous Copernicus GLO-30 + ESA WorldCover Regional Surround (eliminates any square island cutout)
    const elevGrid = twin.scene_3d?.terrain_elevation_m || [[25]];
    const rows = elevGrid.length;
    const cols = elevGrid[0]?.length || 1;
    const halfSpanX = proj.spanX * 0.5;
    const halfSpanZ = proj.spanZ * 0.5;
    const terrainCtx = twin.scene_3d?.terrain_context;
    const ctxElev = terrainCtx?.terrain_elevation_m;
    const ctxBbox = terrainCtx?.bbox as [number, number, number, number] | undefined;
    const ctxLc = terrainCtx?.landcover_grid;

    const outerPlainGeom = new THREE.PlaneGeometry(4600, 4600, 160, 160);
    outerPlainGeom.rotateX(-Math.PI / 2);
    const oPos = outerPlainGeom.attributes.position;
    const oColors = new Float32Array(oPos.count * 3);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < oPos.count; i++) {
      const ox = oPos.getX(i);
      const oz = oPos.getZ(i);
      const cx = Math.max(-halfSpanX, Math.min(halfSpanX, ox));
      const cz = Math.max(-halfSpanZ, Math.min(halfSpanZ, oz));
      const cLon = proj.minLon + (cx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
      const cLat = proj.minLat + (0.5 - cz / Math.max(1, proj.spanZ)) * proj.dLat;
      const edgeY = proj.toY(sampleElevGrid(elevGrid, twin.bbox, cLon, cLat, proj.minE));
      const dx = Math.max(0, Math.abs(ox) - halfSpanX);
      const dz = Math.max(0, Math.abs(oz) - halfSpanZ);
      const distOut = Math.hypot(dx, dz);

      if (distOut < 0.5) {
        oPos.setY(i, edgeY - 1.25);
        tmpCol.setRGB(0.42, 0.50, 0.44);
      } else {
        const rawLon = proj.minLon + (ox / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
        const rawLat = proj.minLat + (0.5 - oz / Math.max(1, proj.spanZ)) * proj.dLat;
        let targetY = edgeY;
        let lcVal = 40;
        if (ctxElev && ctxBbox && ctxElev.length >= 2) {
          const inCtxLon = rawLon >= ctxBbox[0] && rawLon <= ctxBbox[2];
          const inCtxLat = rawLat >= ctxBbox[1] && rawLat <= ctxBbox[3];
          const sampledCtxElev = sampleElevGrid(ctxElev, ctxBbox, rawLon, rawLat, proj.minE);
          const ctxY = proj.toY(sampledCtxElev);
          const blendInner = Math.min(1, distOut / 16.0);
          targetY = edgeY * (1 - blendInner) + ctxY * blendInner;
          if (ctxLc && ctxLc.length >= 2) {
            const cr = Math.min(
              ctxLc.length - 1,
              Math.max(0, Math.floor(((ctxBbox[3] - rawLat) / Math.max(1e-5, ctxBbox[3] - ctxBbox[1])) * (ctxLc.length - 1))),
            );
            const cc = Math.min(
              (ctxLc[0]?.length || 1) - 1,
              Math.max(0, Math.floor(((rawLon - ctxBbox[0]) / Math.max(1e-5, ctxBbox[2] - ctxBbox[0])) * ((ctxLc[0]?.length || 1) - 1))),
            );
            lcVal = ctxLc[cr]?.[cc] ?? 40;
          }
          if (!inCtxLon || !inCtxLat) {
            const farDist = Math.max(
              0,
              Math.abs(ox) - halfSpanX * 1.9,
              Math.abs(oz) - halfSpanZ * 1.9,
            );
            const farTaper = Math.min(1, farDist / 720);
            targetY = targetY * (1 - farTaper * 0.35);
          }
        } else {
          const b = Math.min(1, distOut / 360);
          targetY = (edgeY - 0.14) * (1 - b * 0.38);
        }
        oPos.setY(i, targetY);
        const hNorm = Math.min(1, Math.max(0, targetY / Math.max(4, proj.elevWorldSpan)));
        if (lcVal >= 78 && lcVal <= 82) {
          tmpCol.setRGB(0.22, 0.43, 0.52);
        } else if (lcVal >= 48 && lcVal <= 52) {
          tmpCol.setRGB(0.45 + hNorm * 0.08, 0.47 + hNorm * 0.08, 0.48 + hNorm * 0.08);
        } else {
          tmpCol.setRGB(0.64 + hNorm * 0.22, 0.75 + hNorm * 0.16, 0.58 + hNorm * 0.15);
        }
      }
      oColors[i * 3] = tmpCol.r;
      oColors[i * 3 + 1] = tmpCol.g;
      oColors[i * 3 + 2] = tmpCol.b;
    }
    outerPlainGeom.setAttribute('color', new THREE.BufferAttribute(oColors, 3));
    outerPlainGeom.computeVertexNormals();
    const outerPlainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: isLight ? 0xe8efe6 : 0xb2c2b6,
      map: terrainGrassMap,
      normalMap: terrainGrassNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88,
      metalness: 0.04,
    });
    outerTerrainMatRef.current = outerPlainMat;
    const outerPlain = new THREE.Mesh(outerPlainGeom, outerPlainMat);
    outerPlain.receiveShadow = true;
    scene.add(outerPlain);

    // Extend major Copernicus/OSM rivers beyond core boundary into surrounding plain
    if (terrainCtx?.waterways && terrainCtx.waterways.length > 0) {
      const ctxRiverPos: number[] = [];
      for (const cw of terrainCtx.waterways) {
        if (!cw.coords || cw.coords.length < 2) continue;
        const hw = cw.kind === 'river' ? 3.2 : 1.3;
        for (let k = 0; k < cw.coords.length - 1; k++) {
          const [x1, z1] = proj.toXZ(cw.coords[k][0], cw.coords[k][1]);
          const [x2, z2] = proj.toXZ(cw.coords[k + 1][0], cw.coords[k + 1][1]);
          const bothInside =
            Math.abs(x1) <= halfSpanX * 0.96 &&
            Math.abs(z1) <= halfSpanZ * 0.96 &&
            Math.abs(x2) <= halfSpanX * 0.96 &&
            Math.abs(z2) <= halfSpanZ * 0.96;
          if (bothInside) continue;
          const segDx = x2 - x1;
          const segDz = z2 - z1;
          const sl = Math.hypot(segDx, segDz);
          if (sl < 0.2) continue;
          const nx = (-segDz / sl) * hw;
          const nz = (segDx / sl) * hw;
          const y1 =
            ctxElev && ctxBbox
              ? proj.toY(sampleElevGrid(ctxElev, ctxBbox, cw.coords[k][0], cw.coords[k][1], proj.minE)) + 0.16
              : 0.2;
          const y2 =
            ctxElev && ctxBbox
              ? proj.toY(sampleElevGrid(ctxElev, ctxBbox, cw.coords[k + 1][0], cw.coords[k + 1][1], proj.minE)) + 0.16
              : 0.2;
          ctxRiverPos.push(
            x1 - nx, y1, z1 - nz, x1 + nx, y1, z1 + nz, x2 + nx, y2, z2 + nz,
            x1 - nx, y1, z1 - nz, x2 + nx, y2, z2 + nz, x2 - nx, y2, z2 - nz,
          );
        }
      }
      if (ctxRiverPos.length > 0) {
        const ctxRGeom = new THREE.BufferGeometry();
        ctxRGeom.setAttribute('position', new THREE.Float32BufferAttribute(ctxRiverPos, 3));
        ctxRGeom.computeVertexNormals();
        const ctxRMat = new THREE.MeshStandardMaterial({
          color: 0x0f5f78,
          roughness: 0.14,
          metalness: 0.22,
          side: THREE.DoubleSide,
        });
        scene.add(new THREE.Mesh(ctxRGeom, ctxRMat));
      }
    }

    const camera = new THREE.PerspectiveCamera(44, width / height, 1.0, 5200);
    camera.position.set(proj.spanX * 0.04, 58, proj.spanZ * 0.22);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isCompactViewport,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D engine could not start (GPU memory busy). Click Reload 3D Engine.');
      setSceneReady(true);
      return;
    }
    setWebglError(null);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.0 : 1.35));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('Browser paused 3D graphics due to memory pressure. Click Reload 3D Engine.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      setRetryNonce((n) => n + 1);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Direct single-pass render with ACESFilmic tone mapping avoids multi-pass Bloom overhead & GPU stalls

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmremRef.current = pmrem;
    const initRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    envRtRef.current = initRt;
    scene.environment = initRt.texture;
    scene.environmentIntensity = 0.78;

    // Real-Time Dynamic Reflection CubeCamera capturing live sky, clouds, lightning & towers for glossy cars/glass
    const cubeRT = new THREE.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const cubeCamera = new THREE.CubeCamera(2.0, 2400, cubeRT);
    cubeCamera.position.set(0, proj.toY(proj.minE) + 28, 0);
    scene.add(cubeCamera);
    cubeCamRef.current = cubeCamera;
    dynamicEnvTexRef.current.value = cubeRT.texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 18;
    controls.maxDistance = 680;
    controls.target.set(-proj.spanX * 0.02, Math.max(3, proj.elevWorldSpan * 0.28), -proj.spanZ * 0.12);
    controlsRef.current = controls;

    // Cascaded Shadow Maps (CSM): splits solar frustum into razor-sharp near street shadows + wide terrain cascades
    const hemi = new THREE.HemisphereLight(0xb2d8f8, 0x2f4034, 0.65);
    hemiLightRef.current = hemi;
    scene.add(hemi);

    const csm = new CSM({
      maxFar: 620,
      cascades: isCompactViewport ? 2 : 3,
      mode: 'practical',
      parent: scene,
      shadowMapSize: isCompactViewport ? 512 : 1024,
      lightDirection: new THREE.Vector3(360, -195, 640).normalize(),
      lightIntensity: 1.95,
      shadowBias: -0.0004,
      lightNear: 20,
      lightFar: 1400,
      lightMargin: 120,
      camera,
    });
    csm.fade = true;
    for (const cl of csm.lights) {
      cl.color.setHex(0xffdba8);
    }
    csmRef.current = csm;
    setupCsmRef.current = (mat: THREE.Material) => {
      csm.setupMaterial(mat);
    };
    csm.setupMaterial(outerPlainMat);
    sunLightRef.current = csm.lights[0] || null;

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.72);
    rimLight.position.set(280, 150, 290);
    scene.add(rimLight);

    const gTerrain = new THREE.Group();
    const gBuildings = new THREE.Group();
    const gRoads = new THREE.Group();
    const gFloodedRoads = new THREE.Group();
    floodedRoadsGroupRef.current = gFloodedRoads;
    const gWaterways = new THREE.Group();
    const gFlood = new THREE.Group();
    const gNodes = new THREE.Group();
    const gArcs = new THREE.Group();
    const gBlockedBarriers = new THREE.Group();
    gBlockedBarriers.visible = false;
    blockedBarriersRef.current = gBlockedBarriers;
    const gQuakeCollapse = new THREE.Group();
    gQuakeCollapse.visible = false;
    quakeGroupRef.current = gQuakeCollapse;

    const bFocusGeo = new THREE.RingGeometry(2.4, 3.8, 32);
    const bFocusMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    const bFocusRing = new THREE.Mesh(bFocusGeo, bFocusMat);
    bFocusRing.rotation.x = -Math.PI / 2;
    bFocusRing.visible = false;
    buildingFocusRingRef.current = bFocusRing;
    buildingPickListRef.current = [];

    scene.add(gTerrain, gBuildings, gRoads, gFloodedRoads, gWaterways, gFlood, gNodes, gArcs, gBlockedBarriers, gQuakeCollapse, bFocusRing);
    layersRef.current = {
      terrain: gTerrain,
      buildings: gBuildings,
      roads: gRoads,
      floodedRoads: gFloodedRoads,
      waterways: gWaterways,
      flood: gFlood,
      nodes: gNodes,
      arcs: gArcs,
      blockedBarriers: gBlockedBarriers,
      quakeCollapse: gQuakeCollapse,
    };

    // A. Copernicus DEM Terrain Mesh with Spatial Simulated Wet-Zone Gloss & Slope Rock Blending
    if (rows >= 2 && cols >= 2) {
      const tGeom = new THREE.PlaneGeometry(proj.spanX, proj.spanZ, cols - 1, rows - 1);
      tGeom.rotateX(-Math.PI / 2);
      const pos = tGeom.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const tSimDepth = new Float32Array(pos.count);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const elev = elevGrid[r][c] ?? proj.minE;
          pos.setY(idx, proj.toY(elev));
          tSimDepth[idx] = 0;
        }
      }
      tGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      tGeom.setAttribute('aSimDepth', new THREE.BufferAttribute(tSimDepth, 1));
      tGeom.computeVertexNormals();
      const tMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainGrassMap,
        normalMap: terrainGrassNorm,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.85,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      csm.setupMaterial(tMat);
      chainOnBeforeCompile(tMat, 'sarathi_terrain_biome_wet', (shader) => {
        shader.uniforms.uFloodY = terrainFloodYUniformRef.current;
        shader.uniforms.uFloodProgress = waterFloodProgressRef.current;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nattribute float aSimDepth;\nvarying float vTerrainWorldY;\nvarying float vSlopeUp;\nvarying float vSimDepth;\nvarying vec2 vTerrainXZ;`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vTerrainWorldY = position.y;
            vTerrainXZ = position.xz;
            vSimDepth = aSimDepth;
            vSlopeUp = clamp(normal.y, 0.0, 1.0);`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform float uFloodY;\nuniform float uFloodProgress;\nvarying float vTerrainWorldY;\nvarying float vSlopeUp;\nvarying float vSimDepth;\nvarying vec2 vTerrainXZ;`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float cliffMask = 1.0 - smoothstep(0.72, 0.92, vSlopeUp);
            vec3 rockTint = vec3(0.42, 0.37, 0.32);
            diffuseColor.rgb = mix(diffuseColor.rgb, rockTint, cliffMask * 0.68);
            float macroVar = 0.92 + 0.08 * sin(vTerrainXZ.x * 0.08) * cos(vTerrainXZ.y * 0.09);
            diffuseColor.rgb *= macroVar;
            float spatialWet = smoothstep(0.02, 0.45, vSimDepth * uFloodProgress);
            float fallbackWet = uFloodProgress > 0.02 && vSimDepth < 0.0 ? (1.0 - smoothstep(uFloodY - 0.12, uFloodY + 0.75, vTerrainWorldY)) : 0.0;
            float wetZone = max(spatialWet, fallbackWet);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.47, 0.50), wetZone * 0.78);`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            float wetGloss = smoothstep(0.02, 0.45, vSimDepth * uFloodProgress);
            roughnessFactor = mix(roughnessFactor, 0.10, wetGloss * 0.85);`,
          );
      });
      const tMesh = new THREE.Mesh(tGeom, tMat);
      tMesh.receiveShadow = true;
      terrainMeshRef.current = tMesh;
      gTerrain.add(tMesh);
    }

    // B. Mitered Non-Overlapping Roads, Hierarchy Tiering, Curbs, Bridges & Dry Arterial Vehicle Corridors
    const rawRoads = twin.scene_3d?.roads || [];
    const halfClampX = proj.spanX * 0.488;
    const halfClampZ = proj.spanZ * 0.488;
    const bridgeSpots: { pos: THREE.Vector3; yaw: number }[] = [];
    const lampSpots: { pos: THREE.Vector3; yaw: number }[] = [];
    const vehicleChains: { points: THREE.Vector3[] }[] = [];
    vehiclesRef.current = [];

    // Spatial hash grid of road & waterway segments so trees, footprints & vehicles never clip across lanes
    const blockedSegGrid = new Map<string, Array<[number, number, number, number, number]>>();
    const addBlockedSeg = (x1: number, z1: number, x2: number, z2: number, pad: number) => {
      const minCellX = Math.floor((Math.min(x1, x2) - pad) / 6);
      const maxCellX = Math.floor((Math.max(x1, x2) + pad) / 6);
      const minCellZ = Math.floor((Math.min(z1, z2) - pad) / 6);
      const maxCellZ = Math.floor((Math.max(z1, z2) + pad) / 6);
      for (let gx = minCellX; gx <= maxCellX; gx++) {
        for (let gz = minCellZ; gz <= maxCellZ; gz++) {
          const k = `${gx}:${gz}`;
          let arr = blockedSegGrid.get(k);
          if (!arr) {
            arr = [];
            blockedSegGrid.set(k, arr);
          }
          arr.push([x1, z1, x2, z2, pad]);
        }
      }
    };
    const isNearBlockedSeg = (px: number, pz: number, extraPad = 0): boolean => {
      const cx = Math.floor(px / 6);
      const cz = Math.floor(pz / 6);
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gz = cz - 1; gz <= cz + 1; gz++) {
          const arr = blockedSegGrid.get(`${gx}:${gz}`);
          if (!arr) continue;
          for (const [x1, z1, x2, z2, pad] of arr) {
            const vx = x2 - x1;
            const vz = z2 - z1;
            const l2 = vx * vx + vz * vz;
            const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / l2)) : 0;
            const dx = px - (x1 + vx * t);
            const dz = pz - (z1 + vz * t);
            const lim = pad + extraPad;
            if (dx * dx + dz * dz < lim * lim) return true;
          }
        }
      }
      return false;
    };

    const roadTierRank = (hwType: string) =>
      hwType === 'motorway' || hwType === 'trunk' ? 3 : hwType === 'primary' ? 2 : hwType === 'secondary' ? 1 : 0;

    roadSegmentsRef.current = [];

    if (rawRoads.length > 0) {
      // Sort lowest rank first while preserving original index so flooded_road_indices aligns 1:1
      const roads = rawRoads
        .map((rd, origIdx) => ({ rd, origIdx }))
        .sort((a, b) => roadTierRank(a.rd.highway) - roadTierRank(b.rd.highway));
      const roadPos: number[] = [];
      const roadUv: number[] = [];
      const curbPos: number[] = [];
      const { map: aspMap, normalMap: aspNorm, roughnessMap: aspRough } = loadRealAsphaltTextures();
      const candidateVehicleSegments: THREE.Vector3[][] = [];

      for (let rIdx = 0; rIdx < roads.length; rIdx++) {
        const { rd, origIdx } = roads[rIdx];
        const tier = roadTierRank(rd.highway);
        const isMajor = tier >= 2;
        const isSecondary = tier === 1;
        const isPrimary = isMajor || isSecondary;
        const hw = tier === 3 ? 1.48 : isMajor ? 1.15 : isSecondary ? 0.85 : 0.48;
        const curbW = hw + 0.16;
        const yOff = (rd.bridge === 'yes' ? 1.15 : 0.0) + (tier >= 2 ? 0.78 : isSecondary ? 0.66 : 0.56);
        const elevsArr = Array.isArray(rd.elevs_m) && rd.elevs_m.length === rd.coords.length ? rd.elevs_m : null;

        const resampledPts: THREE.Vector3[] = [];
        for (let i = 0; i < rd.coords.length; i++) {
          const [rawX, rawZ] = proj.toXZ(rd.coords[i][0], rd.coords[i][1]);
          const x = Math.max(-halfClampX, Math.min(halfClampX, rawX));
          const z = Math.max(-halfClampZ, Math.min(halfClampZ, rawZ));
          const baseEm = elevsArr ? elevsArr[i] : sampleElevGrid(elevGrid, twin.bbox, rd.coords[i][0], rd.coords[i][1], proj.minE);
          const y = proj.toY(baseEm) + yOff;
          if (resampledPts.length === 0 || resampledPts[resampledPts.length - 1].distanceTo(new THREE.Vector3(x, y, z)) > 0.25) {
            resampledPts.push(new THREE.Vector3(x, y, z));
          }
          if (i + 1 < rd.coords.length) {
            const [nxRaw, nzRaw] = proj.toXZ(rd.coords[i + 1][0], rd.coords[i + 1][1]);
            const nxC = Math.max(-halfClampX, Math.min(halfClampX, nxRaw));
            const nzC = Math.max(-halfClampZ, Math.min(halfClampZ, nzRaw));
            const dist = Math.hypot(nxC - x, nzC - z);
            const steps = Math.min(12, Math.max(1, Math.floor(dist / 6.0)));
            const nextEm = elevsArr ? elevsArr[i + 1] : baseEm;
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              const sLon = rd.coords[i][0] + (rd.coords[i + 1][0] - rd.coords[i][0]) * t;
              const sLat = rd.coords[i][1] + (rd.coords[i + 1][1] - rd.coords[i][1]) * t;
              const sem = elevsArr ? (baseEm * (1 - t) + nextEm * t) : sampleElevGrid(elevGrid, twin.bbox, sLon, sLat, proj.minE);
              const sy = proj.toY(sem) + yOff;
              resampledPts.push(new THREE.Vector3(x + (nxC - x) * t, sy, z + (nzC - z) * t));
            }
          }
        }
        if (resampledPts.length < 2) continue;
        roadSegmentsRef.current.push({ roadIdx: origIdx, pts: resampledPts, hw });

        // Compute smooth capped miter normals at every vertex so corners stitch cleanly with zero triangle overlap
        const miters: { nx: number; nz: number }[] = [];
        for (let i = 0; i < resampledPts.length; i++) {
          const prev = resampledPts[Math.max(0, i - 1)];
          const curr = resampledPts[i];
          const next = resampledPts[Math.min(resampledPts.length - 1, i + 1)];
          let dx1 = curr.x - prev.x;
          let dz1 = curr.z - prev.z;
          const l1 = Math.hypot(dx1, dz1);
          if (l1 > 1e-4) {
            dx1 /= l1;
            dz1 /= l1;
          }
          let dx2 = next.x - curr.x;
          let dz2 = next.z - curr.z;
          const l2 = Math.hypot(dx2, dz2);
          if (l2 > 1e-4) {
            dx2 /= l2;
            dz2 /= l2;
          }
          if (l1 <= 1e-4) {
            dx1 = dx2;
            dz1 = dz2;
          } else if (l2 <= 1e-4) {
            dx2 = dx1;
            dz2 = dz1;
          }
          let mx = -(dz1 + dz2);
          let mz = dx1 + dx2;
          const mLen = Math.hypot(mx, mz);
          if (mLen < 1e-4) {
            miters.push({ nx: -dz2, nz: dx2 });
          } else {
            mx /= mLen;
            mz /= mLen;
            const dot = Math.max(0.45, mx * -dz2 + mz * dx2);
            const scale = Math.min(1.85, 1.0 / dot);
            miters.push({ nx: mx * scale, nz: mz * scale });
          }
        }

        const laneChain: THREE.Vector3[] = [];
        let accDist = 0;
        let vCoordPrev = 0;
        for (let i = 0; i < resampledPts.length - 1; i++) {
          const p1 = resampledPts[i];
          const p2 = resampledPts[i + 1];
          const dx = p2.x - p1.x;
          const dz = p2.z - p1.z;
          const sl = Math.hypot(dx, dz);
          if (sl < 0.08) continue;
          addBlockedSeg(p1.x, p1.z, p2.x, p2.z, curbW + 0.35);

          const m1 = miters[i];
          const m2 = miters[i + 1];
          const n1x = m1.nx * hw;
          const n1z = m1.nz * hw;
          const n2x = m2.nx * hw;
          const n2z = m2.nz * hw;
          const c1x = m1.nx * curbW;
          const c1z = m1.nz * curbW;
          const c2x = m2.nx * curbW;
          const c2z = m2.nz * curbW;

          const vCoordNext = vCoordPrev + sl * 0.22;
          roadPos.push(
            p1.x - n1x, p1.y, p1.z - n1z,
            p1.x + n1x, p1.y, p1.z + n1z,
            p2.x + n2x, p2.y, p2.z + n2z,
            p1.x - n1x, p1.y, p1.z - n1z,
            p2.x + n2x, p2.y, p2.z + n2z,
            p2.x - n2x, p2.y, p2.z - n2z,
          );
          roadUv.push(0, vCoordPrev, 1, vCoordPrev, 1, vCoordNext, 0, vCoordPrev, 1, vCoordNext, 0, vCoordNext);
          vCoordPrev = vCoordNext;
          accDist += sl;

          curbPos.push(
            p1.x - c1x, p1.y - 2.35, p1.z - c1z, p1.x - c1x, p1.y - 0.01, p1.z - c1z, p2.x - c2x, p2.y - 0.01, p2.z - c2z,
            p1.x - c1x, p1.y - 2.35, p1.z - c1z, p2.x - c2x, p2.y - 0.01, p2.z - c2z, p2.x - c2x, p2.y - 2.35, p2.z - c2z,
            p1.x + c1x, p1.y - 0.01, p1.z + c1z, p1.x + c1x, p1.y - 2.35, p1.z + c1z, p2.x + c2x, p2.y - 2.35, p2.z + c2z,
            p1.x + c1x, p1.y - 0.01, p1.z + c1z, p2.x + c2x, p2.y - 2.35, p2.z + c2z, p2.x + c2x, p2.y - 0.01, p2.z + c2z,
          );

          if (isPrimary) {
            laneChain.push(new THREE.Vector3(p1.x - n1x * 0.42, p1.y + 0.05, p1.z - n1z * 0.42));
            if (i === resampledPts.length - 2) {
              laneChain.push(new THREE.Vector3(p2.x - n2x * 0.42, p2.y + 0.05, p2.z - n2z * 0.42));
            }
          }

          const yaw = Math.atan2(dx, dz);
          if (rd.bridge === 'yes' && bridgeSpots.length < 20) {
            const mx = (p1.x + p2.x) * 0.5;
            const mz = (p1.z + p2.z) * 0.5;
            if (!bridgeSpots.some((b) => Math.hypot(b.pos.x - mx, b.pos.z - mz) < 22)) {
              bridgeSpots.push({ pos: new THREE.Vector3(mx, (p1.y + p2.y) * 0.5 - 0.72, mz), yaw });
            }
          }
          if (isPrimary && i % 5 === 0 && lampSpots.length < 120) {
            const lx = p1.x + n1x * 1.32;
            const lz = p1.z + n1z * 1.32;
            if (!lampSpots.some((l) => Math.hypot(l.pos.x - lx, l.pos.z - lz) < 22)) {
              lampSpots.push({ pos: new THREE.Vector3(lx, p1.y, lz), yaw: yaw + Math.PI * 0.5 });
            }
          }
        }
        if (isPrimary && laneChain.length >= 3 && accDist >= 10.0) {
          candidateVehicleSegments.push(laneChain);
        }
      }

      // Stitch adjacent primary road polylines into long continuous arterial corridors (zero abrupt spawns)
      const usedSeg = new Array(candidateVehicleSegments.length).fill(false);
      for (let i = 0; i < candidateVehicleSegments.length && vehicleChains.length < 46; i++) {
        if (usedSeg[i]) continue;
        usedSeg[i] = true;
        const stitched = [...candidateVehicleSegments[i]];
        let extended = true;
        while (extended && stitched.length < 96) {
          extended = false;
          const tail = stitched[stitched.length - 1];
          for (let j = 0; j < candidateVehicleSegments.length; j++) {
            if (usedSeg[j]) continue;
            const seg = candidateVehicleSegments[j];
            if (tail.distanceTo(seg[0]) < 2.4) {
              stitched.push(...seg.slice(1));
              usedSeg[j] = true;
              extended = true;
              break;
            }
            if (tail.distanceTo(seg[seg.length - 1]) < 2.4) {
              stitched.push(...[...seg].reverse().slice(1));
              usedSeg[j] = true;
              extended = true;
              break;
            }
          }
        }
        let totalLen = 0;
        for (let k = 0; k < stitched.length - 1; k++) totalLen += stitched[k].distanceTo(stitched[k + 1]);
        if (totalLen >= 30.0) {
          vehicleChains.push({ points: stitched });
        }
      }

      // Radiating suburban arterial continuations reaching seamlessly across outer horizon plains
      const ctxE_rd = terrainCtx?.terrain_elevation_m;
      const ctxB_rd = terrainCtx?.bbox;
      for (let ri = 0; ri < 12; ri++) {
        const ang = (ri / 12) * Math.PI * 2 + 0.18;
        const rSteps = 8;
        const dirX = Math.cos(ang);
        const dirZ = Math.sin(ang);
        const nrx = -dirZ * 1.15;
        const nrz = dirX * 1.15;
        for (let si = 0; si < rSteps; si++) {
          const t0 = 0.94 + (si / rSteps) * 0.95;
          const t1 = 0.94 + ((si + 1) / rSteps) * 0.95;
          const ax = dirX * halfSpanX * t0;
          const az = dirZ * halfSpanZ * t0;
          const bx = dirX * halfSpanX * t1;
          const bz = dirZ * halfSpanZ * t1;
          const eA = proj.minLon + (ax / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
          const nA = proj.minLat + (0.5 - az / Math.max(1, proj.spanZ)) * proj.dLat;
          const eB = proj.minLon + (bx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
          const nB = proj.minLat + (0.5 - bz / Math.max(1, proj.spanZ)) * proj.dLat;
          const ay = proj.toY(ctxE_rd && ctxB_rd ? sampleElevGrid(ctxE_rd, ctxB_rd, eA, nA, proj.minE) : sampleElevGrid(elevGrid, twin.bbox, eA, nA, proj.minE)) + 0.34;
          const by = proj.toY(ctxE_rd && ctxB_rd ? sampleElevGrid(ctxE_rd, ctxB_rd, eB, nB, proj.minE) : sampleElevGrid(elevGrid, twin.bbox, eB, nB, proj.minE)) + 0.34;
          const sl = Math.hypot(bx - ax, bz - az);
          roadPos.push(
            ax - nrx, ay, az - nrz, ax + nrx, ay, az + nrz, bx + nrx, by, bz + nrz,
            ax - nrx, ay, az - nrz, bx + nrx, by, bz + nrz, bx - nrx, by, bz - nrz,
          );
          roadUv.push(0, si * sl * 0.12, 1, si * sl * 0.12, 1, (si + 1) * sl * 0.12, 0, si * sl * 0.12, 1, (si + 1) * sl * 0.12, 0, (si + 1) * sl * 0.12);
        }
      }

      const roadHeightTex = createRoadHeightMapTexture();
      if (roadPos.length > 0) {
        const rGeom = new THREE.BufferGeometry();
        rGeom.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
        rGeom.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
        rGeom.computeVertexNormals();
        const rMat = new THREE.MeshStandardMaterial({
          map: aspMap,
          normalMap: aspNorm,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: aspRough,
          roughness: 0.64,
          metalness: 0.16,
          envMap: cubeRT.texture,
          envMapIntensity: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          side: THREE.DoubleSide,
        });
        csm.setupMaterial(rMat);
        injectParallaxOcclusionAndWetness(rMat, roadHeightTex, stormUniformRef.current, 0.042);
        const rMesh = new THREE.Mesh(rGeom, rMat);
        rMesh.receiveShadow = true;
        gRoads.add(rMesh);
      }

      if (curbPos.length > 0) {
        const cGeom = new THREE.BufferGeometry();
        cGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
        cGeom.computeVertexNormals();
        const cMesh = new THREE.Mesh(
          cGeom,
          new THREE.MeshStandardMaterial({ color: 0x5c636c, roughness: 0.84, metalness: 0.08, side: THREE.DoubleSide }),
        );
        cMesh.receiveShadow = true;
        gRoads.add(cMesh);
      }

      // Full-Span Parametric Bridges (continuous abutment-to-abutment deck, piers & steel cable stays — NEVER shorter than roads!)
      const rawBridges = twin.scene_3d?.bridges || [];
      if (rawBridges.length > 0) {
        const brDeckPos: number[] = [];
        const brDeckUv: number[] = [];
        const brConcPos: number[] = [];
        const brSteelPos: number[] = [];
        const pushBoxSeg = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, thickness: number) => {
          const dir = new THREE.Vector3().subVectors(b, a);
          const len = dir.length();
          if (len < 0.05) return;
          const up = new THREE.Vector3(0, 1, 0);
          const perp = new THREE.Vector3().crossVectors(dir, up);
          if (perp.lengthSq() < 1e-6) perp.set(1, 0, 0);
          perp.normalize().multiplyScalar(thickness);
          const vUp = new THREE.Vector3(0, thickness, 0);
          const p0 = a.clone().sub(perp).sub(vUp);
          const p1 = a.clone().add(perp).sub(vUp);
          const p2 = b.clone().add(perp).add(vUp);
          const p3 = b.clone().sub(perp).add(vUp);
          const q0 = a.clone().sub(perp).add(vUp);
          const q1 = b.clone().sub(perp).sub(vUp);
          arr.push(
            p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
            p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z,
            q0.x, q0.y, q0.z, p3.x, p3.y, p3.z, p2.x, p2.y, p2.z,
            p0.x, p0.y, p0.z, q1.x, q1.y, q1.z, p1.x, p1.y, p1.z,
          );
        };
        for (const br of rawBridges.slice(0, 160)) {
          if (!br.coords || br.coords.length < 2) continue;
          const hw = Math.max(1.85, (br.deck_width_m || 12) * 0.16);
          const paraHw = hw + 0.34;
          const pts3: THREE.Vector3[] = [];
          for (let i = 0; i < br.coords.length; i++) {
            const [bx, bz] = proj.toXZ(br.coords[i][0], br.coords[i][1]);
            const em = br.elevs_m?.[i] ?? sampleElevGrid(elevGrid, twin.bbox, br.coords[i][0], br.coords[i][1], proj.minE);
            pts3.push(new THREE.Vector3(bx, proj.toY(em) + 1.08, bz));
          }
          let totalSpan = 0;
          for (let k = 0; k < pts3.length - 1; k++) totalSpan += pts3[k].distanceTo(pts3[k + 1]);
          const archPeak = Math.min(2.6, Math.max(0.55, totalSpan * 0.04));
          const cambered = pts3.map((p, idx) => {
            const f = idx / Math.max(1, pts3.length - 1);
            return new THREE.Vector3(p.x, p.y + Math.sin(f * Math.PI) * archPeak, p.z);
          });
          let accUv = 0;
          const pylonTops: THREE.Vector3[] = [];
          for (let i = 0; i < cambered.length - 1; i++) {
            const a = cambered[i];
            const b = cambered[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const sl = Math.hypot(dx, dz);
            if (sl < 0.08) continue;
            const nx = (-dz / sl);
            const nz = (dx / sl);
            const v0 = accUv * 0.2;
            accUv += sl;
            const v1 = accUv * 0.2;
            brDeckPos.push(
              a.x - nx * hw, a.y, a.z - nz * hw, a.x + nx * hw, a.y, a.z + nz * hw, b.x + nx * hw, b.y, b.z + nz * hw,
              a.x - nx * hw, a.y, a.z - nz * hw, b.x + nx * hw, b.y, b.z + nz * hw, b.x - nx * hw, b.y, b.z - nz * hw,
            );
            brDeckUv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
            // Concrete Parapet Walls on both sides
            brConcPos.push(
              a.x - nx * paraHw, a.y - 0.55, a.z - nz * paraHw, a.x - nx * paraHw, a.y + 0.42, a.z - nz * paraHw, b.x - nx * paraHw, b.y + 0.42, b.z - nz * paraHw,
              a.x - nx * paraHw, a.y - 0.55, a.z - nz * paraHw, b.x - nx * paraHw, b.y + 0.42, b.z - nz * paraHw, b.x - nx * paraHw, b.y - 0.55, b.z - nz * paraHw,
              a.x + nx * paraHw, a.y + 0.42, a.z + nz * paraHw, a.x + nx * paraHw, a.y - 0.55, a.z + nz * paraHw, b.x + nx * paraHw, b.y - 0.55, b.z + nz * paraHw,
              a.x + nx * paraHw, a.y + 0.42, a.z + nz * paraHw, b.x + nx * paraHw, b.y - 0.55, b.z + nz * paraHw, b.x + nx * paraHw, b.y + 0.42, b.z + nz * paraHw,
            );
            if (totalSpan >= 10 && (i === Math.floor(cambered.length * 0.3) || i === Math.floor(cambered.length * 0.7))) {
              for (const side of [-1, 1]) {
                const px = a.x + nx * paraHw * side * 0.9;
                const pz = a.z + nz * paraHw * side * 0.9;
                pushBoxSeg(brConcPos, new THREE.Vector3(px, a.y - 6.0, pz), new THREE.Vector3(px, a.y, pz), 0.45);
                if (totalSpan >= 16) {
                  const pH = Math.min(11.0, Math.max(5.5, totalSpan * 0.22));
                  const topP = new THREE.Vector3(px, a.y + pH, pz);
                  pushBoxSeg(brSteelPos, new THREE.Vector3(px, a.y, pz), topP, 0.26);
                  pylonTops.push(topP);
                }
              }
            }
          }
          for (const pTop of pylonTops) {
            for (const ai of [0, Math.floor(cambered.length * 0.5), cambered.length - 1]) {
              const ap = cambered[ai];
              if (ap) pushBoxSeg(brSteelPos, pTop, new THREE.Vector3(ap.x, ap.y + 0.35, ap.z), 0.06);
            }
          }
        }
        if (brDeckPos.length > 0) {
          const gD = new THREE.BufferGeometry();
          gD.setAttribute('position', new THREE.Float32BufferAttribute(brDeckPos, 3));
          gD.setAttribute('uv', new THREE.Float32BufferAttribute(brDeckUv, 2));
          gD.computeVertexNormals();
          const bDeckMat = new THREE.MeshStandardMaterial({
            map: aspMap,
            normalMap: aspNorm,
            roughnessMap: aspRough,
            roughness: 0.56,
            metalness: 0.18,
            side: THREE.DoubleSide,
          });
          csm.setupMaterial(bDeckMat);
          injectParallaxOcclusionAndWetness(bDeckMat, roadHeightTex, stormUniformRef.current, 0.036);
          const mD = new THREE.Mesh(gD, bDeckMat);
          mD.castShadow = true;
          mD.receiveShadow = true;
          gRoads.add(mD);
        }
        if (brConcPos.length > 0) {
          const gC = new THREE.BufferGeometry();
          gC.setAttribute('position', new THREE.Float32BufferAttribute(brConcPos, 3));
          gC.computeVertexNormals();
          gRoads.add(new THREE.Mesh(gC, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide })));
        }
        if (brSteelPos.length > 0) {
          const gS = new THREE.BufferGeometry();
          gS.setAttribute('position', new THREE.Float32BufferAttribute(brSteelPos, 3));
          gS.computeVertexNormals();
          gRoads.add(new THREE.Mesh(gS, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.88, side: THREE.DoubleSide })));
        }
      }
    }

    // C. Smooth Continuous River Channels + Filled Waterbody Polygons (Unpixelated Analytical Water Shader)
    const waterNormal = createWaterRippleNormalMap();
    waterNormalRef.current = waterNormal;
    const riverMat = createRiverWaterMaterial();
    riverMatRef.current = riverMat;

    const waterways = twin.scene_3d?.waterways || [];
    if (waterways.length > 0) {
      const riverGeoms: THREE.BufferGeometry[] = [];
      const rPos: number[] = [];
      const rUv: number[] = [];

      for (const ww of waterways) {
        if (!ww.coords || ww.coords.length < 2) continue;
        const first = ww.coords[0];
        const last = ww.coords[ww.coords.length - 1];
        const isClosedPoly =
          (ww as any).kind === 'waterbody' ||
          (ww.coords.length >= 4 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4);

        if (isClosedPoly && ww.coords.length >= 3) {
          const shape = new THREE.Shape();
          const ptsXZ: [number, number][] = [];
          let sumY = 0;
          for (let i = 0; i < ww.coords.length; i++) {
            const [rx, rz] = proj.toXZ(ww.coords[i][0], ww.coords[i][1]);
            const x = Math.max(-halfClampX, Math.min(halfClampX, rx));
            const z = Math.max(-halfClampZ, Math.min(halfClampZ, rz));
            ptsXZ.push([x, z]);
            sumY += proj.toY(sampleElevGrid(elevGrid, twin.bbox, ww.coords[i][0], ww.coords[i][1], proj.minE));
            if (i === 0) shape.moveTo(x, -z);
            else shape.lineTo(x, -z);
          }
          shape.closePath();
          const sg = new THREE.ShapeGeometry(shape);
          sg.rotateX(-Math.PI / 2);
          const avgY = sumY / Math.max(1, ww.coords.length) + 0.20;
          sg.translate(0, avgY, 0);
          // Force lake UVs near 0.5 so createRiverWaterMaterial treats body as full-opacity deep water
          const uvAttr = sg.getAttribute('uv');
          if (uvAttr) {
            for (let k = 0; k < uvAttr.count; k++) uvAttr.setXY(k, 0.5, 0.5);
          }
          const sgNonIdx = sg.index ? sg.toNonIndexed() : sg;
          sgNonIdx.computeVertexNormals();
          if ((sgNonIdx.getAttribute('position')?.count || 0) >= 3) {
            riverGeoms.push(sgNonIdx);
          }
          for (let i = 0; i < ptsXZ.length - 1; i++) {
            addBlockedSeg(ptsXZ[i][0], ptsXZ[i][1], ptsXZ[i + 1][0], ptsXZ[i + 1][1], 1.2);
          }
          continue;
        }

        // Open river/canal polyline: densify, smooth elevation gradient & compute continuous mitered banks
        const hw = ww.kind === 'river' || ww.kind === 'riverbank' ? 3.85 : ww.kind === 'canal' ? 2.15 : 1.35;
        const rawPts: THREE.Vector3[] = [];
        for (let i = 0; i < ww.coords.length; i++) {
          const [rx, rz] = proj.toXZ(ww.coords[i][0], ww.coords[i][1]);
          const x = Math.max(-halfClampX, Math.min(halfClampX, rx));
          const z = Math.max(-halfClampZ, Math.min(halfClampZ, rz));
          const y = proj.toY(sampleElevGrid(elevGrid, twin.bbox, ww.coords[i][0], ww.coords[i][1], proj.minE)) + 0.24;
          rawPts.push(new THREE.Vector3(x, y, z));
          if (i + 1 < ww.coords.length) {
            const [nxR, nzR] = proj.toXZ(ww.coords[i + 1][0], ww.coords[i + 1][1]);
            const nx = Math.max(-halfClampX, Math.min(halfClampX, nxR));
            const nz = Math.max(-halfClampZ, Math.min(halfClampZ, nzR));
            const segLen = Math.hypot(nx - x, nz - z);
            const steps = Math.min(12, Math.max(1, Math.floor(segLen / 5.5)));
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              const sLon = ww.coords[i][0] + (ww.coords[i + 1][0] - ww.coords[i][0]) * t;
              const sLat = ww.coords[i][1] + (ww.coords[i + 1][1] - ww.coords[i][1]) * t;
              const sy = proj.toY(sampleElevGrid(elevGrid, twin.bbox, sLon, sLat, proj.minE)) + 0.24;
              rawPts.push(new THREE.Vector3(x + (nx - x) * t, sy, z + (nz - z) * t));
            }
          }
        }
        if (rawPts.length < 2) continue;

        // Moving-average Z smoothing along river centerline so water never steps like cut glass
        const smoothY = rawPts.map((_, idx) => {
          let acc = 0;
          let cnt = 0;
          for (let k = Math.max(0, idx - 2); k <= Math.min(rawPts.length - 1, idx + 2); k++) {
            acc += rawPts[k].y;
            cnt++;
          }
          return acc / Math.max(1, cnt);
        });
        for (let idx = 0; idx < rawPts.length; idx++) rawPts[idx].y = smoothY[idx];

        const wMiters: { nx: number; nz: number }[] = [];
        for (let i = 0; i < rawPts.length; i++) {
          const prev = rawPts[Math.max(0, i - 1)];
          const curr = rawPts[i];
          const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
          let dx1 = curr.x - prev.x;
          let dz1 = curr.z - prev.z;
          const l1 = Math.hypot(dx1, dz1);
          if (l1 > 1e-4) { dx1 /= l1; dz1 /= l1; }
          let dx2 = next.x - curr.x;
          let dz2 = next.z - curr.z;
          const l2 = Math.hypot(dx2, dz2);
          if (l2 > 1e-4) { dx2 /= l2; dz2 /= l2; }
          if (l1 <= 1e-4) { dx1 = dx2; dz1 = dz2; }
          else if (l2 <= 1e-4) { dx2 = dx1; dz2 = dz1; }
          let mx = -(dz1 + dz2);
          let mz = dx1 + dx2;
          const mLen = Math.hypot(mx, mz);
          if (mLen < 1e-4) wMiters.push({ nx: -dz2, nz: dx2 });
          else {
            mx /= mLen;
            mz /= mLen;
            const sc = Math.min(1.65, 1.0 / Math.max(0.5, mx * -dz2 + mz * dx2));
            wMiters.push({ nx: mx * sc, nz: mz * sc });
          }
        }

        let vAcc = 0;
        for (let i = 0; i < rawPts.length - 1; i++) {
          const p1 = rawPts[i];
          const p2 = rawPts[i + 1];
          const sl = Math.hypot(p2.x - p1.x, p2.z - p1.z);
          if (sl < 0.08) continue;
          addBlockedSeg(p1.x, p1.z, p2.x, p2.z, hw + 0.65);
          const n1x = wMiters[i].nx * hw;
          const n1z = wMiters[i].nz * hw;
          const n2x = wMiters[i + 1].nx * hw;
          const n2z = wMiters[i + 1].nz * hw;
          const vNext = vAcc + sl * 0.25;
          rPos.push(
            p1.x - n1x, p1.y, p1.z - n1z,
            p1.x + n1x, p1.y, p1.z + n1z,
            p2.x + n2x, p2.y, p2.z + n2z,
            p1.x - n1x, p1.y, p1.z - n1z,
            p2.x + n2x, p2.y, p2.z + n2z,
            p2.x - n2x, p2.y, p2.z - n2z,
          );
          rUv.push(0, vAcc, 1, vAcc, 1, vNext, 0, vAcc, 1, vNext, 0, vNext);
          vAcc = vNext;
        }
      }

      if (rPos.length > 0) {
        const ribbonGeom = new THREE.BufferGeometry();
        ribbonGeom.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
        ribbonGeom.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
        ribbonGeom.computeVertexNormals();
        riverGeoms.push(ribbonGeom);
      }

      if (riverGeoms.length > 0) {
        const mergedRiver = riverGeoms.length === 1 ? riverGeoms[0] : mergeGeometries(riverGeoms, false);
        if (mergedRiver) {
          const riverMesh = new THREE.Mesh(mergedRiver, riverMat);
          gWaterways.add(riverMesh);
        }
      }
    }

    // D. Simulation-Driven Spatial Flood Surface (192x192 Analytical Ripples, Dry Ridges Masked Out)
    const wSegs = 192;
    const floodGeom = new THREE.PlaneGeometry(proj.spanX - 1.0, proj.spanZ - 1.0, wSegs, wSegs);
    floodGeom.rotateX(-Math.PI / 2);
    const fPos = floodGeom.attributes.position;
    const groundYAttr = new Float32Array(fPos.count);
    const peakWaterYAttr = new Float32Array(fPos.count);
    const simDepthAttr = new Float32Array(fPos.count);
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fz = fPos.getZ(i);
      const fLon = proj.minLon + (fx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
      const fLat = proj.minLat + (0.5 - fz / Math.max(1, proj.spanZ)) * proj.dLat;
      const gy = proj.toY(sampleElevGrid(elevGrid, twin.bbox, fLon, fLat, proj.minE));
      groundYAttr[i] = gy;
      peakWaterYAttr[i] = gy - 1.6;
      simDepthAttr[i] = 0;
    }
    floodGeom.setAttribute('aGroundY', new THREE.BufferAttribute(groundYAttr, 1));
    floodGeom.setAttribute('aPeakWaterY', new THREE.BufferAttribute(peakWaterYAttr, 1));
    floodGeom.setAttribute('aSimDepth', new THREE.BufferAttribute(simDepthAttr, 1));

    const floodHalfSpan = new THREE.Vector2(proj.spanX * 0.492, proj.spanZ * 0.492);
    const floodMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b5e73,
      roughness: 0.05,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    floodMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterWaveTimeRef.current;
      shader.uniforms.uFloodY = waterFloodYUniformRef.current;
      shader.uniforms.uFloodProgress = waterFloodProgressRef.current;
      shader.uniforms.uHalfSpan = { value: floodHalfSpan };
      shader.uniforms.uWaveDir = waveDirUniformRef.current;
      shader.uniforms.uWaveMode = waveModeUniformRef.current;
      shader.uniforms.uRipples = rippleCentersRef.current;
      shader.vertexShader =
        `uniform float uWaterTime;\nuniform float uFloodY;\nuniform float uFloodProgress;\nuniform vec2 uHalfSpan;\nuniform vec2 uWaveDir;\nuniform float uWaveMode;\nattribute float aGroundY;\nattribute float aPeakWaterY;\nattribute float aSimDepth;\nvarying float vGroundY;\nvarying float vSimDepth;\nvarying float vWaterWorldY;\nvarying vec2 vWaterXZ;\nvarying float vWaveMask;\nvarying float vFloodJac;\n` +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float normAlong = dot(transformed.xz / max(vec2(1.0), uHalfSpan), uWaveDir) * 0.5 + 0.5;
          float frontPos = mix(-0.18, 1.35, clamp(uFloodProgress, 0.0, 1.0));
          float dirArrival = uWaveMode > 0.5 ? (1.0 - smoothstep(frontPos - 0.16, frontPos + 0.14, normAlong)) : clamp(uFloodProgress * 1.15, 0.0, 1.0);
          float crestBoost = uWaveMode > 0.5 ? exp(-pow((normAlong - frontPos) * 8.5, 2.0)) * (uWaveMode > 1.5 ? 2.8 : 0.95) * step(0.03, uFloodProgress) : 0.0;
          float localProg = clamp(dirArrival, 0.0, 1.0);
          float targetSurfY = aSimDepth > 0.02
            ? mix(aGroundY - 0.85, aPeakWaterY, localProg) + crestBoost
            : (aSimDepth < -0.5 ? uFloodY + crestBoost : (aGroundY - 2.2));
          float waveScale = aSimDepth == 0.0 ? 0.0 : localProg;
          // Trochoidal Gerstner Surge Wave Displacement + Horizontal Pinch
          float ph1 = (transformed.x * 0.18 - transformed.z * 0.09) - uWaterTime * 1.9;
          float ph2 = (transformed.x * 0.11 + transformed.z * 0.24) - uWaterTime * 2.55;
          transformed.x += (cos(ph1) * 0.22 + cos(ph2) * 0.14) * waveScale;
          transformed.z += (cos(ph1) * -0.11 + cos(ph2) * 0.22) * waveScale;
          float waveA = sin(ph1) * 0.24 * waveScale;
          float waveB = sin(ph2) * 0.14 * waveScale;
          transformed.y = targetSurfY + waveA + waveB;
          vFloodJac = 1.0 - 0.38 * (sin(ph1) + sin(ph2)) * waveScale;
          vGroundY = aGroundY;
          vSimDepth = aSimDepth * localProg;
          vWaveMask = localProg;
          vWaterXZ = transformed.xz;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vWaterWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`,
        );
      shader.fragmentShader =
        `uniform float uWaterTime;\nuniform float uFloodProgress;\nuniform vec2 uHalfSpan;\nuniform vec4 uRipples[6];\nvarying float vGroundY;\nvarying float vSimDepth;\nvarying float vWaterWorldY;\nvarying vec2 vWaterXZ;\nvarying float vWaveMask;\nvarying float vFloodJac;\n` +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float geomDepth = max(0.0, vWaterWorldY - vGroundY);
          float depth = vSimDepth >= 0.0 ? min(geomDepth, vSimDepth * 1.35) : geomDepth;
          // Beer-Lambert Depth Absorption inside inundated urban streets & flood basin
          vec3 floodTrans = exp(-depth * vec3(0.52, 0.18, 0.11));
          vec3 shallowCol = mix(vec3(0.04, 0.28, 0.42), vec3(0.24, 0.56, 0.54), clamp(floodTrans.g, 0.0, 0.88));
          vec3 deepCol = vec3(0.015, 0.18, 0.36);
          diffuseColor.rgb = mix(deepCol, shallowCol, clamp(floodTrans.g, 0.0, 1.0));
          float swirl = sin(depth * 22.0 - uWaterTime * 4.2 + sin(vWaterXZ.x * 0.35) * 2.0 + cos(vWaterXZ.y * 0.32) * 2.0);
          float jacFoam = (1.0 - smoothstep(0.36, 0.76, vFloodJac)) * 0.65;
          float foamBand = (1.0 - smoothstep(0.01, 0.55, depth)) * smoothstep(0.15, 0.92, 0.5 + 0.5 * swirl);
          float frontFoam = (1.0 - smoothstep(0.12, 0.85, vWaveMask)) * smoothstep(0.02, 0.12, vWaveMask);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), clamp(foamBand * 0.85 + frontFoam * 0.78 + jacFoam, 0.0, 1.0));
          float edgeFadeX = 1.0 - smoothstep(uHalfSpan.x - 16.0, uHalfSpan.x, abs(vWaterXZ.x));
          float edgeFadeZ = 1.0 - smoothstep(uHalfSpan.y - 16.0, uHalfSpan.y, abs(vWaterXZ.y));
          float dryMask = smoothstep(0.02, 0.10, depth) * smoothstep(0.01, 0.06, uFloodProgress) * smoothstep(0.02, 0.12, vWaveMask);
          diffuseColor.a = mix(0.42, 0.94, clamp(depth * 0.65, 0.0, 1.0)) * dryMask * edgeFadeX * edgeFadeZ;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float ripX = cos(vWaterXZ.x * 2.1 + uWaterTime * 2.4) * 0.045 + cos(vWaterXZ.x * 4.7 - vWaterXZ.y * 3.1 - uWaterTime * 3.1) * 0.028;
          float ripZ = sin(vWaterXZ.y * 2.3 - uWaterTime * 2.1) * 0.045 + sin(vWaterXZ.y * 5.2 + vWaterXZ.x * 2.7 + uWaterTime * 2.9) * 0.028;
          for (int i = 0; i < 6; i++) {
            vec4 rp = uRipples[i];
            if (rp.w > 0.01) {
              vec2 dR = vWaterXZ - rp.xy;
              float distR = length(dR) + 0.01;
              float waveR = cos(distR * 1.15 - (uWaterTime - rp.z) * 7.0) * exp(-distR * 0.075) * rp.w;
              vec2 dirR = dR / distR;
              ripX += dirR.x * waveR * 0.24;
              ripZ += dirR.y * waveR * 0.24;
            }
          }
          normal = normalize(normal + vec3(ripX, 0.0, ripZ));`,
        );
    };
    const floodMesh = new THREE.Mesh(floodGeom, floodMat);
    floodMesh.receiveShadow = true;
    const initDryY = proj.toY(proj.minE - 1.5);
    floodMesh.position.y = 0;
    targetFloodYRef.current = initDryY;
    currentFloodYRef.current = initDryY;
    targetFloodFactorRef.current = 0;
    currentFloodFactorRef.current = 0;
    gFlood.visible = false;
    floodMeshRef.current = floodMesh;
    gFlood.add(floodMesh);

    // Coastal Beach Ocean (GPU Gerstner Waves + Jacobian Foam + Beer-Lambert Depth Absorption + Buoyant Craft + GPU-Instanced Palms)
    oceanMeshRef.current = null;
    tsunamiWallRef.current = null;
    seaFoamRef.current = [];
    buoyantCraftRef.current = [];
    const skyHorizonUniformRef = { value: new THREE.Color(0x82c7fc) };
    if (skyShaderRef.current?.uniforms?.uSkyHorizon) {
      skyHorizonUniformRef.value = skyShaderRef.current.uniforms.uSkyHorizon.value;
    }

    if (hasCoastalSea) {
      const seaLevelY = proj.toY(1.2);
      const oceanGeo = new THREE.PlaneGeometry(proj.spanX * 1.45, proj.spanZ * 1.95, 96, 96);
      oceanGeo.rotateX(-Math.PI / 2);
      const oceanMat = createGerstnerOceanMaterial({
        timeUniform: waterWaveTimeRef.current,
        sunDirUniform: skySunDirRef.current,
        skyColorUniform: skyHorizonUniformRef,
        stormUniform: stormUniformRef.current,
        ampScaleUniform: oceanAmpScaleRef.current,
        rippleCentersUniform: rippleCentersRef.current,
        shoreXStart: proj.spanX * 0.16,
        shoreDepthSlope: 0.055,
      });
      const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
      oceanMesh.position.set(proj.spanX * 0.86, seaLevelY, 0);
      oceanMesh.receiveShadow = true;
      scene.add(oceanMesh);
      oceanMeshRef.current = oceanMesh;

      // Buoyant Coastal Emergency Rescue Craft pitching & climbing Gerstner crests (zero ocean clipping!)
      const hullMat = applyClearcoatFlakeMaterial(new THREE.MeshStandardMaterial({ color: 0xdc2626 }), dynamicEnvTexRef.current, waterWaveTimeRef.current, false);
      const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.35 });
      const craftWindMat = applyClearcoatFlakeMaterial(undefined, dynamicEnvTexRef.current, waterWaveTimeRef.current, true);
      const oakWoodPbr = createPorosityWoodPbrTextures();
      const deckOakMat = new THREE.MeshStandardMaterial({
        map: oakWoodPbr.map,
        normalMap: oakWoodPbr.normalMap,
        roughnessMap: oakWoodPbr.roughnessMap,
        roughness: 0.55,
      });
      csm.setupMaterial(hullMat);
      csm.setupMaterial(cabinMat);
      for (let bi = 0; bi < 3; bi++) {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.2, 3.6), hullMat);
        hull.position.y = 0.2;
        hull.castShadow = true;
        const bow = new THREE.Mesh(new THREE.ConeGeometry(1.85, 3.2, 4), hullMat);
        bow.rotation.z = -Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(5.9, 0.25, 0);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 3.2), deckOakMat);
        deck.position.y = 1.32;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 2.5), cabinMat);
        cabin.position.set(-0.6, 2.4, 0);
        cabin.castShadow = true;
        const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.54), craftWindMat);
        visor.position.set(0.75, 2.55, 0);
        boat.add(hull, bow, deck, cabin, visor);
        const bx = proj.spanX * (0.28 + bi * 0.085);
        const bz = (bi - 1) * proj.spanZ * 0.22;
        boat.position.set(bx, seaLevelY + 0.5, bz);
        scene.add(boat);
        buoyantCraftRef.current.push({
          group: boat,
          baseX: bx,
          baseZ: bz,
          baseY: seaLevelY + 0.35,
          yaw: 0.3 + bi * 0.6,
          phase: bi * 2.1,
          orbitR: 26 + bi * 12,
          speed: 0.22 + bi * 0.06,
        });
      }

      // Rolling white sea-foam surf lines along golden sandy shoreline
      for (let fi = 0; fi < 4; fi++) {
        const foamGeo = new THREE.PlaneGeometry(5.5 + fi * 1.2, proj.spanZ * 1.06, 1, 24);
        foamGeo.rotateX(-Math.PI / 2);
        const foamMat = new THREE.MeshBasicMaterial({
          color: 0xf0f9ff,
          transparent: true,
          opacity: 0.62 - fi * 0.1,
          depthWrite: false,
        });
        const foam = new THREE.Mesh(foamGeo, foamMat);
        foam.position.set(proj.spanX * (0.20 + fi * 0.032), seaLevelY + 0.35 + fi * 0.05, 0);
        foam.userData.baseX = foam.position.x;
        foam.userData.phase = fi * 1.4;
        scene.add(foam);
        seaFoamRef.current.push(foam);
      }

      // Wet-Porosity Oak Boardwalk Promenade with Wood Grain PBR + POM
      const boardwalkGeo = new THREE.BoxGeometry(10.5, 0.9, proj.spanZ * 0.86);
      const boardwalkMat = new THREE.MeshStandardMaterial({
        map: oakWoodPbr.map,
        normalMap: oakWoodPbr.normalMap,
        roughnessMap: oakWoodPbr.roughnessMap,
        roughness: 0.68,
        metalness: 0.06,
      });
      csm.setupMaterial(boardwalkMat);
      injectParallaxOcclusionAndWetness(boardwalkMat, createRoadHeightMapTexture(), stormUniformRef.current, 0.025);
      const boardwalk = new THREE.Mesh(boardwalkGeo, boardwalkMat);
      boardwalk.position.set(proj.spanX * 0.105, proj.toY(4.4) + 0.3, 0);
      boardwalk.receiveShadow = true;
      boardwalk.castShadow = true;
      scene.add(boardwalk);

      // GPU-Instanced Beach Umbrellas along the dry golden sand
      const umbColors = [0xf43f5e, 0xf59e0b, 0x06b6d4, 0x10b981, 0xa855f7, 0xfb923c];
      const poleGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.4, 6);
      poleGeo.translate(0, 2.2, 0);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
      const canopyGeo = new THREE.ConeGeometry(4.2, 2.0, 8);
      canopyGeo.translate(0, 4.6, 0);
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
      csm.setupMaterial(canopyMat);
      const umbCount = 52;
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, umbCount);
      const canInst = new THREE.InstancedMesh(canopyGeo, canopyMat, umbCount);
      canInst.castShadow = true;
      const uDummy = new THREE.Object3D();
      const uColor = new THREE.Color();
      for (let ui = 0; ui < umbCount; ui++) {
        const uz = ((ui / (umbCount - 1)) - 0.5) * proj.spanZ * 0.84;
        const ux = proj.spanX * (0.135 + ((ui * 37) % 10) * 0.0052);
        uDummy.position.set(ux, proj.toY(3.1), uz);
        uDummy.rotation.set(0, ui * 0.7, ((ui % 3) - 1) * 0.1);
        uDummy.scale.setScalar(1);
        uDummy.updateMatrix();
        poleInst.setMatrixAt(ui, uDummy.matrix);
        canInst.setMatrixAt(ui, uDummy.matrix);
        uColor.setHex(umbColors[ui % umbColors.length]);
        canInst.setColorAt(ui, uColor);
      }
      poleInst.instanceMatrix.needsUpdate = true;
      canInst.instanceMatrix.needsUpdate = true;
      if (canInst.instanceColor) canInst.instanceColor.needsUpdate = true;
      scene.add(poleInst, canInst);

      // GPU-Instanced Coastal Palm Jungle (110 trunks + 550 fronds with Backlit Leaf Translucency SSS!)
      const palmCount = 110;
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 10.5, 6);
      trunkGeo.translate(0, 5.2, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 });
      csm.setupMaterial(trunkMat);
      const frondGeo = new THREE.ConeGeometry(3.8, 1.4, 5);
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x16803d, roughness: 0.68 });
      csm.setupMaterial(frondMat);
      injectLeafTranslucencySSS(frondMat, skySunDirRef.current, waterWaveTimeRef.current, windSpeedUniformRef.current);

      const palmTrunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
      palmTrunkInst.castShadow = true;
      const palmFrondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCount * 5);
      palmFrondInst.castShadow = true;
      const pDummy = new THREE.Object3D();
      const fDummy = new THREE.Object3D();
      const palmTint = new THREE.Color();
      let fIdx = 0;
      for (let pi = 0; pi < palmCount; pi++) {
        const side = pi % 3 === 0 ? 0.114 : pi % 2 === 0 ? 0.128 : 0.146;
        const pz = ((Math.floor(pi / 2) / (palmCount * 0.5)) - 0.5) * proj.spanZ * 0.90 + ((pi * 13) % 7) - 3;
        const px = proj.spanX * (side + ((pi * 19) % 5) * 0.0042);
        const py = proj.toY(3.6);
        const leanZ = ((pi % 5) - 2) * 0.04;
        pDummy.position.set(px, py, pz);
        pDummy.rotation.set(0, pi * 0.9, leanZ);
        pDummy.scale.setScalar(0.85 + (pi % 4) * 0.12);
        pDummy.updateMatrix();
        palmTrunkInst.setMatrixAt(pi, pDummy.matrix);
        const crownY = py + 10.1 * pDummy.scale.y;
        for (let fi = 0; fi < 5; fi++) {
          const ang = (fi * Math.PI * 2) / 5 + pi * 0.3;
          fDummy.position.set(px + Math.cos(ang) * 2.0, crownY, pz + Math.sin(ang) * 2.0);
          fDummy.rotation.set(-Math.sin(ang) * 0.55, 0, Math.cos(ang) * 0.55);
          fDummy.scale.set(0.65, 0.55, 1.45);
          fDummy.updateMatrix();
          palmFrondInst.setMatrixAt(fIdx, fDummy.matrix);
          palmTint.setHSL(0.32 + (fi % 3) * 0.018, 0.62, 0.32 + (pi % 3) * 0.05);
          palmFrondInst.setColorAt(fIdx, palmTint);
          fIdx++;
        }
      }
      palmTrunkInst.instanceMatrix.needsUpdate = true;
      palmFrondInst.instanceMatrix.needsUpdate = true;
      if (palmFrondInst.instanceColor) palmFrondInst.instanceColor.needsUpdate = true;
      scene.add(palmTrunkInst, palmFrondInst);
    }

    // Dynamic 3D Directional Surge / Tsunami Wave Wall (active on ALL cities for East River, West Runoff, North Surge, & Coastal Tsunami!)
    const waveLen = Math.max(proj.spanX, proj.spanZ) * 1.18;
    const waveGeo = new THREE.CylinderGeometry(7.5, 14.5, waveLen, 24, 1, false, 0, Math.PI * 1.2);
    waveGeo.rotateZ(Math.PI / 2);
    waveGeo.rotateY(Math.PI / 2);
    const waveMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.3,
      roughness: 0.2,
      transparent: true,
      opacity: 0.84,
    });
    const tWall = new THREE.Mesh(waveGeo, waveMat);
    tWall.visible = false;
    scene.add(tWall);
    tsunamiWallRef.current = tWall;

    // GPU Particle Rain Curtain (4,600 streaks) + Cyclone Swirling Wind (900 streaks) animated 100% on GPU
    const rainLines = createGpuRainParticleSystem(4600, proj.spanX, proj.spanZ, waterWaveTimeRef.current, windSpeedUniformRef.current);
    rainLines.visible = false;
    scene.add(rainLines);
    rainPointsRef.current = rainLines;

    const windLines = createGpuWindParticleSystem(900, proj.spanX, proj.spanZ, waterWaveTimeRef.current, windSpeedUniformRef.current);
    windLines.visible = false;
    scene.add(windLines);
    windPointsRef.current = windLines;

    // Ground Splash Ripple Rings during Heavy Rain
    const splashGroup = new THREE.Group();
    splashGroup.visible = false;
    const splashGeo = new THREE.RingGeometry(1.1, 1.9, 16);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let si = 0; si < 42; si++) {
      const ring = new THREE.Mesh(splashGeo, splashMat);
      ring.position.set(
        (Math.random() - 0.5) * proj.spanX * 0.85,
        proj.toY(proj.minE + 0.6) + 0.5,
        (Math.random() - 0.5) * proj.spanZ * 0.85,
      );
      ring.userData.phase = Math.random();
      splashGroup.add(ring);
    }
    scene.add(splashGroup);
    splashGroupRef.current = splashGroup;

    // Branched Fractal Lightning Bolts (recursive midpoint-displacement trunks + forked branches)
    const lightningGroup = new THREE.Group();
    lightningGroup.visible = false;
    const bolts: THREE.Group[] = [];
    const boltAnchors: [number, number][] = [
      [-proj.spanX * 0.22, -proj.spanZ * 0.14],
      [proj.spanX * 0.18, proj.spanZ * 0.10],
      [-proj.spanX * 0.04, proj.spanZ * 0.22],
      [proj.spanX * 0.08, -proj.spanZ * 0.25],
    ];
    boltAnchors.forEach(([bx, bz]) => {
      const b = buildFractalLightningBolt(bx, bz);
      bolts.push(b);
      lightningGroup.add(b);
    });
    scene.add(lightningGroup);
    lightningGroupRef.current = lightningGroup;
    lightningBoltsRef.current = bolts;
    const lLight = new THREE.PointLight(0xbae6fd, 0, 900, 1.5);
    lLight.position.set(0, 160, 0);
    scene.add(lLight);
    lightningLightRef.current = lLight;

    // 3 Sculpted Relief Helicopters (Clearcoat cockpit glass + Per-Object Rotor Motion Blur Discs)
    helicoptersRef.current = [];
    motionBlurTrailsRef.current = [];
    const heliBodyMat = applyClearcoatFlakeMaterial(new THREE.MeshStandardMaterial({ color: 0xf8fafc }), dynamicEnvTexRef.current, waterWaveTimeRef.current, false);
    const heliStripeMat = applyClearcoatFlakeMaterial(new THREE.MeshStandardMaterial({ color: 0xef4444 }), dynamicEnvTexRef.current, waterWaveTimeRef.current, false);
    const heliGlassMat = applyClearcoatFlakeMaterial(new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }), dynamicEnvTexRef.current, waterWaveTimeRef.current, true);
    const heliMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    const rotorBlurMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    for (let hi = 0; hi < 3; hi++) {
      const hg = new THREE.Group();
      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 2.6), heliBodyMat);
      hg.add(fuselage);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 10), heliGlassMat);
      canopy.position.set(2.4, 0.2, 0);
      canopy.scale.set(1.25, 0.88, 0.86);
      hg.add(canopy);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.75, 2.72), heliStripeMat);
      hg.add(stripe);
      const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.72, 0.72), heliBodyMat);
      tailBoom.position.set(-5.8, 0.3, 0);
      hg.add(tailBoom);
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.32), heliStripeMat);
      tailFin.position.set(-9.1, 1.0, 0);
      hg.add(tailFin);
      const skidL = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.22, 0.25), heliMetalMat);
      skidL.position.set(0.2, -1.75, 1.25);
      const skidR = skidL.clone();
      skidR.position.z = -1.25;
      hg.add(skidL, skidR);

      const mainRotor = new THREE.Group();
      mainRotor.position.set(0.2, 1.75, 0);
      const mBladeA = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.14, 0.42), heliMetalMat);
      const mBladeB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 11.5), heliMetalMat);
      const blurDisc = new THREE.Mesh(new THREE.RingGeometry(1.6, 5.75, 24), rotorBlurMat);
      blurDisc.rotation.x = -Math.PI / 2;
      mainRotor.add(mBladeA, mBladeB, blurDisc);
      hg.add(mainRotor);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(-9.3, 1.5, 0.4);
      const tBladeA = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.12), heliMetalMat);
      tailRotor.add(tBladeA);
      hg.add(tailRotor);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 }),
      );
      beacon.position.set(-0.5, -1.55, 0);
      hg.add(beacon);

      hg.scale.setScalar(2.4);
      hg.visible = false;
      scene.add(hg);
      helicoptersRef.current.push({
        group: hg,
        mainRotor,
        tailRotor,
        beacon,
        radius: 145 + hi * 65,
        speed: 0.14 + hi * 0.035,
        alt: 95 + hi * 24,
        phase: hi * 2.1,
      });
    }

    // E. Exact 1:1 OSM Footprint Extruded City Architecture (Zero Box Overlap) + Blender Sculpted Vehicles & Trees
    // Mark base terrain/roads ready immediately so 3D viewport never stalls behind HTTP fetches
    setSceneReady(true);
    const loader = new GLTFLoader();
    Promise.all(
      GLB_KEYS.map(
        (key) =>
          new Promise<[string, THREE.Group]>((resolve) => {
            const cachedTpl = GLB_TEMPLATE_CACHE.get(key);
            if (cachedTpl) {
              resolve([key, cachedTpl]);
              return;
            }
            let settled = false;
            const guardTimer = window.setTimeout(() => {
              if (!settled) {
                settled = true;
                resolve([key, new THREE.Group()]);
              }
            }, 4000);
            loader.load(
              `/assets/models/${key}.glb`,
              (gltf) => {
                window.clearTimeout(guardTimer);
                if (!settled) {
                  settled = true;
                  GLB_TEMPLATE_CACHE.set(key, gltf.scene);
                  resolve([key, gltf.scene]);
                }
              },
              undefined,
              () => {
                window.clearTimeout(guardTimer);
                if (!settled) {
                  settled = true;
                  resolve([key, new THREE.Group()]);
                }
              },
            );
          }),
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, THREE.Group> = {};
        for (const [k, grp] of entries) map[k] = grp;
        templatesRef.current = map;

        const nodeXZ = twin.nodes.map((n) => proj.toXZ(n.lon, n.lat));
        const bldgs = twin.scene_3d?.buildings || [];

        const makeExtrudedFacadeMaterial = (variant: 'res' | 'comm' | 'civic', roofHex: number) => {
          const { map: facMap, emissiveMap: facEm } = createProceduralBuildingFacadeTexture(variant);
          const mat = new THREE.MeshStandardMaterial({
            map: facMap,
            emissiveMap: facEm,
            emissive: new THREE.Color(variant === 'comm' ? 0xffe4b8 : 0xffd288),
            emissiveIntensity: variant === 'comm' ? 0.55 : 0.42,
            roughness: variant === 'comm' ? 0.28 : 0.68,
            metalness: variant === 'comm' ? 0.52 : 0.10,
            envMap: dynamicEnvTexRef.current.value,
            envMapIntensity: variant === 'comm' ? 1.25 : 0.65,
          });
          setupCsmRef.current?.(mat);
          const roofColor = new THREE.Color(roofHex);
          chainOnBeforeCompile(mat, `sarathi_facade_${variant}`, (shader) => {
            shader.uniforms.uRoofCol = { value: roofColor };
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nvarying float vRoofWeight;')
              .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoofWeight = smoothstep(0.55, 0.85, normal.y);');
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', '#include <common>\nuniform vec3 uRoofCol;\nvarying float vRoofWeight;')
              .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uRoofCol, vRoofWeight);')
              .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= (1.0 - vRoofWeight);');
          });
          return mat;
        };

        type BucketAcc = { pos: number[]; norm: number[]; uv: number[] };
        const footprintBuckets: Record<'res' | 'comm' | 'civic' | 'plinth', BucketAcc> = {
          res: { pos: [], norm: [], uv: [] },
          comm: { pos: [], norm: [], uv: [] },
          civic: { pos: [], norm: [], uv: [] },
          plinth: { pos: [], norm: [], uv: [] },
        };
        const treeSpots: { pos: THREE.Vector3; yaw: number; scale: THREE.Vector3 }[] = [];

        const pushTriQuad = (
          bkt: BucketAcc,
          x0: number,
          z0: number,
          x1: number,
          z1: number,
          yBot: number,
          yTop: number,
          sSign: number,
          uvScale = 0.55,
        ) => {
          const ex = x1 - x0;
          const ez = z1 - z0;
          const elen = Math.hypot(ex, ez);
          if (elen < 0.015) return;
          const nx = (ez / elen) * sSign;
          const nz = (-ex / elen) * sSign;
          const uvU = elen * uvScale;
          const uvV = Math.max(0.25, (yTop - yBot) * 0.52);
          if (sSign > 0) {
            bkt.pos.push(x0, yBot, z0, x0, yTop, z0, x1, yTop, z1, x0, yBot, z0, x1, yTop, z1, x1, yBot, z1);
            bkt.uv.push(0, 0, 0, uvV, uvU, uvV, 0, 0, uvU, uvV, uvU, 0);
          } else {
            bkt.pos.push(x0, yBot, z0, x1, yTop, z1, x0, yTop, z0, x0, yBot, z0, x1, yBot, z1, x1, yTop, z1);
            bkt.uv.push(0, 0, uvU, uvV, 0, uvV, 0, 0, uvU, 0, uvU, uvV);
          }
          bkt.norm.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
        };

        const pushRoofPolygon = (bkt: BucketAcc, polyXZ: [number, number][], yTop: number) => {
          const contour = polyXZ.map(([px, pz]) => new THREE.Vector2(px, pz));
          const roofTris = THREE.ShapeUtils.triangulateShape(contour, []);
          for (let t = 0; t < roofTris.length; t++) {
            const [i0, i1, i2] = roofTris[t];
            const a = polyXZ[i0];
            let bPt = polyXZ[i1];
            let cPt = polyXZ[i2];
            if (!a || !bPt || !cPt) continue;
            const crY = (bPt[1] - a[1]) * (cPt[0] - a[0]) - (bPt[0] - a[0]) * (cPt[1] - a[1]);
            if (crY < 0) {
              const tmp = bPt;
              bPt = cPt;
              cPt = tmp;
            }
            bkt.pos.push(a[0], yTop, a[1], bPt[0], yTop, bPt[1], cPt[0], yTop, cPt[1]);
            bkt.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
            bkt.uv.push(a[0] * 0.1, a[1] * 0.1, bPt[0] * 0.1, bPt[1] * 0.1, cPt[0] * 0.1, cPt[1] * 0.1);
          }
        };

        const metersPerUnit = (proj.kmMax * 1000) / BASE_WORLD_SPAN;
        const treeStride = Math.max(5, Math.floor(bldgs.length / 880));

        bldgs.forEach((b, idx) => {
          const pts = b.polygon;
          if (!pts || pts.length < 3) return;
          let cx = 0;
          let cz = 0;
          let minX = Infinity;
          let maxX = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;
          const xzs: [number, number][] = [];
          for (const [lon, lat] of pts) {
            const [x, z] = proj.toXZ(lon, lat);
            if (xzs.length === 0 || Math.hypot(x - xzs[xzs.length - 1][0], z - xzs[xzs.length - 1][1]) > 0.015) {
              xzs.push([x, z]);
              cx += x;
              cz += z;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (z < minZ) minZ = z;
              if (z > maxZ) maxZ = z;
            }
          }
          if (xzs.length >= 2 && Math.hypot(xzs[0][0] - xzs[xzs.length - 1][0], xzs[0][1] - xzs[xzs.length - 1][1]) < 0.015) {
            const popped = xzs.pop()!;
            cx -= popped[0];
            cz -= popped[1];
          }
          if (xzs.length < 3) return;
          cx /= xzs.length;
          cz /= xzs.length;
          if (Math.abs(cx) > halfClampX || Math.abs(cz) > halfClampZ) return;
          if (nodeXZ.some(([nx, nz]) => Math.hypot(cx - nx, cz - nz) < 4.5)) return;
          if (isNearBlockedSeg(cx, cz, 0.35)) return;

          let minElev = Number.POSITIVE_INFINITY;
          let maxElev = Number.NEGATIVE_INFINITY;
          for (const pt of pts) {
            const ev = sampleElevGrid(elevGrid, twin.bbox, pt[0], pt[1], b.ground_elev_m);
            if (ev < minElev) minElev = ev;
            if (ev > maxElev) maxElev = ev;
          }
          const cenLon = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
          const cenLat = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
          const cenElev = sampleElevGrid(elevGrid, twin.bbox, cenLon, cenLat, b.ground_elev_m);
          if (!Number.isFinite(minElev)) minElev = cenElev;
          if (!Number.isFinite(maxElev)) maxElev = cenElev;
          const baseY = proj.toY(maxElev) + 0.04;
          const minCornerY = proj.toY(minElev);
          const bSpan = Math.max(0.28, Math.min(maxX - minX, maxZ - minZ), Math.max(maxX - minX, maxZ - minZ) * 0.65);

          // Deterministic hash for diverse city architecture across footprints
          const styleHash = Math.abs(Math.round(cx * 37.3 + cz * 71.7)) % 6;
          let variant: 'res' | 'comm' | 'civic' = 'res';
          const isMall = b.building_role === 'mall' || b.roof_type === 'mall_atrium' || b.building === 'mall';
          if (isMall || b.building === 'commercial' || b.building === 'office' || b.building === 'retail' || (styleHash === 4 && bSpan > 0.9)) variant = 'comm';
          else if (
            b.amenity === 'hospital' ||
            b.building === 'public' ||
            b.building === 'university' ||
            b.building === 'school' ||
            b.building === 'civic' ||
            styleHash === 5
          ) {
            variant = 'civic';
          }
          const styleHeightBoost = isMall ? 2.6 : styleHash === 2 ? 2.9 : variant === 'comm' ? 2.25 : variant === 'civic' ? 1.55 : 1.7;
          const rawH = (b.height_m / Math.max(5.5, metersPerUnit * 0.55)) * styleHeightBoost;
          const maxAspectH = Math.max(1.35, bSpan * (isMall ? 3.2 : styleHash === 2 ? 3.8 : variant === 'comm' ? 2.9 : 2.1));
          const h = Math.min(16.0, Math.min(maxAspectH, Math.max(1.15, rawH)));
          const topY = baseY + h;

          let nearId: string | null = null;
          let nearNm: string | null = null;
          let bestND = Infinity;
          for (const nd of twin.nodes) {
            const d2 = (nd.lon - cenLon) * (nd.lon - cenLon) + (nd.lat - cenLat) * (nd.lat - cenLat);
            if (d2 < bestND) {
              bestND = d2;
              nearId = nd.node_id;
              nearNm = nd.name;
            }
          }
          buildingPickListRef.current.push({
            name: b.name || (isMall ? `Commercial Plaza #${idx + 1}` : variant === 'comm' ? `Office Tower #${idx + 1}` : variant === 'civic' ? `Public Civic Hall #${idx + 1}` : `City Residence #${idx + 1}`),
            category: isMall ? 'Commercial / Mall' : b.amenity === 'hospital' ? 'Healthcare Campus' : variant === 'comm' ? 'Commercial / Business' : variant === 'civic' ? 'Civic / Public' : 'Residential Housing',
            roofType: String(b.roof_type || 'parapet_flat'),
            heightM: Math.round(Number(b.height_m || h * 3.8)),
            floors: Number(b.floors || Math.max(1, Math.round(Number(b.height_m || 12) / 3.4))),
            groundElevM: Math.round(cenElev * 10) / 10,
            lon: cenLon,
            lat: cenLat,
            wx: cx,
            wy: baseY,
            wz: cz,
            nearestNodeId: nearId,
            nearestNodeName: nearNm,
          });

          // Signed area in (x, z) to orient walls cleanly outward without ExtrudeGeometry allocation overhead
          let area2 = 0;
          for (let i = 0; i < xzs.length; i++) {
            const p0 = xzs[i];
            const p1 = xzs[(i + 1) % xzs.length];
            area2 += p0[0] * p1[1] - p1[0] * p0[1];
          }
          if (Math.abs(area2) < 1e-5) return;
          const sSign = area2 >= 0 ? 1 : -1;

          const bkt = footprintBuckets[variant];
          const plBkt = footprintBuckets.plinth;
          const plinthBot = minCornerY - 2.6;
          const plinthTop = baseY + Math.min(0.28, h * 0.25);

          // 1. Deep anchored foundation plinth down below lowest slope corner (zero floating OR sunk buildings)
          for (let i = 0; i < xzs.length; i++) {
            const p0 = xzs[i];
            const p1 = xzs[(i + 1) % xzs.length];
            pushTriQuad(plBkt, p0[0], p0[1], p1[0], p1[1], plinthBot, plinthTop, sSign, 0.45);
          }

          // 2. Main facade extrusion + primary roof slab
          for (let i = 0; i < xzs.length; i++) {
            const p0 = xzs[i];
            const p1 = xzs[(i + 1) % xzs.length];
            pushTriQuad(bkt, p0[0], p0[1], p1[0], p1[1], baseY, topY, sSign);
          }
          pushRoofPolygon(bkt, xzs, topY);

          // 3. Six distinct architectural roof typologies (mall atrium, glass tower, stepped apartments, courtyard school/civic, industrial shed, pitched home)
          const roofType = isMall
            ? 'mall_atrium'
            : b.roof_type ||
              (styleHash === 2 && variant === 'comm'
                ? 'glass_tower'
                : styleHash === 5
                  ? 'courtyard_hall'
                  : styleHash === 3 && h < 3.4
                    ? 'sawtooth_shed'
                    : h > 2.4
                      ? 'stepped_setback'
                      : xzs.length <= 6
                        ? 'pitched_terrace'
                        : 'parapet_flat');
          if (roofType === 'mall_atrium') {
            const atrXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.68, cz + (pz - cz) * 0.68]);
            const atrTop = topY + Math.min(2.2, Math.max(0.85, h * 0.36));
            for (let i = 0; i < atrXZ.length; i++) {
              const p0 = atrXZ[i];
              const p1 = atrXZ[(i + 1) % atrXZ.length];
              pushTriQuad(bkt, p0[0], p0[1], p1[0], p1[1], topY - 0.02, atrTop, sSign);
            }
            pushRoofPolygon(bkt, atrXZ, atrTop);
          } else if (roofType === 'glass_tower' && h >= 1.2) {
            const crownXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.72, cz + (pz - cz) * 0.72]);
            const crownTop = topY + h * 0.42;
            const spireXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.32, cz + (pz - cz) * 0.32]);
            const spireTop = crownTop + Math.min(1.6, h * 0.25);
            for (let i = 0; i < crownXZ.length; i++) {
              pushTriQuad(bkt, crownXZ[i][0], crownXZ[i][1], crownXZ[(i + 1) % crownXZ.length][0], crownXZ[(i + 1) % crownXZ.length][1], topY - 0.02, crownTop, sSign);
            }
            pushRoofPolygon(plBkt, crownXZ, crownTop);
            for (let i = 0; i < spireXZ.length; i++) {
              pushTriQuad(plBkt, spireXZ[i][0], spireXZ[i][1], spireXZ[(i + 1) % spireXZ.length][0], spireXZ[(i + 1) % spireXZ.length][1], crownTop - 0.02, spireTop, sSign);
            }
            pushRoofPolygon(plBkt, spireXZ, spireTop);
          } else if (roofType === 'courtyard_hall') {
            const wingXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.88, cz + (pz - cz) * 0.44]);
            const wingTop = topY + Math.min(0.95, h * 0.34);
            for (let i = 0; i < wingXZ.length; i++) {
              pushTriQuad(bkt, wingXZ[i][0], wingXZ[i][1], wingXZ[(i + 1) % wingXZ.length][0], wingXZ[(i + 1) % wingXZ.length][1], topY - 0.02, wingTop, sSign);
            }
            pushRoofPolygon(plBkt, wingXZ, wingTop);
          } else if (roofType === 'sawtooth_shed') {
            const ridgeA: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.85, cz + (pz - cz) * 0.3]);
            const ridgeTop = topY + Math.min(0.85, bSpan * 0.25);
            for (let i = 0; i < ridgeA.length; i++) {
              pushTriQuad(plBkt, ridgeA[i][0], ridgeA[i][1], ridgeA[(i + 1) % ridgeA.length][0], ridgeA[(i + 1) % ridgeA.length][1], topY - 0.02, ridgeTop, sSign);
            }
            pushRoofPolygon(plBkt, ridgeA, ridgeTop);
          } else if (roofType === 'stepped_setback' && h >= 0.85) {
            const insetXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.58, cz + (pz - cz) * 0.58]);
            const crownTop = topY + h * 0.32;
            for (let i = 0; i < insetXZ.length; i++) {
              const p0 = insetXZ[i];
              const p1 = insetXZ[(i + 1) % insetXZ.length];
              pushTriQuad(bkt, p0[0], p0[1], p1[0], p1[1], topY - 0.02, crownTop, sSign);
            }
            pushRoofPolygon(plBkt, insetXZ, crownTop);
          } else if (roofType === 'parapet_flat' && h >= 0.65) {
            const pentXZ: [number, number][] = xzs.map(([px, pz]) => [cx + (px - cx) * 0.36, cz + (pz - cz) * 0.36]);
            const pentTop = topY + Math.min(0.45, h * 0.2);
            for (let i = 0; i < pentXZ.length; i++) {
              const p0 = pentXZ[i];
              const p1 = pentXZ[(i + 1) % pentXZ.length];
              pushTriQuad(plBkt, p0[0], p0[1], p1[0], p1[1], topY - 0.02, pentTop, sSign);
            }
            pushRoofPolygon(plBkt, pentXZ, pentTop);
          } else if (roofType === 'pitched_terrace' && xzs.length <= 10) {
            const peakY = topY + Math.min(0.82, Math.max(0.24, bSpan * 0.28));
            for (let i = 0; i < xzs.length; i++) {
              const p0 = xzs[i];
              const p1 = xzs[(i + 1) % xzs.length];
              if (sSign > 0) {
                plBkt.pos.push(p0[0], topY, p0[1], cx, peakY, cz, p1[0], topY, p1[1]);
              } else {
                plBkt.pos.push(p0[0], topY, p0[1], p1[0], topY, p1[1], cx, peakY, cz);
              }
              const vax = p1[0] - p0[0];
              const vaz = p1[1] - p0[1];
              const vbx = cx - p0[0];
              const vby = peakY - topY;
              const vbz = cz - p0[1];
              let rnx = vaz * vby - 0 * vbz;
              let rny = vbz * vax - vbx * vaz;
              let rnz = 0 * vbx - vax * vby;
              if (rny < 0) {
                rnx = -rnx;
                rny = -rny;
                rnz = -rnz;
              }
              const rl = Math.max(1e-5, Math.hypot(rnx, rny, rnz));
              plBkt.norm.push(rnx / rl, rny / rl, rnz / rl, rnx / rl, rny / rl, rnz / rl, rnx / rl, rny / rl, rnz / rl);
              plBkt.uv.push(0, 0, 0.5, 0.5, 1, 0);
            }
          }

          if (idx % treeStride === 0 && treeSpots.length < 900) {
            const tx = cx + 1.5;
            const tz = cz + 1.5;
            const treeSc = Math.max(0.75, Math.min(2.3, 28 / Math.max(8, metersPerUnit)));
            if (!isNearBlockedSeg(tx, tz, 1.35)) {
              treeSpots.push({
                pos: new THREE.Vector3(tx, baseY + 0.1, tz),
                yaw: (idx * 0.7) % Math.PI,
                scale: new THREE.Vector3(treeSc, treeSc * 1.35, treeSc),
              });
            }
          }
        });

        // Extend suburban housing clusters cleanly across the outer Copernicus horizon (ALL city types, zero small square!)
        if (bldgs.length > 0) {
          const extBkt = footprintBuckets.res;
          const ctxE = terrainCtx?.terrain_elevation_m || elevGrid;
          const ctxB = terrainCtx?.bbox || twin.bbox;
          for (let exIdx = 0; exIdx < 480; exIdx++) {
            const seed = ((exIdx * 9301 + 49297) % 233280) / 233280;
            const seed2 = ((exIdx * 4391 + 19211) % 233280) / 233280;
            const ang = seed * Math.PI * 2;
            const rad = 1.02 + seed2 * 0.94;
            const ex = Math.cos(ang) * halfSpanX * rad;
            const ez = Math.sin(ang) * halfSpanZ * rad;
            const eLon = proj.minLon + (ex / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
            const eLat = proj.minLat + (0.5 - ez / Math.max(1, proj.spanZ)) * proj.dLat;
            const em = sampleElevGrid(ctxE, ctxB, eLon, eLat, proj.minE);
            if (em <= proj.minE + 0.8) continue;
            const baseEY = proj.toY(em) - 0.15;
            const wH = 2.6 + (exIdx % 4) * 0.9;
            const dH = 2.4 + (exIdx % 3) * 0.8;
            const hH = 2.2 + (exIdx % 5) * 0.9;
            const boxXZ: [number, number][] = [
              [ex - wH, ez - dH],
              [ex + wH, ez - dH],
              [ex + wH, ez + dH],
              [ex - wH, ez + dH],
            ];
            for (let k = 0; k < 4; k++) {
              const p0 = boxXZ[k];
              const p1 = boxXZ[(k + 1) % 4];
              pushTriQuad(extBkt, p0[0], p0[1], p1[0], p1[1], baseEY, baseEY + hH, 1);
            }
            pushRoofPolygon(extBkt, boxXZ, baseEY + hH);
          }
        }

        // Rich Archetype-Specific Dense Building Fill so ALL 6 maps look full, unique & unmistakably distinct
        const targetMinDense = 2200;
        if (bldgs.length < targetMinDense) {
          const fillCount =
            mapArchetype === 'coastal_beach'
              ? 1350
              : mapArchetype === 'mountain_ridge'
                ? 1100
                : mapArchetype === 'industrial_colony'
                  ? 1450
                  : 1550;
          const resFill = footprintBuckets.res;
          const commFill = footprintBuckets.comm;
          const civicFill = footprintBuckets.civic;
          const plinthFill = footprintBuckets.plinth;
          const rng = (s: number) => {
            const x = Math.sin(s * 127.1 + 311.7) * 43758.5453123;
            return x - Math.floor(x);
          };
          for (let fi = 0; fi < fillCount; fi++) {
            const rx = (rng(fi * 3.1 + 1.2) - 0.5) * proj.spanX * 0.90;
            const rz = (rng(fi * 7.3 + 4.7) - 0.5) * proj.spanZ * 0.90;
            // Keep the golden sandy beach & ocean clear of buildings on the coastal map
            if (mapArchetype === 'coastal_beach' && rx > proj.spanX * 0.05) continue;
            if (isNearBlockedSeg(rx, rz, 2.2)) continue;
            if (nodeXZ.some(([nx, nz]) => Math.hypot(rx - nx, rz - nz) < 7.5)) continue;

            const fLon = proj.minLon + (rx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
            const fLat = proj.minLat + (0.5 - rz / Math.max(1, proj.spanZ)) * proj.dLat;
            const fem = sampleElevGrid(elevGrid, twin.bbox, fLon, fLat, proj.minE);
            if (fem < proj.minE + (mapArchetype === 'coastal_beach' ? 2.4 : 0.7)) continue;

            const fBaseY = proj.toY(fem) - 0.1;
            const bw = 3.2 + rng(fi * 5.9) * (mapArchetype === 'industrial_colony' ? 8.5 : 5.4);
            const bd = 2.8 + rng(fi * 11.1) * (mapArchetype === 'industrial_colony' ? 6.5 : 4.8);

            let bh = 2.6 + rng(fi * 13.7) * 6.5;
            let bktTarget = resFill;
            if (mapArchetype === 'coastal_beach') {
              // Oceanfront high-rise resorts closer to boardwalk, cottages further inland
              const nearShore = rx > -proj.spanX * 0.12;
              if (nearShore && fi % 3 === 0) {
                bh = 9.0 + rng(fi * 19.3) * 12.0;
                bktTarget = commFill;
              } else {
                bh = 2.6 + rng(fi * 17.1) * 4.4;
                bktTarget = fi % 4 === 0 ? civicFill : resFill;
              }
            } else if (mapArchetype === 'mountain_ridge') {
              bh = 2.2 + rng(fi * 17.7) * 4.8;
              bktTarget = fi % 5 === 0 ? civicFill : resFill;
            } else if (mapArchetype === 'industrial_colony') {
              if (fi % 2 === 0) {
                bh = 3.4 + rng(fi * 23.1) * 4.2;
                bktTarget = civicFill;
              } else {
                bh = 3.2 + rng(fi * 29.3) * 8.0;
                bktTarget = fi % 5 === 0 ? commFill : resFill;
              }
            } else if (mapArchetype === 'delta_floodplain') {
              bh = 3.2 + rng(fi * 31.7) * (fi % 6 === 0 ? 11.5 : 6.2);
              bktTarget = fi % 6 === 0 ? commFill : fi % 5 === 0 ? civicFill : resFill;
            } else {
              // Lowland basin: elevated flood-safe plinths + neat housing clusters
              bh = 2.4 + rng(fi * 37.3) * 5.2;
              bktTarget = fi % 7 === 0 ? commFill : resFill;
            }

            const ang = (rng(fi * 41.9) < 0.85 ? 0 : Math.PI / 4) + (mapArchetype === 'mountain_ridge' ? rng(fi) * Math.PI : 0);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const hw = bw * 0.5;
            const hd = bd * 0.5;
            const corners: [number, number][] = [
              [rx + (-hw * ca - -hd * sa), rz + (-hw * sa + -hd * ca)],
              [rx + (hw * ca - -hd * sa), rz + (hw * sa + -hd * ca)],
              [rx + (hw * ca - hd * sa), rz + (hw * sa + hd * ca)],
              [rx + (-hw * ca - hd * sa), rz + (-hw * sa + hd * ca)],
            ];

            // Elevated concrete plinth on lowland basin & mountain hillside lodges
            const plinthH = mapArchetype === 'lowland_basin' ? 1.1 : mapArchetype === 'mountain_ridge' ? 1.4 : 0.35;
            for (let k = 0; k < 4; k++) {
              pushTriQuad(plinthFill, corners[k][0], corners[k][1], corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], fBaseY - 1.2, fBaseY + plinthH, 1);
            }
            for (let k = 0; k < 4; k++) {
              pushTriQuad(bktTarget, corners[k][0], corners[k][1], corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], fBaseY + plinthH, fBaseY + plinthH + bh, 1);
            }
            pushRoofPolygon(bktTarget, corners, fBaseY + plinthH + bh);
            if (bh > 8.5) {
              // Stepped crown setback for tall resort/commercial towers
              const inset: [number, number][] = corners.map(([px, pz]) => [rx + (px - rx) * 0.6, rz + (pz - rz) * 0.6]);
              for (let k = 0; k < 4; k++) {
                pushTriQuad(bktTarget, inset[k][0], inset[k][1], inset[(k + 1) % 4][0], inset[(k + 1) % 4][1], fBaseY + plinthH + bh, fBaseY + plinthH + bh + bh * 0.25, 1);
              }
              pushRoofPolygon(plinthFill, inset, fBaseY + plinthH + bh + bh * 0.25);
            }
            let nearIdF: string | null = null;
            let nearNmF: string | null = null;
            let bestNDF = Infinity;
            for (const nd of twin.nodes) {
              const d2 = (nd.lon - fLon) * (nd.lon - fLon) + (nd.lat - fLat) * (nd.lat - fLat);
              if (d2 < bestNDF) {
                bestNDF = d2;
                nearIdF = nd.node_id;
                nearNmF = nd.name;
              }
            }
            buildingPickListRef.current.push({
              name: bktTarget === commFill ? `Downtown Tower #${fi + 1}` : bktTarget === civicFill ? `District Civic Block #${fi + 1}` : `Neighborhood Block #${fi + 1}`,
              category: bktTarget === commFill ? 'Commercial / Retail' : bktTarget === civicFill ? 'Civic / Public' : 'Residential Block',
              roofType: bh > 8.5 ? 'stepped_setback' : 'pitched_terrace',
              heightM: Math.round(bh * 3.4),
              floors: Math.max(1, Math.round(bh / 1.4)),
              groundElevM: Math.round(fem * 10) / 10,
              lon: fLon,
              lat: fLat,
              wx: rx,
              wy: fBaseY + plinthH,
              wz: rz,
              nearestNodeId: nearIdF,
              nearestNodeName: nearNmF,
            });
          }

          // Extra signature landmarks unique to Krypton Urban Grid, Industrial Colony & Basin maps
          if (mapArchetype === 'river_valley') {
            const glassMat = applyClearcoatFlakeMaterial(
              new THREE.MeshStandardMaterial({ color: 0x1e4e79, roughness: 0.10, metalness: 0.82 }),
              dynamicEnvTexRef.current,
              waterWaveTimeRef.current,
              false,
            );
            setupCsmRef.current?.(glassMat);
            const padMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
            for (let ui = 0; ui < 6; ui++) {
              const ux = ((ui % 3) - 1) * proj.spanX * 0.14 + 4;
              const uz = (ui < 3 ? -1 : 1) * proj.spanZ * 0.11;
              const uLon = proj.minLon + (ux / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
              const uLat = proj.minLat + (0.5 - uz / Math.max(1, proj.spanZ)) * proj.dLat;
              const uy = proj.toY(sampleElevGrid(elevGrid, twin.bbox, uLon, uLat, proj.minE));
              const th = 22 + (ui % 3) * 9;
              const tower = new THREE.Mesh(new THREE.BoxGeometry(7.2, th, 7.2), glassMat);
              tower.position.set(ux, uy + th * 0.5, uz);
              tower.castShadow = true;
              tower.receiveShadow = true;
              gBuildings.add(tower);
              const pad = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.5, 24), padMat);
              pad.rotation.x = -Math.PI / 2;
              pad.position.set(ux, uy + th + 0.08, uz);
              gBuildings.add(pad);
              buildingPickListRef.current.push({
                name: `Krypton Glass Atrium Tower ${ui + 1}`,
                category: 'Commercial Skyscraper (Helipad)',
                roofType: 'glass_tower',
                heightM: Math.round(th * 3.2),
                floors: Math.round(th * 0.95),
                groundElevM: Math.round(proj.minE + 18),
                lon: uLon,
                lat: uLat,
                wx: ux,
                wy: uy,
                wz: uz,
                nearestNodeId: twin.nodes[0]?.node_id || null,
                nearestNodeName: twin.nodes[0]?.name || null,
              });
            }
          } else if (mapArchetype === 'industrial_colony') {
            const stackMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.35 });
            const bandMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
            const siloMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.55 });
            const stackSmokeMat = createVolumetricSmokeMaterial(waterWaveTimeRef.current);
            const stackHazeMat = createHeatHazeMaterial(waterWaveTimeRef.current);
            for (let si = 0; si < 8; si++) {
              const sx = ((si % 4) - 1.5) * proj.spanX * 0.16;
              const sz = (si < 4 ? -1 : 1) * proj.spanZ * 0.18;
              const sy = proj.toY(proj.minE + 3.0);
              const sh = 36 + (si % 3) * 8;
              const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.6, sh, 12), stackMat);
              stack.position.set(sx, sy + sh * 0.5, sz);
              stack.castShadow = true;
              gBuildings.add(stack);
              const band = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 3.6, 12), bandMat);
              band.position.set(sx, sy + 30, sz);
              gBuildings.add(band);
              const sPlume = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), stackSmokeMat);
              sPlume.position.set(sx, sy + sh + 11, sz);
              gBuildings.add(sPlume);
              const hPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 9), stackHazeMat);
              hPlane.position.set(sx, sy + sh + 4, sz);
              gBuildings.add(hPlane);
              const silo = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 11.5, 16), siloMat);
              silo.position.set(sx + 10.5, sy + 5.7, sz);
              silo.castShadow = true;
              gBuildings.add(silo);
            }
          } else if (mapArchetype === 'lowland_basin') {
            const siloMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.65, metalness: 0.25 });
            for (let bi = 0; bi < 10; bi++) {
              const bx = ((bi % 5) - 2) * proj.spanX * 0.15;
              const bz = (bi < 5 ? -1 : 1) * proj.spanZ * 0.16;
              const by = proj.toY(proj.minE + 2.0);
              const barn = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 9.5, 12), siloMat);
              barn.position.set(bx, by + 4.8, bz);
              barn.castShadow = true;
              gBuildings.add(barn);
            }
          } else if (mapArchetype === 'mountain_ridge') {
            // Extra alpine pine trees across mountain slopes with Leaf Translucency SSS
            const pineGeo = new THREE.ConeGeometry(3.2, 11.0, 6);
            const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.78 });
            setupCsmRef.current?.(pineMat);
            injectLeafTranslucencySSS(pineMat, skySunDirRef.current, waterWaveTimeRef.current, windSpeedUniformRef.current);
            const pineInst = new THREE.InstancedMesh(pineGeo, pineMat, 360);
            pineInst.castShadow = true;
            const pDummy = new THREE.Object3D();
            for (let pi = 0; pi < 360; pi++) {
              const px = (rng(pi * 17.3) - 0.5) * proj.spanX * 0.94;
              const pz = (rng(pi * 23.9) - 0.5) * proj.spanZ * 0.94;
              const plon = proj.minLon + (px / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
              const plat = proj.minLat + (0.5 - pz / Math.max(1, proj.spanZ)) * proj.dLat;
              const pe = sampleElevGrid(elevGrid, twin.bbox, plon, plat, proj.minE);
              pDummy.position.set(px, proj.toY(pe) + 5.0, pz);
              const sc = 0.75 + rng(pi * 5.3) * 0.9;
              pDummy.scale.set(sc, sc, sc);
              pDummy.updateMatrix();
              pineInst.setMatrixAt(pi, pDummy.matrix);
            }
            pineInst.instanceMatrix.needsUpdate = true;
            gBuildings.add(pineInst);
          }

          // GPU-Instanced Photoscanned-Style Boulders scattered organically along rivers, coast & foothills
          const rockPbr = createPhotoscannedRockPbrTextures();
          const rockGeo = createPhotoscannedRockGeometry(31);
          const rockMat = new THREE.MeshStandardMaterial({
            map: rockPbr.map,
            normalMap: rockPbr.normalMap,
            roughnessMap: rockPbr.roughnessMap,
            roughness: 0.82,
            metalness: 0.06,
          });
          setupCsmRef.current?.(rockMat);
          const rockCount = 160;
          const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
          rockInst.castShadow = true;
          rockInst.receiveShadow = true;
          const rkDummy = new THREE.Object3D();
          const rkCol = new THREE.Color();
          let rkPlaced = 0;
          for (let ri = 0; ri < 400 && rkPlaced < rockCount; ri++) {
            const rx = (rng(ri * 31.7) - 0.5) * proj.spanX * 0.92;
            const rz = (rng(ri * 43.1) - 0.5) * proj.spanZ * 0.92;
            if (isNearBlockedSeg(rx, rz, 1.5)) continue;
            const rLon = proj.minLon + (rx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
            const rLat = proj.minLat + (0.5 - rz / Math.max(1, proj.spanZ)) * proj.dLat;
            const re = sampleElevGrid(elevGrid, twin.bbox, rLon, rLat, proj.minE);
            const s = 1.2 + rng(ri * 11.3) * 2.4;
            rkDummy.position.set(rx, proj.toY(re) + s * 0.25, rz);
            rkDummy.rotation.set(rng(ri) * 0.5, rng(ri * 2) * Math.PI * 2, rng(ri * 3) * 0.4);
            rkDummy.scale.set(s * 1.15, s * 0.72, s);
            rkDummy.updateMatrix();
            rockInst.setMatrixAt(rkPlaced, rkDummy.matrix);
            rkCol.setScalar(0.82 + rng(ri * 7.1) * 0.28);
            rockInst.setColorAt(rkPlaced, rkCol);
            rkPlaced++;
          }
          rockInst.count = rkPlaced;
          rockInst.instanceMatrix.needsUpdate = true;
          if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
          gTerrain.add(rockInst);
        }

        const variantMeta: Array<{ key: 'res' | 'comm' | 'civic' | 'plinth'; roofHex: number }> =
          mapArchetype === 'coastal_beach'
            ? [
                { key: 'res', roofHex: 0xd97742 },
                { key: 'comm', roofHex: 0x0ea5e9 },
                { key: 'civic', roofHex: 0xf1f5f9 },
                { key: 'plinth', roofHex: 0xd6c7ad },
              ]
            : mapArchetype === 'mountain_ridge'
              ? [
                  { key: 'res', roofHex: 0x854d27 },
                  { key: 'comm', roofHex: 0x475569 },
                  { key: 'civic', roofHex: 0x64748b },
                  { key: 'plinth', roofHex: 0x57534e },
                ]
              : mapArchetype === 'industrial_colony'
                ? [
                    { key: 'res', roofHex: 0x9a3412 },
                    { key: 'comm', roofHex: 0x334155 },
                    { key: 'civic', roofHex: 0x64748b },
                    { key: 'plinth', roofHex: 0x3f3f46 },
                  ]
                : mapArchetype === 'lowland_basin'
                  ? [
                      { key: 'res', roofHex: 0x65a30d },
                      { key: 'comm', roofHex: 0x0f766e },
                      { key: 'civic', roofHex: 0xa8a29e },
                      { key: 'plinth', roofHex: 0x44403c },
                    ]
                  : mapArchetype === 'delta_floodplain'
                    ? [
                        { key: 'res', roofHex: 0x7c5b49 },
                        { key: 'comm', roofHex: 0x1e3a5f },
                        { key: 'civic', roofHex: 0x94a3b8 },
                        { key: 'plinth', roofHex: 0x334155 },
                      ]
                    : [
                        { key: 'res', roofHex: 0x7a6d62 },
                        { key: 'comm', roofHex: 0x3b4859 },
                        { key: 'civic', roofHex: 0x9aa4ae },
                        { key: 'plinth', roofHex: 0x393f47 },
                      ];
        for (const { key, roofHex } of variantMeta) {
          const bkt = footprintBuckets[key];
          if (bkt.pos.length === 0) continue;
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.Float32BufferAttribute(bkt.pos, 3));
          geom.setAttribute('normal', new THREE.Float32BufferAttribute(bkt.norm, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(bkt.uv, 2));
          const bMesh =
            key === 'plinth'
              ? new THREE.Mesh(
                  geom,
                  new THREE.MeshStandardMaterial({
                    color: 0x4b515a,
                    roughness: 0.88,
                    metalness: 0.08,
                    side: THREE.DoubleSide,
                  }),
                )
              : new THREE.Mesh(geom, makeExtrudedFacadeMaterial(key, roofHex));
          bMesh.castShadow = true;
          bMesh.receiveShadow = true;
          gBuildings.add(bMesh);
        }

        if (treeSpots.length > 0 && map.foliage_tree) {
          const tpl = map.foliage_tree;
          tpl.updateWorldMatrix(true, true);
          const bDummy = new THREE.Object3D();
          const combined = new THREE.Matrix4();
          tpl.traverse((child: any) => {
            if (!child.isMesh || !child.geometry) return;
            const matClone = (child.material as THREE.MeshStandardMaterial).clone();
            setupCsmRef.current?.(matClone);
            const isLeaf = String(matClone.name || child.name || '').toLowerCase().includes('leaf') || (matClone.color?.g || 0) > (matClone.color?.r || 0) * 1.1;
            if (isLeaf) {
              injectLeafTranslucencySSS(matClone, skySunDirRef.current, waterWaveTimeRef.current, windSpeedUniformRef.current);
            }
            const inst = new THREE.InstancedMesh(child.geometry, matClone, treeSpots.length);
            inst.castShadow = true;
            inst.receiveShadow = true;
            treeSpots.forEach((tr, i) => {
              bDummy.position.copy(tr.pos);
              bDummy.rotation.set(0, tr.yaw, 0);
              bDummy.scale.copy(tr.scale);
              bDummy.updateMatrix();
              combined.multiplyMatrices(bDummy.matrix, child.matrixWorld);
              inst.setMatrixAt(i, combined);
            });
            inst.instanceMatrix.needsUpdate = true;
            gBuildings.add(inst);
          });
        }

        // Instanced Cable-Stayed Bridges & Avenue Streetlights attached to Road Layer
        const roadInstDummy = new THREE.Object3D();
        const roadMat4 = new THREE.Matrix4();
        const placeRoadProps = (key: string, items: { pos: THREE.Vector3; yaw: number }[], scaleVec: THREE.Vector3) => {
          if (!items.length || !map[key]) return;
          const tpl = map[key];
          tpl.updateWorldMatrix(true, true);
          tpl.traverse((child: any) => {
            if (!child.isMesh || !child.geometry) return;
            const inst = new THREE.InstancedMesh(child.geometry, child.material, items.length);
            inst.castShadow = true;
            inst.receiveShadow = true;
            items.forEach((it, idx) => {
              roadInstDummy.position.copy(it.pos);
              roadInstDummy.rotation.set(0, it.yaw, 0);
              roadInstDummy.scale.copy(scaleVec);
              roadInstDummy.updateMatrix();
              roadMat4.multiplyMatrices(roadInstDummy.matrix, child.matrixWorld);
              inst.setMatrixAt(idx, roadMat4);
            });
            inst.instanceMatrix.needsUpdate = true;
            gRoads.add(inst);
          });
        };
        if (!(twin.scene_3d?.bridges && twin.scene_3d.bridges.length > 0)) {
          placeRoadProps('infra_bridge', bridgeSpots, new THREE.Vector3(7.5, 3.8, 3.8));
        }
        placeRoadProps('prop_streetlight', lampSpots, new THREE.Vector3(1.8, 2.2, 1.8));

        // Cyclone-Fallable Roadside Trees & Roadblock Hazard Barriers along key avenues
        fallenTreesRef.current = [];
        gBlockedBarriers.clear();
        const segsForTrees = roadSegmentsRef.current;
        if (segsForTrees.length > 0) {
          const cyTreeTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.4, 7);
          cyTreeTrunkGeo.translate(0, 2.2, 0);
          const cyTreeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
          const cyCrownGeo = new THREE.DodecahedronGeometry(2.05, 0);
          cyCrownGeo.translate(0, 4.8, 0);
          const cyCrownMat = new THREE.MeshStandardMaterial({ color: 0x2f6e31, roughness: 0.82 });
          const barBeamGeo = new THREE.BoxGeometry(5.6, 0.75, 0.75);
          const barMat = new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 0.85,
            roughness: 0.3,
          });
          const coneGeo = new THREE.ConeGeometry(0.55, 1.35, 8);
          const coneMat = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xdc2626,
            emissiveIntensity: 0.75,
          });

          const stepT = Math.max(1, Math.floor(segsForTrees.length / 36));
          for (let ti = 0; ti < segsForTrees.length && fallenTreesRef.current.length < 36; ti += stepT) {
            const seg = segsForTrees[ti];
            if (!seg.pts || seg.pts.length < 2) continue;
            const midI = Math.floor(seg.pts.length / 2);
            const pA = seg.pts[midI];
            const pB = seg.pts[Math.min(seg.pts.length - 1, midI + 1)] || seg.pts[midI - 1];
            const dx = pB.x - pA.x;
            const dz = pB.z - pA.z;
            const sl = Math.hypot(dx, dz) || 1;
            const sideSign = ti % 2 === 0 ? 1 : -1;
            const offDist = seg.hw * 1.15;
            const nx = (-dz / sl) * offDist * sideSign;
            const nz = (dx / sl) * offDist * sideSign;

            const tGrp = new THREE.Group();
            tGrp.position.set(pA.x + nx, pA.y, pA.z + nz);
            tGrp.rotation.y = Math.atan2(-dz, dx);
            const trunk = new THREE.Mesh(cyTreeTrunkGeo, cyTreeTrunkMat);
            const crown = new THREE.Mesh(cyCrownGeo, cyCrownMat);
            trunk.castShadow = true;
            crown.castShadow = true;
            tGrp.add(trunk, crown);
            gRoads.add(tGrp);
            fallenTreesRef.current.push({
              group: tGrp,
              side: sideSign,
              delay: (fallenTreesRef.current.length % 9) * 0.045,
            });

            if (fallenTreesRef.current.length <= 24) {
              const bBeam = new THREE.Mesh(barBeamGeo, barMat);
              bBeam.position.set(pA.x, pA.y + 0.55, pA.z);
              bBeam.rotation.y = Math.atan2(-dz, dx) + Math.PI * 0.5;
              gBlockedBarriers.add(bBeam);
              const cone = new THREE.Mesh(coneGeo, coneMat);
              cone.position.set(pA.x + nx * 0.35, pA.y + 0.68, pA.z + nz * 0.35);
              gBlockedBarriers.add(cone);
            }
          }
        }

        // Endless Closed-Loop Vehicles (`traffic_loops`) with Clearcoat Flake Paint + Dynamic Reflections + Motion Blur Trails!
        const vehKeys = ['vehicle_sedan', 'vehicle_suv', 'vehicle_ambulance', 'vehicle_firetruck', 'vehicle_bus'];
        const rawLoops = twin.scene_3d?.traffic_loops || [];
        const upgradeVehicleGroup = (grp: THREE.Group, vKey: string) => {
          grp.traverse((ch: any) => {
            if (!ch.isMesh) return;
            ch.castShadow = true;
            ch.receiveShadow = true;
            const m = ch.material as THREE.MeshStandardMaterial | undefined;
            const mName = String(m?.name || ch.name || '').toLowerCase();
            if (mName.includes('glass') || mName.includes('window') || mName.includes('windshield')) {
              ch.material = applyClearcoatFlakeMaterial(m, dynamicEnvTexRef.current, waterWaveTimeRef.current, true);
            } else if (!mName.includes('tire') && !mName.includes('wheel') && !mName.includes('rubber')) {
              const paintMat = applyClearcoatFlakeMaterial(m, dynamicEnvTexRef.current, waterWaveTimeRef.current, false);
              setupCsmRef.current?.(paintMat);
              ch.material = paintMat;
            }
          });
          // Per-object velocity motion blur streak ribbon extending cleanly aft of fast emergency/city vehicles
          const trailCol = vKey === 'vehicle_ambulance' ? 0x38bdf8 : vKey === 'vehicle_firetruck' ? 0xfb7185 : 0xe2e8f0;
          const trailMat = createVehicleMotionTrailMaterial(trailCol);
          motionBlurTrailsRef.current.push(trailMat);
          const trailMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.35), trailMat);
          trailMesh.rotation.x = -Math.PI / 2;
          trailMesh.position.set(-2.9, 0.35, 0);
          grp.add(trailMesh);
        };
        let loopVehIdx = 0;
        if (rawLoops.length > 0) {
          rawLoops.slice(0, 18).forEach((lpRaw: any) => {
            const ptsArr = Array.isArray(lpRaw) ? lpRaw : Array.isArray(lpRaw?.coords) ? lpRaw.coords : [];
            if (ptsArr.length < 4) return;
            const pts3: THREE.Vector3[] = [];
            for (const pt of ptsArr) {
              const [vx, vz] = proj.toXZ(Number(pt[0]), Number(pt[1]));
              const em = pt.length >= 3 ? Number(pt[2]) : sampleElevGrid(elevGrid, twin.bbox, Number(pt[0]), Number(pt[1]), proj.minE);
              pts3.push(new THREE.Vector3(vx, proj.toY(em) + 0.52, vz));
            }
            if (pts3.length >= 4) {
              if (pts3[0].distanceTo(pts3[pts3.length - 1]) > 0.5) {
                pts3.push(pts3[0].clone());
              }
              for (let slot = 0; slot < 3; slot++) {
                const vkey = vehKeys[loopVehIdx % vehKeys.length];
                const vtpl = map[vkey];
                if (!vtpl) continue;
                const vGrp = vtpl.clone();
                upgradeVehicleGroup(vGrp, vkey);
                const sc = vkey === 'vehicle_bus' || vkey === 'vehicle_firetruck' ? 2.15 : 1.85;
                vGrp.scale.setScalar(sc);
                vGrp.position.copy(pts3[0]);
                gRoads.add(vGrp);
                vehiclesRef.current.push({
                  group: vGrp,
                  points: pts3,
                  speed: 0.012 + (loopVehIdx % 4) * 0.0025,
                  phase: (slot / 3 + loopVehIdx * 0.07) % 1,
                  isLoop: true,
                });
                loopVehIdx++;
              }
            }
          });
        } else {
          vehicleChains.forEach((chain, vIdx) => {
            const vkey = vehKeys[vIdx % vehKeys.length];
            const vtpl = map[vkey];
            if (!vtpl || chain.points.length < 2) return;
            const vGrp = vtpl.clone();
            upgradeVehicleGroup(vGrp, vkey);
            const sc = vkey === 'vehicle_bus' || vkey === 'vehicle_firetruck' ? 1.85 : 1.55;
            vGrp.scale.setScalar(sc);
            vGrp.position.copy(chain.points[0]);
            gRoads.add(vGrp);
            vehiclesRef.current.push({
              group: vGrp,
              points: chain.points,
              speed: 0.015 + (vIdx % 5) * 0.004,
              phase: (vIdx * 0.19) % 1,
              isLoop: false,
            });
          });
        }

        setSceneReady(true);
        setTemplatesReadyTick((v) => v + 1);
      })
      .catch(() => {
        if (!cancelled) {
          setSceneReady(true);
          setTemplatesReadyTick((v) => v + 1);
        }
      });

    // Raycaster for Single-Tap Select, Double-Tap Zoom Focus & Triple-Tap Fullscreen Studio
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let tapCount = 0;
    let tapTimer: number | null = null;

    const pickBuildingAtRay = (rc: THREE.Raycaster): ClickedBuildingInfo | null => {
      const targets: THREE.Object3D[] = [];
      if (layersRef.current.buildings) targets.push(layersRef.current.buildings);
      if (quakeGroupRef.current) targets.push(quakeGroupRef.current);
      if (targets.length === 0) return null;
      const bHits = rc.intersectObjects(targets, true);
      if (bHits.length === 0) return null;
      const pt = bHits[0].point;
      let bestB: ClickedBuildingInfo | null = null;
      let bestD2 = Infinity;
      for (const item of buildingPickListRef.current) {
        const d2 = (item.wx - pt.x) * (item.wx - pt.x) + (item.wz - pt.z) * (item.wz - pt.z);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestB = item;
        }
      }
      if (bestB && bestD2 < 260) return bestB;
      const lonEst = proj.minLon + (pt.x / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
      const latEst = proj.minLat + (0.5 - pt.z / Math.max(1, proj.spanZ)) * proj.dLat;
      let nearN = twin.nodes[0];
      let ndBest = Infinity;
      for (const nd of twin.nodes) {
        const d2 = (nd.lon - lonEst) ** 2 + (nd.lat - latEst) ** 2;
        if (d2 < ndBest) {
          ndBest = d2;
          nearN = nd;
        }
      }
      return {
        name: 'District Building Structure',
        category: 'Residential / Civic Structure',
        roofType: 'pitched_terrace',
        heightM: Math.max(8, Math.round(pt.y * 2.5)),
        floors: Math.max(2, Math.round(pt.y * 0.7)),
        groundElevM: Math.round(proj.minE + 10),
        lon: lonEst,
        lat: latEst,
        wx: pt.x,
        wy: pt.y,
        wz: pt.z,
        nearestNodeId: nearN?.node_id || null,
        nearestNodeName: nearN?.name || null,
      };
    };

    const showSelectedBuildingRing = (bInfo: ClickedBuildingInfo | null) => {
      const ring = buildingFocusRingRef.current;
      if (!ring) return;
      if (!bInfo) {
        ring.visible = false;
        return;
      }
      ring.position.set(bInfo.wx, bInfo.wy + 0.45, bInfo.wz);
      ring.visible = true;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      cameraFlyTargetRef.current = null;
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const nodeHits = raycaster.intersectObjects(nodeMeshesRef.current, true);
      let hitNodeId: string | null = null;
      if (nodeHits.length > 0) {
        let obj: THREE.Object3D | null = nodeHits[0].object;
        while (obj && !obj.userData?.nodeId) obj = obj.parent;
        if (obj?.userData?.nodeId) hitNodeId = String(obj.userData.nodeId);
      }

      tapCount += 1;
      if (tapTimer !== null) window.clearTimeout(tapTimer);

      if (tapCount >= 3) {
        tapCount = 0;
        tapTimer = null;
        onTripleTapRef.current?.();
        return;
      }

      const curTaps = tapCount;
      const clickClient = { x: ev.clientX, y: ev.clientY };
      const bHitSnapshot = hitNodeId ? null : pickBuildingAtRay(raycaster);
      tapTimer = window.setTimeout(() => {
        tapCount = 0;
        tapTimer = null;
        if (curTaps === 1) {
          if (hitNodeId) {
            showSelectedBuildingRing(null);
            onSelectBuildingRef.current?.(null);
            onSelectNode(hitNodeId);
          } else if (bHitSnapshot) {
            showSelectedBuildingRing(bHitSnapshot);
            onSelectNode(null);
            onSelectBuildingRef.current?.(bHitSnapshot);
          } else {
            showSelectedBuildingRing(null);
            onSelectBuildingRef.current?.(null);
          }
        } else if (curTaps === 2) {
          if (hitNodeId) {
            showSelectedBuildingRing(null);
            onSelectBuildingRef.current?.(null);
            onSelectNode(hitNodeId);
            const node = twin.nodes.find((n) => n.node_id === hitNodeId);
            if (node) {
              const [nx, nz] = proj.toXZ(node.lon, node.lat);
              const ny = proj.toY(node.elevation_m) + 4;
              cameraFlyTargetRef.current = {
                look: new THREE.Vector3(nx, ny, nz),
                pos: new THREE.Vector3(nx + 36, ny + 24, nz + 42),
              };
              return;
            }
          }
          if (bHitSnapshot) {
            showSelectedBuildingRing(bHitSnapshot);
            onSelectNode(null);
            onSelectBuildingRef.current?.(bHitSnapshot);
            cameraFlyTargetRef.current = {
              look: new THREE.Vector3(bHitSnapshot.wx, bHitSnapshot.wy + 3.5, bHitSnapshot.wz),
              pos: new THREE.Vector3(bHitSnapshot.wx + 28, Math.max(18, bHitSnapshot.wy + 20), bHitSnapshot.wz + 32),
            };
            return;
          }
          const r2 = renderer.domElement.getBoundingClientRect();
          const p2 = new THREE.Vector2(
            ((clickClient.x - r2.left) / r2.width) * 2 - 1,
            -((clickClient.y - r2.top) / r2.height) * 2 + 1,
          );
          raycaster.setFromCamera(p2, camera);
          const pickTargets: THREE.Object3D[] = [];
          if (terrainMeshRef.current) pickTargets.push(terrainMeshRef.current);
          if (layersRef.current.buildings) pickTargets.push(layersRef.current.buildings);
          if (quakeGroupRef.current) pickTargets.push(quakeGroupRef.current);
          const worldHits = raycaster.intersectObjects(pickTargets, true);
          if (worldHits.length > 0) {
            const pt = worldHits[0].point;
            cameraFlyTargetRef.current = {
              look: pt.clone(),
              pos: new THREE.Vector3(pt.x + 36, Math.max(24, pt.y + 26), pt.z + 42),
            };
          }
        }
      }, 260);
    };
    const onPointerMove = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshesRef.current, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.label) obj = obj.parent;
        setHoveredName(obj?.userData?.label || null);
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const bHover = pickBuildingAtRay(raycaster);
      if (bHover) {
        setHoveredName(`${bHover.name} (${bHover.category})`);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredName(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 920;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.0 : 1.35));
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let rafId = 0;
    let prevTime = 0;
    let cubeTick = 0;
    const clock = new THREE.Clock();
    const tmpDir = new THREE.Vector3();
    const tmpPole = new THREE.Vector3(0, 1, 0);
    const tmpArmCenter = new THREE.Vector3();
    const tmpArmTarget = new THREE.Vector3();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const dt = Math.min(0.05, Math.max(0, t - prevTime));
      prevTime = t;
      waterWaveTimeRef.current.value = t;
      if (waterNormalRef.current) {
        waterNormalRef.current.offset.set(t * 0.028, t * 0.018);
      }
      if (sunCoronaRef.current) {
        const pulse = 175 + Math.sin(t * 1.4) * 14;
        sunCoronaRef.current.scale.set(pulse, pulse, 1);
      }
      if (skyShaderRef.current) {
        skyShaderRef.current.uniforms.uTime.value = t;
      }
      if (riverMatRef.current) {
        riverMatRef.current.uniforms.uTime.value = t;
      }
      if (floodMeshRef.current && layersRef.current.flood) {
        currentFloodYRef.current += (targetFloodYRef.current - currentFloodYRef.current) * 0.1;
        currentFloodFactorRef.current += (targetFloodFactorRef.current - currentFloodFactorRef.current) * 0.12;
        waterFloodYUniformRef.current.value = currentFloodYRef.current;
        waterFloodProgressRef.current.value = currentFloodFactorRef.current;
        terrainFloodYUniformRef.current.value = currentFloodYRef.current;
        layersRef.current.flood.visible = currentFloodFactorRef.current > 0.015;
      }

      const effOriginNow = floodOriginRef.current;
      const hazardProgress = Math.max(currentFloodFactorRef.current, showRainRef.current ? 0.65 : 0);
      const rainOn =
        showRainRef.current ||
        ((effOriginNow === 'rain_thunder' || effOriginNow === 'cyclone') && currentFloodFactorRef.current > 0.04);
      const isCycloneActive = effOriginNow === 'cyclone' && hazardProgress > 0.03;

      // GPU Gerstner Ocean amplitude scaling & Buoyant Emergency Rescue Craft kinematics (0 CPU wave loops)
      oceanAmpScaleRef.current.value =
        (effOriginNow === 'coastal_tsunami' || effOriginNow === 'cyclone') && hazardProgress > 0.05
          ? 1.55
          : hasCoastalSea
            ? 0.92
            : 0.85;
      const boatList = buoyantCraftRef.current;
      for (let bi = 0; bi < boatList.length; bi++) {
        const b = boatList[bi];
        const ang = t * b.speed + b.phase;
        const bx = b.baseX + Math.cos(ang) * b.orbitR * 0.42;
        const bz = b.baseZ + Math.sin(ang * 0.72) * b.orbitR;
        const nAng = ang + 0.06;
        const nx = b.baseX + Math.cos(nAng) * b.orbitR * 0.42;
        const nz = b.baseZ + Math.sin(nAng * 0.72) * b.orbitR;
        const yaw = Math.atan2(-(nz - bz), nx - bx);
        const buoy = sampleVesselBuoyancy(bx, bz, yaw, t, oceanAmpScaleRef.current.value);
        b.group.position.set(bx, b.baseY + buoy.heaveY, bz);
        b.group.rotation.set(buoy.roll, yaw, buoy.pitch, 'YXZ');
        if (bi < 3) {
          rippleCentersRef.current.value[bi].set(bx, bz, t - bi * 0.16, 0.72);
        }
      }
      // Rain & Surge concentric splash ripples on water surfaces
      if (rainOn || hazardProgress > 0.1) {
        const rPulse = t % 1.4;
        const rSlot = 3 + (Math.floor(t / 1.4) % 3);
        const rx = Math.sin(Math.floor(t / 1.4) * 19.3) * proj.spanX * 0.28;
        const rz = Math.cos(Math.floor(t / 1.4) * 27.1) * proj.spanZ * 0.28;
        rippleCentersRef.current.value[rSlot].set(rx, rz, t - rPulse, rainOn ? 0.85 : 0.45);
      }

      if (seaFoamRef.current.length > 0) {
        for (const fm of seaFoamRef.current) {
          const ph = Number(fm.userData.phase || 0);
          const bx = Number(fm.userData.baseX || fm.position.x);
          const waveRoll = Math.sin(t * 1.9 + ph);
          fm.position.x = bx - waveRoll * 6.5;
          (fm.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.45 * Math.max(0, waveRoll);
        }
      }
      if (tsunamiWallRef.current) {
        const p = currentFloodFactorRef.current;
        const hasDirWave =
          (effOriginNow === 'coastal_tsunami' || effOriginNow === 'east_river' || effOriginNow === 'west_river' || effOriginNow === 'north_surge') &&
          p > 0.025 &&
          p < 0.96;
        tsunamiWallRef.current.visible = hasDirWave;
        if (hasDirWave) {
          const isTsunami = effOriginNow === 'coastal_tsunami';
          const baseLift = isTsunami ? 6.5 : 4.4;
          const waveY = proj.toY(proj.minE + (isTsunami ? 2.4 : 1.6)) + Math.sin(t * 2.6) * 0.9 + (1.0 - p * 0.45) * baseLift;
          const wScale = isTsunami ? 1.35 : 0.92;
          tsunamiWallRef.current.scale.set(wScale, wScale, 1.0);
          if (effOriginNow === 'west_river') {
            tsunamiWallRef.current.rotation.y = Math.PI;
            tsunamiWallRef.current.position.set(THREE.MathUtils.lerp(-proj.spanX * 0.48, proj.spanX * 0.44, p), waveY, 0);
          } else if (effOriginNow === 'north_surge') {
            tsunamiWallRef.current.rotation.y = Math.PI / 2;
            tsunamiWallRef.current.position.set(0, waveY, THREE.MathUtils.lerp(-proj.spanZ * 0.48, proj.spanZ * 0.44, p));
          } else {
            tsunamiWallRef.current.rotation.y = 0;
            tsunamiWallRef.current.position.set(THREE.MathUtils.lerp(proj.spanX * 0.48, -proj.spanX * 0.42, p), waveY, 0);
          }
        }
      }

      // GPU Rain & Wind vortex uniforms + Fractal Lightning + CSM Sun Flash
      windSpeedUniformRef.current.value = isCycloneActive ? 0.96 : rainOn ? 0.56 : 0.22;
      if (rainPointsRef.current) {
        rainPointsRef.current.visible = rainOn;
        if (splashGroupRef.current) splashGroupRef.current.visible = rainOn;
        if (lightningGroupRef.current) lightningGroupRef.current.visible = rainOn;
        if (rainOn) {
          const isCycRain = effOriginNow === 'cyclone';
          if (splashGroupRef.current) {
            for (const ch of splashGroupRef.current.children as THREE.Mesh[]) {
              const p = ((ch.userData.phase || 0) + dt * 1.55) % 1;
              ch.userData.phase = p;
              ch.scale.setScalar(0.6 + p * 3.8);
              (ch.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.68;
            }
          }

          lightningTimerRef.current += dt;
          if (lightningTimerRef.current > (isCycRain ? 1.15 : 1.75) + Math.random() * 1.2) {
            lightningTimerRef.current = 0;
            lightningFlashRef.current = 1.0;
            lightningActiveBoltRef.current = Math.floor(Math.random() * Math.max(1, lightningBoltsRef.current.length));
          }
          if (lightningFlashRef.current > 0.02) {
            lightningFlashRef.current *= 0.82;
            const showBolt = lightningFlashRef.current > 0.25 || (lightningFlashRef.current > 0.08 && lightningFlashRef.current < 0.18);
            lightningBoltsRef.current.forEach((b, bi) => {
              b.visible = showBolt && bi === lightningActiveBoltRef.current;
            });
            if (csmRef.current) {
              for (const cl of csmRef.current.lights) {
                cl.intensity = baseSunIntensityRef.current + lightningFlashRef.current * 4.8;
              }
            }
            if (lightningLightRef.current) {
              lightningLightRef.current.intensity = lightningFlashRef.current * 210;
            }
            if (skyShaderRef.current) {
              if (skyShaderRef.current.uniforms.uLightningGlow) {
                skyShaderRef.current.uniforms.uLightningGlow.value = lightningFlashRef.current;
              }
              skyShaderRef.current.uniforms.uCloudLight.value.setRGB(
                0.48 + lightningFlashRef.current * 0.52,
                0.56 + lightningFlashRef.current * 0.44,
                0.66 + lightningFlashRef.current * 0.34,
              );
            }
          } else {
            lightningBoltsRef.current.forEach((b) => { b.visible = false; });
            if (lightningLightRef.current) lightningLightRef.current.intensity = 0;
            if (csmRef.current) {
              for (const cl of csmRef.current.lights) cl.intensity = baseSunIntensityRef.current;
            }
            if (skyShaderRef.current) {
              if (skyShaderRef.current.uniforms.uLightningGlow) {
                skyShaderRef.current.uniforms.uLightningGlow.value = 0.0;
              }
              skyShaderRef.current.uniforms.uCloudLight.value.setHex(0x7c92ac);
            }
          }
        } else {
          if (lightningLightRef.current) lightningLightRef.current.intensity = 0;
          if (skyShaderRef.current?.uniforms?.uLightningGlow) {
            skyShaderRef.current.uniforms.uLightningGlow.value = 0.0;
          }
          lightningBoltsRef.current.forEach((b) => { b.visible = false; });
        }
      }

      // CYCLONE: GPU swirling vortex wind streaks + trees falling onto avenues + roadblocks
      if (windPointsRef.current) {
        windPointsRef.current.visible = isCycloneActive;
      }
      if (fallenTreesRef.current.length > 0) {
        for (const ft of fallenTreesRef.current) {
          if (isCycloneActive) {
            const rawF = Math.max(0, Math.min(1, (hazardProgress - 0.04 - ft.delay * 0.5) / 0.25));
            const smoothF = rawF * rawF * (3 - 2 * rawF);
            const sway = Math.sin(t * 9.0 + ft.delay * 25) * 0.08 * (1 - smoothF * 0.7);
            ft.group.rotation.z = ft.side * (smoothF * 1.42 + sway);
          } else {
            ft.group.rotation.z = 0;
          }
        }
      }
      if (blockedBarriersRef.current) {
        blockedBarriersRef.current.visible = isCycloneActive && hazardProgress > 0.14;
      }

      // EARTHQUAKE: Voronoi Structural Fracture Slabs breaking & sinking (< 0.85s) + Volumetric Dust Plumes
      const isQuakeActive = effOriginNow === 'earthquake' && hazardProgress > 0.02;
      if (quakeGroupRef.current) {
        quakeGroupRef.current.visible = isQuakeActive;
      }
      if (!isQuakeActive) {
        quakeElapsedRef.current = 0;
        quakeSoundPlayedRef.current = false;
        for (const col of collapseAnimsRef.current) {
          if (col.fragments && col.fragments.length > 0) {
            col.mesh.position.set(0, 0, 0);
            col.mesh.rotation.set(0, 0, 0);
            for (const f of col.fragments) {
              f.mesh.position.copy(f.basePos);
              f.mesh.rotation.set(0, 0, 0);
            }
          } else {
            col.mesh.position.copy(col.basePos);
            col.mesh.rotation.set(0, 0, 0);
          }
        }
      } else {
        quakeElapsedRef.current += dt;
        if (quakeElapsedRef.current > 0.05 && !quakeSoundPlayedRef.current) {
          quakeSoundPlayedRef.current = true;
          soundEngine.playBuildingCollapseBurst();
        }
        for (const col of collapseAnimsRef.current) {
          const sinkProg = Math.max(0, Math.min(1, (quakeElapsedRef.current - col.delay * 0.22) / 0.52));
          const easeSink = sinkProg * sinkProg * (3 - 2 * sinkProg);
          const jitter = sinkProg < 0.85 ? Math.sin(t * 50 + col.delay * 40) * 0.45 * (1 - easeSink * 0.4) : 0;
          if (col.fragments && col.fragments.length > 0) {
            const scatter = easeSink * col.height * 0.46;
            const dropY = easeSink * col.height * 0.62;
            for (const f of col.fragments) {
              f.mesh.position.set(
                f.basePos.x + f.velDir.x * scatter + jitter * 0.65,
                Math.max(col.basePos.y - col.height * 0.42, f.basePos.y - dropY + Math.sin(easeSink * Math.PI) * 1.4),
                f.basePos.z + f.velDir.z * scatter + jitter * 0.45,
              );
              f.mesh.quaternion.setFromAxisAngle(f.spinAxis, easeSink * 1.35);
            }
          } else {
            col.mesh.position.set(
              col.basePos.x + jitter,
              col.basePos.y - easeSink * col.height * 0.64,
              col.basePos.z + jitter * 0.6,
            );
            col.mesh.rotation.z = easeSink * col.tiltZ;
            col.mesh.rotation.x = easeSink * col.tiltX;
          }
          for (const d of col.dusts) {
            const dp = Math.max(0, Math.min(1, sinkProg * 1.35));
            d.mesh.visible = dp > 0.02;
            if (d.mesh.visible) {
              d.mesh.position.set(
                d.baseX + d.dirX * dp * 9.5,
                col.basePos.y - col.height * 0.35 + dp * 14.0 + Math.sin(t * 3 + d.phase) * 0.6,
                d.baseZ + d.dirZ * dp * 9.5,
              );
              d.mesh.scale.setScalar(0.5 + dp * 3.8);
              (d.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(dp * Math.PI) * 0.68;
            }
          }
        }
      }
      // Relief helicopters circling above the city with spinning rotors & rescue beacons
      for (const h of helicoptersRef.current) {
        h.group.visible = showHelicoptersRef.current;
        if (!h.group.visible) continue;
        const ang = t * h.speed + h.phase;
        const hx = Math.cos(ang) * h.radius;
        const hz = Math.sin(ang * 0.85) * h.radius * 0.78;
        const nx = Math.cos(ang + 0.05) * h.radius;
        const nz = Math.sin((ang + 0.05) * 0.85) * h.radius * 0.78;
        h.group.position.set(hx, h.alt + Math.sin(t * 1.8 + h.phase) * 3.5, hz);
        h.group.rotation.y = Math.atan2(-(nz - hz), nx - hx);
        h.mainRotor.rotation.y = t * 28;
        h.tailRotor.rotation.z = t * 36;
        (h.beacon.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 7.0 + h.phase));
      }
      // Choreographed continuous Drone Flythrough: Rotate High -> Swoop Low Above Flood -> Rise Back -> Keep Rotating
      if (droneActiveRef.current) {
        if (droneStartRef.current === null) droneStartRef.current = t;
        const dtDrone = t - droneStartRef.current;
        const cycleT = dtDrone % 30.0; // Repeats smoothly until stopped
        const dtAng = dtDrone * 0.28;
        let targetRad = 520;
        let targetCamY = 335;
        let lookY = 8;
        if (cycleT < 9.0) {
          // Phase 1: High scenic rotation around the city
          targetRad = 540;
          targetCamY = 345;
        } else if (cycleT < 18.0) {
          // Phase 2: Swoop smoothly down low right above the floodwater & flooded streets
          const u = Math.sin(((cycleT - 9.0) / 9.0) * Math.PI * 0.5);
          targetRad = THREE.MathUtils.lerp(540, 215, u);
          targetCamY = THREE.MathUtils.lerp(345, 72, u);
          lookY = THREE.MathUtils.lerp(8, 2, u);
        } else if (cycleT < 25.0) {
          // Phase 3: Rise smoothly back up to panoramic orbit
          const u = (cycleT - 18.0) / 7.0;
          targetRad = THREE.MathUtils.lerp(215, 520, u);
          targetCamY = THREE.MathUtils.lerp(72, 330, u);
          lookY = THREE.MathUtils.lerp(2, 8, u);
        } else {
          // Phase 4: Keep rotating cleanly before next swoop
          targetRad = 520;
          targetCamY = 330;
        }
        camera.position.lerp(new THREE.Vector3(Math.cos(dtAng) * targetRad, targetCamY, Math.sin(dtAng) * targetRad), 0.045);
        controls.target.lerp(new THREE.Vector3(Math.sin(dtAng * 0.7) * 40, lookY, Math.cos(dtAng * 0.5) * 30), 0.05);
      } else {
        droneStartRef.current = null;
      }
      for (const sm of shieldMatsRef.current) {
        sm.uniforms.uTime.value = t;
      }
      for (const rot of rotorsRef.current) {
        rot.rotation.y = t * 14.0;
      }
      for (let bi = 0; bi < beaconsRef.current.length; bi++) {
        const b = beaconsRef.current[bi];
        const bMat = b.material as THREE.MeshBasicMaterial;
        bMat.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 4.5 + bi * 1.1));
      }
      for (const ring of ringMeshesRef.current) {
        const s = 1.0 + 0.25 * Math.sin(t * 3.4);
        ring.scale.set(s, s, 1);
      }
      for (const sw of shockWavesRef.current) {
        const prog = (t * sw.speed + sw.phase) % 1;
        const s = sw.isFlux ? (0.92 + 0.42 * Math.sin(prog * Math.PI * 2)) : (0.85 + prog * 1.35);
        sw.mesh.scale.set(s, s, 1);
        const sMat = sw.mesh.material as THREE.MeshBasicMaterial;
        sMat.opacity = sw.isFlux ? (0.35 + 0.45 * Math.sin(prog * Math.PI * 2) * 0.5 + 0.2) : ((1.0 - prog) * 0.78);
      }
      for (const cr of crystalsRef.current) {
        cr.mesh.rotation.y = t * 1.8 + cr.phase;
        cr.mesh.position.y = cr.baseY + Math.sin(t * 2.8 + cr.phase) * 0.32;
      }
      for (const pkt of pulsesRef.current) {
        const u = (t * pkt.speed + pkt.phase) % 1;
        pkt.curve.getPointAt(u, pkt.mesh.position);
      }
      const speedMult =
        currentFloodFactorRef.current >= 0.72
          ? 0.08
          : currentFloodFactorRef.current >= 0.35
            ? 0.45
            : 1.0;
      for (const mbMat of motionBlurTrailsRef.current) {
        if (mbMat.uniforms?.uSpeed) mbMat.uniforms.uSpeed.value = speedMult;
      }
      for (const ik of ikCranesRef.current) {
        const reachAngle = t * 1.15 + ik.phase;
        tmpArmTarget.set(
          ik.targetBase.x + Math.sin(reachAngle) * 3.8,
          ik.targetBase.y + 1.8 + Math.cos(reachAngle * 1.3) * 2.2,
          ik.targetBase.z + Math.cos(reachAngle) * 3.4,
        );
        const { elbow, wrist } = solveTwoBoneIK(ik.shoulderPos, tmpArmTarget, ik.len1, ik.len2, tmpPole);
        tmpArmCenter.copy(ik.shoulderPos).add(elbow).multiplyScalar(0.5);
        ik.upperArm.position.copy(tmpArmCenter);
        tmpDir.copy(elbow).sub(ik.shoulderPos);
        const l1Now = Math.max(0.1, tmpDir.length());
        ik.upperArm.scale.set(1, l1Now, 1);
        ik.upperArm.quaternion.setFromUnitVectors(tmpPole, tmpDir.normalize());

        tmpArmCenter.copy(elbow).add(wrist).multiplyScalar(0.5);
        ik.foreArm.position.copy(tmpArmCenter);
        tmpDir.copy(wrist).sub(elbow);
        const l2Now = Math.max(0.1, tmpDir.length());
        ik.foreArm.scale.set(1, l2Now, 1);
        ik.foreArm.quaternion.setFromUnitVectors(tmpPole, tmpDir.normalize());

        ik.grappler.position.copy(wrist);
        ik.grappler.rotation.y = t * 2.2 + ik.phase;
      }
      for (const veh of vehiclesRef.current) {
        const nSegs = veh.points.length - 1;
        if (nSegs < 1) continue;
        if (veh.isLoop) {
          veh.phase = (veh.phase + dt * veh.speed * speedMult) % 1;
          const segFloat = veh.phase * nSegs;
          const segIdx = Math.min(nSegs - 1, Math.floor(segFloat));
          const localU = segFloat - segIdx;
          const pA = veh.points[segIdx];
          const pB = veh.points[segIdx + 1];
          veh.group.position.lerpVectors(pA, pB, localU);
          tmpDir.subVectors(pB, pA);
          if (tmpDir.lengthSq() > 1e-5) {
            veh.group.rotation.y = Math.atan2(-tmpDir.z, tmpDir.x);
          }
        } else {
          veh.phase = (veh.phase + dt * veh.speed * speedMult) % 2;
          const rawPhase = veh.phase;
          const cycle = rawPhase <= 1 ? rawPhase : 2 - rawPhase;
          const segFloat = cycle * nSegs;
          const segIdx = Math.min(nSegs - 1, Math.floor(segFloat));
          const localU = segFloat - segIdx;
          const pA = veh.points[segIdx];
          const pB = veh.points[segIdx + 1];
          veh.group.position.lerpVectors(pA, pB, localU);
          if (rawPhase <= 1) tmpDir.subVectors(pB, pA);
          else tmpDir.subVectors(pA, pB);
          if (tmpDir.lengthSq() > 1e-5) {
            veh.group.rotation.y = Math.atan2(-tmpDir.z, tmpDir.x);
          }
        }
      }
      if (cameraFlyTargetRef.current) {
        camera.position.lerp(cameraFlyTargetRef.current.pos, 0.12);
        controls.target.lerp(cameraFlyTargetRef.current.look, 0.14);
        if (camera.position.distanceTo(cameraFlyTargetRef.current.pos) < 1.2) {
          cameraFlyTargetRef.current = null;
        }
      }
      controls.update();

      // Update Cascaded Shadow Maps & throttled live CubeCamera environment reflections
      csm.update();
      cubeTick++;
      if (cubeTick === 2 || cubeTick % (isCompactViewport ? 120 : 75) === 0) {
        cubeCamera.update(renderer, scene);
      }

      // Interruptible, subtle seismic camera shake strictly around render so controls never lock
      let quakeOffsetX = 0;
      let quakeOffsetY = 0;
      if (isQuakeActive && hazardProgress < 0.96) {
        const amp = 0.55 * Math.max(0.2, 1.0 - hazardProgress * 0.65);
        quakeOffsetX = Math.sin(t * 36.0) * amp;
        quakeOffsetY = Math.cos(t * 29.0) * amp * 0.7;
        camera.position.x += quakeOffsetX;
        camera.position.y += quakeOffsetY;
      }
      renderer.render(scene, camera);
      if (quakeOffsetX !== 0 || quakeOffsetY !== 0) {
        camera.position.x -= quakeOffsetX;
        camera.position.y -= quakeOffsetY;
      }
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      csm.remove();
      csm.dispose();
      csmRef.current = null;
      setupCsmRef.current = null;
      cubeRT.dispose();
      cubeCamRef.current = null;
      envRtRef.current?.dispose();
      envRtRef.current = null;
      pmrem.dispose();
      pmremRef.current = null;
      renderer.dispose();
      terrainMeshRef.current = null;
      templatesRef.current = null;
    };
  }, [twin, proj, retryNonce]);

  // Sync dynamic weather/drone/helicopter/origin props into refs for the RAF loop
  useEffect(() => {
    showRainRef.current = showRain;
    showHelicoptersRef.current = showHelicopters;
    droneActiveRef.current = droneActive;
    const effOrigin: ViewportFloodOrigin =
      floodOrigin === 'random'
        ? hasCoastalSea
          ? 'coastal_tsunami'
          : 'east_river'
        : floodOrigin;
    floodOriginRef.current = effOrigin;
    if (effOrigin === 'coastal_tsunami' || effOrigin === 'east_river') {
      waveDirUniformRef.current.value.set(-1, 0);
      waveModeUniformRef.current.value = effOrigin === 'coastal_tsunami' ? 2.0 : 1.0;
    } else if (effOrigin === 'west_river') {
      waveDirUniformRef.current.value.set(1, 0);
      waveModeUniformRef.current.value = 1.0;
    } else if (effOrigin === 'north_surge') {
      waveDirUniformRef.current.value.set(0, 1);
      waveModeUniformRef.current.value = 1.0;
    } else {
      waveDirUniformRef.current.value.set(0, 0);
      waveModeUniformRef.current.value = 0.0;
    }
  }, [showRain, showHelicopters, droneActive, floodOrigin, hasCoastalSea]);

  // 2A. Fast Sky Mood, Crisp Storm/Clear Lighting & Filter Exposure (ZERO heavy terrain recompute on progress ticks!)
  const isStormLighting = showRain || ((floodOrigin === 'rain_thunder' || floodOrigin === 'cyclone') && (continuousProgress ?? 0) > 0.03);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const stormDim = isStormLighting;
    const filterExp =
      colorFilter === 'vivid' ? 1.20 : colorFilter === 'contrast' ? 1.24 : colorFilter === 'satellite' ? 1.08 : 1.04;
    if (rendererRef.current) {
      rendererRef.current.toneMappingExposure = stormDim ? filterExp * 0.98 : filterExp;
    }
    const bgHex = stormDim
      ? 0x2a394d
      : colorFilter === 'satellite'
        ? 0x62a4df
        : sunMood === 'day'
          ? 0x7ac3fb
          : isLight
            ? sunMood === 'dusk'
              ? 0xc4a9cf
              : 0x8cc9f8
            : sunMood === 'dusk'
              ? 0x223659
              : 0x356cb0;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, stormDim ? 0.00068 : sunMood === 'day' ? 0.00032 : 0.00046);

    const sunPos =
      sunMood === 'day'
        ? new THREE.Vector3(-310, 340, -610)
        : sunMood === 'dusk'
          ? new THREE.Vector3(-420, 120, -700)
          : new THREE.Vector3(-360, 185, -660);
    const sunDirNorm = sunPos.clone().normalize();
    const sunHex = stormDim ? 0xb8cde4 : sunMood === 'day' ? 0xfff8eb : sunMood === 'dusk' ? 0xffae66 : 0xffdba8;
    const sunInt = stormDim ? 1.18 : sunMood === 'day' ? 2.25 : sunMood === 'dusk' ? 1.75 : 2.05;
    baseSunIntensityRef.current = sunInt;
    stormUniformRef.current.value = stormDim ? 1.0 : 0.0;
    skySunDirRef.current.value.copy(sunDirNorm);

    if (sunGroupRef.current) {
      sunGroupRef.current.visible = !stormDim;
      sunGroupRef.current.position.copy(sunPos);
    }
    if (csmRef.current) {
      csmRef.current.lightDirection.copy(sunDirNorm).negate();
      for (const cl of csmRef.current.lights) {
        cl.color.setHex(sunHex);
        cl.intensity = sunInt;
      }
    }
    if (godRaysGroupRef.current) {
      godRaysGroupRef.current.visible = !stormDim;
      const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDirNorm);
      for (const ch of godRaysGroupRef.current.children) {
        ch.quaternion.copy(shaftQuat);
      }
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(stormDim ? 0x94b8dc : sunMood === 'day' ? 0xc2e2ff : 0xb2d8f8);
      hemiLightRef.current.groundColor.setHex(stormDim ? 0x3a4a56 : isLight ? 0x3f6440 : 0x2b4534);
      hemiLightRef.current.intensity = stormDim ? 0.90 : isLight || sunMood === 'day' ? 0.94 : 0.78;
    }
    if (outerTerrainMatRef.current) {
      const outerHex =
        colorFilter === 'vivid'
          ? 0x7cb86e
          : colorFilter === 'satellite'
            ? 0x6f8964
            : colorFilter === 'contrast'
              ? 0x5c7c66
              : isLight || sunMood === 'day'
                ? 0xcbdcc6
                : 0x9ab09e;
      outerTerrainMatRef.current.color.setHex(outerHex);
    }

    const skyTopHex = stormDim ? 0x16263b : sunMood === 'day' ? 0x074199 : sunMood === 'dusk' ? 0x102a56 : 0x0f4fa6;
    const skyMidHex = stormDim ? 0x2d4460 : sunMood === 'day' ? 0x227ae6 : sunMood === 'dusk' ? 0x325d9b : 0x3b86de;
    const skyHorHex = stormDim ? 0x4e6b8a : sunMood === 'day' ? 0x7cc7ff : sunMood === 'dusk' ? 0x9b9bd4 : 0x99cef5;
    const sunColHex = stormDim ? 0x4c6078 : sunMood === 'day' ? 0xfff8ea : sunMood === 'dusk' ? 0xffa65a : 0xffe4b8;
    const cldLightHex = stormDim ? 0x8aa2be : sunMood === 'day' ? 0xffffff : sunMood === 'dusk' ? 0xffd2a8 : 0xfffaf0;
    const cldShadHex = stormDim ? 0x253549 : sunMood === 'day' ? 0x5c84ba : sunMood === 'dusk' ? 0x4a5072 : 0x678cb8;

    if (skyShaderRef.current) {
      const u = skyShaderRef.current.uniforms;
      u.uSunDir.value.copy(sunDirNorm);
      u.uSkyTop.value.setHex(skyTopHex);
      u.uSkyMid.value.setHex(skyMidHex);
      u.uSkyHorizon.value.setHex(skyHorHex);
      u.uSunColor.value.setHex(sunColHex);
      u.uCloudLight.value.setHex(cldLightHex);
      u.uCloudShadow.value.setHex(cldShadHex);
      if (u.uStorm) u.uStorm.value = stormDim ? 1.0 : 0.0;
    }
    if (riverMatRef.current) {
      riverMatRef.current.uniforms.uSunDir.value.copy(sunDirNorm);
      riverMatRef.current.uniforms.uSkyHorizon.value.setHex(skyHorHex);
    }
  }, [isLight, sunMood, colorFilter, isStormLighting]);

  // 2B. Terrain Vertex Shading (Runs ONLY on city switch / filter toggle — ZERO overhead during animation)
  useEffect(() => {
    const tMesh = terrainMeshRef.current;
    if (!tMesh) return;
    const elevGrid = twin.scene_3d?.terrain_elevation_m || [[25]];
    const popGrid = twin.scene_3d?.population_density_grid || [];
    const lcGrid = twin.scene_3d?.landcover_grid || null;
    const rows = elevGrid.length;
    const cols = elevGrid[0]?.length || 1;
    const colorAttr = tMesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!colorAttr || rows < 2 || cols < 2) return;
    let maxPop = 1;
    for (const pr of popGrid) for (const pv of pr) if (pv > maxPop) maxPop = pv;
    const cObj = new THREE.Color();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const elev = elevGrid[r][c] ?? proj.minE;
        const pop = popGrid[r]?.[c] ?? 0;
        const lc = lcGrid?.[r]?.[c] ?? 50;
        if (showPopHeatmap) {
          const t = Math.min(1, Math.pow(pop / (maxPop * 0.65), 0.55));
          cObj.setRGB(0.18 + t * 0.82, 0.25 + (1 - Math.abs(t - 0.5) * 2) * 0.55, 0.20 + (1 - t) * 0.38);
        } else {
          const hNorm = Math.min(1, Math.max(0, (elev - proj.minE) / proj.eRange));
          const isCoastBeach = hasCoastalSea && c >= Math.floor(cols * 0.56) && elev < 5.2;
          const isWetSand = hasCoastalSea && c >= Math.floor(cols * 0.68) && elev < 2.2;
          const isSeaFloor = hasCoastalSea && c >= Math.floor(cols * 0.74) && elev < 1.2;
          if (isSeaFloor) {
            cObj.setRGB(0.05, 0.42, 0.64);
          } else if (isWetSand) {
            cObj.setRGB(0.68, 0.55, 0.36);
          } else if (isCoastBeach) {
            cObj.setRGB(0.94, 0.85, 0.60);
          } else if (lc >= 78 && lc <= 82) {
            cObj.setRGB(0.14, 0.48, 0.66);
          } else if (mapArchetype === 'mountain_ridge') {
            if (hNorm > 0.84) cObj.setRGB(0.86, 0.89, 0.92); // snow-dusted granite crests
            else if (hNorm > 0.56) cObj.setRGB(0.46 + (hNorm - 0.56) * 0.35, 0.47 + (hNorm - 0.56) * 0.25, 0.49);
            else cObj.setRGB(0.20 + hNorm * 0.22, 0.42 + hNorm * 0.16, 0.22 + hNorm * 0.10);
          } else if (mapArchetype === 'industrial_colony') {
            cObj.setRGB(0.48 + hNorm * 0.16, 0.43 + hNorm * 0.14, 0.36 + hNorm * 0.12);
          } else if (mapArchetype === 'delta_floodplain') {
            cObj.setRGB(0.24 + hNorm * 0.28, 0.56 + hNorm * 0.22, 0.38 + hNorm * 0.18);
          } else if (mapArchetype === 'lowland_basin') {
            cObj.setRGB(0.18 + hNorm * 0.26, 0.44 + hNorm * 0.24, 0.18 + hNorm * 0.14);
          } else if (lc >= 48 && lc <= 52 && lcGrid) {
            if (colorFilter === 'vivid') cObj.setRGB(0.50 + hNorm * 0.14, 0.56 + hNorm * 0.14, 0.54 + hNorm * 0.12);
            else if (colorFilter === 'contrast') cObj.setRGB(0.32 + hNorm * 0.16, 0.36 + hNorm * 0.16, 0.42 + hNorm * 0.16);
            else if (colorFilter === 'satellite') cObj.setRGB(0.46 + hNorm * 0.10, 0.47 + hNorm * 0.09, 0.44 + hNorm * 0.08);
            else cObj.setRGB(0.44 + hNorm * 0.10, 0.46 + hNorm * 0.10, 0.48 + hNorm * 0.10);
          } else {
            if (colorFilter === 'vivid') {
              cObj.setRGB(0.28 + hNorm * 0.38, 0.68 + hNorm * 0.24, 0.24 + hNorm * 0.18);
            } else if (colorFilter === 'satellite') {
              cObj.setRGB(0.28 + hNorm * 0.26, 0.46 + hNorm * 0.22, 0.22 + hNorm * 0.16);
            } else if (colorFilter === 'contrast') {
              cObj.setRGB(0.16 + hNorm * 0.58, 0.48 + hNorm * 0.38, 0.20 + hNorm * 0.22);
            } else {
              cObj.setRGB(0.58 + hNorm * 0.26, 0.74 + hNorm * 0.20, 0.48 + hNorm * 0.18);
            }
          }
        }
        colorAttr.setXYZ(idx, cObj.r, cObj.g, cObj.b);
      }
    }
    colorAttr.needsUpdate = true;
  }, [twin, showPopHeatmap, isLight, sunMood, proj, colorFilter, hasCoastalSea, mapArchetype]);

  // 3A. Fast Layer Visibility & Smooth Progress Factor (Runs smoothly with zero CPU vertex loop)
  useEffect(() => {
    const L = layersRef.current;
    if (L.terrain) L.terrain.visible = showTerrain;
    if (L.buildings) L.buildings.visible = showBuildings;
    if (L.roads) L.roads.visible = showRoads;
    if (L.waterways) L.waterways.visible = showWaterways;
    if (L.arcs) L.arcs.visible = showArcs;

    const useProtectedSim =
      (viewMode === 'after_opt' || activeSequenceState === 6 || activeSequenceState === 7) &&
      optimization?.optimized_simulation;
    const activeSim: SimulationResult | null = useProtectedSim ? optimization.optimized_simulation : simulation;
    const seqItem = activeSequenceState
      ? activeSim?.eight_state_sequence?.find((s) => s.state_id === activeSequenceState) ??
        simulation?.eight_state_sequence?.find((s) => s.state_id === activeSequenceState)
      : null;

    const baseEffectiveM =
      floodWaterLevelM > 0 ? floodWaterLevelM : floodSurgeM > 0.3 ? proj.minE + floodSurgeM * 2.5 : 0;
    const spatial = activeSim?.spatial_flood || simulation?.spatial_flood;
    const hasSpatialFlood = Boolean(spatial && spatial.depth_m?.length >= 2 && spatial.water_surface_m?.length >= 2);
    const isCycloneOrQuake = floodOrigin === 'cyclone' || floodOrigin === 'earthquake';
    const hasAnyFlood = isCycloneOrQuake || (hasSpatialFlood && (spatial?.flooded_area_pct ?? 0) > 0.1) || baseEffectiveM > proj.minE;

    let floodFactor = 0.0;
    if ((showFloodPlane || isCycloneOrQuake) && hasAnyFlood) {
      if (typeof continuousProgress === 'number') {
        floodFactor = Math.max(0, Math.min(1, continuousProgress));
      } else if (seqItem && typeof seqItem.flood_factor === 'number') {
        floodFactor = seqItem.flood_factor;
      } else if (viewMode === 'cascade' && activeStepFilter === -1) {
        floodFactor = 0.0;
      } else if (viewMode === 'recovery' || activeStepFilter === 'recovery') {
        floodFactor = 0.20;
      } else if (typeof activeStepFilter === 'number' && activeStepFilter >= 0 && viewMode === 'cascade') {
        const maxStep = Math.max(1, simulation?.summary?.max_cascade_depth ?? 4);
        floodFactor = Math.min(1.0, 0.35 + ((activeStepFilter + 1) / (maxStep + 1)) * 0.65);
      } else if (viewMode === 'after_opt') {
        floodFactor = 0.72;
      } else {
        floodFactor = 1.0;
      }
    }
    targetFloodFactorRef.current = floodFactor;

    let targetM = proj.minE - 1.5;
    if (floodOrigin !== 'earthquake' && showFloodPlane && floodFactor > 0.01 && baseEffectiveM > proj.minE) {
      targetM = proj.minE + (baseEffectiveM - proj.minE) * floodFactor;
    }
    targetFloodYRef.current = proj.toY(targetM);
    if (L.floodedRoads) {
      L.floodedRoads.visible = showRoads && showFloodPlane && floodFactor >= 0.25 && floodOrigin !== 'earthquake';
    }
  }, [
    showTerrain,
    showBuildings,
    showRoads,
    showWaterways,
    showArcs,
    showFloodPlane,
    floodWaterLevelM,
    floodSurgeM,
    floodOrigin,
    viewMode,
    activeStepFilter,
    activeSequenceState,
    continuousProgress,
    simulation,
    optimization,
    proj,
  ]);

  // 3B. Heavy Spatial Flood Surface Upload & Flooded Road Meshes (Runs ONLY when simulation/city updates!)
  useEffect(() => {
    const useProtectedSim =
      (viewMode === 'after_opt' || activeSequenceState === 6 || activeSequenceState === 7) &&
      optimization?.optimized_simulation;
    const activeSim: SimulationResult | null = useProtectedSim ? optimization.optimized_simulation : simulation;
    const spatial = activeSim?.spatial_flood || simulation?.spatial_flood;
    const hasSpatialFlood = Boolean(spatial && spatial.depth_m?.length >= 2 && spatial.water_surface_m?.length >= 2);

    // Update spatial water-surface heights & per-vertex dry masking on 192x192 flood sheet
    if (floodMeshRef.current) {
      const fGeom = floodMeshRef.current.geometry;
      const fPos = fGeom.attributes.position;
      const aGroundY = fGeom.getAttribute('aGroundY') as THREE.BufferAttribute | undefined;
      const aPeakWaterY = fGeom.getAttribute('aPeakWaterY') as THREE.BufferAttribute | undefined;
      const aSimDepth = fGeom.getAttribute('aSimDepth') as THREE.BufferAttribute | undefined;
      if (fPos && aGroundY && aPeakWaterY && aSimDepth) {
        for (let i = 0; i < fPos.count; i++) {
          const fx = fPos.getX(i);
          const fz = fPos.getZ(i);
          const fLon = proj.minLon + (fx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
          const fLat = proj.minLat + (0.5 - fz / Math.max(1, proj.spanZ)) * proj.dLat;
          if (hasSpatialFlood && spatial) {
            const simD = sampleElevGrid(spatial.depth_m, twin.bbox, fLon, fLat, 0);
            const simW = sampleElevGrid(spatial.water_surface_m, twin.bbox, fLon, fLat, proj.minE);
            if (simD > 0.03) {
              aSimDepth.setX(i, simD);
              aPeakWaterY.setX(i, proj.toY(simW));
            } else {
              aSimDepth.setX(i, 0);
              aPeakWaterY.setX(i, aGroundY.getX(i) - 1.8);
            }
          } else {
            aSimDepth.setX(i, -1.0);
            aPeakWaterY.setX(i, targetFloodYRef.current);
          }
        }
        aPeakWaterY.needsUpdate = true;
        aSimDepth.needsUpdate = true;
      }
    }

    // Update terrain wet-zone depth mask so elevated western ridges remain completely dry
    if (terrainMeshRef.current) {
      const tGeom = terrainMeshRef.current.geometry;
      const tPos = tGeom.attributes.position;
      const tSimDepth = tGeom.getAttribute('aSimDepth') as THREE.BufferAttribute | undefined;
      if (tPos && tSimDepth) {
        for (let i = 0; i < tPos.count; i++) {
          if (hasSpatialFlood && spatial) {
            const tx = tPos.getX(i);
            const tz = tPos.getZ(i);
            const tLon = proj.minLon + (tx / Math.max(1, proj.spanX) + 0.5) * proj.dLon;
            const tLat = proj.minLat + (0.5 - tz / Math.max(1, proj.spanZ)) * proj.dLat;
            const dHere = sampleElevGrid(spatial.depth_m, twin.bbox, tLon, tLat, 0);
            tSimDepth.setX(i, dHere > 0.03 ? dHere : 0);
          } else {
            tSimDepth.setX(i, -1.0);
          }
        }
        tSimDepth.needsUpdate = true;
      }
    }

    // Highlight flooded/inundated road segments directly from simulation.spatial_flood.flooded_road_indices
    const floodedSet = new Set<number>(spatial?.flooded_road_indices || []);
    floodedRoadSetRef.current = floodedSet;
    const gFloodRoads = floodedRoadsGroupRef.current;
    if (gFloodRoads) {
      gFloodRoads.clear();
      if (showRoads && floodedSet.size > 0 && roadSegmentsRef.current.length > 0) {
        const fRoadPos: number[] = [];
        for (const seg of roadSegmentsRef.current) {
          if (!floodedSet.has(seg.roadIdx) || seg.pts.length < 2) continue;
          const rw = seg.hw * 1.15;
          for (let i = 0; i < seg.pts.length - 1; i++) {
            const p1 = seg.pts[i];
            const p2 = seg.pts[i + 1];
            const dx = p2.x - p1.x;
            const dz = p2.z - p1.z;
            const sl = Math.hypot(dx, dz);
            if (sl < 0.05) continue;
            const nx = (-dz / sl) * rw;
            const nz = (dx / sl) * rw;
            const y1 = p1.y + 0.14;
            const y2 = p2.y + 0.14;
            fRoadPos.push(
              p1.x - nx, y1, p1.z - nz,
              p1.x + nx, y1, p1.z + nz,
              p2.x + nx, y2, p2.z + nz,
              p1.x - nx, y1, p1.z - nz,
              p2.x + nx, y2, p2.z + nz,
              p2.x - nx, y2, p2.z - nz,
            );
          }
        }
        if (fRoadPos.length > 0) {
          const frGeom = new THREE.BufferGeometry();
          frGeom.setAttribute('position', new THREE.Float32BufferAttribute(fRoadPos, 3));
          frGeom.computeVertexNormals();
          const frMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          gFloodRoads.add(new THREE.Mesh(frGeom, frMat));
        }
      }
    }
  }, [
    showRoads,
    viewMode,
    activeSequenceState,
    simulation,
    optimization,
    twin,
    proj,
  ]);

  // 4. Dedicated Blender GLB Utility Landmarks + Sector Disruption States + Optimizer Hardware + Recovery + Arcs
  useEffect(() => {
    const gNodes = layersRef.current.nodes;
    const gArcs = layersRef.current.arcs;
    if (!gNodes || !gArcs) return;

    gNodes.clear();
    gArcs.clear();
    nodeMeshesRef.current = [];
    ringMeshesRef.current = [];
    pulsesRef.current = [];
    shieldMatsRef.current = [];
    rotorsRef.current = [];
    beaconsRef.current = [];
    shockWavesRef.current = [];
    crystalsRef.current = [];
    ikCranesRef.current = [];

    let vfxSmokeCount = 0;
    let vfxClothCount = 0;
    let vfxIkCount = 0;
    const vfxSmokeMat = createVolumetricSmokeMaterial(waterWaveTimeRef.current);
    const vfxHazeMat = createHeatHazeMaterial(waterWaveTimeRef.current);
    const vfxClothMat = createSimulatedClothMaterial(0xe11d48, waterWaveTimeRef.current, windSpeedUniformRef.current);
    const vfxCraneMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.72 });
    const unitBoomGeo = new THREE.CylinderGeometry(0.28, 0.38, 1.0, 8);
    const poleMastGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.2, 6);
    const mastSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.8 });

    const templates = templatesRef.current;
    const showProtection = viewMode === 'after_opt' || activeSequenceState === 6 || activeSequenceState === 7;
    const activeSim: SimulationResult | null =
      showProtection && optimization?.optimized_simulation ? optimization.optimized_simulation : simulation;
    const isRecoveryView = viewMode === 'recovery' || activeStepFilter === 'recovery' || activeSequenceState === 8;
    const isApproaching = activeSequenceState === 2;
    const isDryBaseline = activeSequenceState === 1 || (viewMode === 'cascade' && activeStepFilter === -1 && !isApproaching);
    const seqItem = activeSequenceState
      ? activeSim?.eight_state_sequence?.find((s) => s.state_id === activeSequenceState) ??
        simulation?.eight_state_sequence?.find((s) => s.state_id === activeSequenceState)
      : null;
    const effStepFilter = seqItem?.step_filter !== undefined ? seqItem.step_filter : activeStepFilter;

    const aiMap: Record<string, any> = {};
    if (aiPrediction?.node_predictions) {
      for (const p of aiPrediction.node_predictions) aiMap[p.node_id] = p;
    }

    const optActionByNode = new Map<string, any>();
    for (const a of optimization?.selected_interventions || []) {
      if (a?.target_node_id && a?.selected !== false) {
        optActionByNode.set(a.target_node_id, a);
      }
    }

    const recoveredSet = new Set<string>();
    if (isRecoveryView && activeSim?.recovery_timeline) {
      for (const r of activeSim.recovery_timeline) {
        if ((r.wave ?? 99) <= 2) recoveredSet.add(r.node_id);
      }
    }

    const sectorToKey: Record<string, string> = {
      hospital: 'infra_hospital',
      substation: 'infra_substation',
      power_plant: 'infra_power_plant',
      water_treatment: 'infra_water_treatment',
      water_pump: 'infra_water_pump',
      wastewater_drainage: 'infra_drainage',
      telecom_tower: 'infra_telecom',
      fire_station: 'infra_fire_station',
      road_hub: 'building_commercial',
      bridge: 'infra_bridge',
      fuel_logistics: 'infra_fuel_depot',
    };

    const nodeWorldPos: Record<string, THREE.Vector3> = {};

    for (const n of twin.nodes) {
      const [x, z] = proj.toXZ(n.lon, n.lat);
      const baseY = proj.toY(n.elevation_m);
      const heightScale = 3.8 + n.criticality_weight * 0.72;
      nodeWorldPos[n.node_id] = new THREE.Vector3(x, baseY + heightScale, z);

      const st = activeSim?.node_states?.[n.node_id];
      const channel = st?.disruption_channel || '';
      const optAct = showProtection ? optActionByNode.get(n.node_id) : null;
      const isProtectedNode = Boolean(optAct);
      const isRecoveredNode = isRecoveryView && (recoveredSet.has(n.node_id) || st?.status === 'OPERATIONAL');

      let statusHex = 0x10b981;
      let isFailedAtStep = false;
      let isMinorFlux = false;

      if (viewMode === 'ai_risk' && aiMap[n.node_id]) {
        const prob = aiMap[n.node_id].predicted_failure_prob;
        if (prob >= 0.7) {
          statusHex = 0xf43f5e;
          isFailedAtStep = true;
        } else if (prob >= 0.35) {
          statusHex = 0xf59e0b;
          isMinorFlux = true;
        } else {
          statusHex = 0xa78bfa;
        }
      } else if (isDryBaseline) {
        statusHex = 0x10b981;
      } else if (isApproaching) {
        if ((n.flood_susceptibility ?? 0) >= 0.55 || n.sector === 'wastewater_drainage') {
          statusHex = 0xf59e0b;
          isMinorFlux = true;
        }
      } else if (isRecoveryView) {
        if (isRecoveredNode) {
          statusHex = 0x06b6d4;
        } else if (st?.status === 'FAILED') {
          statusHex = 0xf59e0b;
          isMinorFlux = true;
        }
      } else if (st) {
        const stepNum = typeof effStepFilter === 'number' ? effStepFilter : 99;
        const stepOk = effStepFilter === 'all' || effStepFilter === 'recovery' || st.failure_step === null || st.failure_step <= stepNum;
        if (st.status === 'FAILED' && stepOk) {
          isFailedAtStep = true;
          if (channel === 'water_supply_loss' || n.sector === 'water_pump' || n.sector === 'water_treatment') {
            statusHex = 0x0284c7;
          } else if (channel === 'drainage_overflow' || n.sector === 'wastewater_drainage') {
            statusHex = 0xd97706;
          } else if (channel === 'transport_blocked' || n.sector === 'road_hub' || n.sector === 'bridge') {
            statusHex = 0xf97316;
          } else {
            statusHex = 0xf43f5e;
          }
        } else if (st.status === 'DEGRADED' || (st.status === 'FAILED' && !stepOk)) {
          statusHex = 0xf59e0b;
          isMinorFlux = true;
        } else if (isProtectedNode) {
          statusHex = 0xe5c97b;
        }
      }

      const tplKey = sectorToKey[n.sector] || 'building_commercial';
      let modelGroup: THREE.Object3D;
      if (templates && templates[tplKey]) {
        modelGroup = templates[tplKey].clone(true);
        modelGroup.position.set(x, baseY, z);
        modelGroup.scale.set(4.5, heightScale * 0.85, 4.5);
        modelGroup.traverse((c: any) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
      } else {
        modelGroup = new THREE.Mesh(
          new THREE.CylinderGeometry(1.7, 2.0, heightScale, 8),
          new THREE.MeshStandardMaterial({ color: statusHex }),
        );
        modelGroup.position.set(x, baseY + heightScale * 0.5, z);
      }
      modelGroup.userData = { nodeId: n.node_id, label: `${n.name}` };
      gNodes.add(modelGroup);
      nodeMeshesRef.current.push(modelGroup);

      // Ground telemetry collar synced to operational / outage / sector-failure / protection / recovery status
      const isSel = selectedNodeId === n.node_id;
      const rGeom = new THREE.RingGeometry(3.4, 4.4, 28);
      rGeom.rotateX(-Math.PI / 2);
      const rMesh = new THREE.Mesh(
        rGeom,
        new THREE.MeshBasicMaterial({
          color: isSel ? 0xffffff : statusHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isFailedAtStep || isMinorFlux || isSel || isProtectedNode || isRecoveredNode ? 0.92 : 0.48,
        }),
      );
      rMesh.position.set(x, baseY + 0.65, z);
      gNodes.add(rMesh);
      if (isFailedAtStep || isMinorFlux || isSel || isRecoveredNode) ringMeshesRef.current.push(rMesh);

      if (isFailedAtStep || isMinorFlux) {
        for (let swi = 0; swi < (isFailedAtStep ? 2 : 1); swi++) {
          const swGeom = new THREE.RingGeometry(4.5, 5.3, 32);
          swGeom.rotateX(-Math.PI / 2);
          const swMesh = new THREE.Mesh(
            swGeom,
            new THREE.MeshBasicMaterial({
              color: statusHex,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
            }),
          );
          swMesh.position.set(x, baseY + 0.78, z);
          gNodes.add(swMesh);
          shockWavesRef.current.push({
            mesh: swMesh,
            phase: swi * 0.5 + x * 0.01,
            speed: isFailedAtStep ? 0.75 : 1.05,
            isFlux: !isFailedAtStep,
          });
        }

        // Distinct structural visual signatures per failure mode (water pipe collar / road barricade / crystal beacon)
        if (isFailedAtStep && (channel === 'water_supply_loss' || channel === 'drainage_overflow')) {
          const pipeCollar = new THREE.Mesh(
            new THREE.TorusGeometry(2.8, 0.24, 10, 24),
            new THREE.MeshStandardMaterial({
              color: statusHex,
              emissive: statusHex,
              emissiveIntensity: 0.9,
              roughness: 0.25,
            }),
          );
          pipeCollar.rotation.x = Math.PI / 2;
          pipeCollar.position.set(x, baseY + 1.35, z);
          gNodes.add(pipeCollar);
        } else if (isFailedAtStep && channel === 'transport_blocked') {
          const barMesh = new THREE.Mesh(
            new THREE.BoxGeometry(5.6, 0.55, 0.55),
            new THREE.MeshStandardMaterial({
              color: 0xf97316,
              emissive: 0xc2410c,
              emissiveIntensity: 0.85,
              roughness: 0.35,
            }),
          );
          barMesh.position.set(x, baseY + 0.8, z);
          gNodes.add(barMesh);
        }

        const pY = baseY + heightScale + (isFailedAtStep ? 0.65 : 0.45);
        const pylonMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.56, isFailedAtStep ? 1.45 : 1.0, 10),
          new THREE.MeshStandardMaterial({
            color: statusHex,
            emissive: statusHex,
            emissiveIntensity: 1.35,
            roughness: 0.22,
            metalness: 0.45,
          }),
        );
        pylonMesh.position.set(x, pY, z);
        gNodes.add(pylonMesh);
      }

      if (n.sector === 'hospital') {
        const rotorGrp = new THREE.Group();
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
        const blade1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, 0.20), bladeMat);
        const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 3.2), bladeMat);
        rotorGrp.add(blade1, blade2);
        rotorGrp.position.set(x + 0.6, baseY + heightScale * 0.92, z);
        gNodes.add(rotorGrp);
        rotorsRef.current.push(rotorGrp);
      }

      if (n.sector === 'telecom_tower' || n.sector === 'power_plant' || n.sector === 'fire_station') {
        const bMat = new THREE.MeshBasicMaterial({
          color: n.sector === 'power_plant' ? 0xf59e0b : 0xf43f5e,
          transparent: true,
          opacity: 0.9,
        });
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), bMat);
        beacon.position.set(x, baseY + heightScale * 0.95, z);
        gNodes.add(beacon);
        beaconsRef.current.push(beacon);
      }

      // Volumetric FBM Smoke + Convective Heat Haze Shimmer above distressed thermal/electrical hubs
      if ((isFailedAtStep || isMinorFlux) && vfxSmokeCount < 8) {
        vfxSmokeCount++;
        const smokePlane = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 14.5), vfxSmokeMat);
        smokePlane.position.set(x, baseY + heightScale * 1.15 + 6.5, z);
        gNodes.add(smokePlane);
        if (n.sector === 'substation' || n.sector === 'power_plant' || n.sector === 'fuel_logistics') {
          const hazePlane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 9.5), vfxHazeMat);
          hazePlane.position.set(x, baseY + heightScale * 0.8 + 4.5, z);
          gNodes.add(hazePlane);
        }
      }

      // Simulated Cloth Wind-Fluttering Relief Canopy Banner beside critical emergency stations
      if ((n.sector === 'hospital' || n.sector === 'fire_station') && vfxClothCount < 3) {
        vfxClothCount++;
        const pole = new THREE.Mesh(poleMastGeo, mastSteelMat);
        pole.position.set(x + 4.2, baseY + 2.1, z - 2.6);
        gNodes.add(pole);
        const flagGeo = new THREE.PlaneGeometry(4.6, 2.5, 10, 6);
        flagGeo.translate(2.3, 0, 0); // anchor left UV edge at mast
        const flagMesh = new THREE.Mesh(flagGeo, vfxClothMat);
        flagMesh.position.set(x + 4.2, baseY + 3.0, z - 2.6);
        gNodes.add(flagMesh);
      }

      // Articulated 2-Bone Analytical Inverse Kinematics Rescue Crane (Upper Boom + Forearm + Grappler)
      if ((isFailedAtStep || isProtectedNode) && vfxIkCount < 4) {
        const craneIdx = vfxIkCount++;
        const baseX = x - 5.4;
        const baseZ = z + 4.4;
        const mast = new THREE.Mesh(poleMastGeo, mastSteelMat);
        mast.position.set(baseX, baseY + 2.1, baseZ);
        mast.castShadow = true;
        gNodes.add(mast);

        const upperArm = new THREE.Mesh(unitBoomGeo, vfxCraneMat);
        upperArm.castShadow = true;
        const foreArm = new THREE.Mesh(unitBoomGeo, vfxCraneMat);
        foreArm.castShadow = true;
        const grappler = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), mastSteelMat);
        gNodes.add(upperArm, foreArm, grappler);

        ikCranesRef.current.push({
          shoulderPos: new THREE.Vector3(baseX, baseY + 4.1, baseZ),
          targetBase: new THREE.Vector3(x, baseY + Math.max(3.5, heightScale * 0.55), z),
          upperArm,
          foreArm,
          grappler,
          len1: 6.4,
          len2: 5.8,
          phase: craneIdx * 1.6,
        });
      }

      // Full-coverage translucent protection sphere completely enclosing building, towers, and spires
      if (isProtectedNode && optAct) {
        const actType = String(optAct.action_type || '');
        const sMat = createFresnelShieldMaterial();
        shieldMatsRef.current.push(sMat);
        const shieldRadius = Math.max(6.4, heightScale * 1.15);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(shieldRadius, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.85),
          sMat,
        );
        dome.position.set(x, baseY + heightScale * 0.42, z);
        gNodes.add(dome);

        if (actType === 'INSTALL_FLOOD_BARRIER') {
          const barrierWall = new THREE.Mesh(
            new THREE.CylinderGeometry(3.4, 3.7, 1.35, 8, 1, true),
            new THREE.MeshStandardMaterial({
              color: 0x0d9488,
              emissive: 0x0f766e,
              emissiveIntensity: 0.45,
              roughness: 0.42,
              metalness: 0.45,
              side: THREE.DoubleSide,
            }),
          );
          barrierWall.position.set(x, baseY + 0.65, z);
          gNodes.add(barrierWall);
        } else if (actType === 'DEPLOY_MOBILE_GENERATOR') {
          const genSkid = new THREE.Mesh(
            new THREE.BoxGeometry(1.45, 0.95, 2.05),
            new THREE.MeshStandardMaterial({
              color: 0xeab308,
              emissive: 0xca8a04,
              emissiveIntensity: 0.55,
              roughness: 0.3,
              metalness: 0.55,
            }),
          );
          genSkid.position.set(x + 3.1, baseY + 0.5, z + 2.2);
          gNodes.add(genSkid);
        } else if (actType === 'ADD_REDUNDANT_FEEDER') {
          const feederRing = new THREE.Mesh(
            new THREE.TorusGeometry(3.6, 0.16, 8, 28),
            new THREE.MeshStandardMaterial({
              color: 0x10b981,
              emissive: 0x10b981,
              emissiveIntensity: 1.25,
            }),
          );
          feederRing.rotation.x = Math.PI / 2;
          feederRing.position.set(x, baseY + 1.15, z);
          gNodes.add(feederRing);
        }
      }
    }

    const pulseGeom = new THREE.SphereGeometry(1.25, 10, 10);
    const pulseMatFail = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const pulseMatHi = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const pulseMatRec = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    const depColorHex: Record<string, number> = {
      POWER_SUPPLY: 0xf59e0b,
      WATER_SUPPLY: 0x0ea5e9,
      FUEL_BACKUP: 0xf43f5e,
      DRAINAGE_PROTECTION: 0x14b8a6,
      TRANSPORT_ACCESS: 0xf97316,
      TELECOM_CONTROL: 0xa855f7,
    };

    twin.edges.forEach((e, idx) => {
      const p1 = nodeWorldPos[e.source];
      const p2 = nodeWorldPos[e.target];
      if (!p1 || !p2) return;

      const matchesFilter = activeNetworkFilter === 'ALL' || e.dependency_type === activeNetworkFilter;
      const isHighlight = selectedNodeId === e.source || selectedNodeId === e.target;
      const isFocusedLayer = activeNetworkFilter !== 'ALL' && matchesFilter;

      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y += Math.min(34, p1.distanceTo(p2) * 0.28 + (isFocusedLayer ? 12 : 8));
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);

      const srcSt = activeSim?.node_states?.[e.source];
      const tgtSt = activeSim?.node_states?.[e.target];
      const effNum = typeof effStepFilter === 'number' ? effStepFilter : 99;
      const isCascadeLink =
        !isDryBaseline &&
        !isApproaching &&
        !isRecoveryView &&
        srcSt?.status === 'FAILED' &&
        (tgtSt?.causal_parents || []).includes(e.source) &&
        (effStepFilter === 'all' || (tgtSt?.failure_step ?? 99) <= effNum);
      const isRecLink =
        isRecoveryView && (recoveredSet.has(e.source) || recoveredSet.has(e.target));

      const isBrokenQuakeLink =
        (floodOrigin === 'earthquake' || simulation?.hazard_type === 'earthquake') &&
        !isDryBaseline &&
        (srcSt?.status === 'FAILED' || tgtSt?.status === 'FAILED');

      const isSeveredLink =
        !isDryBaseline &&
        !isApproaching &&
        !showProtection &&
        !isRecoveryView &&
        (srcSt?.status === 'FAILED' || tgtSt?.status === 'FAILED');

      const baseHex = depColorHex[e.dependency_type] ?? 0x38bdf8;
      // Preserve true utility colors (Power=Gold, Water=Blue, Fuel=Rose, Drainage=Teal, Road=Orange, Telecom=Purple), highlight severed links crimson red & restored links cyan!
      const arcColor = isRecLink ? 0x06b6d4 : isSeveredLink ? 0xf43f5e : isHighlight ? 0xfacc15 : baseHex;
      const arcOpacity = !matchesFilter
        ? 0.08
        : isFocusedLayer || isCascadeLink || isHighlight || isRecLink || isBrokenQuakeLink || isSeveredLink
          ? 0.94
          : 0.62;
      const tubeRadius = isFocusedLayer || isHighlight || isCascadeLink || isBrokenQuakeLink || isSeveredLink ? 0.90 : !matchesFilter ? 0.16 : 0.44;

      const tubeGeom = new THREE.TubeGeometry(curve, 18, tubeRadius, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: arcColor,
        transparent: true,
        opacity: arcOpacity,
      });
      gArcs.add(new THREE.Mesh(tubeGeom, tubeMat));

      if (isBrokenQuakeLink || isCascadeLink || isSeveredLink) {
        const spark = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.55, 0),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
        );
        spark.position.copy(curve.getPointAt(0.5));
        gArcs.add(spark);
      }

      if (!isSeveredLink && matchesFilter && (isFocusedLayer || isCascadeLink || isHighlight || isRecLink || idx % 3 === 0)) {
        const pMat = isCascadeLink
          ? pulseMatFail
          : isRecLink
            ? pulseMatRec
            : isHighlight
              ? pulseMatHi
              : new THREE.MeshBasicMaterial({ color: arcColor });
        const pMesh = new THREE.Mesh(pulseGeom, pMat);
        pMesh.scale.setScalar(isFocusedLayer || isHighlight ? 1.35 : 0.9);
        gArcs.add(pMesh);
        pulsesRef.current.push({
          curve,
          mesh: pMesh,
          speed: isCascadeLink ? 0.55 : isFocusedLayer ? 0.48 : 0.34,
          phase: (idx * 0.17) % 1,
        });
      }
    });

    // EARTHQUAKE Collapsing Buildings + Seismic Ground Fissures + Volumetric Rising Dust Plumes
    const gQuake = quakeGroupRef.current;
    if (gQuake) {
      gQuake.clear();
      collapseAnimsRef.current = [];
      const quakeCandidates: Array<{ lon: number; lat: number; h: number; w: number; nodeId?: string }> = [];
      for (const n of twin.nodes) {
        const st = activeSim?.node_states?.[n.node_id];
        if (st?.status === 'FAILED' || (n.flood_susceptibility ?? 0) >= 0.50) {
          quakeCandidates.push({
            lon: n.lon,
            lat: n.lat,
            h: 8 + (n.criticality_weight || 2) * 2.1,
            w: 5.5,
            nodeId: n.node_id,
          });
        }
      }
      const bList = twin.scene_3d?.buildings || [];
      for (let bi = 0; bi < bList.length && quakeCandidates.length < 16; bi += Math.max(1, Math.floor(bList.length / 10))) {
        const pts = bList[bi].polygon || [];
        if (pts.length >= 3) {
          quakeCandidates.push({
            lon: pts[0][0],
            lat: pts[0][1],
            h: Math.min(26, Math.max(8, Number(bList[bi].height_m || 12))),
            w: 4.8,
          });
        }
      }
      const colBldgMat = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        roughness: 0.85,
        metalness: 0.12,
      });
      const crackMat = new THREE.MeshBasicMaterial({
        color: 0x18181b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      });
      const dustGeo = new THREE.SphereGeometry(2.6, 10, 8);
      quakeCandidates.slice(0, 14).forEach((cand, ci) => {
        const [cx, cz] = proj.toXZ(cand.lon, cand.lat);
        const ge = twin.scene_3d?.terrain_elevation_m
          ? sampleElevGrid(twin.scene_3d.terrain_elevation_m, twin.bbox, cand.lon, cand.lat, proj.minE)
          : proj.minE;
        const gy = proj.toY(ge);
        const fractured = createVoronoiFracturedBuilding(cx, gy, cz, cand.w, cand.h, ci + 1, colBldgMat);
        const basePos = new THREE.Vector3(cx, gy + cand.h * 0.5, cz);
        fractured.group.userData = { nodeId: cand.nodeId || '', label: 'Earthquake Collapsing Building' };
        gQuake.add(fractured.group);
        if (cand.nodeId) nodeMeshesRef.current.push(fractured.group);

        // Dark ground seismic fracture fissure ring
        const crack = new THREE.Mesh(new THREE.RingGeometry(1.8, cand.w * 1.45, 7), crackMat);
        crack.rotation.x = -Math.PI / 2;
        crack.position.set(cx, gy + 0.35, cz);
        gQuake.add(crack);

        // 4 Expanding Dust Plumes around sinking Voronoi slabs
        const dusts = [];
        for (let di = 0; di < 4; di++) {
          const ang = (di * Math.PI) / 2 + ci * 0.7;
          const dMat = new THREE.MeshBasicMaterial({
            color: 0xe7e5e4,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          });
          const dMesh = new THREE.Mesh(dustGeo, dMat);
          dMesh.visible = false;
          dMesh.position.set(cx, gy + 1.0, cz);
          gQuake.add(dMesh);
          dusts.push({
            mesh: dMesh,
            baseX: cx,
            baseZ: cz,
            dirX: Math.cos(ang),
            dirZ: Math.sin(ang),
            phase: di * 0.8 + ci * 0.3,
          });
        }
        collapseAnimsRef.current.push({
          mesh: fractured.group,
          fragments: fractured.fragments,
          basePos,
          height: cand.h,
          tiltX: (ci % 2 === 0 ? 1 : -1) * 0.14,
          tiltZ: ((ci + 1) % 2 === 0 ? 1 : -1) * 0.18,
          delay: (ci % 6) * 0.06,
          dusts,
          nodeId: cand.nodeId,
        });
      });
    }
  }, [
    twin,
    simulation,
    aiPrediction,
    optimization,
    viewMode,
    activeNetworkFilter,
    activeStepFilter,
    activeSequenceState,
    selectedNodeId,
    floodOrigin,
    proj,
    sceneReady,
    templatesReadyTick,
  ]);

  return (
    <div
      className={`relative w-full h-full min-h-[360px] sm:min-h-[520px] rounded-xl overflow-hidden border ${
        isLight ? 'border-emerald-900/20' : 'border-[#38BDF8]/25'
      }`}
    >
      <div ref={containerRef} className="w-full h-full min-h-[360px] sm:min-h-[520px]" />

      {webglError && (
        <div
          className={`absolute inset-0 backdrop-blur-sm flex items-center justify-center z-30 p-4 ${
            isLight ? 'bg-[#F4F7F5]/90 text-slate-900' : 'bg-[#070D18]/90 text-white'
          }`}
        >
          <div className="max-w-sm rounded-2xl border border-amber-500/40 bg-white dark:bg-[#0F172A] p-4 text-center space-y-3 shadow-2xl">
            <div className="text-xs font-semibold">{webglError}</div>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition"
            >
              Reload 3D Engine
            </button>
          </div>
        </div>
      )}

      {!sceneReady && (
        <div
          className={`absolute inset-0 backdrop-blur-sm flex items-center justify-center z-20 pointer-events-none ${
            isLight ? 'bg-[#F4F7F5]/75' : 'bg-[#070D18]/70'
          }`}
        >
          <div
            className={`px-5 py-3 rounded-2xl border shadow-2xl flex items-center gap-3 text-xs ${
              isLight
                ? 'bg-white/95 border-emerald-900/25 text-[#14532D]'
                : 'bg-[#0F1D35]/95 border-[#38BDF8]/45 text-[#7DD3FC]'
            }`}
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="font-semibold">Loading 3D City &amp; Shadows...</span>
          </div>
        </div>
      )}

      {hoveredName && !hideHudOverlays && (
        <div
          className={`absolute top-3 left-3 pointer-events-none px-3 py-1 rounded-full text-[11px] font-semibold border backdrop-blur z-10 ${
            isLight
              ? 'bg-white/92 text-[#14532D] border-emerald-900/25 shadow-sm'
              : 'bg-[#070D18]/85 text-[#7DD3FC] border-[#38BDF8]/40'
          }`}
        >
          {hoveredName}
        </div>
      )}

      {!hideHudOverlays && (
        <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-2 z-10 max-w-[85%]">
        <div
          className={`inline-flex items-center rounded-xl p-1 gap-1 border backdrop-blur ${
            isLight
              ? 'bg-white/95 border-slate-300 text-slate-900 shadow-md'
              : 'bg-[#09090D]/92 border-white/30 text-white shadow-[0_0_20px_rgba(0,0,0,0.65)]'
          }`}
          title="Change map colors"
        >
          {(
            [
              ['satellite', 'Real'],
              ['vivid', 'Vivid'],
              ['classic', 'Classic'],
              ['contrast', 'Bold'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setColorFilter(id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                colorFilter === id
                  ? isLight
                    ? 'bg-[#14532D] text-white shadow-sm'
                    : 'bg-white text-[#050507] shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                  : isLight
                    ? 'text-slate-800 hover:bg-slate-200/80'
                    : 'text-zinc-200 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setReliefMode((m) => (m === 'viz' ? 'true' : 'viz'))}
          title="Make hills taller so slopes are easy to see, or switch to true flat scale"
          className={`px-3 py-1.5 rounded-xl text-[10px] font-semibold border backdrop-blur transition ${
            isLight
              ? 'bg-white/95 text-slate-900 hover:bg-white border-slate-300 shadow-md'
              : 'bg-[#09090D]/92 text-white hover:border-white/50 border-white/30 shadow-md'
          }`}
        >
          {reliefMode === 'true' ? 'Hills: Flat' : 'Hills: Tall'}
        </button>
        <button
          type="button"
          onClick={() => setSunMood((m) => (m === 'golden' ? 'day' : m === 'day' ? 'dusk' : 'golden'))}
          title="Switch Sun & Sky Lighting"
          className={`px-3 py-1.5 rounded-xl text-[10px] font-semibold border backdrop-blur inline-flex items-center gap-1 transition ${
            isLight
              ? 'bg-white/95 text-slate-900 hover:bg-white border-slate-300 shadow-md'
              : 'bg-[#09090D]/92 text-white hover:border-white/50 border-white/30 shadow-md'
          }`}
        >
          <Sun className="w-3 h-3" />
          <span>{sunMood === 'golden' ? 'Sunset' : sunMood === 'day' ? 'Daylight' : 'Evening'}</span>
        </button>
        {(['iso', 'top', 'lowland', 'horizon'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPresetCamera(p)}
            className={`px-2.5 py-1.5 rounded-xl text-[10px] font-semibold uppercase border backdrop-blur transition ${
              isLight
                ? 'bg-white/95 text-slate-900 hover:text-[#14532D] border-slate-300 shadow-md'
                : 'bg-[#09090D]/92 text-white hover:border-white/50 border-white/30 shadow-md'
            }`}
          >
            {p === 'iso' ? 'Angle' : p === 'lowland' ? 'Street' : p === 'horizon' ? 'Sky' : 'Top'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPresetCamera('iso')}
          title="Reset Camera"
          aria-label="Reset 3D camera"
          className={`p-1.5 rounded-xl border backdrop-blur ${
            isLight
              ? 'bg-white/95 text-slate-900 border-slate-300 shadow-md'
              : 'bg-[#09090D]/92 text-white border-white/30 hover:border-white/50 shadow-md'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        </div>
      )}

      {!isFullscreen && !hideHudOverlays && (
        <div
          className={`hidden sm:flex absolute bottom-3 left-3 right-3 flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border text-[11px] font-semibold backdrop-blur-md z-10 shadow-xl ${
            isLight
              ? 'bg-white/95 border-slate-300 text-slate-900'
              : 'bg-[#09090D]/88 border-white/20 text-white shadow-[0_0_26px_rgba(255,255,255,0.1)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {[
              ['ALL', 'All Links', 'bg-slate-400'],
              ['POWER_SUPPLY', 'Power Lines', 'bg-amber-400'],
              ['WATER_SUPPLY', 'Water Supply', 'bg-sky-400'],
              ['FUEL_BACKUP', 'Fuel Supply', 'bg-rose-400'],
              ['DRAINAGE_PROTECTION', 'Road & Drainage', 'bg-teal-400'],
              ['TRANSPORT_ACCESS', 'Roads & Bridges', 'bg-orange-400'],
              ['TELECOM_CONTROL', 'Mobile Network', 'bg-purple-400'],
            ].map(([key, label, dotCls]) => {
              const active = activeNetworkFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveNetworkFilter(key)}
                  title={`Highlight ${label} connections across the 3D city`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-[#14532D] text-white border-[#14532D] shadow-sm'
                        : 'bg-white text-[#050507] border-white shadow-[0_0_16px_rgba(255,255,255,0.35)]'
                      : isLight
                        ? 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
                        : 'bg-white/10 text-zinc-100 border-white/20 hover:bg-white/20'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${dotCls} ring-1 ring-black/20`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px]">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />Working</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" />Degraded</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" />Offline</span>
          </div>
        </div>
      )}
    </div>
  );
});

function sampleElevGrid(
  grid: number[][],
  bbox: [number, number, number, number],
  lon: number,
  lat: number,
  fallback: number,
): number {
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  if (rows === 0 || cols === 0) return fallback;
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const nx = Math.min(1, Math.max(0, (lon - minLon) / Math.max(1e-5, maxLon - minLon))) * Math.max(1, cols - 1);
  const ny = Math.min(1, Math.max(0, (maxLat - lat) / Math.max(1e-5, maxLat - minLat))) * Math.max(1, rows - 1);
  const r0 = Math.min(rows - 1, Math.max(0, Math.floor(ny)));
  const c0 = Math.min(cols - 1, Math.max(0, Math.floor(nx)));
  const r1 = Math.min(rows - 1, r0 + 1);
  const c1 = Math.min(cols - 1, c0 + 1);
  const dr = ny - r0;
  const dc = nx - c0;
  const e00 = grid[r0]?.[c0] ?? fallback;
  const e01 = grid[r0]?.[c1] ?? e00;
  const e10 = grid[r1]?.[c0] ?? e00;
  const e11 = grid[r1]?.[c1] ?? e00;
  return e00 * (1 - dr) * (1 - dc) + e01 * (1 - dr) * dc + e10 * dr * (1 - dc) + e11 * dr * dc;
}
