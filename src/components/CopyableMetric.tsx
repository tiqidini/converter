import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyableMetricProps {
  label: string;
  value: string;
  unit: string;
  subtext?: string;
  copyText?: string;
  emphasized?: boolean;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}

export const CopyableMetric: React.FC<CopyableMetricProps> = ({
  label,
  value,
  unit,
  subtext,
  copyText,
  emphasized = false,
  tone = 'default',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const textToCopy = copyText ?? `${value} ${unit}`.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const toneValueClass =
    tone === 'good'
      ? 'text-emerald-700 dark:text-emerald-400'
      : tone === 'warn'
        ? 'text-amber-700 dark:text-amber-400'
        : tone === 'bad'
          ? 'text-rose-700 dark:text-rose-400'
          : 'text-slate-900 dark:text-slate-50';

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Скопировать ${label}: ${value} ${unit}`}
      className="group w-full text-left flex items-center justify-between gap-4 py-3 px-4 rounded-lg transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-sky-400 cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
          {label}
        </div>
        {subtext && (
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">
            {subtext}
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2 shrink-0">
        <span
          className={`font-mono tabular-nums tracking-tight ${
            emphasized ? 'text-xl sm:text-2xl font-semibold' : 'text-base sm:text-lg font-medium'
          } ${toneValueClass}`}
        >
          {value}
        </span>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 min-w-[2.5rem] text-left">
          {unit}
        </span>
        <span className="ml-1 inline-flex items-center justify-center w-6 h-6 rounded text-slate-400 dark:text-slate-500 group-hover:text-blue-700 dark:group-hover:text-sky-400 transition-colors">
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
          )}
        </span>
      </div>
    </button>
  );
};
