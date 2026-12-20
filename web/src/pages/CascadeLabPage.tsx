import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Check, Copy, ExternalLink, Flame, History, Loader2, Play, QrCode, RotateCcw, Smartphone } from 'lucide-react';
import {
  getOrCreateRemoteSessionId,
  getRemoteConnectionInfo,
  getRemoteQrSvgUrl,
  type RemoteConnectionInfo,
  type ScenarioConfig,
} from '../lib/api';
import { plainHazardName, plainSectorName } from '../lib/plainLabels';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay } from '../components/CyberHudPrimitives';
import { MagneticText, TextDecode } from '../components/motion';

const HAZARD_GUIDE: Record<string, { title: string; summary: string; defaults: Partial<ScenarioConfig> }> = {
  flood: {
    title: 'River Overflow & Urban Flood',
    summary: 'Low-lying transformers and ground-floor pump houses submerge first, then hospitals and colonies lose piped water and drainage.',
    defaults: { hazard_type: 'flood', flood_water_level_m: 26.8, flood_depth_surge_m: 0.9, rainfall_mm_24h: 175, wind_gust_kmh: 55 },
  },
  coastal_tsunami: {
    title: 'Coastal Tsunami Wave Surge',
    summary: 'A fast shoreline sea wall breach inundates beachfront infrastructure first, tripping coastal substations and blocking coastal evacuation roads.',
    defaults: { hazard_type: 'coastal_tsunami', flood_water_level_m: 28.0, flood_depth_surge_m: 3.2, rainfall_mm_24h: 65, wind_gust_kmh: 75 },
  },
  cyclone: {
    title: 'Severe Cyclone & Wind Gusts',
    summary: 'Gale-force gusts knock down overhead power feeders, telecom masts, and roadside trees, isolating fuel depots and emergency routes.',
    defaults: { hazard_type: 'cyclone', flood_water_level_m: 24.5, flood_depth_surge_m: 0.65, rainfall_mm_24h: 190, wind_gust_kmh: 150 },
  },
  grid_failure: {
    title: 'Major Power Grid Trip',
    summary: 'Dry city conditions with upstream substation failure: backup hospital batteries hold for a few hours before water pumps and mobile towers drop.',
    defaults: { hazard_type: 'grid_failure', flood_water_level_m: 0, flood_depth_surge_m: 0, rainfall_mm_24h: 10, wind_gust_kmh: 20 },
  },
  compound: {
    title: 'Compound Flood + Cyclone Storm',
    summary: 'Simultaneous wind damage and rising floodwater accelerate multi-sector cascading failures twice as fast as single-hazard events.',
    defaults: { hazard_type: 'compound', flood_water_level_m: 27.6, flood_depth_surge_m: 1.4, rainfall_mm_24h: 225, wind_gust_kmh: 138 },
  },
  earthquake: {
    title: 'Major Earthquake Shaking',
    summary: 'Dry seismic shaking damages vulnerable foundations and bridges instantly, cutting road corridors and utility lines without flooding.',
    defaults: { hazard_type: 'earthquake', flood_water_level_m: 0, flood_depth_surge_m: 0, rainfall_mm_24h: 0, wind_gust_kmh: 25 },
  },
  custom_outage: {
    title: 'Manual Asset Shutdown / Sabotage',
    summary: 'Tests exact N-k resilience by manually knocking out specific buildings or substations on dry terrain and tracing downstream domino failures.',
    defaults: { hazard_type: 'custom_outage', flood_water_level_m: 0, flood_depth_surge_m: 0, rainfall_mm_24h: 0, wind_gust_kmh: 20 },
  },
};

export function CascadeLabPage() {
  const navigate = useNavigate();
  const {
    twin,
    presets,
    scenario,
    setScenario,
    resetScenarioToPreset,
    selectPreset,
    runSimulation,
    simulation,
    loadingSimulation,
    runsHistory,
    replayRun,
    setSelectedNodeId,
    theme,
    expertMode,
  } = useStudioStore();
  const isLight = theme === 'light';
  const [timelineFilter, setTimelineFilter] = useState<'all' | 'direct' | 'cascade'>('all');
  const [dirty, setDirty] = useState(false);
  const [connInfo, setConnInfo] = useState<RemoteConnectionInfo | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const remoteSessionId = React.useMemo(() => getOrCreateRemoteSessionId(), []);

  useEffect(() => {
    void getRemoteConnectionInfo()
      .then((info) => setConnInfo(info))
      .catch(() => undefined);
  }, []);

  const isLoopbackHost =
    typeof window !== 'undefined' &&
    ['127.0.0.1', 'localhost', '0.0.0.0', '::1'].includes(window.location.hostname.toLowerCase());
  const portalBaseUrl =
    isLoopbackHost && connInfo?.lan_url
      ? connInfo.lan_url
      : typeof window !== 'undefined'
        ? window.location.origin
        : connInfo?.recommended_base_url || '';
  const mobilePortalUrl = `${portalBaseUrl}/remote/${remoteSessionId}?scan=1`;

  const patchScenario = (patch: Partial<typeof scenario>) => {
    setDirty(true);
    setScenario(patch);
  };

  const applyHazardTypeDefaults = (nextType: ScenarioConfig['hazard_type']) => {
    const spec = HAZARD_GUIDE[nextType];
    setDirty(true);
    if (nextType === 'grid_failure' && twin?.nodes?.length) {
      const subs = twin.nodes
        .filter((n) => n.sector === 'substation' || n.sector === 'power_plant')
        .slice(0, 2)
        .map((n) => n.node_id);
      setScenario({
        ...(spec?.defaults || {}),
        hazard_type: nextType,
        name: spec?.title || 'Power Grid Outage',
        explicit_failed_nodes: subs.length ? subs : [twin.nodes[0].node_id],
      });
      return;
    }
    setScenario({
      ...(spec?.defaults || {}),
      hazard_type: nextType,
      name: spec?.title || scenario.name,
      explicit_failed_nodes: nextType === 'custom_outage' ? scenario.explicit_failed_nodes : [],
    });
  };

  const toggleExplicitNode = (nid: string) => {
    const cur = scenario.explicit_failed_nodes || [];
    const next = cur.includes(nid) ? cur.filter((x) => x !== nid) : [...cur, nid];
    patchScenario({ explicit_failed_nodes: next });
  };

  const timelineEvents = (simulation?.timeline || []).filter((ev) => {
    if (timelineFilter === 'direct') return ev.step === 0;
    if (timelineFilter === 'cascade') return ev.step > 0;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="ct-eyebrow"><TextDecode text="Disaster Stress-Test & Domino Timeline" /></span>
          <h1 className="font-display text-2xl"><MagneticText text="Simulate Disasters Step by Step" /></h1>
          <p className="text-xs opacity-75 max-w-2xl leading-relaxed">
            Adjust flood water height, rainfall, or wind speed — or manually knock out any substation — then watch which services go down hour by hour.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetScenarioToPreset();
              setDirty(false);
            }}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            disabled={loadingSimulation}
            onClick={async () => {
              await runSimulation();
              setDirty(false);
            }}
            className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {loadingSimulation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {loadingSimulation ? 'Running...' : dirty ? 'Run Updated Simulation' : 'Run Simulation'}
          </button>
          <button
            type="button"
            disabled={loadingSimulation}
            onClick={async () => {
              if (dirty) {
                await runSimulation();
                setDirty(false);
              }
              navigate('/twin');
            }}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Box className="w-3.5 h-3.5" /> {dirty ? 'Apply & See in 3D' : 'See in 3D City'}
          </button>
        </div>
      </div>

      <IntelligenceExplainer
        title="Cascade Failure Simulator"
        whatItIs="Step-by-step disaster simulator showing which buildings get hit first and which lose power, water, or road access next."
        whyItExists="Shows why an asset failed (direct flood submersion vs upstream power blackout vs water loss vs drainage overflow) step by step over time."
        dataUsed="Active city dependency graph, Copernicus elevation & drainage susceptibility, storm/flood inputs (water level, surge, rainfall, wind), and manual facility fault overrides."
        calculates="Checks water depth against flood walls at the start, then spreads electricity, water, road, and phone outages as backup timers run out."
        resultMeaning="Step 0 events are direct hazard hits; Steps 1-4 are cascading secondary failures. Recovery waves show priority restoration sequence afterward."
        userInteraction="Adjust hazard sliders, pick explicit substation faults, run simulation, then inspect each timeline step or push directly to the Krypton 3D Studio."
        platformConnection="Feeds live spatial flood grids, chronological failure logs, and facility states directly to the 3D Studio, Sidebar metrics, and Impact Reports."
        limitations="Uses deterministic threshold rules on simplified utility capacities rather than AC power-flow (OpenDSS) or transient hydraulic PDEs (EPANET)."
      />

      {/* Scannable Phone Master Control Portal Card */}
      <section
        data-testid="mobile-qr-card"
        className={`ct-card p-5 flex flex-col md:flex-row items-center justify-between gap-5 ${
          isLight ? 'border-emerald-900/15 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50' : ''
        }`}
      >
        <div className="space-y-2.5 flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <Smartphone className="w-3.5 h-3.5" />
            <span>Phone Master Control Portal · Session {remoteSessionId}</span>
          </div>
          <h2 className="font-display text-base sm:text-lg flex items-center gap-2">
            <QrCode className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Scan QR to Control Krypton 3D Studio From Your Phone</span>
          </h2>
          <p className="text-xs opacity-80 leading-relaxed max-w-2xl">
            Scanning this QR code opens the mobile remote portal on your phone, automatically switches this PC straight into{' '}
            <b>Krypton 3D Studio</b>, lets you toggle sound on/off remotely, trigger disasters, and collapse buildings or cut utility links with instant 3D camera zoom.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={`/remote/${remoteSessionId}?scan=1`}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="open-mobile-portal-link"
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition ${
                isLight
                  ? 'bg-[#1E6B47] text-white hover:bg-[#14532D]'
                  : 'bg-white text-[#050507] hover:bg-zinc-200'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Mobile Portal
            </a>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(mobilePortalUrl).catch(() => undefined);
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 1800);
              }}
              className="ct-btn-ghost px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied Link!' : 'Copy Phone Link'}
            </button>
            <code className="text-[11px] font-mono opacity-75 break-all px-2 py-1 rounded bg-black/5 dark:bg-white/10">
              {mobilePortalUrl}
            </code>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 border border-slate-200 shadow-md">
          <img
            src={getRemoteQrSvgUrl(mobilePortalUrl)}
            alt="QR Code to launch S.A.R.A.T.H.I Phone Master Control"
            width={148}
            height={148}
            className="w-36 h-36 block"
          />
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            {connInfo?.is_cloud ? 'Cloud HTTPS QR' : `Wi-Fi LAN · ${connInfo?.lan_ip || 'local'}`}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Disaster Controls */}
        <div className="xl:col-span-5 ct-card p-5 space-y-5">
          <div className="font-display text-sm flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Disaster Settings</span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium opacity-75 block">Quick Scenarios</label>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.scenario_id}
                  type="button"
                  disabled={loadingSimulation}
                  onClick={async () => {
                    await selectPreset(p);
                    setDirty(false);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                    scenario.scenario_id === p.scenario_id
                      ? (isLight ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-[#FFFFFF] text-[#050507] border-[#FFFFFF]')
                      : 'border-black/15 dark:border-white/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  {plainHazardName(p.hazard_type)}
                </button>
              ))}
            </div>
          </div>

            <div>
              <label className="text-xs opacity-75 block mb-1">Test Name</label>
              <input
                type="text"
                value={scenario.name}
                onChange={(e) => setScenario({ name: e.target.value })}
                className="ct-input w-full px-3 py-2 text-xs"
              />
            </div>

            {HAZARD_GUIDE[scenario.hazard_type] && (
              <div
                data-testid="hazard-behavior-summary"
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  isLight ? 'bg-amber-50/70 border-amber-200 text-amber-950' : 'bg-white/5 border-white/15 text-zinc-200'
                }`}
              >
                <div className="font-bold text-[11px] uppercase tracking-wider opacity-80">
                  What Happens in This Disaster: {HAZARD_GUIDE[scenario.hazard_type].title}
                </div>
                <p className="leading-relaxed opacity-90">{HAZARD_GUIDE[scenario.hazard_type].summary}</p>
              </div>
            )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[11px] opacity-75 block mb-1">Disaster Type</label>
              <select
                aria-label="Hazard Type"
                value={scenario.hazard_type}
                onChange={(e) => applyHazardTypeDefaults(e.target.value as ScenarioConfig['hazard_type'])}
                className="ct-input w-full px-2.5 py-2 text-xs"
              >
                <option value="flood">River / Rain Flood</option>
                <option value="coastal_tsunami">Coastal Tsunami Surge</option>
                <option value="cyclone">Severe Cyclone Wind</option>
                <option value="grid_failure">Power Grid Outage</option>
                <option value="compound">Flood + Cyclone Combined</option>
                <option value="earthquake">Earthquake Shaking</option>
                <option value="custom_outage">Manual Building Shutdown</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] opacity-75 block mb-1">Affected Area Radius (km)</label>
              <input
                type="number"
                step="0.5"
                value={scenario.flood_radius_km}
                onChange={(e) => patchScenario({ flood_radius_km: Number(e.target.value) })}
                className="ct-input w-full px-2.5 py-2 text-xs"
              />
            </div>

            {expertMode && (
              <>
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">Center Lon / Lat</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.005"
                      value={scenario.flood_center_lon ?? 85.858}
                      onChange={(e) => setScenario({ flood_center_lon: Number(e.target.value) })}
                      className="ct-input px-2 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.005"
                      value={scenario.flood_center_lat ?? 20.272}
                      onChange={(e) => setScenario({ flood_center_lat: Number(e.target.value) })}
                      className="ct-input px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] opacity-75 block mb-1">Hours/Step &amp; Max Steps</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={12}
                      value={scenario.step_hours}
                      onChange={(e) => setScenario({ step_hours: Number(e.target.value) })}
                      className="ct-input px-2 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="1"
                      min={1}
                      max={24}
                      value={scenario.max_steps}
                      onChange={(e) => setScenario({ max_steps: Number(e.target.value) })}
                      className="ct-input px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span>Flood Water Elevation</span>
                <span className="font-mono font-semibold">{scenario.flood_water_level_m} m</span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                step={0.5}
                value={scenario.flood_water_level_m}
                onChange={(e) => patchScenario({ flood_water_level_m: Number(e.target.value) })}
                className="w-full accent-[#FFFFFF]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>Extra Flood Depth Surge</span>
                <span className="font-mono font-semibold">{scenario.flood_depth_surge_m} m</span>
              </div>
              <input
                type="range"
                min={0}
                max={4.5}
                step={0.1}
                value={scenario.flood_depth_surge_m}
                onChange={(e) => patchScenario({ flood_depth_surge_m: Number(e.target.value) })}
                className="w-full accent-[#FFFFFF]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>24-Hour Rainfall</span>
                <span className="font-mono font-semibold">{scenario.rainfall_mm_24h} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={420}
                step={10}
                value={scenario.rainfall_mm_24h}
                onChange={(e) => patchScenario({ rainfall_mm_24h: Number(e.target.value) })}
                className="w-full accent-[#14532D]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>Peak Cyclone Wind Speed</span>
                <span className="font-mono font-semibold">{scenario.wind_gust_kmh} km/h</span>
              </div>
              <input
                type="range"
                min={20}
                max={210}
                step={5}
                value={scenario.wind_gust_kmh}
                onChange={(e) => patchScenario({ wind_gust_kmh: Number(e.target.value) })}
                className="w-full accent-[#F59E0B]"
              />
            </div>
          </div>

          {twin && (
            <div className="space-y-2 pt-3 border-t border-black/10 dark:border-white/10">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Manually Knock Out Specific Buildings ({scenario.explicit_failed_nodes.length})</span>
                {scenario.explicit_failed_nodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setScenario({ explicit_failed_nodes: [] })}
                    className="text-rose-500 hover:underline text-[11px]"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {twin.nodes.map((n) => {
                  const active = scenario.explicit_failed_nodes.includes(n.node_id);
                  return (
                    <button
                      key={n.node_id}
                      type="button"
                      onClick={() => toggleExplicitNode(n.node_id)}
                      className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] truncate transition ${
                        active
                          ? 'bg-rose-500/15 border-rose-500/45 text-rose-700 dark:text-rose-200 font-semibold'
                          : 'border-black/10 dark:border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {n.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Timeline & Sector Impact */}
        <div className="xl:col-span-7 space-y-5">
          {loadingSimulation ? (
            <CyberLoadingOverlay
              fullHeight
              title="Calculating Domino Effects"
              subtitle="Checking power backup batteries, water pressure links, road blockages, and hospital dependencies..."
              estimatedSeconds={3}
            />
          ) : (
            simulation && (
              <>
                <div className="ct-card p-5 space-y-3">
                  <h2 className="font-display text-sm">Impact by Public Service</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 ct-stagger">
                    {Object.entries(simulation.sector_breakdown).map(([sec, st]) => {
                      const pct = Math.round((100 * st.failed) / Math.max(1, st.total));
                      return (
                        <div key={sec} className="ct-surface-sub p-3 space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold">{plainSectorName(sec)}</span>
                            <span className="font-mono text-[11px]">
                              <span className="text-rose-500">{st.failed} offline</span> •{' '}
                              <span className="text-amber-500">{st.degraded} strained</span> / {st.total}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="ct-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm">Step-by-Step Failure Chain ({timelineEvents.length} events)</h2>
                    <div className="flex gap-1.5 text-[11px]">
                      {([
                        ['all', 'All'],
                        ['direct', 'Direct Hit'],
                        ['cascade', 'Domino Effect'],
                      ] as const).map(([f, lbl]) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setTimelineFilter(f)}
                          className={`px-3 py-1 rounded-full border font-semibold ${
                            timelineFilter === f
                              ? (isLight ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-[#FFFFFF] text-[#050507] border-[#FFFFFF]')
                              : 'border-black/15 dark:border-white/15 opacity-70'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                    {timelineEvents.map((ev, i) => (
                      <button
                        key={`${ev.node_id}-${i}`}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(ev.node_id);
                          navigate('/twin');
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border-l-4 text-xs transition hover:brightness-105 ${
                          ev.step === 0
                            ? 'border-l-rose-500 bg-rose-500/10'
                            : 'border-l-amber-400 bg-amber-500/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold">
                            <span className="font-mono opacity-80 mr-2">After {ev.hour}h</span>
                            {ev.name}
                          </div>
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10 font-semibold">
                            {ev.event === 'DIRECT_HAZARD_FAILURE' ? 'Hit First' : 'Domino Failure'} • {plainSectorName(ev.sector)}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-85 mt-1 leading-relaxed">{ev.reason}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )
          )}

          {runsHistory.length > 0 && (
            <div className="ct-card p-5 space-y-3">
              <div className="font-display text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-500" />
                <span>Saved Scenarios (1-Click Replay)</span>
              </div>
              <div className="max-h-44 overflow-y-auto space-y-2">
                {runsHistory.slice(0, 8).map((r) => (
                  <div key={r.run_id} className="ct-surface-sub px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{r.scenario_name}</div>
                      <div className="text-[11px] opacity-70">{r.city_name} • {r.summary.failed_nodes_count} of {r.summary.total_nodes} offline</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => replayRun(r.run_id)}
                      className="ct-btn-ghost px-3 py-1 text-xs shrink-0"
                    >
                      Reload
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
