import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import {
  PulseSignalType,
  calculatePulseMetrics,
  formatMetrologyNumber,
  formatSignedDb,
  formatMetricWithPrefix,
} from '../utils/metrology';
import { JournalEntry } from '../types/history';
import { CopyableMetric } from './CopyableMetric';
import { PulsePowerGapDiagram } from './MetrologyDiagrams';

interface PulseConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

type VoltUnit = 'v' | 'mv' | 'kv';
type TimeUnit = 'ns' | 'us' | 'ms';

const VOLT_TO_V: Record<VoltUnit, number> = { v: 1, mv: 1e-3, kv: 1e3 };
const TIME_TO_US: Record<TimeUnit, number> = { ns: 1e-3, us: 1, ms: 1e3 };

export const PulseConverter: React.FC<PulseConverterProps> = ({ onSaveEntry }) => {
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
  const [justSaved, setJustSaved] = useState(false);

  const pulseResult = useMemo(() => {
    const peakV = parseFloat(voltStr.replace(',', '.')) * VOLT_TO_V[voltUnit];
    const widthUs = parseFloat(widthStr.replace(',', '.')) * TIME_TO_US[widthUnit];
    const periodUs = parseFloat(periodStr.replace(',', '.')) * TIME_TO_US[periodUnit];
    const z0 = parseFloat(impedanceStr.replace(',', '.'));
    const riseNs = parseFloat(riseTimeStr.replace(',', '.'));
    const scopeNs = parseFloat(scopeRiseStr.replace(',', '.')) || 0;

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

  const applyPreset = (preset: {
    type: PulseSignalType;
    v: string;
    vu: VoltUnit;
    w: string;
    wu: TimeUnit;
    p: string;
    pu: TimeUnit;
    z: string;
    tr: string;
  }) => {
    setSignalType(preset.type);
    setVoltStr(preset.v);
    setVoltUnit(preset.vu);
    setWidthStr(preset.w);
    setWidthUnit(preset.wu);
    setPeriodStr(preset.p);
    setPeriodUnit(preset.pu);
    setImpedanceStr(preset.z);
    setRiseTimeStr(preset.tr);
  };

  const handleSave = () => {
    if (!pulseResult) return;
    const pPeak = formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт');
    const pAvg = formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт');
    onSaveEntry({
      category: 'pulse',
      title: signalType === 'video' ? 'Параметры видеоимпульса' : 'Параметры радиоимпульса',
      inputSummary: `${voltStr} ${voltUnit === 'v' ? 'В' : voltUnit === 'mv' ? 'мВ' : 'кВ'} · τ = ${widthStr} ${widthUnit === 'us' ? 'мкс' : widthUnit === 'ns' ? 'нс' : 'мс'} · T = ${periodStr} ${periodUnit === 'us' ? 'мкс' : periodUnit === 'ns' ? 'нс' : 'мс'}`,
      resultSummary: `D = ${formatMetrologyNumber(pulseResult.dutyCyclePct, 2)}% (Q = ${formatMetrologyNumber(pulseResult.dutyFactorQ, 2)}) · Pпик ${pPeak.formatted} ${pPeak.unit} · Pср ${pAvg.formatted} ${pAvg.unit}`,
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  // Oscilloscope SVG geometry (compact 440x214 viewBox -> large & sharp on 360px phones)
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

    // RF modulated sine fill inside pulses when signalType === 'rf'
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
      {/* Header & Presets */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Скважность · Пиковая и средняя мощность · Энергия · Фронт и полоса осциллографа
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            Импульсное напряжение и импульсная ВЧ-мощность
          </h1>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              applyPreset({
                type: 'video',
                v: '10',
                vu: 'v',
                w: '1',
                wu: 'us',
                p: '10',
                pu: 'us',
                z: '50',
                tr: '3.5',
              })
            }
            className="px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Видео 10 В · 1/10 мкс
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                type: 'rf',
                v: '50',
                vu: 'v',
                w: '2',
                wu: 'us',
                p: '100',
                pu: 'us',
                z: '50',
                tr: '15',
              })
            }
            className="px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            РЛС 50 В · Q=50
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset({
                type: 'video',
                v: '5',
                vu: 'v',
                w: '20',
                wu: 'ns',
                p: '100',
                pu: 'ns',
                z: '50',
                tr: '1.2',
              })
            }
            className="px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Фронт 1,2 нс
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Column */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Тип импульсного сигнала
            </span>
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
                Видеоимпульс (DC)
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
                Радиоимпульс (ВЧ)
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pulse-amp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Амплитуда импульса U_пик
            </label>
            <div className="flex gap-2">
              <input
                id="pulse-amp"
                type="number"
                step="any"
                min="0"
                value={voltStr}
                onChange={(e) => setVoltStr(e.target.value)}
                className="w-full px-3.5 py-2.5 text-lg font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600"
              />
              <select
                aria-label="Единица амплитуды напряжения"
                value={voltUnit}
                onChange={(e) => setVoltUnit(e.target.value as VoltUnit)}
                className="px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="mv">мВ</option>
                <option value="v">В</option>
                <option value="kv">кВ</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pulse-width" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Длительность τ
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pulse-width"
                  type="number"
                  step="any"
                  min="0"
                  value={widthStr}
                  onChange={(e) => setWidthStr(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <select
                  aria-label="Единица длительности импульса"
                  value={widthUnit}
                  onChange={(e) => setWidthUnit(e.target.value as TimeUnit)}
                  className="px-2 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="ns">нс</option>
                  <option value="us">мкс</option>
                  <option value="ms">мс</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pulse-period" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Период повторения T
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pulse-period"
                  type="number"
                  step="any"
                  min="0"
                  value={periodStr}
                  onChange={(e) => setPeriodStr(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <select
                  aria-label="Единица периода повторения"
                  value={periodUnit}
                  onChange={(e) => setPeriodUnit(e.target.value as TimeUnit)}
                  className="px-2 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="ns">нс</option>
                  <option value="us">мкс</option>
                  <option value="ms">мс</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pulse-z0" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Нагрузка Z₀ (Ом)
              </label>
              <div className="flex gap-1">
                {['50', '75', '1000000'].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setImpedanceStr(z)}
                    className={`px-2 py-1 text-[11px] font-mono rounded border cursor-pointer ${
                      impedanceStr === z
                        ? 'border-blue-600 dark:border-sky-400 text-blue-700 dark:text-sky-400 bg-blue-50/50 dark:bg-sky-950/50'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {z === '1000000' ? '1 МОм' : `${z} Ом`}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="pulse-z0"
              type="number"
              step="any"
              min="1"
              value={impedanceStr}
              onChange={(e) => setImpedanceStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label htmlFor="pulse-tr" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Фронт t_r (10–90%, нс)
              </label>
              <input
                id="pulse-tr"
                type="number"
                step="any"
                min="0"
                value={riseTimeStr}
                onChange={(e) => setRiseTimeStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="scope-tr" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Фронт осцилл. t_осц (нс)
              </label>
              <input
                id="scope-tr"
                type="number"
                step="any"
                min="0"
                value={scopeRiseStr}
                onChange={(e) => setScopeRiseStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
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

        {/* Right Main Stage */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          {!pulseResult ? (
            <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Проверьте входные параметры: длительность импульса τ не может превышать период
              повторения T, а амплитуда, сопротивление и длительность фронта должны быть больше
              нуля.
            </div>
          ) : (
            <>
              {/* Primary KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Заполнение D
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
                    Скважность Q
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
                    Пиковая мощность
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                      {formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт').formatted}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {formatMetricWithPrefix(pulseResult.peakPowerW, 'Вт').unit}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Средняя мощность
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                      {formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт').formatted}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {formatMetricWithPrefix(pulseResult.avgPowerW, 'Вт').unit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Oscilloscope Pulse Waveform Visualization */}
              <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Осциллограмма ({signalType === 'video' ? 'видеоимпульс' : 'радиоимпульс с ВЧ-заполнением'})
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    U_пик · СКЗ (пунктир) · Ср. (точечный)
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C14] p-3">
                  <svg
                    viewBox="0 0 440 214"
                    className="w-full h-52 sm:h-56 block cursor-crosshair"
                    role="img"
                    aria-label="Схема временной диаграммы импульсного сигнала"
                  >
                    {/* Graticule grid */}
                    {[42, 73, 104, 135, 166].map((y) => (
                      <line
                        key={y}
                        x1="42"
                        y1={y}
                        x2="390"
                        y2={y}
                        className="stroke-slate-200 dark:stroke-slate-800/90"
                        strokeWidth="1"
                      />
                    ))}
                    {[42, 111.6, 181.2, 250.8, 320.4, 390].map((x) => (
                      <line
                        key={x}
                        x1={x}
                        y1="30"
                        x2={x}
                        y2="174"
                        className="stroke-slate-200 dark:stroke-slate-800/90"
                        strokeWidth="1"
                      />
                    ))}

                    {/* RMS dashed level */}
                    <line
                      x1="42"
                      y1={oscPaths.yRms}
                      x2="390"
                      y2={oscPaths.yRms}
                      className="stroke-amber-600 dark:stroke-amber-400"
                      strokeWidth="1.8"
                      strokeDasharray="6 4"
                    />
                    <text
                      x="396"
                      y={oscPaths.yRms + 4}
                      className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold"
                    >
                      СКЗ
                    </text>

                    {/* Avg dotted level */}
                    {signalType === 'video' && (
                      <>
                        <line
                          x1="42"
                          y1={oscPaths.yAvg}
                          x2="390"
                          y2={oscPaths.yAvg}
                          className="stroke-emerald-600 dark:stroke-emerald-400"
                          strokeWidth="1.8"
                          strokeDasharray="2 3"
                        />
                        <text
                          x="396"
                          y={Math.min(170, Math.max(oscPaths.yRms + 18, oscPaths.yAvg + 4))}
                          className="fill-emerald-700 dark:fill-emerald-400 text-[12px] font-mono font-semibold"
                        >
                          Ср.
                        </text>
                      </>
                    )}

                    {/* RF carrier inside pulse */}
                    {signalType === 'rf' &&
                      oscPaths.rfPaths.map((d, idx) => (
                        <path
                          key={idx}
                          d={d}
                          fill="none"
                          className="stroke-blue-600/90 dark:stroke-sky-400/90"
                          strokeWidth="1.8"
                        />
                      ))}

                    {/* Pulse envelope */}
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

                    {/* Annotations: tau and Period T */}
                    <line
                      x1={oscPaths.xTauStart}
                      y1="26"
                      x2={oscPaths.xTauEnd}
                      y2="26"
                      className="stroke-slate-600 dark:stroke-slate-300"
                      strokeWidth="1.4"
                    />
                    <text
                      x={(oscPaths.xTauStart + oscPaths.xTauEnd) / 2}
                      y="18"
                      textAnchor="middle"
                      className="fill-slate-700 dark:fill-slate-200 text-[13px] font-mono font-semibold"
                    >
                      τ
                    </text>

                    <line
                      x1={oscPaths.xTauStart}
                      y1="186"
                      x2={oscPaths.xPeriodEnd}
                      y2="186"
                      className="stroke-slate-500 dark:stroke-slate-400"
                      strokeWidth="1.4"
                    />
                    <text
                      x={(oscPaths.xTauStart + oscPaths.xPeriodEnd) / 2}
                      y="204"
                      textAnchor="middle"
                      className="fill-slate-700 dark:fill-slate-200 text-[12.5px] font-mono"
                    >
                      T ({formatMetricWithPrefix(pulseResult.prfHz, 'Гц').formatted}{' '}
                      {formatMetricWithPrefix(pulseResult.prfHz, 'Гц').unit})
                    </text>

                    <text
                      x="35"
                      y="46"
                      textAnchor="end"
                      className="fill-slate-600 dark:fill-slate-300 text-[12.5px] font-mono font-semibold"
                    >
                      Uп
                    </text>
                    <text
                      x="35"
                      y="170"
                      textAnchor="end"
                      className="fill-slate-600 dark:fill-slate-300 text-[12.5px] font-mono"
                    >
                      0
                    </text>
                  </svg>
                </div>
              </div>

              {/* Peak vs Average Power Gap & Duty Ratio Diagram */}
              <PulsePowerGapDiagram
                peakPowerDbm={pulseResult.peakPowerDbm}
                avgPowerDbm={pulseResult.avgPowerDbm}
                dutyCyclePct={pulseResult.dutyCyclePct}
                dutyCycleDb={pulseResult.dutyCycleDb}
                peakPowerW={pulseResult.peakPowerW}
                avgPowerW={pulseResult.avgPowerW}
              />

              {/* Detailed Pulse Metrology Readouts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Частота следования (PRF)"
                    value={formatMetricWithPrefix(pulseResult.prfHz, 'Гц').formatted}
                    unit={formatMetricWithPrefix(pulseResult.prfHz, 'Гц').unit}
                  />
                  <CopyableMetric
                    label="Напряжение СКЗ (RMS)"
                    value={formatMetricWithPrefix(pulseResult.rmsVoltageV, 'В').formatted}
                    unit={formatMetricWithPrefix(pulseResult.rmsVoltageV, 'В').unit}
                  />
                  <CopyableMetric
                    label={signalType === 'video' ? 'Среднее напряжение (DC)' : 'Средняя огибающая'}
                    value={formatMetricWithPrefix(pulseResult.avgVoltageV, 'В').formatted}
                    unit={formatMetricWithPrefix(pulseResult.avgVoltageV, 'В').unit}
                  />
                  <CopyableMetric
                    label="Энергия импульса"
                    value={formatMetricWithPrefix(pulseResult.pulseEnergyJ, 'Дж').formatted}
                    unit={formatMetricWithPrefix(pulseResult.pulseEnergyJ, 'Дж').unit}
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Пиковая мощность (дБм)"
                    value={formatSignedDb(pulseResult.peakPowerDbm, 2)}
                    unit="дБм"
                  />
                  <CopyableMetric
                    label="Средняя мощность (дБм)"
                    value={formatSignedDb(pulseResult.avgPowerDbm, 2)}
                    unit="дБм"
                    subtext={`Поправка 10·lg(D) = ${formatSignedDb(pulseResult.dutyCycleDb, 2)} дБ`}
                  />
                  <CopyableMetric
                    label="Полоса фронта (−3 дБ)"
                    value={formatMetricWithPrefix(pulseResult.signalBandwidthMhz * 1e6, 'Гц').formatted}
                    unit={formatMetricWithPrefix(pulseResult.signalBandwidthMhz * 1e6, 'Гц').unit}
                    subtext={`Рек. осциллограф ≥ ${formatMetricWithPrefix(pulseResult.recommendedScopeBwMhz * 1e6, 'Гц').formatted} ${formatMetricWithPrefix(pulseResult.recommendedScopeBwMhz * 1e6, 'Гц').unit}`}
                  />
                  <CopyableMetric
                    label="Истинный фронт сигнала"
                    value={
                      pulseResult.correctedRiseTimeNs !== null
                        ? formatMetrologyNumber(pulseResult.correctedRiseTimeNs, 3)
                        : '—'
                    }
                    unit={pulseResult.correctedRiseTimeNs !== null ? 'нс' : ''}
                    subtext={
                      pulseResult.correctedRiseTimeNs === null
                        ? 'Укажите t_осц < t_r для коррекции'
                        : '√(t_изм² − t_осц²)'
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
