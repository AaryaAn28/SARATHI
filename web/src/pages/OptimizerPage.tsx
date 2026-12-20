import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay, CyberSkeletonGrid } from '../components/CyberHudPrimitives';
import { BeforeAfterDivider, MagneticText, OdometerNumber, SpotlightCard, TextDecode } from '../components/motion';
import { plainActionTitle, plainSectorName } from '../lib/plainLabels';

export function OptimizerPage() {
  const navigate = useNavigate();
  const {
    activeCityId,
    twin,
    optimization,
    loadingOptimization,
    runOptimization,
    setTwinViewMode,
    theme,
  } = useStudioStore();
  const isLight = theme === 'light';
  const [budget, setBudget] = useState(160);
  const [showSupportInspector, setShowSupportInspector] = useState(true);
  const [supportTab, setSupportTab] = useState<'direct' | 'cascade' | 'unsupported'>('cascade');
  const [inspectedCandidate, setInspectedCandidate] = useState<any | null>(null);

  useEffect(() => {
    if (!optimization && !loadingOptimization) {
      void runOptimization(budget);
    }
  }, [activeCityId, optimization, loadingOptimization, budget, runOptimization]);

  const base = optimization?.baseline_summary;
  const opt = optimization?.optimized_summary;
  const imp = optimization?.improvement;
  const totalNodes = Math.max(1, base?.total_nodes || twin?.nodes.length || 1);
  const baseFailPct = base ? Math.round((base.failed_nodes_count / totalNodes) * 100) : 0;
  const optFailPct = opt ? Math.round((opt.failed_nodes_count / totalNodes) * 100) : 0;
  const popCap = Math.max(1, base?.estimated_people_affected || 1);
  const optPopPct = opt ? Math.round((opt.estimated_people_affected / popCap) * 100) : 0;

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="ct-eyebrow"><TextDecode text="Smart Budget Planner" /></span>
          <h1 className="font-display text-2xl sm:text-3xl"><MagneticText text="Best Way to Protect the City" /></h1>
          <p className="text-xs sm:text-sm opacity-75 max-w-2xl">
            Slide your available emergency budget below. We pick the exact generators, flood walls, and backup lines that keep the most hospitals and homes working.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 ct-surface-sub px-3.5 py-2 text-xs">
            <span className="opacity-75 font-medium">Budget:</span>
            <input
              type="range"
              min={30}
              max={500}
              step={10}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-36 accent-emerald-600 dark:accent-amber-400 cursor-pointer"
            />
            <span className={`font-mono font-bold ${isLight ? 'text-[#14532D]' : 'text-amber-300'}`}>
              ${budget}k
            </span>
          </div>

          <button
            type="button"
            disabled={loadingOptimization}
            onClick={() => void runOptimization(budget)}
            className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {loadingOptimization ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sliders className="w-3.5 h-3.5" />}
            {loadingOptimization ? 'Finding Best Plan...' : 'Update Plan'}
          </button>

          <button
            type="button"
            disabled={!optimization || loadingOptimization}
            onClick={() => {
              setTwinViewMode('after_opt');
              navigate('/twin');
            }}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Box className="w-3.5 h-3.5" /> See Protections in 3D
          </button>
        </div>
      </div>

      {loadingOptimization ? (
        <div className="space-y-4">
          <CyberSkeletonGrid count={4} />
          <CyberLoadingOverlay
            title={`Building the Best Plan Under $${budget}k`}
            subtitle="Testing flood walls, mobile generators, and backup power lines to protect the most people..."
            estimatedSeconds={4}
          />
        </div>
      ) : (
        optimization && base && opt && imp && (
          <>
            {/* Plain-English Story Banner */}
            <SpotlightCard
              accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(16, 185, 129, 0.35)'}
              className="ct-card p-5 border-l-4 border-l-emerald-500 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-300 font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Plain Summary for ${optimization.total_cost_usd_k}k Spent (Out of ${optimization.budget_usd_k}k Budget)</span>
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                    Choosing these <b>{optimization.selected_interventions.length} protections</b> keeps{' '}
                    <b><OdometerNumber value={imp.nodes_saved} /> more {imp.nodes_saved === 1 ? 'facility' : 'facilities'}</b> working and helps{' '}
                    <b><OdometerNumber value={imp.people_saved} /> more people</b> stay safe with electricity, water, and hospital access.
                  </p>
                  {optimization.support_overview?.why_plan_chosen && (
                    <p className="text-xs opacity-80 leading-relaxed pt-0.5">
                      <b>Why this plan was chosen:</b> {optimization.support_overview.why_plan_chosen}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-4 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 ct-badge-pop">
                    <Sparkles className="w-3.5 h-3.5" />
                    <OdometerNumber value={imp.disruption_reduction_pct} suffix="% less city disruption" />
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-support-inspector"
                    onClick={() => setShowSupportInspector((v) => !v)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-[#1E6B47] text-white border-[#14532D] hover:bg-[#14532D]'
                        : 'bg-white text-[#050507] border-white hover:bg-zinc-200'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{showSupportInspector ? 'Hide Supported & Unsupported' : 'Show Supported vs Unsupported'}</span>
                    {showSupportInspector ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </SpotlightCard>

            {/* Full Portfolio Support & Unsupported Breakdown ("If fixed, what else it supports & what stays exposed") */}
            {showSupportInspector && optimization.support_overview && (
              <section data-testid="support-inspector-panel" className="ct-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm sm:text-base flex items-center gap-2">
                      <Layers className="w-4 h-4 text-emerald-600" />
                      <span>What This Plan Supports vs What Remains Unsupported</span>
                    </h2>
                    <p className="text-xs opacity-75 mt-0.5">
                      Inspect every building saved directly, downstream facilities unlocked down the utility chain, and gaps still remaining under ${optimization.budget_usd_k}k.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSupportTab('cascade')}
                      data-testid="tab-cascade-supported"
                      className={`px-3 py-1.5 rounded-full font-bold border transition ${
                        supportTab === 'cascade'
                          ? 'bg-emerald-700 text-white border-emerald-800'
                          : 'border-black/15 dark:border-white/15 opacity-75'
                      }`}
                    >
                      If Fixed, Also Supports ({optimization.support_overview.cascade_supported?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupportTab('direct')}
                      data-testid="tab-direct-protected"
                      className={`px-3 py-1.5 rounded-full font-bold border transition ${
                        supportTab === 'direct'
                          ? 'bg-teal-700 text-white border-teal-800'
                          : 'border-black/15 dark:border-white/15 opacity-75'
                      }`}
                    >
                      Directly Fixed ({optimization.support_overview.directly_protected?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupportTab('unsupported')}
                      data-testid="tab-still-unsupported"
                      className={`px-3 py-1.5 rounded-full font-bold border transition ${
                        supportTab === 'unsupported'
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'border-black/15 dark:border-white/15 opacity-75'
                      }`}
                    >
                      Still Unsupported ({optimization.support_overview.still_unsupported?.length || 0})
                    </button>
                  </div>
                </div>

                {supportTab === 'cascade' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {(optimization.support_overview.cascade_supported || []).length === 0 ? (
                      <div className="md:col-span-2 xl:col-span-3 text-xs opacity-70 py-3">
                        No secondary cascading rescues recorded yet under this budget — increase budget or protect an upstream substation.
                      </div>
                    ) : (
                      (optimization.support_overview.cascade_supported || []).map((item: any) => (
                        <div key={item.node_id} className="ct-surface-sub p-3.5 rounded-xl border-l-4 border-l-emerald-500 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2 font-bold">
                            <span className="truncate">{item.name}</span>
                            <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              {plainSectorName(item.sector)}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <ArrowRight className="w-3 h-3 shrink-0" />
                            <span className="truncate">Unlocked by: {plainActionTitle(item.supported_by)}</span>
                          </div>
                          <p className="text-[11px] opacity-80 leading-snug">{item.reason}</p>
                          <div className="text-[10px] opacity-70 font-mono">
                            Serves {Number(item.population_served || 0).toLocaleString()} citizens
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {supportTab === 'direct' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {(optimization.support_overview.directly_protected || []).length === 0 ? (
                      <div className="md:col-span-2 xl:col-span-3 text-xs opacity-70 py-3">
                        No facilities directly hardened under this budget yet.
                      </div>
                    ) : (
                      (optimization.support_overview.directly_protected || []).map((item: any) => (
                        <div key={item.node_id} className="ct-surface-sub p-3.5 rounded-xl border-l-4 border-l-teal-500 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2 font-bold">
                            <span className="truncate">{item.name}</span>
                            <span className="shrink-0 font-mono text-teal-700 dark:text-teal-300">${item.cost_usd_k}k</span>
                          </div>
                          <div className="text-[11px] font-semibold opacity-85">{plainActionTitle(item.action_title)}</div>
                          <p className="text-[11px] opacity-75 leading-snug">{item.reason}</p>
                          <div className="text-[10px] opacity-70 font-mono">
                            {plainSectorName(item.sector)} &bull; Serves {Number(item.population_served || 0).toLocaleString()} people
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {supportTab === 'unsupported' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {(optimization.support_overview.still_unsupported || []).length === 0 ? (
                      <div className="md:col-span-2 xl:col-span-3 text-xs text-emerald-700 font-semibold py-3">
                        All critical facilities are protected and supported under this plan!
                      </div>
                    ) : (
                      (optimization.support_overview.still_unsupported || []).map((item: any) => (
                        <div key={item.node_id} className="ct-surface-sub p-3.5 rounded-xl border-l-4 border-l-rose-500 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2 font-bold">
                            <span className="truncate flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              {item.name}
                            </span>
                            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              {item.status === 'DEGRADED' ? 'Strained' : 'Unsupported'}
                            </span>
                          </div>
                          <p className="text-[11px] opacity-80 leading-snug">{item.causal_reason}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px]">
                            <span className="opacity-70 font-mono">
                              {Number(item.population_served || 0).toLocaleString()} citizens &bull; {item.downstream_dependents_count} links
                            </span>
                            {item.cheapest_fix_cost_usd_k && (
                              <button
                                type="button"
                                onClick={() => {
                                  const bumped = Math.min(500, Math.max(budget + 10, Math.ceil((optimization.total_cost_usd_k + item.cheapest_fix_cost_usd_k) / 10) * 10));
                                  setBudget(bumped);
                                  void runOptimization(bumped);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/35 font-bold inline-flex items-center gap-1 hover:brightness-105"
                              >
                                <PlusCircle className="w-3 h-3" />
                                Fund Fix (+${item.cheapest_fix_cost_usd_k}k)
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Interactive Before vs After Divider Wipe */}
            <BeforeAfterDivider
              beforeLabel="Without Protection"
              beforeMetric={`${base.failed_nodes_count} of ${totalNodes} offline`}
              beforeDetail={`${base.estimated_people_affected.toLocaleString()} people affected`}
              afterLabel={`With Recommended Plan ($${optimization.total_cost_usd_k}k)`}
              afterMetric={`${opt.failed_nodes_count} of ${totalNodes} offline`}
              afterDetail={`${opt.estimated_people_affected.toLocaleString()} people affected`}
            />

            {/* Visual Before vs After Comparison Bars */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="ct-card p-5 space-y-3">
                <div className="font-display text-sm">Facilities Going Offline</div>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="opacity-75">Without Protection</span>
                      <span className="font-bold text-rose-500">{base.failed_nodes_count} of {totalNodes} offline</span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full transition-all" style={{ width: `${baseFailPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="opacity-75">With Recommended Plan</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">{opt.failed_nodes_count} of {totalNodes} offline</span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${optFailPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="ct-card p-5 space-y-3">
                <div className="font-display text-sm">People Affected by Outages</div>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="opacity-75">Without Protection</span>
                      <span className="font-bold text-rose-500">{base.estimated_people_affected.toLocaleString()} people</span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full transition-all" style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="opacity-75">With Recommended Plan</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">{opt.estimated_people_affected.toLocaleString()} people</span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(100, optPopPct)}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Recommended Actions + Full Comparison Table */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-5 ct-card p-5 space-y-3">
                <h2 className="font-display text-sm text-emerald-600 dark:text-emerald-400">
                  What You Should Do First ({optimization.selected_interventions.length} Chosen)
                </h2>
                {optimization.selected_interventions.length === 0 ? (
                  <p className="text-xs opacity-70 py-6">Increase the budget slider to afford the first protective action.</p>
                ) : (
                  <div className="space-y-3 ct-stagger">
                    {optimization.selected_interventions.map((a: any, idx: number) => (
                      <SpotlightCard
                        key={a.action_id}
                        accent="rgba(16, 185, 129, 0.30)"
                        className="ct-surface-sub p-4 border-l-4 border-l-emerald-500 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span className="font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            <span>Step {idx + 1}: {plainActionTitle(a.title)}</span>
                          </span>
                          <span className="font-mono font-bold shrink-0">${a.cost_usd_k}k</span>
                        </div>
                        <p className="text-[11px] opacity-85 leading-snug">
                          {a.why_decision || (
                            <>
                              Why it matters: keeps <b>{a.marginal_nodes_saved} more {a.marginal_nodes_saved === 1 ? 'place' : 'places'}</b> online and helps{' '}
                              <b>{a.marginal_people_saved.toLocaleString()} people</b>
                              {a.marginal_hospitals_saved > 0 ? ` (saves ${a.marginal_hospitals_saved} hospital!)` : '.'}
                            </>
                          )}
                        </p>
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectedCandidate(a)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/20 transition"
                          >
                            If Fixed, See What It Supports ({(a.supported_nodes_if_fixed || []).length}) &amp; Misses
                          </button>
                        </div>
                      </SpotlightCard>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:col-span-7 ct-card p-5 space-y-3">
                <h2 className="font-display text-sm">Every Option We Compared (Decisions &amp; Reasoning)</h2>
                <div className="ct-table-wrap max-h-[460px]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0">
                      <tr>
                        <th className="p-2.5 text-left">Protection Action &amp; Why Decided</th>
                        <th className="p-2.5 text-right">Cost</th>
                        <th className="p-2.5 text-right">People Helped</th>
                        <th className="p-2.5 text-right">Places Saved</th>
                        <th className="p-2.5 text-center">Decision &amp; Support</th>
                      </tr>
                    </thead>
                    <tbody>
                      {optimization.evaluated_candidates.map((c: any) => (
                        <tr key={c.action_id}>
                          <td className="p-2.5">
                            <div className="font-semibold">{plainActionTitle(c.title)}</div>
                            {c.why_decision && (
                              <div className="text-[11px] opacity-75 leading-snug mt-0.5 max-w-md">{c.why_decision}</div>
                            )}
                          </td>
                          <td className="p-2.5 text-right font-mono">${c.cost_usd_k}k</td>
                          <td className="p-2.5 text-right font-mono">{c.marginal_people_saved.toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{c.marginal_nodes_saved}</td>
                          <td className="p-2.5 text-center space-y-1">
                            <div>
                              {c.selected ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                  Picked
                                </span>
                              ) : (
                                <span className="text-[11px] opacity-60">Skipped</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setInspectedCandidate(c)}
                              className="text-[10px] font-bold underline text-emerald-700 dark:text-emerald-300 hover:opacity-80"
                            >
                              Supports ({(c.supported_nodes_if_fixed || []).length})
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Per-Action Modal: "If this single fix is applied, what does it support & leave unsupported?" */}
            {inspectedCandidate && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[9995] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setInspectedCandidate(null);
                }}
              >
                <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-white/20 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Single-Action Dependency Impact Analysis
                      </div>
                      <div className="font-display text-base">{plainActionTitle(inspectedCandidate.title)} (${inspectedCandidate.cost_usd_k}k)</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedCandidate(null)}
                      aria-label="Close inspector"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-5 overflow-y-auto space-y-4 text-xs">
                    {inspectedCandidate.why_decision && (
                      <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 leading-relaxed">
                        <b>Decision Reasoning:</b> {inspectedCandidate.why_decision}
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="ct-surface-sub p-2.5">
                        <div className="text-[10px] opacity-70">Facilities Saved</div>
                        <div className="font-display text-lg text-emerald-600">{(inspectedCandidate.supported_nodes_if_fixed || []).length}</div>
                      </div>
                      <div className="ct-surface-sub p-2.5">
                        <div className="text-[10px] opacity-70">Residents Helped</div>
                        <div className="font-display text-lg">{Number(inspectedCandidate.marginal_people_saved || 0).toLocaleString()}</div>
                      </div>
                      <div className="ct-surface-sub p-2.5">
                        <div className="text-[10px] opacity-70">Still Unsupported Alone</div>
                        <div className="font-display text-lg text-rose-600">{inspectedCandidate.still_unsupported_count ?? 0}</div>
                      </div>
                    </div>
                    <div>
                      <div className="font-bold mb-2">
                        Facilities Directly Protected &amp; Downstream Services Supported If Fixed:
                      </div>
                      {(inspectedCandidate.supported_nodes_if_fixed || []).length === 0 ? (
                        <div className="opacity-70 py-3">This isolated action does not restore a full failed node under peak hazard alone.</div>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {(inspectedCandidate.supported_nodes_if_fixed || []).map((sn: any) => (
                            <div key={sn.node_id} className="ct-surface-sub p-3 rounded-xl flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold truncate">{sn.name}</div>
                                <div className="text-[11px] opacity-75">
                                  {sn.relationship} &bull; {plainSectorName(sn.sector)}
                                </div>
                              </div>
                              <div className="text-right shrink-0 font-mono text-[11px]">
                                {Number(sn.population_served || 0).toLocaleString()} people
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
