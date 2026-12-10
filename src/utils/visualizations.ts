export interface RfBenchmark {
  dbm: number;
  shortLabel: string;
  description: string;
  zone: 'noise' | 'rx' | 'lab' | 'high';
}

export const RF_POWER_BENCHMARKS: RfBenchmark[] = [
  { dbm: -120, shortLabel: 'GPS / шум', description: 'Сигнал ГНСС / предел чувствительности', zone: 'noise' },
  { dbm: -90, shortLabel: 'LTE приём', description: 'Типовой слабый сигнал сотовой сети', zone: 'rx' },
  { dbm: -60, shortLabel: 'Wi-Fi приём', description: 'Уверенный приём Wi-Fi / радиоканала', zone: 'rx' },
  { dbm: -30, shortLabel: '1 мкВт', description: 'Малый тестовый уровень на входе анализатора', zone: 'lab' },
  { dbm: 0, shortLabel: 'Эталон 1 мВт', description: 'Опорный калибровочный уровень 0 дБм', zone: 'lab' },
  { dbm: 20, shortLabel: 'Wi-Fi TX', description: 'Передатчик Wi-Fi / 100 мВт', zone: 'lab' },
  { dbm: 30, shortLabel: '1 Вт', description: 'Портативная радиостанция / усилитель 1 Вт', zone: 'high' },
  { dbm: 43, shortLabel: 'Базовая ст.', description: 'Передатчик базовой станции (~20 Вт)', zone: 'high' },
  { dbm: 60, shortLabel: '1 кВт', description: 'Мощный радиопередатчик / РЛС', zone: 'high' },
];

export interface RfZoneSummary {
  zoneLabel: string;
  tone: 'slate' | 'sky' | 'blue' | 'amber' | 'rose';
  nearestBenchmark: RfBenchmark;
  deltaFromNearestDb: number;
}

export function classifyRfPowerLevel(dbm: number): RfZoneSummary {
  let nearest = RF_POWER_BENCHMARKS[0];
  let bestDist = Math.abs(dbm - nearest.dbm);
  for (const bm of RF_POWER_BENCHMARKS) {
    const dist = Math.abs(dbm - bm.dbm);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = bm;
    }
  }

  let zoneLabel = 'Лабораторный ВЧ-диапазон';
  let tone: RfZoneSummary['tone'] = 'blue';
  if (dbm < -90) {
    zoneLabel = 'Сверхслабые сигналы / порог шума';
    tone = 'slate';
  } else if (dbm < -30) {
    zoneLabel = 'Диапазон приёмных устройств';
    tone = 'sky';
  } else if (dbm <= 20) {
    zoneLabel = 'Лабораторный / калибровочный диапазон';
    tone = 'blue';
  } else if (dbm <= 40) {
    zoneLabel = 'Повышенная мощность (требуется аттенюатор)';
    tone = 'amber';
  } else {
    zoneLabel = 'Высокая ВЧ-мощность (опасность перегрузки)';
    tone = 'rose';
  }

  return {
    zoneLabel,
    tone,
    nearestBenchmark: nearest,
    deltaFromNearestDb: dbm - nearest.dbm,
  };
}

export interface RssVarianceShare {
  id: string;
  label: string;
  valuePct: number;
  varianceSharePct: number;
}

export function calculateRssVarianceShares(
  items: Array<{ id: string; label: string; valuePct: number }>
): RssVarianceShare[] {
  const clean = items.map((item) => ({
    ...item,
    safeVal: Number.isFinite(item.valuePct) && item.valuePct > 0 ? item.valuePct : 0,
  }));
  const sumSq = clean.reduce((acc, item) => acc + item.safeVal * item.safeVal, 0);
  if (sumSq <= 0) {
    return clean.map((item) => ({
      id: item.id,
      label: item.label,
      valuePct: item.safeVal,
      varianceSharePct: 0,
    }));
  }
  return clean.map((item) => ({
    id: item.id,
    label: item.label,
    valuePct: item.safeVal,
    varianceSharePct: ((item.safeVal * item.safeVal) / sumSq) * 100,
  }));
}

export interface StandingWavePoint {
  xFrac: number; // 0..1 across 2 half-wavelengths (1 full wavelength)
  voltageNorm: number; // normalized so max <= 1 for plotting, preserving Vmax/Vmin = VSWR
}

/**
 * Computes standing wave voltage envelope |V(z)| along 1 wavelength (2 maxima, 2 minima).
 * |V(z)| = sqrt(1 + |Gamma|^2 + 2|Gamma| cos(4*pi*x)) normalized by (1 + |Gamma|),
 * so peak = 1 and trough = (1 - |Gamma|) / (1 + |Gamma|) = 1 / VSWR.
 */
export function sampleStandingWaveEnvelope(gamma: number, samples = 80): StandingWavePoint[] {
  const g = Math.max(0, Math.min(0.999, Number.isFinite(gamma) ? gamma : 0));
  const denom = 1 + g;
  const points: StandingWavePoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const xFrac = i / samples;
    const phase = 4 * Math.PI * xFrac; // 2 standing-wave periods across 1 lambda
    const mag = Math.sqrt(Math.max(0, 1 + g * g + 2 * g * Math.cos(phase)));
    points.push({
      xFrac,
      voltageNorm: mag / denom,
    });
  }
  return points;
}

export interface EmcFieldLandmark {
  dbuvPerM: number;
  label: string;
  detail: string;
}

export const EMC_FIELD_LANDMARKS: EmcFieldLandmark[] = [
  { dbuvPerM: 25, label: 'Фон', detail: 'Шумовой фон камеры' },
  { dbuvPerM: 43.5, label: 'CISPR B', detail: 'Норма CISPR 32 кл. B (3 м)' },
  { dbuvPerM: 54, label: 'CISPR A', detail: 'Норма CISPR 32 кл. A (3 м)' },
  { dbuvPerM: 90, label: '31,6 мВ/м', detail: 'Сильное вещательное поле' },
  { dbuvPerM: 129.5, label: '3 В/м', detail: 'Испытание ЭМС IEC 61000-4-3' },
  { dbuvPerM: 140, label: '10 В/м', detail: 'Жёсткий тест ЭМС 10 В/м' },
];

export function classifyEmcFieldLevel(dbuvPerM: number): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'rose';
} {
  if (dbuvPerM < 47) {
    return { label: 'Ниже типовых норм помехоэмиссии (CISPR 32 B)', tone: 'emerald' };
  }
  if (dbuvPerM < 80) {
    return { label: 'Уровень промышленных помех / телерадиосигналов', tone: 'blue' };
  }
  if (dbuvPerM < 129.5) {
    return { label: 'Высокая напряжённость поля (вблизи излучателя)', tone: 'amber' };
  }
  return { label: 'Испытательный / высокий уровень ЭМП (≥ 3 В/м)', tone: 'rose' };
}
