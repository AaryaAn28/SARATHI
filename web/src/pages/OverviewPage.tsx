import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  BrainCircuit,
  Building2,
  CloudRain,
  Database,
  Download,
  FileSpreadsheet,
  HeartPulse,
  Loader2,
  Mail,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import { API_ORIGIN, api } from '../lib/api';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { MailDispatchModal } from '../components/MailDispatchModal';
import { plainCityShortName, plainHazardName } from '../lib/plainLabels';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay, CyberSkeletonGrid } from '../components/CyberHudPrimitives';
import { MagneticText, OdometerNumber, SplitFlapText, SpotlightCard, TextDecode } from '../components/motion';

export function OverviewPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    twin,
    presets,
    simulation,
    scenario,
    selectPreset,
    activeCityId,
    loadingSimulation,
    theme,
    expertMode,
    blenderCaps,
    uploadedSummary,
    uploadingStructure,
    uploadStructureAndBuild,
  } = useStudioStore();
  const isLight = theme === 'light';
  const [mailOpen, setMailOpen] = useState(false);

  const [health, setHealth] = useState<any>(null);
  const [odishaCtx, setOdishaCtx] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [runningPresetId, setRunningPresetId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const loadMeta = async () => {
    setLoading(true);
    try {
      const [hRes, ctxRes] = await Promise.all([
        api.get('/system/health'),
        api.get('/datasets/hazards/odisha-context'),
      ]);
      setHealth(hRes.data);
      setOdishaCtx(ctxRes.data);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, [activeCityId]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const built = await uploadStructureAndBuild(file, undefined, 'CYCLES');
    if (built) navigate('/twin');
  };

  const handleOneClickDemoUpload = async () => {
    try {
      const res = await fetch(`${API_ORIGIN}/api/v1/studio/sample-structure-template/boron_coastal_harbor?fmt=geojson`);
      if (!res.ok) return;
      const blob = await res.blob();
      const file = new File([blob], 'boron_coastal_harbor.geojson', { type: 'application/geo+json' });
      const built = await uploadStructureAndBuild(file, 'Boron Harbor City', 'CYCLES');
      if (built) navigate('/twin');
    } catch {
      // Store surfaces error nicely
    }
  };

  const summ = simulation?.summary;
  const topRain = (odishaCtx?.top_rainfall_days || []).slice(0, 6);
  const maxRainMm = Math.max(1, ...topRain.map((r: any) => Number(r.precip_mm_day || 0)));

  const assetImpactPct = summ && summ.total_nodes > 0
    ? Math.round((summ.failed_nodes_count / summ.total_nodes) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Studio Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="ct-eyebrow">
            <TextDecode text="S.A.R.A.T.H.I • Smart Disaster Infrastructure Studio" />
          </span>
          <h1 className="font-display text-2xl sm:text-3xl tracking-tight flex flex-wrap items-center gap-2">
            <MagneticText text="Protect City Lifelines From" />
            <SplitFlapText
              words={['Floods', 'Outages', 'Cascades', 'Storms']}
              className={
                isLight
                  ? 'bg-[#14532D] text-white'
                  : 'bg-[#FFFFFF] text-[#050507]'
              }
            />
          </h1>
          <p className="text-xs sm:text-sm opacity-75 max-w-2xl leading-relaxed">
            See how floods, storms, or a single power outage ripple across hospitals, clean water pumps, roads, colonies, and malls — powered by Hydrogen physics &amp; Krypton 3D models.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={loadMeta}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh Status'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/twin')}
            className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Box className="w-3.5 h-3.5" />
            Open 3D City Studio
          </button>
        </div>
      </div>

      {/* Section 01: Plain-English Snapshot */}
      <IntelligenceExplainer
        title="Overview Command Centre"
        whatItIs="Top-level situational summary of the active city's simulated infrastructure health, active hazard preset, downstream outages, and population service exposure."
        whyItExists="Gives decision-makers an immediate baseline before drilling into 3D terrain flooding, dependency links, AI warnings, or mitigation budgets."
        dataUsed="Public OpenStreetMap facilities, Copernicus DEM GLO-30 elevations, WorldPop 100m residential counts, IMERG/IFI rainfall records, plus synthetic grid/water topology."
        calculates="Recomputes failed vs operational facilities, cascade hops, hospital outages, and exposed citizens every time a preset hazard, manual fault, or custom uploaded site runs."
        resultMeaning="Counts track simulated failure scenarios under the selected hazard conditions — not live SCADA telemetry or real-time emergency headcounts."
        userInteraction="Switch hazards, click any preset disaster card, or drag-and-drop custom GeoJSON/CSV layouts to rebuild the 3D digital twin and recompute impact across all 9 pages."
        platformConnection="Every metric here shares one synchronized backend state with the 3D Studio, Cascade Simulator, Dependency Graph, Optimizer, Counterfactual Lab, and Impact Reports."
        limitations="Planning prototype only. Distribution edges are heuristically inferred and WorldPop estimates gridded residents rather than exact building occupancy."
        defaultExpanded={false}
      />

      <section>
        <div className="ct-layer">
          <span className="ct-layer-idx">01</span>
          <span className="ct-layer-title">Current Situation Snapshot</span>
          <span className={`ml-auto text-[11px] font-medium ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
            {loadingSimulation ? 'Calculating impact...' : (simulation?.scenario_name || twin?.city_name || 'Ready')}
          </span>
        </div>

        {loading || loadingSimulation || !summ || !health ? (
          <CyberSkeletonGrid count={4} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 ct-stagger">
            <SpotlightCard
              accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(244, 63, 94, 0.35)'}
              className="ct-card ct-card-interactive p-5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-medium opacity-75">
                <span>Buildings &amp; Utilities Offline</span>
                <Building2 className="w-4 h-4 text-rose-500" />
              </div>
              <div className="font-display text-2xl">
                <OdometerNumber value={summ.failed_nodes_count} />{' '}
                <span className="text-sm font-sans opacity-60">of {summ.total_nodes}</span>
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                {summ.direct_failures_t0} hit directly by hazard, plus{' '}
                <span className="font-semibold text-amber-500">{summ.cascading_failures} knock-on domino failures</span> ({assetImpactPct}% impacted).
              </p>
            </SpotlightCard>

            <SpotlightCard
              accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(245, 158, 11, 0.35)'}
              className="ct-card ct-card-interactive p-5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-medium opacity-75">
                <span>Residents Losing Services</span>
                <Users className="w-4 h-4 text-amber-500" />
              </div>
              <div className="font-display text-2xl text-amber-500">
                <OdometerNumber value={summ.estimated_people_affected} />
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                Estimated households losing electricity, water, or hospital access in this simulated test.
              </p>
            </SpotlightCard>

            <SpotlightCard
              accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(244, 63, 94, 0.30)'}
              className="ct-card ct-card-interactive p-5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-medium opacity-75">
                <span>Power, Water &amp; Hospitals</span>
                <HeartPulse className="w-4 h-4 text-rose-500" />
              </div>
              <div className="font-display text-2xl">
                <OdometerNumber value={summ.hospitals_offline} />{' '}
                <span className="text-sm font-sans opacity-65">hospitals offline</span>
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                Power outage {summ.power_outage_pct}% • Water outage {summ.water_outage_pct}%
                {expertMode ? ` • Depth ${summ.max_cascade_depth} hops` : ''}
              </p>
            </SpotlightCard>

            <SpotlightCard
              accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(201, 162, 75, 0.35)'}
              className="ct-card ct-card-interactive p-5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-medium opacity-75">
                <span>Krypton &amp; Argon Studio</span>
                <Sparkles className={`w-4 h-4 ${isLight ? 'text-[#14532D]' : 'text-[#FFFFFF]'}`} />
              </div>
              <div className="font-display text-2xl">
                {twin?.territory_km
                  ? `${twin.territory_km.area_km2.toFixed(0)} km² City`
                  : blenderCaps?.available
                    ? 'Krypton RTX'
                    : 'Argon 3D'}
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                {expertMode
                  ? `${health.cuda_available ? health.gpu_name : 'CPU'} • ${twin?.scene_3d?.counts?.buildings_3d ?? 0} buildings • ${twin?.scene_3d?.counts?.roads_3d ?? 0} corridors • ${twin?.nodes?.length ?? 0} hubs`
                  : `${blenderCaps?.gpu_backends?.OPTIX?.length ? 'Krypton RTX Raytracing' : '3D graphics'} • ${twin?.scene_3d?.counts?.buildings_3d ?? 0} modeled buildings & ${twin?.nodes?.length ?? 0} utilities`}
              </p>
            </SpotlightCard>
          </div>
        )}
      </section>

      {/* Section 02: Upload Structure -> Build in Krypton 3D + ML Dataset + Show Loss & Profit */}
      <section>
        <div className="ct-layer">
          <span className="ct-layer-idx">02</span>
          <span className="ct-layer-title">Upload Your Own Building or Map — Build in Krypton 3D &amp; Test Losses</span>
          <span className="ml-auto text-[11px] opacity-65">GeoJSON • CSV • JSON</span>
        </div>

        <div className="ct-card p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                await handleFile(f);
              }}
              className={`lg:col-span-7 rounded-2xl border-2 border-dashed p-6 transition-all ${
                dragActive
                  ? (isLight ? 'border-[#14532D] bg-[#14532D]/5' : 'border-[#FFFFFF] bg-[#FFFFFF]/10')
                  : (isLight ? 'border-slate-300 bg-[#F8FAF9]' : 'border-[#2E2E38] bg-[#0B0B0E]')
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".geojson,.json,.csv"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  await handleFile(f);
                }}
              />

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    isLight ? 'bg-[#14532D]/10 text-[#14532D]' : 'bg-[#FFFFFF]/15 text-[#E4E4E7]'
                  }`}
                >
                  {uploadingStructure ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                </div>

                <div className="space-y-1 flex-1">
                  <div className="font-display text-base">
                    {uploadingStructure
                      ? 'Building Realistic Krypton 3D Scene & Training Dataset...'
                      : 'Drop a site GeoJSON / CSV file here, or try our 1-click campus demo'}
                  </div>
                  <p className="text-xs opacity-75 leading-relaxed">
                    When you upload any building layout or facility table, S.A.R.A.T.H.I constructs a realistic Krypton 3D city scene with shaders &amp; lighting, creates a labeled ML dataset, simulates flood outages, and renders both losses and full-coverage protection shields.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 mt-5">
                <button
                  type="button"
                  disabled={uploadingStructure}
                  onClick={() => fileInputRef.current?.click()}
                  className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {uploadingStructure ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  Upload File &amp; Build in Krypton
                </button>

                <button
                  type="button"
                  disabled={uploadingStructure}
                  onClick={handleOneClickDemoUpload}
                  className="ct-btn-ghost px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  1-Click Demo Upload &amp; Render
                </button>

                <a
                  href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/boron_coastal_harbor?fmt=geojson`}
                  download="boron_coastal_harbor.geojson"
                  className="ct-btn-ghost px-3 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sample GeoJSON (Boron)
                </a>
              </div>
            </div>

            {/* Right Outcome Card */}
            <div className="lg:col-span-5">
              {uploadingStructure ? (
                <CyberLoadingOverlay
                  title="Building Uploaded 3D Model in Krypton + AI"
                  subtitle="Parsing site geometry, sampling Copernicus elevation, computing flood outages & MILP savings, training ML CSV, and rendering Cycles RTX graphics..."
                  stages={['Parse & Terrain', 'Build Graph', 'Cascade & ML CSV', 'Krypton RTX']}
                  estimatedSeconds={55}
                />
              ) : uploadedSummary ? (
                <div className="ct-surface-sub p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
                      Latest Built Structure
                    </span>
                    <span className="text-[11px] opacity-70">{uploadedSummary.twin.city_name}</span>
                  </div>

                  {uploadedSummary.blender_render?.renders?.[0]?.url && (
                    <div
                      onClick={() => navigate('/twin')}
                      className="cursor-pointer rounded-xl overflow-hidden border border-black/10 dark:border-white/10 group relative"
                    >
                      <img
                        src={`${API_ORIGIN}${uploadedSummary.blender_render.renders[0].url}`}
                        alt="Krypton RTX rendered uploaded site"
                        className="w-full h-36 object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-gradient-to-t from-black/80 to-transparent text-[11px] text-white flex items-center justify-between">
                        <span>Krypton RTX • {uploadedSummary.blender_render.elapsed_s}s</span>
                        <span className="underline">Open 3D Studio</span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="ct-card p-3">
                      <div className="opacity-65 text-[11px]">Before Protection (Loss)</div>
                      <div className="font-display text-sm text-rose-500 mt-0.5">
                        {uploadedSummary.simulation.summary.estimated_people_affected.toLocaleString()} affected
                      </div>
                    </div>
                    <div className="ct-card p-3">
                      <div className="opacity-65 text-[11px]">After Plan (Profit/Saved)</div>
                      <div className="font-display text-sm text-emerald-500 mt-0.5">
                        +{uploadedSummary.optimization.improvement.people_saved.toLocaleString()} protected
                      </div>
                    </div>
                  </div>

                  {uploadedSummary.ml_dataset?.site_calibration && (
                    <div className="ct-card p-3 text-xs flex items-center justify-between gap-2">
                      <span className="opacity-75">Site AI Model Adaptation</span>
                      <span className="font-mono font-bold text-emerald-500">
                        {uploadedSummary.ml_dataset.site_calibration.base_model_accuracy_pct}% &rarr;{' '}
                        {uploadedSummary.ml_dataset.site_calibration.site_adapted_accuracy_pct}%
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/twin')}
                      className="ct-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                    >
                      <Box className="w-3.5 h-3.5" />
                      Open Live 3D Studio
                    </button>
                    <a
                      href={`${API_ORIGIN}${uploadedSummary.ml_dataset.download_url}`}
                      download={uploadedSummary.ml_dataset.filename}
                      className="ct-btn-ghost px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Download ML CSV ({uploadedSummary.ml_dataset.rows} rows)
                    </a>
                    {uploadedSummary.blender_render?.glb_download_url && (
                      <a
                        href={`${API_ORIGIN}${uploadedSummary.blender_render.glb_download_url}`}
                        download
                        className="ct-btn-ghost px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                      >
                        <Package className="w-3.5 h-3.5" />
                        Download 3D .GLB
                      </a>
                    )}
                    {uploadedSummary.mail_package?.eml_download_url && (
                      <a
                        href={`${API_ORIGIN}${uploadedSummary.mail_package.eml_download_url}`}
                        download={uploadedSummary.mail_package.eml_filename}
                        className="ct-btn-ghost px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Download Mail (.eml)
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setMailOpen(true)}
                      className="ct-btn-ghost px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Mail Model
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ct-surface-sub p-5 space-y-3">
                  <div
                    onClick={() => navigate('/twin')}
                    className="cursor-pointer rounded-xl overflow-hidden border border-black/10 dark:border-[#FFFFFF]/25 ct-surface-sub p-4 space-y-2 hover:border-[#FFFFFF]/55 transition"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-display font-bold text-[#14532D] dark:text-white">
                        {plainCityShortName(activeCityId, twin?.city_name)} &mdash; Live 3D Twin
                      </span>
                      <span className="font-mono text-[10px] opacity-75">
                        {twin?.nodes?.length ?? 0} nodes &middot; {twin?.edges?.length ?? 0} links
                      </span>
                    </div>
                    <p className="text-[11px] opacity-75 leading-relaxed">
                      Stream live flood/storm disaster video, capture 5 RTX multi-angle stills, or export an auto-disaster PDF report directly from this selected model.
                    </p>
                    <div className="text-[11px] font-semibold underline text-[#14532D] dark:text-zinc-200">
                      Open Live 3D Studio &rarr;
                    </div>
                  </div>
                  <div className={`text-xs font-semibold ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
                    What Happens When You Upload
                  </div>
                  <ol className="space-y-2 text-xs opacity-80">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold opacity-60">1.</span>
                      <span>Converts your buildings, substations &amp; water facilities into a connected dependency map.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold opacity-60">2.</span>
                      <span>Trains/generates a clean CSV feature dataset with AI risk probabilities &amp; failure steps.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-bold opacity-60">3.</span>
                      <span>Renders photorealistic Krypton RTX graphics showing flood damage, cascading power loss &amp; full protection shields.</span>
                    </li>
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 03: Test Scenarios & Real Weather Grounding */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 ct-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base">Test Disaster Scenarios</h2>
              <p className="text-xs opacity-70 mt-0.5">
                Pick a real-world inspired scenario to simulate outages and open the 3D city view.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/cascade')}
              className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 ${
                isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'
              }`}
            >
              Custom Controls <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {presets.map((p) => {
              const isBusy = runningPresetId === p.scenario_id;
              return (
                <button
                  key={p.scenario_id}
                  type="button"
                  disabled={Boolean(runningPresetId)}
                  onClick={async () => {
                    setRunningPresetId(p.scenario_id || null);
                    await selectPreset(p);
                    setRunningPresetId(null);
                    navigate('/twin');
                  }}
                  className="ct-surface-sub p-4 text-left transition-all hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                        isLight ? 'bg-[#14532D]/10 text-[#14532D]' : 'bg-[#FFFFFF]/15 text-[#E4E4E7]'
                      }`}
                    >
                      {plainHazardName(p.hazard_type)}
                    </span>
                    <span className="text-[11px] font-mono opacity-70 inline-flex items-center gap-1">
                      {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                      {p.wind_gust_kmh > 100 ? `${p.wind_gust_kmh} km/h wind` : `${p.rainfall_mm_24h} mm rain`}
                    </span>
                  </div>
                  <div className="font-semibold text-sm mt-2.5">{p.name}</div>
                  <div className="text-xs opacity-70 mt-1 line-clamp-2 leading-relaxed">{p.description}</div>
                </button>
              );
            })}
          </div>

          {topRain.length > 0 && (
            <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
              <div className="text-xs font-semibold opacity-80">
                Recorded Heavy Rain Days (2015–2024 Weather Archive)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {topRain.map((d: any, idx: number) => (
                  <div key={idx} className="ct-surface-sub p-2.5 text-xs space-y-1.5">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="opacity-70">{d.date}</span>
                      <span className="font-bold">{Number(d.precip_mm_day).toFixed(1)} mm</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className={isLight ? 'h-full bg-[#14532D]' : 'h-full bg-gradient-to-r from-[#FFFFFF] to-[#E4E4E7]'}
                        style={{ width: `${Math.min(100, (Number(d.precip_mm_day) / maxRainMm) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Real Odisha Evidence Column */}
        <div className="lg:col-span-5 ct-card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base">Real-World Evidence Inside This Twin</h2>
            <p className="text-xs opacity-70 mt-0.5">
              Grounded in verified weather, terrain, flood history, and population data.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="ct-surface-sub p-3.5 flex items-start gap-3">
              <CloudRain className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`} />
              <div className="space-y-0.5">
                <div className="font-semibold">Historical Flood Events</div>
                <div className="opacity-75 leading-relaxed">
                  {odishaCtx?.odisha_historical_floods_count ?? 0} documented regional flood events (1967–2023) plus satellite flood footprints help calibrate flood depth stress tests.
                </div>
              </div>
            </div>

            <div className="ct-surface-sub p-3.5 flex items-start gap-3">
              <Wind className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">Historical Cyclone Winds</div>
                <div className="opacity-75 leading-relaxed">
                  {odishaCtx?.odisha_cyclone_fixes?.length
                    ? `${odishaCtx.odisha_cyclone_fixes.length} recorded coastal cyclone wind measurements`
                    : 'Extreme storm wind profiles (130–200 km/h)'}{' '}
                  anchor pole &amp; substation wind fragility thresholds.
                </div>
              </div>
            </div>

            <div className="ct-surface-sub p-3.5 flex items-start gap-3">
              <Zap className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">Power Plants &amp; River Gauges Nearby</div>
                <div className="opacity-75 leading-relaxed">
                  {odishaCtx?.nearby_power_plants?.length ?? 0} nearby power stations and river level gauges checked by exact distance.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigate('/optimize')}
                className="ct-btn-ghost px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Repair Plan
              </button>
              <button
                type="button"
                onClick={() => navigate('/ai')}
                className="ct-btn-ghost px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <BrainCircuit className="w-3.5 h-3.5" /> AI Check
              </button>
              <button
                type="button"
                onClick={() => navigate('/datasets')}
                className="ct-btn-ghost px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Database className="w-3.5 h-3.5" /> Data Sources
              </button>
            </div>
          </div>
        </div>
      </section>

      {twin && (
        <MailDispatchModal
          open={mailOpen}
          onClose={() => setMailOpen(false)}
          cityId={activeCityId}
          cityName={twin.city_name}
          scenario={scenario}
          renderBlobUri={
            uploadedSummary?.blender_render?.renders?.[0]?.url
              ? String(uploadedSummary.blender_render.renders[0].url).split('/api/v1/exports/blob/').pop()
              : null
          }
          initialPackage={uploadedSummary?.mail_package || null}
        />
      )}
    </div>
  );
}
