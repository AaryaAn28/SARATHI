import React, { useEffect, useState } from 'react';
import { Loader2, Layers, Clock } from 'lucide-react';

export function BrandEmblem({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-lg bg-[#16161C] border border-[#FFFFFF]/65 flex items-center justify-center shadow-sm shrink-0"
    >
      <Layers className="w-4 h-4 text-[#E4E4E7]" />
    </div>
  );
}

export function CyberLoadingOverlay({
  title,
  subtitle,
  stages = [],
  fullHeight = false,
  estimatedSeconds,
}: {
  title: string;
  subtitle: string;
  stages?: string[];
  fullHeight?: boolean;
  estimatedSeconds?: number;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 250);
    return () => window.clearInterval(id);
  }, [title, estimatedSeconds]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const est = estimatedSeconds && estimatedSeconds > 0 ? estimatedSeconds : 6;
  const remainingSec = Math.max(0, Math.ceil(est - elapsedMs / 1000));
  const rawPct = Math.round((elapsedMs / (est * 1000)) * 92);
  const pct = Math.min(96, Math.max(6, rawPct));

  return (
    <div
      className={`ct-card relative overflow-hidden flex flex-col items-center justify-center p-8 text-center ${
        fullHeight ? 'min-h-[420px]' : 'min-h-[240px]'
      }`}
    >
      <div className="relative w-16 h-16 flex items-center justify-center mb-4">
        <svg viewBox="0 0 80 80" className="w-16 h-16 ct-ring-outer">
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeDasharray="46 18 14 18"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
        <svg viewBox="0 0 60 60" className="w-11 h-11 absolute ct-ring-inner">
          <circle
            cx="30"
            cy="30"
            r="24"
            fill="none"
            stroke="#166534"
            strokeWidth="2"
            strokeDasharray="24 14"
            strokeLinecap="round"
            opacity="0.9"
          />
        </svg>
        <Loader2 className="w-5 h-5 text-[#14532D] dark:text-[#E4E4E7] animate-spin absolute" />
      </div>
      <div className="font-display text-base text-slate-900 dark:text-white tracking-tight">{title}</div>
      <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-md">{subtitle}</div>

      <div className="w-60 h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden mt-3.5">
        <div
          className="h-full bg-gradient-to-r from-[#166534] via-[#FFFFFF] to-[#E4E4E7] rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-black/5 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-black/10 dark:border-white/10">
        <Clock className="w-3 h-3 text-[#FFFFFF]" />
        <span>
          Elapsed {elapsedSec}s &bull;{' '}
          {remainingSec > 0 ? `Est. ~${remainingSec}s remaining` : 'Finalizing output...'} ({pct}%)
        </span>
      </div>

      {stages.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
          {stages.map((st, idx) => (
            <span
              key={st}
              className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#EEF5F0] dark:bg-white/10 text-[#14532D] dark:text-[#E4E4E7] border border-[#C4D9CB] dark:border-white/25 inline-flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" style={{ animationDelay: `${idx * 180}ms` }} />
              {st}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CyberSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ct-card p-5 space-y-2.5">
          <div className="h-3 w-28 ct-skeleton ct-blurhash-pulse rounded-full" />
          <div className="h-6 w-36 ct-skeleton ct-blurhash-pulse rounded-full" />
          <div className="h-3 w-44 ct-skeleton ct-blurhash-pulse rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ProvenanceBadge({ category }: { category: string }) {
  const c = String(category || '');
  const label = c.startsWith('REAL_WORLD')
    ? 'Real Public Data'
    : c === 'PUBLIC_BENCHMARK_DATA'
      ? 'Engineering Benchmark'
      : c === 'DERIVED_DATA'
        ? 'Processed Real Data'
        : c === 'RESEARCH_DATA'
          ? 'Uploaded / Research'
          : 'Simulated Scenarios';

  const cls = c.startsWith('REAL_WORLD')
    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
    : c === 'PUBLIC_BENCHMARK_DATA'
      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35'
      : c === 'DERIVED_DATA'
        ? 'bg-[#EEF5F0] text-[#14532D] border-[#C4D9CB] dark:bg-white/10 dark:text-[#E4E4E7] dark:border-white/25'
        : 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35';

  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${cls}`} title={c}>
      {label}
    </span>
  );
}
