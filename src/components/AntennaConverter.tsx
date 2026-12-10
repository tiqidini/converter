import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import {
  VswrInputMode,
  calculateVswrMetrics,
  calculateRfLink,
  calculateAntennaField,
  formatMetrologyNumber,
  formatSignedDb,
  formatMetricWithPrefix,
} from '../utils/metrology';
import { JournalEntry } from '../types/history';
import { CopyableMetric } from './CopyableMetric';
import {
  EmcFieldStrengthDiagram,
  VswrPowerAndWaveDiagram,
} from './MetrologyDiagrams';

interface AntennaConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

type AntennaSubTab = 'vswr' | 'link' | 'field';

const QUALITY_TEXT: Record<
  'excellent' | 'good' | 'acceptable' | 'poor',
  { label: string; glyph: string; toneClass: string }
> = {
  excellent: {
    label: 'Эталонное согласование (КСВН ≤ 1,2)',
    glyph: '●',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
  },
  good: {
    label: 'Хорошее согласование (КСВН ≤ 1,5)',
    glyph: '●',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
  },
  acceptable: {
    label: 'Допустимое рассогласование (КСВН ≤ 2,0)',
    glyph: '▲',
    toneClass: 'text-amber-700 dark:text-amber-400',
  },
  poor: {
    label: 'Высокий уровень отражений (КСВН > 2,0)',
    glyph: '✖',
    toneClass: 'text-rose-700 dark:text-rose-400',
  },
};

export const AntennaConverter: React.FC<AntennaConverterProps> = ({ onSaveEntry }) => {
  const [subTab, setSubTab] = useState<AntennaSubTab>('vswr');
  const [justSaved, setJustSaved] = useState(false);

  // VSWR state
  const [vswrMode, setVswrMode] = useState<VswrInputMode>('vswr');
  const [vswrValStr, setVswrValStr] = useState<string>('1.5');
  const [sourceVswrStr, setSourceVswrStr] = useState<string>('1.2');

  // RF Link / Friis state
  const [freqStr, setFreqStr] = useState<string>('2450');
  const [freqUnit, setFreqUnit] = useState<'mhz' | 'ghz'>('mhz');
  const [distStr, setDistStr] = useState<string>('1.0');
  const [distUnit, setDistUnit] = useState<'km' | 'm'>('km');
  const [txPowerStr, setTxPowerStr] = useState<string>('20');
  const [txLossStr, setTxLossStr] = useState<string>('1.5');
  const [txGainStr, setTxGainStr] = useState<string>('12');
  const [rxGainStr, setRxGainStr] = useState<string>('12');
  const [rxLossStr, setRxLossStr] = useState<string>('1.5');
  const [apertureStr, setApertureStr] = useState<string>('0.4');

  // Antenna Factor & Field Strength state
  const [afFreqStr, setAfFreqStr] = useState<string>('100');
  const [afMode, setAfMode] = useState<'gain_dbi' | 'af_db_m'>('gain_dbi');
  const [afValueStr, setAfValueStr] = useState<string>('2.15');
  const [rxDbuvStr, setRxDbuvStr] = useState<string>('65');
  const [afZ0, setAfZ0] = useState<number>(50);

  const vswrResult = useMemo(() => {
    const val = parseFloat(vswrValStr.replace(',', '.'));
    const src = parseFloat(sourceVswrStr.replace(',', '.'));
    return calculateVswrMetrics(val, vswrMode, Number.isFinite(src) ? src : undefined);
  }, [vswrValStr, vswrMode, sourceVswrStr]);

  const linkResult = useMemo(() => {
    const fRaw = parseFloat(freqStr.replace(',', '.'));
    const dRaw = parseFloat(distStr.replace(',', '.'));
    const freqMhz = freqUnit === 'ghz' ? fRaw * 1000 : fRaw;
    const distanceKm = distUnit === 'm' ? dRaw / 1000 : dRaw;
    return calculateRfLink({
      freqMhz,
      distanceKm,
      txPowerDbm: parseFloat(txPowerStr.replace(',', '.')),
      txCableLossDb: parseFloat(txLossStr.replace(',', '.')),
      txGainDbi: parseFloat(txGainStr.replace(',', '.')),
      rxGainDbi: parseFloat(rxGainStr.replace(',', '.')),
      rxCableLossDb: parseFloat(rxLossStr.replace(',', '.')),
      apertureMeters: parseFloat(apertureStr.replace(',', '.')),
    });
  }, [
    freqStr,
    freqUnit,
    distStr,
    distUnit,
    txPowerStr,
    txLossStr,
    txGainStr,
    rxGainStr,
    rxLossStr,
    apertureStr,
  ]);

  const fieldResult = useMemo(() => {
    return calculateAntennaField(
      parseFloat(afFreqStr.replace(',', '.')),
      parseFloat(afValueStr.replace(',', '.')),
      afMode,
      parseFloat(rxDbuvStr.replace(',', '.')),
      afZ0
    );
  }, [afFreqStr, afValueStr, afMode, rxDbuvStr, afZ0]);

  const triggerSaved = () => {
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleSaveVswr = () => {
    if (!vswrResult) return;
    onSaveEntry({
      category: 'antenna',
      title: 'Расчёт согласования (КСВН / RL)',
      inputSummary: `КСВН ${formatMetrologyNumber(vswrResult.vswr, 3)} · Источник ${sourceVswrStr || '—'}`,
      resultSummary: `RL ${formatMetrologyNumber(vswrResult.returnLossDb, 2)} дБ · |Γ| ${formatMetrologyNumber(vswrResult.gamma, 3)} · Потери ${formatMetrologyNumber(vswrResult.mismatchLossDb, 3)} дБ`,
    });
    triggerSaved();
  };

  const handleSaveLink = () => {
    if (!linkResult) return;
    onSaveEntry({
      category: 'antenna',
      title: 'Бюджет радиолинии (Фриис)',
      inputSummary: `${freqStr} ${freqUnit === 'ghz' ? 'ГГц' : 'МГц'} · ${distStr} ${distUnit === 'km' ? 'км' : 'м'} · Ptx ${txPowerStr} дБм`,
      resultSummary: `FSPL ${formatMetrologyNumber(linkResult.fsplDb, 2)} дБ · EIRP ${formatSignedDb(linkResult.eirpDbm)} дБм · Prx ${formatSignedDb(linkResult.rxPowerDbm)} дБм`,
    });
    triggerSaved();
  };

  const handleSaveField = () => {
    if (!fieldResult) return;
    onSaveEntry({
      category: 'antenna',
      title: 'Калибровка антенны (AF) и поле',
      inputSummary: `${afFreqStr} МГц · Uпр ${rxDbuvStr} дБмкВ · ${afZ0} Ом`,
      resultSummary: `AF ${formatMetrologyNumber(fieldResult.antennaFactorDbPerM, 2)} дБ/м · E ${formatMetrologyNumber(fieldResult.fieldStrengthDbuvPerM, 2)} дБмкВ/м`,
    });
    triggerSaved();
  };

  // Generate SVG VSWR curve (compact 420x218 viewBox for crisp mobile + desktop rendering)
  const vswrCurvePath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 72; i++) {
      const v = 1.04 + (i / 72) * 3.96; // 1.04 to 5.0
      const g = (v - 1) / (v + 1);
      const rl = Math.min(36, -20 * Math.log10(g));
      const x = 52 + ((v - 1) / 4) * 348;
      const y = 184 - (rl / 36) * 160;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  const vswrDotCoords = useMemo(() => {
    if (!vswrResult) return null;
    const clampedV = Math.max(1.04, Math.min(5.0, vswrResult.vswr));
    const clampedRl = Math.max(0, Math.min(36, vswrResult.returnLossDb));
    return {
      x: 52 + ((clampedV - 1) / 4) * 348,
      y: 184 - (clampedRl / 36) * 160,
    };
  }, [vswrResult]);

  // Link budget waterfall points
  const waterfallSteps = useMemo(() => {
    if (!linkResult) return [];
    const pTx = parseFloat(txPowerStr.replace(',', '.')) || 0;
    const lTx = parseFloat(txLossStr.replace(',', '.')) || 0;
    const gTx = parseFloat(txGainStr.replace(',', '.')) || 0;
    const gRx = parseFloat(rxGainStr.replace(',', '.')) || 0;
    const lRx = parseFloat(rxLossStr.replace(',', '.')) || 0;

    const s1 = pTx;
    const s2 = s1 - lTx;
    const s3 = s2 + gTx; // EIRP
    const s4 = s3 - linkResult.fsplDb; // At RX antenna
    const s5 = s4 + gRx;
    const s6 = s5 - lRx; // Prx

    return [
      { label: 'P_tx', val: s1 },
      { label: '−L_tx', val: s2 },
      { label: 'EIRP', val: s3 },
      { label: '−FSPL', val: s4 },
      { label: '+G_rx', val: s5 },
      { label: 'P_rx', val: s6 },
    ];
  }, [linkResult, txPowerStr, txLossStr, txGainStr, rxGainStr, rxLossStr]);

  return (
    <div className="space-y-6">
      {/* Header & Workspace Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Согласование тракта · Распространение радиоволн · ЭМС и калибровка
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            Антенны и ВЧ-тракт
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Разделы антенных расчётов"
          className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-full sm:w-auto"
        >
          {(
            [
              { id: 'vswr', label: 'КСВН и отражение' },
              { id: 'link', label: 'Трасса Фрииса и ЭИИМ' },
              { id: 'field', label: 'Фактор антенны (AF)' },
            ] as Array<{ id: AntennaSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`flex-1 sm:flex-initial px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors text-center cursor-pointer ${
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

      {/* SUB-TAB 1: VSWR & MISMATCH */}
      {subTab === 'vswr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <label
                htmlFor="vswr-mode"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                Входной параметр согласования
              </label>
              <select
                id="vswr-mode"
                value={vswrMode}
                onChange={(e) => {
                  const nextMode = e.target.value as VswrInputMode;
                  setVswrMode(nextMode);
                  if (vswrResult) {
                    if (nextMode === 'vswr') setVswrValStr(vswrResult.vswr.toFixed(2));
                    else if (nextMode === 'rl')
                      setVswrValStr(
                        Number.isFinite(vswrResult.returnLossDb)
                          ? vswrResult.returnLossDb.toFixed(2)
                          : '40'
                      );
                    else if (nextMode === 'gamma') setVswrValStr(vswrResult.gamma.toFixed(3));
                    else setVswrValStr(vswrResult.reflectedPowerPct.toFixed(2));
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
              >
                <option value="vswr">КСВН (VSWR, ≥ 1,0)</option>
                <option value="rl">Обратные потери RL / |S₁₁| (дБ)</option>
                <option value="gamma">Модуль коэфф. отражения |Γ| (0…1)</option>
                <option value="reflected_pct">Отражённая мощность (%)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="vswr-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                Значение параметра
              </label>
              <input
                id="vswr-input"
                type="number"
                step="any"
                value={vswrValStr}
                onChange={(e) => setVswrValStr(e.target.value)}
                className="w-full px-4 py-3 text-xl font-mono tabular-nums font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
              />
              {vswrMode === 'vswr' && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {['1.05', '1.20', '1.50', '2.00', '3.00'].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setVswrValStr(p)}
                      className="px-2.5 py-1 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 cursor-pointer"
                    >
                      {p.replace('.', ',')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <label
                htmlFor="source-vswr-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                КСВН источника (генератора)
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                Используется для расчёта пределов погрешности рассогласования (M-погрешность).
              </p>
              <input
                id="source-vswr-input"
                type="number"
                step="0.05"
                min="1"
                value={sourceVswrStr}
                onChange={(e) => setSourceVswrStr(e.target.value)}
                className="w-full px-3.5 py-2 text-base font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
              />
            </div>

            <button
              type="button"
              disabled={!vswrResult}
              onClick={handleSaveVswr}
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

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {!vswrResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Введите корректное значение в допустимой области: КСВН ≥ 1, RL ≥ 0 дБ, 0 ≤ |Γ| &lt; 1,
                отражённая мощность от 0 до 99,9%.
              </div>
            ) : (
              <>
                {/* Text-first Match State Assessment */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                      {formatMetrologyNumber(vswrResult.vswr, 3)} : 1
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      КСВН
                    </span>
                  </div>
                  <div
                    className={`text-sm font-medium flex items-center gap-2 ${
                      QUALITY_TEXT[vswrResult.qualityTier].toneClass
                    }`}
                  >
                    <span aria-hidden="true">{QUALITY_TEXT[vswrResult.qualityTier].glyph}</span>
                    <span>{QUALITY_TEXT[vswrResult.qualityTier].label}</span>
                  </div>
                </div>

                {/* Forward vs Reflected Power Split & Standing Wave Envelope */}
                <VswrPowerAndWaveDiagram
                  vswr={vswrResult.vswr}
                  gamma={vswrResult.gamma}
                  transmittedPct={vswrResult.transmittedPowerPct}
                  reflectedPct={vswrResult.reflectedPowerPct}
                />

                {/* SVG Return Loss vs VSWR Precision Curve */}
                <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      Характеристика обратных потерь RL (дБ) от КСВН
                    </span>
                    <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400 font-semibold">
                      КСВН {formatMetrologyNumber(vswrResult.vswr, 2)} · RL{' '}
                      {formatMetrologyNumber(vswrResult.returnLossDb, 2)} дБ
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3">
                    <svg
                      viewBox="0 0 420 218"
                      className="w-full h-52 sm:h-56 block cursor-crosshair"
                      role="img"
                      aria-label="График зависимости обратных потерь от КСВН"
                    >
                      {/* Horizontal Grid Lines (0, 10, 20, 30 dB) */}
                      {[0, 10, 20, 30].map((db) => {
                        const y = 184 - (db / 36) * 160;
                        return (
                          <g key={db}>
                            <line
                              x1="52"
                              y1={y}
                              x2="400"
                              y2={y}
                              className="stroke-slate-200 dark:stroke-slate-800"
                              strokeWidth="1.2"
                            />
                            <text
                              x="44"
                              y={y + 4}
                              textAnchor="end"
                              className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono"
                            >
                              {db} дБ
                            </text>
                          </g>
                        );
                      })}
                      {/* Vertical Grid Lines (VSWR 1, 2, 3, 4, 5) */}
                      {[1, 2, 3, 4, 5].map((v) => {
                        const x = 52 + ((v - 1) / 4) * 348;
                        return (
                          <g key={v}>
                            <line
                              x1={x}
                              y1="20"
                              x2={x}
                              y2="184"
                              className="stroke-slate-200 dark:stroke-slate-800"
                              strokeWidth="1.2"
                            />
                            <text
                              x={x}
                              y="206"
                              textAnchor="middle"
                              className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono"
                            >
                              {v},0
                            </text>
                          </g>
                        );
                      })}
                      {/* Curve */}
                      <path
                        d={vswrCurvePath}
                        fill="none"
                        className="stroke-blue-700 dark:stroke-sky-400"
                        strokeWidth="3"
                      />
                      {/* Active crosshair */}
                      {vswrDotCoords && (
                        <g>
                          <line
                            x1={vswrDotCoords.x}
                            y1="20"
                            x2={vswrDotCoords.x}
                            y2="184"
                            className="stroke-blue-600/55 dark:stroke-sky-400/55"
                            strokeWidth="1.25"
                            strokeDasharray="4 3"
                          />
                          <line
                            x1="52"
                            y1={vswrDotCoords.y}
                            x2="400"
                            y2={vswrDotCoords.y}
                            className="stroke-blue-600/55 dark:stroke-sky-400/55"
                            strokeWidth="1.25"
                            strokeDasharray="4 3"
                          />
                          <circle
                            cx={vswrDotCoords.x}
                            cy={vswrDotCoords.y}
                            r="6.5"
                            className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
                            strokeWidth="2.5"
                          />
                        </g>
                      )}
                    </svg>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 divide-y md:divide-y-0 divide-slate-100 dark:divide-slate-800">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label="Обратные потери (RL)"
                      value={formatMetrologyNumber(vswrResult.returnLossDb, 2)}
                      unit="дБ"
                    />
                    <CopyableMetric
                      label="Коэффициент отражения |Γ|"
                      value={formatMetrologyNumber(vswrResult.gamma, 4)}
                      unit=""
                    />
                    <CopyableMetric
                      label="Потери рассогласования (ML)"
                      value={formatMetrologyNumber(vswrResult.mismatchLossDb, 3)}
                      unit="дБ"
                    />
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label="Отражённая мощность"
                      value={formatMetrologyNumber(vswrResult.reflectedPowerPct, 2)}
                      unit="%"
                    />
                    <CopyableMetric
                      label="Прошедшая мощность"
                      value={formatMetrologyNumber(vswrResult.transmittedPowerPct, 2)}
                      unit="%"
                    />
                    <CopyableMetric
                      label="Погрешность рассогласования"
                      value={
                        vswrResult.mismatchUncertaintyUpperDb !== null &&
                        vswrResult.mismatchUncertaintyLowerDb !== null
                          ? `${formatSignedDb(vswrResult.mismatchUncertaintyUpperDb, 3)} / ${formatSignedDb(vswrResult.mismatchUncertaintyLowerDb, 3)}`
                          : '—'
                      }
                      unit="дБ"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: FRIIS RF LINK & EIRP */}
      {subTab === 'link' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="link-freq"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Частота сигнала
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="link-freq"
                    type="number"
                    step="any"
                    value={freqStr}
                    onChange={(e) => setFreqStr(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                  <select
                    aria-label="Единица частоты"
                    value={freqUnit}
                    onChange={(e) => setFreqUnit(e.target.value as 'mhz' | 'ghz')}
                    className="px-2 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="mhz">МГц</option>
                    <option value="ghz">ГГц</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="link-dist"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Дистанция R
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="link-dist"
                    type="number"
                    step="any"
                    value={distStr}
                    onChange={(e) => setDistStr(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                  <select
                    aria-label="Единица дистанции"
                    value={distUnit}
                    onChange={(e) => setDistUnit(e.target.value as 'km' | 'm')}
                    className="px-2 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="km">км</option>
                    <option value="m">м</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="tx-power" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  P передатчика (дБм)
                </label>
                <input
                  id="tx-power"
                  type="number"
                  step="any"
                  value={txPowerStr}
                  onChange={(e) => setTxPowerStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="tx-loss" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Потери фидера TX (дБ)
                </label>
                <input
                  id="tx-loss"
                  type="number"
                  step="any"
                  value={txLossStr}
                  onChange={(e) => setTxLossStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="tx-gain" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Усиление TX (дБи)
                </label>
                <input
                  id="tx-gain"
                  type="number"
                  step="any"
                  value={txGainStr}
                  onChange={(e) => setTxGainStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="rx-gain" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Усиление RX (дБи)
                </label>
                <input
                  id="rx-gain"
                  type="number"
                  step="any"
                  value={rxGainStr}
                  onChange={(e) => setRxGainStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="rx-loss" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Потери фидера RX (дБ)
                </label>
                <input
                  id="rx-loss"
                  type="number"
                  step="any"
                  value={rxLossStr}
                  onChange={(e) => setRxLossStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="aperture-d" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Апертура антенны D (м)
                </label>
                <input
                  id="aperture-d"
                  type="number"
                  step="any"
                  min="0"
                  value={apertureStr}
                  onChange={(e) => setApertureStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!linkResult}
              onClick={handleSaveLink}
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

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {!linkResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Частота и дистанция должны быть строго положительными числами.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ЭИИМ (EIRP)
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                        {formatSignedDb(linkResult.eirpDbm)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБм</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Потери в пространстве (FSPL)
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(linkResult.fsplDb, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Мощность на приёмнике P_rx
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatSignedDb(linkResult.rxPowerDbm)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБм</span>
                    </div>
                  </div>
                </div>

                {/* Link Budget Profile SVG */}
                <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-3">
                    Профиль уровня сигнала по радиолинии (дБм)
                  </div>
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3">
                    <svg
                      viewBox="0 0 420 196"
                      className="w-full h-48 sm:h-52 block"
                      role="img"
                      aria-label="Диаграмма бюджета радиолинии"
                    >
                      {(() => {
                        const vals = waterfallSteps.map((s) => s.val);
                        const maxV = Math.max(...vals, 10);
                        const minV = Math.min(...vals, -100);
                        const span = Math.max(10, maxV - minV);
                        const coords = waterfallSteps.map((s, idx) => {
                          const x = 34 + (idx / (waterfallSteps.length - 1)) * 352;
                          const y = 34 + ((maxV - s.val) / span) * 116;
                          return { ...s, x, y };
                        });
                        const pathD = coords
                          .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
                          .join(' ');
                        return (
                          <>
                            <line
                              x1="20"
                              y1="162"
                              x2="400"
                              y2="162"
                              className="stroke-slate-300 dark:stroke-slate-700"
                              strokeWidth="1.2"
                            />
                            <path
                              d={pathD}
                              fill="none"
                              className="stroke-blue-700 dark:stroke-sky-400"
                              strokeWidth="3"
                            />
                            {coords.map((c) => (
                              <g key={c.label}>
                                <line
                                  x1={c.x}
                                  y1={c.y}
                                  x2={c.x}
                                  y2="162"
                                  className="stroke-slate-300/70 dark:stroke-slate-700/70"
                                  strokeWidth="1"
                                  strokeDasharray="3 3"
                                />
                                <circle
                                  cx={c.x}
                                  cy={c.y}
                                  r="5.5"
                                  className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900"
                                  strokeWidth="2.2"
                                />
                                <text
                                  x={c.x}
                                  y={c.y - 12}
                                  textAnchor="middle"
                                  className="fill-slate-800 dark:fill-slate-100 text-[11.5px] font-mono font-semibold"
                                >
                                  {formatSignedDb(c.val, 1)}
                                </text>
                                <text
                                  x={c.x}
                                  y="182"
                                  textAnchor="middle"
                                  className="fill-slate-600 dark:fill-slate-300 text-[11.5px] font-mono"
                                >
                                  {c.label}
                                </text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label="Длина волны λ"
                      value={formatMetricWithPrefix(linkResult.wavelengthM, 'м').formatted}
                      unit={formatMetricWithPrefix(linkResult.wavelengthM, 'м').unit}
                    />
                    <CopyableMetric
                      label="Четвертьволновой вибратор (λ / 4)"
                      value={formatMetricWithPrefix(linkResult.quarterWaveM, 'м').formatted}
                      unit={formatMetricWithPrefix(linkResult.quarterWaveM, 'м').unit}
                    />
                    <CopyableMetric
                      label="ЭИИМ в ваттах"
                      value={formatMetricWithPrefix(linkResult.eirpWatts, 'Вт').formatted}
                      unit={formatMetricWithPrefix(linkResult.eirpWatts, 'Вт').unit}
                    />
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label="ЭИМ (ERP, относ. диполя)"
                      value={formatSignedDb(linkResult.erpDbm, 2)}
                      unit="дБм"
                    />
                    <CopyableMetric
                      label="Граница дальней зоны (2D²/λ)"
                      value={formatMetrologyNumber(linkResult.farFieldM, 2)}
                      unit="м"
                    />
                    <CopyableMetric
                      label="Радиус 1-й зоны Френеля (центр)"
                      value={formatMetrologyNumber(linkResult.fresnelRadiusM, 2)}
                      unit="м"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ANTENNA FACTOR & FIELD STRENGTH (EMC / METROLOGY) */}
      {subTab === 'field' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <label htmlFor="af-freq" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                Частота измерения (МГц)
              </label>
              <input
                id="af-freq"
                type="number"
                step="any"
                value={afFreqStr}
                onChange={(e) => setAfFreqStr(e.target.value)}
                className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 mb-3">
                <button
                  type="button"
                  onClick={() => setAfMode('gain_dbi')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    afMode === 'gain_dbi'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  По усилению (дБи)
                </button>
                <button
                  type="button"
                  onClick={() => setAfMode('af_db_m')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    afMode === 'af_db_m'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  По фактору AF (дБ/м)
                </button>
              </div>
              <label htmlFor="af-val" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {afMode === 'gain_dbi' ? 'Коэффициент усиления G (дБи)' : 'Коэффициент калибровки AF (дБ/м)'}
              </label>
              <input
                id="af-val"
                type="number"
                step="any"
                value={afValueStr}
                onChange={(e) => setAfValueStr(e.target.value)}
                className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="rx-dbuv" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Напряжение на приёмнике U_пр (дБмкВ)
              </label>
              <input
                id="rx-dbuv"
                type="number"
                step="any"
                value={rxDbuvStr}
                onChange={(e) => setRxDbuvStr(e.target.value)}
                className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Входной импеданс приёмника
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {[50, 75].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setAfZ0(z)}
                    className={`px-3 py-1 text-xs font-mono rounded-md cursor-pointer ${
                      afZ0 === z
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {z} Ом
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={!fieldResult}
              onClick={handleSaveField}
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

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {!fieldResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Введите положительное значение частоты для расчёта параметров измерительной антенны.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Фактор антенны (AF)
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                        {formatMetrologyNumber(fieldResult.antennaFactorDbPerM, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ/м</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Напряжённость поля E
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(fieldResult.fieldStrengthDbuvPerM, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБмкВ/м</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Поле E (линейное)
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetricWithPrefix(fieldResult.fieldStrengthVPerM, 'В/м').formatted}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {formatMetricWithPrefix(fieldResult.fieldStrengthVPerM, 'В/м').unit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* EMC Electric Field Strength Scale */}
                <EmcFieldStrengthDiagram
                  fieldStrengthDbuvPerM={fieldResult.fieldStrengthDbuvPerM}
                  fieldStrengthVPerM={fieldResult.fieldStrengthVPerM}
                />

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <CopyableMetric
                    label="Коэффициент усиления антенны (G)"
                    value={formatSignedDb(fieldResult.gainDbi, 2)}
                    unit="дБи"
                  />
                  <CopyableMetric
                    label="Эффективная площадь раскрыва (A_e)"
                    value={formatMetrologyNumber(fieldResult.effectiveApertureM2, 5)}
                    unit="м²"
                    subtext={`${formatMetrologyNumber(fieldResult.effectiveApertureM2 * 1e4, 2)} см²`}
                  />
                  <CopyableMetric
                    label="Плотность потока мощности (S = E² / 377)"
                    value={formatMetricWithPrefix(fieldResult.powerDensityWPerM2, 'Вт/м²').formatted}
                    unit={formatMetricWithPrefix(fieldResult.powerDensityWPerM2, 'Вт/м²').unit}
                    subtext={`${formatMetrologyNumber(fieldResult.powerDensityWPerM2 * 100, 4)} мкВт/см²`}
                  />
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 pt-4 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                  Примечание для испытаний по ЭМС (CISPR 16 / ГОСТ Р 51318): при наличии
                  измерительного кабеля с затуханием L_каб (дБ) полная формула напряжённости
                  поля принимает вид E = U_пр + AF + L_каб.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
