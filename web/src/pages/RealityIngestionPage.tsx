import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudRain,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { API_ORIGIN, api, extractApiError } from '../lib/api';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay, ProvenanceBadge } from '../components/CyberHudPrimitives';
import { MagneticText, UnderlineTabs } from '../components/motion';

const CATEGORIES: { id: string; label: string }[] = [
  { id: 'ALL', label: 'All Data' },
  { id: 'REAL_WORLD_OBSERVATIONS', label: 'Weather & Flood' },
  { id: 'REAL_WORLD_GEOGRAPHIC_DATA', label: 'Maps & Elevation' },
  { id: 'PUBLIC_BENCHMARK_DATA', label: 'Power & Water' },
  { id: 'SYNTHETIC_DATA', label: 'Modeled Cities' },
  { id: 'SIMULATION_GENERATED_LABELS', label: 'Training Data' },
];

export function RealityIngestionPage() {
  const { theme, expertMode } = useStudioStore();
  const isLight = theme === 'light';

  const [catalog, setCatalog] = useState<any>(null);
  const [filterCat, setFilterCat] = useState('ALL');
  const [query, setQuery] = useState('');
  const [uploadCat, setUploadCat] = useState('REAL_WORLD_GEOGRAPHIC_DATA');
  const [preview, setPreview] = useState<any>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const res = await api.get('/datasets/catalog');
      setCatalog(res.data);
    } catch (err) {
      setMsg(extractApiError(err, 'Unable to load city data library.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const handlePreview = async (dsId: string) => {
    setPreviewingId(dsId);
    setMsg(null);
    try {
      const res = await api.get(`/datasets/${dsId}/preview?limit=20`);
      setPreview(res.data);
    } catch (err) {
      setMsg(extractApiError(err, 'Unable to preview this file.'));
    } finally {
      setPreviewingId(null);
    }
  };

  const handleUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post(`/datasets/upload?category=${encodeURIComponent(uploadCat)}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMsg(`Added ${res.data.filename} successfully.`);
      await loadCatalog();
    } catch (err) {
      setMsg(extractApiError(err, 'Could not add that file.'));
    } finally {
      setUploading(false);
      ev.target.value = '';
    }
  };

  const allDatasets: any[] = catalog?.datasets || [];
  const summaryCounts = useMemo(() => {
    const real = allDatasets.filter((d) => d.category === 'REAL_WORLD_OBSERVATIONS').length;
    const maps = allDatasets.filter((d) => d.category === 'REAL_WORLD_GEOGRAPHIC_DATA').length;
    const bench = allDatasets.filter((d) => d.category === 'PUBLIC_BENCHMARK_DATA').length;
    const totalMb = allDatasets.reduce((a, d) => a + (d.file_size_bytes || 0), 0) / (1024 * 1024);
    return { real, maps, bench, total: allDatasets.length, totalMb };
  }, [allDatasets]);

  const datasets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDatasets.filter((ds) => {
      if (filterCat !== 'ALL' && ds.category !== filterCat) return false;
      if (!q) return true;
      return (
        ds.exact_name?.toLowerCase().includes(q) ||
        ds.description?.toLowerCase().includes(q) ||
        ds.source?.toLowerCase().includes(q)
      );
    });
  }, [allDatasets, filterCat, query]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl"><MagneticText text="City Data & Maps" /></h1>
          <p className="text-xs opacity-75">
            Real public weather, elevation, road, and building files powering the 3D city — clearly separated from simulated models.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Map or Data Type"
            value={uploadCat}
            onChange={(e) => setUploadCat(e.target.value)}
            className="ct-input px-2.5 py-1.5 text-xs"
          >
            {CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
          <label className="ct-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? 'Adding...' : 'Add Map or Utility File'}</span>
            <input type="file" accept=".csv,.geojson,.json" disabled={uploading} className="hidden" onChange={handleUpload} />
          </label>
          <button
            type="button"
            disabled={loading}
            onClick={loadCatalog}
            aria-label="Refresh library"
            className="ct-btn-ghost p-2 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quick Test Sample City Starter Bar */}
      <div className="ct-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold opacity-80">Ready-to-test city structure datasets (GeoJSON &amp; CSV):</span>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/boron_coastal_harbor?fmt=geojson`} download="boron_coastal_harbor.geojson" className="ct-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1">
            <Download className="w-3 h-3" /> Boron Harbor (.geojson)
          </a>
          <a href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/cobalt_mountain_grid?fmt=geojson`} download="cobalt_mountain_grid.geojson" className="ct-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1">
            <Download className="w-3 h-3" /> Cobalt Ridge (.geojson)
          </a>
          <a href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/radium_metro_corridor?fmt=csv`} download="radium_metro_corridor.csv" className="ct-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1">
            <Download className="w-3 h-3" /> Radium Metro (.csv)
          </a>
          <a href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/iridium_industrial_delta?fmt=geojson`} download="iridium_industrial_delta.geojson" className="ct-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1">
            <Download className="w-3 h-3" /> Iridium Delta (.geojson)
          </a>
        </div>
      </div>

      {/* Compact 4-Tile Overview (zero long scroll!) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 ct-stagger">
        <div className="ct-card p-3.5 flex items-center gap-3">
          <CloudRain className="w-5 h-5 text-sky-400 shrink-0" />
          <div>
            <div className="text-[11px] opacity-70">Weather &amp; Flood</div>
            <div className="font-bold text-lg">{summaryCounts.real} files</div>
          </div>
        </div>
        <div className="ct-card p-3.5 flex items-center gap-3">
          <MapIcon className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <div className="text-[11px] opacity-70">Maps &amp; Elevation</div>
            <div className="font-bold text-lg">{summaryCounts.maps} files</div>
          </div>
        </div>
        <div className="ct-card p-3.5 flex items-center gap-3">
          <Layers className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <div className="text-[11px] opacity-70">Utility Benchmarks</div>
            <div className="font-bold text-lg">{summaryCounts.bench} files</div>
          </div>
        </div>
        <div className="ct-card p-3.5 flex items-center gap-3">
          <Database className="w-5 h-5 text-purple-400 shrink-0" />
          <div>
            <div className="text-[11px] opacity-70">Total Library Size</div>
            <div className="font-bold text-lg">{summaryCounts.totalMb.toFixed(0)} MB</div>
          </div>
        </div>
      </div>

      {msg && (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-200">
          {msg}
        </div>
      )}

      {/* Search + Compact Table + Side Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 ct-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <UnderlineTabs
              active={filterCat}
              onChange={(id) => setFilterCat(id)}
              isLight={isLight}
              items={CATEGORIES.map((cat) => ({ id: cat.id, label: cat.label }))}
            />
            <div className="relative min-w-[190px]">
              <Search className="w-3.5 h-3.5 opacity-55 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter files..."
                className="ct-input w-full pl-8 pr-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <CyberLoadingOverlay title="Loading Library" subtitle="Reading verified city data..." estimatedSeconds={2} />
          ) : (
            <div className="ct-table-wrap max-h-[440px] overflow-y-auto rounded-xl border border-black/10 dark:border-white/10">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900/95 z-10">
                  <tr>
                    <th className="p-2.5 text-left font-semibold">File Name</th>
                    <th className="p-2.5 text-left font-semibold">Type</th>
                    <th className="p-2.5 text-right font-semibold">Size</th>
                    <th className="p-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 ct-stagger">
                  {datasets.map((ds) => (
                    <tr key={ds.dataset_id} className="hover:bg-black/5 dark:hover:bg-white/5 transition">
                      <td className="p-2.5 max-w-[260px]">
                        <div className="font-semibold truncate">{ds.exact_name}</div>
                        <div className="text-[10px] opacity-65 truncate">{ds.source}</div>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <ProvenanceBadge category={ds.category} />
                      </td>
                      <td className="p-2.5 text-right font-mono text-[11px] whitespace-nowrap opacity-75">
                        {(ds.file_size_bytes / (1024 * 1024)).toFixed(1)} MB
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={previewingId === ds.dataset_id}
                          onClick={() => handlePreview(ds.dataset_id)}
                          className="ct-btn-ghost px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                        >
                          {previewingId === ds.dataset_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Eye className="w-3 h-3" />}
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                  {datasets.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center opacity-65">No matching files found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sticky Side Preview Pane */}
        <div className="xl:col-span-5 ct-card p-4 space-y-3">
          <div className="font-display text-sm flex items-center gap-2">
            <FileSpreadsheet className={`w-4 h-4 ${isLight ? 'text-[#14532D]' : 'text-amber-400'}`} />
            <span>File Details &amp; Sample Rows</span>
          </div>
          {previewingId ? (
            <CyberLoadingOverlay title="Opening File" subtitle="Loading sample rows..." estimatedSeconds={2} />
          ) : !preview ? (
            <div className="text-xs opacity-65 py-14 text-center">
              Click <b>Open</b> on any row to check its coverage, source, and sample values.
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              <div className="ct-surface-sub p-3 space-y-1">
                <div className="font-semibold">{preview.dataset.exact_name}</div>
                <div className="text-[11px] opacity-75">{preview.dataset.description}</div>
                {expertMode && (
                  <div className="font-mono text-[10px] opacity-60 break-all">Checksum: {preview.dataset.sha256}</div>
                )}
              </div>

              {preview.rows && (
                <div className="ct-table-wrap max-h-[340px] overflow-auto">
                  <table className="w-full text-[11px]">
                    <thead className="sticky top-0">
                      <tr>
                        {Object.keys(preview.rows[0] || {}).slice(0, 5).map((col) => (
                          <th key={col} className="p-2 text-left font-semibold whitespace-nowrap">{col.replace(/_/g, ' ')}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((r: any, idx: number) => (
                        <tr key={idx}>
                          {Object.keys(preview.rows[0] || {}).slice(0, 5).map((col) => (
                            <td key={col} className="p-2 font-mono max-w-[130px] truncate">{String(r[col] ?? '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(preview.raster_meta || preview.netcdf_meta || preview.json_preview || preview.text_head) && (
                <pre className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 font-mono text-[10px] max-h-[340px] overflow-auto border border-black/10 dark:border-white/10">
                  {preview.text_head || JSON.stringify(preview.raster_meta || preview.netcdf_meta || preview.json_preview, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
