import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info, Link2, ShieldAlert } from 'lucide-react';
import { useStudioStore } from '../stores/studioStore';

export interface ExplainerProps {
  title: string;
  whatItIs: string;
  whyItExists: string;
  dataUsed: string;
  calculates: string;
  resultMeaning: string;
  userInteraction: string;
  platformConnection: string;
  limitations: string;
  defaultExpanded?: boolean;
}

export const IntelligenceExplainer: React.FC<ExplainerProps> = ({
  title,
  whatItIs,
  whyItExists,
  dataUsed,
  calculates,
  resultMeaning,
  userInteraction,
  platformConnection,
  limitations,
  defaultExpanded = false,
}) => {
  const { theme } = useStudioStore();
  const isLight = theme === 'light';
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div
      className={`rounded-2xl border transition-colors ${
        isLight
          ? 'bg-emerald-50/70 border-emerald-900/15 text-slate-800'
          : 'bg-[#16161C]/85 border-[#FFFFFF]/20 text-slate-200'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <span
            className={`mt-0.5 sm:mt-0 shrink-0 w-6 h-6 rounded-lg flex items-center justify-center ${
              isLight ? 'bg-[#14532D]/10 text-[#14532D]' : 'bg-[#FFFFFF]/15 text-[#E4E4E7]'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-xs font-bold ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
                {title} — Plain Guide & Data Provenance
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  isLight ? 'bg-white text-emerald-900 border border-emerald-900/15' : 'bg-white/5 text-slate-300 border border-white/10'
                }`}
              >
                {expanded ? 'Hide details' : 'What it does · Inputs · Limitations'}
              </span>
            </div>
            {!expanded && (
              <p className={`text-[11px] truncate mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {whatItIs} {limitations}
              </p>
            )}
          </div>
        </div>
        <span className={`shrink-0 ${isLight ? 'text-[#14532D]' : 'text-[#E4E4E7]'}`}>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      <div className="ct-accordion-body" data-open={expanded}>
        <div className="ct-accordion-inner">
          <div
            className={`px-4 pb-4 pt-2 border-t grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-[11px] ${
              isLight ? 'border-emerald-900/10' : 'border-white/5'
            }`}
          >
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">1. What Is This</div>
              <div className="leading-relaxed">{whatItIs}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">2. Why It Exists</div>
              <div className="leading-relaxed">{whyItExists}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">3. Information &amp; Datasets Used</div>
              <div className="leading-relaxed">{dataUsed}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">4. What It Calculates</div>
              <div className="leading-relaxed">{calculates}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">5. What Results Mean</div>
              <div className="leading-relaxed">{resultMeaning}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] opacity-70 mb-1">6. Interactive Behavior</div>
              <div className="leading-relaxed">{userInteraction}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#09090B] border-white/5'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] text-cyan-500 dark:text-cyan-400 flex items-center gap-1 mb-1">
                <Link2 className="w-3 h-3" /> 7. Sync Across S.A.R.A.T.H.I.
              </div>
              <div className="leading-relaxed">{platformConnection}</div>
            </div>
            <div className={`p-3 rounded-xl border ${isLight ? 'bg-amber-50/70 border-amber-800/20' : 'bg-amber-950/20 border-amber-500/20'}`}>
              <div className="font-bold uppercase tracking-wider text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1 mb-1">
                <ShieldAlert className="w-3 h-3" /> 8. Limitations &amp; Provenance
              </div>
              <div className="leading-relaxed">{limitations}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
