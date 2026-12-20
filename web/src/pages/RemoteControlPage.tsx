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
  Droplets,
  Flame,
  Layers,
  Maximize2,
  Moon,
  Plane,
  Radio,
  RotateCcw,
  Scissors,
  Search,
  ShieldAlert,
  Sun,
  Unplug,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Zap,
  ZapOff,
} from 'lucide-react';
import {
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
  { id: 'flood', label: 'Heavy Rain & Flood', short: 'Rain & Surge', icon: CloudLightning, tone: 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100' },
  { id: 'coastal_tsunami', label: 'Coastal Tsunami', short: 'Sea Wall Breach', icon: Waves, tone: 'bg-cyan-50 border-cyan-200 text-cyan-800 hover:bg-cyan-100' },
  { id: 'cyclone', label: 'Severe Cyclone', short: '150 km/h Wind', icon: Wind, tone: 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100' },
  { id: 'earthquake', label: 'Major Earthquake', short: 'Seismic Collapse', icon: AlertTriangle, tone: 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100' },
  { id: 'grid_failure', label: 'Grid Trip', short: 'Blackout Cascade', icon: ZapOff, tone: 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100' },
];

const CAMERA_PRESETS = [
  { id: 'ANGLE', label: 'Angle 3D' },
  { id: 'TOP', label: 'Top Map' },
  { id: 'LOWLAND', label: 'Street' },
  { id: 'HORIZON', label: 'Sky View' },
];

const TYPE_FILTERS = [
  { id: 'all', label: 'All Assets' },
  { id: 'hospital', label: 'Hospitals' },
  { id: 'substation', label: 'Power' },
  { id: 'water', label: 'Water' },
  { id: 'bridge', label: 'Bridges' },
  { id: 'telecom', label: 'Telecom' },
  { id: 'fuel', label: 'Fuel' },
];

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

function matchesSector(nodeType: string, filter: string): boolean {
  const t = nodeType.toLowerCase();
  if (filter === 'all') return true;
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

export default function RemoteControlPage() {
  const { sessionId: paramSessionId } = useParams<{ sessionId?: string }>();
  const sessionId = useMemo(
    () => (paramSessionId || localStorage.getItem('sarathi_remote_session') || 'sarathi-live').replace(/[^a-zA-Z0-9_-]/g, ''),
    [paramSessionId],
  );

  const [state, setState] = useState<RemoteDesktopState>(INITIAL_STATE);
  const [desktopConnected, setDesktopConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>('Connecting to desktop Krypton 3D Studio…');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const autoDirectedRef = useRef(false);

  const sendAction = useCallback(
    async (action: string, payload: Record<string, unknown> = {}, notice?: string) => {
      setBusyAction(action + ':' + String(payload.node_id || payload.hazard_type || payload.city_id || ''));
      try {
        const res = await sendRemoteCommand(sessionId, action, payload);
        setDesktopConnected(res.desktop_connected);
        if (notice) setFeedback(notice);
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Command failed to reach desktop');
      } finally {
        window.setTimeout(() => setBusyAction(null), 250);
      }
    },
    [sessionId],
  );

  // Automatically direct desktop PC into Krypton 3D Studio ONLY when opened via QR scan (?scan=1)
  useEffect(() => {
    if (autoDirectedRef.current) return;
    autoDirectedRef.current = true;
    const isScan =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('scan') === '1';
    if (!isScan) {
      setFeedback('Connected to session — tap Open 3D Studio or any control below.');
      return;
    }
    void sendRemoteCommand(sessionId, 'connect', { route: '/twin' })
      .then((res) => {
        setDesktopConnected(res.desktop_connected);
        setFeedback(
          res.desktop_connected
            ? 'Paired! Desktop automatically opened Krypton 3D Studio.'
            : 'Portal armed — open S.A.R.A.T.H.I on PC to sync live.',
        );
      })
      .catch(() => {
        setFeedback('Could not reach backend server yet.');
      });
  }, [sessionId]);

  // Continuous live polling for desktop telemetry, collapsed assets & severed links
  useEffect(() => {
    let alive = true;
    const pollOnce = async () => {
      try {
        const data = await pollRemoteAsMobile(sessionId);
        if (!alive) return;
        setDesktopConnected(data.desktop_connected);
        if (data.state) {
          setState((prev) => ({
            ...prev,
            ...data.state,
            summary: { ...prev.summary, ...(data.state.summary || {}) },
            nodes: Array.isArray(data.state.nodes) ? data.state.nodes : prev.nodes,
            destroyed_nodes: Array.isArray(data.state.destroyed_nodes) ? data.state.destroyed_nodes : prev.destroyed_nodes,
            broken_links: Array.isArray(data.state.broken_links) ? data.state.broken_links : prev.broken_links,
          }));
        }
      } catch {
        // Keep last state during brief network switches
      }
    };
    void pollOnce();
    const timer = window.setInterval(() => {
      void pollOnce();
    }, 750);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [sessionId]);

  const filteredNodes = useMemo<RemoteNodeSummary[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.nodes.filter((n) => {
      if (!matchesSector(n.node_type, sectorFilter)) return false;
      if (!q) return true;
      return n.name.toLowerCase().includes(q) || n.node_type.toLowerCase().includes(q);
    });
  }, [state.nodes, sectorFilter, searchQuery]);

  const handleToggleSound = () => {
    const next = !state.sound_enabled;
    setState((prev) => ({ ...prev, sound_enabled: next }));
    void sendAction('set_sound', { enabled: next }, next ? 'Desktop studio sound turned ON' : 'Desktop studio sound MUTED');
  };

  const handleCollapseNode = (node: RemoteNodeSummary) => {
    void sendAction(
      'collapse_node',
      { node_id: node.id, node_name: node.name },
      `Collapsing "${node.name}" on PC & zooming 3D camera…`,
    );
  };

  const handleCutLink = (node: RemoteNodeSummary) => {
    void sendAction(
      'cut_link',
      { node_id: node.id, node_name: node.name },
      `Cutting utility feeder links into "${node.name}" on PC…`,
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900 pb-20">
      {/* Sticky Master Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-white/95 backdrop-blur-md px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-white font-bold text-xs shadow-sm">
                SR
              </span>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                S.A.R.A.T.H.I Master Portal
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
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
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition active:scale-95 ${
              state.sound_enabled
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                : 'bg-rose-50 text-rose-800 border-rose-300'
            }`}
          >
            {state.sound_enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span>{state.sound_enabled ? 'Sound On' : 'Sound Off'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {/* Live Feedback & PC Studio Status Strip */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Radio className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => void sendAction('open_studio', { route: '/twin' }, 'Switched PC directly to Krypton 3D Studio')}
              className="rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-800 transition"
            >
              Open 3D Studio on PC
            </button>
          </div>

          {/* Live Impact Counters Synced From Desktop */}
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

        {/* Studio Quick Controls + City & Camera */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-emerald-700" />
              Live 3D Viewport & City Switcher
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void sendAction(
                    'set_theme',
                    { theme: state.theme === 'dark' ? 'light' : 'dark' },
                    `Switched desktop to ${state.theme === 'dark' ? 'Light' : 'Night'} theme`,
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
              >
                {state.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {state.theme === 'dark' ? 'Light' : 'Night'}
              </button>
              <button
                type="button"
                onClick={() =>
                  void sendAction(
                    'toggle_fullscreen',
                    {},
                    'Toggled Krypton 3D Studio fullscreen on PC',
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Full 3D
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="Select city model on desktop"
              value={state.city_id}
              onChange={(e) =>
                void sendAction('set_city', { city_id: e.target.value }, `Loading selected city model in PC Studio…`)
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
              onClick={() => void sendAction('dry_reset', {}, 'Restoring dry healthy city on PC Studio…')}
              className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Dry City Reset
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
            {CAMERA_PRESETS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => void sendAction('set_camera', { preset: cam.id }, `Camera set to ${cam.label}`)}
                className={`rounded-lg px-2 py-2 text-[11px] font-semibold border transition ${
                  state.camera_preset === cam.id
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Camera className="h-3 w-3 inline mr-1" />
                {cam.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void sendAction('toggle_drone', {}, 'Toggled 3D Drone flyover on PC')}
              className="rounded-lg px-2 py-2 text-[11px] font-semibold border bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            >
              <Plane className="h-3 w-3 inline mr-1" />
              Drone Tour
            </button>
            <button
              type="button"
              onClick={() => void sendAction('toggle_helicopters', {}, 'Toggled Relief Helicopter wing on PC')}
              className="rounded-lg px-2 py-2 text-[11px] font-semibold border bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            >
              <Layers className="h-3 w-3 inline mr-1" />
              Chopper
            </button>
          </div>
        </section>

        {/* 1-Tap Hazard Simulation Triggers */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-rose-600" />
            Trigger Citywide Disaster on 3D Model
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {HAZARDS.map((hz) => {
              const Icon = hz.icon;
              return (
                <button
                  key={hz.id}
                  type="button"
                  onClick={() =>
                    void sendAction(
                      'trigger_disaster',
                      { hazard_type: hz.id },
                      `Triggered ${hz.label} on desktop Krypton 3D Studio`,
                    )
                  }
                  className={`rounded-xl border p-2.5 text-left transition active:scale-95 ${hz.tone}`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{hz.label}</span>
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">{hz.short}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Building Break-In, Collapse & Link Cutter */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-slate-800" />
              Building Collapse & Utility Break-In ({filteredNodes.length})
            </h2>
            <span className="text-[11px] text-slate-500">Tap Collapse to zoom desktop camera onto building</span>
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

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-0.5">
            {filteredNodes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                {desktopConnected
                  ? 'No facilities matched this filter. Try "All Assets".'
                  : 'Waiting for desktop S.A.R.A.T.H.I Studio to stream city facilities…'}
              </div>
            ) : (
              filteredNodes.map((node) => {
                const isSelected = state.summary.selected_node_id === node.id;
                return (
                  <div
                    key={node.id}
                    data-testid={`remote-node-${node.id}`}
                    className={`rounded-xl border p-3 transition ${
                      isSelected ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/60'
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

                    <div className="grid grid-cols-2 gap-2 mt-2.5">
                      <button
                        type="button"
                        data-testid={`collapse-btn-${node.id}`}
                        disabled={Boolean(busyAction)}
                        onClick={() => handleCollapseNode(node)}
                        className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-60"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Collapse Building
                      </button>
                      <button
                        type="button"
                        data-testid={`cutlink-btn-${node.id}`}
                        disabled={Boolean(busyAction)}
                        onClick={() => handleCutLink(node)}
                        className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-60"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        Cut Utility Links
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Synced Feed: Destroyed Assets + Cut Links */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-rose-600" />
            Live Destruction & Cut Network Links
          </h2>

          {state.destroyed_nodes.length === 0 && state.broken_links.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              All critical buildings and feeder lines are currently healthy. Tap &ldquo;Collapse Building&rdquo; or trigger a hazard above to inspect cascades.
            </div>
          ) : (
            <div className="space-y-3">
              {state.destroyed_nodes.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-rose-800 mb-1.5">
                    Destroyed / Offline Facilities ({state.destroyed_nodes.length})
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {state.destroyed_nodes.map((dn) => (
                      <button
                        key={dn.id}
                        type="button"
                        onClick={() => void sendAction('focus_node', { node_id: dn.id }, `Zoomed 3D camera onto ${dn.name}`)}
                        className="w-full text-left rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 hover:bg-rose-100/70 transition"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-rose-950">
                          <span className="truncate">{dn.name}</span>
                          <span className="text-[10px] underline shrink-0 ml-2">Zoom 3D</span>
                        </div>
                        {dn.failure_reason && <div className="text-[11px] text-rose-800 mt-0.5">{dn.failure_reason}</div>}
                      </button>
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

        <footer className="text-center text-[11px] text-slate-500 py-2">
          <Droplets className="h-3 w-3 inline mr-1 text-emerald-700" />
          <Zap className="h-3 w-3 inline mr-1 text-amber-600" />
          S.A.R.A.T.H.I Live Remote Controller — Synchronized with Desktop Krypton 3D Studio
        </footer>
      </main>
    </div>
  );
}
