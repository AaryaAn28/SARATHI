import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  FileCode2,
  Loader2,
  Rocket,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { API_ORIGIN, api, extractApiError } from '../lib/api';
import { CheckmarkDraw, FloatingLabelInput, MagneticText, TextDecode } from '../components/motion';
import { useStudioStore } from '../stores/studioStore';

interface ValidationReport {
  valid: boolean;
  filename: string;
  count: number;
  has_coords: boolean;
  has_names: boolean;
  has_types: boolean;
  missing_requirements: string[];
}

const REQUIREMENTS = [
  {
    title: 'Supported File Format',
    desc: 'Upload a .geojson, .json (FeatureCollection), or .csv file.',
  },
  {
    title: 'Minimum 3 Facilities or Buildings',
    desc: 'Must contain at least 3 rows or features so connections can be built.',
  },
  {
    title: 'Valid Coordinates',
    desc: 'GeoJSON: Point / Polygon / LineString geometry. CSV: columns named lon and lat.',
  },
  {
    title: 'Name & Type Columns',
    desc: 'Include a name column (name / facility) and a type column (sector / type / building).',
  },
];

export function UploadStudioPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const {
    cities,
    activeCityId,
    setActiveCityId,
    uploadStructureAndBuild,
    uploadingStructure,
    deleteCustomCity,
    theme,
  } = useStudioStore();
  const isLight = theme === 'light';

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cityTitle, setCityTitle] = useState('');
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ cityId: string; name: string; timerId: number } | null>(null);
  const [collapsingId, setCollapsingId] = useState<string | null>(null);

  const customCities = cities.filter((c) => c.is_deletable && c.city_id !== pendingDelete?.cityId);

  const queueDeleteWithUndo = (cityId: string, name: string) => {
    if (pendingDelete) {
      window.clearTimeout(pendingDelete.timerId);
      void deleteCustomCity(pendingDelete.cityId);
    }
    setCollapsingId(cityId);
    window.setTimeout(() => {
      const timerId = window.setTimeout(() => {
        setPendingDelete(null);
        void deleteCustomCity(cityId);
      }, 5000);
      setPendingDelete({ cityId, name, timerId });
      setCollapsingId(null);
    }, 260);
  };

  const undoDelete = () => {
    if (!pendingDelete) return;
    window.clearTimeout(pendingDelete.timerId);
    setPendingDelete(null);
  };

  const validatePickedFile = async (file: File) => {
    setSelectedFile(file);
    setErrMsg(null);
    setValidation(null);
    setValidating(true);
    if (!cityTitle.trim()) {
      setCityTitle(file.name.replace(/\.(geojson|json|csv)$/i, '').replace(/[_-]+/g, ' ').trim());
    }
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/studio/validate-upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setValidation(res.data);
    } catch (err) {
      setErrMsg(extractApiError(err, 'Could not check your file requirements.'));
    } finally {
      setValidating(false);
    }
  };

  const handleBuildNow = async () => {
    if (!selectedFile || !validation?.valid) return;
    setErrMsg(null);
    const title = cityTitle.trim() || selectedFile.name.replace(/\.[^/.]+$/, '');
    // Jump directly to Krypton 3D Studio while model builds in background with animated notification!
    navigate('/twin');
    await uploadStructureAndBuild(selectedFile, title, 'EEVEE');
  };

  return (
    <div className="space-y-6 w-full">
      <div className="space-y-1">
        <span className="ct-eyebrow"><TextDecode text="Create Your Own 3D City Model" /></span>
        <h1 className="font-display text-2xl sm:text-3xl"><MagneticText text="Upload & Build 3D City" /></h1>
        <p className="text-xs sm:text-sm opacity-75 max-w-2xl leading-relaxed">
          Check that your dataset meets the four requirements below. Once verified, click Build &amp; Open in Krypton 3D Studio to watch your city appear directly in the live viewport.
        </p>
      </div>

      {/* Required Dataset Checklist */}
      <div className="ct-card p-5 space-y-3">
        <div className="font-display text-sm flex items-center gap-2">
          <FileCode2 className={`w-4 h-4 ${isLight ? 'text-[#14532D]' : 'text-amber-400'}`} />
          <span>Dataset Requirements (Required Before Building)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {REQUIREMENTS.map((req, idx) => (
            <div key={req.title} className="ct-surface-sub p-3 flex items-start gap-2.5">
              <span
                className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold ${
                  isLight ? 'bg-[#14532D] text-white' : 'bg-amber-400 text-slate-950'
                }`}
              >
                {idx + 1}
              </span>
              <div>
                <div className="font-semibold">{req.title}</div>
                <div className="opacity-75 mt-0.5 leading-snug">{req.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/10 dark:border-white/10 text-xs">
          <span className="font-semibold opacity-75">Ready-to-test sample cities (download &amp; upload above):</span>
          <a
            href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/boron_coastal_harbor?fmt=geojson`}
            className="ct-btn-ghost px-3 py-1 text-[11px] inline-flex items-center gap-1"
            download="boron_coastal_harbor.geojson"
          >
            <Download className="w-3.5 h-3.5" /> Boron Harbor City (.geojson)
          </a>
          <a
            href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/cobalt_mountain_grid?fmt=geojson`}
            className="ct-btn-ghost px-3 py-1 text-[11px] inline-flex items-center gap-1"
            download="cobalt_mountain_grid.geojson"
          >
            <Download className="w-3.5 h-3.5" /> Cobalt Ridge City (.geojson)
          </a>
          <a
            href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/radium_metro_corridor?fmt=csv`}
            className="ct-btn-ghost px-3 py-1 text-[11px] inline-flex items-center gap-1"
            download="radium_metro_corridor.csv"
          >
            <Download className="w-3.5 h-3.5" /> Radium Metro Corridor (.csv)
          </a>
          <a
            href={`${API_ORIGIN}/api/v1/studio/sample-structure-template/iridium_industrial_delta?fmt=geojson`}
            className="ct-btn-ghost px-3 py-1 text-[11px] inline-flex items-center gap-1"
            download="iridium_industrial_delta.geojson"
          >
            <Download className="w-3.5 h-3.5" /> Iridium Industrial Delta (.geojson)
          </a>
        </div>
      </div>

      {/* Dropzone & Live Requirement Check */}
      <div className="ct-card p-6 space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void validatePickedFile(f);
          }}
          onClick={() => fileRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition space-y-2 ${
            dragOver
              ? isLight
                ? 'border-[#14532D] bg-[#14532D]/5'
                : 'border-amber-400 bg-amber-400/10'
              : isLight
                ? 'border-slate-300 hover:border-[#14532D]/60 bg-slate-50/60'
                : 'border-white/20 hover:border-amber-400/60 bg-white/[0.02]'
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".geojson,.json,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void validatePickedFile(f);
              e.target.value = '';
            }}
          />
          <Upload className={`w-8 h-8 mx-auto ${isLight ? 'text-[#14532D]' : 'text-amber-400'}`} />
          <div className="font-semibold text-sm">
            {selectedFile ? selectedFile.name : 'Click or drag your .geojson or .csv city file here'}
          </div>
          <div className="text-xs opacity-70">We check all requirements automatically before starting the build.</div>
        </div>

        {validating && (
          <div className="flex items-center gap-2 text-xs font-medium opacity-80">
            <Loader2 className="w-4 h-4 animate-spin" /> Checking file requirements...
          </div>
        )}

        {errMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errMsg}</span>
          </div>
        )}

        {validation && !validation.valid && (
          <div className="p-4 rounded-xl bg-rose-500/12 border border-rose-500/40 space-y-2 text-xs">
            <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Cannot build yet — fix these missing requirements:
            </div>
            <ul className="list-disc pl-5 space-y-1 text-rose-800 dark:text-rose-200">
              {validation.missing_requirements.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {validation && validation.valid && (
          <div className="p-4 rounded-xl bg-emerald-500/12 border border-emerald-500/40 space-y-3 text-xs ct-popover-in">
            <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckmarkDraw className="w-4 h-4 shrink-0" />
              All requirements met! Ready to build {validation.count} buildings / facilities.
            </div>
            <div className="flex flex-wrap items-start gap-3">
              <FloatingLabelInput
                label="City Model Name"
                optional
                formatHint="e.g. Harbor District"
                value={cityTitle}
                onChange={setCityTitle}
                className="flex-1 min-w-[240px]"
              />
              <button
                type="button"
                disabled={uploadingStructure}
                onClick={handleBuildNow}
                className="ct-btn-primary px-5 py-3 text-xs font-bold inline-flex items-center gap-2 mt-0.5"
              >
                {uploadingStructure ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                Build &amp; Open in Krypton 3D Studio
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Undo Banner (Undo, don't confirm popup!) */}
      {pendingDelete && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/12 text-xs flex items-center justify-between gap-3 ct-popover-in"
        >
          <span>Removed <b>{pendingDelete.name}</b>. Deleting permanently in 5 seconds unless undone.</span>
          <button
            type="button"
            onClick={undoDelete}
            className="ct-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1 shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo Remove
          </button>
        </div>
      )}

      {/* User-Created Models List with Delete Collapse + Undo */}
      <div className="ct-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-display text-sm">Your Uploaded City Models</div>
          <span className="text-[11px] opacity-65">Built-in city maps stay protected and cannot be removed.</span>
        </div>
        {customCities.length === 0 ? (
          <div className="text-xs opacity-65 py-4 text-center">
            No uploaded models yet. When you upload one above, it appears here and in the top city selector with a delete button.
          </div>
        ) : (
          <div className="space-y-2 ct-stagger">
            {customCities.map((c) => (
              <div
                key={c.city_id}
                className={`ct-surface-sub px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                  collapsingId === c.city_id ? 'ct-delete-collapse' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void setActiveCityId(c.city_id);
                    navigate('/twin');
                  }}
                  className="text-left min-w-0 flex-1 hover:underline font-semibold truncate"
                >
                  {c.name} {activeCityId === c.city_id ? '(Active)' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => queueDeleteWithUndo(c.city_id, c.name)}
                  aria-label={`Remove ${c.name}`}
                  title={`Remove ${c.name} (undo available)`}
                  className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
