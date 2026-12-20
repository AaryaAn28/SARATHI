import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  CloudLightning,
  Compass,
  Crosshair,
  Download,
  Droplets,
  FileSpreadsheet,
  FileText,
  Flame,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Moon,
  Plane,
  Radio,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Unplug,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Wrench,
  Zap,
  ZapOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  api,
  extractApiError,
  pollRemoteAsMobile,
  sendRemoteCommand,
  type RemoteBrokenLink,
  type RemoteDesktopState,
  type RemoteNodeSummary,
} from '../lib/api';

const CITIES = [
  { id: 'bhubaneswar', name: 'Krypton (Urban Grid)' },
  { id: 'cuttack', name: 'Argon (River Delta)' },
  { id: 'puri_coastal_plain', name: 'Helium (Coastal Town)' },
  { id: 'rourkela', name: 'Neon (Industrial Corridor)' },
  { id: 'sambalpur_highland', name: 'Xenon (Mountain Pass)' },
  { id: 'kendrapara_basin', name: 'Radon (Estuary Basin)' },
];

const HAZARDS = [
  { id: 'flood', label: 'Heavy Rain & Flood', short: 'Rain & Surge', icon: CloudLightning, baseTone: 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100', activeTone: 'bg-sky-700 border-sky-900 text-white shadow-md ring-2 ring-sky-400/60' },
  { id: 'coastal_tsunami', label: 'Coastal Tsunami', short: 'Sea Wall Breach', icon: Waves, baseTone: 'bg-cyan-50 border-cyan-200 text-cyan-900 hover:bg-cyan-100', activeTone: 'bg-cyan-700 border-cyan-900 text-white shadow-md ring-2 ring-cyan-400/60' },
  { id: 'cyclone', label: 'Severe Cyclone', short: '150 km/h Wind', icon: Wind, baseTone: 'bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100', activeTone: 'bg-teal-700 border-teal-900 text-white shadow-md ring-2 ring-teal-400/60' },
  { id: 'earthquake', label: 'Major Earthquake', short: 'Seismic Collapse', icon: AlertTriangle, baseTone: 'bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100', activeTone: 'bg-amber-600 border-amber-800 text-white shadow-md ring-2 ring-amber-400/60' },
  { id: 'grid_failure', label: 'Grid Trip', short: 'Blackout Cascade', icon: ZapOff, baseTone: 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100', activeTone: 'bg-rose-700 border-rose-900 text-white shadow-md ring-2 ring-rose-400/60' },
];

const CAMERA_PRESETS = [
  { id: 'ANGLE', label: 'Angle 3D' },
  { id: 'TOP', label: 'Top Map' },
  { id: 'LOWLAND', label: 'Street' },
  { id: 'HORIZON', label: 'Sky View' },
];

const VIEW_MODES = [
  { id: 'damage', label: 'Damage Spread', activeClass: 'bg-rose-700 text-white border-rose-800 shadow-sm' },
  { id: 'ai', label: 'AI Warning', activeClass: 'bg-indigo-700 text-white border-indigo-800 shadow-sm' },
  { id: 'protected', label: 'Protected Shields', activeClass: 'bg-emerald-700 text-white border-emerald-800 shadow-sm' },
  { id: 'recovery', label: 'Recovery Order', activeClass: 'bg-cyan-700 text-white border-cyan-800 shadow-sm' },
];

const LAYER_PILLS = [
  { id: 'buildings', label: 'Buildings' },
  { id: 'roads', label: 'Roads' },
  { id: 'flood', label: 'Flood Water' },
  { id: 'rain', label: 'Storm Rain' },
  { id: 'links', label: 'Utility Links' },
];

const TYPE_FILTERS = [
  { id: 'all', label: 'All Assets' },
  { id: 'offline', label: 'Offline / Hit' },
  { id: 'hospital', label: 'Hospitals' },
  { id: 'substation', label: 'Power' },
  { id: 'water', label: 'Water' },
  { id: 'bridge', label: 'Bridges' },
  { id: 'telecom', label: 'Telecom' },
  { id: 'fuel', label: 'Fuel' },
];

type RemotePanelTab = 'all' | 'studio' | 'assets' | 'cascades' | 'downloads';

const INITIAL_STATE: RemoteDesktopState = {
  city_id: 'bhubaneswar',
  city_name: 'Krypton (Urban Grid)',
  route: '/twin',
  sound_enabled: true,
  theme: 'light',
  is_fullscreen: false,
  hazard_type: 'flood',
  simulation_active: false,
  camera_preset: 'ANGLE',
  view_mode: 'damage',
  drone_active: false,
  helicopters_active: false,
  show_breaking_news: false,
  layers: { buildings: true, roads: true, flood: true, rain: true, links: true },
  restored_nodes: [],
  explicit_failed_nodes: [],
  last_pdf_url: null,
  last_pdf_filename: null,
  summary: {
    nodes_failed: 0,
    total_nodes: 0,
    population_impacted: 0,
    selected_node_id: null,
    selected_node_name: null,
  },
  nodes: [],
  destroyed_nodes: [],
  broken_links: [],
};

function matchesSector(node: RemoteNodeSummary, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'offline') {
    const s = (node.status || '').toLowerCase();
    return s === 'failed' || s === 'offline' || s === 'degraded';
  }
  const t = (node.node_type || '').toLowerCase();
  if (filter === 'hospital') return t.includes('hospital') || t.includes('health') || t.includes('emergency');
  if (filter === 'substation') return t.includes('substation') || t.includes('power') || t.includes('grid');
  if (filter === 'water') return t.includes('water') || t.includes('pump') || t.includes('drain');
  if (filter === 'bridge') return t.includes('bridge') || t.includes('road') || t.includes('transport');
  if (filter === 'telecom') return t.includes('telecom') || t.includes('tower') || t.includes('data');
  if (filter === 'fuel') return t.includes('fuel') || t.includes('depot');
  return t.includes(filter);
}

function statusPillClass(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'failed' || s === 'offline' || s === 'collapsed') {
    return 'bg-rose-100 text-rose-800 border-rose-300';
  }
  if (s === 'degraded' || s === 'strained') {
    return 'bg-amber-100 text-amber-800 border-amber-300';
  }
  return 'bg-emerald-100 text-emerald-800 border-emerald-300';
}

function readableStatus(status: string): string {
  const s = (status || 'operational').toLowerCase();
  if (s === 'failed' || s === 'offline') return 'Collapsed / Offline';
  if (s === 'degraded' || s === 'strained') return 'Degraded Utility';
  return 'Operational';
}

function triggerFileDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    link.remove();
  }, 2500);
}

export default function RemoteControlPage() {
  const { sessionId: paramSessionId } = useParams<{ sessionId?: string }>();
  const sessionId = useMemo(
    () => (paramSessionId || localStorage.getItem('sarathi_remote_session') || 'sarathi-live').replace(/[^a-zA-Z0-9_-]/g, ''),
    [paramSessionId],
  );

  const [state, setState] = useState<RemoteDesktopState>(INITIAL_STATE);
  const [desktopConnected, setDesktopConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RemotePanelTab>('all');
  const [feedback, setFeedback] = useState<string>('Connecting to desktop Krypton 3D Studio…');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloadingType, setDownloadingType] = useState<'pdf' | 'csv' | 'geojson' | null>(null);
  const [phonePdf, setPhonePdf] = useState<{ url: string; filename: string; sizeBytes: number } | null>(null);
  const autoDirectedRef = useRef(false);
  const lastCommandAtRef = useRef<number>(0);

  const sendAction = useCallback(
    async (
      action: string,
      payload: Record<string, unknown> = {},
      notice?: string,
      optimisticPatch?: (prev: RemoteDesktopState) => RemoteDesktopState,
    ) => {
      lastCommandAtRef.current = Date.now();
      if (optimisticPatch) {
        setState(optimisticPatch);
      }
      setBusyAction(`${action}:${String(payload.node_id || payload.hazard_type || payload.city_id || payload.preset || payload.mode || payload.layer || '')}`);
      try {
        const res = await sendRemoteCommand(sessionId, action, payload);
        setDesktopConnected(res.desktop_connected);
        if (notice) setFeedback(notice);
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Command failed to reach desktop');
      } finally {
        window.setTimeout(() => setBusyAction(null), 220);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    if (autoDirectedRef.current) return;
    autoDirectedRef.current = true;
    const isScan =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('scan') === '1';
    if (!isScan) {
      setFeedback('Paired — every tap updates PC 3D Studio live and stays synced here.');
      return;
    }
    void sendRemoteCommand(sessionId, 'connect', { route: '/twin' })
      .then((res) => {
        setDesktopConnected(res.desktop_connected);
        setFeedback(
          res.desktop_connected
            ? 'Paired! Desktop opened Krypton 3D Studio live.'
            : 'Portal armed — open S.A.R.A.T.H.I on PC to sync live.',
        );
      })
      .catch(() => {
        setFeedback('Could not reach backend server yet.');
      });
  }, [sessionId]);

  useEffect(() => {
    let alive = true;
    const pollOnce = async () => {
      try {
        const data = await pollRemoteAsMobile(sessionId);
        if (!alive) return;
        setDesktopConnected(data.desktop_connected);
        if (data.state) {
          const quietPeriod = data.pending_count === 0 && Date.now() - lastCommandAtRef.current > 1500;
          setState((prev) => {
            if (!quietPeriod) {
              return {
                ...prev,
                summary: { ...prev.summary, ...(data.state.summary || {}) },
                nodes: Array.isArray(data.state.nodes) ? data.state.nodes : prev.nodes,
                destroyed_nodes: Array.isArray(data.state.destroyed_nodes) ? data.state.destroyed_nodes : prev.destroyed_nodes,
                broken_links: Array.isArray(data.state.broken_links) ? data.state.broken_links : prev.broken_links,
              };
            }
            return {
              ...prev,
              ...data.state,
              summary: { ...prev.summary, ...(data.state.summary || {}) },
              layers: { ...(prev.layers || {}), ...(data.state.layers || {}) },
              nodes: Array.isArray(data.state.nodes) ? data.state.nodes : prev.nodes,
              destroyed_nodes: Array.isArray(data.state.destroyed_nodes) ? data.state.destroyed_nodes : prev.destroyed_nodes,
              broken_links: Array.isArray(data.state.broken_links) ? data.state.broken_links : prev.broken_links,
            };
          });
        }
      } catch {
        // Keep last state during brief network switches
      }
    };
    void pollOnce();
    const timer = window.setInterval(() => {
      void pollOnce();
    }, 650);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [sessionId]);

  const filteredNodes = useMemo<RemoteNodeSummary[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.nodes.filter((n) => {
      if (!matchesSector(n, sectorFilter)) return false;
      if (!q) return true;
      return n.name.toLowerCase().includes(q) || n.node_type.toLowerCase().includes(q);
    });
  }, [state.nodes, sectorFilter, searchQuery]);

  const buildPhoneScenarioPayload = useCallback(() => {
    const hz = (state.hazard_type || 'flood') as
      | 'flood'
      | 'cyclone'
      | 'coastal_tsunami'
      | 'grid_failure'
      | 'compound'
      | 'earthquake'
      | 'custom_outage';
    return {
      city_id: state.city_id || 'bhubaneswar',
      scenario_id: `phone_${hz}_${state.city_id || 'bhubaneswar'}`,
      name: `Mobile Control: ${hz.replace(/_/g, ' ')}`,
      hazard_type: hz,
      flood_water_level_m: hz === 'earthquake' || hz === 'custom_outage' ? 0.0 : 28.0,
      flood_depth_surge_m: hz === 'coastal_tsunami' ? 2.4 : hz === 'earthquake' || hz === 'custom_outage' ? 0.0 : 1.35,
      wind_gust_kmh: hz === 'cyclone' ? 155 : 72,
      rainfall_mm_24h: hz === 'earthquake' ? 0 : 190,
      explicit_failed_nodes: state.explicit_failed_nodes || [],
      restored_nodes: state.restored_nodes || [],
      step_hours: 2.0,
      max_steps: 8,
    };
  }, [state.city_id, state.hazard_type, state.explicit_failed_nodes, state.restored_nodes]);

  const handleDownloadPhonePdf = async () => {
    setDownloadingType('pdf');
    setFeedback('Generating PDF Executive Resilience Report for your phone…');
    try {
      const scenPayload = buildPhoneScenarioPayload();
      const res = await api.post('/exports/pdf', {
        city_id: scenPayload.city_id,
        scenario: scenPayload,
        budget_usd_k: 160,
        include_ai: true,
      });
      const rawUrl = String(res.data.download_url || '');
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${window.location.origin}${rawUrl}`;
      const filename = String(res.data.filename || `SARATHI_${scenPayload.city_id}.pdf`);
      setPhonePdf({
        url: fullUrl,
        filename,
        sizeBytes: Number(res.data.size_bytes || 0),
      });
      const blobRes = await fetch(fullUrl);
      if (blobRes.ok) {
        const pdfBlob = await blobRes.blob();
        const objUrl = URL.createObjectURL(pdfBlob);
        triggerFileDownload(objUrl, filename);
        window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      } else {
        triggerFileDownload(fullUrl, filename);
      }
      setFeedback(`PDF ready (${Math.max(1, Math.round(Number(res.data.size_bytes || 0) / 1024))} KB) — downloading to phone.`);
    } catch (err) {
      setFeedback(extractApiError(err, 'Could not generate PDF on server.'));
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadPhonePost = async (fmt: 'csv' | 'geojson') => {
    setDownloadingType(fmt);
    setFeedback(`Preparing live ${fmt.toUpperCase()} export for phone…`);
    try {
      const scenPayload = buildPhoneScenarioPayload();
      const res = await api.post(`/exports/${fmt}`, scenPayload, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: fmt === 'csv' ? 'text/csv;charset=utf-8' : 'application/geo+json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const fname = `sarathi_${scenPayload.city_id}_data.${fmt}`;
      triggerFileDownload(url, fname);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setFeedback(`${fname} downloaded to your phone.`);
    } catch (err) {
      setFeedback(extractApiError(err, `Failed exporting ${fmt.toUpperCase()}.`));
    } finally {
      setDownloadingType(null);
    }
  };

  const handleToggleSound = () => {
    const next = !state.sound_enabled;
    void sendAction(
      'set_sound',
      { enabled: next },
      next ? 'Desktop studio sound turned ON' : 'Desktop studio sound MUTED',
      (prev) => ({ ...prev, sound_enabled: next }),
    );
  };

  const handleCollapseNode = (node: RemoteNodeSummary) => {
    void sendAction(
      'collapse_node',
      { node_id: node.id, node_name: node.name },
      `Collapsing "${node.name}" on PC & zooming 3D camera…`,
      (prev) => ({
        ...prev,
        summary: { ...prev.summary, selected_node_id: node.id, selected_node_name: node.name },
      }),
    );
  };

  const handleCutLink = (node: RemoteNodeSummary) => {
    void sendAction(
      'cut_link',
      { node_id: node.id, node_name: node.name },
      `Cutting utility feeder links into "${node.name}" on PC…`,
      (prev) => ({
        ...prev,
        summary: { ...prev.summary, selected_node_id: node.id, selected_node_name: node.name },
      }),
    );
  };

  const handleRestoreNode = (node: RemoteNodeSummary) => {
    void sendAction(
      'restore_node',
      { node_id: node.id, node_name: node.name },
      `Restoring "${node.name}" online & reconnecting links on PC…`,
      (prev) => ({
        ...prev,
        summary: { ...prev.summary, selected_node_id: node.id, selected_node_name: node.name },
        restored_nodes: Array.from(new Set([...(prev.restored_nodes || []), node.id])),
      }),
    );
  };

  const showStudio = activeTab === 'all' || activeTab === 'studio';
  const showAssets = activeTab === 'all' || activeTab === 'assets';
  const showCascades = activeTab === 'all' || activeTab === 'cascades';
  const showDownloads = activeTab === 'all' || activeTab === 'downloads';

  const latestPcPdfHref = state.last_pdf_url
    ? state.last_pdf_url.startsWith('http')
      ? state.last_pdf_url
      : `${window.location.origin}${state.last_pdf_url}`
    : null;

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900 pb-20">
      {/* Sticky Master Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-white/95 backdrop-blur-md px-3.5 sm:px-5 pt-3 pb-2 shadow-sm space-y-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-white font-bold text-xs shadow-sm shrink-0">
                SR
              </span>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                S.A.R.A.T.H.I Master Portal
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold border shrink-0 ${
                  desktopConnected
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${desktopConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                {desktopConnected ? 'PC Paired' : 'Waiting'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              Session <code className="font-mono font-semibold text-slate-700">{sessionId}</code> · {state.city_name}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            data-testid="remote-sound-toggle"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition active:scale-95 shrink-0 ${
              state.sound_enabled
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                : 'bg-rose-50 text-rose-800 border-rose-300'
            }`}
          >
            {state.sound_enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span>{state.sound_enabled ? 'Sound On' : 'Sound Off'}</span>
          </button>
        </div>

        {/* Sticky Mission Tab Bar — stays visibly selected */}
        <div className="max-w-3xl mx-auto flex gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              ['all', 'All Controls'],
              ['studio', '3D & Disasters'],
              ['assets', `Collapse / Restore (${state.nodes.length})`],
              ['cascades', `Cut Links (${state.broken_links.length})`],
              ['downloads', 'Phone Downloads'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`remote-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold border transition ${
                activeTab === id
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {/* Live Breaking News Remote Control Banner if Alert is Active on PC */}
        {state.show_breaking_news && (
          <section className="rounded-2xl border-2 border-red-400 bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white p-3.5 shadow-lg space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                <span className="h-2.5 w-2.5 rounded-full bg-white animate-ping" />
                Breaking News Broadcast Active on PC
              </div>
              <span className="text-[11px] font-mono bg-black/30 px-2 py-0.5 rounded-full">LIVE</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="remote-exit-news-fullscreen"
                onClick={() =>
                  void sendAction(
                    'close_breaking_news',
                    { fullscreen: true },
                    'Closed Breaking News & entered Fullscreen 3D Studio on PC',
                    (prev) => ({ ...prev, show_breaking_news: false, is_fullscreen: true }),
                  )
                }
                className="rounded-xl bg-white text-slate-950 px-3 py-2 text-xs font-extrabold shadow-sm hover:bg-zinc-100 transition"
              >
                Exit Alert → Fullscreen 3D
              </button>
              <button
                type="button"
                onClick={() =>
                  void sendAction(
                    'close_breaking_news',
                    { fullscreen: false },
                    'Dismissed Breaking News alert on PC',
                    (prev) => ({ ...prev, show_breaking_news: false }),
                  )
                }
                className="rounded-xl bg-black/30 border border-white/35 text-white px-3 py-2 text-xs font-bold hover:bg-black/45 transition"
              >
                Dismiss Alert
              </button>
            </div>
          </section>
        )}

        {/* Live Feedback & PC Telemetry Summary Strip */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Radio className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void sendAction(
                    'restore_all',
                    {},
                    'Restored all facilities healthy across city',
                    (prev) => ({ ...prev, restored_nodes: [], explicit_failed_nodes: [] }),
                  )
                }
                className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-1.5 text-[11px] font-bold hover:bg-emerald-100 transition"
              >
                Restore All
              </button>
              <button
                type="button"
                onClick={() => void sendAction('open_studio', { route: '/twin' }, 'Switched PC directly to Krypton 3D Studio')}
                className="rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-800 transition"
              >
                Open 3D Studio
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="rounded-xl bg-rose-50 border border-rose-200/80 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-700">Destroyed / Down</div>
              <div className="text-lg font-extrabold text-rose-900 tabular-nums mt-0.5">
                {state.summary.nodes_failed}
                <span className="text-xs font-semibold text-rose-700">/{state.summary.total_nodes || state.nodes.length || 0}</span>
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">Links Cut</div>
              <div className="text-lg font-extrabold text-amber-950 tabular-nums mt-0.5">{state.broken_links.length}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Residents Hit</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {Number(state.summary.population_impacted || 0).toLocaleString()}
              </div>
            </div>
          </div>
        </section>

        {/* Studio Quick Controls + City + Camera Gimbal + Layers */}
        {showStudio && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-emerald-700" />
                  Live 3D Viewport, Theme & Camera Controls
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="remote-theme-btn"
                    onClick={() => {
                      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
                      void sendAction(
                        'set_theme',
                        { theme: nextTheme },
                        `Switched PC to ${nextTheme === 'dark' ? 'Night' : 'Light'} theme`,
                        (prev) => ({ ...prev, theme: nextTheme }),
                      );
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 transition ${
                      state.theme === 'dark'
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {state.theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-500" />}
                    {state.theme === 'dark' ? 'Night Active' : 'Light Active'}
                  </button>
                  <button
                    type="button"
                    data-testid="remote-fullscreen-btn"
                    onClick={() => {
                      const nextFs = !state.is_fullscreen;
                      void sendAction(
                        'toggle_fullscreen',
                        { enabled: nextFs },
                        nextFs ? 'Opened Fullscreen 3D Studio on PC' : 'Exited Fullscreen on PC',
                        (prev) => ({ ...prev, is_fullscreen: nextFs }),
                      );
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 transition ${
                      state.is_fullscreen
                        ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm ring-2 ring-emerald-400/50'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    {state.is_fullscreen ? 'Full 3D On' : 'Full 3D'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Select city model on desktop"
                  value={state.city_id}
                  onChange={(e) =>
                    void sendAction(
                      'set_city',
                      { city_id: e.target.value },
                      'Loading selected city model in PC Studio…',
                      (prev) => ({ ...prev, city_id: e.target.value }),
                    )
                  }
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    void sendAction(
                      'dry_reset',
                      {},
                      'Restored dry healthy city on PC Studio',
                      (prev) => ({
                        ...prev,
                        simulation_active: false,
                        show_breaking_news: false,
                        drone_active: false,
                        helicopters_active: false,
                      }),
                    )
                  }
                  className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Dry City Reset
                </button>
              </div>

              {/* Camera Presets + Drone + Chopper — highlighted when active */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                {CAMERA_PRESETS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    data-testid={`remote-cam-${cam.id}`}
                    onClick={() =>
                      void sendAction(
                        'set_camera',
                        { preset: cam.id },
                        `Camera set to ${cam.label}`,
                        (prev) => ({ ...prev, camera_preset: cam.id, drone_active: false }),
                      )
                    }
                    className={`rounded-lg px-2 py-2 text-[11px] font-bold border transition ${
                      state.camera_preset === cam.id
                        ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Camera className="h-3 w-3 inline mr-1" />
                    {cam.label}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="remote-drone-btn"
                  onClick={() => {
                    const next = !state.drone_active;
                    void sendAction(
                      'toggle_drone',
                      { enabled: next },
                      next ? 'Drone Flyover started on PC' : 'Drone Flyover paused',
                      (prev) => ({ ...prev, drone_active: next }),
                    );
                  }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold border transition ${
                    state.drone_active
                      ? 'bg-rose-700 text-white border-rose-800 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Plane className="h-3 w-3 inline mr-1" />
                  {state.drone_active ? 'Drone On' : 'Drone Tour'}
                </button>
                <button
                  type="button"
                  data-testid="remote-chopper-btn"
                  onClick={() => {
                    const next = !state.helicopters_active;
                    void sendAction(
                      'toggle_helicopters',
                      { enabled: next },
                      next ? 'Relief Choppers launched on PC' : 'Relief Choppers parked',
                      (prev) => ({ ...prev, helicopters_active: next }),
                    );
                  }}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold border transition ${
                    state.helicopters_active
                      ? 'bg-amber-600 text-white border-amber-800 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="h-3 w-3 inline mr-1" />
                  {state.helicopters_active ? 'Chopper On' : 'Chopper'}
                </button>
              </div>

              {/* Precision Phone Camera Gimbal (Zoom & Orbit PC 3D Camera) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                  <Crosshair className="h-3.5 w-3.5 text-emerald-700" />
                  3D Camera Nudge:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void sendAction('nudge_camera', { nudge: 'zoom_in' }, 'Zoomed 3D camera closer')}
                    className="rounded-lg bg-white border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ZoomIn className="h-3.5 w-3.5" /> Zoom In
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendAction('nudge_camera', { nudge: 'zoom_out' }, 'Zoomed 3D camera wider')}
                    className="rounded-lg bg-white border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ZoomOut className="h-3.5 w-3.5" /> Zoom Out
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendAction('nudge_camera', { nudge: 'rotate_left' }, 'Orbited 3D camera left')}
                    className="rounded-lg bg-white border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Orbit L
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendAction('nudge_camera', { nudge: 'rotate_right' }, 'Orbited 3D camera right')}
                    className="rounded-lg bg-white border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Orbit R
                  </button>
                </div>
              </div>

              {/* View Mode + 3D Layers + 1-Tap Protection Shield Optimizer */}
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {VIEW_MODES.map((vm) => (
                      <button
                        key={vm.id}
                        type="button"
                        data-testid={`remote-view-${vm.id}`}
                        onClick={() =>
                          void sendAction(
                            'set_view_mode',
                            { mode: vm.id },
                            `3D View switched to ${vm.label}`,
                            (prev) => ({ ...prev, view_mode: vm.id }),
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          state.view_mode === vm.id
                            ? vm.activeClass
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {vm.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid="remote-run-protection-btn"
                    onClick={() =>
                      void sendAction(
                        'run_protection',
                        { budget_usd_k: 160 },
                        'Activated $160k MILP Protection Shields in PC 3D Studio',
                        (prev) => ({ ...prev, view_mode: 'protected' }),
                      )
                    }
                    className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 shadow-sm active:scale-95"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Deploy $160k Shields
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {LAYER_PILLS.map((lp) => {
                    const active = state.layers?.[lp.id] ?? true;
                    return (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          void sendAction(
                            'toggle_layer',
                            { layer: lp.id },
                            `${lp.label} ${active ? 'hidden' : 'shown'} in 3D view`,
                            (prev) => ({
                              ...prev,
                              layers: { ...(prev.layers || {}), [lp.id]: !active },
                            }),
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold border transition ${
                          active
                            ? 'bg-slate-800 text-white border-slate-900'
                            : 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                        }`}
                      >
                        {lp.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 1-Tap Hazard Simulation Triggers — Highlights Active Hazard */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-rose-600" />
                Trigger Citywide Disaster on 3D Model
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HAZARDS.map((hz) => {
                  const Icon = hz.icon;
                  const isActive = state.simulation_active && state.hazard_type === hz.id;
                  return (
                    <button
                      key={hz.id}
                      type="button"
                      data-testid={`remote-hazard-${hz.id}`}
                      onClick={() =>
                        void sendAction(
                          'trigger_disaster',
                          { hazard_type: hz.id },
                          `Triggered ${hz.label} on desktop Krypton 3D Studio`,
                          (prev) => ({ ...prev, hazard_type: hz.id, simulation_active: true }),
                        )
                      }
                      className={`rounded-xl border p-2.5 text-left transition active:scale-95 ${
                        isActive ? hz.activeTone : hz.baseTone
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-bold text-xs">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{hz.label}</span>
                        </span>
                        {isActive && <span className="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-white/25">Active</span>}
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">{hz.short}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* Building Break-In, Collapse, Link Cutter & Facility Restore */}
        {showAssets && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-slate-800" />
                Facility Collapse, Cut Links &amp; Restore ({filteredNodes.length})
              </h2>
              <span className="text-[11px] text-slate-500">Every hit or restore zooms the PC 3D camera</span>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hospital, substation, pump, bridge…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {TYPE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSectorFilter(f.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
                    sectorFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
              {filteredNodes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                  {desktopConnected
                    ? 'No facilities matched this filter. Try "All Assets".'
                    : 'Waiting for desktop S.A.R.A.T.H.I Studio to stream city facilities…'}
                </div>
              ) : (
                filteredNodes.map((node) => {
                  const isSelected = state.summary.selected_node_id === node.id;
                  const sLower = (node.status || '').toLowerCase();
                  const isOffline = sLower === 'failed' || sLower === 'offline' || sLower === 'degraded';
                  return (
                    <div
                      key={node.id}
                      data-testid={`remote-node-${node.id}`}
                      className={`rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500/40'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">{node.name}</span>
                            {node.is_critical && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-700">
                                Critical
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {node.node_type.replace(/_/g, ' ')} · Serves {Number(node.population_served || 0).toLocaleString()} people ·{' '}
                            {node.dependents} downstream links
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusPillClass(node.status)}`}>
                          {readableStatus(node.status)}
                        </span>
                      </div>

                      {node.failure_reason && node.status !== 'operational' && (
                        <p className="mt-1.5 text-[11px] text-rose-700 bg-rose-50 border border-rose-200/70 rounded-lg px-2 py-1">
                          {node.failure_reason}
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                        {isOffline ? (
                          <button
                            type="button"
                            data-testid={`restore-btn-${node.id}`}
                            disabled={Boolean(busyAction)}
                            onClick={() => handleRestoreNode(node)}
                            className="col-span-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-60"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Restore Facility
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              data-testid={`collapse-btn-${node.id}`}
                              disabled={Boolean(busyAction)}
                              onClick={() => handleCollapseNode(node)}
                              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-2 text-[11px] font-bold inline-flex items-center justify-center gap-1 shadow-sm active:scale-95 disabled:opacity-60"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Collapse
                            </button>
                            <button
                              type="button"
                              data-testid={`cutlink-btn-${node.id}`}
                              disabled={Boolean(busyAction)}
                              onClick={() => handleCutLink(node)}
                              className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-2 text-[11px] font-bold inline-flex items-center justify-center gap-1 shadow-sm active:scale-95 disabled:opacity-60"
                            >
                              <Scissors className="h-3.5 w-3.5" />
                              Cut Links
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          data-testid={`focus-btn-${node.id}`}
                          disabled={Boolean(busyAction)}
                          onClick={() =>
                            void sendAction(
                              'focus_node',
                              { node_id: node.id },
                              `Focused 3D camera onto "${node.name}"`,
                              (prev) => ({
                                ...prev,
                                summary: { ...prev.summary, selected_node_id: node.id, selected_node_name: node.name },
                              }),
                            )
                          }
                          className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-2.5 py-2 text-[11px] font-bold inline-flex items-center justify-center gap-1 active:scale-95 disabled:opacity-60"
                        >
                          <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                          Focus 3D
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* Synced Feed: Destroyed Assets + Cut Links */}
        {showCascades && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-rose-600" />
              Live Destruction &amp; Cut Network Links
            </h2>

            {state.destroyed_nodes.length === 0 && state.broken_links.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                All critical buildings and feeder lines are currently healthy. Tap &ldquo;Collapse&rdquo; or trigger a hazard above to inspect cascades.
              </div>
            ) : (
              <div className="space-y-3">
                {state.destroyed_nodes.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-rose-800 mb-1.5">
                      Destroyed / Offline Facilities ({state.destroyed_nodes.length})
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {state.destroyed_nodes.map((dn) => (
                        <div
                          key={dn.id}
                          className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-bold text-rose-950">
                            <span className="truncate">{dn.name}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void sendAction('focus_node', { node_id: dn.id }, `Zoomed 3D camera onto ${dn.name}`)}
                                className="rounded-lg bg-white border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 hover:bg-slate-100"
                              >
                                Zoom 3D
                              </button>
                              <button
                                type="button"
                                data-testid={`destroyed-restore-${dn.id}`}
                                onClick={() => handleRestoreNode(dn)}
                                className="rounded-lg bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold hover:bg-emerald-700"
                              >
                                Restore
                              </button>
                            </div>
                          </div>
                          {dn.failure_reason && <div className="text-[11px] text-rose-800">{dn.failure_reason}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {state.broken_links.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-amber-900 mb-1.5 flex items-center gap-1">
                      <Unplug className="h-3.5 w-3.5" />
                      Cut / Disrupted Connections ({state.broken_links.length})
                    </div>
                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {state.broken_links.map((lk: RemoteBrokenLink) => (
                        <div
                          key={lk.edge_id}
                          data-testid={`broken-link-${lk.edge_id}`}
                          className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                            <span className="truncate">
                              {lk.source_name} <span className="text-rose-600 font-bold">✕→</span> {lk.target_name}
                            </span>
                            <span className="shrink-0 rounded-full bg-white border border-amber-300 px-2 py-0.5 text-[10px] font-bold capitalize text-amber-900">
                              {lk.dependency_type.replace(/_/g, ' ').toLowerCase()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Direct Phone PDF, CSV & GeoJSON Downloads */}
        {showDownloads && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3" data-testid="phone-downloads-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5 text-emerald-700" />
                Download PDF Report &amp; Live Data to Phone
              </h2>
              <span className="text-[11px] text-slate-500">Uses live synced city &amp; outages</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                data-testid="phone-download-pdf-btn"
                disabled={downloadingType !== null}
                onClick={handleDownloadPhonePdf}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-95 disabled:opacity-60"
              >
                {downloadingType === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                {downloadingType === 'pdf' ? 'Building PDF…' : 'Download PDF Report'}
              </button>
              <button
                type="button"
                data-testid="phone-download-csv-btn"
                disabled={downloadingType !== null}
                onClick={() => handleDownloadPhonePost('csv')}
                className="rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 px-3.5 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60"
              >
                {downloadingType === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-700" />}
                Export CSV Table
              </button>
              <button
                type="button"
                data-testid="phone-download-geojson-btn"
                disabled={downloadingType !== null}
                onClick={() => handleDownloadPhonePost('geojson')}
                className="rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 px-3.5 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60"
              >
                {downloadingType === 'geojson' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-sky-700" />}
                Export GeoJSON
              </button>
            </div>

            {phonePdf && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-emerald-950 truncate">{phonePdf.filename}</div>
                  <div className="text-[11px] text-emerald-800">
                    {Math.max(1, Math.round(phonePdf.sizeBytes / 1024))} KB executive brief ready
                  </div>
                </div>
                <a
                  href={phonePdf.url}
                  download={phonePdf.filename}
                  data-testid="phone-pdf-save-link"
                  className="shrink-0 rounded-lg bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold hover:bg-emerald-800"
                >
                  Save PDF
                </a>
              </div>
            )}

            {latestPcPdfHref && !phonePdf && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-slate-700">Latest PC PDF: {state.last_pdf_filename || 'Report.pdf'}</span>
                <a
                  href={latestPcPdfHref}
                  download={state.last_pdf_filename || 'SARATHI_Report.pdf'}
                  className="shrink-0 rounded-lg bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold"
                >
                  Download
                </a>
              </div>
            )}
          </section>
        )}

        <footer className="text-center text-[11px] text-slate-500 py-2">
          <Droplets className="h-3 w-3 inline mr-1 text-emerald-700" />
          <Zap className="h-3 w-3 inline mr-1 text-amber-600" />
          S.A.R.A.T.H.I Live Remote Controller — Synchronized with Desktop Krypton 3D Studio
        </footer>
      </main>
    </div>
  );
}
