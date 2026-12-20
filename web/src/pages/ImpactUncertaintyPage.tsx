import React, { useEffect, useState } from 'react';
import { Activity, Download, FileText, Loader2, Mail, Play } from 'lucide-react';
import { API_ORIGIN, extractApiError } from '../lib/api';
import { plainSectorName, plainUncertaintyTier } from '../lib/plainLabels';
import { useStudioStore } from '../stores/studioStore';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { CyberLoadingOverlay, CyberSkeletonGrid } from '../components/CyberHudPrimitives';
import { MailDispatchModal } from '../components/MailDispatchModal';
import { MagneticText, TextDecode } from '../components/motion';

export function ImpactUncertaintyPage() {
  const {
    activeCityId,
    twin,
    scenario,
    simulation,
    monteCarlo,
    loadingMonteCarlo,
    runMonteCarlo,
    lastPdfReport,
    loadingPdf,
    exportPdfReport,
    expertMode,
  } = useStudioStore();
  const [nTrials, setNTrials] = useState(60);
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'geojson' | null>(null);
  const [mailOpen, setMailOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const exportingPdf = loadingPdf;
  const pdfLink = lastPdfReport
    ? { url: `${API_ORIGIN}${lastPdfReport.url}`, filename: lastPdfReport.filename, sha256: lastPdfReport.sha256 }
    : null;

  useEffect(() => {
    if (!monteCarlo && !loadingMonteCarlo) {
      runMonteCarlo(nTrials);
    }
  }, [activeCityId, monteCarlo]);

  const handleExportPdf = async () => {
    setErr(null);
    await exportPdfReport();
  };

  const handleDownloadPost = async (endpoint: 'csv' | 'geojson', filename: string) => {
    setExportingFormat(endpoint);
    setErr(null);
    try {
      const res = await fetch(`${API_ORIGIN}/api/v1/exports/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenario),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(extractApiError(e, `Failed to export ${endpoint.toUpperCase()}.`));
    } finally {
      setExportingFormat(null);
    }
  };

  const mcNodes = monteCarlo ? (Object.values(monteCarlo.node_uncertainty) as any[]) : [];
  mcNodes.sort((a, b) => b.shannon_entropy - a.shannon_entropy);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="ct-eyebrow"><TextDecode text="People Affected & Plain-English Reports" /></span>
          <h1 className="font-display text-2xl"><MagneticText text="People Impacted & Executive Reports" /></h1>
          <p className="text-xs opacity-75 max-w-2xl leading-relaxed">
            {expertMode
              ? 'Population-weighted service disruption paired with Monte Carlo hazard uncertainty bounds and PDF/CSV/GeoJSON exports.'
              : 'Simple breakdown of how many people lose electricity, clean water, or hospital care — plus 1-click PDF report downloads.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportPdf} disabled={exportingPdf} className="ct-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
            {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            {exportingPdf ? 'Capturing Disaster & Building PDF...' : 'Export PDF Report (With Live Disaster Photos)'}
          </button>
          <button
            type="button"
            disabled={exportingFormat === 'csv'}
            onClick={() => handleDownloadPost('csv', `cascadetwin_${activeCityId}.csv`)}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {exportingFormat === 'csv' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Export CSV
          </button>
          <button
            type="button"
            disabled={exportingFormat === 'geojson'}
            onClick={() => handleDownloadPost('geojson', `cascadetwin_${activeCityId}.geojson`)}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {exportingFormat === 'geojson' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Export Map
          </button>
          <button
            type="button"
            onClick={() => setMailOpen(true)}
            className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" /> Mail Report (.eml)
          </button>
        </div>
      </div>

      {expertMode ? (
        <IntelligenceExplainer
          title="Human Impact, Exposure & Uncertainty"
          whatItIs="Population-weighted service disruption analyzer paired with Monte Carlo hazard perturbation trials and executive report exports (PDF, CSV, Mail, UE5)."
          whyItExists="Counting offline buildings alone hides human harm; hospital outages and residential service disruptions must be bounded by hazard uncertainty."
          dataUsed="WorldPop 2024 100m gridded population estimates assigned to facility catchment areas, hospital criticality weights, and active cascade node states."
          calculates="Runs N probabilistic hazard perturbations around the baseline storm/flood to compute P50 median & P90 worst-case affected population plus Shannon uncertainty entropy."
          resultMeaning="Distinguishes high-confidence safe/failed assets from boundary-uncertain assets where small flood depth changes flip survival outcomes."
          userInteraction="Adjust Monte Carlo trial counts, filter fragile/uncertain assets, capture live 3D screenshots, or export audit-ready PDF & email briefings."
          platformConnection="Syncs live with the active scenario, AI Shannon entropy flags, and 3D Viewport PNG snapshots for downloadable executive packs."
          limitations="WorldPop 100m reflects gridded residential distribution — NOT dynamic daytime workplace occupancy or live hospital inpatient counts."
        />
      ) : (
        <div className="ct-surface-sub p-4 text-xs leading-relaxed">
          <b>What this page tells you:</b> See how many residents lose power, drinking water, or hospital care during this disaster, check best-vs-worst weather outcomes, and click <b>Export PDF Report</b> above to automatically capture the disaster on your 3D city model and download an easy-to-read report.
        </div>
      )}

      {err && <div className="px-4 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300">{err}</div>}

      {pdfLink && (
        <div className="ct-surface-sub p-4 border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-semibold text-emerald-500">Executive PDF Report Ready</div>
            {expertMode && <div className="font-mono text-[10px] opacity-75">SHA-256: {pdfLink.sha256}</div>}
          </div>
          <a href={pdfLink.url} download={pdfLink.filename} className="ct-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download PDF
          </a>
        </div>
      )}

      {simulation && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 ct-stagger">
          <div className="ct-card p-5 space-y-1">
            <div className="text-xs opacity-70">Residents Affected</div>
            <div className="font-display text-2xl text-amber-500">{simulation.summary.estimated_people_affected.toLocaleString()}</div>
            <div className="text-[11px] opacity-70">Households losing electricity or water</div>
          </div>
          <div className="ct-card p-5 space-y-1">
            <div className="text-xs opacity-70">{expertMode ? 'High-Need Exposure Score' : 'Vulnerable Homes Hit'}</div>
            <div className="font-display text-2xl">{Math.round(simulation.summary.equity_weighted_impact).toLocaleString()}</div>
            <div className="text-[11px] opacity-70">Extra risk in low-lying neighborhoods</div>
          </div>
          <div className="ct-card p-5 space-y-1">
            <div className="text-xs opacity-70">{expertMode ? 'Resilience Debt Index' : 'Outage Severity Points'}</div>
            <div className="font-display text-2xl text-rose-500">{simulation.summary.resilience_debt_index}</div>
            <div className="text-[11px] opacity-70">{expertMode ? 'Critical demand × outage hours' : 'Combines outage length & essential services'}</div>
          </div>
          <div className="ct-card p-5 space-y-1">
            <div className="text-xs opacity-70">Hospitals &amp; Drinking Water</div>
            <div className="font-display text-2xl text-rose-500">{simulation.summary.hospitals_offline} Offline</div>
            <div className="text-[11px] opacity-70">Drinking water loss: {simulation.summary.water_outage_pct}%</div>
          </div>
        </div>
      )}

      <div className="ct-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-sm flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-500" />
              <span>Weather &amp; Severity Uncertainty Check</span>
            </div>
            <p className="text-xs opacity-70 mt-0.5">
              Tests dozens of slight shifts in rainfall, flood depth, and wind to spot borderline buildings that could go either way.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select aria-label="Uncertainty Test Runs" value={nTrials} onChange={(e) => setNTrials(Number(e.target.value))} className="ct-input px-2.5 py-1.5 text-xs">
              <option value={30}>30 Test Runs</option>
              <option value={60}>60 Test Runs</option>
              <option value={120}>120 Test Runs</option>
            </select>
            <button
              type="button"
              disabled={loadingMonteCarlo}
              onClick={() => runMonteCarlo(nTrials)}
              className="ct-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              {loadingMonteCarlo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {loadingMonteCarlo ? 'Checking...' : 'Check Uncertainty'}
            </button>
          </div>
        </div>

        {loadingMonteCarlo ? (
          <div className="space-y-4">
            <CyberSkeletonGrid count={4} />
            <CyberLoadingOverlay
              title={`Running ${nTrials} Weather Variation Tests`}
              subtitle="Measuring likely impact range and identifying borderline buildings..."
              estimatedSeconds={Math.max(4, Math.round(nTrials * 0.14))}
            />
          </div>
        ) : (
          monteCarlo && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="ct-surface-sub p-3.5">
                  <div className="text-[11px] opacity-65">Typical People Hit</div>
                  <div className="font-mono text-base font-bold mt-0.5">{Math.round(monteCarlo.people_affected.median).toLocaleString()}</div>
                </div>
                <div className="ct-surface-sub p-3.5">
                  <div className="text-[11px] opacity-65">Likely Impact Range</div>
                  <div className="font-mono text-sm font-bold mt-0.5">
                    {Math.round(monteCarlo.people_affected.p10 / 1000)}k – {Math.round(monteCarlo.people_affected.p90 / 1000)}k
                  </div>
                </div>
                <div className="ct-surface-sub p-3.5">
                  <div className="text-[11px] opacity-65">{expertMode ? 'Boundary Entropy H(p)' : 'Weather Prediction Clarity'}</div>
                  <div className="font-mono text-base font-bold text-amber-500 mt-0.5">
                    {expertMode
                      ? monteCarlo.mean_boundary_entropy
                      : `${Math.max(0, Math.round((1 - Number(monteCarlo.mean_boundary_entropy || 0)) * 100))}% Clear`}
                  </div>
                </div>
                <div className="ct-surface-sub p-3.5">
                  <div className="text-[11px] opacity-65">Hospitals Usually Hit</div>
                  <div className="font-mono text-base font-bold text-rose-500 mt-0.5">
                    {Math.round(Number(monteCarlo.hospitals_offline_mean || 0))} hospitals
                  </div>
                </div>
              </div>

              <div className="ct-table-wrap max-h-80">
                <table className="w-full text-xs border-separate border-spacing-0">
                  <thead className="sticky top-0 z-20">
                    <tr>
                      <th className="p-2.5 text-left">Facility</th>
                      <th className="p-2.5 text-right">Chance of Failing</th>
                      {expertMode && <th className="p-2.5 text-right">Shannon Entropy H(p)</th>}
                      <th className="p-2.5 text-center">Status Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mcNodes.map((n) => (
                      <tr key={n.node_id}>
                        <td className="p-2.5 font-semibold">
                          {n.name} <span className="text-[11px] opacity-65">({plainSectorName(n.sector)})</span>
                        </td>
                        <td className="p-2.5 text-right font-mono">{(n.failure_probability * 100).toFixed(0)}%</td>
                        {expertMode && <td className="p-2.5 text-right font-mono text-amber-500">{n.shannon_entropy}</td>}
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              n.uncertainty_tier === 'HIGH_RISK'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                : n.uncertainty_tier === 'UNCERTAIN_BOUNDARY'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            }`}
                          >
                            {plainUncertaintyTier(n.uncertainty_tier)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        )}
      </div>

      <MailDispatchModal
        open={mailOpen}
        onClose={() => setMailOpen(false)}
        cityId={activeCityId}
        cityName={twin?.city_name || activeCityId}
        scenario={scenario}
      />
    </div>
  );
}
