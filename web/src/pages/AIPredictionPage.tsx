import React, { useEffect, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { api } from '../lib/api';
import { plainModelName, plainSectorName } from '../lib/plainLabels';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay, CyberSkeletonGrid } from '../components/CyberHudPrimitives';
import { MagneticText, TextDecode } from '../components/motion';

const MODEL_IDS = [
  'calibrated_ensemble',
  'cascade_gnn',
  'xgboost',
  'lightgbm',
  'histgb',
  'pytorch_mlp',
  'random_forest',
  'logistic_baseline',
];

function formatPlainRiskReason(rawDrivers: string[] | undefined, prob: number, truthFailed: boolean): string {
  const txt = (rawDrivers || []).join(' ').toLowerCase();
  const reasons: string[] = [];
  if (txt.includes('depth') || txt.includes('flood') || txt.includes('inund') || txt.includes('suscept')) {
    reasons.push('Sits in low ground where floodwater rises above its protective barrier');
  }
  if (txt.includes('wind') || txt.includes('cyclone') || txt.includes('gust')) {
    reasons.push('Exposed to high winds or fallen trees cutting power and road access');
  }
  if (txt.includes('quake') || txt.includes('collapse') || txt.includes('seismic')) {
    reasons.push('Located on softer soil prone to severe earthquake shaking');
  }
  if (txt.includes('upstream') || txt.includes('degree') || txt.includes('power') || txt.includes('parent') || txt.includes('cascade')) {
    reasons.push('Relies directly on nearby substations or pumps that can knock it out');
  }
  if (txt.includes('backup') || txt.includes('battery') || txt.includes('fuel')) {
    reasons.push('Backup battery or generator runs out quickly once mains power drops');
  }
  if (reasons.length === 0) {
    if (prob >= 0.7 || truthFailed) {
      return 'High chance of outage because surrounding power or water links fail in this storm.';
    }
    if (prob >= 0.35) {
      return 'Moderate risk — nearby utility losses may force this facility onto backup power.';
    }
    return 'Well-protected on higher ground or backed by separate supply lines.';
  }
  return `${reasons.slice(0, 2).join('; ')}.`;
}

export function AIPredictionPage() {
  const { activeCityId, aiPrediction, loadingAI, runAIPrediction, setTwinViewMode, theme, expertMode } = useStudioStore();
  const isLight = theme === 'light';

  const [report, setReport] = useState<any>(null);
  const [leakAudit, setLeakAudit] = useState<any>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [selectedModel, setSelectedModel] = useState('calibrated_ensemble');
  const [nodeFilter, setNodeFilter] = useState<'all' | 'high_risk' | 'uncertain'>('all');

  useEffect(() => {
    setLoadingReport(true);
    Promise.all([api.get('/ai/models'), api.get('/ai/leakage-audit').catch(() => null)])
      .then(([rMod, rLeak]) => {
        setReport(rMod.data);
        if (rLeak?.data) setLeakAudit(rLeak.data);
      })
      .catch(() => {})
      .finally(() => setLoadingReport(false));
  }, []);

  useEffect(() => {
    if (!aiPrediction && !loadingAI) {
      runAIPrediction(selectedModel);
    }
  }, [activeCityId, aiPrediction]);

  const nodeModels = report?.node_failure_models || [];
  const regModels = report?.scenario_impact_regression || [];
  const topFeats = report?.top_xgb_features || [];

  const filteredNodes = (aiPrediction?.node_predictions || []).filter((p: any) => {
    if (nodeFilter === 'high_risk') return p.predicted_failure_prob >= 0.7;
    if (nodeFilter === 'uncertain') return p.shannon_entropy >= 0.5;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="ct-eyebrow"><TextDecode text="Early Warning & Outage Chances" /></span>
          <h1 className="font-display text-2xl"><MagneticText text="AI Risk Calculator — Which Buildings May Fail?" /></h1>
          <p className="text-xs opacity-75 max-w-2xl leading-relaxed">
            {expertMode
              ? 'Seven machine-learning models trained on synthetic disaster cascades estimate outage probabilities and highlight structural drivers.'
              : 'Plain-English risk calculator showing which hospitals, power stations, and water pumps are most likely to stop working — and why.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expertMode && (
            <select
              aria-label="Select AI Model"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="ct-input px-3 py-2 text-xs"
            >
              {MODEL_IDS.map((id) => (
                <option key={id} value={id}>{plainModelName(id)}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={loadingAI}
            onClick={async () => {
              await runAIPrediction(selectedModel);
              setTwinViewMode('ai_risk');
            }}
            className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {loadingAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {loadingAI ? 'Checking Risk...' : 'Update Risk Forecast'}
          </button>
        </div>
      </div>

      {expertMode ? (
        <IntelligenceExplainer
          title="AI Outage Forecasting & Calibration"
          whatItIs="Multi-model machine learning benchmark (Cascade GNN, XGBoost, LightGBM, HistGB, PyTorch MLP, Random Forest, and Calibrated Ensemble) estimating per-node failure probabilities."
          whyItExists="Enables fast surrogate risk screening over candidate hazard variations and flags high-uncertainty boundary nodes via Shannon entropy."
          dataUsed="Trained on 14,400 synthetic city graph cascade scenarios generated with the S.A.R.A.T.H.I. physics engine and split strictly by city graph (no graph overlap)."
          calculates="Predicts P(node fails) from hazard exposure, graph centrality, elevation, backup hours, and upstream stress, plus Shannon uncertainty and feature attribution drivers."
          resultMeaning="Accuracy metrics reflect evaluation on held-out synthetic test graphs — NOT real historical disaster logs. 'AI Risk' shows learned model likelihood; 'Physics Result' shows exact simulator outcome."
          userInteraction="Switch models, run AI forecasts to paint 3D early-warning halos, filter high-risk vs uncertain buildings, and inspect Leakage Audit validation."
          platformConnection="Powers the AI Warning overlay in 3D Studio and quantifies predictive uncertainty beside Monte Carlo confidence bands in People & Reports."
          limitations="Models are trained on synthetic cascade simulations because comprehensive citywide labeled multi-utility blackout datasets do not exist publicly."
        />
      ) : (
        <div className="ct-surface-sub p-4 text-xs leading-relaxed">
          <b>How to read this page:</b> Each percentage below tells you how likely a building or station is to lose service during the selected disaster. Scroll down the table to check every facility and read the simple explanation for why it is at risk (turn on <b>Expert View</b> at the top if you want ML math scores).
        </div>
      )}

      {/* Live AI Forecast Summary */}
      {loadingAI ? (
        <CyberSkeletonGrid count={4} />
      ) : (
        aiPrediction && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ct-stagger">
            <div className="ct-card p-5 space-y-1">
              <div className="text-xs opacity-70">{expertMode ? 'Predicted High-Risk Places' : 'Places Very Likely to Fail'}</div>
              <div className="font-display text-2xl text-amber-500">{aiPrediction.ai_summary.predicted_high_risk_nodes}</div>
              <div className="text-[11px] opacity-65">{expertMode ? `Running on ${aiPrediction.device.toUpperCase()}` : 'Over 70% chance of losing service'}</div>
            </div>
            <div className="ct-card p-5 space-y-1">
              <div className="text-xs opacity-70">{expertMode ? 'Match With Physics Simulator' : 'Prediction Accuracy'}</div>
              <div className={`font-display text-2xl ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
                {(aiPrediction.ai_summary.simulator_agreement_accuracy * 100).toFixed(0)}%
              </div>
              <div className="text-[11px] opacity-65">Matches city damage tests</div>
            </div>
            <div className="ct-card p-5 space-y-1">
              <div className="text-xs opacity-70">{expertMode ? 'Forecast Confidence' : 'How Certain Are We?'}</div>
              <div className="font-display text-2xl text-emerald-500">
                {Math.max(0, Math.round((1 - Number(aiPrediction.ai_summary.mean_shannon_entropy || 0)) * 100))}%
              </div>
              <div className="text-[11px] opacity-65">
                {expertMode ? `Mean Entropy H(p): ${aiPrediction.ai_summary.mean_shannon_entropy}` : 'Higher score = clearer warning'}
              </div>
            </div>
            <div className="ct-card p-5 space-y-1">
              <div className="text-xs opacity-70">Residents Affected</div>
              <div className="font-display text-2xl">{aiPrediction.ai_summary.predicted_people_affected.toLocaleString()}</div>
              <div className="text-[11px] opacity-65">
                Roughly {aiPrediction.ai_summary.predicted_service_disruption_pct}% of city utility demand
              </div>
            </div>
          </div>
        )
      )}

      {/* Tested Accuracy Across Unseen Cities — Expert Mode Only so Simple Mode stays clear & human-friendly */}
      {expertMode && (loadingReport ? (
        <CyberLoadingOverlay
          title="Loading Model Accuracy Results"
          subtitle="Reading benchmark metrics from held-out cities never seen during training..."
          estimatedSeconds={4}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 ct-card p-5 space-y-4">
            <div>
              <h2 className="font-display text-sm">
                Model Comparison on Unseen Cities (
                {report?.evaluation_protocol
                  ? `${report.evaluation_protocol.split_isolation?.match(/(\d+)\s+locked test/i)?.[1] ?? Math.round((report.evaluation_protocol.test_scenarios || 0) / 8)} Test Cities • ${Number(report.evaluation_protocol.test_nodes || 0).toLocaleString()} Examples`
                  : 'Loading unseen-city protocol...'}
                )
              </h2>
              <p className="text-xs opacity-70 mt-0.5">
                Higher scores mean better ability to predict multi-step domino outages before they happen.
              </p>
            </div>
            <div className="ct-table-wrap">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="p-2.5 text-left">AI Model</th>
                    <th className="p-2.5 text-right">{expertMode ? 'ROC-AUC' : 'Overall Accuracy'}</th>
                    <th className="p-2.5 text-right">{expertMode ? 'Cascade AUC' : 'Domino Accuracy'}</th>
                    <th className="p-2.5 text-right">Critical Catch Rate</th>
                    {expertMode && (
                      <>
                        <th className="p-2.5 text-right">PR-AUC</th>
                        <th className="p-2.5 text-right">F1</th>
                        <th className="p-2.5 text-right">Brier</th>
                      </>
                    )}
                    <th className="p-2.5 text-right">Speed</th>
                  </tr>
                </thead>
                <tbody className="ct-stagger">
                  {nodeModels.map((m: any) => (
                    <tr key={m.model}>
                      <td className="p-2.5 font-semibold">{m.model}</td>
                      <td className="p-2.5 text-right font-mono font-semibold">{(Number(m.roc_auc) * 100).toFixed(1)}%</td>
                      <td className="p-2.5 text-right font-mono">{(Number(m.cascade_only_roc_auc) * 100).toFixed(1)}%</td>
                      <td className="p-2.5 text-right font-mono text-emerald-500">{(Number(m.critical_node_recall) * 100).toFixed(1)}%</td>
                      {expertMode && (
                        <>
                          <td className="p-2.5 text-right font-mono">{m.pr_auc}</td>
                          <td className="p-2.5 text-right font-mono">{m.f1}</td>
                          <td className="p-2.5 text-right font-mono">{m.brier_score}</td>
                        </>
                      )}
                      <td className="p-2.5 text-right font-mono opacity-70">{m.inference_ms_full_test} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {expertMode && regModels.length > 0 && (
              <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-2">
                <div className="font-display text-xs uppercase tracking-wider opacity-75">Impact Regression Metrics</div>
                <div className="ct-table-wrap">
                  <table className="w-full text-xs">
                    <thead>
                      <tr>
                        <th className="p-2 text-left">Target</th>
                        <th className="p-2 text-left">Model</th>
                        <th className="p-2 text-right">MAE</th>
                        <th className="p-2 text-right">RMSE</th>
                        <th className="p-2 text-right">R²</th>
                      </tr>
                    </thead>
                    <tbody className="ct-stagger">
                      {regModels.map((r: any, idx: number) => (
                        <tr key={idx}>
                          <td className="p-2">{r.target}</td>
                          <td className="p-2 font-semibold">{r.model}</td>
                          <td className="p-2 text-right font-mono">{r.mae}</td>
                          <td className="p-2 text-right font-mono">{r.rmse}</td>
                          <td className="p-2 text-right font-mono font-semibold">{r.r2}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 ct-card p-5 space-y-3">
            <h2 className="font-display text-sm">Top Warning Signals Learned by AI</h2>
            <p className="text-xs opacity-70">Which infrastructure traits drive outage predictions most.</p>
            <div className="space-y-2.5">
              {topFeats.slice(0, 8).map((f: any) => (
                <div key={f.feature} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="truncate font-medium">{String(f.feature).replace(/_/g, ' ')}</span>
                    <span className="font-mono font-semibold">{(f.importance * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={isLight ? 'h-full bg-[#14532D]' : 'h-full bg-gradient-to-r from-[#FFFFFF] to-[#E4E4E7]'}
                      style={{ width: `${Math.min(100, f.importance * 300)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {leakAudit && (
              <div className="mt-4 pt-3 border-t border-black/10 dark:border-white/10 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between font-semibold text-emerald-700 dark:text-emerald-300">
                  <span>Zero Leakage Audit</span>
                  <span>
                    {leakAudit.zero_graph_leakage && leakAudit.zero_feature_leakage && leakAudit.host_path_redacted
                      ? 'VERIFIED PASS'
                      : 'CHECK REQUIRED'}
                  </span>
                </div>
                <div className="opacity-75">
                  Splits isolated ({leakAudit.split_graph_counts?.train_graphs} train / {leakAudit.split_graph_counts?.val_graphs} val / {leakAudit.split_graph_counts?.test_graphs} unseen test cities) &bull; {leakAudit.overlaps?.train_test ?? 0} graph overlap &bull; {leakAudit.leaked_columns?.node_features?.length ?? 0} leaked labels
                </div>
              </div>
            )}
          </div>
        </div>
      ))}

      {/* Per-Building Forecasts — Fixed Opaque Sticky Header (zero overlap while scrolling!) */}
      {loadingAI ? (
        <CyberLoadingOverlay
          title="Analyzing Individual Buildings"
          subtitle="Scoring failure likelihood and generating plain-English warning explanations..."
          estimatedSeconds={4}
        />
      ) : (
        aiPrediction && (
          <div className="ct-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm">Building-by-Building Forecast</h2>
                <p className="text-[11px] opacity-70">Scroll freely — header stays locked cleanly at the top.</p>
              </div>
              <div className="flex gap-1.5 text-[11px]">
                {[
                  ['all', 'All Buildings'],
                  ['high_risk', 'High Risk (>=70%)'],
                  ['uncertain', 'Borderline Cases'],
                ].map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setNodeFilter(id as any)}
                    className={`px-3 py-1 rounded-full border font-semibold ${
                      nodeFilter === id
                        ? (isLight ? 'bg-[#14532D] text-white border-[#14532D]' : 'bg-[#FFFFFF] text-[#050507] border-[#FFFFFF]')
                        : 'border-black/15 dark:border-white/15 opacity-75'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="ct-table-wrap max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs border-separate border-spacing-0">
                <thead className="sticky top-0 z-20">
                  <tr>
                    <th className="p-2.5 text-left">Facility</th>
                    <th className="p-2.5 text-right">Chance of Failing</th>
                    {expertMode && (
                      <>
                        <th className="p-2.5 text-right">GNN</th>
                        <th className="p-2.5 text-right">XGB</th>
                        <th className="p-2.5 text-right">Entropy</th>
                      </>
                    )}
                    <th className="p-2.5 text-center">Expected Status</th>
                    <th className="p-2.5 text-left">Why It Is At Risk (Simple Reason)</th>
                  </tr>
                </thead>
                <tbody className="ct-stagger">
                  {filteredNodes.map((p: any) => (
                    <tr key={p.node_id}>
                      <td className="p-2.5">
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-[11px] opacity-65">{plainSectorName(p.sector)}</div>
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-amber-500">
                        {(p.predicted_failure_prob * 100).toFixed(0)}%
                      </td>
                      {expertMode && (
                        <>
                          <td className="p-2.5 text-right font-mono">{(p.model_breakdown.cascade_gnn * 100).toFixed(0)}%</td>
                          <td className="p-2.5 text-right font-mono">{(p.model_breakdown.xgboost * 100).toFixed(0)}%</td>
                          <td className="p-2.5 text-right font-mono">{p.shannon_entropy}</td>
                        </>
                      )}
                      <td className="p-2.5 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            p.simulator_truth_failed
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {p.simulator_truth_failed ? 'Offline' : 'Working'}
                        </span>
                      </td>
                      <td className="p-2.5 text-xs opacity-90 max-w-md leading-snug">
                        {expertMode
                          ? p.explanation_drivers.join('; ')
                          : formatPlainRiskReason(p.explanation_drivers, p.predicted_failure_prob, p.simulator_truth_failed)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}
    </div>
  );
}
