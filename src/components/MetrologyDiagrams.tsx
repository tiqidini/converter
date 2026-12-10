import React, { useMemo } from 'react';
import {
  EMC_FIELD_LANDMARKS,
  RF_POWER_BENCHMARKS,
  calculateRssVarianceShares,
  classifyEmcFieldLevel,
  classifyRfPowerLevel,
  sampleStandingWaveEnvelope,
} from '../utils/visualizations';
import {
  formatMetricWithPrefix,
  formatMetrologyNumber,
  formatSignedDb,
} from '../utils/metrology';

/* ==========================================================================
   1. RF Power Benchmark Scale + Sine-Wave Voltage Geometry (Mobile-First Crisp)
   ========================================================================== */

interface RfLevelVisualizerProps {
  dbm: number;
  vRms: number;
  vPeak: number;
  vPp: number;
  impedanceOhm: number;
  onSelectDbm?: (dbm: number) => void;
}

const ZONE_TONE_CLASSES = {
  slate: 'text-slate-600 dark:text-slate-300',
  sky: 'text-sky-700 dark:text-sky-400',
  blue: 'text-blue-700 dark:text-sky-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
} as const;

export const RfLevelVisualizer: React.FC<RfLevelVisualizerProps> = ({
  dbm,
  vRms,
  vPeak,
  vPp,
  impedanceOhm,
  onSelectDbm,
}) => {
  const clampedDbm = Math.max(-120, Math.min(60, dbm));
  const pointerPct = ((clampedDbm + 120) / 180) * 100;
  const summary = useMemo(() => classifyRfPowerLevel(dbm), [dbm]);

  const vPeakFmt = formatMetricWithPrefix(vPeak, 'В');
  const vRmsFmt = formatMetricWithPrefix(vRms, 'В');
  const vPpFmt = formatMetricWithPrefix(vPp, 'В');

  // Compact 420x170 viewBox so lines & labels stay large and sharp even on 360px phones
  const sinePath = useMemo(() => {
    const pts: string[] = [];
    const x0 = 42;
    const width = 342;
    const midY = 88;
    const amp = 56;
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      const x = x0 + t * width;
      const y = midY - Math.sin(t * Math.PI * 4) * amp;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  const rmsY = 88 - 56 * Math.SQRT1_2; // ~48.4

  // Zone percentage widths across -120..+60 (180 dB total)
  // -120..-90 (30), -90..-30 (60), -30..+20 (50), +20..+40 (20), +40..+60 (20)
  return (
    <div className="space-y-4 pb-6 border-b border-slate-200 dark:border-slate-800">
      {/* Part A: Interactive RF Power Level Scale with HTML Benchmarks */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Уровень ВЧ-мощности на логарифмической шкале
          </div>
          <div className={`text-xs sm:text-sm font-medium ${ZONE_TONE_CLASSES[summary.tone]}`}>
            {summary.zoneLabel}
          </div>
        </div>

        {/* Bold HTML Gauge Track */}
        <div className="space-y-2 pt-2">
          <div
            className="relative h-5 rounded-full bg-slate-200 dark:bg-slate-800"
            role="img"
            aria-label={`Шкала мощности: ${formatSignedDb(dbm)} дБм, ближайший ориентир ${summary.nearestBenchmark.shortLabel}`}
          >
            {/* Operating zone segments */}
            <div className="absolute inset-0 rounded-full overflow-hidden flex">
              <div style={{ width: '16.67%' }} className="bg-slate-300/80 dark:bg-slate-700/80 h-full" />
              <div style={{ width: '33.33%' }} className="bg-sky-400/35 dark:bg-sky-500/25 h-full" />
              <div style={{ width: '27.78%' }} className="bg-blue-600/30 dark:bg-blue-500/30 h-full" />
              <div style={{ width: '11.11%' }} className="bg-amber-500/40 dark:bg-amber-400/30 h-full" />
              <div style={{ width: '11.11%' }} className="bg-rose-500/40 dark:bg-rose-500/35 h-full" />
            </div>

            {/* Active progress bar */}
            <div
              style={{ width: `${Math.max(2, pointerPct)}%` }}
              className="absolute left-0 top-1 bottom-1 rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200"
            />

            {/* Prominent calibrated pointer knob */}
            <div
              style={{ left: `${pointerPct}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-blue-700 dark:bg-sky-400 border-[3px] border-white dark:border-slate-900 shadow-md transition-all duration-200"
            />
          </div>

          {/* Mathematically exact scale ticks across -120..+60 dBm (every 60 dB) */}
          <div className="relative h-5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span className="absolute left-0">−120</span>
            <span className="absolute left-1/3 -translate-x-1/2">−60</span>
            <span className="absolute left-2/3 -translate-x-1/2 font-semibold text-slate-800 dark:text-slate-100">
              0 дБм
            </span>
            <span className="absolute right-0">+60</span>
          </div>
        </div>

        {/* Nearest Benchmark Callout */}
        <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs sm:text-sm">
          <div className="text-slate-600 dark:text-slate-300">
            Ближайший ориентир:{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-50">
              {summary.nearestBenchmark.shortLabel}
            </strong>{' '}
            <span className="text-slate-500 dark:text-slate-400">
              ({summary.nearestBenchmark.description})
            </span>
          </div>
          <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400 shrink-0">
            Δ = {formatSignedDb(summary.deltaFromNearestDb, 1)} дБ
          </span>
        </div>

        {/* Touch-friendly Balanced Benchmark Selector Grid (2 cols mobile, 4 cols desktop) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {RF_POWER_BENCHMARKS.filter((bm) => bm.dbm !== -30).map((bm) => {
            const isNearest = bm.dbm === summary.nearestBenchmark.dbm;
            return (
              <button
                key={bm.dbm}
                type="button"
                onClick={onSelectDbm ? () => onSelectDbm(bm.dbm) : undefined}
                className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  isNearest
                    ? 'border-blue-600 dark:border-sky-400 bg-blue-50/80 dark:bg-sky-950/60 text-blue-800 dark:text-sky-200'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-sky-500'
                }`}
              >
                <div className="text-xs font-medium leading-snug">
                  {bm.shortLabel}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  {bm.dbm > 0 ? `+${bm.dbm}` : bm.dbm} дБм
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Part B: Large Harmonic Voltage Oscilloscope + Readable Value Strip */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Синусоидальное напряжение ({impedanceOhm} Ом)
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            V_пик = √2·V_СКЗ · V_pp = 2√2·V_СКЗ
          </span>
        </div>

        <svg
          viewBox="0 0 420 172"
          className="w-full h-40 sm:h-44 block"
          role="img"
          aria-label={`Синусоида напряжения: амплитуда ${vPeakFmt.formatted} ${vPeakFmt.unit}, СКЗ ${vRmsFmt.formatted} ${vRmsFmt.unit}, размах ${vPpFmt.formatted} ${vPpFmt.unit}`}
        >
          {/* Baseline 0 V */}
          <line
            x1="42"
            y1="88"
            x2="388"
            y2="88"
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.25"
          />
          <text
            x="34"
            y="92"
            textAnchor="end"
            className="fill-slate-500 dark:fill-slate-400 text-[13px] font-mono"
          >
            0 В
          </text>

          {/* Peak + / - guide lines */}
          <line
            x1="42"
            y1="32"
            x2="388"
            y2="32"
            className="stroke-blue-600/40 dark:stroke-sky-400/40"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          <text
            x="34"
            y="36"
            textAnchor="end"
            className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-semibold"
          >
            +Vп
          </text>

          <line
            x1="42"
            y1="144"
            x2="388"
            y2="144"
            className="stroke-slate-300/80 dark:stroke-slate-700/80"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          <text
            x="34"
            y="148"
            textAnchor="end"
            className="fill-slate-500 dark:fill-slate-400 text-[12px] font-mono"
          >
            −Vп
          </text>

          {/* RMS dashed line */}
          <line
            x1="42"
            y1={rmsY}
            x2="388"
            y2={rmsY}
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="2"
            strokeDasharray="7 4"
          />
          <text
            x="388"
            y="18"
            textAnchor="end"
            className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold"
          >
            --- V_СКЗ (0,707·Vп)
          </text>

          {/* Thick Sine Wave */}
          <path
            d={sinePath}
            fill="none"
            className="stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Vpp right vertical bracket */}
          <line x1="398" y1="32" x2="398" y2="144" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
          <line x1="392" y1="32" x2="404" y2="32" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
          <line x1="392" y1="144" x2="404" y2="144" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
        </svg>

        {/* Crisp HTML Metric Strip (100% readable on every phone) */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
            <div className="text-xs text-blue-700 dark:text-sky-400 font-medium">Амплитуда V_пик</div>
            <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
              {vPeakFmt.formatted} {vPeakFmt.unit}
            </div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
            <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">СКЗ V_rms</div>
            <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
              {vRmsFmt.formatted} {vRmsFmt.unit}
            </div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
            <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">Размах V_pp</div>
            <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
              {vPpFmt.formatted} {vPpFmt.unit}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   2. Asymmetric Tolerance Corridor (dB <-> %) — Bold HTML Bar Chart
   ========================================================================== */

interface ErrorAsymmetryDiagramProps {
  upperPct: number;
  lowerPct: number;
}

export const ErrorAsymmetryDiagram: React.FC<ErrorAsymmetryDiagramProps> = ({
  upperPct,
  lowerPct,
}) => {
  const absLower = Math.abs(lowerPct);
  const absUpper = Math.abs(upperPct);
  const maxSpan = Math.max(absLower, absUpper, 1);
  const leftWidthPct = Math.max(4, Math.min(100, (absLower / maxSpan) * 100));
  const rightWidthPct = Math.max(4, Math.min(100, (absUpper / maxSpan) * 100));

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
        Асимметрия границ допуска вокруг номинала (0%)
      </div>

      {/* Clear Top Labels */}
      <div className="flex items-center justify-between text-sm font-mono tabular-nums font-semibold">
        <span className="text-amber-700 dark:text-amber-400">
          {formatMetrologyNumber(lowerPct, 2)}%
        </span>
        <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
          0% (номинал)
        </span>
        <span className="text-blue-700 dark:text-sky-400">
          +{formatMetrologyNumber(upperPct, 2)}%
        </span>
      </div>

      {/* Diverging Horizontal Bar */}
      <div
        className="grid grid-cols-2 items-center gap-0 h-7 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-hidden relative"
        role="img"
        aria-label={`Диаграмма асимметрии допуска: нижняя граница ${formatMetrologyNumber(lowerPct, 2)}%, верхняя граница +${formatMetrologyNumber(upperPct, 2)}%`}
      >
        {/* Left half (Lower bound grows right-to-left from center) */}
        <div className="h-full flex justify-end border-r-2 border-slate-800 dark:border-slate-100">
          <div
            style={{ width: `${leftWidthPct}%` }}
            className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-200"
          />
        </div>
        {/* Right half (Upper bound grows left-to-right from center) */}
        <div className="h-full flex justify-start">
          <div
            style={{ width: `${rightWidthPct}%` }}
            className="h-full bg-blue-600 dark:bg-sky-400 transition-all duration-200"
          />
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   3. GUM RSS Variance Contribution Stacked Bar
   ========================================================================== */

interface RssVarianceChartProps {
  u1: number;
  u2: number;
  u3: number;
}

const RSS_COLORS = [
  { bar: 'bg-blue-600 dark:bg-sky-400 text-white dark:text-slate-950', dot: 'bg-blue-600 dark:bg-sky-400' },
  { bar: 'bg-emerald-600 dark:bg-emerald-400 text-white dark:text-slate-950', dot: 'bg-emerald-600 dark:bg-emerald-400' },
  { bar: 'bg-amber-500 dark:bg-amber-400 text-slate-950', dot: 'bg-amber-500 dark:bg-amber-400' },
];

export const RssVarianceChart: React.FC<RssVarianceChartProps> = ({ u1, u2, u3 }) => {
  const shares = useMemo(
    () =>
      calculateRssVarianceShares([
        { id: 'u1', label: 'Прибор u₁', valuePct: u1 },
        { id: 'u2', label: 'Эталон u₂', valuePct: u2 },
        { id: 'u3', label: 'Рассоглас. u₃', valuePct: u3 },
      ]),
    [u1, u2, u3]
  );

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
        <span>Вклад в суммарную дисперсию (uᵢ² / u_c²)</span>
        <span className="font-mono text-slate-500 dark:text-slate-400">100%</span>
      </div>
      <div
        className="w-full h-6 rounded-lg overflow-hidden flex bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={`Вклад в дисперсию: ${shares.map((s) => `${s.label} ${s.varianceSharePct.toFixed(1)}%`).join(', ')}`}
      >
        {shares.map((item, idx) => (
          <div
            key={item.id}
            style={{ width: `${item.varianceSharePct}%` }}
            className={`${RSS_COLORS[idx].bar} h-full flex items-center justify-center text-xs font-mono font-semibold overflow-hidden transition-all duration-200`}
          >
            {item.varianceSharePct >= 18 ? `${Math.round(item.varianceSharePct)}%` : ''}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs sm:text-sm">
        {shares.map((item, idx) => (
          <div
            key={item.id}
            className="flex items-center justify-between sm:justify-start gap-2 rounded-md bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${RSS_COLORS[idx].dot}`} aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {formatMetrologyNumber(item.varianceSharePct, 1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ==========================================================================
   4. VSWR Power Split Bar & Standing Wave Envelope along Transmission Line
   ========================================================================== */

interface VswrPowerAndWaveDiagramProps {
  vswr: number;
  gamma: number;
  transmittedPct: number;
  reflectedPct: number;
}

export const VswrPowerAndWaveDiagram: React.FC<VswrPowerAndWaveDiagramProps> = ({
  vswr,
  gamma,
  transmittedPct,
  reflectedPct,
}) => {
  const waveGeometry = useMemo(() => {
    const pts = sampleStandingWaveEnvelope(gamma, 96);
    const x0 = 46;
    const width = 328;
    const yBottom = 140;
    const yTop = 24;
    const height = yBottom - yTop;

    const linePts = pts.map((p, i) => {
      const x = x0 + p.xFrac * width;
      const y = yBottom - p.voltageNorm * height;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    });

    const vMinNorm = (1 - Math.min(0.999, gamma)) / (1 + Math.min(0.999, gamma));
    const yMin = yBottom - vMinNorm * height;

    return {
      pathD: linePts.join(' '),
      areaD: `${linePts.join(' ')} L ${x0 + width} ${yBottom} L ${x0} ${yBottom} Z`,
      yMax: yTop,
      yMin,
      yBottom,
    };
  }, [gamma]);

  return (
    <div className="space-y-4 pb-5 border-b border-slate-200 dark:border-slate-800">
      {/* Bold Power Split Bar */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2.5">
        <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Баланс мощности в фидерном тракте
        </div>
        <div className="flex items-center justify-between text-xs sm:text-sm font-mono tabular-nums font-semibold">
          <span className="text-emerald-700 dark:text-emerald-400">
            Прошедшая: {formatMetrologyNumber(transmittedPct, 2)}%
          </span>
          <span className="text-rose-700 dark:text-rose-400">
            Отражённая: {formatMetrologyNumber(reflectedPct, 2)}%
          </span>
        </div>
        <div
          className="w-full h-6 rounded-lg overflow-hidden flex bg-slate-200 dark:bg-slate-800"
          role="img"
          aria-label={`Прошедшая мощность ${formatMetrologyNumber(transmittedPct, 2)}%, отражённая ${formatMetrologyNumber(reflectedPct, 2)}%`}
        >
          <div
            style={{ width: `${Math.max(0, Math.min(100, transmittedPct))}%` }}
            className="bg-emerald-600 dark:bg-emerald-400 h-full transition-all duration-200"
          />
          <div
            style={{ width: `${Math.max(0, Math.min(100, reflectedPct))}%` }}
            className="bg-rose-500 dark:bg-rose-400 h-full transition-all duration-200"
          />
        </div>
      </div>

      {/* Tall Standing Wave Voltage Envelope (420x172 viewBox -> crisp on 360px phone) */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Стоячая волна напряжения |U(z)| вдоль линии
          </span>
          <span className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
            U_max / U_min = {formatMetrologyNumber(vswr, 2)}
          </span>
        </div>

        <svg
          viewBox="0 0 420 172"
          className="w-full h-44 sm:h-48 block"
          role="img"
          aria-label={`Огибающая стоячей волны при КСВН ${formatMetrologyNumber(vswr, 2)}`}
        >
          {/* Baseline */}
          <line
            x1="46"
            y1={waveGeometry.yBottom}
            x2="374"
            y2={waveGeometry.yBottom}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.25"
          />
          {/* Vmax and Vmin reference levels */}
          <line
            x1="46"
            y1={waveGeometry.yMax}
            x2="374"
            y2={waveGeometry.yMax}
            className="stroke-blue-600/40 dark:stroke-sky-400/40"
            strokeWidth="1.25"
            strokeDasharray="4 3"
          />
          <line
            x1="46"
            y1={waveGeometry.yMin}
            x2="374"
            y2={waveGeometry.yMin}
            className="stroke-amber-600/80 dark:stroke-amber-400/80"
            strokeWidth="1.6"
            strokeDasharray="5 4"
          />

          {/* Shaded area under envelope */}
          <path d={waveGeometry.areaD} className="fill-blue-600/12 dark:fill-sky-400/14" />
          {/* Envelope curve */}
          <path
            d={waveGeometry.pathD}
            fill="none"
            className="stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="3.2"
          />

          {/* Distance ticks along line */}
          {[
            { frac: 0, label: '0' },
            { frac: 0.25, label: 'λ/4' },
            { frac: 0.5, label: 'λ/2' },
            { frac: 0.75, label: '3λ/4' },
            { frac: 1, label: 'λ' },
          ].map((t) => {
            const x = 46 + t.frac * 328;
            return (
              <g key={t.label}>
                <line
                  x1={x}
                  y1={waveGeometry.yBottom}
                  x2={x}
                  y2={waveGeometry.yBottom + 6}
                  className="stroke-slate-400 dark:stroke-slate-600"
                  strokeWidth="1.25"
                />
                <text
                  x={x}
                  y="163"
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[13px] font-mono"
                >
                  {t.label}
                </text>
              </g>
            );
          })}

          <text
            x="40"
            y={waveGeometry.yMax + 4}
            textAnchor="end"
            className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-semibold"
          >
            Umax
          </text>
          <text
            x="380"
            y={Math.min(
              waveGeometry.yBottom - 4,
              Math.max(waveGeometry.yMax + 18, waveGeometry.yMin + 4)
            )}
            textAnchor="start"
            className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold"
          >
            Umin
          </text>
        </svg>
      </div>
    </div>
  );
};

/* ==========================================================================
   5. EMC Electric Field Strength Scale (dBµV/m) — Bold HTML Gauge & Landmarks
   ========================================================================== */

interface EmcFieldStrengthDiagramProps {
  fieldStrengthDbuvPerM: number;
  fieldStrengthVPerM: number;
}

const EMC_TONE_CLASSES = {
  emerald: 'text-emerald-700 dark:text-emerald-400',
  blue: 'text-blue-700 dark:text-sky-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
} as const;

export const EmcFieldStrengthDiagram: React.FC<EmcFieldStrengthDiagramProps> = ({
  fieldStrengthDbuvPerM,
  fieldStrengthVPerM,
}) => {
  const pointerPct = Math.max(0, Math.min(100, (fieldStrengthDbuvPerM / 160) * 100));
  const status = useMemo(() => classifyEmcFieldLevel(fieldStrengthDbuvPerM), [fieldStrengthDbuvPerM]);
  const vPerMFmt = formatMetricWithPrefix(fieldStrengthVPerM, 'В/м');

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Шкала напряжённости поля E и пороги ЭМС
        </span>
        <span className={`text-xs sm:text-sm font-medium ${EMC_TONE_CLASSES[status.tone]}`}>
          {status.label}
        </span>
      </div>

      {/* Bold HTML Gauge Track */}
      <div className="space-y-2 pt-1">
        <div
          className="relative h-5 rounded-full bg-slate-200 dark:bg-slate-800"
          role="img"
          aria-label={`Напряжённость поля ${formatMetrologyNumber(fieldStrengthDbuvPerM, 1)} дБмкВ/м (${vPerMFmt.formatted} ${vPerMFmt.unit})`}
        >
          <div className="absolute inset-0 rounded-full overflow-hidden flex">
            <div style={{ width: '29.38%' }} className="bg-emerald-500/35 dark:bg-emerald-500/25 h-full" />
            <div style={{ width: '20.62%' }} className="bg-blue-600/30 dark:bg-sky-400/25 h-full" />
            <div style={{ width: '30.94%' }} className="bg-amber-500/40 dark:bg-amber-400/30 h-full" />
            <div style={{ width: '19.06%' }} className="bg-rose-500/40 dark:bg-rose-500/35 h-full" />
          </div>
          <div
            style={{ width: `${Math.max(2, pointerPct)}%` }}
            className="absolute left-0 top-1 bottom-1 rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200"
          />
          <div
            style={{ left: `${pointerPct}%` }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-blue-700 dark:bg-sky-400 border-[3px] border-white dark:border-slate-900 shadow-md transition-all duration-200"
          />
        </div>

        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>0</span>
          <span>40</span>
          <span>80</span>
          <span>120</span>
          <span>160 дБмкВ/м</span>
        </div>
      </div>

      {/* Readable EMC Threshold Reference Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {EMC_FIELD_LANDMARKS.map((lm) => {
          const exceeded = fieldStrengthDbuvPerM >= lm.dbuvPerM;
          return (
            <div
              key={lm.label}
              className={`rounded-lg border px-3 py-2 text-xs ${
                exceeded
                  ? 'border-blue-500/60 dark:border-sky-500/60 bg-blue-50/70 dark:bg-sky-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{lm.label}</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {lm.dbuvPerM.toFixed(0)} дБ
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {lm.detail}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ==========================================================================
   6. Pulse Peak vs Average Power Gap & Duty Energy Ratio
   ========================================================================== */

interface PulsePowerGapDiagramProps {
  peakPowerDbm: number;
  avgPowerDbm: number;
  dutyCyclePct: number;
  dutyCycleDb: number;
  peakPowerW: number;
  avgPowerW: number;
}

export const PulsePowerGapDiagram: React.FC<PulsePowerGapDiagramProps> = ({
  peakPowerDbm,
  avgPowerDbm,
  dutyCyclePct,
  dutyCycleDb,
  peakPowerW,
  avgPowerW,
}) => {
  const peakFmt = formatMetricWithPrefix(peakPowerW, 'Вт');
  const avgFmt = formatMetricWithPrefix(avgPowerW, 'Вт');
  const minDb = Math.min(-20, Math.floor((avgPowerDbm - 10) / 10) * 10);
  const maxDb = Math.max(peakPowerDbm + 5, minDb + 40);
  const span = Math.max(10, maxDb - minDb);
  const peakPct = Math.max(8, Math.min(100, ((peakPowerDbm - minDb) / span) * 100));
  const avgPct = Math.max(5, Math.min(100, ((avgPowerDbm - minDb) / span) * 100));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
      {/* Logarithmic Peak vs Avg Comparison */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Пиковая и средняя мощность
          </span>
          <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
            Δ = {formatSignedDb(dutyCycleDb, 2)} дБ
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs font-mono tabular-nums mb-1.5">
              <span className="font-sans text-slate-600 dark:text-slate-300">Пиковая P_пик</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {formatSignedDb(peakPowerDbm, 1)} дБм ({peakFmt.formatted} {peakFmt.unit})
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${peakPct}%` }}
                className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono tabular-nums mb-1.5">
              <span className="font-sans text-slate-600 dark:text-slate-300">Средняя P_ср</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {formatSignedDb(avgPowerDbm, 1)} дБм ({avgFmt.formatted} {avgFmt.unit})
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${avgPct}%` }}
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Duty Cycle Active vs Pause Time Split */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Доля излучения в периоде T
          </span>
          <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
            D = {formatMetrologyNumber(dutyCyclePct, 2)}%
          </span>
        </div>

        <div className="space-y-2.5">
          <div
            className="w-full h-7 rounded-lg overflow-hidden flex border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800"
            role="img"
            aria-label={`Импульс занимает ${formatMetrologyNumber(dutyCyclePct, 2)}% периода, пауза ${formatMetrologyNumber(100 - dutyCyclePct, 2)}%`}
          >
            <div
              style={{ width: `${Math.max(2, Math.min(100, dutyCyclePct))}%` }}
              className="bg-blue-700 dark:bg-sky-400 h-full transition-all duration-200"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>Импульс τ: {formatMetrologyNumber(dutyCyclePct, 2)}%</span>
            <span>Пауза: {formatMetrologyNumber(Math.max(0, 100 - dutyCyclePct), 2)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
