import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, ChevronDown, ChevronUp, Info } from 'lucide-react';
import {
  PowerUnit,
  ErrorQuantityMode,
  convertAllPowerUnits,
  convertDbToPercentError,
  convertPercentToDbError,
  calculateRssUncertainty,
  formatMetrologyNumber,
  formatSignedDb,
  formatMetricWithPrefix,
} from '../utils/metrology';
import { parseLocaleNumber } from '../utils/inputHelpers';
import { JournalEntry } from '../types/history';
import { CopyableMetric } from './CopyableMetric';
import { MetrologyNumberField } from './MetrologyNumberField';
import { ParamHelp } from './ParamHelp';
import { MathText } from './MathText';
import {
  ErrorAsymmetryDiagram,
  RfLevelScale,
  RfVoltageSineDiagram,
  RssVarianceChart,
} from './MetrologyDiagrams';

interface PowerConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

type PowerSubTab = 'convert' | 'error' | 'rss';

const POWER_UNIT_OPTIONS: Array<{ value: PowerUnit; label: string; group: 'power' | 'voltage' }> = [
  { value: 'dbm', label: 'дБм (dBm)', group: 'power' },
  { value: 'dbw', label: 'дБВт (dBW)', group: 'power' },
  { value: 'kw', label: 'кВт (Киловатт)', group: 'power' },
  { value: 'w', label: 'Вт (Ватт)', group: 'power' },
  { value: 'mw', label: 'мВт (Милливатт)', group: 'power' },
  { value: 'uw', label: 'мкВт (Микроватт)', group: 'power' },
  { value: 'nw', label: 'нВт (Нановатт)', group: 'power' },
  { value: 'pw', label: 'пВт (Пиковатт)', group: 'power' },
  { value: 'v_rms', label: 'В (СКЗ)', group: 'voltage' },
  { value: 'mv_rms', label: 'мВ (СКЗ)', group: 'voltage' },
  { value: 'uv_rms', label: 'мкВ (СКЗ)', group: 'voltage' },
  { value: 'v_peak', label: 'В (Амплитудное)', group: 'voltage' },
  { value: 'v_pp', label: 'В (Размах, от пика до пика)', group: 'voltage' },
  { value: 'dbuv', label: 'дБмкВ (dBµV)', group: 'voltage' },
  { value: 'dbv', label: 'дБВ (dBV)', group: 'voltage' },
  { value: 'ma_rms', label: 'мА (Ток СКЗ)', group: 'voltage' },
];

const COMPACT_PRESETS: Array<{ label: string; value: string; unit: PowerUnit }> = [
  { label: '0 дБм', value: '0', unit: 'dbm' },
  { label: '+30 дБм', value: '30', unit: 'dbm' },
  { label: '−30 дБм', value: '-30', unit: 'dbm' },
];

const IMPEDANCE_PRESETS = [50, 75, 600];
const LOG_UNITS = new Set<PowerUnit>(['dbm', 'dbw', 'dbuv', 'dbv']);

function getPowerUnitInputConfig(unit: PowerUnit) {
  const isLog = LOG_UNITS.has(unit);
  if (unit === 'dbm') {
    return {
      isLog,
      step: 1,
      min: undefined,
      slider: { min: -120, max: 60, step: 0.5, minLabel: '−120 дБм', maxLabel: '+60 дБм' },
    };
  }
  if (unit === 'dbw') {
    return {
      isLog,
      step: 1,
      min: undefined,
      slider: { min: -150, max: 30, step: 0.5, minLabel: '−150 дБВт', maxLabel: '+30 дБВт' },
    };
  }
  if (unit === 'dbuv') {
    return {
      isLog,
      step: 1,
      min: undefined,
      slider: { min: 0, max: 160, step: 1, minLabel: '0 дБмкВ', maxLabel: '160 дБмкВ' },
    };
  }
  if (unit === 'dbv') {
    return {
      isLog,
      step: 1,
      min: undefined,
      slider: { min: -120, max: 40, step: 1, minLabel: '−120 дБВ', maxLabel: '+40 дБВ' },
    };
  }
  const smallStepUnit =
    unit === 'kw' || unit === 'w' || unit === 'v_rms' || unit === 'v_peak' || unit === 'v_pp';
  return {
    isLog: false,
    step: smallStepUnit ? 0.1 : 1,
    min: 0.0001,
    slider: undefined,
  };
}

interface HeroKpiCardProps {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}

const HeroKpiCard: React.FC<HeroKpiCardProps> = ({ label, value, unit, accent = false }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = unit ? `${value} ${unit}` : value;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Нажмите, чтобы скопировать значение"
      className="group text-left rounded-lg p-3 -m-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
    >
      <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="truncate">
          <MathText text={label} />
        </span>
        {copied && (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
        )}
      </div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span
          className={`text-2xl sm:text-3xl font-mono tabular-nums font-semibold ${
            accent
              ? 'text-blue-700 dark:text-sky-400'
              : 'text-slate-900 dark:text-slate-50'
          }`}
        >
          <MathText text={value} />
        </span>
        {unit && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{unit}</span>
        )}
      </div>
    </button>
  );
};

export const PowerConverter: React.FC<PowerConverterProps> = ({ onSaveEntry }) => {
  const [subTab, setSubTab] = useState<PowerSubTab>('convert');

  // Power converter state
  const [inputStr, setInputStr] = useState<string>('0');
  const [unit, setUnit] = useState<PowerUnit>('dbm');
  const [impedanceStr, setImpedanceStr] = useState<string>('50');
  const [justSaved, setJustSaved] = useState(false);
  const [showAllUnits, setShowAllUnits] = useState(false);

  // Error converter state
  const [errorMode, setErrorMode] = useState<ErrorQuantityMode>('power');
  const [errorDirection, setErrorDirection] = useState<'db_to_pct' | 'pct_to_db'>('db_to_pct');
  const [errorInputStr, setErrorInputStr] = useState<string>('0.5');

  // Uncertainty RSS budget state
  const [uInstrument, setUInstrument] = useState<string>('1.5');
  const [uStandard, setUStandard] = useState<string>('0.8');
  const [uMismatch, setUMismatch] = useState<string>('1.2');
  const [coverageK, setCoverageK] = useState<number>(2);
  const [showRssGuide, setShowRssGuide] = useState<boolean>(false);

  const numericValue = parseLocaleNumber(inputStr);
  const impedanceOhm = parseLocaleNumber(impedanceStr);
  const inputCfg = getPowerUnitInputConfig(unit);

  const result = useMemo(
    () => convertAllPowerUnits(numericValue, unit, impedanceOhm),
    [numericValue, unit, impedanceOhm]
  );

  const errorNumeric = parseLocaleNumber(errorInputStr);
  const dbToPct = useMemo(
    () => (errorDirection === 'db_to_pct' ? convertDbToPercentError(errorNumeric, errorMode) : null),
    [errorDirection, errorNumeric, errorMode]
  );
  const pctToDb = useMemo(
    () => (errorDirection === 'pct_to_db' ? convertPercentToDbError(errorNumeric, errorMode) : null),
    [errorDirection, errorNumeric, errorMode]
  );

  const rssResult = useMemo(() => {
    const vals = [uInstrument, uStandard, uMismatch].map((s) => parseLocaleNumber(s));
    return calculateRssUncertainty(vals, coverageK);
  }, [uInstrument, uStandard, uMismatch, coverageK]);

  const handleSave = () => {
    if (!result) return;
    const scaledP = formatMetricWithPrefix(result.watts, 'Вт');
    const scaledV = formatMetricWithPrefix(result.v_rms, 'В');
    const unitName = POWER_UNIT_OPTIONS.find((o) => o.value === unit)?.label.split(' ')[0] ?? unit;
    onSaveEntry({
      category: 'power',
      title: 'Конвертация мощности и уровня',
      inputSummary: `${formatMetrologyNumber(numericValue, 3)} ${unitName} · ${impedanceOhm} Ом`,
      resultSummary: `${formatSignedDb(result.dbm)} дБм · ${scaledP.formatted} ${scaledP.unit} · ${scaledV.formatted} ${scaledV.unit} (СКЗ)`,
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const autoWatts = result ? formatMetricWithPrefix(result.watts, 'Вт') : null;
  const autoVolts = result ? formatMetricWithPrefix(result.v_rms, 'В') : null;

  return (
    <div className="space-y-6">
      {/* Header & Focused Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Перевод единиц · Погрешность · Бюджет неопределённости
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            Мощность и уровни ВЧ
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Инструменты раздела Мощность"
          className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-full sm:w-auto"
        >
          {(
            [
              { id: 'convert', label: 'Перевод единиц' },
              { id: 'error', label: 'Погрешность дБ ↔ %' },
              { id: 'rss', label: 'Неопределённость (RSS)' },
            ] as Array<{ id: PowerSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`flex-1 sm:flex-initial px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors text-center whitespace-nowrap cursor-pointer ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-TAB 1: POWER & RF LEVEL CONVERTER */}
      {subTab === 'convert' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Clean Control Column */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <MetrologyNumberField
              id="power-input-value"
              label="Измеренное значение"
              value={inputStr}
              onChange={setInputStr}
              step={inputCfg.step}
              min={inputCfg.min}
              allowNegative={inputCfg.isLog}
              helpKey="power_value"
              slider={inputCfg.slider}
              size="lg"
            />

            <div className="space-y-2">
              <ParamHelp
                htmlFor="power-input-unit"
                label="Единица измерения"
                helpKey="power_unit"
                compact
              />
              <select
                id="power-input-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as PowerUnit)}
                className="w-full px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20"
              >
                <optgroup label="Мощность">
                  {POWER_UNIT_OPTIONS.filter((o) => o.group === 'power').map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Напряжение и ток на нагрузке Z₀">
                  {POWER_UNIT_OPTIONS.filter((o) => o.group === 'voltage').map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>

              <div className="flex items-center gap-1.5 pt-1">
                {COMPACT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setInputStr(preset.value);
                      setUnit(preset.unit);
                    }}
                    className="flex-1 py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <ParamHelp
                htmlFor="impedance-input"
                label="Сопротивление тракта Z_0"
                helpKey="impedance_z0"
                compact
              />
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {IMPEDANCE_PRESETS.map((z) => {
                    const active = impedanceOhm === z;
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setImpedanceStr(String(z))}
                        className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {z} Ом
                      </button>
                    );
                  })}
                </div>
                <input
                  id="impedance-input"
                  type="text"
                  inputMode="decimal"
                  value={impedanceStr}
                  onChange={(e) => setImpedanceStr(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Произвольное сопротивление тракта в Омах"
                  className="w-20 min-w-0 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!result}
              onClick={handleSave}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {justSaved ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Сохранено в журнал</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Сохранить в журнал</span>
                </>
              )}
            </button>
          </div>

          {/* Right Main Stage — Essentials First */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
            {!result ? (
              <div
                role="alert"
                className="py-16 text-center text-sm text-slate-600 dark:text-slate-400"
              >
                Введите корректное значение. Для линейных единиц мощности, напряжения и тока
                значение должно быть больше нуля; сопротивление тракта должно быть положительным.
              </div>
            ) : (
              <>
                {/* 4 Hero Results (tap any number to copy) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label="Уровень"
                    value={formatSignedDb(result.dbm)}
                    unit="дБм"
                    accent
                  />
                  <HeroKpiCard
                    label="Мощность"
                    value={autoWatts?.formatted ?? ''}
                    unit={autoWatts?.unit ?? ''}
                  />
                  <HeroKpiCard
                    label={`Напряжение СКЗ (${impedanceOhm} Ом)`}
                    value={autoVolts?.formatted ?? ''}
                    unit={autoVolts?.unit ?? ''}
                  />
                  <HeroKpiCard
                    label="Уровень напряжения"
                    value={formatMetrologyNumber(result.dbuv, 2)}
                    unit="дБмкВ"
                  />
                </div>

                {/* Calm Logarithmic Scale */}
                <RfLevelScale dbm={result.dbm} />

                {/* 6 Key Values Upfront */}
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 px-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Основные значения
                    </span>
                    <span>Нажмите на число, чтобы скопировать</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label="Децибел-ватт"
                        value={formatSignedDb(result.dbw, 3)}
                        unit="дБВт"
                        helpKey="dbw"
                      />
                      <CopyableMetric
                        label="Ватты"
                        value={formatMetrologyNumber(result.w, 6)}
                        unit="Вт"
                      />
                      <CopyableMetric
                        label="Милливатты"
                        value={formatMetrologyNumber(result.mw, 4)}
                        unit="мВт"
                      />
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label="Напряжение СКЗ"
                        value={formatMetrologyNumber(result.v_rms, 5)}
                        unit="В"
                        helpKey="v_rms"
                      />
                      <CopyableMetric
                        label="Размах U_pp"
                        value={formatMetrologyNumber(result.v_pp, 5)}
                        unit="В"
                        helpKey="v_pp"
                      />
                      <CopyableMetric
                        label="Ток СКЗ"
                        value={formatMetrologyNumber(result.ma_rms, 4)}
                        unit="мА"
                        helpKey="i_rms"
                      />
                    </div>
                  </div>
                </div>

                {/* Expandable Full Table & Sine-Wave Diagram */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-expanded={showAllUnits}
                    onClick={() => setShowAllUnits((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <span>Все 14 единиц и синусоида напряжения</span>
                    {showAllUnits ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showAllUnits && (
                    <div className="mt-4 space-y-6">
                      <RfVoltageSineDiagram
                        vRms={result.v_rms}
                        vPeak={result.v_peak}
                        vPp={result.v_pp}
                        impedanceOhm={impedanceOhm}
                      />

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          <CopyableMetric
                            label="Децибел-милливатт"
                            value={formatSignedDb(result.dbm, 3)}
                            unit="дБм"
                            helpKey="dbm"
                          />
                          <CopyableMetric
                            label="Киловатты"
                            value={formatMetrologyNumber(result.kw, 6)}
                            unit="кВт"
                          />
                          <CopyableMetric
                            label="Микроватты"
                            value={formatMetrologyNumber(result.uw, 3)}
                            unit="мкВт"
                          />
                          <CopyableMetric
                            label="Нановатты"
                            value={formatMetrologyNumber(result.nw, 2)}
                            unit="нВт"
                          />
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          <CopyableMetric
                            label="Напряжение СКЗ (мВ)"
                            value={formatMetrologyNumber(result.mv_rms, 3)}
                            unit="мВ"
                          />
                          <CopyableMetric
                            label="Амплитудное U_пик"
                            value={formatMetrologyNumber(result.v_peak, 5)}
                            unit="В"
                            helpKey="v_peak"
                          />
                          <CopyableMetric
                            label="Уровень дБВ"
                            value={formatSignedDb(result.dbv, 2)}
                            unit="дБВ"
                            helpKey="dbv"
                          />
                          <CopyableMetric
                            label="Уровень дБмкВ"
                            value={formatMetrologyNumber(result.dbuv, 2)}
                            unit="дБмкВ"
                            helpKey="dbuv"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: BIDIRECTIONAL dB <-> % ERROR */}
      {subTab === 'error' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <ParamHelp
              label="Перевод погрешности дБ ↔ %"
              helpKey="error_db_pct"
              labelClassName="text-base font-semibold text-slate-900 dark:text-slate-50"
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Тип величины
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setErrorMode('power')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    errorMode === 'power'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Мощность (10·lg)
                </button>
                <button
                  type="button"
                  onClick={() => setErrorMode('voltage')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    errorMode === 'voltage'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Напряжение (20·lg)
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Направление перевода
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setErrorDirection('db_to_pct')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    errorDirection === 'db_to_pct'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  дБ → %
                </button>
                <button
                  type="button"
                  onClick={() => setErrorDirection('pct_to_db')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    errorDirection === 'pct_to_db'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  % → дБ
                </button>
              </div>
            </div>

            <MetrologyNumberField
              id="error-input-value"
              label={errorDirection === 'db_to_pct' ? 'Погрешность в дБ' : 'Погрешность в процентах'}
              unitLabel={errorDirection === 'db_to_pct' ? '±дБ' : '±%'}
              value={errorInputStr}
              onChange={setErrorInputStr}
              step={errorDirection === 'db_to_pct' ? 0.1 : 1}
              min={0}
              size="lg"
              slider={
                errorDirection === 'db_to_pct'
                  ? { min: 0, max: 6, step: 0.05, minLabel: '0 дБ', maxLabel: '6 дБ' }
                  : { min: 0, max: 50, step: 0.5, minLabel: '0%', maxLabel: '50%' }
              }
            />
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
            {errorDirection === 'db_to_pct' && dbToPct ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label="Верхняя граница"
                    value={`+${formatMetrologyNumber(dbToPct.upperPercent, 2)}`}
                    unit="%"
                    accent
                  />
                  <HeroKpiCard
                    label="Нижняя граница"
                    value={formatMetrologyNumber(dbToPct.lowerPercent, 2)}
                    unit="%"
                  />
                  <HeroKpiCard
                    label="Средний допуск"
                    value={`±${formatMetrologyNumber(dbToPct.symmetricApproxPercent, 2)}`}
                    unit="%"
                  />
                </div>

                <ErrorAsymmetryDiagram
                  upperPct={dbToPct.upperPercent}
                  lowerPct={dbToPct.lowerPercent}
                />

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Верхняя граница (+ΔдБ)"
                    value={`+${formatMetrologyNumber(dbToPct.upperPercent, 3)}`}
                    unit="%"
                    subtext={`Множитель ×${formatMetrologyNumber(dbToPct.upperRatio, 4)}`}
                  />
                  <CopyableMetric
                    label="Нижняя граница (−ΔдБ)"
                    value={formatMetrologyNumber(dbToPct.lowerPercent, 3)}
                    unit="%"
                    subtext={`Множитель ×${formatMetrologyNumber(dbToPct.lowerRatio, 4)}`}
                  />
                </div>
              </>
            ) : errorDirection === 'pct_to_db' && pctToDb ? (
              <>
                <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label="Отклонение (+%)"
                    value={formatSignedDb(pctToDb.plusDb, 3)}
                    unit="дБ"
                    accent
                  />
                  <HeroKpiCard
                    label="Отклонение (−%)"
                    value={
                      pctToDb.minusDb !== null ? formatSignedDb(pctToDb.minusDb, 3) : '—'
                    }
                    unit={pctToDb.minusDb !== null ? 'дБ' : ''}
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Положительное отклонение (+%)"
                    value={formatSignedDb(pctToDb.plusDb, 3)}
                    unit="дБ"
                  />
                  <CopyableMetric
                    label="Отрицательное отклонение (−%)"
                    value={
                      pctToDb.minusDb !== null
                        ? formatSignedDb(pctToDb.minusDb, 3)
                        : 'Не определено (≥100%)'
                    }
                    unit={pctToDb.minusDb !== null ? 'дБ' : ''}
                  />
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Введите неотрицательное числовое значение погрешности.
              </p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GUM RSS UNCERTAINTY BUDGET */}
      {subTab === 'rss' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <ParamHelp
              label="Суммирование неопределённостей (RSS)"
              helpKey="rss_budget"
              labelClassName="text-base font-semibold text-slate-900 dark:text-slate-50"
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Коэффициент охвата (доверительная вероятность)
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {[
                  { k: 1, label: 'k = 1 (68%)' },
                  { k: 2, label: 'k = 2 (95%)' },
                  { k: 3, label: 'k = 3 (99,7%)' },
                ].map((item) => (
                  <button
                    key={item.k}
                    type="button"
                    onClick={() => setCoverageK(item.k)}
                    className={`flex-1 py-2 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      coverageK === item.k
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <MetrologyNumberField
                id="u-instrument"
                label="Прибор u_1"
                unitLabel="%"
                value={uInstrument}
                onChange={setUInstrument}
                step={0.1}
                min={0}
                size="sm"
                helpKey="u_instrument"
              />
              <MetrologyNumberField
                id="u-standard"
                label="Эталон u_2"
                unitLabel="%"
                value={uStandard}
                onChange={setUStandard}
                step={0.1}
                min={0}
                size="sm"
                helpKey="u_standard"
              />
              <MetrologyNumberField
                id="u-mismatch"
                label="Рассогласование u_3"
                unitLabel="%"
                value={uMismatch}
                onChange={setUMismatch}
                step={0.1}
                min={0}
                size="sm"
                helpKey="u_mismatch"
              />
            </div>

            {/* Plain-language collapsible cheat-sheet */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <button
                type="button"
                aria-expanded={showRssGuide}
                onClick={() => setShowRssGuide((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  <span>
                    <MathText text="Как перевести паспортные данные в u_1, u_2, u_3?" />
                  </span>
                </span>
                {showRssGuide ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showRssGuide && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">
                      1. Предел из паспорта (±Δ) → <MathText text="u_1" />:
                    </strong>{' '}
                    разделите на <strong className="font-mono">√3 ≈ 1,73</strong>. Например, ±2,6% →{' '}
                    <span className="font-mono">1,50%</span>.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">
                      2. Свидетельство о калибровке (U) → <MathText text="u_2" />:
                    </strong>{' '}
                    разделите на <span className="font-mono">k</span> (обычно{' '}
                    <strong className="font-mono">÷ 2</strong>).
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">
                      3. Рассогласование ВЧ (M) → <MathText text="u_3" />:
                    </strong>{' '}
                    разделите предел на <strong className="font-mono">√2 ≈ 1,41</strong>.
                  </p>
                  <p className="pt-1 text-slate-500 dark:text-slate-400">
                    Подробная памятка с примером — во вкладке <strong>«Справочник → Неопределённость»</strong>.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
            {rssResult ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label={`Расширенная U (k = ${rssResult.coverageFactor})`}
                    value={`±${formatMetrologyNumber(rssResult.expandedPercent, 2)}`}
                    unit="%"
                    accent
                  />
                  <HeroKpiCard
                    label="Суммарная u_c"
                    value={`±${formatMetrologyNumber(rssResult.combinedPercent, 2)}`}
                    unit="%"
                  />
                  <HeroKpiCard
                    label="В дБ (мощность)"
                    value={`±${formatMetrologyNumber(rssResult.expandedDbPower, 2)}`}
                    unit="дБ"
                  />
                </div>

                <RssVarianceChart
                  u1={parseLocaleNumber(uInstrument) || 0}
                  u2={parseLocaleNumber(uStandard) || 0}
                  u3={parseLocaleNumber(uMismatch) || 0}
                />

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Суммарная стандартная u_c"
                    value={`±${formatMetrologyNumber(rssResult.combinedPercent, 3)}`}
                    unit="%"
                    helpKey="u_combined"
                  />
                  <CopyableMetric
                    label={`Расширенная неопределённость U (k = ${rssResult.coverageFactor})`}
                    value={`±${formatMetrologyNumber(rssResult.expandedPercent, 3)}`}
                    unit="%"
                    helpKey="u_expanded"
                    emphasized
                  />
                  <CopyableMetric
                    label="Эквивалент U в децибелах (мощность / напр.)"
                    value={`±${formatMetrologyNumber(rssResult.expandedDbPower, 3)} / ±${formatMetrologyNumber(rssResult.expandedDbVoltage, 3)}`}
                    unit="дБ"
                  />
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Укажите неотрицательные составляющие неопределённости.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
