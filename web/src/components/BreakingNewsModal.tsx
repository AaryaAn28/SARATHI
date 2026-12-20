import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CloudRain,
  Compass,
  Play,
  Radio,
  ShieldCheck,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { plainCityShortName, plainOfflineCount } from '../lib/plainLabels';
import { soundEngine } from '../lib/soundEngine';
import { useStudioStore } from '../stores/studioStore';
import { OdometerNumber, SplitFlapText, SpotlightCard, TextDecode } from './motion';

export type FloodOriginMode =
  | 'rain_thunder'
  | 'coastal_tsunami'
  | 'cyclone'
  | 'earthquake'
  | 'east_river'
  | 'west_river'
  | 'north_surge'
  | 'random';

export interface BreakingNewsModalProps {
  open: boolean;
  cityId: string;
  cityName: string;
  hasCoastalSea?: boolean;
  hazardOrigin: FloodOriginMode;
  resolvedOriginLabel: string;
  failedCount: number;
  totalAssets: number;
  degradedCount: number;
  peopleAffected: number;
  hospitalsOffline: number;
  floodedRoads: number;
  elapsedPct: number;
  recommendedAction: string;
  onWatchLive: () => void;
  onEnterFullscreen?: () => void;
  onLaunchRelief: () => void;
  onSwitchOrigin: (origin: FloodOriginMode) => void;
  onClose: () => void;
}

const ORIGIN_COPY: Record<
  Exclude<FloodOriginMode, 'random'>,
  { badge: string; headline: string; howItArrives: string; citizenAdvice: string; fixAdvice: string }
> = {
  rain_thunder: {
    badge: 'SEVERE STORM & RAINFALL',
    headline: 'Heavy thunderstorm flooding streets and storm drains across the city',
    howItArrives:
      'Continuous rain and lightning are filling low roads and drains slowly before rising toward power and water stations.',
    citizenAdvice:
      'Stay indoors on upper floors, avoid walking or driving through floodwater, and keep phones charged.',
    fixAdvice:
      'Power drainage pumps with mobile generators, protect low substations with flood walls, and secure hospital backup lines.',
  },
  coastal_tsunami: {
    badge: 'COASTAL SEA WAVE ALERT',
    headline: 'High ocean waves pushing inward from the beach across coastal roads',
    howItArrives:
      'Ocean waves roll inland off the eastern beach, submerging waterfront roads before spreading into low blocks.',
    citizenAdvice:
      'Move inland and uphill immediately, stay away from beaches and low bridges, and follow emergency alerts.',
    fixAdvice:
      'Raise shoreline barriers, isolate flooded seaside feeders so inland hospitals keep power, and deploy relief helicopters.',
  },
  east_river: {
    badge: 'FLOOD WAVE ALERT',
    headline: 'Flood wave sweeping across eastern neighborhoods',
    howItArrives:
      'River water overflows the eastern bank and slowly pushes west through low neighborhood streets and crossings.',
    citizenAdvice:
      'Stay clear of riverbanks and low bridges, switch off mains near rising water, and store clean drinking water.',
    fixAdvice:
      'Place flood walls along the east bank, reroute traffic over high bridges, and run backup generators at water pumps.',
  },
  west_river: {
    badge: 'FLOOD WAVE ALERT',
    headline: 'Flood wave sweeping eastward across city streets',
    howItArrives:
      'Fast runoff moves downhill across outer colonies and low road crossings before pooling along the river.',
    citizenAdvice:
      'Avoid fast-moving drains and underpasses, help older neighbors upstairs, and keep emergency kits handy.',
    fixAdvice:
      'Keep stormwater channels clear, shield western substations, and keep main hospital access routes dry.',
  },
  north_surge: {
    badge: 'FLOOD WAVE ALERT',
    headline: 'Flood wave advancing across neighborhoods and main roads',
    howItArrives:
      'High water sweeps across the city along wide avenues and low basins block by block.',
    citizenAdvice:
      'Move toward higher ground if advised, never cross flooded crossings, and check on neighbors.',
    fixAdvice:
      'Protect key substations first, switch water pumps to backup power, and position rescue crews ahead of the wave.',
  },
  cyclone: {
    badge: 'SEVERE CYCLONE ALERT',
    headline: 'Destructive cyclone winds uprooting trees, blocking roads & hitting power lines',
    howItArrives:
      'Gale-force spiral winds and torrential rain topple roadside trees across avenues, blocking traffic so repair & fuel crews cannot reach water and power hubs.',
    citizenAdvice:
      'Move indoors away from windows and tall trees, do not drive down blocked roads, and expect rolling electricity & water pauses.',
    fixAdvice:
      'Clear blocked road arteries first so fuel tankers reach water pumps, isolate downed overhead feeders, and pre-start hospital backup generators.',
  },
  earthquake: {
    badge: 'MAJOR EARTHQUAKE ALERT',
    headline: 'Strong seismic tremor collapsing vulnerable buildings & snapping utility links',
    howItArrives:
      'Ground shaking sends shockwaves through unreinforced blocks, causing low-lying structures to subside in dust clouds and severing power & water pipes.',
    citizenAdvice:
      'Drop, cover, and hold away from tall buildings, exit calmly once shaking stops, and stay alert for falling debris.',
    fixAdvice:
      'Click any collapsed building to zoom in cleanly, reroute emergency power around ruptured substations, and dispatch rescue & water tankers.',
  },
};

/**
 * Full-screen live broadcast HUD overlaying the REAL running 3D city model underneath
 * (no tiny repeating unrelated video box), paired with an emergency siren + news sting WAV.
 */
export const BreakingNewsModal: React.FC<BreakingNewsModalProps> = ({
  open,
  cityId,
  cityName,
  hasCoastalSea,
  hazardOrigin,
  resolvedOriginLabel,
  failedCount,
  totalAssets,
  degradedCount,
  peopleAffected,
  hospitalsOffline,
  floodedRoads,
  elapsedPct,
  recommendedAction,
  onWatchLive,
  onEnterFullscreen,
  onLaunchRelief,
  onSwitchOrigin,
  onClose,
}) => {
  const soundEnabled = useStudioStore((s) => s.soundEnabled);
  const toggleSound = useStudioStore((s) => s.toggleSound);
  const [dronePhaseText, setDronePhaseText] = useState('High Aerial Orbit');
  const [clockText, setClockText] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [autoOpenSec, setAutoOpenSec] = useState<number>(18);
  const [autoPaused, setAutoPaused] = useState<boolean>(false);

  const effectiveKey: Exclude<FloodOriginMode, 'random'> =
    hazardOrigin === 'random' ? (hasCoastalSea ? 'coastal_tsunami' : 'east_river') : hazardOrigin;
  const copy = ORIGIN_COPY[effectiveKey];
  const shortCity = plainCityShortName(cityId, cityName);

  useEffect(() => {
    if (!open) return;
    setAutoOpenSec(18);
    setAutoPaused(false);
  }, [open, effectiveKey]);

  useEffect(() => {
    if (!open || autoPaused) return;
    const id = window.setInterval(() => {
      setAutoOpenSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (onEnterFullscreen) onEnterFullscreen();
          else onWatchLive();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, autoPaused, onEnterFullscreen, onWatchLive]);

  // Sync Breaking News sound with global SarathiSoundEngine (breaking alert -> hazard -> crowd commotion)
  useEffect(() => {
    if (!open) return;
    const sKind =
      effectiveKey === 'coastal_tsunami'
        ? 'coastal_tsunami'
        : effectiveKey === 'cyclone'
          ? 'cyclone'
          : effectiveKey === 'earthquake'
            ? 'earthquake'
            : effectiveKey === 'north_surge' || effectiveKey === 'east_river' || effectiveKey === 'west_river'
              ? 'north_surge'
              : 'rain_thunder';
    soundEngine.triggerDisasterSequence(sKind, true);
  }, [open, effectiveKey]);

  // Reflect choreographed drone phases matching CityTwin3DViewport
  useEffect(() => {
    if (!open) return;
    const t0 = Date.now();
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      const cycle = ((Date.now() - t0) / 1000) % 30;
      if (cycle < 9) setDronePhaseText('Rotating High Above City');
      else if (cycle < 18) setDronePhaseText('Swooping Low Over Hazard Zone');
      else if (cycle < 25) setDronePhaseText('Climbing Back to Overview');
      else setDronePhaseText('Relief Helicopters Circling');
    }, 500);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('sarathi-breaking-news-active');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('sarathi-breaking-news-active');
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const tickerText = [
    `LIVE EMERGENCY ALERT • ${shortCity.toUpperCase()}: ${copy.headline}`,
    `HOW IT ARRIVES: ${resolvedOriginLabel}`,
    `${plainOfflineCount(failedCount, totalAssets)} • ${degradedCount} running on backup power`,
    hospitalsOffline > 0
      ? `${hospitalsOffline} hospital${hospitalsOffline === 1 ? '' : 's'} affected — backup generators prioritized`
      : 'All hospitals currently operating',
    `ESTIMATED PEOPLE AFFECTED: ${Math.round(peopleAffected).toLocaleString()}`,
    `SAFETY ADVICE: ${copy.citizenAdvice}`,
    `HOW TO FIX IT: ${recommendedAction || copy.fixAdvice}`,
  ].join('   ◆   ');

  return createPortal(
    <div
      className="fixed inset-0 z-[10010] w-screen h-dvh flex flex-col justify-between pointer-events-none overflow-hidden ct-popover-in"
      role="dialog"
      aria-modal="true"
      aria-label="Full-Screen Live Breaking News Emergency Alert"
    >
      {/* Cinematic TV Letterbox & Broadcast Corner Viewfinder Markings */}
      <div className="pointer-events-none fixed inset-x-6 top-20 flex items-center justify-between text-[10px] font-mono tracking-widest text-white/75 uppercase">
        <span className="inline-flex items-center gap-2 rounded-full bg-black/55 backdrop-blur-md px-3 py-1 border border-white/20">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          REC &bull; DRONE CAM 01 &bull; {clockText}
        </span>
        {soundEnabled && (
          <span className="inline-flex items-end gap-0.5 h-4 rounded-full bg-black/55 backdrop-blur-md px-3 py-1 border border-white/20" title="Emergency broadcast, hazard & crowd audio">
            {[10, 14, 8, 13, 7, 14, 9].map((h, i) => (
              <span
                key={i}
                className="w-0.5 rounded-full bg-white animate-pulse"
                style={{ height: `${h}px`, animationDelay: `${i * 90}ms` }}
              />
            ))}
            <span className="ml-1.5 text-[9px] text-white/90">ALERT AUDIO</span>
          </span>
        )}
      </div>

      {/* Full-screen top TV broadcast bar */}
      <div className="pointer-events-auto shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-gradient-to-r from-[#7f1d1d]/95 via-[#09090D]/92 to-[#09090D]/92 border-b border-red-500/70 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="ct-badge-pop inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-1 text-xs font-extrabold tracking-widest text-white shadow-[0_0_24px_rgba(220,38,38,0.65)] shrink-0">
            <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
            BREAKING NEWS
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold text-white/90 uppercase tracking-wider">
              {effectiveKey === 'coastal_tsunami' ? (
                <Waves className="h-3.5 w-3.5 text-rose-300" />
              ) : effectiveKey === 'rain_thunder' ? (
                <CloudRain className="h-3.5 w-3.5 text-rose-300" />
              ) : effectiveKey === 'earthquake' ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Wind className="h-3.5 w-3.5 text-rose-300" />
              )}
              <SplitFlapText
                words={[copy.badge, `${shortCity.toUpperCase()} BULLETIN`, 'LIVE DRONE FEED']}
                className="bg-white/15 text-white px-2 py-0.5 text-[10px]"
              />
              <span className="opacity-75">&bull; {shortCity}</span>
            </div>
            <div className="text-sm sm:text-base font-bold text-white truncate">
              <TextDecode text={copy.headline} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white">
            <Compass className="h-3.5 w-3.5 text-white" />
            Drone: {dronePhaseText}
          </span>
          <button
            type="button"
            onClick={() => setAutoPaused((p) => !p)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-[11px] font-bold text-amber-100 transition"
            title="Click to pause or resume automatic Fullscreen 3D Studio launch"
          >
            {autoPaused ? 'Auto-3D Paused' : `3D Studio in ${autoOpenSec}s`}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition"
            title={soundEnabled ? 'Mute all disaster audio' : 'Turn disaster audio on'}
          >
            {!soundEnabled ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-emerald-300 animate-pulse" />}
            <span className="hidden sm:inline">{!soundEnabled ? 'Sound Off' : 'Audio On'}</span>
          </button>
          <button
            type="button"
            onClick={onEnterFullscreen ?? onWatchLive}
            className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 px-3.5 py-1.5 text-xs font-extrabold shadow-[0_0_16px_rgba(255,255,255,0.4)] transition"
            title="Exit alert and open Fullscreen 3D City Studio"
          >
            <Play className="h-3.5 w-3.5 fill-slate-950" />
            <span>Fullscreen 3D Studio</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-full border border-red-300/45 bg-red-600/80 hover:bg-red-500 px-3 py-1.5 text-xs font-bold text-white transition"
            title="Close Breaking News alert"
          >
            <X className="h-4 w-4" />
            <span className="hidden md:inline">Exit Alert</span>
          </button>
        </div>
      </div>

      {/* Middle band: completely open live 3D drone model view + slim floating glass right panel */}
      <div className="flex-1 min-h-0 flex items-stretch justify-between p-5 gap-4 overflow-hidden">
        {/* Left bottom floating live camera pill directly over the running 3D model */}
        <div className="self-end pointer-events-none flex flex-col gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-[#09090D]/80 px-4 py-1.5 backdrop-blur-xl text-xs font-semibold text-white shadow-[0_0_24px_rgba(255,255,255,0.16)] w-fit">
            <Radio className="h-3.5 w-3.5 text-red-400 animate-pulse" />
            <span>Live 3D Drone Feed &bull; Surge Progression {Math.round(elapsedPct)}%</span>
          </div>
          <div className="w-72 h-2 rounded-full bg-black/75 border border-white/25 overflow-hidden backdrop-blur-md">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-500 via-white to-emerald-400 transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(4, elapsedPct))}%` }}
            />
          </div>
        </div>

        {/* Right glass overlay summary rail (Ghost-White Obsidian Aura + Stagger + Odometer) */}
        <div
          className="pointer-events-auto w-full max-w-[375px] self-stretch flex flex-col justify-between gap-3 p-4 rounded-2xl border overflow-y-auto shadow-[0_0_45px_rgba(0,0,0,0.8)]"
          style={{
            background: 'linear-gradient(160deg, rgba(9,9,13,0.86) 0%, rgba(16,16,22,0.80) 100%)',
            borderColor: 'rgba(255,255,255,0.22)',
            backdropFilter: 'blur(18px)',
          }}
        >
          <div className="space-y-2.5 ct-stagger">
            <div className="grid grid-cols-2 gap-2.5">
              <SpotlightCard accent="rgba(244, 63, 94, 0.45)" className="rounded-xl border border-red-400/35 bg-red-500/15 p-3">
                <div className="text-[10px] text-red-200">Facilities Offline</div>
                <div className="text-base font-bold text-white tabular-nums">
                  <OdometerNumber value={failedCount} /> <span className="text-xs opacity-75">of {totalAssets}</span>
                </div>
              </SpotlightCard>
              <SpotlightCard accent="rgba(255, 255, 255, 0.4)" className="rounded-xl border border-white/25 bg-white/10 p-3">
                <div className="text-[10px] text-zinc-200">People Affected</div>
                <div className="text-base font-bold text-white tabular-nums">
                  <OdometerNumber value={Math.round(peopleAffected)} />
                </div>
              </SpotlightCard>
              <SpotlightCard accent="rgba(56, 189, 248, 0.4)" className="rounded-xl border border-sky-400/35 bg-sky-500/15 p-3">
                <div className="text-[10px] text-sky-200">Roads Flooded</div>
                <div className="text-base font-bold text-white tabular-nums">
                  {floodedRoads > 0 ? <OdometerNumber value={floodedRoads} /> : 'Rising...'}
                </div>
              </SpotlightCard>
              <SpotlightCard accent="rgba(16, 185, 129, 0.4)" className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3">
                <div className="text-[10px] text-emerald-200">Hospitals Offline</div>
                <div className="text-base font-bold text-white tabular-nums">
                  {hospitalsOffline > 0 ? <><OdometerNumber value={hospitalsOffline} /> offline</> : 'All working'}
                </div>
              </SpotlightCard>
            </div>

            <div className="rounded-xl border border-white/18 bg-white/[0.06] p-3 space-y-1 hover:border-white/35 transition">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" /> What Is Happening
              </div>
              <p className="text-[11px] leading-snug text-zinc-200">{copy.howItArrives}</p>
            </div>

            <div className="rounded-xl border border-white/18 bg-white/[0.06] p-3 space-y-1 hover:border-white/35 transition">
              <div className="text-[11px] font-bold text-amber-300">What People Should Do</div>
              <p className="text-[11px] leading-snug text-zinc-200">{copy.citizenAdvice}</p>
            </div>

            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/12 p-3 space-y-1 hover:border-emerald-400/50 transition">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> How To Protect the City
              </div>
              <p className="text-[11px] leading-snug text-zinc-200">{recommendedAction || copy.fixAdvice}</p>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['rain_thunder', 'Heavy Rain & Thunder'],
                  ['cyclone', 'Severe Cyclone'],
                  ['earthquake', 'Earthquake'],
                  ['north_surge', 'Flood Wave'],
                  ...(hasCoastalSea ? [['coastal_tsunami', 'Sea Tsunami Wave'] as const] : []),
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSwitchOrigin(key)}
                  className={`rounded-full px-3 py-1.5 text-[10px] font-bold transition border ${
                    effectiveKey === key
                      ? 'bg-white text-[#050507] border-white shadow-[0_0_18px_rgba(255,255,255,0.45)]'
                      : 'bg-white/10 text-zinc-100 border-white/25 hover:bg-white/20'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onEnterFullscreen ?? onWatchLive}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-[#050507] px-3.5 py-2.5 text-xs font-extrabold shadow-[0_0_24px_rgba(255,255,255,0.35)] hover:brightness-95 transition"
              >
                <Play className="h-3.5 w-3.5 fill-slate-950" />
                Fullscreen 3D Studio
              </button>
              <button
                type="button"
                onClick={onWatchLive}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/12 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
              >
                Normal View
              </button>
              <button
                type="button"
                onClick={onLaunchRelief}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/45 bg-emerald-500/25 px-3 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/35 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Protections
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom full-width live scrolling broadcast news ticker */}
      <div className="pointer-events-auto shrink-0 flex items-center bg-gradient-to-r from-[#7f1d1d] via-[#991b1b] to-[#7f1d1d] text-white border-t border-red-400/60 overflow-hidden shadow-2xl">
        <div className="shrink-0 bg-[#050507] px-5 py-2.5 text-xs font-extrabold tracking-widest text-white border-r border-white/20 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          LIVE ALERT
        </div>
        <div className="flex-1 overflow-hidden whitespace-nowrap py-2.5">
          <div
            className="inline-block text-xs font-semibold tracking-wide"
            style={{
              animation: 'sarathiTicker 26s linear infinite',
              paddingLeft: '100%',
            }}
          >
            {tickerText}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes sarathiTicker {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-100%); }
        }
        body.sarathi-breaking-news-active aside,
        body.sarathi-breaking-news-active header {
          opacity: 0 !important;
          pointer-events: none !important;
        }
        body.sarathi-breaking-news-active .ct-fade-in,
        body.sarathi-breaking-news-active main {
          animation: none !important;
          transform: none !important;
          filter: none !important;
        }
      `}</style>
    </div>,
    document.body,
  );
};
