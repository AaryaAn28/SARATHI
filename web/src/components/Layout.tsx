import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Box,
  BrainCircuit,
  CheckCircle2,
  Database,
  Flame,
  GitBranch,
  GraduationCap,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  Menu,
  Moon,
  RefreshCw,
  Sliders,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import {
  api,
  getOrCreateRemoteSessionId,
  pollRemoteAsDesktop,
  publishRemoteState,
} from '../lib/api';
import { formatShortTime, plainAuditAction, plainCityShortName } from '../lib/plainLabels';
import { soundEngine } from '../lib/soundEngine';
import { useStudioStore } from '../stores/studioStore';
import { BrandEmblem, CyberLoadingOverlay } from './CyberHudPrimitives';
import { SquashToggle } from './SquashToggle';
import { CheckmarkDraw } from './motion';

const NAV_GROUPS = [
  {
    group: '1. Start & 3D Studio',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutDashboard, summary: 'Simple dashboard: choose a city or upload a map, test a disaster, and see impacts.' },
      { to: '/upload-studio', label: 'Upload & Build 3D', icon: Upload, summary: 'Check dataset requirements and build your own uploaded city straight in Krypton Studio.' },
      { to: '/twin', label: 'Krypton Studio', icon: Box, summary: 'Full-canvas 3D city studio with fullscreen glassmorphism dock, live video, lightning rain, and beach shoreline.' },
      { to: '/districts', label: 'District Focus', icon: Database, summary: 'Pick an independent district area or custom map bounds to build in 3D.' },
      { to: '/datasets', label: 'City Data & Maps', icon: Database, summary: 'Browse real maps, elevation, floods, and weather datasets powering the city.' },
    ],
  },
  {
    group: '2. What Breaks Next',
    items: [
      { to: '/graph', label: 'Asset Connections', icon: GitBranch, summary: 'See how electricity, water, roads, telecom, and hospitals rely on each other.' },
      { to: '/cascade', label: 'Disaster Simulator', icon: Flame, summary: 'Adjust flood height, rain & storm winds to trace step-by-step disruptions.' },
      { to: '/ai', label: 'AI Risk Forecaster', icon: BrainCircuit, summary: 'Check which facilities AI flags as high risk, plus technical accuracy benchmarks.' },
    ],
  },
  {
    group: '3. Solutions & Reports',
    items: [
      { to: '/optimize', label: 'Protection Planner', icon: Sliders, summary: 'Find the best barriers & backup generators within your emergency budget.' },
      { to: '/impact', label: 'People & Reports', icon: Users, summary: 'See citizen impact, storm confidence ranges, and export PDF, CSV, or 3D packs.' },
    ],
  },
];

function SwipeableToast({
  children,
  onDismiss,
  className,
  role,
}: {
  children: React.ReactNode;
  onDismiss: () => void;
  className: string;
  role: 'alert' | 'status';
}) {
  const [dragX, setDragX] = useState(0);
  const startRef = useRef<{ x: number; active: boolean }>({ x: 0, active: false });

  return (
    <div
      role={role}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement)?.closest('button,a')) return;
        startRef.current = { x: e.clientX, active: true };
      }}
      onPointerMove={(e) => {
        if (!startRef.current.active) return;
        const dx = e.clientX - startRef.current.x;
        if (dx > -12) setDragX(Math.max(0, dx));
      }}
      onPointerUp={() => {
        if (!startRef.current.active) return;
        startRef.current.active = false;
        if (dragX > 65) {
          onDismiss();
        } else {
          setDragX(0);
        }
      }}
      onPointerCancel={() => {
        startRef.current.active = false;
        setDragX(0);
      }}
      style={{
        transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
        opacity: dragX > 0 ? Math.max(0.25, 1 - dragX / 150) : 1,
        touchAction: 'pan-y',
      }}
      className={`${className} select-none cursor-grab active:cursor-grabbing`}
    >
      {children}
    </div>
  );
}

export function Layout() {
  const {
    theme,
    toggleTheme,
    soundEnabled,
    toggleSound,
    expertMode,
    toggleExpertMode,
    cities,
    activeCityId,
    setActiveCityId,
    deleteCustomCity,
    simulation,
    optimization,
    activeStepFilter,
    activeSequenceState,
    twinViewMode,
    scenario,
    runSimulation,
    bootstrapping,
    loadingTwin,
    loadingSimulation,
    autoPdfCaptureActive,
    tasks,
    dismissTask,
    errorBanner,
    dismissError,
    runsHistory,
    fetchRunsHistory,
    replayRun,
  } = useStudioStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [headerCompact, setHeaderCompact] = useState(false);
  const isLight = theme === 'light';

  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockFromGesture();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    soundEngine.setInStudio(location.pathname === '/twin');
  }, [location.pathname]);

  const [mobileRemoteConnected, setMobileRemoteConnected] = useState(false);
  const remoteSessionId = React.useMemo(() => getOrCreateRemoteSessionId(), []);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const pushDesktopRemoteSnapshot = React.useCallback(
    async (extraAck?: Record<string, unknown> | null) => {
      try {
        const s = useStudioStore.getState();
        const curTwin = s.twin;
        const curSim = s.simulation;
        const activeCityObj = s.cities.find((c) => c.city_id === s.activeCityId);
        const nodeMap = new Map((curTwin?.nodes || []).map((n) => [n.node_id, n]));
        const outCount: Record<string, number> = {};
        for (const e of curTwin?.edges || []) {
          outCount[e.source] = (outCount[e.source] || 0) + 1;
        }
        const sortedNodes = [...(curTwin?.nodes || [])].sort((a, b) => {
          const sa = curSim?.node_states?.[a.node_id]?.status === 'FAILED' ? 0 : (a.criticality_weight >= 1.5 ? 1 : 2);
          const sb = curSim?.node_states?.[b.node_id]?.status === 'FAILED' ? 0 : (b.criticality_weight >= 1.5 ? 1 : 2);
          if (sa !== sb) return sa - sb;
          return (b.population_served || 0) - (a.population_served || 0);
        });
        const compactNodes = sortedNodes.slice(0, 80).map((n) => {
          const st = curSim?.node_states?.[n.node_id];
          return {
            id: n.node_id,
            name: n.name,
            node_type: n.sector || 'facility',
            status: String(st?.status || 'OPERATIONAL').toLowerCase(),
            dependents: outCount[n.node_id] || 0,
            population_served: n.population_served || 0,
            failure_reason: st?.causal_reason || '',
            is_critical: n.criticality_weight >= 1.5,
          };
        });
        const destroyedNodes = (curTwin?.nodes || [])
          .filter((n) => {
            const status = curSim?.node_states?.[n.node_id]?.status;
            return status === 'FAILED' || status === 'DEGRADED';
          })
          .slice(0, 60)
          .map((n) => {
            const st = curSim?.node_states?.[n.node_id];
            return {
              id: n.node_id,
              name: n.name,
              node_type: n.sector || 'facility',
              status: String(st?.status || 'FAILED').toLowerCase(),
              dependents: outCount[n.node_id] || 0,
              population_served: n.population_served || 0,
              failure_reason: st?.causal_reason || '',
              is_critical: n.criticality_weight >= 1.5,
            };
          });
        const brokenLinks = (curTwin?.edges || [])
          .filter((e) => {
            const ss = curSim?.node_states?.[e.source]?.status;
            const ts = curSim?.node_states?.[e.target]?.status;
            return ss === 'FAILED' || ts === 'FAILED' || ss === 'DEGRADED';
          })
          .slice(0, 60)
          .map((e) => ({
            edge_id: e.edge_id || `${e.source}->${e.target}`,
            source: e.source,
            source_name: nodeMap.get(e.source)?.name || e.source,
            target: e.target,
            target_name: nodeMap.get(e.target)?.name || e.target,
            dependency_type: e.dependency_type || 'utility',
            status: 'severed',
          }));

        const selNode = s.selectedNodeId ? nodeMap.get(s.selectedNodeId) : null;
        const liveStudio = ((window as any).__sarathiStudioLive || {}) as Record<string, any>;
        const viewFallback =
          s.twinViewMode === 'ai_risk'
            ? 'ai'
            : s.twinViewMode === 'after_opt'
              ? 'protected'
              : s.twinViewMode === 'recovery'
                ? 'recovery'
                : 'damage';
        const res = await publishRemoteState(remoteSessionId, {
          city_id: s.activeCityId,
          city_name: activeCityObj?.name || curTwin?.city_name || s.activeCityId,
          route: pathnameRef.current,
          sound_enabled: s.soundEnabled,
          theme: s.theme,
          is_fullscreen: document.body.classList.contains('sarathi-studio-fullscreen'),
          hazard_type: s.scenario.hazard_type,
          simulation_active: Boolean(curSim),
          camera_preset: String(liveStudio.camera_preset || 'ANGLE'),
          view_mode: String(liveStudio.view_mode || viewFallback),
          drone_active: Boolean(liveStudio.drone_active),
          helicopters_active: Boolean(liveStudio.helicopters_active),
          show_breaking_news: Boolean(liveStudio.show_breaking_news),
          layers: liveStudio.layers || { buildings: true, roads: true, flood: true, rain: true, links: true },
          restored_nodes: s.scenario.restored_nodes || [],
          explicit_failed_nodes: s.scenario.explicit_failed_nodes || [],
          last_pdf_url: s.lastPdfReport?.url || null,
          last_pdf_filename: s.lastPdfReport?.filename || null,
          summary: {
            nodes_failed: curSim?.summary?.failed_nodes_count ?? destroyedNodes.length,
            total_nodes: curSim?.summary?.total_nodes ?? (curTwin?.nodes?.length || 0),
            population_impacted: curSim?.summary?.estimated_people_affected ?? 0,
            selected_node_id: s.selectedNodeId,
            selected_node_name: selNode?.name || null,
          },
          nodes: compactNodes,
          destroyed_nodes: destroyedNodes,
          broken_links: brokenLinks,
          last_ack: extraAck ?? undefined,
        });
        setMobileRemoteConnected(Boolean(res.mobile_connected));
      } catch {
        // Ignore transient offline errors
      }
    },
    [remoteSessionId],
  );

  // Publish live state whenever city, simulation, sound, theme, selection, route, or studio live flags change
  const { twin: _rmTwin, simulation: _rmSim, activeCityId: _rmCity, selectedNodeId: _rmSel, theme: _rmTheme, twinViewMode: _rmViewMode, lastPdfReport: _rmPdf } = useStudioStore();
  useEffect(() => {
    void pushDesktopRemoteSnapshot();
  }, [
    pushDesktopRemoteSnapshot,
    _rmTwin?.city_slug,
    _rmSim?.scenario_id,
    _rmSim?.summary?.failed_nodes_count,
    _rmCity,
    _rmSel,
    _rmTheme,
    _rmViewMode,
    _rmPdf?.url,
    soundEnabled,
    location.pathname,
  ]);

  useEffect(() => {
    const onStudioSync = () => {
      void pushDesktopRemoteSnapshot();
    };
    window.addEventListener('sarathi-studio-sync', onStudioSync);
    return () => window.removeEventListener('sarathi-studio-sync', onStudioSync);
  }, [pushDesktopRemoteSnapshot]);

  // Continuous poll for incoming Mobile Master Portal commands + 2s state heartbeat
  useEffect(() => {
    let alive = true;
    let tick = 0;
    const poll = async () => {
      try {
        const res = await pollRemoteAsDesktop(remoteSessionId);
        if (!alive) return;
        setMobileRemoteConnected(Boolean(res.mobile_connected));
        if (res.commands.length > 0) {
          for (const cmd of res.commands) {
            const s = useStudioStore.getState();
            const act = cmd.action;
            const pl = (cmd.payload || {}) as Record<string, any>;
            if (act === 'connect' || act === 'open_studio') {
              const target = typeof pl.route === 'string' && pl.route.startsWith('/') ? pl.route : '/twin';
              if (pathnameRef.current !== target) navigateRef.current(target);
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
            } else if (act === 'set_sound') {
              s.setSoundEnabled(Boolean(pl.enabled));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
            } else if (act === 'set_theme') {
              s.setTheme(pl.theme === 'dark' ? 'dark' : 'light');
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
            } else if (act === 'set_city' && pl.city_id) {
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              await s.setActiveCityId(String(pl.city_id));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, city_id: String(pl.city_id) });
            } else if (act === 'collapse_node' && pl.node_id) {
              const nid = String(pl.node_id);
              const nextSc = {
                ...s.scenario,
                city_id: s.activeCityId,
                name: `Mobile Collapse: ${String(pl.node_name || nid)}`,
                hazard_type: 'custom_outage' as const,
                flood_water_level_m: 0,
                flood_depth_surge_m: 0,
                wind_gust_kmh: 25,
                rainfall_mm_24h: 0,
                explicit_failed_nodes: Array.from(new Set([...(s.scenario.explicit_failed_nodes || []), nid])),
                restored_nodes: (s.scenario.restored_nodes || []).filter((id) => id !== nid),
              };
              s.setScenario(nextSc);
              s.setSelectedNodeId(nid);
              s.setTwinViewMode('cascade');
              s.setActiveStepFilter('all');
              useStudioStore.setState({ activeSequenceState: 5 });
              const detail = { action: 'focus_node', node_id: nid, dry_collapse: true, ts: Date.now() };
              try {
                window.sessionStorage.setItem('sarathi_pending_remote_cmd', JSON.stringify(detail));
              } catch {
                // ignore
              }
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              await s.runSimulation(nextSc);
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail }));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, node_id: nid });
            } else if (act === 'cut_link' && pl.node_id) {
              const nid = String(pl.node_id);
              const curTwin = s.twin;
              const upstream = curTwin ? curTwin.edges.filter((e) => e.target === nid).map((e) => e.source) : [];
              const failTargets = upstream.length > 0 ? upstream.slice(0, 4) : [nid];
              const nextSc = {
                ...s.scenario,
                city_id: s.activeCityId,
                name: `Severed Utility Links: ${String(pl.node_name || nid)}`,
                hazard_type: 'custom_outage' as const,
                flood_water_level_m: 0,
                flood_depth_surge_m: 0,
                wind_gust_kmh: 25,
                rainfall_mm_24h: 0,
                explicit_failed_nodes: Array.from(new Set([...(s.scenario.explicit_failed_nodes || []), ...failTargets])),
                restored_nodes: (s.scenario.restored_nodes || []).filter((id) => id !== nid && !failTargets.includes(id)),
              };
              s.setScenario(nextSc);
              s.setSelectedNodeId(nid);
              s.setTwinViewMode('cascade');
              s.setActiveStepFilter('all');
              useStudioStore.setState({ activeSequenceState: 5 });
              const detail = { action: 'focus_node', node_id: nid, dry_collapse: true, ts: Date.now() };
              try {
                window.sessionStorage.setItem('sarathi_pending_remote_cmd', JSON.stringify(detail));
              } catch {
                // ignore
              }
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              await s.runSimulation(nextSc);
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail }));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, node_id: nid });
            } else if (act === 'restore_node' && pl.node_id) {
              const nid = String(pl.node_id);
              const curTwin = s.twin;
              const upstream = curTwin ? curTwin.edges.filter((e) => e.target === nid).map((e) => e.source) : [];
              const clearSet = new Set([nid, ...upstream]);
              const nextSc = {
                ...s.scenario,
                city_id: s.activeCityId,
                name: `Restored Facility: ${String(pl.node_name || nid)}`,
                explicit_failed_nodes: (s.scenario.explicit_failed_nodes || []).filter((id) => !clearSet.has(id)),
                restored_nodes: Array.from(new Set([...(s.scenario.restored_nodes || []), nid, ...upstream])),
              };
              s.setScenario(nextSc);
              s.setSelectedNodeId(nid);
              s.setTwinViewMode('cascade');
              s.setActiveStepFilter('all');
              useStudioStore.setState({ activeSequenceState: 5 });
              const detail = { action: 'focus_node', node_id: nid, dry_collapse: false, ts: Date.now() };
              try {
                window.sessionStorage.setItem('sarathi_pending_remote_cmd', JSON.stringify(detail));
              } catch {
                // ignore
              }
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              await s.runSimulation(nextSc);
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail }));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, node_id: nid });
            } else if (act === 'restore_all') {
              const nextSc = {
                ...s.scenario,
                city_id: s.activeCityId,
                explicit_failed_nodes: [],
                restored_nodes: [],
              };
              s.setScenario(nextSc);
              s.resetScenarioToPreset();
              const detail = { action: 'dry_reset', ts: Date.now() };
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail }));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
            } else if (act === 'run_protection') {
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              await s.runOptimization(Number(pl.budget_usd_k || 160));
              s.setTwinViewMode('after_opt');
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail: { action: 'set_view_mode', mode: 'protected', ts: Date.now() } }));
              await pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
            } else {
              const detail = { action: act, ...pl, ts: Date.now() };
              try {
                window.sessionStorage.setItem('sarathi_pending_remote_cmd', JSON.stringify(detail));
              } catch {
                // ignore
              }
              if (pathnameRef.current !== '/twin') navigateRef.current('/twin');
              window.dispatchEvent(new CustomEvent('sarathi-remote-cmd', { detail }));
              window.setTimeout(() => {
                void pushDesktopRemoteSnapshot({ command_id: cmd.id, action: act, status: 'ok' });
              }, 110);
            }
          }
          await pushDesktopRemoteSnapshot();
        } else {
          tick += 1;
          if (tick % 3 === 0) {
            await pushDesktopRemoteSnapshot();
          }
        }
      } catch {
        // Silent retry
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 700);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [remoteSessionId, pushDesktopRemoteSnapshot]);

  const handleThemeInkWipe = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const xPct = ((r.left + r.width / 2) / window.innerWidth) * 100;
    const yPct = ((r.top + r.height / 2) / window.innerHeight) * 100;
    document.documentElement.style.setProperty('--wipe-x', `${xPct}%`);
    document.documentElement.style.setProperty('--wipe-y', `${yPct}%`);
    const docAny = document as any;
    if (typeof docAny.startViewTransition === 'function') {
      docAny.startViewTransition(() => toggleTheme());
    } else {
      toggleTheme();
    }
  };

  const allItems = NAV_GROUPS.flatMap((g) => g.items);
  const currentNav = allItems.find((i) => i.to === location.pathname)?.label || 'S.A.R.A.T.H.I — CASCADETWIN';
  const taskList = Object.values(tasks).slice(0, 2);
  const hasRunningTask = taskList.some((t) => t.status === 'RUNNING');

  useEffect(() => {
    if (!errorBanner) return;
    const t = window.setTimeout(() => dismissError(), 5500);
    return () => window.clearTimeout(t);
  }, [errorBanner, dismissError]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!hasRunningTask) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasRunningTask]);

  const openAuditModal = async () => {
    setAuditOpen(true);
    setLoadingAudit(true);
    try {
      const [provRes] = await Promise.all([api.get('/provenance'), fetchRunsHistory()]);
      setAuditEvents(provRes.data?.events || []);
    } catch {
      // handled cleanly
    } finally {
      setLoadingAudit(false);
    }
  };

  return (
    <div className={`flex w-full h-screen overflow-hidden relative ${isLight ? 'ct-bg-light' : 'ct-bg-dark'}`}>
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Compact Editorial Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-56 lg:w-[236px] shrink-0 flex flex-col transition-transform duration-300 lg:translate-x-0 lg:static h-full ${
          isLight ? 'ct-sidebar-light' : 'ct-sidebar-dark'
        } ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        <div
          className={`flex items-center justify-between px-4 py-3.5 border-b ${
            isLight ? 'border-slate-200 bg-white' : 'border-white/12 bg-[#050507]'
          }`}
        >
          <Link to="/overview" className="flex items-center gap-2.5 min-w-0">
            <BrandEmblem size={30} />
            <div className="min-w-0">
              <div className="font-display text-xs tracking-wide truncate">S.A.R.A.T.H.I</div>
              <div className="font-display text-[8.5px] font-bold uppercase tracking-[0.14em] text-[#14532D] dark:text-zinc-300 truncate">
                City Resilience
              </div>
            </div>
          </Link>
          <button type="button" aria-label="Close sidebar" className="lg:hidden p-1.5 opacity-75" onClick={() => setSidebarOpen(false)}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-1.5">
              <div className="font-display px-3 text-[9px] font-bold uppercase tracking-[0.14em] opacity-55">{grp.group}</div>
              <div className="space-y-1">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={item.summary}
                      onClick={() => setSidebarOpen(false)}
                      className={`font-display flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-[11px] font-medium tracking-wide transition-all hover:translate-x-0.5 ${
                        active
                          ? isLight
                            ? 'bg-[#1E6B47] text-white font-semibold shadow-sm'
                            : 'bg-white text-[#050507] font-semibold shadow-[0_0_20px_rgba(255,255,255,0.28)]'
                          : isLight
                            ? 'text-slate-700 hover:bg-slate-100 hover:text-[#14532D]'
                            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`p-3.5 border-t space-y-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-white/12 bg-[#050507]'}`}>
          <div className="font-display flex items-center justify-between text-[9px] uppercase tracking-wider opacity-70 font-bold">
            <span>City Impact Now</span>
            <span
              key={loadingSimulation ? 'run' : 'ok'}
              className={`w-2 h-2 rounded-full ct-badge-pop ${loadingSimulation ? 'bg-amber-400' : 'bg-emerald-500'}`}
            />
          </div>
          {loadingTwin || !simulation ? (
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-10 ct-skeleton" />
              <div className="h-10 ct-skeleton" />
            </div>
          ) : (() => {
            const isDryState = activeSequenceState === 1 || (twinViewMode === 'cascade' && activeStepFilter === -1);
            const isProtectedView =
              (twinViewMode === 'after_opt' || activeSequenceState === 6 || activeSequenceState === 7) &&
              optimization?.optimized_simulation;
            const isRecoveryView = twinViewMode === 'recovery' || activeStepFilter === 'recovery' || activeSequenceState === 8;
            const activeSummary = isProtectedView ? optimization.optimized_simulation.summary : simulation.summary;
            const failedNow = isDryState ? 0 : activeSummary.failed_nodes_count;
            const peopleNow = isDryState ? 0 : activeSummary.estimated_people_affected;
            return (
              <div className="space-y-1.5">
                <div className="text-[9px] font-semibold uppercase tracking-wider text-emerald-500 dark:text-[#E4E4E7]">
                  {isDryState
                    ? 'State 1: Dry Normal'
                    : isRecoveryView
                      ? 'State 8: Recovery'
                      : isProtectedView
                        ? 'Protected Plan Active'
                        : `Peak Disaster State`}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="ct-surface-sub p-2">
                    <div className="text-[9px] opacity-65">Facilities Down</div>
                    <div className={`font-mono font-bold ${failedNow === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {failedNow}/{activeSummary.total_nodes}
                    </div>
                  </div>
                  <div className="ct-surface-sub p-2">
                    <div className="text-[9px] opacity-65">People Hit</div>
                    <div className="font-mono font-bold text-[#0F766E] dark:text-[#E4E4E7]">
                      {(peopleNow / 1000).toFixed(0)}k
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </aside>

      <div className="w-full flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          className={`sticky top-0 z-30 px-3 sm:px-6 lg:px-8 border-b flex items-center justify-between gap-2 sm:gap-4 transition-all duration-200 ct-safe-pad ${
            headerCompact ? 'py-2 shadow-md' : 'py-2.5 sm:py-3'
          } ${
            isLight ? 'bg-white/95 backdrop-blur border-slate-200' : 'bg-[#050507]/82 backdrop-blur-xl border-white/12'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-lg border border-slate-300 dark:border-white/20 ct-hit-slop shrink-0"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden md:block shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#14532D] dark:text-zinc-300 whitespace-nowrap">
                S.A.R.A.T.H.I &bull; CASCADETWIN
              </div>
              <div className="text-sm font-display tracking-tight whitespace-nowrap">{currentNav}</div>
            </div>

            <select
              aria-label="Active City Selector"
              value={activeCityId}
              disabled={loadingTwin || bootstrapping}
              onChange={(e) => setActiveCityId(e.target.value)}
              className="ct-input px-2 sm:px-2.5 py-1.5 text-xs font-medium min-w-0 w-full max-w-[165px] sm:max-w-[240px]"
            >
              {cities.length === 0 && <option value="bhubaneswar">Krypton (Urban Grid)</option>}
              {cities.map((c) => (
                <option key={c.city_id} value={c.city_id}>
                  {c.name}
                </option>
              ))}
            </select>
            {cities.find((c) => c.city_id === activeCityId)?.is_deletable && (
              <button
                type="button"
                onClick={() => void deleteCustomCity(activeCityId)}
                title="Delete this uploaded city model"
                aria-label="Delete uploaded city model"
                className="p-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mobileRemoteConnected && (
              <span
                title="Phone Master Control Portal paired live"
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Phone Paired</span>
              </span>
            )}
            <div
              className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-slate-300/60 dark:border-white/15"
              title="Toggle between Simple Everyday Language and Expert Math Details"
            >
              <GraduationCap className="w-3.5 h-3.5 opacity-75" />
              <SquashToggle
                checked={expertMode}
                onChange={() => toggleExpertMode()}
                label={expertMode ? 'Expert' : 'Simple'}
                activeColor="amber"
                ariaLabel="Toggle Expert or Simple View"
              />
            </div>
            <button
              type="button"
              onClick={openAuditModal}
              className="ct-btn-ghost px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">History</span>
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="ct-btn-ghost px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Help</span>
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute City & Disaster Sounds' : 'Enable City & Disaster Sounds'}
              title={soundEnabled ? 'Sound On — Mute city & disaster audio' : 'Sound Muted — Click to enable audio'}
              className={`ct-theme-orb border ct-hit-slop ${
                soundEnabled
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-900/25 text-emerald-700 shadow-sm hover:shadow-emerald-900/15'
                    : 'bg-white/12 border-white/35 text-emerald-300 shadow-[0_0_18px_rgba(255,255,255,0.22)] hover:shadow-[0_0_26px_rgba(255,255,255,0.4)]'
                  : isLight
                    ? 'bg-slate-100 border-slate-300 text-slate-500'
                    : 'bg-white/5 border-white/20 text-zinc-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleThemeInkWipe}
              aria-label={isLight ? 'Switch to Ghost Obsidian Night Mode' : 'Switch to Daylight Mode'}
              title={isLight ? 'Switch to Night Mode' : 'Switch to Daylight Mode'}
              className={`ct-theme-orb border ct-hit-slop ${
                isLight
                  ? 'bg-emerald-50 border-emerald-900/20 text-amber-600 shadow-sm hover:shadow-emerald-900/15'
                  : 'bg-white/10 border-white/35 text-white shadow-[0_0_20px_rgba(255,255,255,0.28)] hover:shadow-[0_0_28px_rgba(255,255,255,0.48)]'
              }`}
            >
              <Sun className={`w-4 h-4 ct-theme-icon ${isLight ? 'ct-theme-icon-active' : 'ct-theme-icon-sun-hidden'}`} />
              <Moon className={`w-4 h-4 ct-theme-icon ${!isLight ? 'ct-theme-icon-active' : 'ct-theme-icon-moon-hidden'}`} />
            </button>
          </div>
        </header>

        {/* Floating Uniform Swipeable & Cancelable Notifications */}
        {(errorBanner || taskList.length > 0) && (
          <div className="fixed top-16 right-5 z-[10002] flex flex-col w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none ct-toast-stack">
            {errorBanner && (
              <SwipeableToast
                role="alert"
                onDismiss={dismissError}
                className={`pointer-events-auto p-3.5 rounded-xl border border-l-4 shadow-2xl flex items-start justify-between gap-3 text-xs ${
                  isLight
                    ? 'bg-white border-slate-300 border-l-rose-600 text-slate-900'
                    : 'bg-[#171219] border-rose-500/40 border-l-rose-500 text-rose-50'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className={`font-bold flex items-center gap-1.5 ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Notice</span>
                  </div>
                  <div className={`leading-snug break-words ${isLight ? 'text-slate-700' : 'text-rose-100/90'}`}>
                    {errorBanner}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      dismissError();
                      setActiveCityId(activeCityId);
                    }}
                    className={`mt-1 underline font-semibold inline-flex items-center gap-1 ${
                      isLight ? 'text-emerald-800 hover:text-emerald-950' : 'text-amber-300 hover:text-amber-200'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Cancel notification"
                  onClick={dismissError}
                  className={`p-1.5 rounded-lg transition shrink-0 cursor-pointer ${
                    isLight
                      ? 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </SwipeableToast>
            )}
            {taskList.map((tk) => {
              const isRun = tk.status === 'RUNNING';
              const isFail = tk.status === 'FAILED';
              const cardCls = isLight
                ? isFail
                  ? 'bg-white border-slate-300 border-l-rose-600 text-slate-900'
                  : isRun
                    ? 'bg-white border-slate-300 border-l-amber-500 text-slate-900'
                    : 'bg-white border-slate-300 border-l-emerald-600 text-slate-900'
                : isFail
                  ? 'bg-[#171219] border-rose-500/40 border-l-rose-500 text-white'
                  : isRun
                    ? 'bg-[#151821] border-amber-400/40 border-l-amber-400 text-white'
                    : 'bg-[#101916] border-emerald-500/40 border-l-emerald-400 text-white';
              const subCls = isLight ? 'text-slate-600' : 'text-slate-300';
              return (
                <SwipeableToast
                  key={tk.key}
                  role="status"
                  onDismiss={() => dismissTask(tk.key)}
                  className={`pointer-events-auto p-3 rounded-xl border border-l-4 shadow-2xl flex items-center gap-3 text-xs ${cardCls}`}
                >
                  {isRun ? (
                    <Loader2 className={`w-4 h-4 animate-spin shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
                  ) : isFail ? (
                    <XCircle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                  ) : (
                    <CheckmarkDraw className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{tk.title}</div>
                    <div className={`text-[11px] truncate ${subCls}`}>{tk.step}</div>
                  </div>
                  {tk.status === 'COMPLETED' && tk.targetRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        dismissTask(tk.key);
                        navigate(tk.targetRoute!);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition ${
                        isLight
                          ? 'bg-[#1E6B47] text-white hover:bg-[#14532D]'
                          : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      }`}
                    >
                      {tk.actionLabel || 'View'} &rarr;
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Cancel notification"
                    onClick={() => dismissTask(tk.key)}
                    className={`p-1.5 rounded-lg transition shrink-0 cursor-pointer ${
                      isLight
                        ? 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </SwipeableToast>
              );
            })}
          </div>
        )}

        <main
          onScroll={(e) => setHeaderCompact(e.currentTarget.scrollTop > 28)}
          className="flex-1 overflow-y-auto ct-grid-backdrop p-3.5 sm:p-7 lg:p-8 pb-20 lg:pb-10"
        >
          <div className="w-full space-y-6 page-enter">
            {(bootstrapping || loadingTwin) && location.pathname !== '/overview' ? (
              <CyberLoadingOverlay
                fullHeight
                title={
                  location.pathname === '/twin'
                    ? `Preparing ${plainCityShortName(activeCityId)} 3D Studio`
                    : 'Loading Infrastructure Network'
                }
                subtitle="Loading real elevation maps, architectural footprints, and facility connections..."
                stages={['Terrain & Maps', 'Facilities Graph', 'Supply Links', 'AI Forecaster']}
                estimatedSeconds={5}
              />
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>

      {/* Saved History & Audit Modal */}
      {auditOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Saved History and Activity Log"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuditOpen(false);
          }}
        >
          <div className="w-full max-w-4xl rounded-2xl border border-[#FFFFFF]/40 bg-white dark:bg-[#0F0F14] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[86vh] ct-popover-in">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="font-display text-base">Saved Disaster Tests &amp; Activity History</div>
                <div className="text-xs opacity-70">Replay any past disaster run or review everything performed in the studio.</div>
              </div>
              <button type="button" onClick={() => setAuditOpen(false)} className="ct-btn-ghost px-3 py-1 text-xs">
                Close
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {loadingAudit ? (
                <CyberLoadingOverlay
                  title="Loading History"
                  subtitle="Reading saved runs and studio logs..."
                  estimatedSeconds={3}
                />
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="font-display text-sm text-[#14532D] dark:text-[#E4E4E7]">
                      Saved Disaster Runs ({runsHistory.length})
                    </div>
                    {runsHistory.length === 0 ? (
                      <div className="ct-surface-sub p-4 text-center opacity-70">No runs saved yet.</div>
                    ) : (
                      <div className="ct-table-wrap max-h-56">
                        <table className="w-full text-xs">
                          <thead className="ct-table-head sticky top-0">
                            <tr>
                              <th className="p-2.5 text-left">City &amp; Disaster</th>
                              <th className="p-2.5 text-right">Facilities Hit</th>
                              <th className="p-2.5 text-right">People Impacted</th>
                              <th className="p-2.5 text-center">Replay</th>
                            </tr>
                          </thead>
                          <tbody>
                            {runsHistory.map((r) => (
                              <tr key={r.run_id} className="ct-table-row">
                                <td className="p-2.5">
                                  <div className="font-semibold">{r.scenario_name}</div>
                                  <div className="text-[10px] opacity-65">{r.city_name}</div>
                                </td>
                                <td className="p-2.5 text-right font-mono">{r.summary.failed_nodes_count}/{r.summary.total_nodes}</td>
                                <td className="p-2.5 text-right font-mono">{r.summary.estimated_people_affected.toLocaleString()}</td>
                                <td className="p-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const ok = await replayRun(r.run_id);
                                      if (ok) {
                                        setAuditOpen(false);
                                        navigate('/twin');
                                      }
                                    }}
                                    className="ct-btn-ghost px-2.5 py-1 text-[10px]"
                                  >
                                    Open in 3D
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="font-display text-sm text-[#14532D] dark:text-[#E4E4E7]">
                      Recent Studio Activity ({auditEvents.length})
                    </div>
                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {auditEvents.slice(0, 20).map((ev: any, idx: number) => (
                        <div key={ev.event_id || idx} className="ct-surface-sub px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div>
                            <span className="font-semibold text-[#14532D] dark:text-[#E4E4E7] mr-2">
                              {plainAuditAction(ev.action)}
                            </span>
                            <span className="opacity-70">({ev.scope_id})</span>
                          </div>
                          <span className="font-mono text-[10px] opacity-65">{formatShortTime(ev.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Plain-English Guide Modal */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="How to use S.A.R.A.T.H.I Studio"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false);
          }}
        >
          <div className="w-full max-w-3xl rounded-2xl border border-[#FFFFFF]/40 bg-white dark:bg-[#0F0F14] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[86vh] ct-popover-in">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BrandEmblem size={32} />
                <div>
                  <div className="font-display text-base">How CASCADETWIN Works — Everyday Guide</div>
                  <div className="text-xs opacity-70">Clear step-by-step guide for emergency teams, planners, and guests.</div>
                </div>
              </div>
              <button type="button" onClick={() => setHelpOpen(false)} className="ct-btn-ghost px-3 py-1 text-xs">
                Close
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                <div className="font-bold text-sm">Three Easy Steps</div>
                <p><b>1. Pick a City Map or Upload Your Own:</b> Explore six built-in terrains &mdash; Krypton (Urban Grid), Argon (River Delta), Helium (Mountain Ridge), Neon (Coastal Beach), Xenon (Industrial Zone), and Hydrogen (Coastal Plain) &mdash; or upload a GeoJSON/CSV map in <b>Upload &amp; Build 3D</b> to build and test your layout live.</p>
                <p><b>2. See What Breaks &amp; What Is Saved:</b> Red shows direct disaster damage, orange shows downstream ripple effects, and green/gold shields enclose protected assets saving citizens &amp; hospitals.</p>
                <p><b>3. Export Everything:</b> Create a Neon executive PDF report (with model screenshots &amp; spatial breakdown), `.glb` 3D scene, or an Unreal Engine 5 `.zip` bundle.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {allItems.map((it) => (
                  <button
                    key={it.to}
                    type="button"
                    onClick={() => {
                      setHelpOpen(false);
                      navigate(it.to);
                    }}
                    className="text-left ct-surface-sub p-3 hover:border-[#FFFFFF] transition"
                  >
                    <div className="font-semibold text-[#14532D] dark:text-[#E4E4E7]">{it.label}</div>
                    <div className="opacity-80 mt-0.5">{it.summary}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* PdfAutoCaptureRig disabled off-studio to keep report exports instant without second WebGL context stalls */}
    </div>
  );
}
