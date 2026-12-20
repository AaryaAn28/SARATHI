import React from 'react';

interface SquashToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  size?: 'sm' | 'md';
  activeColor?: 'emerald' | 'amber' | 'sky' | 'rose';
  ariaLabel?: string;
  labelClassName?: string;
}

const ACTIVE_TRACK: Record<string, string> = {
  emerald: 'bg-emerald-600 dark:bg-emerald-500 border-emerald-500',
  amber: 'bg-amber-500 dark:bg-amber-400 border-amber-400',
  sky: 'bg-sky-600 dark:bg-sky-500 border-sky-500',
  rose: 'bg-rose-600 dark:bg-rose-500 border-rose-500',
};

/**
 * Tactile squash-and-stretch toggle switch:
 * Knob slides RIGHT with horizontal elastic squash & fill sweep when enabled,
 * and slides LEFT with elastic squash when disabled.
 */
export const SquashToggle: React.FC<SquashToggleProps> = ({
  checked,
  onChange,
  label,
  size = 'sm',
  activeColor = 'emerald',
  ariaLabel,
  labelClassName = '',
}) => {
  const isSm = size === 'sm';
  const trackCls = isSm ? 'w-10 h-5' : 'w-12 h-6';
  const knobSize = isSm ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || 'Toggle option'}
      onClick={() => onChange(!checked)}
      className="group inline-flex items-center gap-2 cursor-pointer select-none focus:outline-none text-inherit"
    >
      <span
        className={`relative inline-flex items-center rounded-full border p-0.5 transition-colors duration-300 overflow-hidden ${trackCls} ${
          checked
            ? ACTIVE_TRACK[activeColor]
            : 'bg-slate-400/90 dark:bg-slate-700/95 border-slate-500/60 dark:border-white/30'
        }`}
      >
        {/* Animated fill wave sweep inside the track */}
        <span
          className={`absolute inset-0 rounded-full transition-transform duration-300 ease-out origin-left ${
            checked ? 'scale-x-100 opacity-30 bg-white' : 'scale-x-0 opacity-0 bg-transparent'
          }`}
        />
        {/* Elastic squash-and-stretch knob */}
        <span
          className={`relative z-10 rounded-full bg-white shadow-md ct-squash-knob ${knobSize} ${
            checked ? 'ct-squash-on' : 'ct-squash-off'
          }`}
          style={{
            transform: checked ? (isSm ? 'translateX(20px)' : 'translateX(24px)') : 'translateX(0px)',
          }}
        />
      </span>
      {label && (
        <span className={`text-[11px] font-semibold leading-none opacity-95 group-hover:opacity-100 transition ${labelClassName}`}>
          {label}
        </span>
      )}
    </button>
  );
};
