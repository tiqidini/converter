export type VizLang = 'uk' | 'ru';

export interface RfBenchmark {
  dbm: number;
  shortLabel: string;
  description: string;
  zone: 'noise' | 'rx' | 'lab' | 'high';
}

export const RF_POWER_BENCHMARKS_BY_LANG: Record<VizLang, RfBenchmark[]> = {
  uk: [
    { dbm: -120, shortLabel: 'GPS / шум', description: 'Сигнал ГНСС / межа чутливості', zone: 'noise' },
    { dbm: -90, shortLabel: 'LTE прийом', description: 'Типовий слабкий сигнал стільникової мережі', zone: 'rx' },
    { dbm: -60, shortLabel: 'Wi-Fi прийом', description: 'Впевнений прийом Wi-Fi / радіоканалу', zone: 'rx' },
    { dbm: -30, shortLabel: '1 мкВт', description: 'Малий тестовий рівень на вході аналізатора', zone: 'lab' },
    { dbm: 0, shortLabel: 'Еталон 1 мВт', description: 'Опорний калібрувальний рівень 0 дБм', zone: 'lab' },
    { dbm: 20, shortLabel: 'Wi-Fi TX', description: 'Передавач Wi-Fi / 100 мВт', zone: 'lab' },
    { dbm: 30, shortLabel: '1 Вт', description: 'Портативна радіостанція / підсилювач 1 Вт', zone: 'high' },
    { dbm: 43, shortLabel: 'Базова ст.', description: 'Передавач базової станції (~20 Вт)', zone: 'high' },
    { dbm: 60, shortLabel: '1 кВт', description: 'Потужний радіопередавач / РЛС', zone: 'high' },
  ],
  ru: [
    { dbm: -120, shortLabel: 'GPS / шум', description: 'Сигнал ГНСС / предел чувствительности', zone: 'noise' },
    { dbm: -90, shortLabel: 'LTE приём', description: 'Типовой слабый сигнал сотовой сети', zone: 'rx' },
    { dbm: -60, shortLabel: 'Wi-Fi приём', description: 'Уверенный приём Wi-Fi / радиоканала', zone: 'rx' },
    { dbm: -30, shortLabel: '1 мкВт', description: 'Малый тестовый уровень на входе анализатора', zone: 'lab' },
    { dbm: 0, shortLabel: 'Эталон 1 мВт', description: 'Опорный калибровочный уровень 0 дБм', zone: 'lab' },
    { dbm: 20, shortLabel: 'Wi-Fi TX', description: 'Передатчик Wi-Fi / 100 мВт', zone: 'lab' },
    { dbm: 30, shortLabel: '1 Вт', description: 'Портативная радиостанция / усилитель 1 Вт', zone: 'high' },
    { dbm: 43, shortLabel: 'Базовая ст.', description: 'Передатчик базовой станции (~20 Вт)', zone: 'high' },
    { dbm: 60, shortLabel: '1 кВт', description: 'Мощный радиопередатчик / РЛС', zone: 'high' },
  ],
};

export const RF_POWER_BENCHMARKS = RF_POWER_BENCHMARKS_BY_LANG.uk;

export interface RfZoneSummary {
  zoneLabel: string;
  tone: 'slate' | 'sky' | 'blue' | 'amber' | 'rose';
  nearestBenchmark: RfBenchmark;
  deltaFromNearestDb: number;
}

export function classifyRfPowerLevel(dbm: number, lang: VizLang = 'uk'): RfZoneSummary {
  const benchmarks = RF_POWER_BENCHMARKS_BY_LANG[lang];
  let nearest = benchmarks[0];
  let bestDist = Math.abs(dbm - nearest.dbm);
  for (const bm of benchmarks) {
    const dist = Math.abs(dbm - bm.dbm);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = bm;
    }
  }

  let zoneLabel = lang === 'uk' ? 'Лабораторний ВЧ-діапазон' : 'Лабораторный ВЧ-диапазон';
  let tone: RfZoneSummary['tone'] = 'blue';
  if (dbm < -90) {
    zoneLabel =
      lang === 'uk'
        ? 'Надслабкі сигнали / поріг шуму'
        : 'Сверхслабые сигналы / порог шума';
    tone = 'slate';
  } else if (dbm < -30) {
    zoneLabel =
      lang === 'uk'
        ? 'Діапазон приймальних пристроїв'
        : 'Диапазон приёмных устройств';
    tone = 'sky';
  } else if (dbm <= 20) {
    zoneLabel =
      lang === 'uk'
        ? 'Лабораторний / калібрувальний діапазон'
        : 'Лабораторный / калибровочный диапазон';
    tone = 'blue';
  } else if (dbm <= 40) {
    zoneLabel =
      lang === 'uk'
        ? 'Підвищена потужність (потрібен атенюатор)'
        : 'Повышенная мощность (требуется аттенюатор)';
    tone = 'amber';
  } else {
    zoneLabel =
      lang === 'uk'
        ? 'Висока ВЧ-потужність (ризик перевантаження)'
        : 'Высокая ВЧ-мощность (опасность перегрузки)';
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
  xFrac: number;
  voltageNorm: number;
}

export function sampleStandingWaveEnvelope(gamma: number, samples = 80): StandingWavePoint[] {
  const g = Math.max(0, Math.min(0.999, Number.isFinite(gamma) ? gamma : 0));
  const denom = 1 + g;
  const points: StandingWavePoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const xFrac = i / samples;
    const phase = 4 * Math.PI * xFrac;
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

export const EMC_FIELD_LANDMARKS_BY_LANG: Record<VizLang, EmcFieldLandmark[]> = {
  uk: [
    { dbuvPerM: 25, label: 'Фон', detail: 'Шумовий фон камери' },
    { dbuvPerM: 43.5, label: 'CISPR B', detail: 'Норма CISPR 32 кл. B (3 м)' },
    { dbuvPerM: 54, label: 'CISPR A', detail: 'Норма CISPR 32 кл. A (3 м)' },
    { dbuvPerM: 90, label: '31,6 мВ/м', detail: 'Сильне мовне поле' },
    { dbuvPerM: 129.5, label: '3 В/м', detail: 'Випробування ЕМС IEC 61000-4-3' },
    { dbuvPerM: 140, label: '10 В/м', detail: 'Жорсткий тест ЕМС 10 В/м' },
  ],
  ru: [
    { dbuvPerM: 25, label: 'Фон', detail: 'Шумовой фон камеры' },
    { dbuvPerM: 43.5, label: 'CISPR B', detail: 'Норма CISPR 32 кл. B (3 м)' },
    { dbuvPerM: 54, label: 'CISPR A', detail: 'Норма CISPR 32 кл. A (3 м)' },
    { dbuvPerM: 90, label: '31,6 мВ/м', detail: 'Сильное вещательное поле' },
    { dbuvPerM: 129.5, label: '3 В/м', detail: 'Испытание ЭМС IEC 61000-4-3' },
    { dbuvPerM: 140, label: '10 В/м', detail: 'Жёсткий тест ЭМС 10 В/м' },
  ],
};

export const EMC_FIELD_LANDMARKS = EMC_FIELD_LANDMARKS_BY_LANG.uk;

export function classifyEmcFieldLevel(
  dbuvPerM: number,
  lang: VizLang = 'uk'
): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'rose';
} {
  if (dbuvPerM < 47) {
    return {
      label:
        lang === 'uk'
          ? 'Нижче типових норм завадоемісії (CISPR 32 B)'
          : 'Ниже типовых норм помехоэмиссии (CISPR 32 B)',
      tone: 'emerald',
    };
  }
  if (dbuvPerM < 80) {
    return {
      label:
        lang === 'uk'
          ? 'Рівень промислових завад / телерадіосигналів'
          : 'Уровень промышленных помех / телерадиосигналов',
      tone: 'blue',
    };
  }
  if (dbuvPerM < 129.5) {
    return {
      label:
        lang === 'uk'
          ? 'Висока напруженість поля (поблизу випромінювача)'
          : 'Высокая напряжённость поля (вблизи излучателя)',
      tone: 'amber',
    };
  }
  return {
    label:
      lang === 'uk'
        ? 'Випробувальний / високий рівень ЕМП (≥ 3 В/м)'
        : 'Испытательный / высокий уровень ЭМП (≥ 3 В/м)',
    tone: 'rose',
  };
}
