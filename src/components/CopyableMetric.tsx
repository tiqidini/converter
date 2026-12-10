import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { getParamHelp, ParamHelpButton, ParamHelpNote } from './ParamHelp';

interface CopyableMetricProps {
  label: string;
  value: string;
  unit: string;
  subtext?: string;
  copyText?: string;
  emphasized?: boolean;
  tone?: 'default' | 'good' | 'warn' | 'bad';
  helpKey?: string;
}

export const CopyableMetric: React.FC<CopyableMetricProps> = ({
  label,
  value,
  unit,
  subtext,
  copyText,
  emphasized = false,
  tone = 'default',
  helpKey,
}) => {
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpInfo = getParamHelp(helpKey);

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
    <div className="group rounded-lg transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/70">
      <div className="flex items-center justify-between gap-2 py-3 px-3 sm:px-4">
        <div className="min-w-0 flex items-center gap-1.5 flex-1">
          <button
            type="button"
            onClick={handleCopy}
            aria-label={`Скопировать ${label}: ${value} ${unit}`}
            className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-sky-400 rounded cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
              {label}
            </div>
            {subtext && (
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">
                {subtext}
              </div>
            )}
          </button>
          {helpInfo && (
            <ParamHelpButton
              title={helpInfo.title}
              open={helpOpen}
              onToggle={() => setHelpOpen((prev) => !prev)}
              compact
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Скопировать значение ${value} ${unit}`}
          className="flex items-baseline gap-1.5 sm:gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-sky-400 rounded cursor-pointer"
        >
          <span
            className={`font-mono tabular-nums tracking-tight ${
              emphasized ? 'text-xl sm:text-2xl font-semibold' : 'text-base sm:text-lg font-medium'
            } ${toneValueClass}`}
          >
            {value}
          </span>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 min-w-[2.25rem] text-left">
            {unit}
          </span>
          <span className="ml-0.5 inline-flex items-center justify-center w-6 h-6 rounded text-slate-400 dark:text-slate-500 group-hover:text-blue-700 dark:group-hover:text-sky-400 transition-colors">
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      {helpOpen && helpInfo && (
        <div className="px-3 sm:px-4 pb-3">
          <ParamHelpNote info={helpInfo} onClose={() => setHelpOpen(false)} />
        </div>
      )}
    </div>
  );
};
