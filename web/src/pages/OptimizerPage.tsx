import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, CheckCircle2, Loader2, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay, CyberSkeletonGrid } from '../components/CyberHudPrimitives';
import { BeforeAfterDivider, MagneticText, OdometerNumber, SpotlightCard, TextDecode } from '../components/motion';
import { plainActionTitle } from '../lib/plainLabels';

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
              className="ct-card p-5 border-l-4 border-l-emerald-500 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-300 font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Plain Summary for ${optimization.total_cost_usd_k}k Spent (Out of ${optimization.budget_usd_k}k Budget)</span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                  Choosing these <b>{optimization.selected_interventions.length} protections</b> keeps{' '}
                  <b><OdometerNumber value={imp.nodes_saved} /> more {imp.nodes_saved === 1 ? 'facility' : 'facilities'}</b> working and helps{' '}
                  <b><OdometerNumber value={imp.people_saved} /> more people</b> stay safe with electricity, water, and hospital access.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-4 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 ct-badge-pop">
                <Sparkles className="w-3.5 h-3.5" />
                <OdometerNumber value={imp.disruption_reduction_pct} suffix="% less city disruption" />
              </div>
            </SpotlightCard>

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
                        <p className="text-[11px] opacity-80 leading-snug">
                          Why it matters: keeps <b>{a.marginal_nodes_saved} more {a.marginal_nodes_saved === 1 ? 'place' : 'places'}</b> online and helps{' '}
                          <b>{a.marginal_people_saved.toLocaleString()} people</b>
                          {a.marginal_hospitals_saved > 0 ? ` (saves ${a.marginal_hospitals_saved} hospital!)` : '.'}
                        </p>
                      </SpotlightCard>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:col-span-7 ct-card p-5 space-y-3">
                <h2 className="font-display text-sm">Every Option We Compared</h2>
                <div className="ct-table-wrap max-h-[420px]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0">
                      <tr>
                        <th className="p-2.5 text-left">Protection Action</th>
                        <th className="p-2.5 text-right">Cost</th>
                        <th className="p-2.5 text-right">People Helped</th>
                        <th className="p-2.5 text-right">Places Saved</th>
                        <th className="p-2.5 text-center">Decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {optimization.evaluated_candidates.map((c: any) => (
                        <tr key={c.action_id}>
                          <td className="p-2.5 font-medium">{plainActionTitle(c.title)}</td>
                          <td className="p-2.5 text-right font-mono">${c.cost_usd_k}k</td>
                          <td className="p-2.5 text-right font-mono">{c.marginal_people_saved.toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{c.marginal_nodes_saved}</td>
                          <td className="p-2.5 text-center">
                            {c.selected ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                Picked
                              </span>
                            ) : (
                              <span className="text-[11px] opacity-50">Skipped</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
