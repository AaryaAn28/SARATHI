import React, { useEffect, useMemo, useRef, useState } from 'react';
export { SquashToggle } from '../SquashToggle';

/**
 * SpotlightCard: Cursor-tracking subtle glowing edge border (respects light/dark theme).
 */
export const SpotlightCard: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { accent?: string }
> = ({ className = '', accent = 'rgba(16, 185, 129, 0.38)', onMouseMove, children, style, ...rest }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const el = ref.current;
        if (el) {
          const r = el.getBoundingClientRect();
          el.style.setProperty('--mx', `${e.clientX - r.left}px`);
          el.style.setProperty('--my', `${e.clientY - r.top}px`);
          el.style.setProperty('--spot-accent', accent);
        }
        onMouseMove?.(e);
      }}
      style={style}
      className={`ct-spotlight-card ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

/**
 * OdometerNumber: Rolls each digit smoothly into place instead of jumping.
 */
export const OdometerNumber: React.FC<{
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}> = ({ value, prefix = '', suffix = '', className = '' }) => {
  const formatted = useMemo(() => Math.round(value).toLocaleString(), [value]);
  return (
    <span className={`inline-flex items-baseline tabular-nums ${className}`} aria-label={`${prefix}${formatted}${suffix}`}>
      {prefix && <span>{prefix}</span>}
      {formatted.split('').map((ch, idx) => {
        if (!/\d/.test(ch)) {
          return <span key={`${idx}-${ch}`}>{ch}</span>;
        }
        const digit = Number(ch);
        return (
          <span
            key={idx}
            className="inline-block overflow-hidden relative align-baseline"
            style={{ height: '1.15em', lineHeight: '1.15em', width: '0.62em' }}
          >
            <span
              className="flex flex-col transition-transform duration-500"
              style={{
                transform: `translateY(${-digit * 1.15}em)`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                transitionDelay: `${Math.min(idx * 35, 220)}ms`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span key={d} style={{ height: '1.15em', lineHeight: '1.15em' }} className="text-center">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
      {suffix && <span>{suffix}</span>}
    </span>
  );
};

/**
 * TextDecode: Scrambles glyphs briefly and resolves cleanly into the target headline.
 */
export const TextDecode: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const [display, setDisplay] = useState(text);
  useEffect(() => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let frame = 0;
    const total = 14;
    const id = window.setInterval(() => {
      frame += 1;
      const resolvedCount = Math.floor((frame / total) * text.length);
      const next = text
        .split('')
        .map((c, i) => (c === ' ' || i < resolvedCount ? c : chars[(i * 7 + frame * 13) % chars.length]))
        .join('');
      setDisplay(next);
      if (frame >= total) {
        setDisplay(text);
        window.clearInterval(id);
      }
    }, 28);
    return () => window.clearInterval(id);
  }, [text]);
  return <span className={className}>{display}</span>;
};

/**
 * SplitFlapText: Flips a keyword smoothly like an airport departure board.
 */
export const SplitFlapText: React.FC<{ words: string[]; intervalMs?: number; className?: string }> = ({
  words,
  intervalMs = 2800,
  className = '',
}) => {
  const [idx, setIdx] = useState(0);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (words.length <= 1) return;
    const timer = window.setInterval(() => {
      setFlipping(true);
      window.setTimeout(() => {
        setIdx((i) => (i + 1) % words.length);
        setFlipping(false);
      }, 240);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [words.length, intervalMs]);

  return (
    <span className={`inline-flex overflow-hidden rounded-lg px-2 py-0.5 ct-split-flap-wrap ${className}`}>
      <span className={`inline-block ct-split-flap-inner ${flipping ? 'ct-split-flap-out' : 'ct-split-flap-in'}`}>
        {words[idx]}
      </span>
    </span>
  );
};

/**
 * CheckmarkDraw: Circle closes smoothly and checkmark strokes itself.
 */
export const CheckmarkDraw: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-4 h-4',
  color = 'currentColor',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10"
      stroke={color}
      strokeWidth="2"
      strokeDasharray="63"
      strokeDashoffset="63"
      className="ct-draw-circle"
    />
    <path
      d="M7.5 12.5L10.6 15.6L16.8 9.2"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="18"
      strokeDashoffset="18"
      className="ct-draw-tick"
    />
  </svg>
);

/**
 * FloatingLabelInput: Label smoothly shrinks and floats upward when focused or filled,
 * with upfront format hint & explicit Optional badge.
 */
export const FloatingLabelInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  formatHint?: string;
  optional?: boolean;
  mono?: boolean;
  className?: string;
  ariaLabel?: string;
}> = ({ label, value, onChange, formatHint, optional, mono, className = '', ariaLabel }) => {
  const [focused, setFocused] = useState(false);
  const lifted = focused || value.trim().length > 0;
  return (
    <div className={`space-y-1 ${className}`}>
      <div className="relative">
        <input
          type="text"
          aria-label={ariaLabel || label}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          className={`ct-input w-full px-3 pt-5 pb-1.5 text-xs ${mono ? 'font-mono' : ''}`}
          placeholder=" "
        />
        <span
          className={`pointer-events-none absolute left-3 transition-all duration-200 origin-left ${
            lifted
              ? 'top-1.5 text-[10px] font-semibold opacity-75'
              : 'top-3.5 text-xs opacity-60'
          }`}
        >
          {label} {optional ? '(Optional)' : ''}
        </span>
      </div>
      {formatHint && (
        <div className="text-[10px] opacity-65 px-1">Format: {formatHint}</div>
      )}
    </div>
  );
};

/**
 * UnderlineTabs: Smooth sliding underline indicator between tabs instead of abrupt blinks.
 */
export function UnderlineTabs<T extends string>({
  items,
  active,
  onChange,
  isLight,
}: {
  items: { id: T; label: string; icon?: React.ReactNode }[];
  active: T;
  onChange: (id: T) => void;
  isLight?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const btn = wrap.querySelector<HTMLButtonElement>(`[data-tab-id="${active}"]`);
    if (btn) {
      setBar({ left: btn.offsetLeft, width: btn.offsetWidth });
    }
  }, [active, items.length]);

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex flex-wrap items-center gap-2 border-b border-black/10 dark:border-white/10 pb-1"
    >
      {items.map((it) => {
        const isOn = it.id === active;
        return (
          <button
            key={it.id}
            data-tab-id={it.id}
            type="button"
            onClick={() => onChange(it.id)}
            className={`relative px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 transition-colors duration-200 ${
              isOn
                ? isLight
                  ? 'text-[#14532D]'
                  : 'text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {it.icon}
            <span>{it.label}</span>
          </button>
        );
      })}
      <span
        className={`absolute bottom-0 h-0.5 rounded-full transition-all duration-300 ${
          isLight ? 'bg-[#14532D]' : 'bg-white shadow-[0_0_12px_rgba(255,255,255,0.6)]'
        }`}
        style={{
          transform: `translateX(${bar.left}px)`,
          width: `${Math.max(0, bar.width)}px`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  );
}

/**
 * BeforeAfterDivider: Drag the divider to wipe cleanly between baseline and protected outcomes.
 */
export const BeforeAfterDivider: React.FC<{
  beforeLabel: string;
  beforeMetric: string;
  beforeDetail: string;
  afterLabel: string;
  afterMetric: string;
  afterDetail: string;
}> = ({ beforeLabel, beforeMetric, beforeDetail, afterLabel, afterMetric, afterDetail }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [pct, setPct] = useState(50);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return;
    const raw = ((clientX - r.left) / r.width) * 100;
    setPct(Math.max(4, Math.min(96, raw)));
  };

  return (
    <div className="space-y-2">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Drag divider left or right to compare before and after results"
        aria-valuemin={4}
        aria-valuemax={96}
        aria-valuenow={Math.round(pct)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setPct((v) => Math.max(4, v - 5));
          if (e.key === 'ArrowRight') setPct((v) => Math.min(96, v + 5));
        }}
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={(e) => {
          setDragging(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => setDragging(false)}
        className="relative h-32 rounded-2xl overflow-hidden border border-black/10 dark:border-white/20 select-none cursor-ew-resize touch-none shadow-lg"
      >
        {/* After (Right / Full background) */}
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white p-6 flex flex-col justify-center items-end text-right pointer-events-none">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">{afterLabel}</div>
          <div className="font-display text-2xl sm:text-3xl font-bold tabular-nums">{afterMetric}</div>
          <div className="text-xs text-emerald-100/85">{afterDetail}</div>
        </div>

        {/* Before (Left clipped layer with silky clip-path transition when clicking) */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-rose-950 via-rose-900 to-amber-950 text-white p-6 flex flex-col justify-center items-start text-left pointer-events-none"
          style={{
            clipPath: `inset(0 ${100 - pct}% 0 0)`,
            transition: dragging ? 'none' : 'clip-path 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">{beforeLabel}</div>
          <div className="font-display text-2xl sm:text-3xl font-bold tabular-nums">{beforeMetric}</div>
          <div className="text-xs text-rose-100/85">{beforeDetail}</div>
        </div>

        {/* Vertical luminous ghost-white divider handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_18px_rgba(255,255,255,0.95)] pointer-events-none"
          style={{
            left: `${pct}%`,
            transition: dragging ? 'none' : 'left 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.85)] flex items-center justify-center text-xs font-bold transition-transform duration-150 ${
              dragging ? 'scale-125' : 'scale-100'
            }`}
          >
            ↔
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 text-[11px] opacity-70">
        <button type="button" onClick={() => setPct(90)} className="hover:underline font-medium">
          Show Before
        </button>
        <span>&bull; Drag divider left or right &bull;</span>
        <button type="button" onClick={() => setPct(10)} className="hover:underline font-medium">
          Show After
        </button>
      </div>
    </div>
  );
};

/**
 * MagneticText: Characters gently push away from the cursor then spring back into place.
 */
export const MagneticText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  return (
    <span
      ref={wrapRef}
      onMouseMove={(e) => {
        const r = wrapRef.current?.getBoundingClientRect();
        if (r) setCursor({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onMouseLeave={() => setCursor(null)}
      className={`inline-flex flex-wrap ${className}`}
    >
      {text.split('').map((ch, idx) => {
        const estX = idx * 11;
        let dx = 0;
        let dy = 0;
        if (cursor) {
          const distX = estX - cursor.x;
          const distY = 12 - cursor.y;
          const d = Math.hypot(distX, distY);
          if (d < 85 && d > 1) {
            const push = (1 - d / 85) * 6;
            dx = (distX / d) * push;
            dy = (distY / d) * push;
          }
        }
        return (
          <span
            key={idx}
            className="inline-block transition-transform duration-200"
            style={{
              transform: `translate(${dx}px, ${dy}px)`,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        );
      })}
    </span>
  );
};
