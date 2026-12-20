import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  CheckCircle2,
  Crosshair,
  Download,
  FileSpreadsheet,
  Film,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Maximize2,
  Minimize2,
  Package,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Waves,
  CloudRain,
  X,
} from 'lucide-react';
import { BreakingNewsModal, FloodOriginMode } from '../components/BreakingNewsModal';
import { CityTwin3DHandle, CityTwin3DViewport, ClickedBuildingInfo, ColorFilterMode } from '../components/CityTwin3DViewport';
import { SquashToggle } from '../components/SquashToggle';
import { UnderlineTabs } from '../components/motion';
import { CyberLoadingOverlay } from '../components/CyberHudPrimitives';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { MailDispatchModal } from '../components/MailDispatchModal';
import { API_ORIGIN, api, extractApiError } from '../lib/api';
import { plainCityShortName, plainOfflineCount, plainReason, plainSectorName, plainStatusLabel } from '../lib/plainLabels';
import { soundEngine } from '../lib/soundEngine';
import {
  CaptureZoomTarget,
  registerLiveCaptureHandler,
  runAutoDisasterCaptureSequence,
  waitAnimationFrames,
} from '../lib/liveCaptureBridge';
import { useStudioStore } from '../stores/studioStore';

export function Twin3DStudioPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const vpRef = useRef<CityTwin3DHandle | null>(null);
  const {
    cities,
    activeCityId,
    setActiveCityId,
    twin,
    simulation,
    aiPrediction,
    optimization,
    scenario,
    selectedNodeId,
    setSelectedNodeId,
    activeStepFilter,
    setActiveStepFilter,
    activeSequenceState,
    setActiveSequenceState,
    twinViewMode,
    setTwinViewMode,
    setLastScreenshotB64,
    exportPdfReport,
    loadingPdf,
    runAIPrediction,
    runOptimization,
    runSimulation,
    setScenario,
    loadingTwin,
    loadingAI,
    loadingOptimization,
    loadingSimulation,
    theme,
    expertMode,
    blenderCaps,
    blenderRender,
    renderingBlender,
    runBlenderRender,
    uploadedSummary,
    uploadingStructure,
    extractingRegion,
    bhubaneswarZones,
    fetchBhubaneswarZones,
    uploadStructureAndBuild,
    extractRegionAndBuild,
  } = useStudioStore();

  const isLight = theme === 'light';
  const [studioTab, setStudioTab] = useState<'interactive' | 'video' | 'blender' | 'showcase' | 'upload'>('interactive');
  const [showTerrain, setShowTerrain] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showWaterways, setShowWaterways] = useState(true);
  const [showPopHeatmap, setShowPopHeatmap] = useState(false);
  const [showArcs, setShowArcs] = useState(true);
  const [showFloodPlane, setShowFloodPlane] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [snapMsg, setSnapMsg] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; label: string } | null>(null);
  const [exportingUe5, setExportingUe5] = useState(false);
  const [showMailModal, setShowMailModal] = useState(false);
  const [uploadRecipientEmail, setUploadRecipientEmail] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState('saheed_nagar');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [recordingLiveVideo, setRecordingLiveVideo] = useState(false);
  const [liveVideoUrl, setLiveVideoUrl] = useState<string | null>(null);
  const [liveVideoCityId, setLiveVideoCityId] = useState<string | null>(null);
  const [liveVideoProgress, setLiveVideoProgress] = useState(0);
  const [liveStills, setLiveStills] = useState<{ cityId: string; view_key: string; label: string; caption: string; b64: string }[]>([]);
  const [capturingLiveStills, setCapturingLiveStills] = useState(false);
  const [livePosterB64, setLivePosterB64] = useState<string | null>(null);
  const [customBboxText, setCustomBboxText] = useState('85.834,20.278,85.858,20.302');
  const [useCustomBbox, setUseCustomBbox] = useState(false);
  const [colorFilter, setColorFilter] = useState<ColorFilterMode>('satellite');
  const [activeNetworkFilter, setActiveNetworkFilter] = useState<string>('ALL');
  const [floodOrigin, setFloodOrigin] = useState<FloodOriginMode>('rain_thunder');
  const [cameraPreset, setCameraPreset] = useState<'iso' | 'top' | 'lowland' | 'horizon'>('iso');
  const [resolvedOriginLabel, setResolvedOriginLabel] = useState('Heavy Rain & Thunder');
  const [continuousProgress, setContinuousProgress] = useState<number>(0);
  const [liveFloodRunning, setLiveFloodRunning] = useState(false);
  const [showBreakingNews, setShowBreakingNews] = useState(false);
  const [droneActive, setDroneActive] = useState(false);
  const studioFsRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [selectedBuilding, setSelectedBuilding] = useState<ClickedBuildingInfo | null>(null);
  const [stillRecaptureCount, setStillRecaptureCount] = useState(0);

  useEffect(() => {
    if (selectedNodeId) setSelectedBuilding(null);
  }, [selectedNodeId]);

  useEffect(() => {
    if (uploadedSummary?.provenance_summary?.uploaded_at) {
      setStudioTab('interactive');
      setShowFloodPlane(false);
      setShowRain(false);
      setContinuousProgress(0);
      setActiveStepFilter(-1);
    }
  }, [uploadedSummary?.provenance_summary?.uploaded_at]);

  useEffect(() => {
    document.body.classList.toggle('sarathi-studio-fullscreen', isFullscreen);
    return () => {
      document.body.classList.remove('sarathi-studio-fullscreen');
    };
  }, [isFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleFullscreen = () => {
    if (isFullscreen) {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      setIsFullscreen(false);
    } else {
      setIsFullscreen(true);
      setDockOpen(true);
      const el = document.documentElement;
      if (el && typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => undefined);
      }
    }
  };
  const [showHelicopters, setShowHelicopters] = useState(false);
  const [showRain, setShowRain] = useState(false);

  const hasCoastalSea = Boolean((twin as any)?.has_coastal_sea || (twin?.scene_3d as any)?.has_coastal_sea || twin?.city_slug === 'puri_coastal_plain');

  useEffect(() => {
    if (!liveFloodRunning) return;
    const id = window.setInterval(() => {
      setContinuousProgress((prev) => {
        // Slow realistic emergence (~52 seconds full surge) so user watches water gradually arrive & rise
        const next = Math.min(1, prev + 0.0042);
        const mappedStep = next < 0.04 ? -1 : next < 0.28 ? 0 : next < 0.58 ? 1 : next < 0.84 ? 2 : 'all';
        setActiveStepFilter(mappedStep);
        if (next >= 1) {
          setLiveFloodRunning(false);
          setPlaying(false);
          setShowHelicopters(true);
        }
        return next;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [liveFloodRunning, setActiveStepFilter]);

  useEffect(() => {
    setContinuousProgress(0);
    setLiveFloodRunning(false);
    setShowRain(false);
    setShowHelicopters(false);
    setDroneActive(false);
    setFloodOrigin(hasCoastalSea ? 'coastal_tsunami' : 'rain_thunder');
  }, [twin?.city_slug, hasCoastalSea]);

  // Auto-save current active city 3D screenshot when leaving Studio so PDF exports match this exact city view
  useEffect(() => {
    return () => {
      const snap = vpRef.current?.capturePng();
      if (snap) setLastScreenshotB64(snap);
    };
  }, [setLastScreenshotB64, twin?.city_slug]);

  const maxStep = simulation?.summary?.max_cascade_depth || 4;

  useEffect(() => {
    if (bhubaneswarZones.length === 0) {
      fetchBhubaneswarZones().then((zones) => {
        if (zones?.[0]?.bbox) {
          setSelectedZoneId(zones[0].zone_id);
          setCustomBboxText(zones[0].bbox.join(','));
        }
      });
    }
  }, [bhubaneswarZones.length, fetchBhubaneswarZones]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (activeStepFilter === -1) {
        setActiveStepFilter(0);
        setActiveSequenceState(3);
      } else if (activeStepFilter === 'all' || activeStepFilter === 'recovery') {
        setActiveStepFilter(0);
        setActiveSequenceState(3);
      } else if (typeof activeStepFilter === 'number' && activeStepFilter >= maxStep) {
        setActiveStepFilter('all');
        setActiveSequenceState(5);
        setPlaying(false);
      } else if (typeof activeStepFilter === 'number') {
        const nextStep = activeStepFilter + 1;
        setActiveStepFilter(nextStep);
        setActiveSequenceState(nextStep <= 1 ? 4 : 5);
      } else {
        setActiveStepFilter(0);
        setActiveSequenceState(3);
      }
    }, 1250);
    return () => window.clearInterval(timer);
  }, [playing, activeStepFilter, maxStep, setActiveStepFilter, setActiveSequenceState]);

  if (loadingTwin || !twin) {
    return (
      <CyberLoadingOverlay
        fullHeight
        title="Building 3D City Studio"
        subtitle="Placing exact Google Maps footprints onto Copernicus elevation terrain with roads, rivers, and utility links..."
        stages={['Terrain Surface', 'Exact Map Footprints', 'Roads & Rivers', 'Power & Water Links']}
        estimatedSeconds={8}
      />
    );
  }

  const selectedNode = twin.nodes.find((n) => n.node_id === selectedNodeId) || null;
  const activeSim =
    twinViewMode === 'after_opt' && optimization?.optimized_simulation
      ? optimization.optimized_simulation
      : simulation;
  const selectedState = selectedNode && activeSim ? activeSim.node_states[selectedNode.node_id] : null;
  const selectedAi = selectedNode && aiPrediction
    ? aiPrediction.node_predictions?.find((p: any) => p.node_id === selectedNode.node_id)
    : null;
  const isManualFault = selectedNode ? scenario.explicit_failed_nodes.includes(selectedNode.node_id) : false;
  const isNodeOffline = selectedState
    ? selectedState.status === 'FAILED' || selectedState.status === 'DEGRADED' || isManualFault
    : isManualFault;

  const busyOverlayLabel = loadingAI
    ? 'Highlighting outage risk on 3D buildings...'
    : loadingOptimization
      ? 'Activating protective walls and backup power...'
      : loadingSimulation
        ? 'Checking which connected facilities are affected...'
        : null;

  const pickFloodOriginLabel = (mode: FloodOriginMode) => {
    if (mode === 'coastal_tsunami') return 'Sea Tsunami Wave from the East Beach';
    if (mode === 'cyclone') return 'Cyclone Winds Felling Trees & Blocking Roads';
    if (mode === 'earthquake') return 'Earthquake Shaking & Collapsing Buildings';
    if (mode === 'north_surge') return 'Flood Wave Sweeping Across the City';
    return 'Heavy Rain & Thunderstorm Over the City';
  };

  const applyHazardForOrigin = async (chosen: FloodOriginMode) => {
    const basePreset = useStudioStore.getState().presets?.[0] || scenario;
    if (chosen === 'cyclone') {
      const cySc = {
        ...basePreset,
        city_id: activeCityId,
        scenario_id: `${activeCityId}_cyclone_fani`,
        name: 'Severe Cyclone & Treefall',
        hazard_type: 'cyclone' as const,
        flood_water_level_m: 0,
        flood_depth_surge_m: 0.65,
        wind_gust_kmh: 146,
        rainfall_mm_24h: 185,
        explicit_failed_nodes: [],
      };
      setScenario(cySc);
      await runSimulation(cySc);
    } else if (chosen === 'earthquake') {
      const eqSc = {
        ...basePreset,
        city_id: activeCityId,
        scenario_id: `${activeCityId}_earthquake_main`,
        name: 'Major Urban Earthquake',
        hazard_type: 'earthquake' as const,
        flood_water_level_m: 0,
        flood_depth_surge_m: 0,
        wind_gust_kmh: 25,
        rainfall_mm_24h: 0,
        explicit_failed_nodes: [],
      };
      setScenario(eqSc);
      await runSimulation(eqSc);
    } else if (chosen === 'coastal_tsunami') {
      const tsSc = {
        ...basePreset,
        city_id: activeCityId,
        scenario_id: `${activeCityId}_coastal_tsunami`,
        name: 'Coastal Tsunami Surge Wave',
        hazard_type: 'coastal_tsunami' as const,
        flood_water_level_m: 28.0,
        flood_depth_surge_m: 3.2,
        wind_gust_kmh: 75,
        rainfall_mm_24h: 65,
        explicit_failed_nodes: [],
      };
      setScenario(tsSc);
      await runSimulation(tsSc);
    } else if (scenario.hazard_type === 'cyclone' || scenario.hazard_type === 'earthquake' || scenario.hazard_type === 'coastal_tsunami') {
      setScenario(basePreset);
      await runSimulation(basePreset);
    } else if (!simulation) {
      await runSimulation(scenario);
    }
  };

  const launchDisasterBroadcast = async (requestedOrigin?: FloodOriginMode) => {
    let chosen: FloodOriginMode = requestedOrigin ?? floodOrigin;
    if (chosen === 'random') {
      const pool: FloodOriginMode[] = hasCoastalSea
        ? ['rain_thunder', 'cyclone', 'earthquake', 'coastal_tsunami', 'north_surge']
        : ['rain_thunder', 'cyclone', 'earthquake', 'north_surge'];
      chosen = pool[Math.floor(Math.random() * pool.length)];
    }
    setFloodOrigin(chosen);
    setResolvedOriginLabel(pickFloodOriginLabel(chosen));
    setShowRain(chosen === 'rain_thunder' || chosen === 'cyclone');
    setShowHelicopters(true);
    setDroneActive(true);
    setTwinViewMode('cascade');
    setShowFloodPlane(chosen !== 'earthquake');
    setActiveSequenceState(0);
    setContinuousProgress(0.05);
    setActiveStepFilter(0);
    setLiveFloodRunning(true);
    setPlaying(true);
    await applyHazardForOrigin(chosen);
    setShowBreakingNews(true);
  };

  const remoteHandlersRef = useRef({
    launchDisasterBroadcast,
    toggleFullscreen,
    setIsFullscreen,
    setDockOpen,
    setShowBreakingNews,
    setShowBuildings,
    setShowRoads,
    setShowFloodPlane,
    setShowRain,
    setShowArcs,
    setDroneActive,
    setShowHelicopters,
    setSelectedNodeId,
    setSelectedBuilding,
    setActiveStepFilter,
    setTwinViewMode,
    setLiveFloodRunning,
    setPlaying,
    setContinuousProgress,
    setCameraPreset,
    runOptimization,
    optimization,
  });
  remoteHandlersRef.current = {
    launchDisasterBroadcast,
    toggleFullscreen,
    setIsFullscreen,
    setDockOpen,
    setShowBreakingNews,
    setShowBuildings,
    setShowRoads,
    setShowFloodPlane,
    setShowRain,
    setShowArcs,
    setDroneActive,
    setShowHelicopters,
    setSelectedNodeId,
    setSelectedBuilding,
    setActiveStepFilter,
    setTwinViewMode,
    setLiveFloodRunning,
    setPlaying,
    setContinuousProgress,
    setCameraPreset,
    runOptimization,
    optimization,
  };

  useEffect(() => {
    const camMap: Record<string, string> = { iso: 'ANGLE', top: 'TOP', lowland: 'LOWLAND', horizon: 'HORIZON' };
    const vmMap: Record<string, string> = { cascade: 'damage', ai_risk: 'ai', after_opt: 'protected', recovery: 'recovery' };
    const snap = {
      camera_preset: camMap[cameraPreset] || 'ANGLE',
      view_mode: vmMap[twinViewMode] || 'damage',
      drone_active: droneActive,
      helicopters_active: showHelicopters,
      show_breaking_news: showBreakingNews,
      layers: {
        buildings: showBuildings,
        roads: showRoads,
        flood: showFloodPlane,
        rain: showRain,
        links: showArcs,
      },
    };
    (window as any).__sarathiStudioLive = snap;
    window.dispatchEvent(new CustomEvent('sarathi-studio-sync', { detail: snap }));
  }, [
    cameraPreset,
    twinViewMode,
    droneActive,
    showHelicopters,
    showBreakingNews,
    showBuildings,
    showRoads,
    showFloodPlane,
    showRain,
    showArcs,
  ]);

  useEffect(() => {
    const applyRemoteCmd = (detail: Record<string, any>) => {
      if (!detail || !detail.action) return;
      const h = remoteHandlersRef.current;
      const act = String(detail.action);
      if (act === 'focus_node' && detail.node_id) {
        const nid = String(detail.node_id);
        h.setSelectedBuilding(null);
        h.setSelectedNodeId(nid);
        h.setDroneActive(false);
        if (detail.dry_collapse) {
          h.setShowFloodPlane(false);
          h.setShowRain(false);
          h.setLiveFloodRunning(false);
          h.setPlaying(false);
          h.setContinuousProgress(0);
          h.setTwinViewMode('cascade');
          h.setActiveStepFilter('all');
        }
        vpRef.current?.focusNode(nid);
        window.setTimeout(() => {
          vpRef.current?.focusNode(nid);
        }, 380);
      } else if (act === 'trigger_disaster') {
        const hz = String(detail.hazard_type || 'flood');
        const origin: FloodOriginMode =
          hz === 'coastal_tsunami'
            ? 'coastal_tsunami'
            : hz === 'cyclone'
              ? 'cyclone'
              : hz === 'earthquake'
                ? 'earthquake'
                : hz === 'grid_failure'
                  ? 'north_surge'
                  : 'rain_thunder';
        void h.launchDisasterBroadcast(origin);
      } else if (act === 'dry_reset') {
        h.setShowBreakingNews(false);
        h.setLiveFloodRunning(false);
        h.setPlaying(false);
        h.setContinuousProgress(0);
        h.setShowRain(false);
        h.setShowFloodPlane(false);
        h.setShowHelicopters(false);
        h.setDroneActive(false);
        h.setActiveStepFilter(-1);
        useStudioStore.getState().resetScenarioToPreset();
      } else if (act === 'set_camera') {
        const p = String(detail.preset || 'ANGLE').toUpperCase();
        const mapped: 'iso' | 'top' | 'lowland' | 'horizon' =
          p === 'TOP' ? 'top' : p === 'LOWLAND' ? 'lowland' : p === 'HORIZON' ? 'horizon' : 'iso';
        h.setDroneActive(false);
        h.setCameraPreset(mapped);
        vpRef.current?.setPreset(mapped);
      } else if (act === 'nudge_camera') {
        h.setDroneActive(false);
        vpRef.current?.nudgeCamera(detail.nudge || 'zoom_in');
      } else if (act === 'toggle_fullscreen') {
        if (typeof detail.enabled === 'boolean') {
          h.setIsFullscreen(detail.enabled);
          if (detail.enabled) h.setDockOpen(true);
        } else {
          h.toggleFullscreen();
        }
      } else if (act === 'close_breaking_news') {
        h.setShowBreakingNews(false);
        if (detail.fullscreen) {
          h.setIsFullscreen(true);
          h.setDockOpen(true);
        }
      } else if (act === 'toggle_drone') {
        h.setDroneActive((v: boolean) => (typeof detail.enabled === 'boolean' ? detail.enabled : !v));
      } else if (act === 'toggle_helicopters') {
        h.setShowHelicopters((v: boolean) => (typeof detail.enabled === 'boolean' ? detail.enabled : !v));
      } else if (act === 'set_view_mode') {
        const vm = String(detail.mode || 'damage');
        const mapped: 'cascade' | 'ai_risk' | 'after_opt' | 'recovery' =
          vm === 'ai'
            ? 'ai_risk'
            : vm === 'protected'
              ? 'after_opt'
              : vm === 'recovery'
                ? 'recovery'
                : 'cascade';
        if (mapped === 'after_opt' && !h.optimization) {
          void h.runOptimization(160);
        }
        h.setTwinViewMode(mapped);
        if (mapped === 'cascade' && useStudioStore.getState().activeStepFilter === -1) {
          h.setActiveStepFilter('all');
        }
      } else if (act === 'toggle_layer') {
        const layer = String(detail.layer || '');
        if (layer === 'buildings') h.setShowBuildings((v: boolean) => !v);
        else if (layer === 'roads') h.setShowRoads((v: boolean) => !v);
        else if (layer === 'flood') h.setShowFloodPlane((v: boolean) => !v);
        else if (layer === 'rain') h.setShowRain((v: boolean) => !v);
        else if (layer === 'links') h.setShowArcs((v: boolean) => !v);
      }
    };

    try {
      const raw = window.sessionStorage.getItem('sarathi_pending_remote_cmd');
      if (raw) {
        window.sessionStorage.removeItem('sarathi_pending_remote_cmd');
        const parsed = JSON.parse(raw);
        if (parsed && (!parsed.ts || Date.now() - Number(parsed.ts) < 20000)) {
          window.setTimeout(() => applyRemoteCmd(parsed), 240);
        }
      }
    } catch {
      // Ignore storage error
    }

    const onEvt = (e: Event) => {
      const ce = e as CustomEvent<Record<string, any>>;
      applyRemoteCmd(ce.detail || {});
    };
    window.addEventListener('sarathi-remote-cmd', onEvt);
    return () => window.removeEventListener('sarathi-remote-cmd', onEvt);
  }, [twin?.city_slug]);

  const latestStudioRef = useRef({
    activeCityId,
    twin,
    scenario,
    simulation,
    optimization,
    showFloodPlane,
    showRain,
    floodOrigin,
    stillRecaptureCount,
  });
  latestStudioRef.current = {
    activeCityId,
    twin,
    scenario,
    simulation,
    optimization,
    showFloodPlane,
    showRain,
    floodOrigin,
    stillRecaptureCount,
  };

  const buildSourceFocusTargets = (
    curTwin: any,
    curSim: any,
    curOpt: any,
    curOrigin: FloodOriginMode,
    cityLabel: string,
    seed: number,
  ): CaptureZoomTarget[] => {
    if (!curTwin?.nodes?.length) return [];
    const nodes = curTwin.nodes as any[];
    const states = (curSim?.node_states || {}) as Record<string, any>;
    const summary = curSim?.summary || {};
    const edges = (curTwin.edges || []) as any[];
    const azShift = (seed % 8) * 0.92;

    const failedList = nodes.filter((n) => states[n.node_id]?.status === 'FAILED');
    const degradedList = nodes.filter((n) => states[n.node_id]?.status === 'DEGRADED');
    const onlineList = nodes.filter((n) => states[n.node_id]?.status === 'OPERATIONAL');
    const directSource =
      failedList.find((n) => (summary.collapsed_node_ids || []).includes(n.node_id)) ||
      failedList.find((n) => states[n.node_id]?.failure_step === 0) ||
      failedList[0] ||
      nodes[0];
    const cascadeVictim =
      failedList.find((n) => n.node_id !== directSource.node_id && (states[n.node_id]?.failure_step || 0) >= 1) ||
      failedList.find((n) => n.node_id !== directSource.node_id && (n.sector === 'hospital' || n.sector === 'water_treatment')) ||
      failedList[1] ||
      degradedList[0] ||
      nodes[Math.min(1, nodes.length - 1)];
    const corridorSource =
      failedList.find((n) => (summary.blocked_road_node_ids || []).includes(n.node_id)) ||
      degradedList.find((n) => n.node_id !== directSource.node_id && n.node_id !== cascadeVictim.node_id) ||
      failedList.find((n) => n.node_id !== directSource.node_id && n.node_id !== cascadeVictim.node_id) ||
      nodes[Math.min(2, nodes.length - 1)];
    const optTargetId = curOpt?.selected_interventions?.[0]?.target_node_id || directSource.node_id;
    const optTarget = nodes.find((n) => n.node_id === optTargetId) || directSource;
    const optActionTitle = curOpt?.selected_interventions?.[0]?.title || 'Flood Barrier & Backup Power';

    const srcDownCount = edges.filter((e) => e.source === directSource.node_id).length;
    const srcSt = states[directSource.node_id];
    const vicSt = states[cascadeVictim.node_id];
    const corSt = states[corridorSource.node_id];
    const keptWorkingNote =
      onlineList.length > 0
        ? `${onlineList.length} facilities on higher ground or redundant feeds (${onlineList.slice(0, 2).map((x) => x.name).join(', ')}) kept operating normally.`
        : 'All local stations require emergency backup relief.';

    const hazardWord =
      curOrigin === 'earthquake'
        ? 'severe seismic ground shaking & structural failure'
        : curOrigin === 'cyclone'
          ? 'cyclone wind gusts & tree-blocked road corridors'
          : curOrigin === 'coastal_tsunami'
            ? 'coastal tsunami wave inundation'
            : 'rising storm water flooding';

    return [
      {
        title: `${cityLabel} — Main Failed Source: ${directSource.name}`,
        caption: `Zoomed directly on ${directSource.name} (${plainSectorName(directSource.sector)}): hit first by ${hazardWord} (${plainReason(srcSt?.causal_reason)}). Losing this hub affects ${srcDownCount} downstream connections and ${Number(directSource.population_served || 0).toLocaleString()} residents.`,
        lon: directSource.lon,
        lat: directSource.lat,
        elevM: directSource.elevation_m,
        dist: 34,
        azimuth: 0.55 + azShift,
        viewMode: 'cascade',
      },
      {
        title: `${cityLabel} — Domino Outage: ${cascadeVictim.name}`,
        caption: `Zoomed on ${cascadeVictim.name} (${plainSectorName(cascadeVictim.sector)}): ${vicSt?.status === 'FAILED' ? `went offline at Step ${vicSt?.failure_step ?? 1}` : 'running weakened on backup'} — ${plainReason(vicSt?.causal_reason)}. ${keptWorkingNote}`,
        lon: cascadeVictim.lon,
        lat: cascadeVictim.lat,
        elevM: cascadeVictim.elevation_m,
        dist: 36,
        azimuth: 1.95 + azShift,
        viewMode: 'cascade',
      },
      {
        title: `${cityLabel} — Corridor & Critical Site: ${corridorSource.name}`,
        caption: `Close-up of ${corridorSource.name} (${plainSectorName(corridorSource.sector)}): ${corSt?.status === 'FAILED' ? 'Offline' : corSt?.status === 'DEGRADED' ? 'On Emergency Backup' : 'Working Normally'} (${plainReason(corSt?.causal_reason)}). ${summary.collapsed_nodes_count > 0 ? `${summary.collapsed_nodes_count} buildings suffered collapse.` : summary.blocked_road_node_ids?.length > 0 ? `${summary.blocked_road_node_ids.length} road corridors blocked by wind/debris.` : `Peak water exposure verified on site.`}`,
        lon: corridorSource.lon,
        lat: corridorSource.lat,
        elevM: corridorSource.elevation_m,
        dist: 40,
        azimuth: 3.35 + azShift,
        viewMode: 'cascade',
      },
      {
        title: `${cityLabel} — Full Affected vs Operational Zone View`,
        caption: `Wide directional overview showing ${failedList.length} of ${nodes.length} facilities offline and ${(summary.estimated_people_affected || 0).toLocaleString()} impacted residents vs operational districts on safer elevation.`,
        preset: seed % 2 === 0 ? 'iso' : 'horizon',
        viewMode: 'cascade',
      },
      {
        title: `${cityLabel} — Protected Hub: ${optTarget.name}`,
        caption: `With Protection Applied (${optActionTitle}): green emergency shield & backup supply keep ${optTarget.name} running, saving +${Number(curOpt?.improvement?.people_saved || 0).toLocaleString()} citizens and +${curOpt?.improvement?.nodes_saved || 0} essential hubs.`,
        lon: optTarget.lon,
        lat: optTarget.lat,
        elevM: optTarget.elevation_m,
        dist: 36,
        azimuth: 4.85 + azShift,
        viewMode: 'after_opt',
      },
    ];
  };

  useEffect(() => {
    setLiveVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setLiveVideoCityId(null);
    setLivePosterB64(null);
    setLiveStills([]);
  }, [activeCityId, scenario.scenario_id]);

  useEffect(() => {
    const captureForPdf = async () => {
      const cur = latestStudioRef.current;
      const isQuake = cur.floodOrigin === 'earthquake';
      const cityLabel = plainCityShortName(cur.activeCityId, cur.twin?.city_name);
      const zoomTargets = buildSourceFocusTargets(
        cur.twin,
        cur.simulation,
        cur.optimization,
        cur.floodOrigin,
        cityLabel,
        cur.stillRecaptureCount,
      );
      return runAutoDisasterCaptureSequence({
        getViewport: () => vpRef.current,
        setDisasterActive: (active) => {
          setShowFloodPlane(active && !isQuake);
          setShowRain(active && !isQuake);
          setContinuousProgress(active ? 0.86 : 0);
          setLiveFloodRunning(active);
          setActiveStepFilter(active ? 'all' : -1);
          setActiveSequenceState(active ? 5 : 1);
        },
        setViewMode: (m) => setTwinViewMode(m),
        resetToDry: () => {
          setShowFloodPlane(false);
          setShowRain(false);
          setContinuousProgress(0);
          setLiveFloodRunning(false);
          setDroneActive(false);
          setPlaying(false);
          setActiveStepFilter(-1);
          setActiveSequenceState(1);
          setTwinViewMode('cascade');
        },
        cityName: cityLabel,
        scenarioName: cur.scenario.name,
        zoomTargets,
      });
    };

    registerLiveCaptureHandler(captureForPdf, true);
    return () => {
      registerLiveCaptureHandler(null, true);
    };
  }, []);

  const captureLiveStillsFromModel = async () => {
    const cur = latestStudioRef.current;
    if (!cur.twin || capturingLiveStills) return;
    const targetCityId = cur.activeCityId;
    const isQuake = cur.floodOrigin === 'earthquake';
    const wasWet = cur.showFloodPlane || cur.showRain;
    const cityLabel = plainCityShortName(targetCityId, cur.twin.city_name);
    const nextSeed = cur.stillRecaptureCount + 1;
    setStillRecaptureCount(nextSeed);
    setCapturingLiveStills(true);
    try {
      const simObj = simulation || (await runSimulation(cur.scenario));
      const optObj = optimization || (await runOptimization(160));
      setTwinViewMode('cascade');
      setShowFloodPlane(!isQuake);
      setShowRain(!isQuake);
      setContinuousProgress(0.86);
      setActiveStepFilter('all');
      setActiveSequenceState(5);
      await waitAnimationFrames(16);

      const vp = vpRef.current;
      if (!vp) return;
      const targets = buildSourceFocusTargets(cur.twin, simObj, optObj, cur.floodOrigin, cityLabel, nextSeed);
      const captured: { cityId: string; view_key: string; label: string; caption: string; b64: string }[] = [];
      for (let ti = 0; ti < targets.length; ti++) {
        const tgt = targets[ti];
        if (tgt.viewMode) setTwinViewMode(tgt.viewMode);
        if (typeof tgt.lon === 'number' && typeof tgt.lat === 'number') {
          vp.focusWorldPoint(tgt.lon, tgt.lat, tgt.elevM ?? 18, tgt.dist ?? 38, tgt.azimuth ?? 0.65, true);
        } else {
          vp.setPreset(tgt.preset || 'iso');
        }
        await waitAnimationFrames(10);
        const png = vp.capturePng();
        if (png) {
          captured.push({
            cityId: targetCityId,
            view_key: `src_zoom_${ti + 1}_${nextSeed}`,
            label: tgt.title,
            caption: tgt.caption,
            b64: png,
          });
        }
      }
      if (captured.length > 0) {
        setLiveStills(captured);
        setLastScreenshotB64(captured[0].b64);
      }
    } finally {
      setTwinViewMode('cascade');
      vpRef.current?.resetCamera();
      if (!wasWet) {
        setShowFloodPlane(false);
        setShowRain(false);
        setContinuousProgress(0);
        setActiveStepFilter(-1);
        setActiveSequenceState(1);
      }
      setCapturingLiveStills(false);
    }
  };

  const recordLiveCityVideo = async (stayInVideoTab = true) => {
    const cur = latestStudioRef.current;
    const targetCityId = cur.activeCityId;
    const isQuake = cur.floodOrigin === 'earthquake';
    const wasWet = cur.showFloodPlane || cur.showRain;
    const canvas = vpRef.current?.getCanvas();
    if (!canvas || typeof MediaRecorder === 'undefined') return;
    if (!stayInVideoTab) setStudioTab('interactive');
    setRecordingLiveVideo(true);
    setLiveVideoProgress(8);
    setTwinViewMode('cascade');
    setDroneActive(true);
    setShowFloodPlane(!isQuake);
    setShowRain(!isQuake);
    setContinuousProgress(0.08);
    setLiveFloodRunning(true);
    setPlaying(true);
    await waitAnimationFrames(6);
    const snap = vpRef.current?.capturePng();
    if (snap) setLivePosterB64(snap);
    let progressTimer: number | undefined;
    try {
      const stream = canvas.captureStream(24);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_500_000 });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        if (progressTimer) window.clearInterval(progressTimer);
        const blob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(blob);
        setLiveVideoUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setLiveVideoCityId(targetCityId);
        setLiveVideoProgress(100);
        setRecordingLiveVideo(false);
        setDroneActive(false);
        setLiveFloodRunning(false);
        setPlaying(false);
        if (!wasWet) {
          setShowFloodPlane(false);
          setShowRain(false);
          setContinuousProgress(0);
          setActiveStepFilter(-1);
          setActiveSequenceState(1);
        }
        if (stayInVideoTab) setStudioTab('video');
      };
      rec.start();
      const startedAt = Date.now();
      const durationMs = 5500;
      progressTimer = window.setInterval(() => {
        const pct = Math.min(96, Math.round(((Date.now() - startedAt) / durationMs) * 100));
        setLiveVideoProgress(pct);
        const p = vpRef.current?.capturePng();
        if (p) setLivePosterB64(p);
      }, 650);
      window.setTimeout(() => {
        if (rec.state === 'recording') rec.stop();
      }, durationMs);
    } catch {
      if (progressTimer) window.clearInterval(progressTimer);
      setRecordingLiveVideo(false);
    }
  };

  useEffect(() => {
    if (!twin) return;
    if (studioTab === 'video' && !recordingLiveVideo && liveVideoCityId !== activeCityId) {
      void recordLiveCityVideo(true);
    } else if (
      studioTab === 'blender' &&
      !capturingLiveStills &&
      !liveStills.some((s) => s.cityId === activeCityId)
    ) {
      void captureLiveStillsFromModel();
    }
  }, [studioTab, activeCityId, twin?.city_slug]);

  const handleCapture = () => {
    const png = vpRef.current?.capturePng();
    if (png) {
      setLastScreenshotB64(png);
      setSnapMsg('Saved 3D city screenshot for your downloadable report.');
      window.setTimeout(() => setSnapMsg(null), 3200);
    }
  };

  const handleUe5Download = async () => {
    setExportingUe5(true);
    try {
      const res = await api.post('/twin/ue5/export', scenario, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CASCADETWIN_UE5_${twin.city_slug}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setSnapMsg(extractApiError(err, 'Unreal Engine export failed.'));
    } finally {
      setExportingUe5(false);
    }
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    await uploadStructureAndBuild(file, undefined, 'CYCLES', uploadRecipientEmail);
  };

  const handleDemoCampusUpload = async () => {
    const res = await fetch(`${API_ORIGIN}/api/v1/studio/sample-structure-template/boron_coastal_harbor?fmt=geojson`);
    if (!res.ok) return;
    const blob = await res.blob();
    const file = new File([blob], 'boron_coastal_harbor.geojson', { type: 'application/geo+json' });
    await uploadStructureAndBuild(file, 'Boron Harbor City', 'CYCLES', uploadRecipientEmail);
  };

  return (
    <div className="space-y-6">
      {/* Clean Studio Header & Top Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="ct-eyebrow">Krypton 3D Engine &bull; {plainCityShortName(activeCityId, twin.city_name)}</span>
          <h1 className="font-display text-2xl mt-1">
            Krypton <span className={isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}>Studio</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <UnderlineTabs
            active={studioTab}
            onChange={(id) => setStudioTab(id as any)}
            isLight={isLight}
            items={[
              { id: 'interactive', label: 'Interactive 3D', icon: <Box className="w-3.5 h-3.5" /> },
              { id: 'video', label: 'Live City Video', icon: <Film className="w-3.5 h-3.5" /> },
              { id: 'blender', label: 'RTX Stills (5)', icon: <Camera className="w-3.5 h-3.5" /> },
              { id: 'showcase', label: `3D Assets (${twin.nodes.length})`, icon: <Layers className="w-3.5 h-3.5" /> },
            ]}
          />

          <button
            type="button"
            onClick={() => void exportPdfReport()}
            disabled={loadingPdf}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            title="Automatically simulate disaster on current 3D model, capture multi-angle screenshots, generate PDF, and reset to dry"
          >
            {loadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {loadingPdf ? 'Capturing PDF...' : 'Auto Disaster PDF'}
          </button>
          <button
            type="button"
            onClick={handleUe5Download}
            disabled={exportingUe5}
            className="ct-btn-ghost px-4 py-2 text-xs inline-flex items-center gap-2"
            title="Download Unreal Engine 5 DataTables, terrain mesh & Krypton GLBs"
          >
            {exportingUe5 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
            UE5 Pack
          </button>
          <button
            type="button"
            onClick={() => setShowMailModal(true)}
            className="ct-btn-ghost px-4 py-2 text-xs inline-flex items-center gap-2"
            title="Mail 3D model package, PDF brief & device outage CSV (.eml or TLS SMTP)"
          >
            <Mail className="w-3.5 h-3.5" />
            Mail Model
          </button>
        </div>
      </div>

      {snapMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{snapMsg}</span>
          </div>
          <button
            type="button"
            aria-label="Close message"
            onClick={() => setSnapMsg(null)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Real-World Map Inventory Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-85">
        <div className="flex flex-wrap items-center gap-2">
          {twin.scene_3d.territory_km && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/25">
              {twin.scene_3d.territory_km.width_km.toFixed(1)} &times; {twin.scene_3d.territory_km.height_km.toFixed(1)} km Coverage
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium border border-sky-500/25">
            {twin.nodes.length} Monitored Utilities &bull; {twin.scene_3d.counts?.buildings_3d ?? twin.scene_3d.buildings?.length ?? 0} Buildings &bull; {twin.scene_3d.counts?.roads_3d ?? twin.scene_3d.roads?.length ?? 0} Road Corridors
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="ct-btn-primary px-3 py-1 text-xs inline-flex items-center gap-1.5 font-semibold"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Fullscreen Studio
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((d) => !d)}
            className="ct-btn-ghost px-3 py-1 text-xs inline-flex items-center gap-1.5 font-semibold"
          >
            <Layers className="w-3.5 h-3.5" />
            {drawerOpen ? 'Expand 3D Canvas' : 'Open Inspector Panel'}
          </button>
        </div>
      </div>

      {/* TAB 1: BIG FULL-CANVAS 3D STUDIO (KEPT MOUNTED OFFSCREEN FOR LIVE VIDEO/RTX/PDF CAPTURE) */}
      <div
        className={
          studioTab === 'interactive' || isFullscreen
            ? 'block'
            : 'fixed -left-[9999px] top-0 w-[1280px] h-[720px] opacity-0 pointer-events-none overflow-hidden'
        }
      >
        <div className="relative flex flex-col lg:flex-row gap-4 transition-all duration-300">
          <div className={`ct-studio-shell space-y-2.5 transition-all duration-300 ${drawerOpen ? 'flex-1 min-w-0' : 'w-full'}`}>
            {/* Overlay Mode & Capture Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-black/10 dark:border-white/10">
              <div className={`inline-flex flex-wrap gap-1.5 rounded-full p-1 border ${isLight ? 'bg-[#F8FAF9] border-slate-200' : 'bg-[#050507] border-[#2E2E38]'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setTwinViewMode('cascade');
                    setActiveSequenceState(activeStepFilter === -1 ? 1 : 5);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                    twinViewMode === 'cascade' ? 'bg-rose-600 text-white shadow' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  Damage Spread
                </button>
                <button
                  type="button"
                  disabled={loadingAI}
                  onClick={async () => {
                    if (!aiPrediction) await runAIPrediction('calibrated_ensemble');
                    setTwinViewMode('ai_risk');
                    setActiveSequenceState(5);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                    twinViewMode === 'ai_risk' ? 'bg-amber-600 text-white shadow' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {loadingAI && <Loader2 className="w-3 h-3 animate-spin" />}
                  AI Warning
                </button>
                <button
                  type="button"
                  disabled={loadingOptimization}
                  onClick={async () => {
                    if (!optimization) await runOptimization(160);
                    setTwinViewMode('after_opt');
                    setActiveSequenceState(7);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                    twinViewMode === 'after_opt' ? 'bg-emerald-600 text-white shadow' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {loadingOptimization && <Loader2 className="w-3 h-3 animate-spin" />}
                  With Protection Plan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTwinViewMode('recovery');
                    setActiveStepFilter('recovery');
                    setActiveSequenceState(8);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                    twinViewMode === 'recovery' ? 'bg-cyan-600 text-white shadow' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  Recovery
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 opacity-60" />
                  <select
                    aria-label="Zoom to Building"
                    value={selectedNodeId || ''}
                    onChange={(e) => {
                      const nid = e.target.value || null;
                      setSelectedNodeId(nid);
                      if (nid) vpRef.current?.focusNode(nid);
                    }}
                    className="ct-input px-3 py-1.5 text-xs max-w-[185px]"
                  >
                    <option value="">Jump to asset...</option>
                    {twin.nodes.map((n) => (
                      <option key={n.node_id} value={n.node_id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (liveFloodRunning) {
                      setLiveFloodRunning(false);
                      setPlaying(false);
                    } else if (continuousProgress <= 0.02 || activeStepFilter === -1) {
                      void launchDisasterBroadcast();
                    } else {
                      setLiveFloodRunning(true);
                      setPlaying(true);
                    }
                  }}
                  className="ct-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  {liveFloodRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>
                    {liveFloodRunning
                      ? 'Pause Flood'
                      : continuousProgress <= 0.02 || activeStepFilter === -1
                        ? 'Start Flood / Storm'
                        : 'Resume Flood'}
                  </span>
                </button>

                {continuousProgress > 0.01 && (
                  <>
                    {floodOrigin === 'earthquake' && (
                      <button
                        type="button"
                        onClick={() => vpRef.current?.focusCollapsedBuilding(0)}
                        className="ct-btn-ghost px-2.5 py-1 text-xs inline-flex items-center gap-1 border-amber-500/45 text-amber-600 dark:text-amber-300"
                        title="Fly camera directly to watch a collapsing building sink with dust and broken utility links"
                      >
                        <Crosshair className="w-3 h-3" /> Watch Collapse
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLiveFloodRunning(false);
                        setPlaying(false);
                        setContinuousProgress(0);
                        setShowRain(false);
                        setShowHelicopters(false);
                        setDroneActive(false);
                        setTwinViewMode('cascade');
                        setActiveStepFilter(-1);
                        setActiveSequenceState(0);
                        soundEngine.stopAll();
                      }}
                      className="ct-btn-ghost px-2.5 py-1 text-xs inline-flex items-center gap-1"
                      title="Reset city back to dry normal conditions"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Dry City
                    </button>
                  </>
                )}

                <select
                  aria-label="Disaster Type"
                  value={floodOrigin}
                  onChange={(e) => {
                    const next = e.target.value as FloodOriginMode;
                    setFloodOrigin(next);
                    setResolvedOriginLabel(pickFloodOriginLabel(next));
                    setShowRain(next === 'rain_thunder' || next === 'cyclone');
                    setShowFloodPlane(next !== 'earthquake');
                    setContinuousProgress(0.06);
                    setActiveStepFilter(0);
                    setLiveFloodRunning(true);
                    setPlaying(true);
                    void applyHazardForOrigin(next);
                    soundEngine.triggerDisasterSequence(
                      next === 'cyclone'
                        ? 'cyclone'
                        : next === 'earthquake'
                          ? 'earthquake'
                          : next === 'coastal_tsunami'
                            ? 'coastal_tsunami'
                            : next === 'north_surge'
                              ? 'north_surge'
                              : 'rain_thunder',
                      false,
                    );
                  }}
                  className="ct-input px-2 py-1 text-xs"
                >
                  <option value="rain_thunder">Heavy Rain &amp; Thunder</option>
                  <option value="cyclone">Severe Cyclone (Treefall)</option>
                  <option value="earthquake">Major Earthquake (Collapse)</option>
                  <option value="north_surge">Flood Wave</option>
                  {hasCoastalSea && <option value="coastal_tsunami">Sea Tsunami Wave</option>}
                </select>

                <button type="button" onClick={handleCapture} className="ct-btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  Snap
                </button>
              </div>
            </div>

            {/* Tactile Squash-Toggle Layer Switches */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 py-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold opacity-70">
                <Layers className="w-3.5 h-3.5" /> Layers:
              </span>
              {[
                ['Ground', showTerrain, setShowTerrain, 'emerald'],
                ['Buildings', showBuildings, setShowBuildings, 'amber'],
                ['Roads', showRoads, setShowRoads, 'emerald'],
                ['Rivers', showWaterways, setShowWaterways, 'sky'],
                ['Flood Water', showFloodPlane, setShowFloodPlane, 'sky'],
                ['People Heat', showPopHeatmap, setShowPopHeatmap, 'rose'],
                ['Supply Links', showArcs, setShowArcs, 'amber'],
              ].map(([lbl, val, setter, col]: any) => (
                <SquashToggle
                  key={lbl}
                  checked={val}
                  onChange={(next) => setter(next)}
                  label={lbl}
                  activeColor={col}
                />
              ))}
            </div>

            {/* Clean Live Disaster Timeline Scrubber (No 8-State Clutter) */}
            <div className="ct-surface-sub px-4 py-3 flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2 shrink-0">
                {floodOrigin === 'coastal_tsunami' ? (
                  <Waves className="w-4 h-4 text-sky-400" />
                ) : (
                  <CloudRain className="w-4 h-4 text-sky-400" />
                )}
                <span className="font-semibold">
                  {continuousProgress <= 0.01
                    ? 'City is dry — press Start Flood / Storm'
                    : `Elapsed: ${(continuousProgress * maxStep * scenario.step_hours).toFixed(1)} hrs (${Math.round(continuousProgress * 100)}%)`}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(continuousProgress * 100)}
                aria-label="Flood progression over time"
                onChange={(e) => {
                  const pct = Number(e.target.value) / 100;
                  setLiveFloodRunning(false);
                  setPlaying(false);
                  setActiveSequenceState(0);
                  setContinuousProgress(pct);
                  setShowFloodPlane(pct > 0.01);
                  setShowRain(floodOrigin === 'rain_thunder' && pct > 0.02);
                  setActiveStepFilter(pct < 0.04 ? -1 : pct < 0.3 ? 0 : pct < 0.6 ? 1 : pct < 0.85 ? 2 : 'all');
                }}
                className="flex-1 min-w-[140px] accent-amber-400 cursor-pointer"
              />

              <div className="flex items-center gap-4">
                <SquashToggle
                  checked={droneActive}
                  onChange={(next) => setDroneActive(next)}
                  label="Drone View"
                  activeColor="rose"
                />
                <SquashToggle
                  checked={showHelicopters}
                  onChange={(next) => setShowHelicopters(next)}
                  label="Relief Helicopters"
                  activeColor="amber"
                />
              </div>
            </div>

            {(twinViewMode === 'after_opt') && optimization && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>
                  <b>Before vs Protected:</b>{' '}
                  {(optimization.baseline_comparison?.baseline_failed_nodes ?? optimization.baseline_summary?.failed_nodes_count ?? 0)} offline &rarr;{' '}
                  <b className="text-emerald-500">
                    {(optimization.baseline_comparison?.optimized_failed_nodes ?? optimization.optimized_summary?.failed_nodes_count ?? 0)} offline
                  </b>
                </span>
                <span className="font-semibold text-emerald-500">
                  {(optimization.baseline_comparison?.people_saved ?? optimization.improvement?.people_saved ?? 0).toLocaleString()} people kept safe
                </span>
              </div>
            )}

            {/* Main 3D Viewport (expands true full-screen with Glassmorphism Hovering Dock!) */}
            <div
              ref={studioFsRef}
              className={
                showBreakingNews
                  ? 'fixed inset-0 z-[9990] w-screen h-dvh bg-[#050507]'
                  : isFullscreen
                    ? 'fixed inset-0 z-[9985] w-screen h-dvh bg-[#050507]'
                    : 'relative h-[48vh] min-h-[360px] sm:h-[calc(100vh-235px)] sm:min-h-[540px] rounded-2xl overflow-hidden'
              }
            >
              <CityTwin3DViewport
                ref={vpRef}
                twin={twin}
                simulation={simulation}
                aiPrediction={aiPrediction}
                optimization={optimization}
                viewMode={twinViewMode}
                activeStepFilter={activeStepFilter}
                activeSequenceState={undefined}
                selectedNodeId={selectedNodeId}
                onSelectNode={(nid) => {
                  if (nid) setSelectedBuilding(null);
                  setSelectedNodeId(nid);
                }}
                onSelectBuilding={(bInfo) => setSelectedBuilding(bInfo)}
                floodWaterLevelM={scenario.flood_water_level_m}
                floodSurgeM={scenario.flood_depth_surge_m}
                showTerrain={showTerrain}
                showBuildings={showBuildings}
                showRoads={showRoads}
                showWaterways={showWaterways}
                showPopHeatmap={showPopHeatmap}
                showArcs={showArcs}
                showFloodPlane={showFloodPlane}
                isLight={isLight}
                busyLabel={busyOverlayLabel}
                colorFilter={colorFilter}
                onColorFilterChange={setColorFilter}
                floodOrigin={floodOrigin}
                continuousProgress={continuousProgress}
                showRain={showRain}
                showHelicopters={showHelicopters}
                droneActive={droneActive}
                isFullscreen={isFullscreen}
                hideHudOverlays={showBreakingNews}
                activeNetworkFilter={activeNetworkFilter}
                onNetworkFilterChange={setActiveNetworkFilter}
                onCameraPresetChange={setCameraPreset}
                onTripleTapFullscreen={toggleFullscreen}
              />

              {/* Compact Fullscreen button hovering inside normal viewport */}
              {!isFullscreen && !showBreakingNews && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title="Enter Fullscreen Studio with floating glass controls (or triple-tap the 3D city)"
                  className={`absolute bottom-3 left-3 z-20 px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-xl border shadow-lg transition hover:-translate-y-0.5 ct-hit-slop ${
                    isLight
                      ? 'bg-white/95 text-slate-900 border-slate-300 hover:bg-white'
                      : 'bg-[#09090D]/90 text-white border-white/35 shadow-[0_0_24px_rgba(255,255,255,0.18)] hover:bg-[#14141B]'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Fullscreen</span>
                </button>
              )}

              {/* HIGH-CONTRAST GLASSMORPHISM HOVERING DOCK — Clear legible buttons in Light & Dark Mode */}
              {isFullscreen && !showBreakingNews && (() => {
                const dockShellCls = isLight
                  ? 'bg-white/95 border-slate-300 text-slate-900 shadow-[0_12px_36px_rgba(15,23,42,0.24)]'
                  : 'bg-[#09090D]/92 border-white/35 text-white shadow-[0_12px_40px_rgba(0,0,0,0.88)]';
                const dockSelectCls = isLight
                  ? 'rounded-xl px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 bg-white text-slate-900 outline-none'
                  : 'rounded-xl px-2.5 py-1.5 text-[11px] font-semibold border border-white/30 bg-[#14141C] text-white outline-none';
                const dockGhostCls = isLight
                  ? 'rounded-full px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 inline-flex items-center gap-1 transition'
                  : 'rounded-full px-2.5 py-1.5 text-[11px] font-semibold border border-white/30 bg-white/12 hover:bg-white/22 text-white inline-flex items-center gap-1 transition';
                const dockLblCls = isLight ? 'text-slate-900' : 'text-white';
                return (
                <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[9992] flex flex-col items-center gap-2">
                  {/* Main Top-Row Hovering Glass Bar */}
                  <div
                    className={`pointer-events-auto max-w-6xl w-full rounded-2xl border px-3.5 py-2.5 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs ${dockShellCls}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-display text-xs tracking-wide px-1.5 ${dockLblCls}`}>Krypton Studio</span>
                      <select
                        aria-label="Switch City Map in Fullscreen"
                        value={activeCityId}
                        onChange={(e) => void setActiveCityId(e.target.value)}
                        className={dockSelectCls}
                      >
                        {cities.map((c) => (
                          <option key={c.city_id} value={c.city_id}>
                            {c.name}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Disaster Type in Fullscreen"
                        value={floodOrigin}
                        onChange={(e) => {
                          const next = e.target.value as FloodOriginMode;
                          setFloodOrigin(next);
                          setResolvedOriginLabel(pickFloodOriginLabel(next));
                          setShowRain(next === 'rain_thunder' || next === 'cyclone');
                          setShowFloodPlane(next !== 'earthquake');
                          void applyHazardForOrigin(next);
                        }}
                        className={dockSelectCls}
                      >
                        <option value="rain_thunder">Heavy Rain &amp; Lightning</option>
                        <option value="cyclone">Severe Cyclone (Treefall)</option>
                        <option value="earthquake">Major Earthquake (Collapse)</option>
                        <option value="north_surge">Flood Wave</option>
                        {hasCoastalSea && <option value="coastal_tsunami">Sea Tsunami Wave</option>}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          if (liveFloodRunning) {
                            setLiveFloodRunning(false);
                            setPlaying(false);
                            setShowRain(false);
                          } else {
                            void launchDisasterBroadcast();
                          }
                        }}
                        className="rounded-full px-3.5 py-1.5 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 shadow transition"
                      >
                        {liveFloodRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {liveFloodRunning ? 'Pause Disaster' : 'Start Disaster'}
                      </button>

                      {floodOrigin === 'earthquake' && (
                        <button
                          type="button"
                          onClick={() => vpRef.current?.focusCollapsedBuilding(0)}
                          className={dockGhostCls}
                        >
                          <Crosshair className="w-3 h-3" /> Watch Collapse
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setLiveFloodRunning(false);
                          setPlaying(false);
                          setShowRain(false);
                          setContinuousProgress(0);
                          setActiveStepFilter(-1);
                          setTwinViewMode('cascade');
                          soundEngine.stopAll();
                        }}
                        className={dockGhostCls}
                      >
                        <RotateCcw className="w-3 h-3" /> Dry Reset
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDockOpen((v) => !v)}
                        className={dockGhostCls}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {dockOpen ? 'Hide Controls' : 'More Controls'}
                      </button>
                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1 shadow transition"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                        Exit Fullscreen
                      </button>
                    </div>
                  </div>

                  {/* Expandable Glassmorphism Secondary Controls Panel (Zero invisible labels!) */}
                  {dockOpen && (
                    <div
                      className={`pointer-events-auto max-w-6xl w-full rounded-2xl border px-4 py-3 backdrop-blur-2xl space-y-2.5 text-[11px] ct-popover-in ${dockShellCls}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {(
                            [
                              ['cascade', 'Damage'],
                              ['ai_risk', 'AI Warning'],
                              ['after_opt', 'Protected'],
                              ['recovery', 'Recovery'],
                            ] as const
                          ).map(([vm, lbl]) => (
                            <button
                              key={vm}
                              type="button"
                              onClick={async () => {
                                if (vm === 'ai_risk' && !aiPrediction) await runAIPrediction('calibrated_ensemble');
                                if (vm === 'after_opt' && !optimization) await runOptimization(160);
                                setTwinViewMode(vm);
                                if (vm === 'recovery') setActiveStepFilter('recovery');
                              }}
                              className={`px-3 py-1 rounded-full font-semibold border transition ${
                                twinViewMode === vm
                                  ? isLight
                                    ? 'bg-[#14532D] text-white border-[#14532D]'
                                    : 'bg-white text-[#050507] border-white shadow-[0_0_16px_rgba(255,255,255,0.3)]'
                                  : isLight
                                    ? 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
                                    : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>

                        <div className={`flex flex-wrap items-center gap-3.5 ${dockLblCls}`}>
                          <SquashToggle checked={showBuildings} onChange={setShowBuildings} label="Buildings" activeColor="amber" labelClassName={dockLblCls} />
                          <SquashToggle checked={showRoads} onChange={setShowRoads} label="Roads" activeColor="emerald" labelClassName={dockLblCls} />
                          <SquashToggle checked={showFloodPlane} onChange={setShowFloodPlane} label="Flood" activeColor="sky" labelClassName={dockLblCls} />
                          <SquashToggle checked={showRain} onChange={setShowRain} label="Rain & Lightning" activeColor="sky" labelClassName={dockLblCls} />
                          <SquashToggle checked={showArcs} onChange={setShowArcs} label="Links" activeColor="amber" labelClassName={dockLblCls} />
                          <SquashToggle checked={droneActive} onChange={setDroneActive} label="Drone" activeColor="rose" labelClassName={dockLblCls} />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/15 dark:border-white/20">
                        <div className="flex flex-wrap items-center gap-2">
                          {[
                            ['ALL', 'All Links', 'bg-slate-400'],
                            ['POWER_SUPPLY', 'Power', 'bg-amber-400'],
                            ['WATER_SUPPLY', 'Water', 'bg-sky-400'],
                            ['FUEL_BACKUP', 'Fuel', 'bg-rose-400'],
                            ['DRAINAGE_PROTECTION', 'Drainage', 'bg-teal-400'],
                            ['TRANSPORT_ACCESS', 'Roads', 'bg-orange-400'],
                            ['TELECOM_CONTROL', 'Mobile', 'bg-purple-400'],
                          ].map(([key, label, dotCls]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setActiveNetworkFilter(key)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold transition ${
                                activeNetworkFilter === key
                                  ? isLight
                                    ? 'bg-[#14532D] text-white border-[#14532D]'
                                    : 'bg-white text-[#050507] border-white'
                                  : isLight
                                    ? 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
                                    : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full ${dotCls}`} />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                        <div className={`flex items-center gap-3 text-[10px] font-semibold ${dockLblCls}`}>
                          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />Working</span>
                          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Degraded</span>
                          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />Offline</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
              <span>
                {twin.scene_3d.counts.buildings_3d.toLocaleString()} modeled buildings &bull; {twin.scene_3d.counts.roads_3d.toLocaleString()} connected road segments &bull; Tap to inspect, double-tap to zoom, triple-tap to open Fullscreen
              </span>
              {scenario.explicit_failed_nodes.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const nextSc = { ...scenario, explicit_failed_nodes: [] };
                    setScenario(nextSc);
                    await runSimulation(nextSc);
                  }}
                  className="text-amber-500 font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Outage Test
                </button>
              )}
            </div>
          </div>

          {/* Animated Collapsible Right Context Drawer */}
          <div
            className={`space-y-4 overflow-hidden transition-all duration-300 ease-out shrink-0 ${
              drawerOpen ? 'w-full lg:w-[340px] opacity-100' : 'w-0 lg:w-0 h-0 opacity-0 pointer-events-none hidden'
            }`}
          >
            {/* Quick Krypton Render Trigger */}
            <div className="ct-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs uppercase tracking-wider opacity-80">Krypton 3D RTX</span>
                <Sparkles className={`w-4 h-4 ${isLight ? 'text-[#14532D]' : 'text-[#FFFFFF]'}`} />
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                Generate zoomed raytraced views directly highlighting failing utility hubs, flooded streets, and protective barriers.
              </p>
              <button
                type="button"
                disabled={renderingBlender}
                onClick={async () => {
                  const res = await runBlenderRender('CYCLES', 16, true);
                  if (res) setStudioTab('blender');
                }}
                className="ct-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                {renderingBlender ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {renderingBlender ? 'Rendering in Krypton...' : 'Render Photorealistic Views'}
              </button>
            </div>

            {twinViewMode === 'after_opt' && optimization && (
              <div className="ct-card p-4 border-emerald-500/40 bg-emerald-500/10 space-y-2">
                <div className="font-display text-xs uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                  Protection Profit (Saved)
                </div>
                <div className="text-xs flex justify-between">
                  <span>People Protected</span>
                  <span className="font-mono font-bold text-emerald-500">+{optimization.improvement.people_saved.toLocaleString()}</span>
                </div>
                <div className="text-xs flex justify-between">
                  <span>Assets Kept Online</span>
                  <span className="font-mono font-bold text-emerald-500">+{optimization.improvement.nodes_saved}</span>
                </div>
                <div className="text-xs flex justify-between">
                  <span>Outage Drop</span>
                  <span className="font-mono font-bold text-emerald-500">-{optimization.improvement.disruption_reduction_pct}%</span>
                </div>
              </div>
            )}

            {/* Selected Building / Utility Inspector */}
            <div className="ct-card p-4 space-y-3">
              <div className="font-display text-sm flex items-center justify-between">
                <span>Building &amp; Utility Details</span>
                {(selectedNode || selectedBuilding) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/5 dark:bg-white/10">
                    {selectedNode
                      ? selectedNode.provenance === 'REAL_OSM_ANCHORED'
                        ? 'Real Map Hub'
                        : 'Modeled Hub'
                      : selectedBuilding?.category}
                  </span>
                )}
              </div>

              {selectedBuilding && !selectedNode ? (() => {
                const nearestState = selectedBuilding.nearestNodeId ? activeSim?.node_states?.[selectedBuilding.nearestNodeId] : null;
                const nearestNode = selectedBuilding.nearestNodeId ? twin.nodes.find((n) => n.node_id === selectedBuilding.nearestNodeId) : null;
                const floodedAtSite = showFloodPlane && floodOrigin !== 'earthquake' && scenario.flood_water_level_m > selectedBuilding.groundElevM + 0.3;
                return (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="font-semibold text-sm">{selectedBuilding.name}</div>
                      <div className="text-[11px] opacity-70">{selectedBuilding.category} &bull; {selectedBuilding.floors} floors (~{selectedBuilding.heightM}m tall)</div>
                    </div>

                    <div
                      className={`p-3 rounded-xl border ${
                        floodedAtSite || nearestState?.status === 'FAILED'
                          ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-200'
                          : nearestState?.status === 'DEGRADED'
                            ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                            : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      <div className="font-bold">
                        {floodedAtSite
                          ? 'Flood Water Reached Building Foundation'
                          : nearestState?.status === 'FAILED'
                            ? 'Electricity / Utility Service Lost'
                            : nearestState?.status === 'DEGRADED'
                              ? 'Running on Backup Generator'
                              : 'Power & Water Service Normal'}
                      </div>
                      <div className="text-[11px] mt-1 opacity-90 leading-relaxed">
                        {floodedAtSite
                          ? `Simulated storm surge (${scenario.flood_water_level_m.toFixed(1)}m) exceeds site ground elevation (${selectedBuilding.groundElevM}m).`
                          : nearestNode
                            ? `Supplied via ${nearestNode.name}: ${nearestState?.causal_reason ? plainReason(nearestState.causal_reason) : 'Upstream feeder active.'}`
                            : 'Standalone structural footprint on municipal grid.'}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs border-t border-black/10 dark:border-white/10 pt-2.5">
                      <div className="flex justify-between">
                        <span className="opacity-65">Ground Elevation</span>
                        <span className="font-mono">{selectedBuilding.groundElevM} m</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="opacity-65">Structure Height / Stories</span>
                        <span className="font-mono">{selectedBuilding.heightM} m ({selectedBuilding.floors} fl)</span>
                      </div>
                      {nearestNode && (
                        <div className="flex justify-between gap-2">
                          <span className="opacity-65 shrink-0">Primary Supply Hub</span>
                          <span className="font-semibold truncate text-right">{nearestNode.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          vpRef.current?.focusWorldPoint(selectedBuilding.lon, selectedBuilding.lat, selectedBuilding.groundElevM, 30, 0.72, false)
                        }
                        className="ct-btn-ghost py-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Crosshair className="w-3.5 h-3.5" /> Zoom Here
                      </button>
                      {nearestNode && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBuilding(null);
                            setSelectedNodeId(nearestNode.node_id);
                            vpRef.current?.focusNode(nearestNode.node_id);
                          }}
                          className="ct-btn-primary py-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          Inspect Utility Hub
                        </button>
                      )}
                    </div>
                  </div>
                );
              })() : !selectedNode ? (
                <p className="text-xs opacity-70 py-6 text-center leading-relaxed">
                  Click <b>any building, home, mall, or utility beacon</b> in the 3D view to inspect its status, power/water source, and exposure — or double-tap to zoom right onto it.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="font-semibold text-sm">{selectedNode.name}</div>
                    <div className="text-[11px] opacity-70">{plainSectorName(selectedNode.sector)}</div>
                  </div>

                  {selectedState && (
                    <div
                      className={`p-3 rounded-xl border ${
                        selectedState.status === 'FAILED'
                          ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-200'
                          : selectedState.status === 'DEGRADED'
                            ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                            : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      <div className="font-bold">
                        {selectedState.status === 'FAILED'
                          ? selectedState.failure_step === 0
                            ? 'Offline — Hit Directly'
                            : `Offline — Domino Effect (Step ${selectedState.failure_step})`
                          : plainStatusLabel(selectedState.status)}
                      </div>
                      {selectedState.causal_reason && (
                        <div className="text-[11px] mt-1 opacity-90 leading-relaxed">{plainReason(selectedState.causal_reason)}</div>
                      )}
                    </div>
                  )}

                  {/* Inline Connected Services Impact Preview right inside the building card */}
                  {(() => {
                    const downEdges = twin.edges.filter((e) => e.source === selectedNode.node_id);
                    const upEdges = twin.edges.filter((e) => e.target === selectedNode.node_id);
                    const affectedChildren = downEdges
                      .map((e) => twin.nodes.find((n) => n.node_id === e.target))
                      .filter(Boolean);
                    return (
                      <div className="ct-surface-sub p-3 space-y-1.5 text-[11px]">
                        <div className="font-semibold flex items-center justify-between">
                          <span>Connected Facilities</span>
                          <span className="opacity-70">{upEdges.length} in • {downEdges.length} out</span>
                        </div>
                        {affectedChildren.length > 0 ? (
                          <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                            {affectedChildren.slice(0, 6).map((ch: any) => {
                              const chSt = activeSim?.node_states[ch.node_id]?.status;
                              return (
                                <button
                                  key={ch.node_id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedNodeId(ch.node_id);
                                    vpRef.current?.focusNode(ch.node_id);
                                  }}
                                  className="w-full flex items-center justify-between text-left px-2 py-1 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition"
                                >
                                  <span className="truncate">{ch.name}</span>
                                  <span className={chSt === 'FAILED' ? 'text-rose-500 font-semibold' : chSt === 'DEGRADED' ? 'text-amber-500' : 'text-emerald-500'}>
                                    {chSt === 'FAILED' ? 'Offline' : chSt === 'DEGRADED' ? 'Backup' : 'OK'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="opacity-65">No downstream facilities depend on this one.</div>
                        )}
                      </div>
                    );
                  })()}

                  {selectedAi && (
                    <div className="ct-surface-sub p-3 space-y-1">
                      <div className="font-semibold">
                        AI Outage Likelihood: {(selectedAi.predicted_failure_prob * 100).toFixed(0)}%
                      </div>
                      {expertMode && (
                        <div className="text-[11px] opacity-75">
                          Shannon Entropy: {selectedAi.shannon_entropy} • MC Std: {selectedAi.mc_dropout_std}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs border-t border-black/10 dark:border-white/10 pt-2.5">
                    <div className="flex justify-between">
                      <span className="opacity-65">Households / People Served</span>
                      <span className="font-mono">{selectedNode.population_served.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="opacity-65">Backup Battery / Fuel</span>
                      <span className="font-mono">{selectedNode.backup_power_hours} hours</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="opacity-65">Ground Elevation</span>
                      <span className="font-mono">{selectedNode.elevation_m} m</span>
                    </div>
                    {expertMode && (
                      <>
                        <div className="flex justify-between"><span className="opacity-65">Flood Wall / Wind Tol</span><span className="font-mono">{selectedNode.flood_wall_m}m / {selectedNode.wind_tolerance_kmh}km/h</span></div>
                        <div className="flex justify-between"><span className="opacity-65">Susceptibility / Coords</span><span className="font-mono">{selectedNode.flood_susceptibility} ({selectedNode.lat.toFixed(3)}, {selectedNode.lon.toFixed(3)})</span></div>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={loadingSimulation}
                    onClick={async () => {
                      const nid = selectedNode.node_id;
                      const prevExplicit = scenario.explicit_failed_nodes || [];
                      const prevRestored = scenario.restored_nodes || [];
                      const nextSc = isNodeOffline
                        ? {
                            ...scenario,
                            explicit_failed_nodes: prevExplicit.filter((id) => id !== nid),
                            restored_nodes: Array.from(new Set([...prevRestored, nid])),
                          }
                        : {
                            ...scenario,
                            explicit_failed_nodes: Array.from(new Set([...prevExplicit, nid])),
                            restored_nodes: prevRestored.filter((id) => id !== nid),
                          };
                      setDroneActive(false);
                      setTwinViewMode('cascade');
                      setActiveStepFilter('all');
                      useStudioStore.setState({ activeSequenceState: 5 });
                      setScenario(nextSc);
                      vpRef.current?.focusNode(nid);
                      await runSimulation(nextSc);
                      window.setTimeout(() => {
                        vpRef.current?.focusNode(nid);
                      }, 320);
                    }}
                    className={`w-full py-2 rounded-xl border font-semibold text-xs transition inline-flex items-center justify-center gap-1.5 ${
                      isNodeOffline
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-200 hover:bg-emerald-500/25'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {loadingSimulation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                    {isNodeOffline ? 'Restore This Facility' : 'Check Failure Impact'}
                  </button>
                </div>
              )}
            </div>

            {simulation?.spatial_explanations && simulation.spatial_explanations.length > 0 && (
              <div className="ct-card p-4 space-y-2.5">
                <div className="font-display text-xs uppercase tracking-wider opacity-80">
                  What Is Happening Across the City
                </div>
                <div className="space-y-2">
                  {simulation.spatial_explanations.map((sp) => (
                    <div key={sp.zone_key} className="ct-surface-sub p-2.5 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{sp.zone_title}</span>
                        <span className={sp.failed_assets > 0 ? 'text-rose-500' : 'text-emerald-500'}>
                          {plainOfflineCount(sp.failed_assets, sp.total_assets)}
                        </span>
                      </div>
                      <p className="opacity-85 leading-relaxed">{plainReason(sp.what_happening)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TAB 2A: LIVE CURRENT-MODEL DISASTER VIDEO */}
      {studioTab === 'video' && (() => {
        const activeCityLabel = plainCityShortName(activeCityId, twin.city_name);
        const matchedBlenderAnim =
          blenderRender?.city_id === activeCityId && blenderRender?.animation_url
            ? `${API_ORIGIN}${blenderRender.animation_url}`
            : null;
        const activeVideoSrc =
          liveVideoCityId === activeCityId && liveVideoUrl
            ? liveVideoUrl
            : matchedBlenderAnim;

        return (
          <div className="ct-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg">
                  {activeCityLabel} &mdash; Live Disaster Simulation Video
                </h2>
                <p className="text-xs opacity-75 mt-1 leading-relaxed max-w-3xl">
                  Recorded live directly from the active 3D model ({activeCityLabel}) during storm surge, rising floodwater, drone flythrough, and infrastructure outages.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={recordingLiveVideo}
                  onClick={() => void recordLiveCityVideo(true)}
                  className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {recordingLiveVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                  {recordingLiveVideo ? `Recording ${liveVideoProgress}%...` : `Re-Film ${activeCityLabel}`}
                </button>
                {activeVideoSrc && (
                  <a
                    href={activeVideoSrc}
                    download={`sarathi_live_${twin.city_slug}.webm`}
                    className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Video
                  </a>
                )}
              </div>
            </div>

            {recordingLiveVideo || renderingBlender ? (
              <div className="space-y-3">
                {livePosterB64 && (
                  <div className="relative rounded-2xl overflow-hidden border border-black/15 dark:border-white/25 bg-[#050507]">
                    <img src={livePosterB64} alt={`Live capture frame of ${activeCityLabel}`} className="w-full max-h-[420px] object-contain mx-auto opacity-85" />
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between text-xs text-white">
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                        Filming live disaster sequence on {activeCityLabel}... ({liveVideoProgress}%)
                      </span>
                      <span className="font-mono">{liveVideoProgress}%</span>
                    </div>
                  </div>
                )}
                <CyberLoadingOverlay
                  title={`Filming ${activeCityLabel} Live Disaster`}
                  subtitle={`Streaming storm rain, rising water, and drone orbit directly from the active 3D model (${liveVideoProgress}%)...`}
                  estimatedSeconds={6}
                />
              </div>
            ) : activeVideoSrc ? (
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden border border-black/15 dark:border-[#FFFFFF]/30 bg-[#050507] shadow-2xl">
                  <video
                    key={activeVideoSrc}
                    src={activeVideoSrc}
                    controls
                    autoPlay
                    loop
                    muted
                    playsInline
                    poster={livePosterB64 || undefined}
                    className="w-full max-h-[540px] object-contain mx-auto"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-75">
                  <span>
                    Source:{' '}
                    <b>
                      Live Recorded 3D WebM of {activeCityLabel} ({scenario.name})
                    </b>
                  </span>
                  <span>Live WebM Stream (Active Model)</span>
                </div>
              </div>
            ) : (
              <div className="ct-surface-sub p-8 text-center space-y-3">
                <p className="text-xs opacity-80">
                  Click <b>Re-Film {activeCityLabel}</b> to record a live video directly from the active 3D disaster model.
                </p>
                <button type="button" onClick={() => void recordLiveCityVideo(true)} className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5" /> Record Live {activeCityLabel} Video
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 2B: LIVE CURRENT-MODEL MULTI-ANGLE RTX STILLS */}
      {studioTab === 'blender' && (() => {
        const activeCityLabel = plainCityShortName(activeCityId, twin.city_name);
        const serverRenders =
          blenderRender?.city_id === activeCityId && blenderRender?.renders?.length
            ? blenderRender.renders.map((r: any) => ({ ...r, fullUrl: `${API_ORIGIN}${r.url}` }))
            : [];
        const activeModelStills = liveStills
          .filter((s) => s.cityId === activeCityId)
          .map((s) => ({ ...s, fullUrl: s.b64 }));
        const galleryItems = serverRenders.length > 0 ? serverRenders : activeModelStills;

        return (
          <div className="ct-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg">
                  {activeCityLabel} &mdash; 5 Live Disaster &amp; Protection Stills
                </h2>
                <p className="text-xs opacity-75 mt-1">
                  Captured directly from the active {activeCityLabel} 3D model across aerial, street-bridge, utility map, storm horizon, and protected views, plus optional Cycles raytracing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={capturingLiveStills}
                  onClick={() => void captureLiveStillsFromModel()}
                  className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {capturingLiveStills ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  {capturingLiveStills ? 'Capturing 5 Live Views...' : `Refresh Live ${activeCityLabel} Stills`}
                </button>
                <button
                  type="button"
                  disabled={renderingBlender}
                  onClick={() => runBlenderRender('CYCLES', 16, true, false)}
                  className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {renderingBlender ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {renderingBlender ? 'Rendering RTX Cycles...' : 'Render Live Cycles RTX (16 spp)'}
                </button>
                {blenderRender?.city_id === activeCityId && blenderRender?.glb_download_url && (
                  <a
                    href={`${API_ORIGIN}${blenderRender.glb_download_url}`}
                    download
                    className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <Package className="w-3.5 h-3.5" /> .glb 3D Model
                  </a>
                )}
              </div>
            </div>

            {renderingBlender || capturingLiveStills ? (
              <CyberLoadingOverlay
                title={renderingBlender ? `Raytracing ${activeCityLabel} (Cycles RTX)` : `Capturing 5 Live Views of ${activeCityLabel}`}
                subtitle="Running active storm/flood surge across terrain, buildings, bridges, utility outages, and protection shields..."
                stages={['Active Disaster', 'Street & Bridge View', 'Outage Footprint', 'Protection Shields']}
                estimatedSeconds={renderingBlender ? 35 : 5}
              />
            ) : galleryItems.length > 0 ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs opacity-75">
                  <span>
                    Active Model: <b>{activeCityLabel}</b>
                  </span>
                  <span>
                    Engine:{' '}
                    <b>{serverRenders.length > 0 ? blenderRender?.backend || 'CYCLES RTX' : 'Live WebGL Disaster Capture (Current Model)'}</b>
                  </span>
                  <span>Views: <b>{galleryItems.length}</b></span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {galleryItems.map((r: any) => (
                    <div key={r.view_key} className="ct-surface-sub overflow-hidden group">
                      <div className="relative cursor-pointer" onClick={() => setLightboxImg({ url: r.fullUrl, label: r.label })}>
                        <img src={r.fullUrl} alt={r.label} className="w-full h-64 object-cover group-hover:scale-[1.01] transition-transform duration-300" />
                        <button
                          type="button"
                          aria-label={`Enlarge ${r.label}`}
                          className="absolute top-3 right-3 p-2 rounded-lg bg-black/65 text-white opacity-85 group-hover:opacity-100"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{r.label}</span>
                          <a href={r.fullUrl} download={`${twin.city_slug}_${r.view_key}.png`} className="opacity-75 hover:opacity-100 inline-flex items-center gap-1 shrink-0 ml-2">
                            <Download className="w-3.5 h-3.5" /> PNG
                          </a>
                        </div>
                        {r.caption && <p className="text-[11px] opacity-70">{r.caption}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="ct-surface-sub p-8 text-center space-y-3">
                <p className="text-xs opacity-80">
                  Capture multi-angle disaster and protection views directly from <b>{activeCityLabel}</b>.
                </p>
                <button type="button" onClick={() => void captureLiveStillsFromModel()} className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" /> Capture 5 Stills of {activeCityLabel}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 2C: LIVE CURRENT-MODEL 3D ASSET INVENTORY */}
      {studioTab === 'showcase' && (() => {
        const activeCityLabel = plainCityShortName(activeCityId, twin.city_name);
        const nodeStates = simulation?.node_states || {};
        const optProtected = new Set<string>(optimization?.selected_node_ids || []);
        const grouped = new Map<string, { sector: string; nodes: typeof twin.nodes }>();
        twin.nodes.forEach((n) => {
          const sec = n.sector || 'infrastructure';
          const bucket = grouped.get(sec) || { sector: sec, nodes: [] };
          bucket.nodes.push(n);
          grouped.set(sec, bucket);
        });
        const assetGroups = Array.from(grouped.values()).sort((a, b) => b.nodes.length - a.nodes.length);
        const sceneCounts = twin.scene_3d?.counts;
        const terrainSummary = hasCoastalSea
          ? 'Ocean Beachfront, Coastal Waves, Sand Shoreline & Urban Corridor'
          : twin.city_slug === 'chandaka_mountain_city'
            ? 'Elevated Mountain Ridges, Hillside Roads & Utility Substations'
            : twin.city_slug === 'rourkela_industrial'
              ? 'Planned Industrial Sectors, Cooling Stacks & Power Sub-Grids'
              : 'Continuous Multi-District Urban & Utility Terrain';

        return (
          <div className="ct-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg">
                  {activeCityLabel} &mdash; Live 3D Asset &amp; Facility Inventory ({twin.nodes.length} Active Nodes)
                </h2>
                <p className="text-xs opacity-75 mt-1 leading-relaxed">
                  Every building, bridge, utility substation, water pump, and shelter rendered inside the active {activeCityLabel} 3D model, synchronized with current disaster impact and protection plans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioTab('interactive')}
                className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <Box className="w-3.5 h-3.5" /> Return to 3D Canvas
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="ct-surface-sub p-3.5">
                <div className="text-[10px] uppercase tracking-wider opacity-65 font-bold">Total 3D Buildings</div>
                <div className="font-display text-xl mt-0.5">{sceneCounts?.buildings_3d ?? twin.scene_3d?.buildings?.length ?? 0}</div>
              </div>
              <div className="ct-surface-sub p-3.5">
                <div className="text-[10px] uppercase tracking-wider opacity-65 font-bold">Monitored Utility Hubs</div>
                <div className="font-display text-xl mt-0.5">{twin.nodes.length}</div>
              </div>
              <div className="ct-surface-sub p-3.5">
                <div className="text-[10px] uppercase tracking-wider opacity-65 font-bold">Roads &amp; Waterways</div>
                <div className="font-display text-xl mt-0.5">
                  {sceneCounts?.roads_3d ?? twin.scene_3d?.roads?.length ?? 0} / {sceneCounts?.waterways_3d ?? twin.scene_3d?.waterways?.length ?? 0}
                </div>
              </div>
              <div className="ct-surface-sub p-3.5">
                <div className="text-[10px] uppercase tracking-wider opacity-65 font-bold">Terrain Profile</div>
                <div className="text-xs font-semibold mt-1 leading-snug">{terrainSummary}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {assetGroups.map((grp) => {
                let offline = 0;
                let degraded = 0;
                let protectedCount = 0;
                let popTotal = 0;
                grp.nodes.forEach((n) => {
                  popTotal += n.population_served || 0;
                  if (optProtected.has(n.node_id)) protectedCount += 1;
                  const res = nodeStates[n.node_id];
                  if (res?.status === 'FAILED') offline += 1;
                  else if (res?.status === 'DEGRADED') degraded += 1;
                });
                const leadNode = grp.nodes[0];

                return (
                  <div key={grp.sector} className="ct-surface-sub p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm">{plainSectorName(grp.sector)}</span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          {grp.nodes.length} active
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/12 text-rose-600 dark:text-rose-300">
                          {offline} offline
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300">
                          {degraded} degraded
                        </span>
                        {protectedCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            {protectedCount} shielded
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] opacity-75">
                        Serves ~{popTotal.toLocaleString()} citizens &bull; Elev {leadNode?.elevation_m?.toFixed(0) ?? '--'}m
                      </div>
                      <div className="text-[11px] opacity-65 truncate">
                        Sample: {grp.nodes.slice(0, 3).map((n) => plainSectorName(n.sector)).join(', ')}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (leadNode) {
                          setSelectedNodeId(leadNode.node_id);
                          setStudioTab('interactive');
                          window.setTimeout(() => vpRef.current?.focusNode(leadNode.node_id), 80);
                        }
                      }}
                      className="ct-btn-ghost w-full py-1.5 text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Crosshair className="w-3.5 h-3.5" /> Focus {plainSectorName(grp.sector)} in 3D
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* TAB 3: UPLOAD STRUCTURE / EXACT GOOGLE MAPS BHUBANESWAR ZONE -> BLENDER + DATASET WORKFLOW */}
      {studioTab === 'upload' && (
        <div className="space-y-5">
          {/* A. Exact 1:1 Bhubaneswar Neighborhood / Custom Bounding Box Extractor */}
          <div className="ct-card p-5 sm:p-6 space-y-4 border border-[#FFFFFF]/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="ct-eyebrow inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> Exact 1:1 Google Maps Layout Importer
                </span>
                <h2 className="font-display text-lg mt-1">
                  Import Any Real District or Coordinate Zone into Interactive 3D
                </h2>
                <p className="text-xs opacity-75 mt-1 max-w-3xl leading-relaxed">
                  Extracts every OpenStreetMap building footprint, complete street &amp; bridge geometry, waterways, and Copernicus 30m DEM elevation inside your chosen area&mdash;starting dry before flood simulation arrival.
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingStructure || extractingRegion}
                onClick={async () => {
                  let customBox: [number, number, number, number] | undefined = undefined;
                  if (useCustomBbox) {
                    const nums = customBboxText
                      .split(',')
                      .map((v) => Number(v.trim()))
                      .filter((v) => Number.isFinite(v));
                    if (nums.length === 4) {
                      customBox = [nums[0], nums[1], nums[2], nums[3]];
                    }
                  }
                  const res = await extractRegionAndBuild(
                    useCustomBbox ? undefined : selectedZoneId,
                    customBox,
                    useCustomBbox ? `Custom District Zone (${customBboxText})` : undefined,
                    uploadRecipientEmail,
                  );
                  if (res) setStudioTab('interactive');
                }}
                className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                {extractingRegion ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                {extractingRegion ? 'Extracting Exact Map...' : 'Build 1:1 Zone in 3D'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {bhubaneswarZones.length === 0 ? (
                <div className="col-span-full ct-surface-sub p-4 text-xs opacity-70 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFFFFF]" />
                  <span>Loading available OpenStreetMap district zones...</span>
                </div>
              ) : (
                bhubaneswarZones.map((z) => {
                const active = !useCustomBbox && selectedZoneId === z.zone_id;
                return (
                  <button
                    key={z.zone_id}
                    type="button"
                    onClick={() => {
                      setUseCustomBbox(false);
                      setSelectedZoneId(z.zone_id);
                      setCustomBboxText(z.bbox.join(','));
                    }}
                    className={`text-left p-3 rounded-xl border transition ${
                      active
                        ? isLight
                          ? 'bg-[#14532D]/10 border-[#14532D] text-[#14532D]'
                          : 'bg-[#FFFFFF]/15 border-[#FFFFFF] text-[#E4E4E7]'
                        : 'border-black/10 dark:border-white/10 hover:border-[#FFFFFF]/45'
                    }`}
                  >
                    <div className="font-semibold text-xs">{z.name}</div>
                    <div className="text-[11px] opacity-75 mt-0.5 line-clamp-1">{z.description}</div>
                    <div className="font-mono text-[10px] opacity-60 mt-1">
                      [{z.bbox.map((v) => v.toFixed(3)).join(', ')}]
                    </div>
                  </button>
                );
              }))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomBbox}
                  onChange={(e) => setUseCustomBbox(e.target.checked)}
                  className="accent-[#FFFFFF]"
                />
                <span className="font-medium">Use custom Google Maps bounding box (minLon, minLat, maxLon, maxLat):</span>
              </label>
              <input
                type="text"
                value={customBboxText}
                onChange={(e) => {
                  setUseCustomBbox(true);
                  setCustomBboxText(e.target.value);
                }}
                aria-label="Custom longitude and latitude bounding box"
                placeholder="85.818,20.232,85.844,20.256"
                className="ct-input px-3 py-1 text-xs font-mono w-72"
              />
            </div>
          </div>

          {/* B. Upload Custom GeoJSON / CSV Structure */}
          <div className="ct-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg">Upload Any Custom GeoJSON or CSV &mdash; Automatic Krypton Build &amp; Dataset</h2>
                <p className="text-xs opacity-75 mt-1">
                  If your coordinates fall inside a supported map area, surrounding roads, rivers &amp; buildings automatically stitch around your site.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={uploadRecipientEmail}
                  onChange={(e) => setUploadRecipientEmail(e.target.value)}
                  placeholder="Auto-mail report to (optional)"
                  aria-label="Auto-mail built model recipient email"
                  className="ct-input px-3 py-1.5 text-xs w-56"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".geojson,.json,.csv"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    await handleUploadFile(f);
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingStructure || extractingRegion}
                  onClick={() => fileInputRef.current?.click()}
                  className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {uploadingStructure && !extractingRegion ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  Upload File (.geojson / .csv)
                </button>
                <button
                  type="button"
                  disabled={uploadingStructure || extractingRegion}
                  onClick={handleDemoCampusUpload}
                  className="ct-btn-ghost px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Run Demo Campus Upload
                </button>
              </div>
            </div>

          {(uploadingStructure || extractingRegion) && (
            <CyberLoadingOverlay
              title={
                extractingRegion
                  ? 'Extracting Exact District Layout + Krypton RTX'
                  : 'Building Your Uploaded Structure in Krypton 3D + AI'
              }
              subtitle="Compiling exact OSM footprints, Copernicus terrain, flood cascade losses, calibrated ML CSV dataset, and Cycles RTX renders..."
              stages={['Exact OSM Map', 'Terrain & Rivers', 'Cascade & MILP', 'Krypton RTX Render']}
              estimatedSeconds={extractingRegion ? 50 : 55}
            />
          )}

          {uploadedSummary && !uploadingStructure && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 dark:border-white/10">
                <div className="text-xs font-semibold">
                  Built Custom Model: <span className={isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}>{uploadedSummary.twin.city_name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStudioTab('interactive')}
                    className="ct-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Box className="w-3.5 h-3.5" /> Open Interactive 3D
                  </button>
                  <button
                    type="button"
                    disabled={renderingBlender}
                    onClick={async () => {
                      const res = await runBlenderRender('CYCLES', 16, true, true);
                      if (res) setStudioTab('video');
                    }}
                    className="ct-btn-ghost px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    {renderingBlender ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                    {renderingBlender ? 'Rendering Movie...' : 'Render Flowing Movie (.mp4)'}
                  </button>
                  {uploadedSummary.blender_render?.glb_download_url && (
                    <a
                      href={`${API_ORIGIN}${uploadedSummary.blender_render.glb_download_url}`}
                      download
                      className="ct-btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Package className="w-3.5 h-3.5" /> Download .GLB
                    </a>
                  )}
                  {uploadedSummary.mail_package?.eml_download_url && (
                    <a
                      href={`${API_ORIGIN}${uploadedSummary.mail_package.eml_download_url}`}
                      download={uploadedSummary.mail_package.eml_filename}
                      className="ct-btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" /> Download Mail (.eml)
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMailModal(true)}
                    className="ct-btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" /> Mail / Send Built Model
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="ct-surface-sub p-4">
                  <div className="text-[11px] opacity-65">Built Assets</div>
                  <div className="font-display text-xl mt-0.5">{uploadedSummary.twin.nodes.length}</div>
                </div>
                <div className="ct-surface-sub p-4">
                  <div className="text-[11px] opacity-65">Unprotected Outage Loss</div>
                  <div className="font-display text-xl text-rose-500 mt-0.5">
                    {uploadedSummary.simulation.summary.estimated_people_affected.toLocaleString()}
                  </div>
                </div>
                <div className="ct-surface-sub p-4">
                  <div className="text-[11px] opacity-65">Protection Plan Savings</div>
                  <div className="font-display text-xl text-emerald-500 mt-0.5">
                    +{uploadedSummary.optimization.improvement.people_saved.toLocaleString()}
                  </div>
                </div>
                <div className="ct-surface-sub p-4">
                  <div className="text-[11px] opacity-65">Derived ML Dataset</div>
                  <div className="font-display text-xl mt-0.5">{uploadedSummary.ml_dataset.rows} rows</div>
                  {uploadedSummary.ml_dataset?.site_calibration && (
                    <div className="text-[11px] font-mono text-emerald-500 mt-1">
                      Calibrated: {uploadedSummary.ml_dataset.site_calibration.base_model_accuracy_pct}% &rarr;{' '}
                      {uploadedSummary.ml_dataset.site_calibration.site_adapted_accuracy_pct}%
                    </div>
                  )}
                </div>
              </div>

              {uploadedSummary.blender_render?.renders?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold">
                    Krypton RTX Renders of Your Uploaded Model ({uploadedSummary.blender_render.elapsed_s}s &bull;{' '}
                    {uploadedSummary.blender_render.backend})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {uploadedSummary.blender_render.renders.slice(0, 3).map((r: any) => (
                      <div
                        key={r.view_key}
                        onClick={() => setLightboxImg({ url: `${API_ORIGIN}${r.url}`, label: r.label })}
                        className="ct-surface-sub overflow-hidden cursor-pointer group"
                      >
                        <img
                          src={`${API_ORIGIN}${r.url}`}
                          alt={r.label}
                          className="w-full h-40 object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                        <div className="p-2.5 text-[11px] font-medium truncate">{r.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {uploadedSummary.ml_dataset?.sample_rows?.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Generated Training &amp; Inspection Dataset Preview</span>
                    <a
                      href={`${API_ORIGIN}${uploadedSummary.ml_dataset.download_url}`}
                      download={uploadedSummary.ml_dataset.filename}
                      className="ct-btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Download Full CSV
                    </a>
                  </div>
                  <div className="ct-table-wrap overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr>
                          <th>Asset</th>
                          <th>Type</th>
                          <th>Residents</th>
                          <th>Simulation Status</th>
                          <th>AI Outage Risk</th>
                          <th>Protected by Plan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadedSummary.ml_dataset.sample_rows.slice(0, 8).map((row: any) => (
                          <tr key={row.node_id}>
                            <td className="font-medium">{row.name}</td>
                            <td>{plainSectorName(row.sector)}</td>
                            <td className="font-mono">{Number(row.population_served).toLocaleString()}</td>
                            <td>
                              <span
                                className={`font-semibold ${
                                  row.sim_status === 'FAILED'
                                    ? 'text-rose-500'
                                    : row.sim_status === 'DEGRADED'
                                      ? 'text-amber-500'
                                      : 'text-emerald-500'
                                }`}
                              >
                                {row.sim_status}
                              </span>
                            </td>
                            <td className="font-mono">{(Number(row.ai_failure_prob) * 100).toFixed(0)}%</td>
                            <td>{row.protected_by_milp_plan ? 'Yes (Shielded)' : 'No'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox for Blender RTX Shots */}
      {lightboxImg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div className="max-w-5xl w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white">
              <span className="font-display text-sm">{lightboxImg.label}</span>
              <button
                type="button"
                aria-label="Close fullscreen preview"
                onClick={() => setLightboxImg(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={lightboxImg.url} alt={lightboxImg.label} className="w-full rounded-2xl border border-white/15 shadow-2xl" />
          </div>
        </div>
      )}

      <MailDispatchModal
        open={showMailModal}
        onClose={() => setShowMailModal(false)}
        cityId={twin.graph_id}
        cityName={twin.city_name}
        scenario={scenario}
        renderBlobUri={
          blenderRender?.renders?.[0]?.url
            ? String(blenderRender.renders[0].url).split('/api/v1/exports/blob/').pop()
            : uploadedSummary?.blender_render?.renders?.[0]?.url
              ? String(uploadedSummary.blender_render.renders[0].url).split('/api/v1/exports/blob/').pop()
              : null
        }
        initialPackage={uploadedSummary?.mail_package || null}
      />

      <BreakingNewsModal
        open={showBreakingNews}
        cityId={twin.city_slug || twin.graph_id}
        cityName={twin.city_name}
        hasCoastalSea={hasCoastalSea}
        hazardOrigin={floodOrigin}
        resolvedOriginLabel={resolvedOriginLabel}
        failedCount={simulation?.summary?.failed_nodes_count ?? 0}
        totalAssets={twin.nodes.length}
        degradedCount={simulation?.summary?.degraded_nodes_count ?? 0}
        peopleAffected={simulation?.summary?.estimated_people_affected ?? 0}
        hospitalsOffline={simulation?.summary?.hospitals_offline ?? 0}
        floodedRoads={simulation?.spatial_flood?.flooded_roads_count ?? 0}
        elapsedPct={continuousProgress * 100}
        recommendedAction={
          optimization?.selected_interventions?.[0]?.title
            ? `Priority action: ${optimization.selected_interventions[0].title}. Protect power and water first so hospitals keep running.`
            : 'Protect lowland power substations and water pumps first with flood barriers and backup generators.'
        }
        onSwitchOrigin={(origin) => {
          let next: FloodOriginMode = origin;
          if (next === 'random') {
            const pool: FloodOriginMode[] = hasCoastalSea
              ? ['rain_thunder', 'coastal_tsunami', 'east_river', 'west_river', 'north_surge']
              : ['rain_thunder', 'east_river', 'west_river', 'north_surge'];
            next = pool[Math.floor(Math.random() * pool.length)];
          }
          setFloodOrigin(next);
          setResolvedOriginLabel(pickFloodOriginLabel(next));
          setShowRain(next === 'rain_thunder');
          setShowFloodPlane(true);
          setContinuousProgress(0.04);
          setActiveStepFilter(0);
          setLiveFloodRunning(true);
          setPlaying(true);
        }}
        onWatchLive={() => {
          setShowBreakingNews(false);
          setShowFloodPlane(floodOrigin !== 'earthquake');
          setLiveFloodRunning(true);
          setPlaying(true);
          setDroneActive(true);
          setShowRain(floodOrigin === 'rain_thunder' || floodOrigin === 'cyclone');
        }}
        onEnterFullscreen={() => {
          setShowBreakingNews(false);
          setIsFullscreen(true);
          setDockOpen(true);
          setShowFloodPlane(floodOrigin !== 'earthquake');
          setLiveFloodRunning(true);
          setPlaying(true);
          setShowRain(floodOrigin === 'rain_thunder' || floodOrigin === 'cyclone');
        }}
        onLaunchRelief={async () => {
          setShowBreakingNews(false);
          setShowHelicopters(true);
          setDroneActive(false);
          if (!optimization) await runOptimization(160);
          setTwinViewMode('after_opt');
          setContinuousProgress(0.75);
        }}
        onClose={() => {
          setShowBreakingNews(false);
        }}
      />
    </div>
  );
}
