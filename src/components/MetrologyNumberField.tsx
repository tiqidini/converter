import React, { useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { parseLocaleNumber, stepNumericString, toggleNumericSign } from '../utils/inputHelpers';
import { useParamHelp, ParamHelpButton, ParamHelpNote } from './ParamHelp';
import { MathText } from './MathText';
import { mathToPlainText } from '../utils/mathFormat';
import { useLang } from '../context/I18nContext';

interface MetrologyNumberFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  step?: number;
  min?: number;
  max?: number;
  allowNegative?: boolean;
  placeholder?: string;
  unitLabel?: string;
  helpKey?: string;
  resetValue?: string;
  slider?: {
    min: number;
    max: number;
    step: number;
    minLabel?: string;
    maxLabel?: string;
  };
  quickDeltas?: Array<{ delta: number; label: string }>;
  suffixSlot?: React.ReactNode;
  size?: 'lg' | 'md' | 'sm';
}

export const MetrologyNumberField: React.FC<MetrologyNumberFieldProps> = ({
  id,
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  allowNegative = false,
  placeholder = '0',
  unitLabel,
  helpKey,
  resetValue,
  slider,
  quickDeltas,
  suffixSlot,
  size = 'md',
}) => {
  const { tr } = useLang();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpInfo = useParamHelp(helpKey);
  const plainLabel = mathToPlainText(label);

  const numericVal = parseLocaleNumber(value);
  const clampedSliderVal = slider
    ? Math.max(slider.min, Math.min(slider.max, Number.isFinite(numericVal) ? numericVal : slider.min))
    : 0;

  const handleStep = (delta: number) => {
    onChange(stepNumericString(value, delta, { min, max }));
  };

  const btnSizeClass = size === 'lg' ? 'w-11' : size === 'sm' ? 'w-9' : 'w-10';
  const inputClass =
    size === 'lg'
      ? 'px-3 py-2.5 text-xl font-semibold'
      : size === 'sm'
        ? 'px-2 py-1.5 text-sm font-medium'
        : 'px-3 py-2 text-base font-medium';

  return (
    <div className="space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <label
            htmlFor={id}
            className={`${
              size === 'lg' ? 'text-sm' : 'text-xs sm:text-sm'
            } font-medium text-slate-700 dark:text-slate-300 leading-snug`}
          >
            <MathText text={label} />
          </label>
          {helpInfo && (
            <ParamHelpButton
              title={mathToPlainText(helpInfo.title)}
              open={helpOpen}
              onToggle={() => setHelpOpen((prev) => !prev)}
              compact={size !== 'lg'}
            />
          )}
        </div>
        {unitLabel && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
            <MathText text={unitLabel} />
          </span>
        )}
      </div>

      {helpOpen && helpInfo && (
        <ParamHelpNote info={helpInfo} onClose={() => setHelpOpen(false)} />
      )}

      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          onClick={() => handleStep(-step)}
          aria-label={`${tr('Зменшити', 'Уменьшить')} «${plainLabel}» ${tr('на', 'на')} ${step}`}
          className={`${btnSizeClass} inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 active:scale-95 transition-all shrink-0 cursor-pointer`}
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>

        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          placeholder={placeholder}
          aria-label={plainLabel}
          className={`w-full min-w-0 ${inputClass} font-mono tabular-nums text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 dark:focus:ring-sky-400/20 transition-colors`}
        />

        <button
          type="button"
          onClick={() => handleStep(step)}
          aria-label={`${tr('Збільшити', 'Увеличить')} «${plainLabel}» ${tr('на', 'на')} ${step}`}
          className={`${btnSizeClass} inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 active:scale-95 transition-all shrink-0 cursor-pointer`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>

        {allowNegative && (
          <button
            type="button"
            onClick={() => onChange(toggleNumericSign(value))}
            aria-label={`${tr('Змінити знак', 'Сменить знак')} «${plainLabel}» (±)`}
            title={tr('Змінити знак (+ / −)', 'Сменить знак (+ / −)')}
            className={`${btnSizeClass} inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 active:scale-95 transition-all shrink-0 cursor-pointer`}
          >
            ±
          </button>
        )}

        {suffixSlot}

        {resetValue !== undefined && (
          <button
            type="button"
            onClick={() => onChange(resetValue)}
            aria-label={`${tr('Скинути', 'Сбросить')} «${plainLabel}» ${tr('до', 'к')} ${resetValue}`}
            title={`${tr('Скинути до', 'Сбросить к')} ${resetValue}`}
            className="w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {slider && (
        <div className="pt-1 space-y-1">
          <input
            type="range"
            min={slider.min}
            max={slider.max}
            step={slider.step}
            value={clampedSliderVal}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${tr('Повзунок', 'Ползунок')}: ${plainLabel}`}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-800 accent-blue-700 dark:accent-sky-400"
          />
          {(slider.minLabel || slider.maxLabel) && (
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              <span>{slider.minLabel ?? slider.min}</span>
              <span>{slider.maxLabel ?? slider.max}</span>
            </div>
          )}
        </div>
      )}

      {quickDeltas && quickDeltas.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {quickDeltas.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleStep(item.delta)}
              aria-label={`${tr('Змінити', 'Изменить')} «${plainLabel}» ${tr('на', 'на')} ${item.label}`}
              className="py-2 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 active:scale-95 transition-all cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
