import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookmarkPlus,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  Layers,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  BenchMode,
  BenchPowerUnit,
  DetectorType,
  GraphiteBenchResult,
  GraphiteRegime,
  HORN_PRESETS,
  HornPresetKey,
  benchPowerToDbm,
  calculateGraphiteBench,
  dbmToBenchPower,
  getP623AGainDbi,
} from '../utils/rfBench';
import {
  formatMetricWithPrefix,
  formatMetrologyNumber,
  formatSignedDb,
} from '../utils/metrology';
import { parseLocaleNumber } from '../utils/inputHelpers';
import { JournalEntry } from '../types/history';
import { useLang } from '../context/I18nContext';
import { CopyableMetric } from './CopyableMetric';
import { MetrologyNumberField } from './MetrologyNumberField';
import { MathText } from './MathText';
import { ParamHelp } from './ParamHelp';
import { ExperimentBench3D } from './ExperimentBench3D';

interface ExperimentBenchProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

const FREQ_PRESETS_GHZ = [
  { label: '2,4 ГГц', value: '2.4' },
  { label: '5,8 ГГц', value: '5.8' },
  { label: '10 ГГц (X)', value: '10' },
  { label: '12 ГГц', value: '12' },
];

const DIST_PRESETS_M = [
  { label: '5 м', value: '5' },
  { label: '15 м', value: '15' },
  { label: '25 м', value: '25' },
  { label: '50 м', value: '50' },
];

const POWER_UNITS: Array<{ key: BenchPowerUnit; label: string }> = [
  { key: 'dbm', label: 'дБм' },
  { key: 'w', label: 'Вт' },
  { key: 'mw', label: 'мВт' },
  { key: 'uw', label: 'мкВт' },
];

function formatConvertedInput(value: number, unit: BenchPowerUnit): string {
  if (!Number.isFinite(value)) return '0';
  if (unit === 'dbm') {
    return String(Math.round(value * 100) / 100);
  }
  if (value >= 100) return String(Math.round(value * 10) / 10);
  if (value >= 1) return String(Math.round(value * 1000) / 1000);
  if (value >= 0.001) return String(Math.round(value * 1e6) / 1e6);
  return value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

function getUnitLabel(unit: BenchPowerUnit): string {
  switch (unit) {
    case 'dbm':
      return 'дБм';
    case 'w':
      return 'Вт';
    case 'mw':
      return 'мВт';
    case 'uw':
      return 'мкВт';
  }
}

interface BenchDiagramProps {
  freqGhz: number;
  genPowerDbm: number;
  genPowerWatts: number;
  distanceM: number;
  antennaHeightM: number;
  hornModelLabel: string;
  txGainDbi: number;
  rxGainDbi: number;
  hornApertureCm: number;
  txCableLossDb: number;
  rxCableLossDb: number;
  cloudThicknessM: number;
  cloudWidthM: number;
  detectorType: DetectorType;
  detectorNoiseFloorDbm: number;
  result: GraphiteBenchResult;
}

const BenchExperimentDiagram: React.FC<BenchDiagramProps> = ({
  freqGhz,
  genPowerDbm,
  genPowerWatts,
  distanceM,
  antennaHeightM,
  hornModelLabel,
  txGainDbi,
  rxGainDbi,
  hornApertureCm,
  txCableLossDb,
  rxCableLossDb,
  cloudThicknessM,
  cloudWidthM,
  detectorType,
  detectorNoiseFloorDbm,
  result,
}) => {
  const { tr } = useLang();

  // Horizontal layout across viewBox 0..840 (propagation span x: 224 -> 574, width 350px)
  const txTipX = 224;
  const rxTipX = 574;
  const propSpan = rxTipX - txTipX;
  const midX = (txTipX + rxTipX) / 2;
  const midY = 152;
  const groundY = 286;

  // Cloud visual width proportional to thickness / distance, clamped cleanly
  const thicknessRatio = Math.max(0.12, Math.min(0.46, cloudThicknessM / Math.max(0.5, distanceM)));
  const cloudW = propSpan * thicknessRatio;
  const cloudLeft = midX - cloudW / 2;
  const cloudRight = midX + cloudW / 2;

  // Cloud opacity scales smoothly with attenuation
  const cloudOpacity = Math.max(0.14, Math.min(0.88, 0.14 + (result.cloudAttenuationDb / 28) * 0.74));
  const txWaveOpacity = Math.max(0.2, Math.min(1, Math.pow(result.penetrationPct / 100, 0.35)));

  // Far-field marker position along axis
  const ffRatio = Math.min(1.06, result.farFieldM / Math.max(0.1, distanceM));
  const ffX = txTipX + Math.min(0.92, Math.max(0.08, ffRatio)) * propSpan;

  // Fresnel ellipse vertical radius (bounded so it never hits top text or ground)
  const fresnelRy = Math.max(26, Math.min(54, 24 + (result.fresnelRadiusM / Math.max(0.2, antennaHeightM)) * 38));

  // Detector signal bar (relative to noiseFloor .. +15 dBm)
  const barMinDbm = Math.min(detectorNoiseFloorDbm - 10, -120);
  const barMaxDbm = Math.max(genPowerDbm, 20);
  const barSpan = Math.max(20, barMaxDbm - barMinDbm);
  const pctFor = (dbm: number) => Math.max(4, Math.min(96, ((dbm - barMinDbm) / barSpan) * 100));
  const barTop = 122;
  const barHeight = 76;
  const barBottom = barTop + barHeight;
  const noiseY = barBottom - (pctFor(detectorNoiseFloorDbm) / 100) * barHeight;
  const baseY = barBottom - (pctFor(result.baselineRxDbm) / 100) * barHeight;
  const cloudY = barBottom - (pctFor(result.cloudRxDbm) / 100) * barHeight;

  const genLinear = formatMetricWithPrefix(genPowerWatts, 'Вт');
  const cloudRxLinear = formatMetricWithPrefix(result.cloudRxWatts, 'Вт');

  // Deterministic dust speckle coordinates inside cloud
  const dustDots = useMemo(() => {
    const pts: Array<{ dx: number; dy: number; r: number }> = [];
    for (let i = 0; i < 28; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const b = Math.sin((i + 17) * 78.233) * 19341.123;
      const fx = a - Math.floor(a);
      const fy = b - Math.floor(b);
      pts.push({
        dx: (fx - 0.5) * 0.85,
        dy: (fy - 0.5) * 1.45,
        r: 1.5 + (i % 3) * 0.9,
      });
    }
    return pts;
  }, []);

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tr(
            'Схема вимірювального ВЧ-стенду (рупор → графітова хмара → рупор)',
            'Схема измерительного ВЧ-стенда (рупор → графитовое облако → рупор)'
          )}
        </span>
        <span className="text-xs font-mono tabular-nums text-blue-700 dark:text-sky-400 font-semibold">
          f = {formatMetrologyNumber(freqGhz, 2)} ГГц · λ = {formatMetrologyNumber(result.wavelengthCm, 2)} см · R ={' '}
          {formatMetrologyNumber(distanceM, 1)} м · h = {formatMetrologyNumber(antennaHeightM, 2)} м
        </span>
      </div>

      <div className="overflow-x-auto -mx-1 px-1 pb-1">
        <svg
          viewBox="0 0 840 324"
          className="w-full min-w-[620px] h-64 sm:h-76 block"
          role="img"
          aria-label={tr(
            `Схема стенду: генератор ${formatSignedDb(genPowerDbm, 1)} дБм (${genLinear.formatted} ${genLinear.unit}), антена TX ${hornModelLabel} (${formatMetrologyNumber(txGainDbi, 1)} дБі), хмара графіту ${formatMetrologyNumber(cloudThicknessM, 2)} м з ослабленням ${formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ, антена RX ${hornModelLabel} (${formatMetrologyNumber(rxGainDbi, 1)} дБі) на висоті ${formatMetrologyNumber(antennaHeightM, 2)} м та ${detectorType === 'power_meter' ? 'ватметр' : 'вимірювальний приймач'}`,
            `Схема стенда: генератор ${formatSignedDb(genPowerDbm, 1)} дБм (${genLinear.formatted} ${genLinear.unit}), антенна TX ${hornModelLabel} (${formatMetrologyNumber(txGainDbi, 1)} дБи), облако графита ${formatMetrologyNumber(cloudThicknessM, 2)} м с ослаблением ${formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ, антенна RX ${hornModelLabel} (${formatMetrologyNumber(rxGainDbi, 1)} дБи) на высоте ${formatMetrologyNumber(antennaHeightM, 2)} м и ${detectorType === 'power_meter' ? 'ваттметр' : 'измерительный приёмник'}`
          )}
        >
          {/* Distance dimension bracket at top */}
          <line
            x1={txTipX}
            y1="26"
            x2={rxTipX}
            y2="26"
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="1.2"
          />
          <line x1={txTipX} y1="20" x2={txTipX} y2="32" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.2" />
          <line x1={rxTipX} y1="20" x2={rxTipX} y2="32" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.2" />
          <text
            x={midX}
            y="18"
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-200 text-[11.5px] font-mono font-semibold"
          >
            {tr('Відстань між рупорами', 'Расстояние между рупорами')} R = {formatMetrologyNumber(distanceM, 1)} м
          </text>

          {/* 1st Fresnel Zone dashed ellipse */}
          <ellipse
            cx={midX}
            cy={midY}
            rx={propSpan / 2}
            ry={fresnelRy}
            fill="none"
            className="stroke-sky-500/60 dark:stroke-sky-400/50"
            strokeWidth="1.4"
            strokeDasharray="5 4"
          />
          <text
            x={midX}
            y="54"
            textAnchor="middle"
            className="fill-sky-700 dark:fill-sky-300 text-[10.5px] font-mono"
          >
            {tr(
              `1-ша зона Френеля: r₁ = ${formatMetrologyNumber(result.fresnelRadiusM * 100, 1)} см (діам. ${formatMetrologyNumber(result.fresnelRadiusM * 200, 1)} см)`,
              `1-я зона Френеля: r₁ = ${formatMetrologyNumber(result.fresnelRadiusM * 100, 1)} см (диам. ${formatMetrologyNumber(result.fresnelRadiusM * 200, 1)} см)`
            )}
          </text>

          {/* Two-ray ground reflection dashed path (TX -> Ground midpoint -> RX) */}
          <polyline
            points={`${txTipX},${midY + 6} ${midX},${groundY} ${rxTipX},${midY + 6}`}
            fill="none"
            className={
              result.groundReflectionInMainLobe
                ? 'stroke-amber-500/75 dark:stroke-amber-400/75'
                : 'stroke-slate-400/55 dark:stroke-slate-600/70'
            }
            strokeWidth="1.3"
            strokeDasharray="4 4"
          />
          <circle
            cx={midX}
            cy={groundY}
            r="3"
            className={
              result.groundReflectionInMainLobe
                ? 'fill-amber-500 dark:fill-amber-400'
                : 'fill-slate-400 dark:fill-slate-500'
            }
          />
          <text
            x={midX}
            y={groundY - 7}
            textAnchor="middle"
            className={`text-[9.5px] font-mono ${
              result.groundReflectionInMainLobe
                ? 'fill-amber-700 dark:fill-amber-300 font-semibold'
                : 'fill-slate-500 dark:fill-slate-400'
            }`}
          >
            {tr('Відбиття від ґрунту', 'Отражение от грунта')}: ψ = {formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}° · ΔL ={' '}
            {formatMetrologyNumber(result.groundPathDiffCm, 1)} см
          </text>

          {/* Ground surface line */}
          <line
            x1="14"
            y1={groundY}
            x2="826"
            y2={groundY}
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="1.6"
          />
          {/* Subtle ground hatch marks */}
          {[40, 110, 180, 250, 320, 460, 530, 600, 670, 740, 800].map((gx) => (
            <line
              key={gx}
              x1={gx}
              y1={groundY}
              x2={gx - 7}
              y2={groundY + 7}
              className="stroke-slate-300 dark:stroke-slate-700"
              strokeWidth="1.1"
            />
          ))}
          <text
            x="420"
            y="312"
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-400 text-[10.5px] font-sans"
          >
            {tr(
              `Земля / ґрунт (0 м) · висота осей рупорів h = ${formatMetrologyNumber(antennaHeightM, 2)} м · мін. кліренс 0,6·r₁ = ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см`,
              `Земля / грунт (0 м) · высота осей рупоров h = ${formatMetrologyNumber(antennaHeightM, 2)} м · мин. клиренс 0,6·r₁ = ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см`
            )}
          </text>

          {/* TX Tripod stand down to ground */}
          <line x1="196" y1={midY + 26} x2="196" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.8" />
          <line x1="196" y1={groundY - 36} x2="181" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.4" />
          <line x1="196" y1={groundY - 36} x2="211" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.4" />

          {/* RX Tripod stand down to ground */}
          <line x1="602" y1={midY + 26} x2="602" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.8" />
          <line x1="602" y1={groundY - 36} x2="587" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.4" />
          <line x1="602" y1={groundY - 36} x2="617" y2={groundY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.4" />

          {/* Vertical height dimension indicator h = 1.50 m (Left side under cable) */}
          <line x1="142" y1={midY} x2="142" y2={groundY} className="stroke-blue-600/70 dark:stroke-sky-400/70" strokeWidth="1.2" strokeDasharray="3 2" />
          <line x1="137" y1={midY} x2="147" y2={midY} className="stroke-blue-600 dark:stroke-sky-400" strokeWidth="1.2" />
          <line x1="137" y1={groundY} x2="147" y2={groundY} className="stroke-blue-600 dark:stroke-sky-400" strokeWidth="1.2" />
          <rect x="96" y={(midY + groundY) / 2 - 11} width="60" height="20" rx="5" className="fill-white/95 dark:fill-slate-900/95 stroke-blue-300 dark:stroke-sky-700" strokeWidth="1" />
          <text
            x="126"
            y={(midY + groundY) / 2 + 3}
            textAnchor="middle"
            className="fill-blue-700 dark:fill-sky-300 text-[10px] font-mono font-semibold"
          >
            h = {formatMetrologyNumber(antennaHeightM, 2)} м
          </text>

          {/* Generator Unit */}
          <rect
            x="12"
            y="102"
            width="114"
            height="100"
            rx="10"
            className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="2"
          />
          <text
            x="69"
            y="122"
            textAnchor="middle"
            className="fill-slate-900 dark:fill-slate-100 text-[10.5px] font-sans font-bold"
          >
            {tr('ГЕНЕРАТОР ВЧ', 'ГЕНЕРАТОР ВЧ')}
          </text>
          <text
            x="69"
            y="141"
            textAnchor="middle"
            className="fill-blue-700 dark:fill-sky-400 text-[11.5px] font-mono font-bold"
          >
            {formatSignedDb(genPowerDbm, 1)} дБм
          </text>
          <text
            x="69"
            y="158"
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-300 text-[10px] font-mono font-semibold"
          >
            ({genLinear.formatted} {genLinear.unit})
          </text>
          <text
            x="69"
            y="176"
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
          >
            f = {formatMetrologyNumber(freqGhz, 2)} ГГц
          </text>
          <text
            x="69"
            y="192"
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono"
          >
            Z₀ = 50 Ом
          </text>

          {/* TX Coax Cable + explicit loss label */}
          <line
            x1="126"
            y1={midY}
            x2="174"
            y2={midY}
            className="stroke-slate-600 dark:stroke-slate-300"
            strokeWidth="3"
          />
          <text
            x="150"
            y={midY - 21}
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-300 text-[9px] font-mono font-semibold"
          >
            {tr('Каб. TX', 'Каб. TX')}
          </text>
          <text
            x="150"
            y={midY - 9}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            −{formatMetrologyNumber(txCableLossDb, 1)} дБ
          </text>

          {/* TX Pyramidal Horn Antenna with full specs */}
          <polygon
            points={`174,${midY - 9} 224,${midY - 32} 224,${midY + 32} 174,${midY + 9}`}
            className="fill-blue-100/80 dark:fill-sky-950/80 stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="2"
          />
          <line
            x1="224"
            y1={midY - 32}
            x2="224"
            y2={midY + 32}
            className="stroke-blue-700 dark:stroke-sky-400"
            strokeWidth="2.4"
          />
          <text
            x="198"
            y={midY - 40}
            textAnchor="middle"
            className="fill-blue-800 dark:fill-sky-300 text-[10px] font-sans font-bold"
          >
            TX · {hornModelLabel}
          </text>
          <rect
            x="160"
            y={midY + 36}
            width="76"
            height="30"
            rx="5"
            className="fill-white/95 dark:fill-slate-900/95 stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="1"
          />
          <text
            x="198"
            y={midY + 49}
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-200 text-[9.5px] font-mono font-semibold"
          >
            G = {formatMetrologyNumber(txGainDbi, 1)} {tr('дБі', 'дБи')}
          </text>
          <text
            x="198"
            y={midY + 62}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            D = {formatMetrologyNumber(hornApertureCm, 1)} см
          </text>

          {/* RF Center Axis */}
          <line
            x1={txTipX}
            y1={midY}
            x2={rxTipX}
            y2={midY}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {/* Far-field R_ff marker */}
          <line
            x1={ffX}
            y1={midY - 62}
            x2={ffX}
            y2={midY + 62}
            className={
              result.isFarField
                ? 'stroke-emerald-600/80 dark:stroke-emerald-400/80'
                : 'stroke-amber-600 dark:stroke-amber-400'
            }
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <text
            x={Math.min(535, Math.max(255, ffX))}
            y={midY + 75}
            textAnchor="middle"
            className={`text-[10px] font-mono font-semibold ${
              result.isFarField
                ? 'fill-emerald-700 dark:fill-emerald-400'
                : 'fill-amber-700 dark:fill-amber-400'
            }`}
          >
            R
            <tspan dy="2" fontSize="8">
              дз
            </tspan>
            <tspan dy="-2"> = {formatMetrologyNumber(result.farFieldM, 2)} м</tspan>
          </text>

          {/* Incident Wavefront Arcs (TX -> Cloud) */}
          {[0.25, 0.5, 0.78].map((frac, idx) => {
            const wx = txTipX + frac * Math.max(22, cloudLeft - txTipX - 6);
            const spanY = 18 + frac * 18;
            return (
              <path
                key={`in-${idx}`}
                d={`M ${wx} ${midY - spanY} Q ${wx + 12} ${midY} ${wx} ${midY + spanY}`}
                fill="none"
                className="stroke-blue-700 dark:stroke-sky-400"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            );
          })}

          {/* Scattered / Reflected Back-Wave Indicator when cloud attenuates */}
          {result.cloudAttenuationDb > 0.3 && (
            <path
              d={`M ${cloudLeft - 6} ${midY - 26} Q ${cloudLeft - 22} ${midY - 36} ${cloudLeft - 36} ${midY - 24}`}
              fill="none"
              className="stroke-rose-500/80 dark:stroke-rose-400/80"
              strokeWidth="1.6"
              strokeDasharray="3 2"
            />
          )}

          {/* Dynamic Graphite Dust Cloud */}
          <g>
            <ellipse
              cx={midX}
              cy={midY}
              rx={cloudW / 2 + 12}
              ry={62}
              className="fill-slate-700 dark:fill-slate-300"
              fillOpacity={cloudOpacity * 0.35}
            />
            <rect
              x={cloudLeft}
              y={midY - 52}
              width={cloudW}
              height={104}
              rx={Math.min(28, cloudW / 2)}
              className="fill-slate-800 dark:fill-slate-200 stroke-slate-600 dark:stroke-slate-400"
              fillOpacity={cloudOpacity * 0.65}
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            {dustDots.map((dot, idx) => (
              <circle
                key={idx}
                cx={midX + dot.dx * cloudW}
                cy={midY + dot.dy * 64}
                r={dot.r}
                className="fill-slate-900 dark:fill-slate-100"
                fillOpacity={Math.min(0.95, cloudOpacity + 0.15)}
              />
            ))}
            {/* Cloud thickness, width & attenuation badge inside diagram */}
            <rect
              x={midX - 88}
              y={midY - 22}
              width="176"
              height="44"
              rx="8"
              className="fill-white/95 dark:fill-slate-950/95 stroke-slate-300 dark:stroke-slate-700"
              strokeWidth="1.3"
            />
            <text
              x={midX}
              y={midY - 4}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-slate-50 text-[10.5px] font-mono font-bold"
            >
              A: −{formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ (T = {formatMetrologyNumber(result.penetrationPct, 1)}%)
            </text>
            <text
              x={midX}
              y={midY + 13}
              textAnchor="middle"
              className="fill-slate-600 dark:fill-slate-300 text-[9.5px] font-mono"
            >
              {tr('Графіт', 'Графит')}: d = {formatMetrologyNumber(cloudThicknessM, 2)} м · W = {formatMetrologyNumber(cloudWidthM, 1)} м
            </text>
          </g>

          {/* Transmitted Attenuated Wavefront Arcs (Cloud -> RX) */}
          {[0.25, 0.55, 0.85].map((frac, idx) => {
            const wx = cloudRight + 6 + frac * Math.max(22, rxTipX - cloudRight - 14);
            const spanY = 26 - frac * 6;
            return (
              <path
                key={`out-${idx}`}
                d={`M ${wx} ${midY - spanY} Q ${wx + 11} ${midY} ${wx} ${midY + spanY}`}
                fill="none"
                className="stroke-emerald-600 dark:stroke-emerald-400"
                strokeWidth="2.2"
                strokeOpacity={txWaveOpacity}
                strokeLinecap="round"
              />
            );
          })}

          {/* RX Pyramidal Horn Antenna with full specs */}
          <polygon
            points={`574,${midY - 32} 624,${midY - 9} 624,${midY + 9} 574,${midY + 32}`}
            className="fill-emerald-100/80 dark:fill-emerald-950/70 stroke-emerald-700 dark:stroke-emerald-400"
            strokeWidth="2"
          />
          <line
            x1="574"
            y1={midY - 32}
            x2="574"
            y2={midY + 32}
            className="stroke-emerald-700 dark:stroke-emerald-400"
            strokeWidth="2.4"
          />
          <text
            x="600"
            y={midY - 40}
            textAnchor="middle"
            className="fill-emerald-800 dark:fill-emerald-300 text-[10px] font-sans font-bold"
          >
            RX · {hornModelLabel}
          </text>
          <rect
            x="562"
            y={midY + 36}
            width="76"
            height="30"
            rx="5"
            className="fill-white/95 dark:fill-slate-900/95 stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="1"
          />
          <text
            x="600"
            y={midY + 49}
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-200 text-[9.5px] font-mono font-semibold"
          >
            G = {formatMetrologyNumber(rxGainDbi, 1)} {tr('дБі', 'дБи')}
          </text>
          <text
            x="600"
            y={midY + 62}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            D = {formatMetrologyNumber(hornApertureCm, 1)} см
          </text>

          {/* RX Coax Cable + explicit loss label */}
          <line
            x1="624"
            y1={midY}
            x2="672"
            y2={midY}
            className="stroke-slate-600 dark:stroke-slate-300"
            strokeWidth="3"
          />
          <text
            x="648"
            y={midY - 21}
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-300 text-[9px] font-mono font-semibold"
          >
            {tr('Каб. RX', 'Каб. RX')}
          </text>
          <text
            x="648"
            y={midY - 9}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            −{formatMetrologyNumber(rxCableLossDb, 1)} дБ
          </text>

          {/* Detector Box (Power Meter OR Measuring Receiver) — EVERY value has explicit units */}
          <rect
            x="672"
            y="88"
            width="158"
            height="128"
            rx="10"
            className={`fill-white dark:fill-slate-900 ${
              result.detectorVerdict === 'optimal'
                ? 'stroke-emerald-600 dark:stroke-emerald-400'
                : result.detectorVerdict === 'low_margin'
                  ? 'stroke-amber-500 dark:stroke-amber-400'
                  : 'stroke-rose-600 dark:stroke-rose-400'
            }`}
            strokeWidth="2"
          />
          <text
            x="742"
            y="108"
            textAnchor="middle"
            className="fill-slate-900 dark:fill-slate-100 text-[10.5px] font-sans font-bold"
          >
            {detectorType === 'power_meter'
              ? tr('ВАТМЕТР (50 Ом)', 'ВАТТМЕТР (50 Ом)')
              : tr('ПРИЙМАЧ (50 Ом)', 'ПРИЁМНИК (50 Ом)')}
          </text>
          <text
            x="742"
            y="128"
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono"
          >
            P₀: {formatSignedDb(result.baselineRxDbm, 1)} дБм
          </text>
          <text
            x="742"
            y="147"
            textAnchor="middle"
            className="fill-blue-700 dark:fill-sky-400 text-[11px] font-mono font-bold"
          >
            P₁: {formatSignedDb(result.cloudRxDbm, 1)} дБм
          </text>
          <text
            x="742"
            y="163"
            textAnchor="middle"
            className="fill-slate-700 dark:fill-slate-300 text-[9.5px] font-mono font-semibold"
          >
            ({cloudRxLinear.formatted} {cloudRxLinear.unit})
          </text>
          <text
            x="742"
            y="182"
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono"
          >
            {tr('Шум', 'Шум')}: {formatSignedDb(detectorNoiseFloorDbm, 0)} дБм
          </text>
          <text
            x="742"
            y="200"
            textAnchor="middle"
            className={`text-[9.5px] font-mono font-semibold ${
              result.detectorVerdict === 'optimal'
                ? 'fill-emerald-700 dark:fill-emerald-400'
                : result.detectorVerdict === 'low_margin'
                  ? 'fill-amber-700 dark:fill-amber-400'
                  : 'fill-rose-700 dark:fill-rose-400'
            }`}
          >
            SNR: {formatSignedDb(result.cloudMarginDb, 1)} дБ
          </text>

          {/* Mini live vertical bar meter inside Detector Box */}
          <rect
            x="811"
            y={barTop}
            width="10"
            height={barHeight}
            rx="3"
            className="fill-slate-200 dark:fill-slate-800"
          />
          {/* Clean air level faint bar */}
          <rect
            x="811"
            y={baseY}
            width="10"
            height={Math.max(2, barBottom - baseY)}
            rx="3"
            className="fill-blue-500/35 dark:fill-sky-400/35"
          />
          {/* Cloud attenuated level solid bar */}
          <rect
            x="811"
            y={cloudY}
            width="10"
            height={Math.max(2, barBottom - cloudY)}
            rx="3"
            className={
              result.detectorVerdict === 'optimal'
                ? 'fill-emerald-600 dark:fill-emerald-400'
                : result.detectorVerdict === 'low_margin'
                  ? 'fill-amber-500 dark:fill-amber-400'
                  : 'fill-rose-600 dark:fill-rose-400'
            }
          />
          {/* Noise floor red tick */}
          <line
            x1="808"
            y1={noiseY}
            x2="824"
            y2={noiseY}
            className="stroke-rose-600 dark:stroke-rose-400"
            strokeWidth="1.8"
          />
        </svg>
      </div>
    </div>
  );
};

export const ExperimentBench: React.FC<ExperimentBenchProps> = ({ onSaveEntry }) => {
  const { tr } = useLang();

  const [mode, setMode] = useState<BenchMode>('estimate');
  const [hornPreset, setHornPreset] = useState<HornPresetKey>('p6_23a');
  const [freqGhzStr, setFreqGhzStr] = useState<string>('10');
  const [distanceStr, setDistanceStr] = useState<string>('15');
  const [antennaHeightStr, setAntennaHeightStr] = useState<string>('1.5');
  const [detectorType, setDetectorType] = useState<DetectorType>('receiver');
  const [detectorNoiseStr, setDetectorNoiseStr] = useState<string>('-115');
  const [detectorMaxStr, setDetectorMaxStr] = useState<string>('0');
  const [requiredMarginStr, setRequiredMarginStr] = useState<string>('30');

  // Generator power with selectable unit (dBm / W / mW / uW) for Soviet & modern generators
  const [genPowerUnit, setGenPowerUnit] = useState<BenchPowerUnit>('mw');
  const [genPowerStr, setGenPowerStr] = useState<string>('10');

  // Hardware & RF chain parameters (seeded for П6-23А at 10 GHz)
  const [txGainStr, setTxGainStr] = useState<string>(() => String(getP623AGainDbi(10)));
  const [rxGainStr, setRxGainStr] = useState<string>(() => String(getP623AGainDbi(10)));
  const [apertureCmStr, setApertureCmStr] = useState<string>('42.5');
  const [txCableStr, setTxCableStr] = useState<string>('1.5');
  const [rxCableStr, setRxCableStr] = useState<string>('1.5');
  const [hornVswrStr, setHornVswrStr] = useState<string>('1.45');

  // Graphite cloud parameters (estimate mode, scaled for outdoor/range >10 m setup)
  const [cloudThicknessStr, setCloudThicknessStr] = useState<string>('1.0');
  const [cloudWidthStr, setCloudWidthStr] = useState<string>('2.5');
  const [dustConcStr, setDustConcStr] = useState<string>('80');
  const [dustRegime, setDustRegime] = useState<GraphiteRegime>('coarse_flakes');
  const [customAlphaStr, setCustomAlphaStr] = useState<string>('15');

  // Measured readings (measure mode) with selectable unit (dBm / W / mW / uW)
  const [measPowerUnit, setMeasPowerUnit] = useState<BenchPowerUnit>('dbm');
  const [measBaseStr, setMeasBaseStr] = useState<string>('-28.0');
  const [measCloudStr, setMeasCloudStr] = useState<string>('-41.5');

  // Disclosures & 3D/2D Visualization mode
  const [visualMode, setVisualMode] = useState<'3d' | '2d'>('3d');
  const [showHardware, setShowHardware] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [justSaved, setJustSaved] = useState(false);

  const handleFrequencyChange = (nextFreqStr: string) => {
    setFreqGhzStr(nextFreqStr);
    const f = parseLocaleNumber(nextFreqStr);
    if (hornPreset === 'p6_23a' && Number.isFinite(f) && f > 0) {
      const g = getP623AGainDbi(f);
      setTxGainStr(String(g));
      setRxGainStr(String(g));
    }
  };

  const handleHornPresetChange = (presetKey: HornPresetKey) => {
    setHornPreset(presetKey);
    if (presetKey === 'custom') {
      setShowHardware(true);
      return;
    }
    const spec = HORN_PRESETS[presetKey];
    const f = parseLocaleNumber(freqGhzStr);
    const gain = spec.getGainDbi(Number.isFinite(f) && f > 0 ? f : 10);
    setApertureCmStr(String(spec.apertureCm));
    setHornVswrStr(String(spec.vswr));
    setTxGainStr(String(gain));
    setRxGainStr(String(gain));
  };

  const handleGenPowerUnitChange = (nextUnit: BenchPowerUnit) => {
    if (nextUnit === genPowerUnit) return;
    const currentVal = parseLocaleNumber(genPowerStr);
    const currentDbm = benchPowerToDbm(currentVal, genPowerUnit);
    if (Number.isFinite(currentDbm)) {
      const converted = dbmToBenchPower(currentDbm, nextUnit);
      setGenPowerStr(formatConvertedInput(converted, nextUnit));
    }
    setGenPowerUnit(nextUnit);
  };

  const handleMeasPowerUnitChange = (nextUnit: BenchPowerUnit) => {
    if (nextUnit === measPowerUnit) return;
    const baseDbm = benchPowerToDbm(parseLocaleNumber(measBaseStr), measPowerUnit);
    const cloudDbm = benchPowerToDbm(parseLocaleNumber(measCloudStr), measPowerUnit);
    if (Number.isFinite(baseDbm)) {
      setMeasBaseStr(formatConvertedInput(dbmToBenchPower(baseDbm, nextUnit), nextUnit));
    }
    if (Number.isFinite(cloudDbm)) {
      setMeasCloudStr(formatConvertedInput(dbmToBenchPower(cloudDbm, nextUnit), nextUnit));
    }
    setMeasPowerUnit(nextUnit);
  };

  const handleDetectorChange = (next: DetectorType) => {
    setDetectorType(next);
    if (next === 'power_meter') {
      setDetectorNoiseStr('-65');
      setDetectorMaxStr('20');
    } else {
      setDetectorNoiseStr('-115');
      setDetectorMaxStr('0');
    }
  };

  const genPowerDbm = useMemo(
    () => benchPowerToDbm(parseLocaleNumber(genPowerStr), genPowerUnit),
    [genPowerStr, genPowerUnit]
  );

  const genPowerWatts = useMemo(
    () => (Number.isFinite(genPowerDbm) ? Math.pow(10, (genPowerDbm - 30) / 10) : Number.NaN),
    [genPowerDbm]
  );

  const measBaseDbm = useMemo(
    () => benchPowerToDbm(parseLocaleNumber(measBaseStr), measPowerUnit),
    [measBaseStr, measPowerUnit]
  );

  const measCloudDbm = useMemo(
    () => benchPowerToDbm(parseLocaleNumber(measCloudStr), measPowerUnit),
    [measCloudStr, measPowerUnit]
  );

  const freqGhzNum = parseLocaleNumber(freqGhzStr);
  const p623aOutOfBand =
    hornPreset === 'p6_23a' && Number.isFinite(freqGhzNum) && (freqGhzNum < 1 || freqGhzNum > 12);

  const hornModelLabel =
    hornPreset === 'p6_23a'
      ? 'П6-23А'
      : hornPreset === 'compact_x'
        ? tr('Рупор 12 см', 'Рупор 12 см')
        : tr('Рупор', 'Рупор');

  const genPowerQuickPresets = useMemo(() => {
    switch (genPowerUnit) {
      case 'dbm':
        return [
          { label: '0 дБм', value: '0' },
          { label: '+10 дБм', value: '10' },
          { label: '+20 дБм', value: '20' },
          { label: '+30 дБм', value: '30' },
        ];
      case 'w':
        return [
          { label: '0,01 Вт', value: '0.01' },
          { label: '0,1 Вт', value: '0.1' },
          { label: '1 Вт', value: '1' },
          { label: '10 Вт', value: '10' },
        ];
      case 'mw':
        return [
          { label: '1 мВт', value: '1' },
          { label: '10 мВт', value: '10' },
          { label: '100 мВт', value: '100' },
          { label: '1000 мВт', value: '1000' },
        ];
      case 'uw':
        return [
          { label: '100 мкВт', value: '100' },
          { label: '1000 мкВт', value: '1000' },
          { label: '10 000 мкВт', value: '10000' },
        ];
    }
  }, [genPowerUnit]);

  const result = useMemo(() => {
    return calculateGraphiteBench({
      mode,
      freqGhz: freqGhzNum,
      genPowerDbm,
      txGainDbi: parseLocaleNumber(txGainStr),
      rxGainDbi: parseLocaleNumber(rxGainStr),
      hornApertureCm: parseLocaleNumber(apertureCmStr),
      antennaHeightM: parseLocaleNumber(antennaHeightStr),
      txCableLossDb: parseLocaleNumber(txCableStr),
      rxCableLossDb: parseLocaleNumber(rxCableStr),
      hornVswr: parseLocaleNumber(hornVswrStr),
      distanceM: parseLocaleNumber(distanceStr),
      detectorType,
      detectorNoiseFloorDbm: parseLocaleNumber(detectorNoiseStr),
      detectorMaxInputDbm: parseLocaleNumber(detectorMaxStr),
      requiredDynamicMarginDb: parseLocaleNumber(requiredMarginStr),
      cloudThicknessM: parseLocaleNumber(cloudThicknessStr),
      cloudWidthM: parseLocaleNumber(cloudWidthStr),
      dustConcentrationGm3: parseLocaleNumber(dustConcStr),
      dustRegime,
      customAlphaDbPerM: parseLocaleNumber(customAlphaStr),
      measuredBaselineDbm: measBaseDbm,
      measuredCloudDbm: measCloudDbm,
    });
  }, [
    mode,
    freqGhzNum,
    genPowerDbm,
    txGainStr,
    rxGainStr,
    apertureCmStr,
    antennaHeightStr,
    txCableStr,
    rxCableStr,
    hornVswrStr,
    distanceStr,
    detectorType,
    detectorNoiseStr,
    detectorMaxStr,
    requiredMarginStr,
    cloudThicknessStr,
    cloudWidthStr,
    dustConcStr,
    dustRegime,
    customAlphaStr,
    measBaseDbm,
    measCloudDbm,
  ]);

  const handleApplyOptimalDistance = () => {
    if (!result) return;
    setDistanceStr(result.recommendedSweetSpotM.toFixed(1));
  };

  const handleSave = () => {
    if (!result) return;
    const detName =
      detectorType === 'power_meter'
        ? tr('Ватметр', 'Ваттметр')
        : tr('Вимірювальний приймач', 'Измерительный приёмник');
    const p1Linear = formatMetricWithPrefix(result.cloudRxWatts, 'Вт');
    onSaveEntry({
      category: 'bench',
      title:
        mode === 'estimate'
          ? tr(`ВЧ-стенд (${hornModelLabel}, прогноз): графітовий пил`, `ВЧ-стенд (${hornModelLabel}, прогноз): графитовая пыль`)
          : tr(`ВЧ-стенд (${hornModelLabel}, ΔS_21): графітовий пил`, `ВЧ-стенд (${hornModelLabel}, ΔS_21): графитовая пыль`),
      inputSummary: `${freqGhzStr} ГГц · R = ${distanceStr} м · h = ${antennaHeightStr} м · P_ген = ${genPowerStr} ${getUnitLabel(genPowerUnit)} · ${detName}`,
      resultSummary: `A_пил = ${formatMetrologyNumber(result.cloudAttenuationDb, 2)} дБ · T = ${formatMetrologyNumber(result.penetrationPct, 1)}% · α = ${formatMetrologyNumber(result.specificAlphaDbPerM, 2)} дБ/м · U = ±${formatMetrologyNumber(result.estimatedUncertaintyDb, 2)} дБ`,
      note: tr(
        `Опорний P_0 = ${formatSignedDb(result.baselineRxDbm, 1)} дБм → через пил P_1 = ${formatSignedDb(result.cloudRxDbm, 1)} дБм (${p1Linear.formatted} ${p1Linear.unit}) · R_дз = ${formatMetrologyNumber(result.farFieldM, 2)} м`,
        `Опорный P_0 = ${formatSignedDb(result.baselineRxDbm, 1)} дБм → через пыль P_1 = ${formatSignedDb(result.cloudRxDbm, 1)} дБм (${p1Linear.formatted} ${p1Linear.unit}) · R_дз = ${formatMetrologyNumber(result.farFieldM, 2)} м`
      ),
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const verdictCopy = useMemo(() => {
    if (!result) return null;
    if (result.detectorVerdict === 'overload') {
      return {
        label: tr('Перевантаження входу!', 'Перегрузка входа!'),
        tone: 'text-rose-700 dark:text-rose-400',
      };
    }
    if (result.detectorVerdict === 'below_noise') {
      return {
        label: tr('Сигнал нижче шуму', 'Сигнал ниже шума'),
        tone: 'text-rose-700 dark:text-rose-400',
      };
    }
    if (result.detectorVerdict === 'low_margin') {
      return {
        label: tr('Малий запас (< 12 дБ)', 'Малый запас (< 12 дБ)'),
        tone: 'text-amber-700 dark:text-amber-400',
      };
    }
    return {
      label: tr('Надійний прийом', 'Надёжный приём'),
      tone: 'text-emerald-700 dark:text-emerald-400',
    };
  }, [result, tr]);

  const cloudRxLinearKpi = result ? formatMetricWithPrefix(result.cloudRxWatts, 'Вт') : null;
  const baselineRxLinearKpi = result ? formatMetricWithPrefix(result.baselineRxWatts, 'Вт') : null;

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              'Генератор ВЧ (дБм / Вт / мВт) · Рупори П6-23А · Графітова хмара · Ватметр / Приймач',
              'Генератор ВЧ (дБм / Вт / мВт) · Рупоры П6-23А · Графитовое облако · Ваттметр / Приёмник'
            )}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            {tr('Помічник ВЧ-експерименту (стенд)', 'Помощник ВЧ-эксперимента (стенд)')}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label={tr('Режим роботи стенду', 'Режим работы стенда')}
          className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'estimate'}
            onClick={() => setMode('estimate')}
            className={`flex-1 sm:flex-initial px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'estimate'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tr('Прогноз (до досліду)', 'Прогноз (до опыта)')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'measure'}
            onClick={() => setMode('measure')}
            className={`flex-1 sm:flex-initial px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'measure'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MathText text={tr('Вимірювання (ΔS_21)', 'Измерение (ΔS_21)')} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Experiment Controls */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
          {/* Horn Antenna Preset (П6-23А default) */}
          <div className="space-y-2">
            <ParamHelp
              label={tr('Рупорні антени стенду', 'Рупорные антенны стенда')}
              helpKey="bench_p623a"
              compact
            />
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { key: 'p6_23a', label: 'П6-23А' },
                  { key: 'compact_x', label: tr('Рупор 12 см', 'Рупор 12 см') },
                  { key: 'custom', label: tr('Власні', 'Свои') },
                ] as Array<{ key: HornPresetKey; label: string }>
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleHornPresetChange(item.key)}
                  className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    hornPreset === item.key
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {hornPreset === 'p6_23a' && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {tr(
                  `П6-23А (1–12 ГГц): розкрив 42,5×32,5 см, G ≈ ${txGainStr} дБі (уточніть за паспортом), КСХН ≤ 1,5.`,
                  `П6-23А (1–12 ГГц): раскрыв 42,5×32,5 см, G ≈ ${txGainStr} дБи (уточните по паспорту), КСВН ≤ 1,5.`
                )}
              </p>
            )}
          </div>

          {/* Frequency & Band Presets */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <MetrologyNumberField
              id="bench-freq"
              label={tr('Частота генератора f', 'Частота генератора f')}
              unitLabel="ГГц"
              value={freqGhzStr}
              onChange={handleFrequencyChange}
              step={0.5}
              min={0.1}
              size="lg"
              helpKey="wavelength"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {FREQ_PRESETS_GHZ.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => handleFrequencyChange(p.value)}
                  className={`py-1.5 text-[11px] font-mono font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    freqGhzStr === p.value
                      ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {p623aOutOfBand && (
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {tr(
                  'Увага: паспортний діапазон антени П6-23А — 1…12 ГГц.',
                  'Внимание: паспортный диапазон антенны П6-23А — 1…12 ГГц.'
                )}
              </p>
            )}
          </div>

          {/* Generator Power with Unit Picker (dBm / W / mW / uW) */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ParamHelp
                label={tr('Потужність P_ген', 'Мощность P_ген')}
                helpKey="dbm"
                compact
              />
              <div
                role="group"
                aria-label={tr('Одиниця потужності генератора', 'Единица мощности генератора')}
                className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 shrink-0"
              >
                {POWER_UNITS.map((u) => (
                  <button
                    key={u.key}
                    type="button"
                    onClick={() => handleGenPowerUnitChange(u.key)}
                    className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                      genPowerUnit === u.key
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
            <MetrologyNumberField
              id="bench-pgen-main"
              label={tr('Вихідний рівень генератора', 'Выходной уровень генератора')}
              unitLabel={getUnitLabel(genPowerUnit)}
              value={genPowerStr}
              onChange={setGenPowerStr}
              step={genPowerUnit === 'dbm' ? 1 : genPowerUnit === 'w' ? 0.1 : 1}
              min={genPowerUnit === 'dbm' ? undefined : 0.0001}
              allowNegative={genPowerUnit === 'dbm'}
              size="sm"
            />
            <div className={`grid gap-1.5 ${genPowerQuickPresets.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {genPowerQuickPresets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setGenPowerStr(p.value)}
                  className={`py-1 text-[11px] font-mono font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    genPowerStr === p.value
                      ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {Number.isFinite(genPowerDbm) && Number.isFinite(genPowerWatts) && (
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {genPowerUnit === 'dbm'
                  ? `= ${formatMetricWithPrefix(genPowerWatts, 'Вт').formatted} ${formatMetricWithPrefix(genPowerWatts, 'Вт').unit}`
                  : `= ${formatSignedDb(genPowerDbm, 2)} дБм`}
              </div>
            )}
          </div>

          {/* Distance (>10 m ready) + Antenna Height above ground */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            <div className="space-y-2">
              <MetrologyNumberField
                id="bench-dist"
                label={tr('Відстань між рупорами R', 'Расстояние между рупорами R')}
                unitLabel="м"
                value={distanceStr}
                onChange={setDistanceStr}
                step={0.5}
                min={0.5}
                size="sm"
                helpKey="far_field"
                slider={{ min: 1, max: 100, step: 0.5, minLabel: '1 м', maxLabel: '100 м' }}
              />
              <div className="grid grid-cols-4 gap-1.5">
                {DIST_PRESETS_M.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => setDistanceStr(d.value)}
                    className={`py-1 text-[11px] font-mono font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      distanceStr === d.value
                        ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <MetrologyNumberField
              id="bench-height"
              label={tr('Висота рупорів над землею h', 'Высота рупоров над землёй h')}
              unitLabel="м"
              value={antennaHeightStr}
              onChange={setAntennaHeightStr}
              step={0.1}
              min={0.2}
              size="sm"
              helpKey="bench_antenna_height"
              slider={{ min: 0.5, max: 4, step: 0.1, minLabel: '0,5 м', maxLabel: '4,0 м' }}
            />

            {result && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                    <span>{tr('Робоча дальність R', 'Рабочая дальность R')}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatMetrologyNumber(result.recommendedMinDistM, 1)}–
                    {formatMetrologyNumber(result.recommendedMaxDistM, 0)} м
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleApplyOptimalDistance}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-blue-200 dark:border-sky-800 bg-blue-50/70 dark:bg-sky-950/40 text-blue-800 dark:text-sky-300 hover:bg-blue-100/80 dark:hover:bg-sky-900/50 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {tr(
                      `Підібрати оптимальну (${formatMetrologyNumber(result.recommendedSweetSpotM, 1)} м)`,
                      `Подобрать оптимальную (${formatMetrologyNumber(result.recommendedSweetSpotM, 1)} м)`
                    )}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Detector Selector */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <ParamHelp
              label={tr('Прилад на приймальному рупорі', 'Прибор на приёмном рупоре')}
              helpKey="bench_detector"
              compact
            />
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => handleDetectorChange('power_meter')}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  detectorType === 'power_meter'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Ватметр', 'Ваттметр')}
              </button>
              <button
                type="button"
                onClick={() => handleDetectorChange('receiver')}
                className={`py-2 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  detectorType === 'receiver'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tr('Вимір. приймач', 'Измер. приёмник')}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {detectorType === 'power_meter'
                ? tr(
                    'Поріг ~ −65 дБм (0,3 нВт) · зручно для статики (М3-51/56), але інерційність 50–300 мс згладить пік короткої хмари.',
                    'Порог ~ −65 дБм (0,3 нВт) · удобно для статики (М3-51/56), но инерционность 50–300 мс сгладит пик короткого облака.'
                  )
                : tr(
                    'Поріг ~ −115 дБм · запас +50 дБ і режим Zero-Span фіксують навіть швидку пролітну хмару за мілісекунди.',
                    'Порог ~ −115 дБм · запас +50 дБ и режим Zero-Span фиксируют даже быстрое пролётное облако за миллисекунды.'
                  )}
            </p>
          </div>

          {/* Graphite Dust Cloud OR Real Measurement Readings */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            {mode === 'estimate' ? (
              <>
                <MetrologyNumberField
                  id="bench-cloud-d"
                  label={tr('Товщина хмари пилу d', 'Толщина облака пыли d')}
                  unitLabel="м"
                  value={cloudThicknessStr}
                  onChange={setCloudThicknessStr}
                  step={0.1}
                  min={0.05}
                  size="sm"
                  helpKey="bench_cloud_attenuation"
                  slider={{ min: 0.2, max: 15, step: 0.1, minLabel: '0,2 м', maxLabel: '15 м' }}
                />

                <MetrologyNumberField
                  id="bench-cloud-w"
                  label={tr('Ширина (переріз) хмари W', 'Ширина (сечение) облака W')}
                  unitLabel="м"
                  value={cloudWidthStr}
                  onChange={setCloudWidthStr}
                  step={0.2}
                  min={0.1}
                  size="sm"
                  helpKey="bench_cloud_width"
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="bench-regime"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {tr('Фракція та стан графітового пилу', 'Фракция и состояние графитовой пыли')}
                  </label>
                  <select
                    id="bench-regime"
                    value={dustRegime}
                    onChange={(e) => setDustRegime(e.target.value as GraphiteRegime)}
                    className="w-full px-3 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
                  >
                    <option value="fine_dry">
                      {tr('Дрібний сухий порошок (низьке розсіювання)', 'Мелкий сухой порошок (низкое рассеяние)')}
                    </option>
                    <option value="coarse_flakes">
                      {tr('Струмопровідні лусочки графіту (типове)', 'Токопроводящие чешуйки графита (типовое)')}
                    </option>
                    <option value="humid_dense">
                      {tr('Щільна / волога аерозольна хмара', 'Плотное / влажное аэрозольное облако')}
                    </option>
                    <option value="custom">
                      {tr('Задати питоме ослаблення α вручну (дБ/м)', 'Задать удельное ослабление α вручную (дБ/м)')}
                    </option>
                  </select>
                </div>

                {dustRegime === 'custom' ? (
                  <MetrologyNumberField
                    id="bench-alpha"
                    label={tr('Питоме ослаблення α', 'Удельное ослабление α')}
                    unitLabel="дБ/м"
                    value={customAlphaStr}
                    onChange={setCustomAlphaStr}
                    step={1}
                    min={0}
                    size="sm"
                    helpKey="bench_alpha"
                    slider={{ min: 0, max: 60, step: 0.5, minLabel: '0 дБ/м', maxLabel: '60 дБ/м' }}
                  />
                ) : (
                  <MetrologyNumberField
                    id="bench-conc"
                    label={tr('Концентрація графіту C', 'Концентрация графита C')}
                    unitLabel="г/м³"
                    value={dustConcStr}
                    onChange={setDustConcStr}
                    step={10}
                    min={0}
                    size="sm"
                    helpKey="bench_alpha"
                    slider={{ min: 0, max: 300, step: 5, minLabel: '0', maxLabel: '300 г/м³' }}
                  />
                )}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {tr('Одиниці вимірів на приладі', 'Единицы показаний прибора')}
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                    {POWER_UNITS.map((u) => (
                      <button
                        key={u.key}
                        type="button"
                        onClick={() => handleMeasPowerUnitChange(u.key)}
                        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                          measPowerUnit === u.key
                            ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>
                <MetrologyNumberField
                  id="bench-p0"
                  label={tr('Опорний рівень P_0 (чисте повітря)', 'Опорный уровень P_0 (чистый воздух)')}
                  unitLabel={getUnitLabel(measPowerUnit)}
                  value={measBaseStr}
                  onChange={setMeasBaseStr}
                  step={measPowerUnit === 'dbm' ? 0.5 : 0.1}
                  min={measPowerUnit === 'dbm' ? undefined : 0.000001}
                  allowNegative={measPowerUnit === 'dbm'}
                  size="sm"
                  helpKey="bench_cloud_attenuation"
                />
                <MetrologyNumberField
                  id="bench-p1"
                  label={tr('Рівень через пил P_1 (мінімум)', 'Уровень через пыль P_1 (минимум)')}
                  unitLabel={getUnitLabel(measPowerUnit)}
                  value={measCloudStr}
                  onChange={setMeasCloudStr}
                  step={measPowerUnit === 'dbm' ? 0.5 : 0.1}
                  min={measPowerUnit === 'dbm' ? undefined : 0.000001}
                  allowNegative={measPowerUnit === 'dbm'}
                  size="sm"
                  helpKey="bench_cloud_attenuation"
                />
                <MetrologyNumberField
                  id="bench-meas-d"
                  label={tr('Оцінена товщина хмари d', 'Оценённая толщина облака d')}
                  unitLabel="м"
                  value={cloudThicknessStr}
                  onChange={setCloudThicknessStr}
                  step={0.1}
                  min={0.05}
                  size="sm"
                  helpKey="bench_alpha"
                />
              </>
            )}
          </div>

          {/* Advanced Hardware Parameters Disclosure */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              aria-expanded={showHardware}
              onClick={() => setShowHardware((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
            >
              <span>{tr('Тракт, параметри рупорів і приймача', 'Тракт, параметры рупоров и приёмника')}</span>
              {showHardware ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showHardware && (
              <div className="pt-3 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <MetrologyNumberField
                    id="bench-gtx"
                    label="G TX"
                    unitLabel={tr('дБі', 'дБи')}
                    value={txGainStr}
                    onChange={setTxGainStr}
                    step={0.5}
                    size="sm"
                    helpKey="antenna_gain"
                  />
                  <MetrologyNumberField
                    id="bench-grx"
                    label="G RX"
                    unitLabel={tr('дБі', 'дБи')}
                    value={rxGainStr}
                    onChange={setRxGainStr}
                    step={0.5}
                    size="sm"
                    helpKey="antenna_gain"
                  />
                </div>
                <MetrologyNumberField
                  id="bench-aperture"
                  label={tr('Розкрив рупора D (макс. сторона)', 'Раскрыв рупора D (макс. сторона)')}
                  unitLabel="см"
                  value={apertureCmStr}
                  onChange={setApertureCmStr}
                  step={0.5}
                  min={1}
                  size="sm"
                  helpKey="bench_horn_aperture"
                />
                <div className="grid grid-cols-2 gap-3">
                  <MetrologyNumberField
                    id="bench-ltx"
                    label={tr('Кабель TX', 'Кабель TX')}
                    unitLabel="дБ"
                    value={txCableStr}
                    onChange={setTxCableStr}
                    step={0.2}
                    min={0}
                    size="sm"
                    helpKey="cable_loss"
                  />
                  <MetrologyNumberField
                    id="bench-lrx"
                    label={tr('Кабель RX', 'Кабель RX')}
                    unitLabel="дБ"
                    value={rxCableStr}
                    onChange={setRxCableStr}
                    step={0.2}
                    min={0}
                    size="sm"
                    helpKey="cable_loss"
                  />
                </div>
                <MetrologyNumberField
                  id="bench-vswr"
                  label={tr('КСХН рупорів', 'КСВН рупоров')}
                  value={hornVswrStr}
                  onChange={setHornVswrStr}
                  step={0.05}
                  min={1}
                  size="sm"
                  helpKey="vswr"
                />
                <div className="grid grid-cols-2 gap-3">
                  <MetrologyNumberField
                    id="bench-noise"
                    label={tr('Поріг шуму', 'Порог шума')}
                    unitLabel="дБм"
                    value={detectorNoiseStr}
                    onChange={setDetectorNoiseStr}
                    step={5}
                    allowNegative
                    size="sm"
                    helpKey="bench_dynamic_margin"
                  />
                  <MetrologyNumberField
                    id="bench-margin"
                    label={tr('Потрібний запас', 'Нужный запас')}
                    unitLabel="дБ"
                    value={requiredMarginStr}
                    onChange={setRequiredMarginStr}
                    step={5}
                    min={5}
                    size="sm"
                    helpKey="bench_dynamic_margin"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!result}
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

        {/* RIGHT STAGE: Interactive Bench Visualization, KPIs, Diagnostics & Guide */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
            {!result ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Перевірте параметри стенду: частота, потужність (у Вт/мВт/мкВт > 0), відстань, висота h, розкрив рупора і товщина хмари мають бути додатними, а КСХН ≥ 1.',
                  'Проверьте параметры стенда: частота, мощность (в Вт/мВт/мкВт > 0), расстояние, высота h, раскрыв рупора и толщина облака должны быть положительными, а КСВН ≥ 1.'
                )}
              </div>
            ) : (
              <>
                {/* 4 Hero Experiment KPIs (always show both dBm and linear W/mW/uW/nW) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <MathText text={tr('Ослаблення A_пил (−ΔS_21)', 'Ослабление A_пыл (−ΔS_21)')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                        {formatMetrologyNumber(result.cloudAttenuationDb, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr('Проникнення сигналу T', 'Проникновение сигнала T')}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(result.penetrationPct, 1)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">%</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr('Затримано', 'Задержано')}: {formatMetrologyNumber(result.blockedPct, 1)}%
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <MathText text={tr('Прийом через пил P_1', 'Приём через пыль P_1')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatSignedDb(result.cloudRxDbm, 1)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБм</span>
                    </div>
                    {cloudRxLinearKpi && (
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {cloudRxLinearKpi.formatted} {cloudRxLinearKpi.unit} (P₀: {formatSignedDb(result.baselineRxDbm, 1)} дБм)
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr('Запас над шумом', 'Запас над шумом')}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatSignedDb(result.cloudMarginDb, 1)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ</span>
                    </div>
                    {verdictCopy && (
                      <div className={`text-[11px] font-semibold mt-0.5 ${verdictCopy.tone}`}>
                        {verdictCopy.label}
                      </div>
                    )}
                  </div>
                </div>

                {/* Smart Recommendation Banner when Wattmeter margin is insufficient */}
                {result.switchToReceiverRecommended && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {tr(
                          'Динамічного запасу ватметра недостатньо для глибокого провалу сигналу на цій дальності. Рекомендуємо підключити вимірювальний приймач (у режимі Zero-Span) або збільшити потужність генератора.',
                          'Динамического запаса ваттметра недостаточно для глубокого провала сигнала на этой дальности. Рекомендуем подключить измерительный приёмник (в режиме Zero-Span) или увеличить мощность генератора.'
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDetectorChange('receiver')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tr('Перемкнути на приймач', 'Переключить на приёмник')}</span>
                    </button>
                  </div>
                )}

                {result.overloadRisk && (
                  <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/35 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-rose-950 dark:text-rose-100 leading-relaxed">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {tr(
                        `Увага: опорний сигнал без пилу (${formatSignedDb(result.baselineRxDbm, 1)} дБм) наближається до межі входу приладу (${detectorMaxStr} дБм). Зменште потужність генератора або встановіть зовнішній атенюатор 10–20 дБ на вході приймача!`,
                        `Внимание: опорный сигнал без пыли (${formatSignedDb(result.baselineRxDbm, 1)} дБм) приближается к пределу входа прибора (${detectorMaxStr} дБм). Уменьшите мощность генератора или поставьте внешний аттенюатор 10–20 дБ на входе приёмника!`
                      )}
                    </span>
                  </div>
                )}

                {/* Interactive Visualization Stage: 3D Stand + Radiation Patterns OR 2D Schematic */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {visualMode === '3d'
                        ? tr(
                            'Інтерактивний 3D-стенд із діаграмами направленності (ДН)',
                            'Интерактивный 3D-стенд с диаграммами направленности (ДН)'
                          )
                        : tr(
                            'Інженерна 2D-схема вимірювального ВЧ-стенду',
                            'Инженерная 2D-схема измерительного ВЧ-стенда'
                          )}
                    </div>
                    <div
                      role="tablist"
                      aria-label={tr('Вид візуалізації стенду', 'Вид визуализации стенда')}
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={visualMode === '3d'}
                        onClick={() => setVisualMode('3d')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          visualMode === '3d'
                            ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Box className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tr('3D Стенд + ДН', '3D Стенд + ДН')}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={visualMode === '2d'}
                        onClick={() => setVisualMode('2d')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          visualMode === '2d'
                            ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tr('2D Схема', '2D Схема')}</span>
                      </button>
                    </div>
                  </div>

                  {visualMode === '3d' ? (
                    <ExperimentBench3D
                      freqGhz={freqGhzNum}
                      genPowerDbm={genPowerDbm}
                      genPowerWatts={genPowerWatts}
                      distanceM={parseLocaleNumber(distanceStr)}
                      antennaHeightM={parseLocaleNumber(antennaHeightStr)}
                      hornModelLabel={hornModelLabel}
                      txGainDbi={parseLocaleNumber(txGainStr)}
                      rxGainDbi={parseLocaleNumber(rxGainStr)}
                      hornApertureCm={parseLocaleNumber(apertureCmStr)}
                      cloudThicknessM={parseLocaleNumber(cloudThicknessStr)}
                      cloudWidthM={parseLocaleNumber(cloudWidthStr)}
                      detectorType={detectorType}
                      result={result}
                    />
                  ) : (
                    <BenchExperimentDiagram
                      freqGhz={freqGhzNum}
                      genPowerDbm={genPowerDbm}
                      genPowerWatts={genPowerWatts}
                      distanceM={parseLocaleNumber(distanceStr)}
                      antennaHeightM={parseLocaleNumber(antennaHeightStr)}
                      hornModelLabel={hornModelLabel}
                      txGainDbi={parseLocaleNumber(txGainStr)}
                      rxGainDbi={parseLocaleNumber(rxGainStr)}
                      hornApertureCm={parseLocaleNumber(apertureCmStr)}
                      txCableLossDb={parseLocaleNumber(txCableStr)}
                      rxCableLossDb={parseLocaleNumber(rxCableStr)}
                      cloudThicknessM={parseLocaleNumber(cloudThicknessStr)}
                      cloudWidthM={parseLocaleNumber(cloudWidthStr)}
                      detectorType={detectorType}
                      detectorNoiseFloorDbm={parseLocaleNumber(detectorNoiseStr)}
                      result={result}
                    />
                  )}
                </div>

                {/* 3 Explicit Geometry & Metrology Health Checks */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Check 1: Far Field */}
                  <div
                    className={`rounded-xl border p-3.5 space-y-1.5 ${
                      result.isFarField
                        ? 'border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-amber-300/90 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {result.isFarField ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      )}
                      <span>{tr('Дальня зона (2D²/λ)', 'Дальняя зона (2D²/λ)')}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <MathText
                        text={
                          result.isFarField
                            ? tr(
                                `Норма: R = ${formatMetrologyNumber(parseLocaleNumber(distanceStr), 1)} м ≥ R_дз (${formatMetrologyNumber(result.farFieldM, 2)} м). Хвиля плоска.`,
                                `Норма: R = ${formatMetrologyNumber(parseLocaleNumber(distanceStr), 1)} м ≥ R_дз (${formatMetrologyNumber(result.farFieldM, 2)} м). Волна плоская.`
                              )
                            : tr(
                                `Ближня зона! Для ${hornModelLabel} відсуньте рупори мінімум на ${formatMetrologyNumber(result.farFieldM, 2)} м.`,
                                `Ближняя зона! Для ${hornModelLabel} отодвиньте рупоры минимум на ${formatMetrologyNumber(result.farFieldM, 2)} м.`
                              )
                        }
                      />
                    </p>
                  </div>

                  {/* Check 2: Ground Height (1.5 m), Fresnel & Two-Ray Ground Reflection */}
                  <div
                    className={`rounded-xl border p-3.5 space-y-1.5 ${
                      result.groundClearanceSafe && !result.groundReflectionInMainLobe && (result.diffractionSafe || mode === 'measure')
                        ? 'border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-amber-300/90 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {result.groundClearanceSafe && !result.groundReflectionInMainLobe && (result.diffractionSafe || mode === 'measure') ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      )}
                      <span>{tr('Висота h, земля і Френель', 'Высота h, земля и Френель')}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <MathText
                        text={
                          !result.groundClearanceSafe
                            ? tr(
                                `Низько над землею! Підніміть осі вище ${formatMetrologyNumber(result.minClearanceM, 2)} м (0,6·r_1).`,
                                `Низко над землёй! Поднимите оси выше ${formatMetrologyNumber(result.minClearanceM, 2)} м (0,6·r_1).`
                              )
                            : result.groundReflectionInMainLobe
                              ? tr(
                                  `Відбиття від ґрунту (ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°) потрапляє в головну пелюстку (θ_3дБ/2 = ${formatMetrologyNumber(result.beamwidthDeg / 2, 1)}°). Підніміть треноги або покладіть поглинач на R/2.`,
                                  `Отражение от грунта (ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°) попадает в главный лепесток (θ_3дБ/2 = ${formatMetrologyNumber(result.beamwidthDeg / 2, 1)}°). Поднимите треноги или положите поглотитель на R/2.`
                                )
                              : !result.diffractionSafe && mode === 'estimate'
                                ? tr(
                                    `Висота h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м у нормі, але хмара завузька — зробіть W ≥ ${formatMetrologyNumber(Math.max(result.fresnelRadiusM * 2, result.beamSpotDiameterM * 0.8), 2)} м.`,
                                    `Высота h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м в норме, но облако узковато — сделайте W ≥ ${formatMetrologyNumber(Math.max(result.fresnelRadiusM * 2, result.beamSpotDiameterM * 0.8), 2)} м.`
                                  )
                                : tr(
                                    `h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м > 0,6·r_1 (${formatMetrologyNumber(result.minClearanceM * 100, 0)} см), промінь не зачіпає землю (ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°).`,
                                    `h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м > 0,6·r_1 (${formatMetrologyNumber(result.minClearanceM * 100, 0)} см), луч не задевает землю (ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°).`
                                  )
                        }
                      />
                    </p>
                  </div>

                  {/* Check 3: Attenuation Share Visual */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <span>{tr('Баланс енергії у хмарі', 'Баланс энергии в облаке')}</span>
                      <span className="font-mono text-blue-700 dark:text-sky-400">
                        {formatMetrologyNumber(result.linearAttenuationRatio, 1)}×
                      </span>
                    </div>
                    <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                      <div
                        style={{ width: `${Math.max(2, Math.min(100, result.penetrationPct))}%` }}
                        className="bg-emerald-600 dark:bg-emerald-400 h-full transition-all duration-200"
                      />
                      <div
                        style={{ width: `${Math.max(0, Math.min(100, result.blockedPct))}%` }}
                        className="bg-slate-700 dark:bg-slate-500 h-full transition-all duration-200"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-600 dark:text-slate-400">
                      <span>{tr('Пройшло', 'Прошло')}: {formatMetrologyNumber(result.penetrationPct, 1)}%</span>
                      <span>{tr('Ослабл.', 'Ослабл.')}: {formatMetrologyNumber(result.blockedPct, 1)}%</span>
                    </div>
                  </div>
                </div>

                {/* Detailed Copyable Metrology Parameters */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Опорний сигнал без пилу (P_0)', 'Опорный сигнал без пыли (P_0)')}
                      value={formatSignedDb(result.baselineRxDbm, 2)}
                      unit="дБм"
                      subtext={
                        baselineRxLinearKpi
                          ? `${baselineRxLinearKpi.formatted} ${baselineRxLinearKpi.unit} · ${formatMetricWithPrefix(result.baselineVoltageV, 'В').formatted} ${formatMetricWithPrefix(result.baselineVoltageV, 'В').unit} (50 Ом)`
                          : undefined
                      }
                      helpKey="dbm"
                    />
                    <CopyableMetric
                      label={tr('Питоме ослаблення хмари α', 'Удельное ослабление облака α')}
                      value={formatMetrologyNumber(result.specificAlphaDbPerM, 2)}
                      unit="дБ/м"
                      subtext={
                        result.penetrationDepthM !== null
                          ? tr(
                              `Глибина 1/e (δ_e) ≈ ${formatMetrologyNumber(result.penetrationDepthM, 2)} м`,
                              `Глубина 1/e (δ_e) ≈ ${formatMetrologyNumber(result.penetrationDepthM, 2)} м`
                            )
                          : undefined
                      }
                      helpKey="bench_alpha"
                    />
                    <CopyableMetric
                      label={tr('Втрати у вільному просторі (FSPL)', 'Потери в свободном пространстве (FSPL)')}
                      value={formatMetrologyNumber(result.fsplDb, 2)}
                      unit="дБ"
                      helpKey="friis_fspl"
                    />
                    <CopyableMetric
                      label={tr('ЕІВП передавального рупора', 'ЭИИМ передающего рупора')}
                      value={formatSignedDb(result.eirpDbm, 2)}
                      unit="дБм"
                      subtext={`${formatMetricWithPrefix(result.eirpWatts, 'Вт').formatted} ${formatMetricWithPrefix(result.eirpWatts, 'Вт').unit}`}
                      helpKey="eirp_erp"
                    />
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Ширина променя рупора θ_3дБ', 'Ширина луча рупора θ_3дБ')}
                      value={formatMetrologyNumber(result.beamwidthDeg, 1)}
                      unit="°"
                      subtext={tr(
                        `Пляма на R/2: Ø ${formatMetrologyNumber(result.beamSpotDiameterM, 2)} м · Кут до землі ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°`,
                        `Пятно на R/2: Ø ${formatMetrologyNumber(result.beamSpotDiameterM, 2)} м · Угол к земле ψ = ${formatMetrologyNumber(result.groundGrazingAngleDeg, 1)}°`
                      )}
                      helpKey="bench_horn_aperture"
                    />
                    <CopyableMetric
                      label={tr('1-ша зона Френеля (радіус r_1)', '1-я зона Френеля (радиус r_1)')}
                      value={formatMetrologyNumber(result.fresnelRadiusM * 100, 1)}
                      unit="см"
                      subtext={tr(
                        `Мін. висота 0,6·r_1: ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см (задано h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м)`,
                        `Мин. высота 0,6·r_1: ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см (задано h = ${formatMetrologyNumber(result.antennaHeightM, 2)} м)`
                      )}
                      helpKey="fresnel_zone"
                    />
                    <CopyableMetric
                      label={tr('Густина потоку у зоні хмари S', 'Плотность потока в зоне облака S')}
                      value={formatMetricWithPrefix(result.powerDensityAtCloudWPerM2, 'Вт/м²').formatted}
                      unit={formatMetricWithPrefix(result.powerDensityAtCloudWPerM2, 'Вт/м²').unit}
                      helpKey="power_density"
                    />
                    <CopyableMetric
                      label={tr('Оцінка невизначеності U(ΔS_21), k = 2', 'Оценка неопределённости U(ΔS_21), k = 2')}
                      value={`±${formatMetrologyNumber(result.estimatedUncertaintyDb, 2)}`}
                      unit="дБ"
                      subtext={tr(
                        `Внесок неузгодженості рупорів: ±${formatMetrologyNumber(result.mismatchUncertaintyDb, 2)} дБ`,
                        `Вклад рассогласования рупоров: ±${formatMetrologyNumber(result.mismatchUncertaintyDb, 2)} дБ`
                      )}
                      helpKey="u_expanded"
                      emphasized
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Practical Metrologist Guide & Experiment Checklist */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-expanded={showGuide}
              onClick={() => setShowGuide((prev) => !prev)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-50">
                <Info className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span>
                  {tr(
                    'Практичні поради для стенду з антенами П6-23А та графітовим пилом',
                    'Практические советы для стенда с антеннами П6-23А и графитовой пылью'
                  )}
                </span>
              </span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showGuide && (
              <div className="px-5 pb-5 pt-1 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr('1. Особливості П6-23А і дальньої зони > 10 м', '1. Особенности П6-23А и дальней зоны > 10 м')}
                  </div>
                  <p>
                    <MathText
                      text={tr(
                        'П6-23А має великий розкрив (~42,5×32,5 см), тому на 10 ГГц її дальня зона R_дз ≈ 12 м — ставити рупори на 15–25 м абсолютно правильно! Площина поляризації проходить паралельно вузькій стороні розкриву; вирівняйте обидві антени строго паралельно на треногах (h ≈ 1,5–2 м).',
                        'П6-23А имеет большой раскрыв (~42,5×32,5 см), поэтому на 10 ГГц её дальняя зона R_дз ≈ 12 м — разносить рупоры на 15–25 м совершенно правильно! Плоскость поляризации проходит параллельно узкой стороне раскрыва; выровняйте обе антенны строго параллельно на треногах (h ≈ 1,5–2 м).'
                      )}
                    />
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-rose-700 dark:text-rose-400">
                    {tr('2. Захист техніки від струмопровідного графіту!', '2. Защита техники от токопроводящего графита!')}
                  </div>
                  <p>
                    {tr(
                      'Графітовий пил проводить струм і викликає замикання у вентиляції генератора та приймача! Закрийте відкриті розкриви П6-23А тонкою радіопрозорою плівкою (PTFE / поліетилен ≤ 0,1 мм — втрати < 0,05 дБ), а коаксіальні переходи 7/3,04 мм герметизуйте.',
                      'Графитовая пыль проводит ток и вызывает замыкания в вентиляции генератора и приёмника! Закройте открытые раскрывы П6-23А тонкой радиопрозрачной плёнкой (PTFE / полиэтилен ≤ 0,1 мм — потери < 0,05 дБ), а коаксиальные переходы 7/3,04 мм защитите от пыли.'
                    )}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr('3. Радянські генератори (мВт/Вт) і відносне калібрування', '3. Советские генераторы (мВт/Вт) и относительная калибровка')}
                  </div>
                  <p>
                    <MathText
                      text={tr(
                        'Для генераторів типу Г4-78…Г4-83 (шкала у мВт/Вт) зручно задавати потужність у мВт і вимірювати різницю ΔS_21 = P_0 − P_1 без зміни геометрії: це автоматично прибирає паспортну похибку ±20% ефективної площі П6-23А та втрати кабелів.',
                        'Для генераторов типа Г4-78…Г4-83 (шкала в мВт/Вт) удобно задавать мощность в мВт и измерять разность ΔS_21 = P_0 − P_1 без изменения геометрии: это автоматически исключает паспортную погрешность ±20% эффективной площади П6-23А и потери кабелей.'
                      )}
                    />
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr('4. Ватметр чи приймач на дальності > 15 м?', '4. Ваттметр или приёмник на дальности > 15 м?')}
                  </div>
                  <p>
                    {tr(
                      'На відстані 15–50 м сигнал на приймальному рупорі падає до −30…−55 дБм (мікровати — нановати). Термічний ватметр (М3-51/56) близький до порога чутливості й інерційний (50–300 мс), тому для тимчасової хмари на полігоні надійніший вимірювальний приймач або аналізатор спектра в режимі Zero-Span.',
                      'На расстоянии 15–50 м сигнал на приёмном рупоре падает до −30…−55 дБм (микроватты — нановатты). Термический ваттметр (М3-51/56) близок к порогу чувствительности и инерционен (50–300 мс), поэтому для временного облака на полигоне надёжнее измерительный приёмник или анализатор спектра в режиме Zero-Span.'
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
