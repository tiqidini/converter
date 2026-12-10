import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, Minus, Plus, RotateCcw } from 'lucide-react';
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
import { JournalEntry } from '../types/history';
import { CopyableMetric } from './CopyableMetric';

interface PowerConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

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
  { value: 'v_pp', label: 'В (Размах Vpp)', group: 'voltage' },
  { value: 'dbuv', label: 'дБмкВ (dBµV)', group: 'voltage' },
  { value: 'dbv', label: 'дБВ (dBV)', group: 'voltage' },
  { value: 'ma_rms', label: 'мА (Ток СКЗ)', group: 'voltage' },
];

const QUICK_PRESETS: Array<{ label: string; value: string; unit: PowerUnit; z: number }> = [
  { label: '0 дБм (1 мВт)', value: '0', unit: 'dbm', z: 50 },
  { label: '+30 дБм (1 Вт)', value: '30', unit: 'dbm', z: 50 },
  { label: '−30 дБм (1 мкВт)', value: '-30', unit: 'dbm', z: 50 },
  { label: '107 дБмкВ', value: '107', unit: 'dbuv', z: 50 },
];

const IMPEDANCE_PRESETS = [50, 75, 600];

export const PowerConverter: React.FC<PowerConverterProps> = ({ onSaveEntry }) => {
  const [inputStr, setInputStr] = useState<string>('0');
  const [unit, setUnit] = useState<PowerUnit>('dbm');
  const [impedanceStr, setImpedanceStr] = useState<string>('50');
  const [note, setNote] = useState<string>('');
  const [justSaved, setJustSaved] = useState(false);

  // Error converter state
  const [errorMode, setErrorMode] = useState<ErrorQuantityMode>('power');
  const [errorDirection, setErrorDirection] = useState<'db_to_pct' | 'pct_to_db'>('db_to_pct');
  const [errorInputStr, setErrorInputStr] = useState<string>('0.5');

  // Uncertainty RSS budget state
  const [uInstrument, setUInstrument] = useState<string>('1.5');
  const [uStandard, setUStandard] = useState<string>('0.8');
  const [uMismatch, setUMismatch] = useState<string>('1.2');
  const [coverageK, setCoverageK] = useState<number>(2);

  const numericValue = parseFloat(inputStr.replace(',', '.'));
  const impedanceOhm = parseFloat(impedanceStr.replace(',', '.'));

  const result = useMemo(
    () => convertAllPowerUnits(numericValue, unit, impedanceOhm),
    [numericValue, unit, impedanceOhm]
  );

  const errorNumeric = parseFloat(errorInputStr.replace(',', '.'));
  const dbToPct = useMemo(
    () => (errorDirection === 'db_to_pct' ? convertDbToPercentError(errorNumeric, errorMode) : null),
    [errorDirection, errorNumeric, errorMode]
  );
  const pctToDb = useMemo(
    () => (errorDirection === 'pct_to_db' ? convertPercentToDbError(errorNumeric, errorMode) : null),
    [errorDirection, errorNumeric, errorMode]
  );

  const rssResult = useMemo(() => {
    const vals = [uInstrument, uStandard, uMismatch].map((s) =>
      parseFloat(s.replace(',', '.'))
    );
    return calculateRssUncertainty(vals, coverageK);
  }, [uInstrument, uStandard, uMismatch, coverageK]);

  const adjustValue = (delta: number) => {
    const base = Number.isFinite(numericValue) ? numericValue : 0;
    const next = Number((base + delta).toFixed(4));
    setInputStr(String(next));
  };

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
      note: note.trim() || undefined,
    });
    setJustSaved(true);
    setNote('');
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  // Scale marker position for -120 dBm .. +60 dBm
  const clampedDbm = result ? Math.max(-120, Math.min(60, result.dbm)) : 0;
  const markerPct = ((clampedDbm + 120) / 180) * 100;
  const autoWatts = result ? formatMetricWithPrefix(result.watts, 'Вт') : null;
  const autoVolts = result ? formatMetricWithPrefix(result.v_rms, 'В') : null;

  return (
    <div className="space-y-10">
      {/* Main Power & RF Level Split Workbench */}
      <section aria-labelledby="power-section-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Мощность · Напряжение СКЗ · Ток · Волновое сопротивление
            </p>
            <h1
              id="power-section-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1"
            >
              Конвертер мощности и уровней ВЧ-сигнала
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setInputStr(preset.value);
                  setUnit(preset.unit);
                  setImpedanceStr(String(preset.z));
                }}
                className="px-3 py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Control Column */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            <div>
              <label
                htmlFor="power-input-value"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                Измеренное значение
              </label>
              <div className="flex items-stretch gap-2">
                <input
                  id="power-input-value"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={inputStr}
                  onChange={(e) => setInputStr(e.target.value)}
                  placeholder="Введите число"
                  className="w-full px-4 py-3 text-xl font-mono tabular-nums font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400 focus:ring-2 focus:ring-blue-600/20 dark:focus:ring-sky-400/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setInputStr('0')}
                  aria-label="Сбросить значение к нулю"
                  className="px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Fine & Coarse Stepper Row */}
              <div className="grid grid-cols-4 gap-2 mt-3">
                {[
                  { delta: -10, label: '−10' },
                  { delta: -1, label: '−1' },
                  { delta: 1, label: '+1' },
                  { delta: 10, label: '+10' },
                ].map((step) => (
                  <button
                    key={step.label}
                    type="button"
                    onClick={() => adjustValue(step.delta)}
                    aria-label={`Изменить значение на ${step.label}`}
                    className="py-2 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 transition-colors cursor-pointer"
                  >
                    {step.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="power-input-unit"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                Исходная единица измерения
              </label>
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
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="impedance-input"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Сопротивление тракта Z₀
                </label>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Ом</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {IMPEDANCE_PRESETS.map((z) => {
                    const active = impedanceOhm === z;
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setImpedanceStr(String(z))}
                        className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  type="number"
                  min="1"
                  step="any"
                  value={impedanceStr}
                  onChange={(e) => setImpedanceStr(e.target.value)}
                  aria-label="Произвольное сопротивление тракта в Омах"
                  className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <label
                htmlFor="power-journal-note"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Комментарий для протокола (необязательно)
              </label>
              <input
                id="power-journal-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Например: Поверка Г4-158, 1 ГГц"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
              />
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
          </div>

          {/* Right Main Stage */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {!result ? (
              <div
                role="alert"
                className="py-16 text-center text-sm text-slate-600 dark:text-slate-400"
              >
                Введите корректное значение. Для линейных единиц мощности, напряжения и тока
                значение должно быть строго больше нуля; сопротивление тракта Z₀ должно быть
                положительным.
              </div>
            ) : (
              <>
                {/* Primary Calibrated KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Уровень мощности
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                        {formatSignedDb(result.dbm)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        дБм
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Активная мощность
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {autoWatts?.formatted}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {autoWatts?.unit}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Напряжение СКЗ ({impedanceOhm} Ом)
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {autoVolts?.formatted}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {autoVolts?.unit}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Уровень напряжения
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(result.dbuv, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        дБмкВ
                      </span>
                    </div>
                  </div>
                </div>

                {/* Logarithmic RF Spectrum Scale SVG */}
                <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span>Логарифмическая шкала уровней ВЧ</span>
                    <span className="font-mono tabular-nums">
                      Диапазон −120 … +60 дБм
                    </span>
                  </div>
                  <div className="relative pt-1">
                    <svg
                      viewBox="0 0 800 52"
                      preserveAspectRatio="xMidYMid meet"
                      className="w-full h-auto block"
                      role="img"
                      aria-label={`Шкала мощности: текущее значение ${formatSignedDb(result.dbm)} дБм`}
                    >
                      {/* Scale track */}
                      <rect
                        x="12"
                        y="16"
                        width="776"
                        height="6"
                        rx="3"
                        className="fill-slate-100 dark:fill-slate-800"
                      />
                      {/* Filled bar up to current dBm */}
                      <rect
                        x="12"
                        y="16"
                        width={Math.max(4, (markerPct / 100) * 776)}
                        height="6"
                        rx="3"
                        className="fill-blue-600/80 dark:fill-sky-400/80"
                      />
                      {/* Ticks every 30 dB */}
                      {[-120, -90, -60, -30, 0, 30, 60].map((tick) => {
                        const x = 12 + ((tick + 120) / 180) * 776;
                        return (
                          <g key={tick}>
                            <line
                              x1={x}
                              y1="12"
                              x2={x}
                              y2="26"
                              className="stroke-slate-300 dark:stroke-slate-600"
                              strokeWidth="1"
                            />
                            <text
                              x={x}
                              y="44"
                              textAnchor={tick === -120 ? 'start' : tick === 60 ? 'end' : 'middle'}
                              className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                            >
                              {tick > 0 ? `+${tick}` : tick} дБм
                            </text>
                          </g>
                        );
                      })}
                      {/* Active pointer */}
                      <circle
                        cx={12 + (markerPct / 100) * 776}
                        cy="19"
                        r="6"
                        className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
                        strokeWidth="2.5"
                      />
                    </svg>
                  </div>
                </div>

                {/* Two-column detailed conversion tables */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  <div>
                    <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 px-4">
                      Единицы мощности · нажмите строку для копирования
                    </h2>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label="Децибел-милливатт"
                        value={formatSignedDb(result.dbm, 3)}
                        unit="дБм"
                      />
                      <CopyableMetric
                        label="Децибел-ватт"
                        value={formatSignedDb(result.dbw, 3)}
                        unit="дБВт"
                      />
                      <CopyableMetric
                        label="Киловатты"
                        value={formatMetrologyNumber(result.kw, 6)}
                        unit="кВт"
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
                  </div>

                  <div>
                    <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 px-4">
                      Напряжение и ток на нагрузке {impedanceOhm} Ом
                    </h2>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <CopyableMetric
                        label="Напряжение СКЗ (RMS)"
                        value={formatMetrologyNumber(result.v_rms, 5)}
                        unit="В"
                      />
                      <CopyableMetric
                        label="Напряжение СКЗ (мВ)"
                        value={formatMetrologyNumber(result.mv_rms, 3)}
                        unit="мВ"
                      />
                      <CopyableMetric
                        label="Амплитудное (Vpeak)"
                        value={formatMetrologyNumber(result.v_peak, 5)}
                        unit="В"
                      />
                      <CopyableMetric
                        label="Размах (Vpp)"
                        value={formatMetrologyNumber(result.v_pp, 5)}
                        unit="В"
                      />
                      <CopyableMetric
                        label="Уровень дБмкВ"
                        value={formatMetrologyNumber(result.dbuv, 2)}
                        unit="дБмкВ"
                      />
                      <CopyableMetric
                        label="Уровень дБВ"
                        value={formatSignedDb(result.dbv, 2)}
                        unit="дБВ"
                      />
                      <CopyableMetric
                        label="Ток СКЗ"
                        value={formatMetrologyNumber(result.ma_rms, 4)}
                        unit="мА"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Metrology Tools: dB <-> % Error & GUM RSS Uncertainty Budget */}
      <section
        aria-labelledby="uncertainty-section-heading"
        className="pt-8 border-t border-slate-200 dark:border-slate-800"
      >
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Асимметрия допусков · ГОСТ Р 8.736 / JCGM 100 (GUM)
          </p>
          <h2
            id="uncertainty-section-heading"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1"
          >
            Погрешность (дБ ↔ %) и бюджет неопределённости
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bidirectional dB <-> % Converter */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Перевод погрешности дБ ↔ %
              </h3>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setErrorMode('power')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    errorMode === 'voltage'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Напряжение (20·lg)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setErrorDirection('db_to_pct')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    errorDirection === 'pct_to_db'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  % → дБ
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                <button
                  type="button"
                  aria-label="Уменьшить погрешность на 0.1"
                  onClick={() => {
                    const v = Number.isFinite(errorNumeric) ? errorNumeric : 0;
                    setErrorInputStr(String(Math.max(0, Number((v - 0.1).toFixed(2)))));
                  }}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <input
                  id="error-input-value"
                  type="number"
                  step="any"
                  min="0"
                  value={errorInputStr}
                  onChange={(e) => setErrorInputStr(e.target.value)}
                  aria-label={errorDirection === 'db_to_pct' ? 'Погрешность в дБ' : 'Погрешность в процентах'}
                  className="w-full px-3 py-2 text-base font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
                <button
                  type="button"
                  aria-label="Увеличить погрешность на 0.1"
                  onClick={() => {
                    const v = Number.isFinite(errorNumeric) ? errorNumeric : 0;
                    setErrorInputStr(String(Number((v + 0.1).toFixed(2))));
                  }}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
              {errorDirection === 'db_to_pct' && dbToPct ? (
                <>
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
                  <CopyableMetric
                    label="Усреднённый симметричный допуск"
                    value={`±${formatMetrologyNumber(dbToPct.symmetricApproxPercent, 3)}`}
                    unit="%"
                  />
                </>
              ) : errorDirection === 'pct_to_db' && pctToDb ? (
                <>
                  <CopyableMetric
                    label="Положительное отклонение (+%)"
                    value={formatSignedDb(pctToDb.plusDb, 3)}
                    unit="дБ"
                  />
                  <CopyableMetric
                    label="Отрицательное отклонение (−%)"
                    value={
                      pctToDb.minusDb !== null ? formatSignedDb(pctToDb.minusDb, 3) : 'Не определено (≥100%)'
                    }
                    unit={pctToDb.minusDb !== null ? 'дБ' : ''}
                  />
                </>
              ) : (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                  Введите неотрицательное числовое значение погрешности.
                </p>
              )}
            </div>
          </div>

          {/* RSS Uncertainty Budget */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Суммирование неопределённостей (RSS)
              </h3>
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
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="u-instrument"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Прибор u₁ (%)
                </label>
                <input
                  id="u-instrument"
                  type="number"
                  step="any"
                  min="0"
                  value={uInstrument}
                  onChange={(e) => setUInstrument(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="u-standard"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Эталон u₂ (%)
                </label>
                <input
                  id="u-standard"
                  type="number"
                  step="any"
                  min="0"
                  value={uStandard}
                  onChange={(e) => setUStandard(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="u-mismatch"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Рассоглас. u₃ (%)
                </label>
                <input
                  id="u-mismatch"
                  type="number"
                  step="any"
                  min="0"
                  value={uMismatch}
                  onChange={(e) => setUMismatch(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
              {rssResult ? (
                <>
                  <CopyableMetric
                    label="Суммарная стандартная u_c"
                    value={`±${formatMetrologyNumber(rssResult.combinedPercent, 3)}`}
                    unit="%"
                  />
                  <CopyableMetric
                    label={`Расширенная неопределённость U (k = ${rssResult.coverageFactor})`}
                    value={`±${formatMetrologyNumber(rssResult.expandedPercent, 3)}`}
                    unit="%"
                    emphasized
                  />
                  <CopyableMetric
                    label="Эквивалент U в децибелах (мощность / напр.)"
                    value={`±${formatMetrologyNumber(rssResult.expandedDbPower, 3)} / ±${formatMetrologyNumber(rssResult.expandedDbVoltage, 3)}`}
                    unit="дБ"
                  />
                </>
              ) : (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                  Укажите неотрицательные составляющие неопределённости.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
