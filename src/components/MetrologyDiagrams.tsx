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
   1. RF Power Benchmark Scale + Sine-Wave Voltage Geometry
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
  const toX = (val: number) => 22 + ((Math.max(-120, Math.min(60, val)) + 120) / 180) * 756;
  const pointerX = toX(clampedDbm);
  const summary = useMemo(() => classifyRfPowerLevel(dbm), [dbm]);

  const vPeakFmt = formatMetricWithPrefix(vPeak, 'В');
  const vRmsFmt = formatMetricWithPrefix(vRms, 'В');
  const vPpFmt = formatMetricWithPrefix(vPp, 'В');

  // Build clean 2-cycle sine path for harmonic voltage visualization
  const sinePath = useMemo(() => {
    const pts: string[] = [];
    const x0 = 56;
    const width = 500;
    const midY = 58;
    const amp = 34;
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      const x = x0 + t * width;
      const y = midY - Math.sin(t * Math.PI * 4) * amp;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  // RMS line sits at 1/sqrt(2) = 0.7071 of amplitude above midY
  const rmsY = 58 - 34 * Math.SQRT1_2;

  return (
    <div className="space-y-4 pb-6 border-b border-slate-200 dark:border-slate-800">
      {/* Part A: Interactive RF Power Level Scale with Physical Landmarks */}
      <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Шкала уровней ВЧ и реальные ориентиры мощности
          </div>
          <div className={`text-xs font-medium ${ZONE_TONE_CLASSES[summary.tone]}`}>
            {summary.zoneLabel}
          </div>
        </div>

        <svg
          viewBox="0 0 800 108"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-auto block"
          role="img"
          aria-label={`Диаграмма уровня мощности: ${formatSignedDb(dbm)} дБм, ближайший ориентир ${summary.nearestBenchmark.shortLabel}`}
        >
          {/* Color-coded operating zone bands */}
          <rect
            x={toX(-120)}
            y="34"
            width={toX(-90) - toX(-120)}
            height="10"
            rx="5"
            className="fill-slate-300/80 dark:fill-slate-700/80"
          />
          <rect
            x={toX(-90)}
            y="34"
            width={toX(-30) - toX(-90)}
            height="10"
            className="fill-sky-400/35 dark:fill-sky-500/25"
          />
          <rect
            x={toX(-30)}
            y="34"
            width={toX(20) - toX(-30)}
            height="10"
            className="fill-blue-600/30 dark:fill-blue-500/30"
          />
          <rect
            x={toX(20)}
            y="34"
            width={toX(40) - toX(20)}
            height="10"
            className="fill-amber-500/35 dark:fill-amber-400/30"
          />
          <rect
            x={toX(40)}
            y="34"
            width={toX(60) - toX(40)}
            height="10"
            rx="5"
            className="fill-rose-500/35 dark:fill-rose-500/35"
          />

          {/* Active fill up to pointer */}
          <rect
            x={toX(-120)}
            y="36"
            width={Math.max(4, pointerX - toX(-120))}
            height="6"
            rx="3"
            className="fill-blue-700 dark:fill-sky-400"
          />

          {/* Benchmark markers */}
          {RF_POWER_BENCHMARKS.map((bm, idx) => {
            const x = toX(bm.dbm);
            const isNearest = bm.dbm === summary.nearestBenchmark.dbm;
            const staggerTop = idx % 2 === 0;
            const anchor =
              bm.dbm === -120 ? 'start' : bm.dbm === 60 ? 'end' : 'middle';
            return (
              <g
                key={bm.dbm}
                onClick={onSelectDbm ? () => onSelectDbm(bm.dbm) : undefined}
                className={onSelectDbm ? 'cursor-pointer' : undefined}
              >
                <line
                  x1={x}
                  y1={staggerTop ? 24 : 30}
                  x2={x}
                  y2="54"
                  className={
                    isNearest
                      ? 'stroke-blue-700 dark:stroke-sky-400'
                      : 'stroke-slate-300 dark:stroke-slate-700'
                  }
                  strokeWidth={isNearest ? '1.6' : '1'}
                />
                {staggerTop ? (
                  <text
                    x={x}
                    y="17"
                    textAnchor={anchor}
                    className={`text-[10.5px] font-sans ${
                      isNearest
                        ? 'fill-blue-700 dark:fill-sky-300 font-semibold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {bm.shortLabel}
                  </text>
                ) : (
                  <text
                    x={x}
                    y="98"
                    textAnchor={anchor}
                    className={`text-[10.5px] font-sans ${
                      isNearest
                        ? 'fill-blue-700 dark:fill-sky-300 font-semibold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {bm.shortLabel}
                  </text>
                )}
                <text
                  x={x}
                  y="70"
                  textAnchor={anchor}
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                >
                  {bm.dbm > 0 ? `+${bm.dbm}` : bm.dbm}
                </text>
              </g>
            );
          })}

          {/* Active pointer needle */}
          <line
            x1={pointerX}
            y1="26"
            x2={pointerX}
            y2="52"
            className="stroke-blue-700 dark:stroke-sky-300"
            strokeWidth="2"
          />
          <circle
            cx={pointerX}
            cy="39"
            r="6.5"
            className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
            strokeWidth="2.5"
          />
        </svg>

        <div className="mt-2 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Ближайший ориентир:{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {summary.nearestBenchmark.shortLabel}
            </strong>{' '}
            ({summary.nearestBenchmark.description})
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            Δ = {formatSignedDb(summary.deltaFromNearestDb, 1)} дБ · нажмите метку на шкале
          </span>
        </div>
      </div>

      {/* Part B: Harmonic Voltage Geometry (Vpeak / Vrms / Vpp) */}
      <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Геометрия синусоидального напряжения на нагрузке {impedanceOhm} Ом
          </span>
          <span className="font-mono tabular-nums">
            V_пик = √2 · V_СКЗ · V_pp = 2√2 · V_СКЗ
          </span>
        </div>

        <svg
          viewBox="0 0 760 116"
          className="w-full h-auto block"
          role="img"
          aria-label={`Синусоида напряжения: амплитуда ${vPeakFmt.formatted} ${vPeakFmt.unit}, СКЗ ${vRmsFmt.formatted} ${vRmsFmt.unit}, размах ${vPpFmt.formatted} ${vPpFmt.unit}`}
        >
          {/* Baseline 0 V */}
          <line
            x1="56"
            y1="58"
            x2="564"
            y2="58"
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1"
          />
          <text
            x="48"
            y="62"
            textAnchor="end"
            className="fill-slate-400 dark:fill-slate-500 text-[10.5px] font-mono"
          >
            0 В
          </text>

          {/* Peak guide lines */}
          <line
            x1="56"
            y1="24"
            x2="564"
            y2="24"
            className="stroke-blue-600/35 dark:stroke-sky-400/35"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1="56"
            y1="92"
            x2="564"
            y2="92"
            className="stroke-slate-300/70 dark:stroke-slate-700/70"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* RMS dashed line */}
          <line
            x1="56"
            y1={rmsY}
            x2="564"
            y2={rmsY}
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="1.4"
            strokeDasharray="6 4"
          />

          {/* Sine trace */}
          <path
            d={sinePath}
            fill="none"
            className="stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="2.3"
            strokeLinecap="round"
          />

          {/* Vpp vertical bracket on the right of the wave */}
          <line
            x1="576"
            y1="24"
            x2="576"
            y2="92"
            className="stroke-slate-500 dark:stroke-slate-400"
            strokeWidth="1.25"
          />
          <line x1="570" y1="24" x2="582" y2="24" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.25" />
          <line x1="570" y1="92" x2="582" y2="92" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.25" />

          {/* Right-side calibrated callout values */}
          <text
            x="592"
            y="26"
            className="fill-blue-700 dark:fill-sky-400 text-[11px] font-mono font-semibold"
          >
            V_пик: {vPeakFmt.formatted} {vPeakFmt.unit}
          </text>
          <text
            x="592"
            y={rmsY + 14}
            className="fill-amber-700 dark:fill-amber-400 text-[11px] font-mono font-semibold"
          >
            V_СКЗ: {vRmsFmt.formatted} {vRmsFmt.unit}
          </text>
          <text
            x="592"
            y="95"
            className="fill-slate-700 dark:fill-slate-200 text-[11px] font-mono font-semibold"
          >
            V_pp: {vPpFmt.formatted} {vPpFmt.unit}
          </text>
        </svg>
      </div>
    </div>
  );
};

/* ==========================================================================
   2. Asymmetric Tolerance Corridor (dB <-> %)
   ========================================================================== */

interface ErrorAsymmetryDiagramProps {
  upperPct: number;
  lowerPct: number; // negative number, e.g. -10.87
  labelSuffix?: string;
}

export const ErrorAsymmetryDiagram: React.FC<ErrorAsymmetryDiagramProps> = ({
  upperPct,
  lowerPct,
}) => {
  const absLower = Math.abs(lowerPct);
  const absUpper = Math.abs(upperPct);
  const maxSpan = Math.max(absLower, absUpper, 1);
  // Center is at x=240 inside 480 width; each side has 190px max bar length
  const leftW = Math.min(185, (absLower / maxSpan) * 185);
  const rightW = Math.min(185, (absUpper / maxSpan) * 185);

  return (
    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
        <span>Асимметрия границ допуска вокруг номинала (0%)</span>
        <span className="font-mono tabular-nums">
          {formatMetrologyNumber(lowerPct, 2)}% … +{formatMetrologyNumber(upperPct, 2)}%
        </span>
      </div>
      <svg
        viewBox="0 0 480 48"
        className="w-full h-auto block"
        role="img"
        aria-label={`Диаграмма асимметрии допуска: нижняя граница ${formatMetrologyNumber(lowerPct, 2)}%, верхняя граница +${formatMetrologyNumber(upperPct, 2)}%`}
      >
        <rect
          x="32"
          y="16"
          width="416"
          height="12"
          rx="6"
          className="fill-slate-200/70 dark:fill-slate-800"
        />
        {/* Lower bar (left of center) */}
        <rect
          x={240 - leftW}
          y="16"
          width={Math.max(2, leftW)}
          height="12"
          rx="3"
          className="fill-amber-500/85 dark:fill-amber-400/85"
        />
        {/* Upper bar (right of center) */}
        <rect
          x="240"
          y="16"
          width={Math.max(2, rightW)}
          height="12"
          rx="3"
          className="fill-blue-600/85 dark:fill-sky-400/85"
        />
        {/* Nominal 0% center line */}
        <line
          x1="240"
          y1="8"
          x2="240"
          y2="34"
          className="stroke-slate-700 dark:stroke-slate-200"
          strokeWidth="1.6"
        />
        <text
          x="240"
          y="45"
          textAnchor="middle"
          className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono"
        >
          0% (номинал)
        </text>
        <text
          x={Math.max(32, 240 - leftW)}
          y="12"
          textAnchor="start"
          className="fill-amber-700 dark:fill-amber-400 text-[10px] font-mono font-medium"
        >
          {formatMetrologyNumber(lowerPct, 1)}%
        </text>
        <text
          x={Math.min(448, 240 + rightW)}
          y="12"
          textAnchor="end"
          className="fill-blue-700 dark:fill-sky-400 text-[10px] font-mono font-medium"
        >
          +{formatMetrologyNumber(upperPct, 1)}%
        </text>
      </svg>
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
  { bar: 'bg-blue-600 dark:bg-sky-400', dot: 'bg-blue-600 dark:bg-sky-400' },
  { bar: 'bg-emerald-600 dark:bg-emerald-400', dot: 'bg-emerald-600 dark:bg-emerald-400' },
  { bar: 'bg-amber-500 dark:bg-amber-400', dot: 'bg-amber-500 dark:bg-amber-400' },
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
    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3 space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Вклад составляющих в суммарную дисперсию (uᵢ² / u_c²)</span>
        <span className="font-mono">100%</span>
      </div>
      <div
        className="w-full h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={`Вклад в дисперсию: ${shares.map((s) => `${s.label} ${s.varianceSharePct.toFixed(1)}%`).join(', ')}`}
      >
        {shares.map((item, idx) => (
          <div
            key={item.id}
            style={{ width: `${item.varianceSharePct}%` }}
            className={`${RSS_COLORS[idx].bar} h-full transition-all duration-200`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        {shares.map((item, idx) => (
          <div key={item.id} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <span className={`w-2 h-2 rounded-full ${RSS_COLORS[idx].dot}`} aria-hidden="true" />
            <span className="font-sans text-slate-600 dark:text-slate-400">{item.label}:</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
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
    const x0 = 54;
    const width = 620;
    const yBottom = 104;
    const yTop = 20;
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
      {/* Power Split Bar */}
      <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Баланс мощности в фидерном тракте
          </span>
          <div className="flex items-center gap-4 font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">
              Прошедшая: {formatMetrologyNumber(transmittedPct, 2)}%
            </span>
            <span className="text-rose-700 dark:text-rose-400">
              Отражённая: {formatMetrologyNumber(reflectedPct, 2)}%
            </span>
          </div>
        </div>
        <div
          className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800"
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

      {/* Standing Wave Voltage Envelope */}
      <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 mb-2">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Огибающая стоячей волны напряжения |U(z)| вдоль линии (длина 1 λ)
          </span>
          <span className="font-mono tabular-nums">
            U_max / U_min = {formatMetrologyNumber(vswr, 2)}
          </span>
        </div>

        <svg
          viewBox="0 0 740 126"
          className="w-full h-auto block"
          role="img"
          aria-label={`Огибающая стоячей волны при КСВН ${formatMetrologyNumber(vswr, 2)}`}
        >
          {/* Baseline */}
          <line
            x1="54"
            y1={waveGeometry.yBottom}
            x2="674"
            y2={waveGeometry.yBottom}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1"
          />
          {/* Vmax and Vmin reference levels */}
          <line
            x1="54"
            y1={waveGeometry.yMax}
            x2="674"
            y2={waveGeometry.yMax}
            className="stroke-blue-600/35 dark:stroke-sky-400/35"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <line
            x1="54"
            y1={waveGeometry.yMin}
            x2="674"
            y2={waveGeometry.yMin}
            className="stroke-amber-600/60 dark:stroke-amber-400/60"
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />

          {/* Shaded area under envelope */}
          <path
            d={waveGeometry.areaD}
            className="fill-blue-600/10 dark:fill-sky-400/10"
          />
          {/* Envelope curve */}
          <path
            d={waveGeometry.pathD}
            fill="none"
            className="stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="2.3"
          />

          {/* Distance ticks along line */}
          {[
            { frac: 0, label: '0' },
            { frac: 0.25, label: 'λ/4' },
            { frac: 0.5, label: 'λ/2' },
            { frac: 0.75, label: '3λ/4' },
            { frac: 1, label: 'λ' },
          ].map((t) => {
            const x = 54 + t.frac * 620;
            return (
              <g key={t.label}>
                <line
                  x1={x}
                  y1={waveGeometry.yBottom}
                  x2={x}
                  y2={waveGeometry.yBottom + 5}
                  className="stroke-slate-400 dark:stroke-slate-600"
                />
                <text
                  x={x}
                  y="121"
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono"
                >
                  {t.label}
                </text>
              </g>
            );
          })}

          <text
            x="46"
            y={waveGeometry.yMax + 4}
            textAnchor="end"
            className="fill-blue-700 dark:fill-sky-400 text-[10.5px] font-mono"
          >
            U_max
          </text>
          <text
            x="682"
            y={Math.min(waveGeometry.yBottom - 2, Math.max(waveGeometry.yMax + 14, waveGeometry.yMin + 4))}
            textAnchor="start"
            className="fill-amber-700 dark:fill-amber-400 text-[10.5px] font-mono"
          >
            U_min
          </text>
        </svg>
      </div>
    </div>
  );
};

/* ==========================================================================
   5. EMC Electric Field Strength Scale (dBµV/m)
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
  const minVal = 0;
  const maxVal = 160;
  const toX = (v: number) => 22 + ((Math.max(minVal, Math.min(maxVal, v)) - minVal) / (maxVal - minVal)) * 756;
  const pointerX = toX(fieldStrengthDbuvPerM);
  const status = useMemo(() => classifyEmcFieldLevel(fieldStrengthDbuvPerM), [fieldStrengthDbuvPerM]);
  const vPerMFmt = formatMetricWithPrefix(fieldStrengthVPerM, 'В/м');

  return (
    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          Шкала напряжённости поля E и пороги ЭМС (0 … 160 дБмкВ/м)
        </span>
        <span className={`font-medium ${EMC_TONE_CLASSES[status.tone]}`}>
          {status.label}
        </span>
      </div>

      <svg
        viewBox="0 0 800 96"
        className="w-full h-auto block"
        role="img"
        aria-label={`Напряжённость поля ${formatMetrologyNumber(fieldStrengthDbuvPerM, 1)} дБмкВ/м (${vPerMFmt.formatted} ${vPerMFmt.unit})`}
      >
        {/* Zone bands */}
        <rect x={toX(0)} y="34" width={toX(47) - toX(0)} height="10" rx="5" className="fill-emerald-500/30 dark:fill-emerald-500/25" />
        <rect x={toX(47)} y="34" width={toX(80) - toX(47)} height="10" className="fill-blue-600/25 dark:fill-sky-400/25" />
        <rect x={toX(80)} y="34" width={toX(129.5) - toX(80)} height="10" className="fill-amber-500/35 dark:fill-amber-400/30" />
        <rect x={toX(129.5)} y="34" width={toX(160) - toX(129.5)} height="10" rx="5" className="fill-rose-500/35 dark:fill-rose-500/35" />

        {/* Active bar */}
        <rect
          x={toX(0)}
          y="36"
          width={Math.max(4, pointerX - toX(0))}
          height="6"
          rx="3"
          className="fill-blue-700 dark:fill-sky-400"
        />

        {/* EMC landmarks */}
        {EMC_FIELD_LANDMARKS.map((lm, idx) => {
          const x = toX(lm.dbuvPerM);
          const top = idx % 2 === 0;
          return (
            <g key={lm.label}>
              <line
                x1={x}
                y1={top ? 24 : 30}
                x2={x}
                y2="52"
                className="stroke-slate-400/70 dark:stroke-slate-600"
                strokeWidth="1"
              />
              <text
                x={x}
                y={top ? 17 : 86}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-300 text-[10.5px] font-sans"
              >
                {lm.label}
              </text>
              <text
                x={x}
                y="67"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {lm.dbuvPerM.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Active pointer */}
        <circle
          cx={pointerX}
          cy="39"
          r="6.5"
          className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
          strokeWidth="2.5"
        />
      </svg>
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
  // Map dBm on a shared dynamic bar (-60..+80 dBm) so relative drop is visually clear
  const minDb = Math.min(-20, Math.floor((avgPowerDbm - 10) / 10) * 10);
  const maxDb = Math.max(peakPowerDbm + 5, minDb + 40);
  const span = Math.max(10, maxDb - minDb);
  const peakPct = Math.max(6, Math.min(100, ((peakPowerDbm - minDb) / span) * 100));
  const avgPct = Math.max(4, Math.min(100, ((avgPowerDbm - minDb) / span) * 100));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
      {/* Logarithmic Peak vs Avg Comparison */}
      <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Пиковая и средняя мощность
          </span>
          <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
            Δ = {formatSignedDb(dutyCycleDb, 2)} дБ
          </span>
        </div>

        <div className="space-y-2">
          <div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums mb-1">
              <span className="font-sans text-slate-600 dark:text-slate-400">Пиковая P_пик</span>
              <span className="text-slate-900 dark:text-slate-100">
                {formatSignedDb(peakPowerDbm, 1)} дБм ({peakFmt.formatted} {peakFmt.unit})
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${peakPct}%` }}
                className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums mb-1">
              <span className="font-sans text-slate-600 dark:text-slate-400">Средняя P_ср</span>
              <span className="text-slate-900 dark:text-slate-100">
                {formatSignedDb(avgPowerDbm, 1)} дБм ({avgFmt.formatted} {avgFmt.unit})
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${avgPct}%` }}
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Duty Cycle Active vs Pause Time Split */}
      <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3.5 flex flex-col justify-between space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Доля излучения в периоде T
          </span>
          <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
            D = {formatMetrologyNumber(dutyCyclePct, 2)}%
          </span>
        </div>

        <div className="space-y-2">
          <div
            className="w-full h-5 rounded-md overflow-hidden flex border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800"
            role="img"
            aria-label={`Импульс занимает ${formatMetrologyNumber(dutyCyclePct, 2)}% периода, пауза ${formatMetrologyNumber(100 - dutyCyclePct, 2)}%`}
          >
            <div
              style={{ width: `${Math.max(1.5, Math.min(100, dutyCyclePct))}%` }}
              className="bg-blue-700 dark:bg-sky-400 h-full transition-all duration-200"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>Импульс τ: {formatMetrologyNumber(dutyCyclePct, 2)}%</span>
            <span>Пауза: {formatMetrologyNumber(Math.max(0, 100 - dutyCyclePct), 2)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
