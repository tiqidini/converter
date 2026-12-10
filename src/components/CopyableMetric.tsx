import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useParamHelp, ParamHelpButton, ParamHelpNote } from './ParamHelp';
import { MathText } from './MathText';
import { mathToPlainText } from '../utils/mathFormat';
import { useLang } from '../context/I18nContext';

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
  const { tr } = useLang();
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpInfo = useParamHelp(helpKey);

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

  const plainLabel = mathToPlainText(label);

  return (
    <div className="group rounded-lg transition-colors duration-150 hover:bg-slate-50 dark:hover:bg-slate-800/60">
      <div className="flex items-center justify-between gap-3 py-3 px-2 sm:px-3">
        <div className="min-w-0 flex items-center gap-1.5 flex-1">
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">
              <MathText text={label} />
            </div>
            {subtext && (
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">
                <MathText text={subtext} />
              </div>
            )}
          </div>
          {helpInfo && (
            <ParamHelpButton
              title={mathToPlainText(helpInfo.title)}
              open={helpOpen}
              onToggle={() => setHelpOpen((prev) => !prev)}
              compact
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          title={tr('Натисніть, щоб скопіювати', 'Нажмите, чтобы скопировать')}
          aria-label={`${tr('Скопіювати', 'Скопировать')} ${plainLabel}: ${value} ${unit}`}
          className="inline-flex items-baseline gap-1.5 shrink-0 px-2 py-1 -mr-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-sky-400 transition-colors cursor-pointer"
        >
          <span
            className={`font-mono tabular-nums tracking-tight ${
              emphasized ? 'text-xl sm:text-2xl font-semibold' : 'text-base sm:text-lg font-medium'
            } ${toneValueClass}`}
          >
            <MathText text={value} />
          </span>
          {unit && (
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 text-left">
              <MathText text={unit} />
            </span>
          )}
          <span className="ml-0.5 inline-flex items-center justify-center w-4 h-4 text-slate-400 dark:text-slate-500">
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 opacity-0 group-hover:opacity-80 transition-opacity" aria-hidden="true" />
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
