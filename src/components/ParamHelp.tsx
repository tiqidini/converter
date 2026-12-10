import React, { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { getParamHelpByLang, ParamExplanation } from '../data/paramExplanations';
import { MathText } from './MathText';
import { mathToPlainText } from '../utils/mathFormat';
import { useLang } from '../context/I18nContext';

export function useParamHelp(
  helpKey?: string,
  customHelp?: ParamExplanation
): ParamExplanation | undefined {
  const { lang } = useLang();
  return getParamHelpByLang(helpKey, lang, customHelp);
}

interface ParamHelpButtonProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export const ParamHelpButton: React.FC<ParamHelpButtonProps> = ({
  title,
  open,
  onToggle,
  compact = false,
}) => {
  const { tr } = useLang();
  const plainTitle = mathToPlainText(title);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-expanded={open}
      aria-label={`${tr('Пояснення', 'Пояснение')}: ${plainTitle}`}
      title={`${tr('Що це', 'Что это')}: ${plainTitle}`}
      className={`inline-flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
        compact ? 'w-6 h-6' : 'w-7 h-7'
      } ${
        open
          ? 'text-blue-700 dark:text-sky-300 bg-blue-100/90 dark:bg-sky-900/60'
          : 'text-slate-400 dark:text-slate-500 hover:text-blue-700 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <HelpCircle className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} aria-hidden="true" />
    </button>
  );
};

interface ParamHelpNoteProps {
  info: ParamExplanation;
  onClose: () => void;
  className?: string;
}

export const ParamHelpNote: React.FC<ParamHelpNoteProps> = ({
  info,
  onClose,
  className = '',
}) => {
  const { tr } = useLang();
  return (
    <div
      role="note"
      onClick={(e) => e.stopPropagation()}
      className={`w-full rounded-lg border border-blue-200/90 dark:border-sky-800/80 bg-blue-50/80 dark:bg-sky-950/55 p-3 text-left text-xs leading-relaxed text-slate-700 dark:text-slate-200 ${className}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <span className="font-semibold text-slate-900 dark:text-slate-50">
          <MathText text={info.title} />
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={tr('Приховати пояснення', 'Скрыть пояснение')}
          className="p-0.5 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <p className="text-slate-700 dark:text-slate-300">
        <MathText text={info.summary} />
      </p>
      {info.formula && (
        <div className="mt-1.5 font-mono text-[11px] font-medium text-blue-800 dark:text-sky-300 bg-white/85 dark:bg-slate-900/75 border border-blue-200/60 dark:border-sky-800/60 rounded px-2.5 py-1.5 inline-block break-words leading-relaxed">
          <MathText text={info.formula} />
        </div>
      )}
    </div>
  );
};

interface ParamHelpProps {
  helpKey?: string;
  customHelp?: ParamExplanation;
  compact?: boolean;
  label?: React.ReactNode;
  htmlFor?: string;
  labelClassName?: string;
}

export const ParamHelp: React.FC<ParamHelpProps> = ({
  helpKey,
  customHelp,
  compact = false,
  label,
  htmlFor,
  labelClassName = 'text-sm font-medium text-slate-700 dark:text-slate-300',
}) => {
  const [open, setOpen] = useState(false);
  const info = useParamHelp(helpKey, customHelp);

  if (!info && !label) return null;

  const renderedLabel = typeof label === 'string' ? <MathText text={label} /> : label;

  return (
    <div className="w-full">
      <div className="flex items-center gap-1.5 flex-wrap">
        {label &&
          (htmlFor ? (
            <label htmlFor={htmlFor} className={labelClassName}>
              {renderedLabel}
            </label>
          ) : (
            <span className={labelClassName}>{renderedLabel}</span>
          ))}
        {info && (
          <ParamHelpButton
            title={info.title}
            open={open}
            onToggle={() => setOpen((prev) => !prev)}
            compact={compact}
          />
        )}
      </div>
      {open && info && (
        <ParamHelpNote info={info} onClose={() => setOpen(false)} className="mt-2" />
      )}
    </div>
  );
};
