import React, { useMemo } from 'react';
import {
  EMC_FIELD_LANDMARKS_BY_LANG,
  calculateRssVarianceShares,
  classifyEmcFieldLevel,
  classifyRfPowerLevel,
  sampleStandingWaveEnvelope,
} from '../utils/visualizations';
import {
  SParameterResult,
  formatMetricWithPrefix,
  formatMetrologyNumber,
  formatSignedDb,
} from '../utils/metrology';
import { useLang } from '../context/I18nContext';
import { MathText } from './MathText';

/* ==========================================================================
   1. RF Power Level Scale & Optional Sine-Wave Voltage Diagram
   ========================================================================== */

const ZONE_TONE_CLASSES = {
  slate: 'text-slate-600 dark:text-slate-300',
  sky: 'text-sky-700 dark:text-sky-400',
  blue: 'text-blue-700 dark:text-sky-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
} as const;

export const RfLevelScale: React.FC<{ dbm: number }> = ({ dbm }) => {
  const { lang, tr } = useLang();
  const clampedDbm = Math.max(-120, Math.min(60, dbm));
  const pointerPct = ((clampedDbm + 120) / 180) * 100;
  const summary = useMemo(() => classifyRfPowerLevel(dbm, lang), [dbm, lang]);

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr('Орієнтир рівня сигналу', 'Ориентир уровня сигнала')}
        </span>
        <span className={`text-xs font-medium ${ZONE_TONE_CLASSES[summary.tone]}`}>
          {summary.zoneLabel}
        </span>
      </div>

      {/* Clean Logarithmic Gauge Track */}
      <div className="space-y-1.5 pt-1">
        <div
          className="relative h-4 rounded-full bg-slate-200 dark:bg-slate-800"
          role="img"
          aria-label={tr(
            `Шкала потужності: ${formatSignedDb(dbm)} дБм, найближчий орієнтир ${summary.nearestBenchmark.shortLabel}`,
            `Шкала мощности: ${formatSignedDb(dbm)} дБм, ближайший ориентир ${summary.nearestBenchmark.shortLabel}`
          )}
        >
          <div className="absolute inset-0 rounded-full overflow-hidden flex">
            <div style={{ width: '16.67%' }} className="bg-slate-300/80 dark:bg-slate-700/80 h-full" />
            <div style={{ width: '33.33%' }} className="bg-sky-400/35 dark:bg-sky-500/25 h-full" />
            <div style={{ width: '27.78%' }} className="bg-blue-600/30 dark:bg-blue-500/30 h-full" />
            <div style={{ width: '11.11%' }} className="bg-amber-500/40 dark:bg-amber-400/30 h-full" />
            <div style={{ width: '11.11%' }} className="bg-rose-500/40 dark:bg-rose-500/35 h-full" />
          </div>

          <div
            style={{ width: `${Math.max(2, pointerPct)}%` }}
            className="absolute left-0 top-0.5 bottom-0.5 rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200"
          />

          <div
            style={{ left: `${pointerPct}%` }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-blue-700 dark:bg-sky-400 border-2 border-white dark:border-slate-900 shadow-sm transition-all duration-200"
          />
        </div>

        <div className="relative h-4 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span className="absolute left-0">−120</span>
          <span className="absolute left-1/3 -translate-x-1/2">−60</span>
          <span className="absolute left-2/3 -translate-x-1/2 font-semibold text-slate-800 dark:text-slate-100">
            0 дБм
          </span>
          <span className="absolute right-0">+60</span>
        </div>
      </div>

      {/* Single Calm Nearest Benchmark Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
        <span>
          {tr('Найближчий орієнтир:', 'Ближайший ориентир:')}{' '}
          <strong className="font-semibold text-slate-900 dark:text-slate-50">
            {summary.nearestBenchmark.shortLabel}
          </strong>{' '}
          <span className="text-slate-500 dark:text-slate-400">
            ({summary.nearestBenchmark.dbm > 0 ? `+${summary.nearestBenchmark.dbm}` : summary.nearestBenchmark.dbm} дБм)
          </span>
        </span>
        <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
          Δ = {formatSignedDb(summary.deltaFromNearestDb, 1)} дБ
        </span>
      </div>
    </div>
  );
};

interface RfVoltageSineDiagramProps {
  vRms: number;
  vPeak: number;
  vPp: number;
  impedanceOhm: number;
}

export const RfVoltageSineDiagram: React.FC<RfVoltageSineDiagramProps> = ({
  vRms,
  vPeak,
  vPp,
  impedanceOhm,
}) => {
  const { tr } = useLang();
  const vPeakFmt = formatMetricWithPrefix(vPeak, 'В');
  const vRmsFmt = formatMetricWithPrefix(vRms, 'В');
  const vPpFmt = formatMetricWithPrefix(vPp, 'В');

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

  const rmsY = 88 - 56 * Math.SQRT1_2;
  const peakSub = tr('пік', 'пик');

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr(`Синусоїдальна напруга (${impedanceOhm} Ом)`, `Синусоидальное напряжение (${impedanceOhm} Ом)`)}
        </span>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <MathText text={tr('U_пік = √2·U_СКЗ · U_pp = 2√2·U_СКЗ', 'U_пик = √2·U_СКЗ · U_pp = 2√2·U_СКЗ')} />
        </span>
      </div>

      <svg
        viewBox="0 0 420 172"
        className="w-full h-40 sm:h-44 block"
        role="img"
        aria-label={tr(
          `Синусоїда напруги: амплітуда ${vPeakFmt.formatted} ${vPeakFmt.unit}, СКЗ ${vRmsFmt.formatted} ${vRmsFmt.unit}, розмах ${vPpFmt.formatted} ${vPpFmt.unit}`,
          `Синусоида напряжения: амплитуда ${vPeakFmt.formatted} ${vPeakFmt.unit}, СКЗ ${vRmsFmt.formatted} ${vRmsFmt.unit}, размах ${vPpFmt.formatted} ${vPpFmt.unit}`
        )}
      >
        <line x1="42" y1="88" x2="388" y2="88" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.25" />
        <text x="34" y="92" textAnchor="end" className="fill-slate-500 dark:fill-slate-400 text-[13px] font-mono">
          0 В
        </text>

        <line x1="42" y1="32" x2="388" y2="32" className="stroke-blue-600/40 dark:stroke-sky-400/40" strokeWidth="1.25" strokeDasharray="4 4" />
        <text x="34" y="36" textAnchor="end" className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-semibold">
          +U<tspan dy="3" fontSize="9">{peakSub}</tspan>
        </text>

        <line x1="42" y1="144" x2="388" y2="144" className="stroke-slate-300/80 dark:stroke-slate-700/80" strokeWidth="1.25" strokeDasharray="4 4" />
        <text x="34" y="148" textAnchor="end" className="fill-slate-500 dark:fill-slate-400 text-[12px] font-mono">
          −U<tspan dy="3" fontSize="9">{peakSub}</tspan>
        </text>

        <line x1="42" y1={rmsY} x2="388" y2={rmsY} className="stroke-amber-600 dark:stroke-amber-400" strokeWidth="2" strokeDasharray="7 4" />
        <text x="388" y="18" textAnchor="end" className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold">
          --- U<tspan dy="3" fontSize="9">СКЗ</tspan>
          <tspan dy="-3"> (0,707·U</tspan>
          <tspan dy="3" fontSize="9">{peakSub}</tspan>
          <tspan dy="-3">)</tspan>
        </text>

        <path d={sinePath} fill="none" className="stroke-blue-700 dark:stroke-sky-400" strokeWidth="3.2" strokeLinecap="round" />

        <line x1="398" y1="32" x2="398" y2="144" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
        <line x1="392" y1="32" x2="404" y2="32" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
        <line x1="392" y1="144" x2="404" y2="144" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth="1.6" />
      </svg>

      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
          <div className="text-xs text-blue-700 dark:text-sky-400 font-medium">
            <MathText text={tr('Амплітуда U_пік', 'Амплитуда U_пик')} />
          </div>
          <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            <MathText text={vPeakFmt.formatted} /> {vPeakFmt.unit}
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
          <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
            <MathText text="СКЗ U_СКЗ" />
          </div>
          <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            <MathText text={vRmsFmt.formatted} /> {vRmsFmt.unit}
          </div>
        </div>
        <div className="rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">
            <MathText text={tr('Розмах U_pp', 'Размах U_pp')} />
          </div>
          <div className="text-sm sm:text-base font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
            <MathText text={vPpFmt.formatted} /> {vPpFmt.unit}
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
  const { tr } = useLang();
  const absLower = Math.abs(lowerPct);
  const absUpper = Math.abs(upperPct);
  const maxSpan = Math.max(absLower, absUpper, 1);
  const leftWidthPct = Math.max(4, Math.min(100, (absLower / maxSpan) * 100));
  const rightWidthPct = Math.max(4, Math.min(100, (absUpper / maxSpan) * 100));

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
        {tr('Асиметрія меж допуску навколо номіналу (0%)', 'Асимметрия границ допуска вокруг номинала (0%)')}
      </div>

      <div className="flex items-center justify-between text-sm font-mono tabular-nums font-semibold">
        <span className="text-amber-700 dark:text-amber-400">
          {formatMetrologyNumber(lowerPct, 2)}%
        </span>
        <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
          {tr('0% (номінал)', '0% (номинал)')}
        </span>
        <span className="text-blue-700 dark:text-sky-400">
          +{formatMetrologyNumber(upperPct, 2)}%
        </span>
      </div>

      <div
        className="grid grid-cols-2 items-center gap-0 h-7 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-hidden relative"
        role="img"
        aria-label={tr(
          `Діаграма асиметрії допуску: нижня межа ${formatMetrologyNumber(lowerPct, 2)}%, верхня межа +${formatMetrologyNumber(upperPct, 2)}%`,
          `Диаграмма асимметрии допуска: нижняя граница ${formatMetrologyNumber(lowerPct, 2)}%, верхняя граница +${formatMetrologyNumber(upperPct, 2)}%`
        )}
      >
        <div className="h-full flex justify-end border-r-2 border-slate-800 dark:border-slate-100">
          <div style={{ width: `${leftWidthPct}%` }} className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-200" />
        </div>
        <div className="h-full flex justify-start">
          <div style={{ width: `${rightWidthPct}%` }} className="h-full bg-blue-600 dark:bg-sky-400 transition-all duration-200" />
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
  const { tr } = useLang();
  const shares = useMemo(
    () =>
      calculateRssVarianceShares([
        { id: 'u1', label: tr('Прилад u_1', 'Прибор u_1'), valuePct: u1 },
        { id: 'u2', label: tr('Еталон u_2', 'Эталон u_2'), valuePct: u2 },
        { id: 'u3', label: tr('Неузгодж. u_3', 'Рассоглас. u_3'), valuePct: u3 },
      ]),
    [u1, u2, u3, tr]
  );

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
        <span>
          <MathText text={tr('Внесок у сумарну дисперсію (u_i^2 / u_c^2)', 'Вклад в суммарную дисперсию (u_i^2 / u_c^2)')} />
        </span>
        <span className="font-mono text-slate-500 dark:text-slate-400">100%</span>
      </div>
      <div
        className="w-full h-6 rounded-lg overflow-hidden flex bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={tr(
          `Внесок у дисперсію: ${shares.map((s) => `${s.label} ${s.varianceSharePct.toFixed(1)}%`).join(', ')}`,
          `Вклад в дисперсию: ${shares.map((s) => `${s.label} ${s.varianceSharePct.toFixed(1)}%`).join(', ')}`
        )}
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        {shares.map((item, idx) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-md bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${RSS_COLORS[idx].dot}`} aria-hidden="true" />
              <span>
                <MathText text={item.label} />
              </span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {item.varianceSharePct.toFixed(1).replace('.', ',')}%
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

export const VswrPowerBar: React.FC<{ transmittedPct: number; reflectedPct: number }> = ({
  transmittedPct,
  reflectedPct,
}) => {
  const { tr } = useLang();
  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2.5">
      <div className="flex items-center justify-between text-xs sm:text-sm font-mono tabular-nums font-semibold">
        <span className="text-emerald-700 dark:text-emerald-400">
          {tr('Пройшло в навантаження:', 'Прошло в нагрузку:')} {formatMetrologyNumber(transmittedPct, 2)}%
        </span>
        <span className="text-rose-700 dark:text-rose-400">
          {tr('Відбилось:', 'Отразилось:')} {formatMetrologyNumber(reflectedPct, 2)}%
        </span>
      </div>
      <div
        className="w-full h-5 rounded-lg overflow-hidden flex bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={tr(
          `Прохідна потужність ${formatMetrologyNumber(transmittedPct, 2)}%, відбита ${formatMetrologyNumber(reflectedPct, 2)}%`,
          `Прошедшая мощность ${formatMetrologyNumber(transmittedPct, 2)}%, отражённая ${formatMetrologyNumber(reflectedPct, 2)}%`
        )}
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
  );
};

export const VswrStandingWaveDiagram: React.FC<{ vswr: number; gamma: number }> = ({
  vswr,
  gamma,
}) => {
  const { tr } = useLang();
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
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr('Стояча хвиля напруги |U(z)| вздовж лінії', 'Стоячая волна напряжения |U(z)| вдоль линии')}
        </span>
        <span className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
          <MathText text={`U_max / U_min = ${formatMetrologyNumber(vswr, 2)}`} />
        </span>
      </div>

      <svg
        viewBox="0 0 420 172"
        className="w-full h-44 sm:h-48 block"
        role="img"
        aria-label={tr(
          `Обвідна стоячої хвилі при КСХН ${formatMetrologyNumber(vswr, 2)}`,
          `Огибающая стоячей волны при КСВН ${formatMetrologyNumber(vswr, 2)}`
        )}
      >
        <line x1="46" y1={waveGeometry.yBottom} x2="374" y2={waveGeometry.yBottom} className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.25" />
        <line x1="46" y1={waveGeometry.yMax} x2="374" y2={waveGeometry.yMax} className="stroke-blue-600/40 dark:stroke-sky-400/40" strokeWidth="1.25" strokeDasharray="4 3" />
        <line x1="46" y1={waveGeometry.yMin} x2="374" y2={waveGeometry.yMin} className="stroke-amber-600/80 dark:stroke-amber-400/80" strokeWidth="1.6" strokeDasharray="5 4" />
        <path d={waveGeometry.areaD} className="fill-blue-600/12 dark:fill-sky-400/14" />
        <path d={waveGeometry.pathD} fill="none" className="stroke-blue-700 dark:stroke-sky-400" strokeWidth="3.2" />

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
              <line x1={x} y1={waveGeometry.yBottom} x2={x} y2={waveGeometry.yBottom + 6} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.25" />
              <text x={x} y="163" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[13px] font-mono">
                {t.label}
              </text>
            </g>
          );
        })}

        <text x="40" y={waveGeometry.yMax + 4} textAnchor="end" className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-semibold">
          U<tspan dy="3" fontSize="9">max</tspan>
        </text>
        <text
          x="380"
          y={Math.min(waveGeometry.yBottom - 4, Math.max(waveGeometry.yMax + 18, waveGeometry.yMin + 4))}
          textAnchor="start"
          className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-semibold"
        >
          U<tspan dy="3" fontSize="9">min</tspan>
        </text>
      </svg>
    </div>
  );
};

/* ==========================================================================
   4B. Full 2-Port S-Parameters Flow Diagram (S11, S21, S12, S22)
   ========================================================================== */

interface SParametersFlowDiagramProps {
  s11Db: number;
  s21Db: number;
  s12Db: number;
  s22Db: number;
  result: SParameterResult;
}

export const SParametersFlowDiagram: React.FC<SParametersFlowDiagramProps> = ({
  s11Db,
  s21Db,
  s12Db,
  s22Db,
  result,
}) => {
  const { tr } = useLang();

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr(
            'Схема двополюсника: S₁₁, S₂₁, S₁₂, S₂₂',
            'Схема четырёхполюсника: S₁₁, S₂₁, S₁₂, S₂₂'
          )}
        </span>
        <span className="text-xs font-mono font-semibold text-blue-700 dark:text-sky-400">
          {result.isActive
            ? tr('Активний пристрій (підсилення)', 'Активное устройство (усиление)')
            : tr('Пасивний тракт / середовище', 'Пассивный тракт / среда')}
        </span>
      </div>

      <svg
        viewBox="0 0 640 238"
        className="w-full h-52 sm:h-56 block"
        role="img"
        aria-label={tr(
          `Діаграма S-параметрів: S11 ${formatSignedDb(s11Db, 1)} дБ, S21 ${formatSignedDb(s21Db, 1)} дБ, S12 ${formatSignedDb(s12Db, 1)} дБ, S22 ${formatSignedDb(s22Db, 1)} дБ`,
          `Диаграмма S-параметров: S11 ${formatSignedDb(s11Db, 1)} дБ, S21 ${formatSignedDb(s21Db, 1)} дБ, S12 ${formatSignedDb(s12Db, 1)} дБ, S22 ${formatSignedDb(s22Db, 1)} дБ`
        )}
      >
        <defs>
          <marker id="sp-arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-blue-700 dark:fill-sky-400" />
          </marker>
          <marker id="sp-arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-amber-600 dark:fill-amber-400" />
          </marker>
          <marker id="sp-arrow-rose" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-rose-600 dark:fill-rose-400" />
          </marker>
        </defs>

        {/* Port 1 Block */}
        <rect x="18" y="84" width="96" height="72" rx="10" className="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.8" />
        <text x="66" y="114" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-sans font-bold">
          {tr('ПОРТ 1', 'ПОРТ 1')}
        </text>
        <text x="66" y="134" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono">
          {tr('Вхід (TX)', 'Вход (TX)')}
        </text>

        {/* DUT Central Block */}
        <rect x="224" y="68" width="192" height="104" rx="12" className="fill-blue-50/70 dark:fill-slate-900 stroke-blue-700 dark:stroke-sky-400" strokeWidth="2.2" />
        <text x="320" y="106" textAnchor="middle" className="fill-slate-900 dark:fill-slate-50 text-[13px] font-sans font-bold">
          {tr('ПРИСТРІЙ / ТРАКТ', 'УСТРОЙСТВО / ТРАКТ')}
        </text>
        <text x="320" y="128" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[11px] font-mono">
          DUT (2-port, 50 Ом)
        </text>
        <text x="320" y="150" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[11px] font-mono font-semibold">
          {result.isReciprocal
            ? tr('Взаємний (S₂₁ ≈ S₁₂)', 'Взаимный (S₂₁ ≈ S₁₂)')
            : tr('Невзаємний (S₂₁ ≠ S₁₂)', 'Невзаимный (S₂₁ ≠ S₁₂)')}
        </text>

        {/* Port 2 Block */}
        <rect x="526" y="84" width="96" height="72" rx="10" className="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.8" />
        <text x="574" y="114" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-sans font-bold">
          {tr('ПОРТ 2', 'ПОРТ 2')}
        </text>
        <text x="574" y="134" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono">
          {tr('Вихід (RX)', 'Выход (RX)')}
        </text>

        {/* Connection lines */}
        <line x1="114" y1="120" x2="224" y2="120" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="2" />
        <line x1="416" y1="120" x2="526" y2="120" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="2" />

        {/* S21 Forward Transmission Arc (Top, Port 1 -> Port 2) */}
        <path
          d="M 66 78 Q 320 6 574 78"
          fill="none"
          className="stroke-blue-700 dark:stroke-sky-400"
          strokeWidth="2.8"
          markerEnd="url(#sp-arrow-blue)"
        />
        <text x="320" y="24" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-bold">
          S₂₁ = {formatSignedDb(s21Db, 1)} дБ ({tr('пряма передача', 'прямая передача')})
        </text>

        {/* S12 Reverse Transmission Arc (Bottom, Port 2 -> Port 1) */}
        <path
          d="M 574 162 Q 320 232 66 162"
          fill="none"
          className="stroke-amber-600 dark:stroke-amber-400"
          strokeWidth="2.4"
          strokeDasharray="6 3"
          markerEnd="url(#sp-arrow-amber)"
        />
        <text x="320" y="222" textAnchor="middle" className="fill-amber-700 dark:fill-amber-400 text-[12px] font-mono font-bold">
          S₁₂ = {formatSignedDb(s12Db, 1)} дБ ({tr('зворотна розвʼязка', 'обратная развязка')})
        </text>

        {/* S11 Input Reflection Loop (Left) */}
        <path
          d="M 216 112 C 194 84, 144 84, 124 112"
          fill="none"
          className="stroke-rose-600 dark:stroke-rose-400"
          strokeWidth="2.2"
          markerEnd="url(#sp-arrow-rose)"
        />
        <text x="169" y="83" textAnchor="middle" className="fill-rose-700 dark:fill-rose-400 text-[11px] font-mono font-bold">
          S₁₁ = {formatSignedDb(s11Db, 1)} дБ
        </text>

        {/* S22 Output Reflection Loop (Right) */}
        <path
          d="M 424 112 C 446 84, 496 84, 516 112"
          fill="none"
          className="stroke-rose-600 dark:stroke-rose-400"
          strokeWidth="2.2"
          markerEnd="url(#sp-arrow-rose)"
        />
        <text x="471" y="83" textAnchor="middle" className="fill-rose-700 dark:fill-rose-400 text-[11px] font-mono font-bold">
          S₂₂ = {formatSignedDb(s22Db, 1)} дБ
        </text>
      </svg>

      {/* Power Balance Bar for Passive Networks */}
      {!result.isActive ? (
        <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>{tr('Баланс потужності пасивного тракту (Порт 1 → Порт 2)', 'Баланс мощности пассивного тракта (Порт 1 → Порт 2)')}</span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              <MathText text="|S_11|^2 + |S_21|^2 + L = 100%" />
            </span>
          </div>
          <div className="w-full h-5 rounded-lg overflow-hidden flex bg-slate-200 dark:bg-slate-800">
            <div
              style={{ width: `${Math.min(100, result.transmittedPowerPct)}%` }}
              className="bg-emerald-600 dark:bg-emerald-400 h-full transition-all duration-200"
            />
            <div
              style={{ width: `${Math.min(100, result.reflectedPowerPct)}%` }}
              className="bg-rose-500 dark:bg-rose-400 h-full transition-all duration-200"
            />
            <div
              style={{ width: `${Math.min(100, result.absorbedPowerPct)}%` }}
              className="bg-slate-500 dark:bg-slate-400 h-full transition-all duration-200"
            />
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">
              {tr('Пройшло:', 'Прошло:')} {formatMetrologyNumber(result.transmittedPowerPct, 1)}%
            </span>
            <span className="text-rose-700 dark:text-rose-400 text-center">
              {tr('Відбилось:', 'Отразилось:')} {formatMetrologyNumber(result.reflectedPowerPct, 1)}%
            </span>
            <span className="text-slate-600 dark:text-slate-300 text-right">
              {tr('Поглинулось:', 'Поглотилось:')} {formatMetrologyNumber(result.absorbedPowerPct, 1)}%
            </span>
          </div>
        </div>
      ) : (
        <div className="text-xs text-blue-800 dark:text-sky-300 bg-blue-50/70 dark:bg-sky-950/35 border border-blue-200/80 dark:border-sky-800/60 rounded-lg px-3.5 py-2.5">
          <MathText
            text={tr(
              `Активний режим: |S_11|^2 + |S_21|^2 = ${formatMetrologyNumber(result.passivitySum, 2)} > 1. Пристрій підсилює вхідний сигнал у ${formatMetrologyNumber(result.transmittedPowerPct / 100, 1)} разів за потужністю (${formatSignedDb(result.forwardGainDb, 2)} дБ).`,
              `Активный режим: |S_11|^2 + |S_21|^2 = ${formatMetrologyNumber(result.passivitySum, 2)} > 1. Устройство усиливает входной сигнал в ${formatMetrologyNumber(result.transmittedPowerPct / 100, 1)} раз по мощности (${formatSignedDb(result.forwardGainDb, 2)} дБ).`
            )}
          />
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   4C. Visual Friis Link & Antenna Geometry Schematic
   ========================================================================== */

interface FriisLinkSchematicProps {
  eirpDbm: number;
  fsplDb: number;
  rxPowerDbm: number;
  fresnelRadiusM: number;
  farFieldM: number;
  wavelengthM: number;
}

export const FriisLinkSchematic: React.FC<FriisLinkSchematicProps> = ({
  eirpDbm,
  fsplDb,
  rxPowerDbm,
  fresnelRadiusM,
  farFieldM,
  wavelengthM,
}) => {
  const { tr } = useLang();
  const wlFmt = formatMetricWithPrefix(wavelengthM, 'м');

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr('Схема радіолінії: ЕІВП, зона Френеля і дальня зона', 'Схема радиолинии: ЭИИМ, зона Френеля и дальняя зона')}
        </span>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          λ = <MathText text={wlFmt.formatted} /> {wlFmt.unit}
        </span>
      </div>

      <svg
        viewBox="0 0 640 166"
        className="w-full h-36 sm:h-40 block"
        role="img"
        aria-label={tr(
          `Схема радіолінії: ЕІВП ${formatSignedDb(eirpDbm, 1)} дБм, втрати простору ${formatMetrologyNumber(fsplDb, 1)} дБ, прийом ${formatSignedDb(rxPowerDbm, 1)} дБм`,
          `Схема радиолинии: ЭИИМ ${formatSignedDb(eirpDbm, 1)} дБм, потери пространства ${formatMetrologyNumber(fsplDb, 1)} дБ, приём ${formatSignedDb(rxPowerDbm, 1)} дБм`
        )}
      >
        {/* TX Antenna Tower/Horn */}
        <rect x="20" y="54" width="96" height="58" rx="8" className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-sky-400" strokeWidth="1.8" />
        <text x="68" y="78" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-sans font-bold">
          {tr('ПЕРЕДАВАЧ', 'ПЕРЕДАТЧИК')}
        </text>
        <text x="68" y="98" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[11px] font-mono font-semibold">
          {formatSignedDb(eirpDbm, 1)} дБм
        </text>
        <polygon points="116,74 146,56 146,110 116,92" className="fill-blue-100/80 dark:fill-sky-950/70 stroke-blue-700 dark:stroke-sky-400" strokeWidth="1.8" />

        {/* 1st Fresnel Zone Ellipse */}
        <ellipse cx="320" cy="83" rx="170" ry="44" fill="none" className="stroke-sky-500/70 dark:stroke-sky-400/60" strokeWidth="1.5" strokeDasharray="5 4" />
        <line x1="146" y1="83" x2="494" y2="83" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" strokeDasharray="3 3" />

        {/* Fresnel Radius vertical dimension */}
        <line x1="320" y1="39" x2="320" y2="83" className="stroke-sky-600 dark:stroke-sky-400" strokeWidth="1.5" />
        <text x="320" y="28" textAnchor="middle" className="fill-sky-700 dark:fill-sky-300 text-[11px] font-mono font-semibold">
          {tr('1-ша зона Френеля', '1-я зона Френеля')}: r₁ = {formatMetrologyNumber(fresnelRadiusM, 2)} м
        </text>

        {/* FSPL loss label in center */}
        <rect x="242" y="93" width="156" height="26" rx="6" className="fill-white/95 dark:fill-slate-950/95 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.1" />
        <text x="320" y="110" textAnchor="middle" className="fill-rose-700 dark:fill-rose-400 text-[11px] font-mono font-semibold">
          −FSPL = {formatMetrologyNumber(fsplDb, 1)} дБ
        </text>

        {/* Far-Field Zone Marker */}
        <line x1="196" y1="42" x2="196" y2="128" className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="1.5" strokeDasharray="3 3" />
        <text x="196" y="148" textAnchor="middle" className="fill-emerald-700 dark:fill-emerald-400 text-[10.5px] font-mono font-semibold">
          Rдз = {formatMetrologyNumber(farFieldM, 2)} м (2D²/λ)
        </text>

        {/* RX Antenna */}
        <polygon points="494,56 524,74 524,92 494,110" className="fill-emerald-100/80 dark:fill-emerald-950/70 stroke-emerald-700 dark:stroke-emerald-400" strokeWidth="1.8" />
        <rect x="524" y="54" width="96" height="58" rx="8" className="fill-white dark:fill-slate-900 stroke-emerald-700 dark:stroke-emerald-400" strokeWidth="1.8" />
        <text x="572" y="78" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-sans font-bold">
          {tr('ПРИЙМАЧ', 'ПРИЁМНИК')}
        </text>
        <text x="572" y="98" textAnchor="middle" className="fill-emerald-700 dark:fill-emerald-400 text-[11px] font-mono font-semibold">
          {formatSignedDb(rxPowerDbm, 1)} дБм
        </text>
      </svg>
    </div>
  );
};

/* ==========================================================================
   4D. Visual Antenna Factor (AF) Schematic: E-Field -> Antenna -> Receiver
   ========================================================================== */

interface AntennaFactorSchematicProps {
  fieldDbuvPerM: number;
  afDbPerM: number;
  rxDbuv: number;
  z0: number;
}

export const AntennaFactorSchematic: React.FC<AntennaFactorSchematicProps> = ({
  fieldDbuvPerM,
  afDbPerM,
  rxDbuv,
  z0,
}) => {
  const { tr } = useLang();

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span className="font-semibold text-slate-800 dark:text-slate-100">
          {tr('Як працює фактор антени (AF): перетворення поля в напругу', 'Как работает фактор антенны (AF): перевод поля в напряжение')}
        </span>
        <span className="font-mono text-xs text-blue-700 dark:text-sky-400 font-semibold">
          <MathText text="E = U_пр + AF" />
        </span>
      </div>

      <svg
        viewBox="0 0 640 132"
        className="w-full h-28 sm:h-32 block"
        role="img"
        aria-label={tr(
          `Поле ${formatMetrologyNumber(fieldDbuvPerM, 1)} дБмкВ/м через антену з AF ${formatMetrologyNumber(afDbPerM, 1)} дБ/м створює ${formatMetrologyNumber(rxDbuv, 1)} дБмкВ на вході приймача`,
          `Поле ${formatMetrologyNumber(fieldDbuvPerM, 1)} дБмкВ/м через антенну с AF ${formatMetrologyNumber(afDbPerM, 1)} дБ/м создаёт ${formatMetrologyNumber(rxDbuv, 1)} дБмкВ на входе приёмника`
        )}
      >
        {/* Incoming EM Wavefronts */}
        {[34, 62, 90].map((x) => (
          <path
            key={x}
            d={`M ${x} 24 Q ${x + 14} 66 ${x} 108`}
            fill="none"
            className="stroke-blue-600/75 dark:stroke-sky-400/75"
            strokeWidth="2.2"
          />
        ))}
        <text x="64" y="124" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[11px] font-mono font-semibold">
          E = {formatMetrologyNumber(fieldDbuvPerM, 1)} дБмкВ/м
        </text>

        {/* Antenna Symbol + AF Box */}
        <line x1="120" y1="66" x2="188" y2="66" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.8" strokeDasharray="4 3" />
        <rect x="188" y="24" width="214" height="84" rx="10" className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-sky-400" strokeWidth="2" />
        <text x="295" y="50" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-sans font-bold">
          {tr('ВИМІРЮВАЛЬНА АНТЕНА', 'ИЗМЕРИТЕЛЬНАЯ АНТЕННА')}
        </text>
        <text x="295" y="72" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[12.5px] font-mono font-bold">
          AF = {formatMetrologyNumber(afDbPerM, 2)} дБ/м
        </text>
        <text x="295" y="94" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono">
          {tr('Коефіцієнт калібрування', 'Коэффициент калибровки')} ({z0} Ом)
        </text>

        {/* Coax to Receiver */}
        <line x1="402" y1="66" x2="462" y2="66" className="stroke-slate-600 dark:stroke-slate-300" strokeWidth="2.8" />

        {/* Receiver Box */}
        <rect x="462" y="28" width="158" height="76" rx="10" className="fill-white dark:fill-slate-900 stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="2" />
        <text x="541" y="54" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[11.5px] font-sans font-bold">
          {tr('ПРИЙМАЧ ЕМС', 'ПРИЁМНИК ЭМС')}
        </text>
        <text x="541" y="78" textAnchor="middle" className="fill-emerald-700 dark:fill-emerald-400 text-[12.5px] font-mono font-bold">
          Uпр = {formatMetrologyNumber(rxDbuv, 1)} дБмкВ
        </text>
      </svg>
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
  const { lang, tr } = useLang();
  const pointerPct = Math.max(0, Math.min(100, (fieldStrengthDbuvPerM / 160) * 100));
  const status = useMemo(
    () => classifyEmcFieldLevel(fieldStrengthDbuvPerM, lang),
    [fieldStrengthDbuvPerM, lang]
  );
  const vPerMFmt = formatMetricWithPrefix(fieldStrengthVPerM, 'В/м');
  const landmarks = EMC_FIELD_LANDMARKS_BY_LANG[lang];

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr('Шкала напруженості поля E та пороги ЕМС', 'Шкала напряжённости поля E и пороги ЭМС')}
        </span>
        <span className={`text-xs sm:text-sm font-medium ${EMC_TONE_CLASSES[status.tone]}`}>
          {status.label}
        </span>
      </div>

      <div className="space-y-2 pt-1">
        <div
          className="relative h-5 rounded-full bg-slate-200 dark:bg-slate-800"
          role="img"
          aria-label={tr(
            `Напруженість поля ${formatMetrologyNumber(fieldStrengthDbuvPerM, 1)} дБмкВ/м (${vPerMFmt.formatted} ${vPerMFmt.unit})`,
            `Напряжённость поля ${formatMetrologyNumber(fieldStrengthDbuvPerM, 1)} дБмкВ/м (${vPerMFmt.formatted} ${vPerMFmt.unit})`
          )}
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

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {landmarks.map((lm) => {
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
  const { tr } = useLang();
  const peakFmt = formatMetricWithPrefix(peakPowerW, 'Вт');
  const avgFmt = formatMetricWithPrefix(avgPowerW, 'Вт');
  const minDb = Math.min(-20, Math.floor((avgPowerDbm - 10) / 10) * 10);
  const maxDb = Math.max(peakPowerDbm + 5, minDb + 40);
  const span = Math.max(10, maxDb - minDb);
  const peakPct = Math.max(8, Math.min(100, ((peakPowerDbm - minDb) / span) * 100));
  const avgPct = Math.max(5, Math.min(100, ((avgPowerDbm - minDb) / span) * 100));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {tr('Пікова і середня потужність', 'Пиковая и средняя мощность')}
          </span>
          <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
            Δ = {formatSignedDb(dutyCycleDb, 2)} дБ
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs font-mono tabular-nums mb-1.5">
              <span className="font-sans text-slate-600 dark:text-slate-300">
                <MathText text={tr('Пікова P_пік', 'Пиковая P_пик')} />
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {formatSignedDb(peakPowerDbm, 1)} дБм (<MathText text={peakFmt.formatted} /> {peakFmt.unit})
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${peakPct}%` }} className="h-full rounded-full bg-blue-700 dark:bg-sky-400 transition-all duration-200" />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono tabular-nums mb-1.5">
              <span className="font-sans text-slate-600 dark:text-slate-300">
                <MathText text={tr('Середня P_сер', 'Средняя P_ср')} />
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {formatSignedDb(avgPowerDbm, 1)} дБм (<MathText text={avgFmt.formatted} /> {avgFmt.unit})
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${avgPct}%` }} className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-200" />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {tr('Частка випромінювання у періоді T', 'Доля излучения в периоде T')}
          </span>
          <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
            D = <MathText text={formatMetrologyNumber(dutyCyclePct, 2)} />%
          </span>
        </div>

        <div className="space-y-2.5">
          <div
            className="w-full h-7 rounded-lg overflow-hidden flex border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-800"
            role="img"
            aria-label={tr(
              `Імпульс займає ${formatMetrologyNumber(dutyCyclePct, 2)}% періоду, пауза ${formatMetrologyNumber(100 - dutyCyclePct, 2)}%`,
              `Импульс занимает ${formatMetrologyNumber(dutyCyclePct, 2)}% периода, пауза ${formatMetrologyNumber(100 - dutyCyclePct, 2)}%`
            )}
          >
            <div
              style={{ width: `${Math.max(2, Math.min(100, dutyCyclePct))}%` }}
              className="bg-blue-700 dark:bg-sky-400 h-full transition-all duration-200"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>
              {tr('Імпульс τ:', 'Импульс τ:')} <MathText text={formatMetrologyNumber(dutyCyclePct, 2)} />%
            </span>
            <span>
              {tr('Пауза:', 'Пауза:')} <MathText text={formatMetrologyNumber(Math.max(0, 100 - dutyCyclePct), 2)} />%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
