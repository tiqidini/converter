import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  VswrInputMode,
  calculateVswrMetrics,
  calculateSParameters,
  calculateRfLink,
  calculateAntennaField,
  formatMetrologyNumber,
  formatSignedDb,
  formatMetricWithPrefix,
} from '../utils/metrology';
import { parseLocaleNumber } from '../utils/inputHelpers';
import { JournalEntry } from '../types/history';
import { useLang } from '../context/I18nContext';
import { CopyableMetric } from './CopyableMetric';
import { MetrologyNumberField } from './MetrologyNumberField';
import { MathText } from './MathText';
import {
  AntennaFactorSchematic,
  EmcFieldStrengthDiagram,
  FriisLinkSchematic,
  SParametersFlowDiagram,
  VswrPowerBar,
  VswrStandingWaveDiagram,
} from './MetrologyDiagrams';

interface AntennaConverterProps {
  onSaveEntry: (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => void;
}

type AntennaSubTab = 'vswr' | 'sparam' | 'link' | 'field';

interface SPreset {
  id: string;
  labelUk: string;
  labelRu: string;
  s11: string;
  s21: string;
  s12: string;
  s22: string;
}

const S_PARAM_PRESETS: SPreset[] = [
  {
    id: 'cable',
    labelUk: 'Кабель (−1,5 дБ)',
    labelRu: 'Кабель (−1,5 дБ)',
    s11: '-22',
    s21: '-1.5',
    s12: '-1.5',
    s22: '-22',
  },
  {
    id: 'atten',
    labelUk: 'Атенюатор 6 дБ',
    labelRu: 'Аттенюатор 6 дБ',
    s11: '-20',
    s21: '-6',
    s12: '-6',
    s22: '-20',
  },
  {
    id: 'amp',
    labelUk: 'Підсилювач +15 дБ',
    labelRu: 'Усилитель +15 дБ',
    s11: '-14',
    s21: '15',
    s12: '-35',
    s22: '-12',
  },
  {
    id: 'graphite',
    labelUk: 'Хмара графіту −12 дБ',
    labelRu: 'Облако графита −12 дБ',
    s11: '-14',
    s21: '-12',
    s12: '-12',
    s22: '-14',
  },
];

export const AntennaConverter: React.FC<AntennaConverterProps> = ({ onSaveEntry }) => {
  const { tr } = useLang();
  const [subTab, setSubTab] = useState<AntennaSubTab>('vswr');
  const [justSaved, setJustSaved] = useState(false);

  // VSWR state & disclosures
  const [vswrMode, setVswrMode] = useState<VswrInputMode>('vswr');
  const [vswrValStr, setVswrValStr] = useState<string>('1.5');
  const [sourceVswrStr, setSourceVswrStr] = useState<string>('1.2');
  const [showSourceVswr, setShowSourceVswr] = useState(false);
  const [showVswrDetails, setShowVswrDetails] = useState(false);

  // Full 2-Port S-parameters state
  const [s11Str, setS11Str] = useState<string>('-14');
  const [s21Str, setS21Str] = useState<string>('-6');
  const [s12Str, setS12Str] = useState<string>('-6');
  const [s22Str, setS22Str] = useState<string>('-16');

  // RF Link / Friis state & disclosures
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
  const [showLinkAdvanced, setShowLinkAdvanced] = useState(false);
  const [showLinkDetails, setShowLinkDetails] = useState(false);

  // Antenna Factor & Field Strength state & disclosures
  const [afFreqStr, setAfFreqStr] = useState<string>('100');
  const [afMode, setAfMode] = useState<'gain_dbi' | 'af_db_m'>('gain_dbi');
  const [afValueStr, setAfValueStr] = useState<string>('2.15');
  const [rxDbuvStr, setRxDbuvStr] = useState<string>('65');
  const [afZ0, setAfZ0] = useState<number>(50);
  const [showFieldDetails, setShowFieldDetails] = useState(false);

  const qualityText: Record<
    'excellent' | 'good' | 'acceptable' | 'poor',
    { label: string; glyph: string; toneClass: string }
  > = {
    excellent: {
      label: tr('Еталонне узгодження (КСХН ≤ 1,2)', 'Эталонное согласование (КСВН ≤ 1,2)'),
      glyph: '●',
      toneClass: 'text-emerald-700 dark:text-emerald-400',
    },
    good: {
      label: tr('Добре узгодження (КСХН ≤ 1,5)', 'Хорошее согласование (КСВН ≤ 1,5)'),
      glyph: '●',
      toneClass: 'text-emerald-700 dark:text-emerald-400',
    },
    acceptable: {
      label: tr('Допустима неузгодженість (КСХН ≤ 2,0)', 'Допустимое рассогласование (КСВН ≤ 2,0)'),
      glyph: '▲',
      toneClass: 'text-amber-700 dark:text-amber-400',
    },
    poor: {
      label: tr('Високий рівень відбиттів (КСХН > 2,0)', 'Высокий уровень отражений (КСВН > 2,0)'),
      glyph: '✖',
      toneClass: 'text-rose-700 dark:text-rose-400',
    },
  };

  const vswrCfg = useMemo(() => {
    if (vswrMode === 'vswr') {
      return {
        label: tr('Значення КСХН (VSWR)', 'Значение КСВН (VSWR)'),
        helpKey: 'vswr',
        step: 0.05,
        min: 1,
        max: undefined,
        slider: { min: 1, max: 5, step: 0.05, minLabel: '1,00', maxLabel: '5,00' },
      };
    }
    if (vswrMode === 'rl') {
      return {
        label: tr('Зворотні втрати RL (дБ)', 'Обратные потери RL (дБ)'),
        helpKey: 'return_loss',
        step: 0.5,
        min: 0,
        max: undefined,
        slider: { min: 0, max: 40, step: 0.5, minLabel: '0 дБ', maxLabel: '40 дБ' },
      };
    }
    if (vswrMode === 'gamma') {
      return {
        label: tr('Коефіцієнт відбиття |Γ|', 'Коэффициент отражения |Γ|'),
        helpKey: 'gamma',
        step: 0.01,
        min: 0,
        max: 0.999,
        slider: { min: 0, max: 0.95, step: 0.01, minLabel: '0,00', maxLabel: '0,95' },
      };
    }
    return {
      label: tr('Відбита потужність (%)', 'Отражённая мощность (%)'),
      helpKey: 'reflected_power',
      step: 0.5,
      min: 0,
      max: 99.9,
      slider: { min: 0, max: 80, step: 0.5, minLabel: '0%', maxLabel: '80%' },
    };
  }, [vswrMode, tr]);

  const vswrResult = useMemo(() => {
    const val = parseLocaleNumber(vswrValStr);
    const src = parseLocaleNumber(sourceVswrStr);
    return calculateVswrMetrics(val, vswrMode, Number.isFinite(src) ? src : undefined);
  }, [vswrValStr, vswrMode, sourceVswrStr]);

  const sParamResult = useMemo(() => {
    return calculateSParameters({
      s11Db: parseLocaleNumber(s11Str),
      s21Db: parseLocaleNumber(s21Str),
      s12Db: parseLocaleNumber(s12Str),
      s22Db: parseLocaleNumber(s22Str),
    });
  }, [s11Str, s21Str, s12Str, s22Str]);

  const linkResult = useMemo(() => {
    const fRaw = parseLocaleNumber(freqStr);
    const dRaw = parseLocaleNumber(distStr);
    const freqMhz = freqUnit === 'ghz' ? fRaw * 1000 : fRaw;
    const distanceKm = distUnit === 'm' ? dRaw / 1000 : dRaw;
    return calculateRfLink({
      freqMhz,
      distanceKm,
      txPowerDbm: parseLocaleNumber(txPowerStr),
      txCableLossDb: parseLocaleNumber(txLossStr),
      txGainDbi: parseLocaleNumber(txGainStr),
      rxGainDbi: parseLocaleNumber(rxGainStr),
      rxCableLossDb: parseLocaleNumber(rxLossStr),
      apertureMeters: parseLocaleNumber(apertureStr),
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
      parseLocaleNumber(afFreqStr),
      parseLocaleNumber(afValueStr),
      afMode,
      parseLocaleNumber(rxDbuvStr),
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
      title: tr('Розрахунок узгодження (КСХН / RL)', 'Расчёт согласования (КСВН / RL)'),
      inputSummary: tr(
        `КСХН ${formatMetrologyNumber(vswrResult.vswr, 3)} · Джерело ${sourceVswrStr || '—'}`,
        `КСВН ${formatMetrologyNumber(vswrResult.vswr, 3)} · Источник ${sourceVswrStr || '—'}`
      ),
      resultSummary: tr(
        `RL ${formatMetrologyNumber(vswrResult.returnLossDb, 2)} дБ · |Γ| ${formatMetrologyNumber(vswrResult.gamma, 3)} · Втрати ${formatMetrologyNumber(vswrResult.mismatchLossDb, 3)} дБ`,
        `RL ${formatMetrologyNumber(vswrResult.returnLossDb, 2)} дБ · |Γ| ${formatMetrologyNumber(vswrResult.gamma, 3)} · Потери ${formatMetrologyNumber(vswrResult.mismatchLossDb, 3)} дБ`
      ),
    });
    triggerSaved();
  };

  const handleSaveSParam = () => {
    if (!sParamResult) return;
    onSaveEntry({
      category: 'antenna',
      title: tr('Аналіз S-параметрів (S_11, S_21, S_12, S_22)', 'Анализ S-параметров (S_11, S_21, S_12, S_22)'),
      inputSummary: `S_11 ${s11Str} дБ · S_21 ${s21Str} дБ · S_12 ${s12Str} дБ · S_22 ${s22Str} дБ`,
      resultSummary: tr(
        `КСХН_вх ${formatMetrologyNumber(sParamResult.vswrIn, 2)} · КСХН_вих ${formatMetrologyNumber(sParamResult.vswrOut, 2)} · Пройшло ${formatMetrologyNumber(sParamResult.transmittedPowerPct, 1)}% · Розвʼязка ${formatMetrologyNumber(sParamResult.reverseIsolationDb, 1)} дБ`,
        `КСВН_вх ${formatMetrologyNumber(sParamResult.vswrIn, 2)} · КСВН_вых ${formatMetrologyNumber(sParamResult.vswrOut, 2)} · Прошло ${formatMetrologyNumber(sParamResult.transmittedPowerPct, 1)}% · Развязка ${formatMetrologyNumber(sParamResult.reverseIsolationDb, 1)} дБ`
      ),
    });
    triggerSaved();
  };

  const handleSaveLink = () => {
    if (!linkResult) return;
    onSaveEntry({
      category: 'antenna',
      title: tr('Бюджет радіолінії (Фрііс)', 'Бюджет радиолинии (Фриис)'),
      inputSummary: `${freqStr} ${freqUnit === 'ghz' ? 'ГГц' : 'МГц'} · ${distStr} ${distUnit === 'km' ? 'км' : 'м'} · P_tx ${txPowerStr} дБм`,
      resultSummary: `FSPL ${formatMetrologyNumber(linkResult.fsplDb, 2)} дБ · EIRP ${formatSignedDb(linkResult.eirpDbm)} дБм · P_rx ${formatSignedDb(linkResult.rxPowerDbm)} дБм`,
    });
    triggerSaved();
  };

  const handleSaveField = () => {
    if (!fieldResult) return;
    onSaveEntry({
      category: 'antenna',
      title: tr('Калібрування антени (AF) і поле', 'Калибровка антенны (AF) и поле'),
      inputSummary: `${afFreqStr} МГц · U_пр ${rxDbuvStr} дБмкВ · ${afZ0} Ом`,
      resultSummary: `AF ${formatMetrologyNumber(fieldResult.antennaFactorDbPerM, 2)} дБ/м · E ${formatMetrologyNumber(fieldResult.fieldStrengthDbuvPerM, 2)} дБмкВ/м`,
    });
    triggerSaved();
  };

  // Generate SVG VSWR curve (420x218 viewBox)
  const vswrCurvePath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 72; i++) {
      const v = 1.04 + (i / 72) * 3.96;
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
    const pTx = parseLocaleNumber(txPowerStr) || 0;
    const lTx = parseLocaleNumber(txLossStr) || 0;
    const gTx = parseLocaleNumber(txGainStr) || 0;
    const gRx = parseLocaleNumber(rxGainStr) || 0;
    const lRx = parseLocaleNumber(rxLossStr) || 0;

    const s1 = pTx;
    const s2 = s1 - lTx;
    const s3 = s2 + gTx;
    const s4 = s3 - linkResult.fsplDb;
    const s5 = s4 + gRx;
    const s6 = s5 - lRx;

    return [
      { id: 'ptx', base: 'P', sub: 'tx', val: s1 },
      { id: 'ltx', base: '−L', sub: 'tx', val: s2 },
      { id: 'eirp', base: 'EIRP', sub: '', val: s3 },
      { id: 'fspl', base: '−FSPL', sub: '', val: s4 },
      { id: 'grx', base: '+G', sub: 'rx', val: s5 },
      { id: 'prx', base: 'P', sub: 'rx', val: s6 },
    ];
  }, [linkResult, txPowerStr, txLossStr, txGainStr, rxGainStr, rxLossStr]);

  return (
    <div className="space-y-6">
      {/* Header & Workspace Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              'Узгодження тракту · Матриця S-параметрів · Радіолінія Фрііса · ЕМС і фактор антени',
              'Согласование тракта · Матрица S-параметров · Радиолиния Фрииса · ЭМС и фактор антенны'
            )}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            {tr('Антени та ВЧ-тракт', 'Антенны и ВЧ-тракт')}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label={tr('Розділи антенних розрахунків', 'Разделы антенных расчётов')}
          className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-full sm:w-auto"
        >
          {(
            [
              { id: 'vswr', label: tr('КСХН і відбиття', 'КСВН и отражение') },
              { id: 'sparam', label: tr('S-параметри (S₁₁–S₂₂)', 'S-параметры (S₁₁–S₂₂)') },
              { id: 'link', label: tr('Траса Фрііса і ЕІВП', 'Трасса Фрииса и ЭИИМ') },
              { id: 'field', label: tr('Фактор антени (AF)', 'Фактор антенны (AF)') },
            ] as Array<{ id: AntennaSubTab; label: string }>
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

      {/* SUB-TAB 1: VSWR & MISMATCH */}
      {subTab === 'vswr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="vswr-mode"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {tr('Вхідний параметр', 'Входной параметр')}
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
                <option value="vswr">{tr('КСХН (VSWR, ≥ 1,0)', 'КСВН (VSWR, ≥ 1,0)')}</option>
                <option value="rl">{tr('Зворотні втрати RL / |S₁₁| (дБ)', 'Обратные потери RL / |S₁₁| (дБ)')}</option>
                <option value="gamma">{tr('Модуль коеф. відбиття |Γ| (0…1)', 'Модуль коэфф. отражения |Γ| (0…1)')}</option>
                <option value="reflected_pct">{tr('Відбита потужність (%)', 'Отражённая мощность (%)')}</option>
              </select>
            </div>

            <MetrologyNumberField
              id="vswr-input"
              label={vswrCfg.label}
              value={vswrValStr}
              onChange={setVswrValStr}
              step={vswrCfg.step}
              min={vswrCfg.min}
              max={vswrCfg.max}
              slider={vswrCfg.slider}
              helpKey={vswrCfg.helpKey}
              size="lg"
            />

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                aria-expanded={showSourceVswr}
                onClick={() => setShowSourceVswr((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
              >
                <span>{tr('Додатково: КСХН джерела', 'Дополнительно: КСВН источника')}</span>
                {showSourceVswr ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showSourceVswr && (
                <div className="pt-3">
                  <MetrologyNumberField
                    id="source-vswr-input"
                    label={tr('КСХН джерела (генератора)', 'КСВН источника (генератора)')}
                    value={sourceVswrStr}
                    onChange={setSourceVswrStr}
                    step={0.05}
                    min={1}
                    size="sm"
                    slider={{ min: 1, max: 3, step: 0.05, minLabel: '1,00', maxLabel: '3,00' }}
                    helpKey="source_vswr"
                  />
                </div>
              )}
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
            {!vswrResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Введіть коректне значення в допустимій області: КСХН ≥ 1, RL ≥ 0 дБ, 0 ≤ |Γ| < 1, відбита потужність від 0 до 99,9%.',
                  'Введите корректное значение в допустимой области: КСВН ≥ 1, RL ≥ 0 дБ, 0 ≤ |Γ| < 1, отражённая мощность от 0 до 99,9%.'
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                      {formatMetrologyNumber(vswrResult.vswr, 3)} : 1
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {tr('КСХН', 'КСВН')}
                    </span>
                  </div>
                  <div
                    className={`text-sm font-medium flex items-center gap-2 ${
                      qualityText[vswrResult.qualityTier].toneClass
                    }`}
                  >
                    <span aria-hidden="true">{qualityText[vswrResult.qualityTier].glyph}</span>
                    <span>{qualityText[vswrResult.qualityTier].label}</span>
                  </div>
                </div>

                <VswrPowerBar
                  transmittedPct={vswrResult.transmittedPowerPct}
                  reflectedPct={vswrResult.reflectedPowerPct}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Зворотні втрати (RL)', 'Обратные потери (RL)')}
                      value={formatMetrologyNumber(vswrResult.returnLossDb, 2)}
                      unit="дБ"
                      helpKey="return_loss"
                    />
                    <CopyableMetric
                      label={tr('Коефіцієнт відбиття |Γ|', 'Коэффициент отражения |Γ|')}
                      value={formatMetrologyNumber(vswrResult.gamma, 4)}
                      unit=""
                      helpKey="gamma"
                    />
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Втрати неузгодженості (ML)', 'Потери рассогласования (ML)')}
                      value={formatMetrologyNumber(vswrResult.mismatchLossDb, 3)}
                      unit="дБ"
                      helpKey="mismatch_loss"
                    />
                    <CopyableMetric
                      label={tr('Відбита потужність', 'Отражённая мощность')}
                      value={formatMetrologyNumber(vswrResult.reflectedPowerPct, 2)}
                      unit="%"
                      helpKey="reflected_power"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-expanded={showVswrDetails}
                    onClick={() => setShowVswrDetails((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <span>
                      {tr(
                        'Графіки стоячої хвилі, кривої RL та неузгодженість',
                        'Графики стоячей волны, кривой RL и рассогласование'
                      )}
                    </span>
                    {showVswrDetails ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showVswrDetails && (
                    <div className="mt-4 space-y-5">
                      <VswrStandingWaveDiagram vswr={vswrResult.vswr} gamma={vswrResult.gamma} />

                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {tr('Крива зворотних втрат RL (дБ) від КСХН', 'Кривая обратных потерь RL (дБ) от КСВН')}
                          </span>
                          <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400 font-semibold">
                            {tr('КСХН', 'КСВН')} {formatMetrologyNumber(vswrResult.vswr, 2)} · RL{' '}
                            {formatMetrologyNumber(vswrResult.returnLossDb, 2)} дБ
                          </span>
                        </div>
                        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3">
                          <svg
                            viewBox="0 0 420 218"
                            className="w-full h-52 sm:h-56 block cursor-crosshair"
                            role="img"
                            aria-label={tr('Графік залежності зворотних втрат від КСХН', 'График зависимости обратных потерь от КСВН')}
                          >
                            {[0, 10, 20, 30].map((db) => {
                              const y = 184 - (db / 36) * 160;
                              return (
                                <g key={db}>
                                  <line x1="52" y1={y} x2="400" y2={y} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1.2" />
                                  <text x="44" y={y + 4} textAnchor="end" className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono">
                                    {db} дБ
                                  </text>
                                </g>
                              );
                            })}
                            {[1, 2, 3, 4, 5].map((v) => {
                              const x = 52 + ((v - 1) / 4) * 348;
                              return (
                                <g key={v}>
                                  <line x1={x} y1="20" x2={x} y2="184" className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1.2" />
                                  <text x={x} y="206" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono">
                                    {v},0
                                  </text>
                                </g>
                              );
                            })}
                            <path d={vswrCurvePath} fill="none" className="stroke-blue-700 dark:stroke-sky-400" strokeWidth="3" />
                            {vswrDotCoords && (
                              <g>
                                <line x1={vswrDotCoords.x} y1="20" x2={vswrDotCoords.x} y2="184" className="stroke-blue-600/55 dark:stroke-sky-400/55" strokeWidth="1.25" strokeDasharray="4 3" />
                                <line x1="52" y1={vswrDotCoords.y} x2="400" y2={vswrDotCoords.y} className="stroke-blue-600/55 dark:stroke-sky-400/55" strokeWidth="1.25" strokeDasharray="4 3" />
                                <circle cx={vswrDotCoords.x} cy={vswrDotCoords.y} r="6.5" className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900" strokeWidth="2.5" />
                              </g>
                            )}
                          </svg>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={tr('Прохідна потужність', 'Прошедшая мощность')}
                          value={formatMetrologyNumber(vswrResult.transmittedPowerPct, 2)}
                          unit="%"
                          helpKey="transmitted_power"
                        />
                        <CopyableMetric
                          label={tr('Похибка неузгодженості з джерелом', 'Погрешность рассогласования с источником')}
                          value={
                            vswrResult.mismatchUncertaintyUpperDb !== null &&
                            vswrResult.mismatchUncertaintyLowerDb !== null
                              ? `${formatSignedDb(vswrResult.mismatchUncertaintyUpperDb, 3)} / ${formatSignedDb(vswrResult.mismatchUncertaintyLowerDb, 3)}`
                              : '—'
                          }
                          unit="дБ"
                          helpKey="source_vswr"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: FULL 2-PORT S-PARAMETERS (S11, S21, S12, S22) */}
      {subTab === 'sparam' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Швидкі приклади ВЧ-пристроїв', 'Быстрые примеры ВЧ-устройств')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {S_PARAM_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setS11Str(p.s11);
                      setS21Str(p.s21);
                      setS12Str(p.s12);
                      setS22Str(p.s22);
                    }}
                    className="px-2.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-300 transition-colors text-left cursor-pointer"
                  >
                    {tr(p.labelUk, p.labelRu)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <MetrologyNumberField
                id="sparam-s11"
                label={tr('S_11 — відбиття на вході', 'S_11 — отражение на входе')}
                unitLabel="дБ"
                value={s11Str}
                onChange={setS11Str}
                step={0.5}
                max={0}
                allowNegative
                size="sm"
                helpKey="s11"
                slider={{ min: -40, max: 0, step: 0.5, minLabel: '−40 дБ', maxLabel: '0 дБ' }}
              />
              <MetrologyNumberField
                id="sparam-s21"
                label={tr('S_21 — пряма передача', 'S_21 — прямая передача')}
                unitLabel="дБ"
                value={s21Str}
                onChange={setS21Str}
                step={0.5}
                allowNegative
                size="sm"
                helpKey="s21"
                slider={{ min: -50, max: 30, step: 0.5, minLabel: '−50 дБ', maxLabel: '+30 дБ' }}
              />
              <MetrologyNumberField
                id="sparam-s12"
                label={tr('S_12 — зворотна передача', 'S_12 — обратная передача')}
                unitLabel="дБ"
                value={s12Str}
                onChange={setS12Str}
                step={0.5}
                allowNegative
                size="sm"
                helpKey="s12"
                slider={{ min: -60, max: 0, step: 0.5, minLabel: '−60 дБ', maxLabel: '0 дБ' }}
              />
              <MetrologyNumberField
                id="sparam-s22"
                label={tr('S_22 — відбиття на виході', 'S_22 — отражение на выходе')}
                unitLabel="дБ"
                value={s22Str}
                onChange={setS22Str}
                step={0.5}
                max={0}
                allowNegative
                size="sm"
                helpKey="s22"
                slider={{ min: -40, max: 0, step: 0.5, minLabel: '−40 дБ', maxLabel: '0 дБ' }}
              />
            </div>

            <button
              type="button"
              disabled={!sParamResult}
              onClick={handleSaveSParam}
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
            {!sParamResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                <MathText
                  text={tr(
                    'Для коректної роботи S_11 та S_22 не можуть перевищувати 0 дБ (відбиття не перевищує 100%).',
                    'Для корректной работы S_11 и S_22 не могут превышать 0 дБ (отражение не превышает 100%).'
                  )}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {sParamResult.forwardGainDb >= 0
                        ? tr('Підсилення (S₂₁)', 'Усиление (S₂₁)')
                        : tr('Внесені втрати (−S₂₁)', 'Вносимые потери (−S₂₁)')}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400">
                        {sParamResult.forwardGainDb >= 0
                          ? formatSignedDb(sParamResult.forwardGainDb, 2)
                          : formatMetrologyNumber(sParamResult.insertionLossDb, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <MathText text={tr('КСХН входу (S_11)', 'КСВН входа (S_11)')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(sParamResult.vswrIn, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">: 1</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <MathText text={tr('КСХН виходу (S_22)', 'КСВН выхода (S_22)')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(sParamResult.vswrOut, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">: 1</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <MathText text={tr('Розвʼязка (−S_12)', 'Развязка (−S_12)')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatMetrologyNumber(sParamResult.reverseIsolationDb, 2)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБ</span>
                    </div>
                  </div>
                </div>

                {/* Live 2-Port S-Parameter Flow & Power Balance */}
                <SParametersFlowDiagram
                  s11Db={parseLocaleNumber(s11Str)}
                  s21Db={parseLocaleNumber(s21Str)}
                  s12Db={parseLocaleNumber(s12Str)}
                  s22Db={parseLocaleNumber(s22Str)}
                  result={sParamResult}
                />

                {/* Complete Explained Metrics Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Вхідне відбиття |S_11| (лінійне)', 'Входное отражение |S_11| (линейное)')}
                      value={formatMetrologyNumber(sParamResult.s11Mag, 4)}
                      unit=""
                      subtext={`RL = ${formatMetrologyNumber(sParamResult.rlInDb, 2)} дБ · ${formatMetrologyNumber(sParamResult.reflectedPowerPct, 2)}%`}
                      helpKey="s11"
                    />
                    <CopyableMetric
                      label={tr('Пряма передача |S_21| (по напрузі)', 'Прямая передача |S_21| (по напряжению)')}
                      value={formatMetrologyNumber(sParamResult.s21Mag, 4)}
                      unit=""
                      subtext={tr(
                        `Потужність: ${formatMetrologyNumber(sParamResult.transmittedPowerPct, 2)}%`,
                        `Мощность: ${formatMetrologyNumber(sParamResult.transmittedPowerPct, 2)}%`
                      )}
                      helpKey="s21"
                    />
                    <CopyableMetric
                      label={tr('Втрати неузгодженості на вході', 'Потери рассогласования на входе')}
                      value={formatMetrologyNumber(sParamResult.mismatchLossInDb, 3)}
                      unit="дБ"
                      helpKey="mismatch_loss"
                    />
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <CopyableMetric
                      label={tr('Вихідне відбиття |S_22| (лінійне)', 'Выходное отражение |S_22| (линейное)')}
                      value={formatMetrologyNumber(sParamResult.s22Mag, 4)}
                      unit=""
                      subtext={`RL = ${formatMetrologyNumber(sParamResult.rlOutDb, 2)} дБ · ${formatMetrologyNumber(sParamResult.outputReflectedPowerPct, 2)}%`}
                      helpKey="s22"
                    />
                    <CopyableMetric
                      label={tr('Зворотне просочування |S_12|', 'Обратное просачивание |S_12|')}
                      value={formatMetrologyNumber(sParamResult.s12Mag, 4)}
                      unit=""
                      subtext={`|S_21 − S_12| = ${formatMetrologyNumber(sParamResult.reciprocityDeltaDb, 2)} дБ`}
                      helpKey="s12"
                    />
                    <CopyableMetric
                      label={tr('Перевірка пасивності |S_11|^2 + |S_21|^2', 'Проверка пассивности |S_11|^2 + |S_21|^2')}
                      value={formatMetrologyNumber(sParamResult.passivitySum, 4)}
                      unit=""
                      subtext={
                        sParamResult.isActive
                          ? tr('Активний (> 1)', 'Активный (> 1)')
                          : tr(
                              `Поглинання / розсіювання: ${formatMetrologyNumber(sParamResult.absorbedPowerPct, 1)}%`,
                              `Поглощение / рассеяние: ${formatMetrologyNumber(sParamResult.absorbedPowerPct, 1)}%`
                            )
                      }
                      helpKey="passivity"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: FRIIS RF LINK & EIRP */}
      {subTab === 'link' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <MetrologyNumberField
              id="link-freq"
              label={tr('Частота сигналу', 'Частота сигнала')}
              value={freqStr}
              onChange={setFreqStr}
              step={freqUnit === 'ghz' ? 0.1 : 50}
              min={0.01}
              size="sm"
              helpKey="wavelength"
              suffixSlot={
                <select
                  aria-label={tr('Одиниця частоти', 'Единица частоты')}
                  value={freqUnit}
                  onChange={(e) => setFreqUnit(e.target.value as 'mhz' | 'ghz')}
                  className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                >
                  <option value="mhz">МГц</option>
                  <option value="ghz">ГГц</option>
                </select>
              }
            />

            <MetrologyNumberField
              id="link-dist"
              label={tr('Дистанція R', 'Дистанция R')}
              value={distStr}
              onChange={setDistStr}
              step={distUnit === 'km' ? 0.5 : 10}
              min={0.001}
              size="sm"
              helpKey="friis_fspl"
              suffixSlot={
                <select
                  aria-label={tr('Одиниця дистанції', 'Единица дистанции')}
                  value={distUnit}
                  onChange={(e) => setDistUnit(e.target.value as 'km' | 'm')}
                  className="px-2 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                >
                  <option value="km">км</option>
                  <option value="m">м</option>
                </select>
              }
            />

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <MetrologyNumberField
                id="tx-power"
                label={tr('P передавача', 'P передатчика')}
                unitLabel="дБм"
                value={txPowerStr}
                onChange={setTxPowerStr}
                step={1}
                allowNegative
                size="sm"
                helpKey="eirp_erp"
                slider={{ min: -20, max: 50, step: 1, minLabel: '−20 дБм', maxLabel: '+50 дБм' }}
              />

              <MetrologyNumberField
                id="tx-gain"
                label={tr('Підсилення антени TX', 'Усиление антенны TX')}
                unitLabel={tr('дБі', 'дБи')}
                value={txGainStr}
                onChange={setTxGainStr}
                step={1}
                allowNegative
                size="sm"
                helpKey="antenna_gain"
              />

              <MetrologyNumberField
                id="rx-gain"
                label={tr('Підсилення антени RX', 'Усиление антенны RX')}
                unitLabel={tr('дБі', 'дБи')}
                value={rxGainStr}
                onChange={setRxGainStr}
                step={1}
                allowNegative
                size="sm"
                helpKey="antenna_gain"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                aria-expanded={showLinkAdvanced}
                onClick={() => setShowLinkAdvanced((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
              >
                <span>{tr('Додатково: кабелі та апертура', 'Дополнительно: кабели и апертура')}</span>
                {showLinkAdvanced ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showLinkAdvanced && (
                <div className="pt-3 space-y-3">
                  <MetrologyNumberField
                    id="tx-loss"
                    label={tr('Втрати фідера TX', 'Потери фидера TX')}
                    unitLabel="дБ"
                    value={txLossStr}
                    onChange={setTxLossStr}
                    step={0.5}
                    min={0}
                    size="sm"
                    helpKey="cable_loss"
                  />
                  <MetrologyNumberField
                    id="rx-loss"
                    label={tr('Втрати фідера RX', 'Потери фидера RX')}
                    unitLabel="дБ"
                    value={rxLossStr}
                    onChange={setRxLossStr}
                    step={0.5}
                    min={0}
                    size="sm"
                    helpKey="cable_loss"
                  />
                  <MetrologyNumberField
                    id="aperture-d"
                    label={tr('Розмір апертури D', 'Размер апертуры D')}
                    unitLabel="м"
                    value={apertureStr}
                    onChange={setApertureStr}
                    step={0.1}
                    min={0.01}
                    size="sm"
                    helpKey="far_field"
                  />
                </div>
              )}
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
            {!linkResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Частота і дистанція мають бути строго додатними числами.',
                  'Частота и дистанция должны быть строго положительными числами.'
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr('ЕІВП (EIRP)', 'ЭИИМ (EIRP)')}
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
                      {tr('Втрати у просторі (FSPL)', 'Потери в пространстве (FSPL)')}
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
                      <MathText text={tr('Потужність на приймачі P_rx', 'Мощность на приёмнике P_rx')} />
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        {formatSignedDb(linkResult.rxPowerDbm)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">дБм</span>
                    </div>
                  </div>
                </div>

                {/* Visual Antenna Link Geometry Schematic */}
                <FriisLinkSchematic
                  eirpDbm={linkResult.eirpDbm}
                  fsplDb={linkResult.fsplDb}
                  rxPowerDbm={linkResult.rxPowerDbm}
                  fresnelRadiusM={linkResult.fresnelRadiusM}
                  farFieldM={linkResult.farFieldM}
                  wavelengthM={linkResult.wavelengthM}
                />

                {/* Link Budget Profile SVG */}
                <div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-3">
                    {tr('Профіль рівня сигналу по радіолінії (дБм)', 'Профиль уровня сигнала по радиолинии (дБм)')}
                  </div>
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080C14] p-3">
                    <svg
                      viewBox="0 0 420 196"
                      className="w-full h-48 sm:h-52 block"
                      role="img"
                      aria-label={tr('Діаграма бюджету радіолінії', 'Диаграмма бюджета радиолинии')}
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
                            <line x1="20" y1="162" x2="400" y2="162" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                            <path d={pathD} fill="none" className="stroke-blue-700 dark:stroke-sky-400" strokeWidth="3" />
                            {coords.map((c) => (
                              <g key={c.id}>
                                <line x1={c.x} y1={c.y} x2={c.x} y2="162" className="stroke-slate-300/70 dark:stroke-slate-700/70" strokeWidth="1" strokeDasharray="3 3" />
                                <circle cx={c.x} cy={c.y} r="5.5" className="fill-blue-700 dark:fill-sky-400 stroke-white dark:stroke-slate-900" strokeWidth="2.2" />
                                <text x={c.x} y={c.y - 12} textAnchor="middle" className="fill-slate-800 dark:fill-slate-100 text-[11.5px] font-mono font-semibold">
                                  {formatSignedDb(c.val, 1)}
                                </text>
                                <text x={c.x} y="181" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[11.5px] font-mono">
                                  {c.base}
                                  {c.sub && <tspan dy="3" fontSize="9">{c.sub}</tspan>}
                                </text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                {/* Expandable Secondary Link Parameters */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-expanded={showLinkDetails}
                    onClick={() => setShowLinkDetails((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <span>
                      {tr(
                        'Детальні параметри траси (λ, ERP, дальня зона, Френель)',
                        'Подробные параметры трассы (λ, ERP, дальняя зона, Френель)'
                      )}
                    </span>
                    {showLinkDetails ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showLinkDetails && (
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-6">
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={tr('Довжина хвилі λ', 'Длина волны λ')}
                          value={formatMetricWithPrefix(linkResult.wavelengthM, 'м').formatted}
                          unit={formatMetricWithPrefix(linkResult.wavelengthM, 'м').unit}
                          helpKey="wavelength"
                        />
                        <CopyableMetric
                          label={tr('Чвертьхвильовий вібратор (λ / 4)', 'Четвертьволновой вибратор (λ / 4)')}
                          value={formatMetricWithPrefix(linkResult.quarterWaveM, 'м').formatted}
                          unit={formatMetricWithPrefix(linkResult.quarterWaveM, 'м').unit}
                          helpKey="wavelength"
                        />
                        <CopyableMetric
                          label={tr('ЕІВП у ватах', 'ЭИИМ в ваттах')}
                          value={formatMetricWithPrefix(linkResult.eirpWatts, 'Вт').formatted}
                          unit={formatMetricWithPrefix(linkResult.eirpWatts, 'Вт').unit}
                          helpKey="eirp_erp"
                        />
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={tr('ЕВП (ERP, відн. диполя)', 'ЭИМ (ERP, относ. диполя)')}
                          value={formatSignedDb(linkResult.erpDbm, 2)}
                          unit="дБм"
                          helpKey="eirp_erp"
                        />
                        <CopyableMetric
                          label={tr('Межа дальньої зони (2D²/λ)', 'Граница дальней зоны (2D²/λ)')}
                          value={formatMetrologyNumber(linkResult.farFieldM, 2)}
                          unit="м"
                          helpKey="far_field"
                        />
                        <CopyableMetric
                          label={tr('Радіус 1-ї зони Френеля (центр)', 'Радиус 1-й зоны Френеля (центр)')}
                          value={formatMetrologyNumber(linkResult.fresnelRadiusM, 2)}
                          unit="м"
                          helpKey="fresnel_zone"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: ANTENNA FACTOR & FIELD STRENGTH (EMC / METROLOGY) */}
      {subTab === 'field' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <MetrologyNumberField
              id="af-freq"
              label={tr('Частота вимірювання', 'Частота измерения')}
              unitLabel="МГц"
              value={afFreqStr}
              onChange={setAfFreqStr}
              step={10}
              min={0.1}
              helpKey="wavelength"
              slider={{ min: 30, max: 3000, step: 10, minLabel: '30 МГц', maxLabel: '3 ГГц' }}
            />

            <div className="space-y-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setAfMode('gain_dbi')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    afMode === 'gain_dbi'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tr('За підсиленням (дБі)', 'По усилению (дБи)')}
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
                  {tr('За фактором AF (дБ/м)', 'По фактору AF (дБ/м)')}
                </button>
              </div>

              <MetrologyNumberField
                id="af-val"
                label={
                  afMode === 'gain_dbi'
                    ? tr('Коефіцієнт підсилення G', 'Коэффициент усиления G')
                    : tr('Коефіцієнт калібрування AF', 'Коэффициент калибровки AF')
                }
                unitLabel={afMode === 'gain_dbi' ? tr('дБі', 'дБи') : 'дБ/м'}
                value={afValueStr}
                onChange={setAfValueStr}
                step={0.5}
                allowNegative
                helpKey={afMode === 'gain_dbi' ? 'antenna_gain' : 'antenna_factor'}
                slider={{ min: -10, max: 40, step: 0.5, minLabel: '−10', maxLabel: '+40' }}
              />
            </div>

            <MetrologyNumberField
              id="rx-dbuv"
              label={tr('Напруга на приймачі U_пр', 'Напряжение на приёмнике U_пр')}
              unitLabel="дБмкВ"
              value={rxDbuvStr}
              onChange={setRxDbuvStr}
              step={1}
              allowNegative
              helpKey="field_strength"
              slider={{ min: 0, max: 140, step: 1, minLabel: '0 дБмкВ', maxLabel: '140 дБмкВ' }}
            />

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {tr('Вхідний імпеданс', 'Входной импеданс')}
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
            {!fieldResult ? (
              <div role="alert" className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr(
                  'Введіть додатне значення частоти для розрахунку параметрів вимірювальної антени.',
                  'Введите положительное значение частоты для расчёта параметров измерительной антенны.'
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr('Фактор антени (AF)', 'Фактор антенны (AF)')}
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
                      {tr('Напруженість поля E', 'Напряжённость поля E')}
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
                      {tr('Поле E (лінійне)', 'Поле E (линейное)')}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                        <MathText text={formatMetricWithPrefix(fieldResult.fieldStrengthVPerM, 'В/м').formatted} />
                      </span>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {formatMetricWithPrefix(fieldResult.fieldStrengthVPerM, 'В/м').unit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Visual AF Flow Schematic */}
                <AntennaFactorSchematic
                  fieldDbuvPerM={fieldResult.fieldStrengthDbuvPerM}
                  afDbPerM={fieldResult.antennaFactorDbPerM}
                  rxDbuv={parseLocaleNumber(rxDbuvStr)}
                  z0={afZ0}
                />

                {/* EMC Electric Field Strength Scale */}
                <EmcFieldStrengthDiagram
                  fieldStrengthDbuvPerM={fieldResult.fieldStrengthDbuvPerM}
                  fieldStrengthVPerM={fieldResult.fieldStrengthVPerM}
                />

                {/* Expandable Secondary Antenna & Field Details */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    aria-expanded={showFieldDetails}
                    onClick={() => setShowFieldDetails((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <span>
                      <MathText
                        text={tr(
                          'Детальні параметри антени та поля (G, A_e, S)',
                          'Подробные параметры антенны и поля (G, A_e, S)'
                        )}
                      />
                    </span>
                    {showFieldDetails ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {showFieldDetails && (
                    <div className="mt-3 space-y-4">
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        <CopyableMetric
                          label={tr('Коефіцієнт підсилення антени (G)', 'Коэффициент усиления антенны (G)')}
                          value={formatSignedDb(fieldResult.gainDbi, 2)}
                          unit={tr('дБі', 'дБи')}
                          helpKey="antenna_gain"
                        />
                        <CopyableMetric
                          label={tr('Ефективна площа розкриву (A_e)', 'Эффективная площадь раскрыва (A_e)')}
                          value={formatMetrologyNumber(fieldResult.effectiveApertureM2, 5)}
                          unit="м²"
                          subtext={`${formatMetrologyNumber(fieldResult.effectiveApertureM2 * 1e4, 2)} см²`}
                          helpKey="effective_aperture"
                        />
                        <CopyableMetric
                          label={tr('Густина потоку потужності (S = E² / 377)', 'Плотность потока мощности (S = E² / 377)')}
                          value={formatMetricWithPrefix(fieldResult.powerDensityWPerM2, 'Вт/м²').formatted}
                          unit={formatMetricWithPrefix(fieldResult.powerDensityWPerM2, 'Вт/м²').unit}
                          subtext={`${formatMetrologyNumber(fieldResult.powerDensityWPerM2 * 100, 4)} мкВт/см²`}
                          helpKey="power_density"
                        />
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                        <MathText
                          text={tr(
                            'Примітка для випробувань ЕМС (CISPR 16 / ДСТУ EN 55016): за наявності вимірювального кабелю із загасанням L_каб (дБ) повна формула має вигляд E = U_пр + AF + L_каб.',
                            'Примечание для испытаний по ЭМС (CISPR 16 / ГОСТ Р 51318): при наличии измерительного кабеля с затуханием L_каб (дБ) полная формула напряжённости поля принимает вид E = U_пр + AF + L_каб.'
                          )}
                        />
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
