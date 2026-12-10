import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  PulseSignalType,
  calculatePulseMetrics,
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
import { PulsePowerGapDiagram } from './MetrologyDiagrams';

interface PulseConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

type VoltUnit = 'v' | 'mv' | 'kv';
type TimeUnit = 'ns' | 'us' | 'ms';

const VOLT_TO_V: Record<VoltUnit, number> = { v: 1, mv: 1e-3, kv: 1e3 };
const TIME_TO_US: Record<TimeUnit, number> = { ns: 1e-3, us: 1, ms: 1e3 };

export const PulseConverter: React.FC<PulseConverterProps> = ({ onSaveEntry }) => {
  const { tr } = useLang();
  const [signalType, setSignalType] = useState<PulseSignalType>('video');
  const [voltStr, setVoltStr] = useState<string>('10');
  const [voltUnit, setVoltUnit] = useState<VoltUnit>('v');

  const [widthStr, setWidthStr] = useState<string>('1');
  const [widthUnit, setWidthUnit] = useState<TimeUnit>('us');

  const [periodStr, setPeriodStr] = useState<string>('10');
  const [periodUnit, setPeriodUnit] = useState<TimeUnit>('us');

  const [impedanceStr, setImpedanceStr] = useState<string>('50');
  const [riseTimeStr, setRiseTimeStr] = useState<string>('3.5');
  const [scopeRiseStr, setScopeRiseStr] = useState<string>('1.0');
  const [showRiseSettings, setShowRiseSettings] = useState(false);
  const [showPulseDetails, setShowPulseDetails] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const pulseResult = useMemo(() => {
    const peakV = parseLocaleNumber(voltStr) * VOLT_TO_V[voltUnit];
    const widthUs = parseLocaleNumber(widthStr) * TIME_TO_US[widthUnit];
    const periodUs = parseLocaleNumber(periodStr) * TIME_TO_US[periodUnit];
    const z0 = parseLocaleNumber(impedanceStr);
    const riseNs = parseLocaleNumber(riseTimeStr);
    const scopeNs = parseLocaleNumber(scopeRiseStr) || 0;

    return calculatePulseMetrics({
      peakVoltageV: peakV,
      pulseWidthUs: widthUs,
      periodUs,
      impedanceOhm: z0,
      riseTimeNs: riseNs,
      scopeRiseTimeNs: scopeNs,
      signalType,
    });
  }, [
    voltStr,
    voltUnit,
    widthStr,
    widthUnit,
    periodStr,
    periodUnit,
    impedanceStr,
    riseTimeStr,
    scopeRiseStr,
    signalType,
  ]);

  const handleSave = () => {
    if (!pulseResult) return;
    const pPeak = formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт');
    const pAvg = formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт');
    onSaveEntry({
      category: 'pulse',
      title:
        signalType === 'video'
          ? tr('Параметри відеоімпульсу', 'Параметры видеоимпульса')
          : tr('Параметри радіоімпульсу', 'Параметры радиоимпульса'),
      inputSummary: `${voltStr} ${voltUnit === 'v' ? 'В' : voltUnit === 'mv' ? 'мВ' : 'кВ'} · τ = ${widthStr} ${widthUnit === 'us' ? 'мкс' : widthUnit === 'ns' ? 'нс' : 'мс'} · T = ${periodStr} ${periodUnit === 'us' ? 'мкс' : periodUnit === 'ns' ? 'нс' : 'мс'}`,
      resultSummary: tr(
        `D = ${formatMetrologyNumber(pulseResult.dutyCyclePct, 2)}% (Q = ${formatMetrologyNumber(pulseResult.dutyFactorQ, 2)}) · P_пік ${pPeak.formatted} ${pPeak.unit} · P_сер ${pAvg.formatted} ${pAvg.unit}`,
        `D = ${formatMetrologyNumber(pulseResult.dutyCyclePct, 2)}% (Q = ${formatMetrologyNumber(pulseResult.dutyFactorQ, 2)}) · P_пик ${pPeak.formatted} ${pPeak.unit} · P_ср ${pAvg.formatted} ${pAvg.unit}`
      ),
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const oscPaths = useMemo(() => {
    const duty = pulseResult ? Math.max(0.05, Math.min(0.92, pulseResult.dutyCycleRatio)) : 0.15;
    const periodPx = 164;
    const pulsePx = periodPx * duty;
    const edgePx = Math.max(2.5, Math.min(12, pulsePx * 0.14));
    const yBase = 166;
    const yTop = 42;
    const yMid = (yBase + yTop) / 2;

    const buildPulsePeriod = (startX: number) => {
      const x1 = startX + 14;
      const x2 = x1 + edgePx;
      const x3 = x1 + pulsePx - edgePx;
      const x4 = x1 + pulsePx;
      return `L ${x1} ${yBase} L ${x2} ${yTop} L ${x3} ${yTop} L ${x4} ${yBase}`;
    };

    const envelopePath = `M 42 ${yBase} ${buildPulsePeriod(42)} ${buildPulsePeriod(42 + periodPx)} L 390 ${yBase}`;

    const rfPaths: string[] = [];
    if (signalType === 'rf') {
      [42, 42 + periodPx].forEach((startX) => {
        const xStart = startX + 14;
        const xEnd = xStart + pulsePx;
        const pts: string[] = [];
        const steps = Math.max(48, Math.round(pulsePx * 2));
        const cycles = Math.max(5, Math.round(pulsePx / 7));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = xStart + t * (xEnd - xStart);
          const env = t < 0.08 ? t / 0.08 : t > 0.92 ? (1 - t) / 0.08 : 1;
          const y = yMid - Math.sin(t * cycles * Math.PI * 2) * ((yBase - yTop) / 2) * env;
          pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
        }
        rfPaths.push(pts.join(' '));
      });
    }

    const rmsFrac = pulseResult
      ? signalType === 'video'
        ? Math.sqrt(pulseResult.dutyCycleRatio)
        : Math.sqrt(pulseResult.dutyCycleRatio / 2)
      : 0.3;
    const avgFrac = pulseResult ? pulseResult.dutyCycleRatio : 0.1;

    return {
      envelopePath,
      rfPaths,
      yBase,
      yTop,
      yMid,
      yRms: yBase - rmsFrac * (yBase - yTop),
      yAvg: yBase - avgFrac * (yBase - yTop),
      xTauStart: 56,
      xTauEnd: 56 + pulsePx,
      xPeriodEnd: 56 + periodPx,
    };
  }, [pulseResult, signalType]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {tr(
            'Шпаруватість · Пікова та середня потужність · Енергія · Фронт імпульсу',
            'Скважность · Пиковая и средняя мощность · Энергия · Фронт импульса'
          )}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
          {tr('Імпульсні сигнали та ВЧ-потужність', 'Импульсные сигналы и ВЧ-мощность')}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <ParamHelp
              label={tr('Тип імпульсного сигналу', 'Тип импульсного сигнала')}
              helpKey="pulse_type"
              compact
              labelClassName="text-xs font-medium text-slate-500 dark:text-slate-400"
            />
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setSignalType('video')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  signalType === 'video'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Відеоімпульс (DC)', 'Видеоимпульс (DC)')}
              </button>
              <button
                type="button"
                onClick={() => setSignalType('rf')}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  signalType === 'rf'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Радіоімпульс (ВЧ)', 'Радиоимпульс (ВЧ)')}
              </button>
            </div>
          </div>

          <MetrologyNumberField
            id="pulse-amp"
            label={tr('Амплітуда U_пік', 'Амплитуда U_пик')}
            value={voltStr}
            onChange={setVoltStr}
            step={1}
            min={0.001}
            size="lg"
            helpKey="pulse_amp"
            slider={{ min: 0.5, max: 100, step: 0.5, minLabel: '0,5', maxLabel: '100' }}
            suffixSlot={
              <select
                aria-label={tr('Одиниця амплітуди напруги', 'Единица амплитуды напряжения')}
                value={voltUnit}
                onChange={(e) => setVoltUnit(e.target.value as VoltUnit)}
                className="px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
              >
                <option value="mv">мВ</option>
                <option value="v">В</option>
                <option value="kv">кВ</option>
              </select>
            }
          />

          <div className="space-y-4">
            <MetrologyNumberField
              id="pulse-width"
              label={tr('Тривалість τ', 'Длительность τ')}
              value={widthStr}
              onChange={setWidthStr}
              step={0.5}
              min={0.001}
              size="sm"
              helpKey="pulse_width"
              suffixSlot={
                <select
                  aria-label={tr('Одиниця тривалості імпульсу', 'Единица длительности импульса')}
                  value={widthUnit}
                  onChange={(e) => setWidthUnit(e.target.value as TimeUnit)}
                  className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                >
                  <option value="ns">нс</option>
                  <option value="us">мкс</option>
                  <option value="ms">мс</option>
                </select>
              }
            />

            <MetrologyNumberField
              id="pulse-period"
              label={tr('Період T', 'Период T')}
              value={periodStr}
              onChange={setPeriodStr}
              step={1}
              min={0.001}
              size="sm"
              helpKey="pulse_period"
              suffixSlot={
                <select
                  aria-label={tr('Одиниця періоду повторення', 'Единица периода повторения')}
                  value={periodUnit}
                  onChange={(e) => setPeriodUnit(e.target.value as TimeUnit)}
                  className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                >
                  <option value="ns">нс</option>
                  <option value="us">мкс</option>
                  <option value="ms">мс</option>
                </select>
              }
            />
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <ParamHelp
              htmlFor="pulse-z0"
              label={tr('Навантаження Z_0 (Ом)', 'Нагрузка Z_0 (Ом)')}
              helpKey="impedance_z0"
              compact
              labelClassName="text-xs font-medium text-slate-600 dark:text-slate-400"
            />
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                {['50', '75', '1000000'].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setImpedanceStr(z)}
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                      impedanceStr === z
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {z === '1000000' ? '1 МОм' : `${z} Ом`}
                  </button>
                ))}
              </div>
              <input
                id="pulse-z0"
                type="text"
                inputMode="decimal"
                value={impedanceStr}
                onChange={(e) => setImpedanceStr(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full min-w-0 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              aria-expanded={showRiseSettings}
              onClick={() => setShowRiseSettings((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
            >
              <span>
                {tr(
                  'Додатково: фронт і смуга осцилографа',
                  'Дополнительно: фронт и полоса осциллографа'
                )}
              </span>
              {showRiseSettings ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showRiseSettings && (
              <div className="pt-3 space-y-4">
                <MetrologyNumberField
                  id="pulse-tr"
                  label="Фронт t_r (10–90%)"
                  unitLabel="нс"
                  value={riseTimeStr}
                  onChange={setRiseTimeStr}
                  step={0.5}
                  min={0.01}
                  size="sm"
                  helpKey="rise_time_bw"
                />
                <MetrologyNumberField
                  id="scope-tr"
                  label={tr('Фронт осцилографа t_осц', 'Фронт осциллографа t_осц')}
                  unitLabel="нс"
                  value={scopeRiseStr}
                  onChange={setScopeRiseStr}
                  step={0.1}
                  min={0}
                  size="sm"
                  helpKey="scope_rise_time"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!pulseResult}
            onClick={handleSave}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 disabled:opacity-40 transition-colors cursor-pointer"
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
          {!pulseResult ? (
            <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              {tr(
                'Перевірте вхідні параметри: тривалість імпульсу τ не може перевищувати період повторення T, а амплітуда, опір і тривалість фронту мають бути більшими за нуль.',
                'Проверьте входные параметры: длительность импульса τ не может превышать период повторения T, а амплитуда, сопротивление и длительность фронта должны быть больше нуля.'
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {tr('Заповнення D', 'Заполнение D')}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                      {formatMetrologyNumber(pulseResult.dutyCyclePct, 2)}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">%</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {tr('Шпаруватість Q', 'Скважность Q')}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                      {formatMetrologyNumber(pulseResult.dutyFactorQ, 2)}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      ({formatSignedDb(pulseResult.dutyCycleDb, 2)} дБ)
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {tr('Пікова потужність', 'Пиковая мощность')}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                      <MathText text={formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт').formatted} />
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт').unit}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {tr('Середня потужність', 'Средняя мощность')}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                      <MathText text={formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт').formatted} />
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт').unit}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {tr('Осцилограма', 'Осциллограмма')} (
                    {signalType === 'video'
                      ? tr('відеоімпульс', 'видеоимпульс')
                      : tr('радіоімпульс із ВЧ-заповненням', 'радиоимпульс с ВЧ-заполнением')}
                    )
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <MathText
                      text={tr(
                        'U_пік · СКЗ (пунктир) · Сер. (крапковий)',
                        'U_пик · СКЗ (пунктир) · Ср. (точечный)'
                      )}
                    />
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <svg
                    viewBox="0 0 440 214"
                    className="w-full h-52 sm:h-56 block cursor-crosshair"
                    role="img"
                    aria-label={tr('Схема часової діаграми імпульсного сигналу', 'Схема временной диаграммы импульсного сигнала')}
                  >
                    {[42, 73, 104, 135, 166].map((y) => (
                      <line key={y} x1="42" y1={y} x2="390" y2={y} className="stroke-slate-200 dark:stroke-slate-800/90" strokeWidth="1" />
                    ))}
                    {[42, 111.6, 181.2, 250.8, 320.4, 390].map((x) => (
                      <line key={x} x1={x} y1="30" x2={x} y2="174" className="stroke-slate-200 dark:stroke-slate-800/90" strokeWidth="1" />
                    ))}

                    <line x1="42" y1={oscPaths.yRms} x2="390" y2={oscPaths.yRms} className="stroke-amber-600 dark:stroke-amber-400" strokeWidth="1.8" strokeDasharray="6 4" />
                    <text x="396" y={oscPaths.yRms + 4} className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold">
                      СКЗ
                    </text>

                    {signalType === 'video' && (
                      <>
                        <line x1="42" y1={oscPaths.yAvg} x2="390" y2={oscPaths.yAvg} className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="1.8" strokeDasharray="2 3" />
                        <text
                          x="396"
                          y={Math.min(170, Math.max(oscPaths.yRms + 18, oscPaths.yAvg + 4))}
                          className="fill-emerald-700 dark:fill-emerald-400 text-[12px] font-mono font-semibold"
                        >
                          {tr('Сер.', 'Ср.')}
                        </text>
                      </>
                    )}

                    {signalType === 'rf' &&
                      oscPaths.rfPaths.map((d, idx) => (
                        <path key={idx} d={d} fill="none" className="stroke-blue-600/90 dark:stroke-sky-400/90" strokeWidth="1.8" />
                      ))}

                    <path
                      d={oscPaths.envelopePath}
                      fill="none"
                      className={
                        signalType === 'video'
                          ? 'stroke-blue-700 dark:stroke-sky-400'
                          : 'stroke-blue-700/55 dark:stroke-sky-400/55'
                      }
                      strokeWidth={signalType === 'video' ? '3' : '1.6'}
                      strokeDasharray={signalType === 'rf' ? '4 2' : undefined}
                    />

                    <line x1={oscPaths.xTauStart} y1="26" x2={oscPaths.xTauEnd} y2="26" className="stroke-slate-600 dark:stroke-slate-300" strokeWidth="1.4" />
                    <text x={(oscPaths.xTauStart + oscPaths.xTauEnd) / 2} y="18" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[13px] font-mono font-semibold">
                      τ
                    </text>

                    <line x1={oscPaths.xTauStart} y1="186" x2={oscPaths.xPeriodEnd} y2="186" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.4" />
                    <text x={(oscPaths.xTauStart + oscPaths.xPeriodEnd) / 2} y="204" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[12.5px] font-mono">
                      T ({formatMetricWithPrefix(pulseResult.prfHz, 'Гц').formatted}{' '}
                      {formatMetricWithPrefix(pulseResult.prfHz, 'Гц').unit})
                    </text>

                    <text x="38" y="46" textAnchor="end" className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono font-semibold">
                      U<tspan dy="3" fontSize="8.5">{tr('пік', 'пик')}</tspan>
                    </text>
                    <text x="35" y="170" textAnchor="end" className="fill-slate-600 dark:fill-slate-300 text-[12.5px] font-mono">
                      0
                    </text>
                  </svg>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label={tr('Частота повторення (PRF)', 'Частота следования (PRF)')}
                    value={formatMetricWithPrefix(pulseResult.prfHz, 'Гц').formatted}
                    unit={formatMetricWithPrefix(pulseResult.prfHz, 'Гц').unit}
                    helpKey="pulse_period"
                  />
                  <CopyableMetric
                    label={tr('Напруга СКЗ (RMS)', 'Напряжение СКЗ (RMS)')}
                    value={formatMetricWithPrefix(pulseResult.rmsVoltageV, 'В').formatted}
                    unit={formatMetricWithPrefix(pulseResult.rmsVoltageV, 'В').unit}
                    helpKey="v_rms"
                  />
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label={tr('Енергія імпульсу', 'Энергия импульса')}
                    value={formatMetricWithPrefix(pulseResult.pulseEnergyJ, 'Дж').formatted}
                    unit={formatMetricWithPrefix(pulseResult.pulseEnergyJ, 'Дж').unit}
                    helpKey="pulse_energy"
                  />
                  <CopyableMetric
                    label={tr('Смуга фронту (−3 дБ)', 'Полоса фронта (−3 дБ)')}
                    value={formatMetricWithPrefix(pulseResult.signalBandwidthMhz * 1e6, 'Гц').formatted}
                    unit={formatMetricWithPrefix(pulseResult.signalBandwidthMhz * 1e6, 'Гц').unit}
                    helpKey="rise_time_bw"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  aria-expanded={showPulseDetails}
                  onClick={() => setShowPulseDetails((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span>{tr('Детальні параметри та шкала потужностей', 'Подробные параметры и шкала мощностей')}</span>
                  {showPulseDetails ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {showPulseDetails && (
                  <div className="mt-4 space-y-5">
                    <PulsePowerGapDiagram
                      peakPowerDbm={pulseResult.peakPowerDbm}
                      avgPowerDbm={pulseResult.avgPowerDbm}
                      dutyCyclePct={pulseResult.dutyCyclePct}
                      dutyCycleDb={pulseResult.dutyCycleDb}
                      peakPowerW={pulseResult.peakPowerW}
                      avgPowerW={pulseResult.avgPowerW}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={
                            signalType === 'video'
                              ? tr('Середня напруга (DC)', 'Среднее напряжение (DC)')
                              : tr('Середня обвідна', 'Средняя огибающая')
                          }
                          value={formatMetricWithPrefix(pulseResult.avgVoltageV, 'В').formatted}
                          unit={formatMetricWithPrefix(pulseResult.avgVoltageV, 'В').unit}
                          helpKey="pulse_avg_voltage"
                        />
                        <CopyableMetric
                          label={tr('Пікова потужність (дБм)', 'Пиковая мощность (дБм)')}
                          value={formatSignedDb(pulseResult.peakPowerDbm, 2)}
                          unit="дБм"
                          helpKey="dbm"
                        />
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={tr('Середня потужність (дБм)', 'Средняя мощность (дБм)')}
                          value={formatSignedDb(pulseResult.avgPowerDbm, 2)}
                          unit="дБм"
                          subtext={`Поправка 10·lg(D) = ${formatSignedDb(pulseResult.dutyCycleDb, 2)} дБ`}
                          helpKey="duty_cycle"
                        />
                        <CopyableMetric
                          label={tr('Істинний фронт сигналу', 'Истинный фронт сигнала')}
                          value={
                            pulseResult.correctedRiseTimeNs !== null
                              ? formatMetrologyNumber(pulseResult.correctedRiseTimeNs, 3)
                              : '—'
                          }
                          unit={pulseResult.correctedRiseTimeNs !== null ? 'нс' : ''}
                          subtext={
                            pulseResult.correctedRiseTimeNs === null
                              ? tr('Вкажіть t_осц < t_r для корекції', 'Укажите t_осц < t_r для коррекции')
                              : tr('√(t_{вим}^2 − t_{осц}^2)', '√(t_{изм}^2 − t_{осц}^2)')
                          }
                          helpKey="scope_rise_time"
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
    </div>
  );
};
