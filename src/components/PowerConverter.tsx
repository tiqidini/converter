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
import { useLang } from '../context/I18nContext';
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
  const { tr } = useLang();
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
      title={tr('Натисніть, щоб скопіювати значення', 'Нажмите, чтобы скопировать значение')}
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
  const { tr } = useLang();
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

  const powerUnitOptions = useMemo<
    Array<{ value: PowerUnit; label: string; group: 'power' | 'voltage' }>
  >(
    () => [
      { value: 'dbm', label: 'дБм (dBm)', group: 'power' },
      { value: 'dbw', label: 'дБВт (dBW)', group: 'power' },
      { value: 'kw', label: tr('кВт (Кіловат)', 'кВт (Киловатт)'), group: 'power' },
      { value: 'w', label: tr('Вт (Ват)', 'Вт (Ватт)'), group: 'power' },
      { value: 'mw', label: tr('мВт (Міліват)', 'мВт (Милливатт)'), group: 'power' },
      { value: 'uw', label: tr('мкВт (Мікроват)', 'мкВт (Микроватт)'), group: 'power' },
      { value: 'nw', label: tr('нВт (Нановат)', 'нВт (Нановатт)'), group: 'power' },
      { value: 'pw', label: tr('пВт (Піковат)', 'пВт (Пиковатт)'), group: 'power' },
      { value: 'v_rms', label: 'В (СКЗ)', group: 'voltage' },
      { value: 'mv_rms', label: 'мВ (СКЗ)', group: 'voltage' },
      { value: 'uv_rms', label: 'мкВ (СКЗ)', group: 'voltage' },
      { value: 'v_peak', label: tr('В (Амплітудне)', 'В (Амплитудное)'), group: 'voltage' },
      { value: 'v_pp', label: tr('В (Розмах, від піка до піка)', 'В (Размах, от пика до пика)'), group: 'voltage' },
      { value: 'dbuv', label: 'дБмкВ (dBµV)', group: 'voltage' },
      { value: 'dbv', label: 'дБВ (dBV)', group: 'voltage' },
      { value: 'ma_rms', label: tr('мА (Струм СКЗ)', 'мА (Ток СКЗ)'), group: 'voltage' },
    ],
    [tr]
  );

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
    const unitName = powerUnitOptions.find((o) => o.value === unit)?.label.split(' ')[0] ?? unit;
    onSaveEntry({
      category: 'power',
      title: tr('Конвертація потужності та рівня', 'Конвертация мощности и уровня'),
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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              'Переведення одиниць · Похибка · Бюджет невизначеності',
              'Перевод единиц · Погрешность · Бюджет неопределённости'
            )}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            {tr('Потужність і рівні ВЧ', 'Мощность и уровни ВЧ')}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label={tr('Інструменти розділу Потужність', 'Инструменты раздела Мощность')}
          className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-full sm:w-auto"
        >
          {(
            [
              { id: 'convert', label: tr('Переведення одиниць', 'Перевод единиц') },
              { id: 'error', label: tr('Похибка дБ ↔ %', 'Погрешность дБ ↔ %') },
              { id: 'rss', label: tr('Невизначеність (RSS)', 'Неопределённость (RSS)') },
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
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <MetrologyNumberField
              id="power-input-value"
              label={tr('Виміряне значення', 'Измеренное значение')}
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
                label={tr('Одиниця вимірювання', 'Единица измерения')}
                helpKey="power_unit"
                compact
              />
              <select
                id="power-input-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as PowerUnit)}
                className="w-full px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20"
              >
                <optgroup label={tr('Потужність', 'Мощность')}>
                  {powerUnitOptions
                    .filter((o) => o.group === 'power')
                    .map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={tr('Напруга і струм на навантаженні Z₀', 'Напряжение и ток на нагрузке Z₀')}>
                  {powerUnitOptions
                    .filter((o) => o.group === 'voltage')
                    .map((opt) => (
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
                label={tr('Опір тракту Z_0', 'Сопротивление тракта Z_0')}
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
                  aria-label={tr('Довільний опір тракту в Омах', 'Произвольное сопротивление тракта в Омах')}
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
                  <span>{tr('Збережено в журнал', 'Сохранено в журнал')}</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{tr('Зберегти в журнал', 'Сохранить в журнал')}</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
            {!result ? (
              <div
                role="alert"
                className="py-16 text-center text-sm text-slate-600 dark:text-slate-400"
              >
                {tr(
                  'Введіть коректне значення. Для лінійних одиниць потужності, напруги та струму значення має бути більше нуля; опір тракту має бути додатним.',
                  'Введите корректное значение. Для линейных единиц мощности, напряжения и тока значение должно быть больше нуля; сопротивление тракта должно быть положительным.'
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label={tr('Рівень', 'Уровень')}
                    value={formatSignedDb(result.dbm)}
                    unit="дБм"
                    accent
                  />
                  <HeroKpiCard
                    label={tr('Потужність', 'Мощность')}
                    value={autoWatts?.formatted ?? ''}
                    unit={autoWatts?.unit ?? ''}
                  />
                  <HeroKpiCard
                    label={tr(`Напруга СКЗ (${impedanceOhm} Ом)`, `Напряжение СКЗ (${impedanceOhm} Ом)`)}
                    value={autoVolts?.formatted ?? ''}
                    unit={autoVolts?.unit ?? ''}
                  />
                  <HeroKpiCard
                    label={tr('Рівень напруги', 'Уровень напряжения')}
                    value={formatMetrologyNumber(result.dbuv, 2)}
                    unit="дБмкВ"
                  />
                </div>

                <RfLevelScale dbm={result.dbm} />

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 px-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {tr('Основні значення', 'Основные значения')}
                    </span>
                    <span>{tr('Натисніть на число, щоб скопіювати', 'Нажмите на число, чтобы скопировать')}</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label={tr('Децибел-ват', 'Децибел-ватт')}
                        value={formatSignedDb(result.dbw, 3)}
                        unit="дБВт"
                        helpKey="dbw"
                      />
                      <CopyableMetric
                        label={tr('Вати', 'Ватты')}
                        value={formatMetrologyNumber(result.w, 6)}
                        unit="Вт"
                        helpKey="watts_linear"
                      />
                      <CopyableMetric
                        label={tr('Мілівати', 'Милливатты')}
                        value={formatMetrologyNumber(result.mw, 4)}
                        unit="мВт"
                        helpKey="watts_linear"
                      />
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label={tr('Напруга СКЗ', 'Напряжение СКЗ')}
                        value={formatMetrologyNumber(result.v_rms, 5)}
                        unit="В"
                        helpKey="v_rms"
                      />
                      <CopyableMetric
                        label={tr('Розмах U_pp', 'Размах U_pp')}
                        value={formatMetrologyNumber(result.v_pp, 5)}
                        unit="В"
                        helpKey="v_pp"
                      />
                      <CopyableMetric
                        label={tr('Струм СКЗ', 'Ток СКЗ')}
                        value={formatMetrologyNumber(result.ma_rms, 4)}
                        unit="мА"
                        helpKey="i_rms"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-expanded={showAllUnits}
                    onClick={() => setShowAllUnits((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <span>
                      {tr(
                        'Усі 14 одиниць і синусоїда напруги',
                        'Все 14 единиц и синусоида напряжения'
                      )}
                    </span>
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
                            label={tr('Децибел-міліват', 'Децибел-милливатт')}
                            value={formatSignedDb(result.dbm, 3)}
                            unit="дБм"
                            helpKey="dbm"
                          />
                          <CopyableMetric
                            label={tr('Кіловати', 'Киловатты')}
                            value={formatMetrologyNumber(result.kw, 6)}
                            unit="кВт"
                            helpKey="watts_linear"
                          />
                          <CopyableMetric
                            label={tr('Мікровати', 'Микроватты')}
                            value={formatMetrologyNumber(result.uw, 3)}
                            unit="мкВт"
                            helpKey="watts_linear"
                          />
                          <CopyableMetric
                            label={tr('Нановати', 'Нановатты')}
                            value={formatMetrologyNumber(result.nw, 2)}
                            unit="нВт"
                            helpKey="watts_linear"
                          />
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          <CopyableMetric
                            label={tr('Напруга СКЗ (мВ)', 'Напряжение СКЗ (мВ)')}
                            value={formatMetrologyNumber(result.mv_rms, 3)}
                            unit="мВ"
                            helpKey="v_rms"
                          />
                          <CopyableMetric
                            label={tr('Амплітудне U_пік', 'Амплитудное U_пик')}
                            value={formatMetrologyNumber(result.v_peak, 5)}
                            unit="В"
                            helpKey="v_peak"
                          />
                          <CopyableMetric
                            label={tr('Рівень дБВ', 'Уровень дБВ')}
                            value={formatSignedDb(result.dbv, 2)}
                            unit="дБВ"
                            helpKey="dbv"
                          />
                          <CopyableMetric
                            label={tr('Рівень дБмкВ', 'Уровень дБмкВ')}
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
              label={tr('Переведення похибки дБ ↔ %', 'Перевод погрешности дБ ↔ %')}
              helpKey="error_db_pct"
              labelClassName="text-base font-semibold text-slate-900 dark:text-slate-50"
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Тип величини', 'Тип величины')}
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
                  {tr('Потужність (10·lg)', 'Мощность (10·lg)')}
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
                  {tr('Напруга (20·lg)', 'Напряжение (20·lg)')}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Напрямок переведення', 'Направление перевода')}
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
              label={
                errorDirection === 'db_to_pct'
                  ? tr('Похибка у дБ', 'Погрешность в дБ')
                  : tr('Похибка у відсотках', 'Погрешность в процентах')
              }
              unitLabel={errorDirection === 'db_to_pct' ? '±дБ' : '±%'}
              value={errorInputStr}
              onChange={setErrorInputStr}
              step={errorDirection === 'db_to_pct' ? 0.1 : 1}
              min={0}
              size="lg"
              helpKey="error_db_pct"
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
                    label={tr('Верхня межа', 'Верхняя граница')}
                    value={`+${formatMetrologyNumber(dbToPct.upperPercent, 2)}`}
                    unit="%"
                    accent
                  />
                  <HeroKpiCard
                    label={tr('Нижня межа', 'Нижняя граница')}
                    value={formatMetrologyNumber(dbToPct.lowerPercent, 2)}
                    unit="%"
                  />
                  <HeroKpiCard
                    label={tr('Середній допуск', 'Средний допуск')}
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
                    label={tr('Верхня межа (+ΔдБ)', 'Верхняя граница (+ΔдБ)')}
                    value={`+${formatMetrologyNumber(dbToPct.upperPercent, 3)}`}
                    unit="%"
                    subtext={tr(
                      `Множник ×${formatMetrologyNumber(dbToPct.upperRatio, 4)}`,
                      `Множитель ×${formatMetrologyNumber(dbToPct.upperRatio, 4)}`
                    )}
                    helpKey="error_db_pct"
                  />
                  <CopyableMetric
                    label={tr('Нижня межа (−ΔдБ)', 'Нижняя граница (−ΔдБ)')}
                    value={formatMetrologyNumber(dbToPct.lowerPercent, 3)}
                    unit="%"
                    subtext={tr(
                      `Множник ×${formatMetrologyNumber(dbToPct.lowerRatio, 4)}`,
                      `Множитель ×${formatMetrologyNumber(dbToPct.lowerRatio, 4)}`
                    )}
                    helpKey="error_db_pct"
                  />
                </div>
              </>
            ) : errorDirection === 'pct_to_db' && pctToDb ? (
              <>
                <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <HeroKpiCard
                    label={tr('Відхилення (+%)', 'Отклонение (+%)')}
                    value={formatSignedDb(pctToDb.plusDb, 3)}
                    unit="дБ"
                    accent
                  />
                  <HeroKpiCard
                    label={tr('Відхилення (−%)', 'Отклонение (−%)')}
                    value={
                      pctToDb.minusDb !== null ? formatSignedDb(pctToDb.minusDb, 3) : '—'
                    }
                    unit={pctToDb.minusDb !== null ? 'дБ' : ''}
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label={tr('Додатне відхилення (+%)', 'Положительное отклонение (+%)')}
                    value={formatSignedDb(pctToDb.plusDb, 3)}
                    unit="дБ"
                    helpKey="error_db_pct"
                  />
                  <CopyableMetric
                    label={tr('Відʼємне відхилення (−%)', 'Отрицательное отклонение (−%)')}
                    value={
                      pctToDb.minusDb !== null
                        ? formatSignedDb(pctToDb.minusDb, 3)
                        : tr('Не визначено (≥100%)', 'Не определено (≥100%)')
                    }
                    unit={pctToDb.minusDb !== null ? 'дБ' : ''}
                    helpKey="error_db_pct"
                  />
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Введіть невідʼємне числове значення похибки.',
                  'Введите неотрицательное числовое значение погрешности.'
                )}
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
              label={tr('Сумування невизначеностей (RSS)', 'Суммирование неопределённостей (RSS)')}
              helpKey="rss_budget"
              labelClassName="text-base font-semibold text-slate-900 dark:text-slate-50"
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Коефіцієнт охоплення (довірча ймовірність)', 'Коэффициент охвата (доверительная вероятность)')}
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
                label={tr('Прилад u_1', 'Прибор u_1')}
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
                label={tr('Еталон u_2', 'Эталон u_2')}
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
                label={tr('Неузгодженість u_3', 'Рассогласование u_3')}
                unitLabel="%"
                value={uMismatch}
                onChange={setUMismatch}
                step={0.1}
                min={0}
                size="sm"
                helpKey="u_mismatch"
              />
            </div>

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
                    <MathText
                      text={tr(
                        'Як перевести паспортні дані в u_1, u_2, u_3?',
                        'Как перевести паспортные данные в u_1, u_2, u_3?'
                      )}
                    />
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
                      {tr('1. Межа з паспорта (±Δ) → ', '1. Предел из паспорта (±Δ) → ')}
                      <MathText text="u_1" />:
                    </strong>{' '}
                    {tr('поділіть на ', 'разделите на ')}
                    <strong className="font-mono">√3 ≈ 1,73</strong>.{' '}
                    {tr('Наприклад, ±2,6% → ', 'Например, ±2,6% → ')}
                    <span className="font-mono">1,50%</span>.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">
                      {tr('2. Свідоцтво калібрування (U) → ', '2. Свидетельство о калибровке (U) → ')}
                      <MathText text="u_2" />:
                    </strong>{' '}
                    {tr('поділіть на ', 'разделите на ')}
                    <span className="font-mono">k</span> ({tr('зазвичай ', 'обычно ')}
                    <strong className="font-mono">÷ 2</strong>).
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-100">
                      {tr('3. Неузгодженість ВЧ (M) → ', '3. Рассогласование ВЧ (M) → ')}
                      <MathText text="u_3" />:
                    </strong>{' '}
                    {tr('поділіть межу на ', 'разделите предел на ')}
                    <strong className="font-mono">√2 ≈ 1,41</strong>.
                  </p>
                  <p className="pt-1 text-slate-500 dark:text-slate-400">
                    {tr(
                      'Детальна памʼятка з прикладом — у вкладці «Довідник → Невизначеність».',
                      'Подробная памятка с примером — во вкладке «Справочник → Неопределённость».'
                    )}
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
                    label={tr(`Розширена U (k = ${rssResult.coverageFactor})`, `Расширенная U (k = ${rssResult.coverageFactor})`)}
                    value={`±${formatMetrologyNumber(rssResult.expandedPercent, 2)}`}
                    unit="%"
                    accent
                  />
                  <HeroKpiCard
                    label={tr('Сумарна u_c', 'Суммарная u_c')}
                    value={`±${formatMetrologyNumber(rssResult.combinedPercent, 2)}`}
                    unit="%"
                  />
                  <HeroKpiCard
                    label={tr('У дБ (потужність)', 'В дБ (мощность)')}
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
                    label={tr('Сумарна стандартна u_c', 'Суммарная стандартная u_c')}
                    value={`±${formatMetrologyNumber(rssResult.combinedPercent, 3)}`}
                    unit="%"
                    helpKey="u_combined"
                  />
                  <CopyableMetric
                    label={tr(
                      `Розширена невизначеність U (k = ${rssResult.coverageFactor})`,
                      `Расширенная неопределённость U (k = ${rssResult.coverageFactor})`
                    )}
                    value={`±${formatMetrologyNumber(rssResult.expandedPercent, 3)}`}
                    unit="%"
                    helpKey="u_expanded"
                    emphasized
                  />
                  <CopyableMetric
                    label={tr('Еквівалент U у децибелах (потужн. / напр.)', 'Эквивалент U в децибелах (мощн. / напр.)')}
                    value={`±${formatMetrologyNumber(rssResult.expandedDbPower, 3)} / ±${formatMetrologyNumber(rssResult.expandedDbVoltage, 3)}`}
                    unit="дБ"
                    helpKey="error_db_pct"
                  />
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Вкажіть невідʼємні складові невизначеності.',
                  'Укажите неотрицательные составляющие неопределённости.'
                )}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
