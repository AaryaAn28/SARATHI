import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Loader2, MapPin } from 'lucide-react';
import { FloatingLabelInput, MagneticText, SpotlightCard, TextDecode } from '../components/motion';
import { useStudioStore } from '../stores/studioStore';

export function DistrictExtractorPage() {
  const navigate = useNavigate();
  const {
    bhubaneswarZones,
    fetchBhubaneswarZones,
    extractRegionAndBuild,
    extractingRegion,
    theme,
  } = useStudioStore();
  const isLight = theme === 'light';
  const [customTitle, setCustomTitle] = useState('');
  const [customBbox, setCustomBbox] = useState('85.825,20.270,85.869,20.310');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (bhubaneswarZones.length === 0) {
      void fetchBhubaneswarZones();
    }
  }, [bhubaneswarZones.length, fetchBhubaneswarZones]);

  const handleOpenZone = async (zoneId: string, title?: string, bbox?: number[]) => {
    setErrMsg(null);
    const validBbox = bbox && bbox.length === 4 ? (bbox as [number, number, number, number]) : undefined;
    const ok = await extractRegionAndBuild(zoneId || undefined, validBbox, title || undefined);
    if (ok) {
      navigate('/twin');
    } else {
      setErrMsg('Could not build that district area. Please check the bounds or try a preset district below.');
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="space-y-1">
        <span className="ct-eyebrow"><TextDecode text="Zoom Into Any Specific District" /></span>
        <h1 className="font-display text-2xl sm:text-3xl"><MagneticText text="District Focus Builder" /></h1>
        <p className="text-xs sm:text-sm opacity-75 max-w-2xl leading-relaxed">
          Pick a specific zone below—or enter custom map bounds—to construct a high-detail local 3D model and open it cleanly in Krypton 3D Studio.
        </p>
      </div>

      {errMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-200">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 ct-stagger">
        {bhubaneswarZones.map((z: any) => (
          <SpotlightCard
            key={z.zone_id}
            accent={isLight ? 'rgba(20, 83, 45, 0.25)' : 'rgba(201, 162, 75, 0.32)'}
            className="ct-card p-5 flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <MapPin className={`w-4 h-4 shrink-0 ${isLight ? 'text-[#14532D]' : 'text-amber-400'}`} />
                <h2 className="font-display text-sm">{z.name}</h2>
              </div>
              <p className="text-xs opacity-75 leading-relaxed">{z.description}</p>
            </div>
            <button
              type="button"
              disabled={extractingRegion}
              onClick={() => void handleOpenZone(z.zone_id, z.name)}
              className="ct-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
            >
              {extractingRegion ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
              Build &amp; Open in Studio
            </button>
          </SpotlightCard>
        ))}
      </div>

      <div className="ct-card p-5 space-y-3">
        <div className="font-display text-sm">Custom Map Bounds (Optional)</div>
        <p className="text-xs opacity-75">
          Leave blank to pick a preset above, or enter exact map coordinates to build a custom independent district.
        </p>
        <div className="flex flex-wrap items-start gap-3">
          <FloatingLabelInput
            label="Area Name"
            optional
            formatHint="e.g. Riverfront North Zone"
            value={customTitle}
            onChange={setCustomTitle}
            className="flex-1 min-w-[200px]"
          />
          <FloatingLabelInput
            label="Map Bounds"
            optional
            mono
            formatHint="minLon,minLat,maxLon,maxLat"
            value={customBbox}
            onChange={setCustomBbox}
            className="flex-1 min-w-[240px]"
          />
          <button
            type="button"
            disabled={extractingRegion}
            onClick={() => {
              const parts = customBbox.split(',').map((s) => Number(s.trim()));
              if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
                setErrMsg('Please enter 4 comma-separated numbers: minLon, minLat, maxLon, maxLat.');
                return;
              }
              void handleOpenZone('', customTitle.trim() || 'Custom District Zone', parts);
            }}
            className="ct-btn-primary px-4 py-3 text-xs mt-0.5 inline-flex items-center gap-1.5"
          >
            {extractingRegion && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {extractingRegion ? 'Building District...' : 'Extract Custom Area'}
          </button>
        </div>
      </div>
    </div>
  );
}
