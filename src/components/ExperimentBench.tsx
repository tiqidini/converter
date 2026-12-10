import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  BenchMode,
  DetectorType,
  GraphiteBenchResult,
  GraphiteRegime,
  calculateGraphiteBench,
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

interface ExperimentBenchProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

const FREQ_PRESETS_GHZ = [
  { label: '2,4 ГГц', value: '2.4' },
  { label: '5,8 ГГц', value: '5.8' },
  { label: '10 ГГц (X)', value: '10' },
  { label: '24 ГГц (K)', value: '24' },
];

interface BenchDiagramProps {
  freqGhz: number;
  genPowerDbm: number;
  distanceM: number;
  cloudThicknessM: number;
  detectorType: DetectorType;
  detectorNoiseFloorDbm: number;
  result: GraphiteBenchResult;
}

const BenchExperimentDiagram: React.FC<BenchDiagramProps> = ({
  freqGhz,
  genPowerDbm,
  distanceM,
  cloudThicknessM,
  detectorType,
  detectorNoiseFloorDbm,
  result,
}) => {
  const { tr } = useLang();

  // Visual mapping along the propagation zone (x: 190 -> 550, span 360px)
  const txTipX = 190;
  const rxTipX = 550;
  const propSpan = rxTipX - txTipX;
  const midX = (txTipX + rxTipX) / 2;
  const midY = 144;

  // Cloud visual width proportional to thickness / distance, clamped cleanly
  const thicknessRatio = Math.max(0.08, Math.min(0.46, cloudThicknessM / Math.max(0.2, distanceM)));
  const cloudW = propSpan * thicknessRatio;
  const cloudLeft = midX - cloudW / 2;
  const cloudRight = midX + cloudW / 2;

  // Cloud opacity scales smoothly with attenuation (0 dB -> subtle 0.16, 25+ dB -> dense 0.88)
  const cloudOpacity = Math.max(0.14, Math.min(0.88, 0.14 + (result.cloudAttenuationDb / 28) * 0.74));
  // Transmitted wave opacity scales with penetration (0.18 .. 1.0)
  const txWaveOpacity = Math.max(0.2, Math.min(1, Math.pow(result.penetrationPct / 100, 0.35)));

  // Far-field marker position along axis
  const ffRatio = Math.min(1.06, result.farFieldM / Math.max(0.1, distanceM));
  const ffX = txTipX + Math.min(0.94, Math.max(0.08, ffRatio)) * propSpan;

  // Fresnel ellipse vertical radius (scaled visually, bounded 24..54)
  const fresnelRy = Math.max(24, Math.min(54, 22 + (result.fresnelRadiusM / Math.max(0.15, distanceM * 0.25)) * 24));

  // Detector signal bar (relative to noiseFloor .. +10 dBm)
  const barMinDbm = Math.min(detectorNoiseFloorDbm - 10, -120);
  const barMaxDbm = Math.max(genPowerDbm, 15);
  const barSpan = Math.max(20, barMaxDbm - barMinDbm);
  const pctFor = (dbm: number) => Math.max(4, Math.min(96, ((dbm - barMinDbm) / barSpan) * 100));
  const noiseY = 182 - (pctFor(detectorNoiseFloorDbm) / 100) * 62;
  const baseY = 182 - (pctFor(result.baselineRxDbm) / 100) * 62;
  const cloudY = 182 - (pctFor(result.cloudRxDbm) / 100) * 62;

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
          f = {formatMetrologyNumber(freqGhz, 2)} {tr('ГГц', 'ГГц')} · λ ={' '}
          {formatMetrologyNumber(result.wavelengthCm, 2)} {tr('см', 'см')} · R ={' '}
          {formatMetrologyNumber(distanceM, 2)} {tr('м', 'м')}
        </span>
      </div>

      <div className="overflow-x-auto -mx-1 px-1 pb-1">
        <svg
          viewBox="0 0 760 284"
          className="w-full min-w-[540px] h-56 sm:h-68 block"
          role="img"
          aria-label={tr(
            `Схема стенду: генератор ${formatSignedDb(genPowerDbm, 1)} дБм, рупорна антена TX, хмара графітового пилу з ослабленням ${formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ, рупорна антена RX та ${detectorType === 'power_meter' ? 'ватметр' : 'вимірювальний приймач'}`,
            `Схема стенда: генератор ${formatSignedDb(genPowerDbm, 1)} дБм, рупорная антенна TX, облако графитовой пыли с ослаблением ${formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ, рупорная антенна RX и ${detectorType === 'power_meter' ? 'ваттметр' : 'измерительный приёмник'}`
          )}
        >
        {/* Subtle bench baseline / table surface */}
        <line
          x1="20"
          y1="238"
          x2="740"
          y2="238"
          className="stroke-slate-300 dark:stroke-slate-700"
          strokeWidth="1.4"
          strokeDasharray="6 4"
        />
        <text
          x="380"
          y="256"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[11px] font-sans"
        >
          {tr(
            `Площина столу / підлоги · мін. кліренс до осі променя ≥ ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см (0,6·r₁)`,
            `Плоскость стола / пола · мин. клиренс до оси луча ≥ ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см (0,6·r₁)`
          )}
        </text>

        {/* Generator Unit */}
        <rect
          x="16"
          y="104"
          width="102"
          height="80"
          rx="10"
          className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-sky-400"
          strokeWidth="2"
        />
        <text
          x="67"
          y="128"
          textAnchor="middle"
          className="fill-slate-900 dark:fill-slate-100 text-[11.5px] font-sans font-bold"
        >
          {tr('ГЕНЕРАТОР', 'ГЕНЕРАТОР')}
        </text>
        <text
          x="67"
          y="147"
          textAnchor="middle"
          className="fill-blue-700 dark:fill-sky-400 text-[12px] font-mono font-semibold"
        >
          {formatSignedDb(genPowerDbm, 1)} дБм
        </text>
        <text
          x="67"
          y="167"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono"
        >
          {formatMetrologyNumber(freqGhz, 2)} ГГц
        </text>

        {/* TX Coax Cable */}
        <line
          x1="118"
          y1={midY}
          x2="146"
          y2={midY}
          className="stroke-slate-600 dark:stroke-slate-300"
          strokeWidth="3"
        />

        {/* TX Pyramidal Horn Antenna */}
        <polygon
          points={`146,${midY - 8} 190,${midY - 30} 190,${midY + 30} 146,${midY + 8}`}
          className="fill-blue-100/80 dark:fill-sky-950/80 stroke-blue-700 dark:stroke-sky-400"
          strokeWidth="2"
        />
        <line
          x1="190"
          y1={midY - 30}
          x2="190"
          y2={midY + 30}
          className="stroke-blue-700 dark:stroke-sky-400"
          strokeWidth="2.4"
        />
        <text
          x="168"
          y={midY + 46}
          textAnchor="middle"
          className="fill-slate-700 dark:fill-slate-300 text-[11px] font-mono font-semibold"
        >
          TX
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
          y="58"
          textAnchor="middle"
          className="fill-sky-700 dark:fill-sky-300 text-[11px] font-mono"
        >
          {tr(
            `1-ша зона Френеля: r₁ = ${formatMetrologyNumber(result.fresnelRadiusM * 100, 1)} см (діам. ${formatMetrologyNumber(result.fresnelRadiusM * 200, 1)} см)`,
            `1-я зона Френеля: r₁ = ${formatMetrologyNumber(result.fresnelRadiusM * 100, 1)} см (диам. ${formatMetrologyNumber(result.fresnelRadiusM * 200, 1)} см)`
          )}
        </text>

        {/* Optical / RF Center Axis */}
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
          x={Math.min(510, Math.max(216, ffX))}
          y={midY + 75}
          textAnchor="middle"
          className={`text-[10.5px] font-mono font-semibold ${
            result.isFarField
              ? 'fill-emerald-700 dark:fill-emerald-400'
              : 'fill-amber-700 dark:fill-amber-400'
          }`}
        >
          {tr('R_дз', 'R_дз').replace('_дз', '')}
          <tspan dy="2" fontSize="8">
            дз
          </tspan>
          <tspan dy="-2"> = {formatMetrologyNumber(result.farFieldM, 2)} м</tspan>
        </text>

        {/* Incident Wavefront Arcs (TX -> Cloud) */}
        {[0.25, 0.5, 0.78].map((frac, idx) => {
          const wx = txTipX + frac * Math.max(24, cloudLeft - txTipX - 6);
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
          {/* Outer soft graphite plume */}
          <ellipse
            cx={midX}
            cy={midY}
            rx={cloudW / 2 + 10}
            ry={62}
            className="fill-slate-700 dark:fill-slate-300"
            fillOpacity={cloudOpacity * 0.35}
          />
          {/* Core dense graphite cloud */}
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
          {/* Conductive graphite flakes/particles */}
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
          {/* Cloud thickness & attenuation badge inside diagram */}
          <rect
            x={midX - 78}
            y={midY - 21}
            width="156"
            height="42"
            rx="8"
            className="fill-white/95 dark:fill-slate-950/95 stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.3"
          />
          <text
            x={midX}
            y={midY - 4}
            textAnchor="middle"
            className="fill-slate-900 dark:fill-slate-50 text-[11px] font-mono font-bold"
          >
            −{formatMetrologyNumber(result.cloudAttenuationDb, 1)} дБ ({formatMetrologyNumber(result.penetrationPct, 1)}%)
          </text>
          <text
            x={midX}
            y={midY + 13}
            textAnchor="middle"
            className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono"
          >
            {tr('Графіт', 'Графит')} d = {formatMetrologyNumber(cloudThicknessM, 2)} м
          </text>
        </g>

        {/* Transmitted Attenuated Wavefront Arcs (Cloud -> RX) */}
        {[0.25, 0.55, 0.85].map((frac, idx) => {
          const wx = cloudRight + 6 + frac * Math.max(24, rxTipX - cloudRight - 14);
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

        {/* RX Pyramidal Horn Antenna */}
        <polygon
          points={`550,${midY - 30} 594,${midY - 8} 594,${midY + 8} 550,${midY + 30}`}
          className="fill-emerald-100/80 dark:fill-emerald-950/70 stroke-emerald-700 dark:stroke-emerald-400"
          strokeWidth="2"
        />
        <line
          x1="550"
          y1={midY - 30}
          x2="550"
          y2={midY + 30}
          className="stroke-emerald-700 dark:stroke-emerald-400"
          strokeWidth="2.4"
        />
        <text
          x="572"
          y={midY + 46}
          textAnchor="middle"
          className="fill-slate-700 dark:fill-slate-300 text-[11px] font-mono font-semibold"
        >
          RX
        </text>

        {/* RX Coax Cable */}
        <line
          x1="594"
          y1={midY}
          x2="622"
          y2={midY}
          className="stroke-slate-600 dark:stroke-slate-300"
          strokeWidth="3"
        />

        {/* Detector Box (Power Meter OR Measuring Receiver) */}
        <rect
          x="622"
          y="94"
          width="124"
          height="100"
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
          x="672"
          y="114"
          textAnchor="middle"
          className="fill-slate-900 dark:fill-slate-100 text-[10.5px] font-sans font-bold"
        >
          {detectorType === 'power_meter'
            ? tr('ВАТМЕТР', 'ВАТТМЕТР')
            : tr('ПРИЙМАЧ', 'ПРИЁМНИК')}
        </text>
        <text
          x="672"
          y="133"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
        >
          P₀: {formatSignedDb(result.baselineRxDbm, 1)}
        </text>
        <text
          x="672"
          y="152"
          textAnchor="middle"
          className="fill-blue-700 dark:fill-sky-400 text-[11.5px] font-mono font-bold"
        >
          P₁: {formatSignedDb(result.cloudRxDbm, 1)}
        </text>
        <text
          x="672"
          y="170"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono"
        >
          {tr('Шум', 'Шум')}: {formatSignedDb(detectorNoiseFloorDbm, 0)}
        </text>
        <text
          x="672"
          y="186"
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
          x="726"
          y="118"
          width="10"
          height="64"
          rx="3"
          className="fill-slate-200 dark:fill-slate-800"
        />
        {/* Clean air level faint bar */}
        <rect
          x="726"
          y={baseY}
          width="10"
          height={Math.max(2, 182 - baseY)}
          rx="3"
          className="fill-blue-500/35 dark:fill-sky-400/35"
        />
        {/* Cloud attenuated level solid bar */}
        <rect
          x="726"
          y={cloudY}
          width="10"
          height={Math.max(2, 182 - cloudY)}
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
          x1="723"
          y1={noiseY}
          x2="739"
          y2={noiseY}
          className="stroke-rose-600 dark:stroke-rose-400"
          strokeWidth="1.8"
        />

        {/* Distance dimension bracket at top */}
        <line
          x1={txTipX}
          y1="28"
          x2={rxTipX}
          y2="28"
          className="stroke-slate-400 dark:stroke-slate-600"
          strokeWidth="1.2"
        />
        <line x1={txTipX} y1="22" x2={txTipX} y2="34" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.2" />
        <line x1={rxTipX} y1="22" x2={rxTipX} y2="34" className="stroke-slate-400 dark:stroke-slate-600" strokeWidth="1.2" />
        <text
          x={midX}
          y="20"
          textAnchor="middle"
          className="fill-slate-700 dark:fill-slate-200 text-[11.5px] font-mono font-semibold"
        >
          {tr('Відстань між рупорами', 'Расстояние между рупорами')} R = {formatMetrologyNumber(distanceM, 2)} м
        </text>
        </svg>
      </div>
    </div>
  );
};

export const ExperimentBench: React.FC<ExperimentBenchProps> = ({ onSaveEntry }) => {
  const { tr } = useLang();

  const [mode, setMode] = useState<BenchMode>('estimate');
  const [freqGhzStr, setFreqGhzStr] = useState<string>('10');
  const [distanceStr, setDistanceStr] = useState<string>('2.0');
  const [detectorType, setDetectorType] = useState<DetectorType>('receiver');
  const [detectorNoiseStr, setDetectorNoiseStr] = useState<string>('-115');
  const [detectorMaxStr, setDetectorMaxStr] = useState<string>('0');
  const [requiredMarginStr, setRequiredMarginStr] = useState<string>('30');

  // Hardware & RF chain parameters
  const [genPowerStr, setGenPowerStr] = useState<string>('10');
  const [txGainStr, setTxGainStr] = useState<string>('15');
  const [rxGainStr, setRxGainStr] = useState<string>('15');
  const [apertureCmStr, setApertureCmStr] = useState<string>('12');
  const [txCableStr, setTxCableStr] = useState<string>('1.2');
  const [rxCableStr, setRxCableStr] = useState<string>('1.2');
  const [hornVswrStr, setHornVswrStr] = useState<string>('1.35');

  // Graphite cloud parameters (estimate mode)
  const [cloudThicknessStr, setCloudThicknessStr] = useState<string>('0.6');
  const [cloudWidthStr, setCloudWidthStr] = useState<string>('0.8');
  const [dustConcStr, setDustConcStr] = useState<string>('80');
  const [dustRegime, setDustRegime] = useState<GraphiteRegime>('coarse_flakes');
  const [customAlphaStr, setCustomAlphaStr] = useState<string>('15');

  // Measured readings (measure mode)
  const [measBaseStr, setMeasBaseStr] = useState<string>('-21.5');
  const [measCloudStr, setMeasCloudStr] = useState<string>('-34.2');

  // Disclosures
  const [showHardware, setShowHardware] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [justSaved, setJustSaved] = useState(false);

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

  const result = useMemo(() => {
    return calculateGraphiteBench({
      mode,
      freqGhz: parseLocaleNumber(freqGhzStr),
      genPowerDbm: parseLocaleNumber(genPowerStr),
      txGainDbi: parseLocaleNumber(txGainStr),
      rxGainDbi: parseLocaleNumber(rxGainStr),
      hornApertureCm: parseLocaleNumber(apertureCmStr),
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
      measuredBaselineDbm: parseLocaleNumber(measBaseStr),
      measuredCloudDbm: parseLocaleNumber(measCloudStr),
    });
  }, [
    mode,
    freqGhzStr,
    genPowerStr,
    txGainStr,
    rxGainStr,
    apertureCmStr,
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
    measBaseStr,
    measCloudStr,
  ]);

  const handleApplyOptimalDistance = () => {
    if (!result) return;
    setDistanceStr(result.recommendedSweetSpotM.toFixed(2));
  };

  const handleSave = () => {
    if (!result) return;
    const detName =
      detectorType === 'power_meter'
        ? tr('Ватметр', 'Ваттметр')
        : tr('Вимірювальний приймач', 'Измерительный приёмник');
    onSaveEntry({
      category: 'bench',
      title:
        mode === 'estimate'
          ? tr('ВЧ-стенд (прогноз): хмара графітового пилу', 'ВЧ-стенд (прогноз): облако графитовой пыли')
          : tr('ВЧ-стенд (вимірювання ΔS_21): графітовий пил', 'ВЧ-стенд (измерение ΔS_21): графитовая пыль'),
      inputSummary: `${freqGhzStr} ГГц · R = ${distanceStr} м · d = ${cloudThicknessStr} м · ${detName}`,
      resultSummary: `A_пил = ${formatMetrologyNumber(result.cloudAttenuationDb, 2)} дБ · T = ${formatMetrologyNumber(result.penetrationPct, 1)}% · α = ${formatMetrologyNumber(result.specificAlphaDbPerM, 2)} дБ/м · U = ±${formatMetrologyNumber(result.estimatedUncertaintyDb, 2)} дБ`,
      note: tr(
        `Опорний P_0 = ${formatSignedDb(result.baselineRxDbm, 1)} дБм → через пил P_1 = ${formatSignedDb(result.cloudRxDbm, 1)} дБм · R_дз = ${formatMetrologyNumber(result.farFieldM, 2)} м`,
        `Опорный P_0 = ${formatSignedDb(result.baselineRxDbm, 1)} дБм → через пыль P_1 = ${formatSignedDb(result.cloudRxDbm, 1)} дБм · R_дз = ${formatMetrologyNumber(result.farFieldM, 2)} м`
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

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              'Генератор ВЧ · Рупорні антени · Тимчасова хмара графітового пилу · Ватметр / Приймач',
              'Генератор ВЧ · Рупорные антенны · Временное облако графитовой пыли · Ваттметр / Приёмник'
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
          {/* Frequency & Band Presets */}
          <div className="space-y-2.5">
            <MetrologyNumberField
              id="bench-freq"
              label={tr('Частота генератора f', 'Частота генератора f')}
              unitLabel="ГГц"
              value={freqGhzStr}
              onChange={setFreqGhzStr}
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
                  onClick={() => setFreqGhzStr(p.value)}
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
          </div>

          {/* Distance + Smart Advisor */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <MetrologyNumberField
              id="bench-dist"
              label={tr('Відстань між рупорами R', 'Расстояние между рупорами R')}
              unitLabel="м"
              value={distanceStr}
              onChange={setDistanceStr}
              step={0.1}
              min={0.1}
              size="sm"
              helpKey="far_field"
              slider={{ min: 0.3, max: 10, step: 0.1, minLabel: '0,3 м', maxLabel: '10 м' }}
            />

            {result && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                    <span>{tr('Підбір відстані R', 'Подбор расстояния R')}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatMetrologyNumber(result.recommendedMinDistM, 2)}–
                    {formatMetrologyNumber(result.recommendedMaxDistM, 1)} м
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
                      `Підібрати оптимальну (${formatMetrologyNumber(result.recommendedSweetSpotM, 2)} м)`,
                      `Подобрать оптимальную (${formatMetrologyNumber(result.recommendedSweetSpotM, 2)} м)`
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
                    'Поріг ~ −65 дБм · висока абсолютна точність, але інерційність 50–300 мс може «згладити» коротку хмару.',
                    'Порог ~ −65 дБм · высокая абсолютная точность, но инерционность 50–300 мс может «сгладить» короткое облако.'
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
                  slider={{ min: 0.1, max: 3, step: 0.05, minLabel: '0,1 м', maxLabel: '3,0 м' }}
                />

                <MetrologyNumberField
                  id="bench-cloud-w"
                  label={tr('Ширина (переріз) хмари W', 'Ширина (сечение) облака W')}
                  unitLabel="м"
                  value={cloudWidthStr}
                  onChange={setCloudWidthStr}
                  step={0.1}
                  min={0.05}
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
                <MetrologyNumberField
                  id="bench-p0"
                  label={tr('Опорний рівень P_0 (чисте повітря)', 'Опорный уровень P_0 (чистый воздух)')}
                  unitLabel="дБм"
                  value={measBaseStr}
                  onChange={setMeasBaseStr}
                  step={0.5}
                  allowNegative
                  size="sm"
                  helpKey="bench_cloud_attenuation"
                />
                <MetrologyNumberField
                  id="bench-p1"
                  label={tr('Рівень через пил P_1 (мінімум)', 'Уровень через пыль P_1 (минимум)')}
                  unitLabel="дБм"
                  value={measCloudStr}
                  onChange={setMeasCloudStr}
                  step={0.5}
                  allowNegative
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
                <MetrologyNumberField
                  id="bench-pgen"
                  label={tr('Потужність генератора P_ген', 'Мощность генератора P_ген')}
                  unitLabel="дБм"
                  value={genPowerStr}
                  onChange={setGenPowerStr}
                  step={1}
                  allowNegative
                  size="sm"
                  helpKey="dbm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <MetrologyNumberField
                    id="bench-gtx"
                    label="G TX"
                    unitLabel="дБі"
                    value={txGainStr}
                    onChange={setTxGainStr}
                    step={1}
                    size="sm"
                    helpKey="antenna_gain"
                  />
                  <MetrologyNumberField
                    id="bench-grx"
                    label="G RX"
                    unitLabel="дБі"
                    value={rxGainStr}
                    onChange={setRxGainStr}
                    step={1}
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
                  step={1}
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
                  'Перевірте параметри стенду: частота, відстань, розкрив рупора і товщина хмари мають бути додатними, а КСХН ≥ 1.',
                  'Проверьте параметры стенда: частота, расстояние, раскрыв рупора и толщина облака должны быть положительными, а КСВН ≥ 1.'
                )}
              </div>
            ) : (
              <>
                {/* 4 Hero Experiment KPIs */}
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
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      P₀ = {formatSignedDb(result.baselineRxDbm, 1)} дБм
                    </div>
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
                          'Динамічного запасу ватметра недостатньо для глибокого провалу сигналу в хмарі графіту. Рекомендуємо підключити вимірювальний приймач (у режимі Zero-Span).',
                          'Динамического запаса ваттметра недостаточно для глубокого провала сигнала в облаке графита. Рекомендуем подключить измерительный приёмник (в режиме Zero-Span).'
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

                {/* Interactive Live SVG Schematic */}
                <BenchExperimentDiagram
                  freqGhz={parseLocaleNumber(freqGhzStr)}
                  genPowerDbm={parseLocaleNumber(genPowerStr)}
                  distanceM={parseLocaleNumber(distanceStr)}
                  cloudThicknessM={parseLocaleNumber(cloudThicknessStr)}
                  detectorType={detectorType}
                  detectorNoiseFloorDbm={parseLocaleNumber(detectorNoiseStr)}
                  result={result}
                />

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
                                `Норма: R = ${formatMetrologyNumber(parseLocaleNumber(distanceStr), 2)} м ≥ R_дз (${formatMetrologyNumber(result.farFieldM, 2)} м). Хвиля плоска.`,
                                `Норма: R = ${formatMetrologyNumber(parseLocaleNumber(distanceStr), 2)} м ≥ R_дз (${formatMetrologyNumber(result.farFieldM, 2)} м). Волна плоская.`
                              )
                            : tr(
                                `Ближня зона! Відсуньте рупори мінімум на ${formatMetrologyNumber(result.farFieldM, 2)} м, інакше результати будуть спотворені.`,
                                `Ближняя зона! Отодвиньте рупоры минимум на ${formatMetrologyNumber(result.farFieldM, 2)} м, иначе результаты будут искажены.`
                              )
                        }
                      />
                    </p>
                  </div>

                  {/* Check 2: Fresnel & Edge Diffraction */}
                  <div
                    className={`rounded-xl border p-3.5 space-y-1.5 ${
                      result.diffractionSafe || mode === 'measure'
                        ? 'border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-amber-300/90 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {result.diffractionSafe || mode === 'measure' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      )}
                      <span>{tr('Френель і обхід хмари', 'Френель и обход облака')}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {result.diffractionSafe || mode === 'measure'
                        ? tr(
                            `Ширина хмари перекриває 2·r₁ (${formatMetrologyNumber(result.fresnelRadiusM * 200, 0)} см). Підніміть осі ≥ ${formatMetrologyNumber(result.minClearanceM * 100, 0)} см над столом.`,
                            `Ширина облака перекрывает 2·r₁ (${formatMetrologyNumber(result.fresnelRadiusM * 200, 0)} см). Поднимите оси ≥ ${formatMetrologyNumber(result.minClearanceM * 100, 0)} см над столом.`
                          )
                        : tr(
                            `Вузька хмара! Хвиля обійде краї (дифракція). Зробіть ширину хмари ≥ ${formatMetrologyNumber(Math.max(result.fresnelRadiusM * 2, result.beamSpotDiameterM * 0.8) * 100, 0)} см.`,
                            `Узкое облако! Волна обойдёт края (дифракция). Сделайте ширину облака ≥ ${formatMetrologyNumber(Math.max(result.fresnelRadiusM * 2, result.beamSpotDiameterM * 0.8) * 100, 0)} см.`
                          )}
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
                      subtext={`${formatMetricWithPrefix(result.baselineRxWatts, 'Вт').formatted} ${formatMetricWithPrefix(result.baselineRxWatts, 'Вт').unit}`}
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
                        `Пляма на відстані R/2: Ø ${formatMetrologyNumber(result.beamSpotDiameterM * 100, 1)} см`,
                        `Пятно на расстоянии R/2: Ø ${formatMetrologyNumber(result.beamSpotDiameterM * 100, 1)} см`
                      )}
                      helpKey="bench_horn_aperture"
                    />
                    <CopyableMetric
                      label={tr('1-ша зона Френеля (радіус r_1)', '1-я зона Френеля (радиус r_1)')}
                      value={formatMetrologyNumber(result.fresnelRadiusM * 100, 1)}
                      unit="см"
                      subtext={tr(
                        `Мін. висота над столом (0,6·r_1): ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см`,
                        `Мин. высота над столом (0,6·r_1): ${formatMetrologyNumber(result.minClearanceM * 100, 1)} см`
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
                    'Практичні поради та чек-лист проведення досліду з графітовим пилом',
                    'Практические советы и чек-лист проведения опыта с графитовой пылью'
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
                    {tr('1. Ватметр чи вимірювальний приймач?', '1. Ваттметр или измерительный приёмник?')}
                  </div>
                  <p>
                    {tr(
                      'Для тимчасової хмари кращий вимірювальний приймач (або аналізатор спектра) у режимі Zero-Span (нульова смуга огляду, RBW 10–100 кГц): він дає запас 90–110 дБ і записує точний профіль провалу сигналу в часі. Термічний ватметр зручний для статичних вимірів, але його інерційність (50–300 мс) занизить пік ослаблення.',
                      'Для временного облака лучше измерительный приёмник (или анализатор спектра) в режиме Zero-Span (нулевая полоса обзора, RBW 10–100 кГц): он даёт запас 90–110 дБ и записывает точный профиль провала сигнала во времени. Термический ваттметр удобен для статики, но его инерционность (50–300 мс) занизит пик ослабления.'
                    )}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-rose-700 dark:text-rose-400">
                    {tr('2. Захист техніки від струмопровідного графіту!', '2. Защита техники от токопроводящего графита!')}
                  </div>
                  <p>
                    {tr(
                      'Графітовий пил добре проводить струм і викликає короткі замикання у вентиляції приладів! Закрийте розкриви рупорів тонкою радіопрозорою плівкою (PTFE / поліетилен ≤ 0,1 мм — втрати < 0,05 дБ), а генератор і приймач винесіть за герметичну перегородку довгими коаксіалами.',
                      'Графитовая пыль отлично проводит ток и вызывает короткие замыкания в вентиляции приборов! Закройте раскрывы рупоров тонкой радиопрозрачной плёнкой (PTFE / полиэтилен ≤ 0,1 мм — потери < 0,05 дБ), а генератор и приёмник вынесите за перегородку на коаксиальных кабелях.'
                    )}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr('3. Метод відносного калібрування (ΔS₂₁)', '3. Метод относительной калибровки (ΔS₂₁)')}
                  </div>
                  <p>
                    <MathText
                      text={tr(
                        'Не змінюючи положення рупорів, зафіксуйте опорний рівень P_0 у чистому повітрі (у режимі «Вимірювання»), потім запустіть хмару і зафіксуйте мінімум P_1. Різниця A_пил = P_0 − P_1 автоматично виключає неточність підсилення рупорів, втрати кабелів і FSPL.',
                        'Не меняя положения рупоров, зафиксируйте опорный уровень P_0 в чистом воздухе (в режиме «Измерение»), затем запустите облако и зафиксируйте минимум P_1. Разность A_пыл = P_0 − P_1 автоматически исключает погрешность усиления рупоров, кабелей и FSPL.'
                      )}
                    />
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr('4. Поляризація, стіл і узгодження тракту', '4. Поляризация, стол и согласование тракта')}
                  </div>
                  <p>
                    {tr(
                      'Вирівняйте E-площини обох рупорів строго паралельно (співполяризація). Покладіть на стіл під променем шматок радіопоглинача (пірамідальний поролон), щоб відбита від столу хвиля не обійшла хмару. При КСХН рупорів > 1,5 додайте узгоджувальний атенюатор 3–6 дБ на вихід генератора.',
                      'Выровняйте E-плоскости обоих рупоров строго параллельно (сополяризация). Положите на стол под лучом кусок радиопоглотителя (пирамидальный поролон), чтобы отражённая от стола волна не обошла облако. При КСВН рупоров > 1,5 добавьте согласующий аттенюатор 3–6 дБ на выход генератора.'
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
