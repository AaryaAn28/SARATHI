import { create } from 'zustand';
import { api, CityTwin, extractApiError, ScenarioConfig, SimulationResult } from '../lib/api';
import { getLiveCaptureHandler } from '../lib/liveCaptureBridge';
import { soundEngine } from '../lib/soundEngine';

const CITY_BUNDLE_CACHE = new Map<
  string,
  {
    twin: CityTwin;
    presets: ScenarioConfig[];
    simulation: SimulationResult | null;
    criticalNodes: any[] | null;
  }
>();

export interface ActiveTask {
  key: string;
  title: string;
  step: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  startedAt?: number;
  estimatedSeconds?: number;
  error?: string;
  targetRoute?: string;
  actionLabel?: string;
}

interface StudioState {
  theme: 'dark' | 'light';
  soundEnabled: boolean;
  expertMode: boolean;
  activeCityId: string;
  cities: { city_id: string; name: string; is_real_geography: boolean; is_deletable?: boolean }[];
  twin: CityTwin | null;
  presets: ScenarioConfig[];
  scenario: ScenarioConfig;
  simulation: SimulationResult | null;
  aiPrediction: any | null;
  optimization: any | null;
  counterfactual: any | null;
  monteCarlo: any | null;
  criticalNodes: any[] | null;
  runsHistory: any[];
  blenderCaps: any | null;
  blenderRender: any | null;
  uploadedSummary: any | null;
  bhubaneswarZones: { zone_id: string; name: string; description: string; bbox: [number, number, number, number] }[];

  selectedNodeId: string | null;
  activeStepFilter: number | 'all' | 'recovery';
  activeSequenceState: number;
  twinViewMode: 'cascade' | 'ai_risk' | 'after_opt' | 'recovery';
  lastScreenshotB64: string | null;
  lastPdfReport: { url: string; filename: string; sha256: string } | null;
  loadingPdf: boolean;
  autoPdfCaptureActive: boolean;

  bootstrapping: boolean;
  loadingTwin: boolean;
  loadingSimulation: boolean;
  loadingAI: boolean;
  loadingOptimization: boolean;
  loadingMonteCarlo: boolean;
  loadingCritical: boolean;
  renderingBlender: boolean;
  uploadingStructure: boolean;
  extractingRegion: boolean;

  tasks: Record<string, ActiveTask>;
  errorBanner: string | null;

  toggleTheme: () => void;
  setTheme: (next: 'dark' | 'light') => void;
  toggleSound: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleExpertMode: () => void;
  setActiveCityId: (cityId: string) => Promise<void>;
  refreshTwinAndCritical: () => Promise<void>;
  rebuildRealTwin: () => Promise<boolean>;
  setScenario: (patch: Partial<ScenarioConfig>) => void;
  resetScenarioToPreset: () => void;
  selectPreset: (preset: ScenarioConfig) => Promise<void>;
  setSelectedNodeId: (nid: string | null) => void;
  setActiveStepFilter: (step: number | 'all' | 'recovery') => void;
  setActiveSequenceState: (stateId: number) => Promise<void>;
  setTwinViewMode: (mode: 'cascade' | 'ai_risk' | 'after_opt' | 'recovery') => void;
  setLastScreenshotB64: (b64: string | null) => void;
  exportPdfReport: () => Promise<{ url: string; filename: string; sha256: string } | null>;
  deleteCustomCity: (cityId: string) => Promise<boolean>;
  clearCompletedTask?: () => void;
  setCounterfactual: (cf: any) => void;
  dismissTask: (key: string) => void;
  dismissError: () => void;

  bootstrap: () => Promise<void>;
  runSimulation: (overrideScenario?: ScenarioConfig) => Promise<SimulationResult | null>;
  runAIPrediction: (modelId?: string) => Promise<any>;
  runOptimization: (budgetK?: number) => Promise<any>;
  runMonteCarlo: (nTrials?: number) => Promise<any>;
  loadCriticalNodes: (force?: boolean) => Promise<any[]>;
  fetchRunsHistory: () => Promise<any[]>;
  fetchBhubaneswarZones: () => Promise<any[]>;
  replayRun: (runId: string) => Promise<boolean>;
  runBlenderRender: (engine?: 'CYCLES' | 'EEVEE', samples?: number, includeOpt?: boolean, renderAnimation?: boolean) => Promise<any>;
  uploadStructureAndBuild: (file: File, title?: string, engine?: 'CYCLES' | 'EEVEE', recipientEmail?: string) => Promise<any>;
  extractRegionAndBuild: (
    zoneId?: string,
    bbox?: [number, number, number, number],
    title?: string,
    recipientEmail?: string,
  ) => Promise<any>;
}

const DEFAULT_SCENARIO: ScenarioConfig = {
  city_id: 'bhubaneswar',
  scenario_id: 'bhubaneswar_mahanadi_flood',
  name: 'River & Monsoon Flood',
  hazard_type: 'flood',
  flood_water_level_m: 26.5,
  flood_depth_surge_m: 0.85,
  flood_center_lon: 85.858,
  flood_center_lat: 20.272,
  flood_radius_km: 5.5,
  wind_gust_kmh: 70.0,
  rainfall_mm_24h: 165.0,
  explicit_failed_nodes: [],
  restored_nodes: [],
  step_hours: 2.0,
  max_steps: 8,
};

function scheduleAutoDismiss(set: any, key: string) {
  window.setTimeout(() => {
    set((s: StudioState) => {
      const cur = s.tasks[key];
      if (!cur || cur.status === 'RUNNING') return s;
      const next = { ...s.tasks };
      delete next[key];
      return { tasks: next };
    });
  }, 7500);
}

function readInitialTheme(): 'dark' | 'light' {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('sarathi_theme') : null;
    const t = saved === 'dark' ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', t === 'dark');
    }
    return t;
  } catch {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('dark');
    }
    return 'light';
  }
}

export const useStudioStore = create<StudioState>((set, get) => ({
  theme: readInitialTheme(),
  soundEnabled: soundEngine.isEnabled(),
  expertMode: false,
  activeCityId: 'bhubaneswar',
  cities: [],
  twin: null,
  presets: [],
  scenario: DEFAULT_SCENARIO,
  simulation: null,
  aiPrediction: null,
  optimization: null,
  counterfactual: null,
  monteCarlo: null,
  criticalNodes: null,
  runsHistory: [],
  blenderCaps: null,
  blenderRender: null,
  uploadedSummary: null,
  bhubaneswarZones: [],
  selectedNodeId: null,
  activeStepFilter: -1,
  activeSequenceState: 1,
  twinViewMode: 'cascade',
  lastScreenshotB64: null,
  lastPdfReport: null,
  loadingPdf: false,
  autoPdfCaptureActive: false,

  bootstrapping: true,
  loadingTwin: true,
  loadingSimulation: false,
  loadingAI: false,
  loadingOptimization: false,
  loadingMonteCarlo: false,
  loadingCritical: false,
  renderingBlender: false,
  uploadingStructure: false,
  extractingRegion: false,

  tasks: {},
  errorBanner: null,

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    try {
      window.localStorage.setItem('sarathi_theme', next);
    } catch {
      // Safe fallback in restricted environments
    }
    document.documentElement.classList.toggle('dark', next === 'dark');
    set({ theme: next });
  },

  setTheme: (next: 'dark' | 'light') => {
    try {
      window.localStorage.setItem('sarathi_theme', next);
    } catch {
      // Safe fallback in restricted environments
    }
    document.documentElement.classList.toggle('dark', next === 'dark');
    set({ theme: next });
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    soundEngine.setEnabled(next);
    set({ soundEnabled: next });
  },

  setSoundEnabled: (enabled: boolean) => {
    soundEngine.setEnabled(Boolean(enabled));
    set({ soundEnabled: Boolean(enabled) });
  },

  toggleExpertMode: () => set((s) => ({ expertMode: !s.expertMode })),
  setScenario: (patch) => set((s) => ({ scenario: { ...s.scenario, ...patch } })),
  resetScenarioToPreset: () => {
    const first = get().presets[0];
    if (first) {
      set({ scenario: { ...first, city_id: get().activeCityId } });
    }
  },
  setSelectedNodeId: (nid) => set({ selectedNodeId: nid }),
  setActiveStepFilter: (step) => set({ activeStepFilter: step }),
  setActiveSequenceState: async (stateId: number) => {
    const sim = get().simulation;
    const seq = sim?.eight_state_sequence || [];
    const stObj = seq.find((s) => s.state_id === stateId);
    if ((stateId === 6 || stateId === 7) && !get().optimization && !get().loadingOptimization) {
      await get().runOptimization(160);
    }
    if (stObj) {
      const nextMode = stObj.mode || 'cascade';
      set({
        activeSequenceState: stateId,
        activeStepFilter: stObj.step_filter,
        twinViewMode: nextMode,
      });
    } else {
      set({
        activeSequenceState: stateId,
        activeStepFilter: stateId <= 2 ? -1 : stateId === 3 ? 0 : stateId === 8 ? 'recovery' : 'all',
        twinViewMode: stateId === 6 || stateId === 7 ? 'after_opt' : stateId === 8 ? 'recovery' : 'cascade',
      });
    }
  },
  setTwinViewMode: (mode) => set({ twinViewMode: mode }),
  setLastScreenshotB64: (b64) => set({ lastScreenshotB64: b64 }),
  exportPdfReport: async () => {
    const { activeCityId, scenario, lastScreenshotB64, simulation } = get();
    set((s) => ({
      loadingPdf: true,
      autoPdfCaptureActive: true,
      tasks: {
        ...s.tasks,
        pdf: {
          key: 'pdf',
          title: 'Auto-Disaster PDF Capture',
          step: 'Triggering disaster on active 3D model, capturing live screenshots & resetting scene...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 10,
          targetRoute: '/impact',
        },
      },
    }));
    try {
      if (!simulation || simulation.scenario_id !== scenario.scenario_id) {
        await get().runSimulation();
      }

      const handler = getLiveCaptureHandler();
      let capturedMain = lastScreenshotB64;
      let capturedPlates: { title: string; caption: string; b64: string }[] = [];
      if (handler && typeof window !== 'undefined' && window.location.pathname === '/twin') {
        try {
          const resCap = await Promise.race([
            handler(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2400)),
          ]);
          if (resCap?.main) capturedMain = resCap.main;
          if (Array.isArray(resCap?.plates) && resCap.plates.length > 0) {
            capturedPlates = resCap.plates;
          }
        } catch {
          // Continue server-side PDF synthesis without stalling UI
        }
      }

      const res = await api.post('/exports/pdf', {
        city_id: activeCityId,
        scenario: get().scenario,
        budget_usd_k: 160,
        include_ai: true,
        screenshot_png_base64: capturedMain,
        live_plates: capturedPlates,
      });
      const rawUrl = String(res.data.download_url || '');
      const fname = String(res.data.filename || `SARATHI_${activeCityId}.pdf`);
      const rec = {
        url: rawUrl,
        filename: fname,
        sha256: res.data.sha256,
      };
      if (typeof window !== 'undefined' && typeof document !== 'undefined' && rawUrl) {
        try {
          const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${window.location.origin}${rawUrl}`;
          const blobRes = await fetch(fullUrl);
          if (blobRes.ok) {
            const pdfBlob = await blobRes.blob();
            const objUrl = URL.createObjectURL(pdfBlob);
            const link = document.createElement('a');
            link.href = objUrl;
            link.download = fname;
            document.body.appendChild(link);
            link.click();
            window.setTimeout(() => {
              link.remove();
              URL.revokeObjectURL(objUrl);
            }, 3000);
          }
        } catch {
          // Fallback link remains clickable inside UI & reports
        }
      }
      set((s) => ({
        loadingPdf: false,
        autoPdfCaptureActive: false,
        lastScreenshotB64: capturedMain,
        lastPdfReport: rec,
        activeStepFilter: -1,
        activeSequenceState: 1,
        twinViewMode: 'cascade',
        tasks: {
          ...s.tasks,
          pdf: {
            key: 'pdf',
            title: 'PDF Report Ready',
            step: `Simulated disaster on current model, captured ${capturedPlates.length || 1} view(s) & reset 3D scene.`,
            status: 'COMPLETED',
            targetRoute: '/impact',
            actionLabel: 'View Report',
          },
        },
      }));
      scheduleAutoDismiss(set, 'pdf');
      return rec;
    } catch (err) {
      const msg = extractApiError(err, 'PDF report creation failed.');
      set((s) => ({
        loadingPdf: false,
        autoPdfCaptureActive: false,
        tasks: {
          ...s.tasks,
          pdf: { key: 'pdf', title: 'PDF Export Failed', step: msg, status: 'FAILED', error: msg },
        },
      }));
      scheduleAutoDismiss(set, 'pdf');
      return null;
    }
  },
  setCounterfactual: (cf) => set({ counterfactual: cf }),
  dismissError: () => set({ errorBanner: null }),
  deleteCustomCity: async (cityId: string) => {
    CITY_BUNDLE_CACHE.delete(cityId);
    try {
      await api.delete(`/cities/${cityId}`);
      const cRes = await api.get('/cities');
      const nextCities = cRes.data?.cities || [];
      const wasActive = get().activeCityId === cityId;
      set((s) => ({
        cities: nextCities,
        tasks: {
          ...s.tasks,
          del: {
            key: 'del',
            title: 'City Model Deleted',
            step: 'Removed custom city model from your studio list.',
            status: 'COMPLETED',
          },
        },
      }));
      scheduleAutoDismiss(set, 'del');
      if (wasActive) {
        await get().setActiveCityId('bhubaneswar');
      }
      return true;
    } catch (err) {
      const msg = extractApiError(err, 'Could not delete city model.');
      set((s) => ({
        errorBanner: msg,
        tasks: { ...s.tasks, del: { key: 'del', title: 'Delete Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'del');
      return false;
    }
  },
  dismissTask: (key) =>
    set((s) => {
      const next = { ...s.tasks };
      delete next[key];
      return { tasks: next };
    }),

  bootstrap: async () => {
    set({ bootstrapping: true, errorBanner: null });
    try {
      const [cRes, bCaps] = await Promise.all([
        api.get('/cities'),
        api.get('/twin/blender/capabilities').catch(() => ({ data: null })),
      ]);
      const cities = cRes.data?.cities || [];
      set({ cities, blenderCaps: bCaps.data });
      await get().setActiveCityId(get().activeCityId || 'bhubaneswar');
      await get().fetchRunsHistory();
    } catch (err) {
      set({ errorBanner: extractApiError(err, 'Unable to connect to S.A.R.A.T.H.I server.') });
    } finally {
      set({ bootstrapping: false });
    }
  },

  setActiveCityId: async (cityId: string) => {
    const cached = CITY_BUNDLE_CACHE.get(cityId);
    soundEngine.stopAll();
    if (cached) {
      const firstScenario = cached.presets[0]
        ? { ...cached.presets[0], city_id: cityId }
        : { ...DEFAULT_SCENARIO, city_id: cityId };
      set({
        activeCityId: cityId,
        loadingTwin: false,
        errorBanner: null,
        selectedNodeId: null,
        activeStepFilter: -1,
        activeSequenceState: 1,
        twinViewMode: 'cascade',
        twin: cached.twin,
        presets: cached.presets,
        scenario: firstScenario,
        simulation: cached.simulation,
        criticalNodes: cached.criticalNodes,
        optimization: null,
        aiPrediction: null,
        counterfactual: null,
        monteCarlo: null,
        blenderRender: null,
        lastScreenshotB64: null,
        lastPdfReport: null,
        loadingPdf: false,
        autoPdfCaptureActive: false,
      });
      if (!cached.simulation) {
        await get().runSimulation(firstScenario);
      }
      return;
    }

    set({
      activeCityId: cityId,
      loadingTwin: true,
      errorBanner: null,
      selectedNodeId: null,
      activeStepFilter: -1,
      activeSequenceState: 1,
      twinViewMode: 'cascade',
      simulation: null,
      criticalNodes: null,
      optimization: null,
      aiPrediction: null,
      counterfactual: null,
      monteCarlo: null,
      blenderRender: null,
      lastScreenshotB64: null,
      lastPdfReport: null,
      loadingPdf: false,
      autoPdfCaptureActive: false,
    });
    try {
      const [twinRes, preRes] = await Promise.all([
        api.get(`/cities/${cityId}/twin`),
        api.get(`/scenarios/presets/${cityId}`),
      ]);
      const twin: CityTwin = twinRes.data;
      const presets: ScenarioConfig[] = preRes.data?.presets || [];
      const firstScenario = presets[0] ? { ...presets[0], city_id: cityId } : { ...DEFAULT_SCENARIO, city_id: cityId };
      set({ activeCityId: cityId, twin, presets, scenario: firstScenario, loadingTwin: false });
      const sim = await get().runSimulation(firstScenario);
      if (CITY_BUNDLE_CACHE.size >= 1) {
        CITY_BUNDLE_CACHE.clear();
      }
      CITY_BUNDLE_CACHE.set(cityId, {
        twin,
        presets,
        simulation: sim,
        criticalNodes: get().criticalNodes,
      });
    } catch (err) {
      set({ loadingTwin: false, errorBanner: extractApiError(err, `Failed to load city ${cityId}.`) });
    }
  },

  refreshTwinAndCritical: async () => {
    const cityId = get().activeCityId;
    CITY_BUNDLE_CACHE.delete(cityId);
    set({ loadingCritical: true });
    try {
      const [twinRes, critRes] = await Promise.all([
        api.get(`/cities/${cityId}/twin`),
        api.get(`/cities/${cityId}/critical-nodes`),
      ]);
      set({
        twin: twinRes.data,
        criticalNodes: critRes.data?.critical_nodes || [],
        loadingCritical: false,
      });
    } catch (err) {
      set({
        loadingCritical: false,
        errorBanner: extractApiError(err, 'Failed to refresh city connections.'),
      });
    }
  },

  rebuildRealTwin: async () => {
    const cityId = get().activeCityId;
    CITY_BUNDLE_CACHE.delete(cityId);
    set((s) => ({
      loadingTwin: true,
      tasks: {
        ...s.tasks,
        rebuild: {
          key: 'rebuild',
          title: 'Rebuilding City Map',
          step: `Refreshing OpenStreetMap buildings & elevation for ${cityId}...`,
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 8,
        },
      },
    }));
    try {
      await api.post(`/cities/${cityId}/rebuild`);
      await get().setActiveCityId(cityId);
      set((s) => ({
        tasks: {
          ...s.tasks,
          rebuild: { key: 'rebuild', title: 'City Map Updated', step: `${cityId} geometry refreshed`, status: 'COMPLETED' },
        },
      }));
      scheduleAutoDismiss(set, 'rebuild');
      return true;
    } catch (err) {
      const msg = extractApiError(err, 'Rebuild failed.');
      set((s) => ({
        loadingTwin: false,
        tasks: { ...s.tasks, rebuild: { key: 'rebuild', title: 'Rebuild Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'rebuild');
      return false;
    }
  },

  selectPreset: async (preset) => {
    const sc = { ...preset, city_id: get().activeCityId };
    set({
      scenario: sc,
      activeStepFilter: -1,
      activeSequenceState: 1,
      twinViewMode: 'cascade',
      optimization: null,
      aiPrediction: null,
      monteCarlo: null,
    });
    await get().runSimulation(sc);
  },

  runSimulation: async (overrideScenario) => {
    const sc = overrideScenario || get().scenario;
    set((s) => ({
      loadingSimulation: true,
      tasks: {
        ...s.tasks,
        sim: {
          key: 'sim',
          title: 'Checking Disaster Ripples',
          step: `Testing ${sc.name}...`,
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 2,
        },
      },
    }));
    try {
      const res = await api.post('/simulate/cascade', sc);
      const sim: SimulationResult = res.data.simulation;
      set((s) => ({
        simulation: sim,
        loadingSimulation: false,
        twinViewMode: 'cascade',
        tasks: {
          ...s.tasks,
          sim: {
            key: 'sim',
            title: 'Simulation Ready',
            step: `${sim.summary.failed_nodes_count} of ${sim.summary.total_nodes} offline • ${sim.summary.estimated_people_affected.toLocaleString()} impacted`,
            status: 'COMPLETED',
            targetRoute: '/cascade',
            actionLabel: 'View',
          },
        },
      }));
      scheduleAutoDismiss(set, 'sim');
      get().fetchRunsHistory();
      return sim;
    } catch (err) {
      const msg = extractApiError(err, 'Disaster simulation failed.');
      set((s) => ({
        loadingSimulation: false,
        tasks: { ...s.tasks, sim: { key: 'sim', title: 'Simulation Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'sim');
      return null;
    }
  },

  runAIPrediction: async (modelId = 'calibrated_ensemble') => {
    const sc = get().scenario;
    set((s) => ({
      loadingAI: true,
      tasks: {
        ...s.tasks,
        ai: {
          key: 'ai',
          title: 'Running AI Forecaster',
          step: 'Predicting vulnerable buildings & utility risks...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 4,
        },
      },
    }));
    try {
      const res = await api.post('/ai/predict', { ...sc, model_id: modelId, mc_passes: 8 });
      set((s) => ({
        aiPrediction: res.data,
        loadingAI: false,
        tasks: {
          ...s.tasks,
          ai: {
            key: 'ai',
            title: 'AI Forecast Ready',
            step: `${res.data.ai_summary.predicted_high_risk_nodes} at-risk assets (${(res.data.ai_summary.simulator_agreement_accuracy * 100).toFixed(1)}% match)`,
            status: 'COMPLETED',
            targetRoute: '/ai',
            actionLabel: 'View',
          },
        },
      }));
      scheduleAutoDismiss(set, 'ai');
      return res.data;
    } catch (err) {
      const msg = extractApiError(err, 'AI forecast failed.');
      set((s) => ({
        loadingAI: false,
        tasks: { ...s.tasks, ai: { key: 'ai', title: 'AI Forecast Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'ai');
      return null;
    }
  },

  runOptimization: async (budgetK = 160) => {
    const sc = get().scenario;
    set((s) => ({
      loadingOptimization: true,
      tasks: {
        ...s.tasks,
        opt: {
          key: 'opt',
          title: `Planning Repairs ($${budgetK}k Budget)`,
          step: 'Selecting highest-impact shields & backup power...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 4,
        },
      },
    }));
    try {
      const res = await api.post('/optimize/interventions', { ...sc, budget_usd_k: budgetK });
      set((s) => ({
        optimization: res.data,
        loadingOptimization: false,
        tasks: {
          ...s.tasks,
          opt: {
            key: 'opt',
            title: 'Protection Plan Ready',
            step: `Protects +${res.data.improvement.people_saved.toLocaleString()} citizens & +${res.data.improvement.nodes_saved} facilities`,
            status: 'COMPLETED',
            targetRoute: '/optimize',
            actionLabel: 'View',
          },
        },
      }));
      scheduleAutoDismiss(set, 'opt');
      return res.data;
    } catch (err) {
      const msg = extractApiError(err, 'Protection planning failed.');
      set((s) => ({
        loadingOptimization: false,
        tasks: { ...s.tasks, opt: { key: 'opt', title: 'Planner Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'opt');
      return null;
    }
  },

  runMonteCarlo: async (nTrials = 60) => {
    const sc = get().scenario;
    set((s) => ({
      loadingMonteCarlo: true,
      tasks: {
        ...s.tasks,
        mc: {
          key: 'mc',
          title: `Checking Weather Uncertainty (${nTrials} runs)`,
          step: 'Sampling storm & flood variations...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: Math.max(4, Math.round(nTrials * 0.14)),
        },
      },
    }));
    try {
      const res = await api.post('/simulate/monte-carlo', { ...sc, n_trials: nTrials });
      set((s) => ({
        monteCarlo: res.data.monte_carlo,
        loadingMonteCarlo: false,
        tasks: {
          ...s.tasks,
          mc: {
            key: 'mc',
            title: 'Uncertainty Range Ready',
            step: `Typical impact ${Math.round(res.data.monte_carlo.people_affected.median).toLocaleString()} citizens`,
            status: 'COMPLETED',
            targetRoute: '/impact',
            actionLabel: 'View',
          },
        },
      }));
      scheduleAutoDismiss(set, 'mc');
      return res.data.monte_carlo;
    } catch (err) {
      const msg = extractApiError(err, 'Uncertainty check failed.');
      set((s) => ({
        loadingMonteCarlo: false,
        tasks: { ...s.tasks, mc: { key: 'mc', title: 'Uncertainty Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'mc');
      return null;
    }
  },

  loadCriticalNodes: async (force = false) => {
    const existing = get().criticalNodes;
    if (existing && !force) return existing;
    set({ loadingCritical: true });
    try {
      const res = await api.get(`/cities/${get().activeCityId}/critical-nodes`);
      const list = res.data?.critical_nodes || [];
      set({ criticalNodes: list, loadingCritical: false });
      return list;
    } catch (err) {
      set({ loadingCritical: false, errorBanner: extractApiError(err, 'Failed to rank key hubs.') });
      return [];
    }
  },

  fetchRunsHistory: async () => {
    try {
      const res = await api.get('/runs');
      const runs = res.data?.runs || [];
      set({ runsHistory: runs });
      return runs;
    } catch {
      return [];
    }
  },

  fetchBhubaneswarZones: async () => {
    try {
      const res = await api.get('/studio/bhubaneswar-zones');
      const zones = res.data?.zones || [];
      set({ bhubaneswarZones: zones });
      return zones;
    } catch {
      return [];
    }
  },

  replayRun: async (runId: string) => {
    set((s) => ({
      loadingSimulation: true,
      tasks: {
        ...s.tasks,
        replay: {
          key: 'replay',
          title: 'Loading Saved Test',
          step: 'Restoring snapshot...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 3,
        },
      },
    }));
    try {
      const res = await api.get(`/runs/${runId}`);
      const rec = res.data;
      if (rec.city_id !== get().activeCityId) {
        const twinRes = await api.get(`/cities/${rec.city_id}/twin`);
        const preRes = await api.get(`/scenarios/presets/${rec.city_id}`);
        set({
          activeCityId: rec.city_id,
          twin: twinRes.data,
          presets: preRes.data?.presets || [],
        });
      }
      set((s) => ({
        scenario: { ...rec.scenario, city_id: rec.city_id },
        simulation: rec.simulation,
        loadingSimulation: false,
        twinViewMode: 'cascade',
        activeStepFilter: 'all',
        tasks: {
          ...s.tasks,
          replay: { key: 'replay', title: 'Saved Test Loaded', step: rec.scenario.name, status: 'COMPLETED', targetRoute: '/twin', actionLabel: 'View 3D' },
        },
      }));
      scheduleAutoDismiss(set, 'replay');
      return true;
    } catch (err) {
      const msg = extractApiError(err, 'Failed to restore test.');
      set((s) => ({
        loadingSimulation: false,
        tasks: { ...s.tasks, replay: { key: 'replay', title: 'Restore Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'replay');
      return false;
    }
  },

  runBlenderRender: async (engine = 'CYCLES', samples = 20, includeOpt = true, renderAnimation = false) => {
    const sc = get().scenario;
    set((s) => ({
      renderingBlender: true,
      tasks: {
        ...s.tasks,
        blender: {
          key: 'blender',
          title: renderAnimation ? 'Krypton 8-State Movie & Stills' : `Krypton 3D RTX (${engine})`,
          step: renderAnimation
            ? 'Rendering 5 Krypton RTX views + 8 disaster states + 60-frame flowing H.264 video...'
            : 'Rendering 5 Krypton RTX views + all 8 progressive disaster sequence states...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: renderAnimation ? 115 : 46,
        },
      },
    }));
    try {
      const res = await api.post('/twin/blender/render', {
        ...sc,
        render_engine: engine,
        samples,
        include_optimization: includeOpt,
        budget_usd_k: 160.0,
        render_animation: renderAnimation,
        animation_frames: 60,
        render_all_states: true,
      });
      set((s) => ({
        blenderRender: res.data,
        renderingBlender: false,
        tasks: {
          ...s.tasks,
          blender: {
            key: 'blender',
            title: renderAnimation ? 'City Video & Stills Ready' : '3D Renders Ready',
            step: `${res.data.renders?.length || 5} photorealistic views rendered in ${res.data.elapsed_s}s`,
            status: 'COMPLETED',
            targetRoute: '/twin',
            actionLabel: 'View 3D',
          },
        },
      }));
      scheduleAutoDismiss(set, 'blender');
      return res.data;
    } catch (err) {
      const msg = extractApiError(err, 'Krypton rendering failed.');
      set((s) => ({
        renderingBlender: false,
        tasks: { ...s.tasks, blender: { key: 'blender', title: 'Krypton Render Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'blender');
      return null;
    }
  },

  uploadStructureAndBuild: async (file, title, engine = 'CYCLES', recipientEmail) => {
    set((s) => ({
      uploadingStructure: true,
      errorBanner: null,
      tasks: {
        ...s.tasks,
        upload: {
          key: 'upload',
          title: `Building ${file.name} in Krypton + AI`,
          step: 'Generating graph, ML feature dataset, MILP savings & Cycles RTX 3D render...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 55,
        },
      },
    }));
    try {
      const form = new FormData();
      form.append('file', file);
      const q = new URLSearchParams({ render_engine: engine, samples: '16' });
      if (title) q.set('title', title);
      if (recipientEmail && recipientEmail.trim()) q.set('recipient_email', recipientEmail.trim());
      const res = await api.post(`/studio/upload-structure?${q.toString()}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const d = res.data;
      const [cRes, preRes] = await Promise.all([
        api.get('/cities'),
        api.get(`/scenarios/presets/${d.city_id}`),
      ]);
      set((s) => ({
        cities: cRes.data?.cities || s.cities,
        activeCityId: d.city_id,
        twin: d.twin,
        presets: preRes.data?.presets || [],
        scenario: d.scenario,
        simulation: d.simulation,
        aiPrediction: d.ai_prediction,
        optimization: d.optimization,
        blenderRender: d.blender_render,
        uploadedSummary: d,
        criticalNodes: null,
        selectedNodeId: null,
        activeStepFilter: -1,
        twinViewMode: 'cascade',
        uploadingStructure: false,
        tasks: {
          ...s.tasks,
          upload: {
            key: 'upload',
            title: 'Uploaded Structure Built in 3D!',
            step: `Saved +${d.optimization.improvement.people_saved.toLocaleString()} citizens • ${d.blender_render.renders.length} 3D views ready`,
            status: 'COMPLETED',
            targetRoute: '/twin',
            actionLabel: 'View 3D',
          },
        },
      }));
      scheduleAutoDismiss(set, 'upload');
      return d;
    } catch (err) {
      const msg = extractApiError(err, 'Failed to build uploaded structure.');
      set((s) => ({
        uploadingStructure: false,
        tasks: { ...s.tasks, upload: { key: 'upload', title: 'Upload Build Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'upload');
      return null;
    }
  },

  extractRegionAndBuild: async (zoneId, bbox, title, recipientEmail) => {
    set((s) => ({
      extractingRegion: true,
      uploadingStructure: true,
      errorBanner: null,
      tasks: {
        ...s.tasks,
        extract: {
          key: 'extract',
          title: `Extracting 1:1 Map (${zoneId || title || 'Custom Zone'})`,
          step: 'Extracting exact OpenStreetMap buildings, road network, Copernicus DEM & Cycles render...',
          status: 'RUNNING',
          startedAt: Date.now(),
          estimatedSeconds: 50,
        },
      },
    }));
    try {
      const payload: any = {
        zone_id: zoneId || null,
        bbox: bbox || null,
        title: title || null,
        render_engine: 'CYCLES',
        samples: 16,
        recipient_email: recipientEmail && recipientEmail.trim() ? recipientEmail.trim() : null,
      };
      const res = await api.post('/studio/extract-region', payload);
      const d = res.data;
      const [cRes, preRes] = await Promise.all([
        api.get('/cities'),
        api.get(`/scenarios/presets/${d.city_id}`),
      ]);
      set((s) => ({
        cities: cRes.data?.cities || s.cities,
        activeCityId: d.city_id,
        twin: d.twin,
        presets: preRes.data?.presets || [],
        scenario: d.scenario,
        simulation: d.simulation,
        aiPrediction: d.ai_prediction,
        optimization: d.optimization,
        blenderRender: d.blender_render,
        uploadedSummary: d,
        criticalNodes: null,
        selectedNodeId: null,
        activeStepFilter: -1,
        twinViewMode: 'cascade',
        extractingRegion: false,
        uploadingStructure: false,
        tasks: {
          ...s.tasks,
          extract: {
            key: 'extract',
            title: 'Extracted City Area Ready in 3D!',
            step: `${d.twin.scene_3d.counts.buildings_3d.toLocaleString()} buildings • ${d.twin.scene_3d.counts.roads_3d.toLocaleString()} roads`,
            status: 'COMPLETED',
            targetRoute: '/twin',
            actionLabel: 'View 3D',
          },
        },
      }));
      scheduleAutoDismiss(set, 'extract');
      return d;
    } catch (err) {
      const msg = extractApiError(err, 'Failed to extract map zone.');
      set((s) => ({
        extractingRegion: false,
        uploadingStructure: false,
        tasks: { ...s.tasks, extract: { key: 'extract', title: 'Zone Extraction Failed', step: msg, status: 'FAILED', error: msg } },
      }));
      scheduleAutoDismiss(set, 'extract');
      return null;
    }
  },
}));
