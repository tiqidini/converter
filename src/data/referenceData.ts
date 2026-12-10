export interface FormulaEntry {
  id: string;
  category: 'power' | 'antenna' | 'pulse' | 'uncertainty';
  title: string;
  formula: string;
  description: string;
  variables: string;
}

export interface DbTableRow {
  db: string;
  powerRatio: string;
  voltageRatio: string;
  powerErrPct: string;
  voltageErrPct: string;
  note: string;
}

export interface PowerLookupRow {
  dbm: string;
  watts: string;
  vRms50: string;
  dbuv50: string;
  context: string;
}

export interface FrequencyBandRow {
  band: string;
  range: string;
  wavelength: string;
  application: string;
}

export interface CoaxConnectorRow {
  name: string;
  impedance: string;
  maxFreq: string;
  typicalVswr: string;
  notes: string;
}

export interface ConstantRow {
  symbol: string;
  name: string;
  value: string;
  unit: string;
}

export const METROLOGY_FORMULAS: FormulaEntry[] = [
  {
    id: 'f-dbm-w',
    category: 'power',
    title: 'Перевод мощности Вт ↔ дБм',
    formula: 'P(дБм) = 10 · lg(P(Вт) · 1000)   |   P(Вт) = 10^{(P(дБм) − 30) / 10}',
    description: 'Опорный уровень 0 дБм соответствует ровно 1 мВт активной мощности на согласованной нагрузке.',
    variables: 'P — активная мощность',
  },
  {
    id: 'f-vrms-z',
    category: 'power',
    title: 'Связь напряжения СКЗ, мощности и импеданса',
    formula: 'U_СКЗ = √(P · Z_0)   |   U(дБмкВ) = P(дБм) + 90 + 10 · lg(Z_0)',
    description: 'Для стандартного тракта 50 Ом: U(дБмкВ) = P(дБм) + 106,99; для 75 Ом: P(дБм) + 108,75.',
    variables: 'Z_0 — волновое сопротивление тракта (Ом)',
  },
  {
    id: 'f-db-pct',
    category: 'uncertainty',
    title: 'Погрешность дБ ↔ относительная погрешность %',
    formula: 'δ(%) = (10^{±ΔдБ / K} − 1) · 100%,  где K = 10 (мощность) или 20 (напряжение)',
    description: 'Логарифмическая погрешность в дБ даёт асимметричный доверительный интервал в процентах.',
    variables: 'ΔдБ — предел допускаемой погрешности в дБ',
  },
  {
    id: 'f-gum-rss',
    category: 'uncertainty',
    title: 'Суммарная и расширенная неопределённость (GUM / ГОСТ Р 8.736)',
    formula: 'u_c = √(u_1^2 + u_2^2 + ... + u_n^2)   |   U = k · u_c',
    description: 'При нормальном законе распределения коэффициент охвата k = 2 соответствует вероятности P = 0,95.',
    variables: 'u_i — стандартные неопределённости (тип A и тип B)',
  },
  {
    id: 'f-vswr',
    category: 'antenna',
    title: 'КСВН, коэффициент отражения и обратные потери',
    formula: '|Γ| = (КСВН − 1) / (КСВН + 1)   |   RL(дБ) = −20 · lg(|Γ|)   |   ML(дБ) = −10 · lg(1 − |Γ|^2)',
    description: 'Потери на рассогласование ML показывают долю мощности, не прошедшей в нагрузку из-за отражения.',
    variables: '|Γ| — модуль комплексного коэффициента отражения S_11',
  },
  {
    id: 'f-mismatch-u',
    category: 'antenna',
    title: 'Пределы погрешности рассогласования (источник–нагрузка)',
    formula: 'δ_M(дБ) = 20 · lg(1 ± |Γ_G| · |Γ_L|)',
    description: 'Возникает из-за неизвестной фазы многократных отражений между выходом генератора и входом ваттметра.',
    variables: 'Γ_G — отражение источника, Γ_L — отражение нагрузки',
  },
  {
    id: 'f-friis',
    category: 'antenna',
    title: 'Потери в свободном пространстве (Фриис) и дальняя зона',
    formula: 'FSPL(дБ) = 20 · lg(4πR / λ)   |   R_дальн = 2D^2 / λ',
    description: 'Измерение коэффициента усиления и ДН антенн необходимо проводить на расстоянии R ≥ R_дальн.',
    variables: 'λ = c / f — длина волны, D — наибольший размер апертуры антенны',
  },
  {
    id: 'f-af',
    category: 'antenna',
    title: 'Коэффициент калибровки антенны (AF) и напряжённость поля',
    formula: 'E(дБмкВ/м) = U_пр(дБмкВ) + AF(дБ/м)   |   AF = 20·lg(f_МГц) − G_дБи − 29,79 (для 50 Ом)',
    description: 'Базовое соотношение для измерений ЭМС и напряжённости поля по CISPR 16 и ГОСТ Р 51318.',
    variables: 'U_пр — напряжение на 50-омном входе измерительного приёмника',
  },
  {
    id: 'f-pulse-power',
    category: 'pulse',
    title: 'Импульсная мощность, скважность и поправка заполнения',
    formula: 'D = τ / T = 1 / Q   |   P_ср = P_пик · D   |   P_пик(дБм) = P_ср(дБм) − 10·lg(D)',
    description: 'Позволяет определять пиковую мощность импульса при помощи калиброванного преобразователя средней мощности.',
    variables: 'τ — длительность импульса, T — период повторения, Q — скважность',
  },
  {
    id: 'f-pulse-risetime',
    category: 'pulse',
    title: 'Время нарастания фронта (10–90%) и полоса осциллографа',
    formula: 'BW_{−3 дБ} ≈ 0,35 / t_r   |   t_{r,ист} = √(t_{r,изм}^2 − t_{r,осц}^2)',
    description: 'Для погрешности измерения длительности фронта не более 2% полоса осциллографа должна быть ≥ 5 · BW сигнала.',
    variables: 't_r — время нарастания по уровням 0,1–0,9 амплитуды',
  },
];

export const DB_REFERENCE_TABLE: DbTableRow[] = [
  { db: '0,05', powerRatio: '1,0116×', voltageRatio: '1,0058×', powerErrPct: '+1,16 / −1,14%', voltageErrPct: '+0,58 / −0,57%', note: 'Эталонный ваттметр' },
  { db: '0,10', powerRatio: '1,0233×', voltageRatio: '1,0116×', powerErrPct: '+2,33 / −2,28%', voltageErrPct: '+1,16 / −1,14%', note: 'Высокоточная калибровка' },
  { db: '0,25', powerRatio: '1,0593×', voltageRatio: '1,0292×', powerErrPct: '+5,93 / −5,59%', voltageErrPct: '+2,92 / −2,84%', note: 'Рабочий СВЧ-датчик' },
  { db: '0,50', powerRatio: '1,1220×', voltageRatio: '1,0593×', powerErrPct: '+12,20 / −10,87%', voltageErrPct: '+5,93 / −5,59%', note: 'Типовой допуск АЧХ' },
  { db: '1,00', powerRatio: '1,2589×', voltageRatio: '1,1220×', powerErrPct: '+25,89 / −20,57%', voltageErrPct: '+12,20 / −10,87%', note: 'Точка компрессии P1dB' },
  { db: '3,01', powerRatio: '2,0000×', voltageRatio: '1,4142×', powerErrPct: '+100 / −50%', voltageErrPct: '+41,4 / −29,3%', note: 'Полоса пропускания −3 дБ' },
  { db: '6,02', powerRatio: '4,0000×', voltageRatio: '2,0000×', powerErrPct: '+300 / −75%', voltageErrPct: '+100 / −50%', note: 'Удвоение напряжения' },
  { db: '10,00', powerRatio: '10,000×', voltageRatio: '3,1623×', powerErrPct: '10× по мощн.', voltageErrPct: '3,16× по напр.', note: 'Декада по мощности' },
  { db: '20,00', powerRatio: '100,00×', voltageRatio: '10,000×', powerErrPct: '100× по мощн.', voltageErrPct: '10× по напр.', note: 'Декада по напряжению' },
  { db: '30,00', powerRatio: '1 000×', voltageRatio: '31,623×', powerErrPct: '10^3 по мощн.', voltageErrPct: '31,6× по напр.', note: 'Переход мВт → Вт' },
  { db: '40,00', powerRatio: '10 000×', voltageRatio: '100,00×', powerErrPct: '10^4 по мощн.', voltageErrPct: '100× по напр.', note: 'Развязка направленных ответвителей' },
  { db: '60,00', powerRatio: '10^6×', voltageRatio: '1 000×', powerErrPct: '10^6 по мощн.', voltageErrPct: '1000× по напр.', note: 'Динамический диапазон анализатора' },
];

export const POWER_LOOKUP_TABLE: PowerLookupRow[] = [
  { dbm: '+50 дБм', watts: '100 Вт', vRms50: '70,71 В', dbuv50: '156,99 дБмкВ', context: 'Выходной каскад базовой станции / РЛС' },
  { dbm: '+40 дБм', watts: '10 Вт', vRms50: '22,36 В', dbuv50: '146,99 дБмкВ', context: 'Мощный радиопередатчик' },
  { dbm: '+30 дБм', watts: '1 Вт', vRms50: '7,071 В', dbuv50: '136,99 дБмкВ', context: 'Опорный уровень 0 дБВт' },
  { dbm: '+20 дБм', watts: '100 мВт', vRms50: '2,236 В', dbuv50: '126,99 дБмкВ', context: 'Предел Wi-Fi (2,4 ГГц) / малый передатчик' },
  { dbm: '+10 дБм', watts: '10 мВт', vRms50: '707,1 мВ', dbuv50: '116,99 дБмкВ', context: 'Максимум линейности типового смесителя' },
  { dbm: '0 дБм', watts: '1 мВт', vRms50: '223,6 мВ', dbuv50: '106,99 дБмкВ', context: 'Стандартный калибровочный сигнал 50 МГц' },
  { dbm: '−10 дБм', watts: '100 мкВт', vRms50: '70,71 мВ', dbuv50: '96,99 дБмкВ', context: 'Номинальный вход анализатора спектра' },
  { dbm: '−30 дБм', watts: '1 мкВт', vRms50: '7,071 мВ', dbuv50: '76,99 дБмкВ', context: 'Уровень сильного принимаемого сигнала' },
  { dbm: '−60 дБм', watts: '1 нВт', vRms50: '223,6 мкВ', dbuv50: '46,99 дБмкВ', context: 'Типовой сигнал сотовой связи / Wi-Fi' },
  { dbm: '−100 дБм', watts: '0,1 пВт', vRms50: '2,236 мкВ', dbuv50: '6,99 дБмкВ', context: 'Порог чувствительности ВЧ-приёмника' },
];

export const FREQUENCY_BANDS: FrequencyBandRow[] = [
  { band: 'HF (КВ)', range: '3 – 30 МГц', wavelength: '100 – 10 м', application: 'Дальняя радиосвязь, калибровка рамочных антенн' },
  { band: 'VHF (ОВЧ)', range: '30 – 300 МГц', wavelength: '10 – 1 м', application: 'Биконические антенны ЭМС, радиовещание, авиасвязь' },
  { band: 'UHF (УВЧ)', range: '0,3 – 1 ГГц', wavelength: '100 – 30 см', application: 'Логопериодические антенны, ТВ, TETRA, ISM 433/868' },
  { band: 'L-диапазон', range: '1 – 2 ГГц', wavelength: '30 – 15 см', application: 'ГНСС (ГЛОНАСС/GPS), GSM-1800, радиолокация' },
  { band: 'S-диапазон', range: '2 – 4 ГГц', wavelength: '15 – 7,5 см', application: 'Wi-Fi 2,4 ГГц, LTE/5G, метео-РЛС, СВЧ-стенды' },
  { band: 'C-диапазон', range: '4 – 8 ГГц', wavelength: '7,5 – 3,75 см', application: 'Спутниковая связь, Wi-Fi 5/6 ГГц, радиорелейные линии' },
  { band: 'X-диапазон', range: '8 – 12 ГГц', wavelength: '3,75 – 2,5 см', application: 'Измерительные рупоры, РЛС, эталоны СВЧ-мощности' },
  { band: 'Ku-диапазон', range: '12 – 18 ГГц', wavelength: '2,5 – 1,67 см', application: 'Спутниковое ТВ, широкополосные каналы передачи' },
  { band: 'K / Ka-диапазоны', range: '18 – 40 ГГц', wavelength: '16,7 – 7,5 мм', application: '5G mmWave, спутниковые терминалы, тракт 2,92 мм' },
  { band: 'V / W-диапазоны', range: '40 – 110 ГГц', wavelength: '7,5 – 2,7 мм', application: 'Автомобильные радары 77 ГГц, волноводные тракты' },
];

export const COAX_CONNECTORS: CoaxConnectorRow[] = [
  { name: 'BNC', impedance: '50 / 75 Ом', maxFreq: 'до 4 ГГц (50 Ом)', typicalVswr: '≤ 1,30', notes: 'Осциллографы, генераторы импульсов, байонетная фиксация' },
  { name: 'N-type (тип N)', impedance: '50 / 75 Ом', maxFreq: 'до 18 ГГц (прец.)', typicalVswr: '≤ 1,15', notes: 'Основной соединитель анализаторов, ваттметров и антенных трактов' },
  { name: 'SMA', impedance: '50 Ом', maxFreq: 'до 18 ГГц (26,5 ГГц)', typicalVswr: '≤ 1,15', notes: 'Компактный резьбовой тракт; контролировать момент затяжки 0,9 Н·м' },
  { name: '3,5 мм (воздушный)', impedance: '50 Ом', maxFreq: 'до 34 ГГц', typicalVswr: '≤ 1,08', notes: 'Метрологический класс, механически совместим с SMA' },
  { name: '2,92 мм (K-тип)', impedance: '50 Ом', maxFreq: 'до 40 ГГц', typicalVswr: '≤ 1,10', notes: 'Измерения в Ka-диапазоне, совместим с SMA и 3,5 мм' },
  { name: '2,4 мм / 1,85 мм', impedance: '50 Ом', maxFreq: '50 / 67 ГГц', typicalVswr: '≤ 1,12', notes: 'Миллиметровый диапазон; НЕ совместимы с SMA/3,5 мм' },
  { name: '7/16 DIN', impedance: '50 Ом', maxFreq: 'до 7,5 ГГц', typicalVswr: '≤ 1,08', notes: 'Высокая мощность и низкий уровень ПИМ на антенно-фидерных трактах' },
];

export const PHYSICAL_CONSTANTS: ConstantRow[] = [
  { symbol: 'c_0', name: 'Скорость света в вакууме', value: '299 792 458', unit: 'м/с' },
  { symbol: 'Z_0 (вак.)', name: 'Волновое сопротивление вакуума', value: '376,730 313', unit: 'Ом (≈ 120π)' },
  { symbol: 'k_B', name: 'Постоянная Больцмана', value: '1,380 649 × 10^{-23}', unit: 'Дж/К' },
  { symbol: 'N_0 (290 K)', name: 'Спектральная плотность теплового шума', value: '−173,98', unit: 'дБм/Гц' },
  { symbol: '1 Нп', name: 'Соотношение Непер ↔ Децибел', value: '8,685 89', unit: 'дБ (по мощности/полю)' },
  { symbol: 'G_диполь', name: 'Усиление полуволнового диполя', value: '2,15', unit: 'дБи (EIRP = ERP + 2,15 дБ)' },
];

export interface UncertaintyDistributionRow {
  law: string;
  formula: string;
  divisor: string;
  whenToUse: string;
  example: string;
}

export interface UncertaintyCoverageRow {
  k: string;
  probability: string;
  meaning: string;
}

export const UNCERTAINTY_DISTRIBUTIONS: UncertaintyDistributionRow[] = [
  {
    law: 'Прямоугольное (равномерное)',
    formula: 'u = a / √3',
    divisor: '÷ 1,732',
    whenToUse: 'Предел допускаемой погрешности ±a из паспорта прибора, цена деления шкалы или шаг АЦП',
    example: 'В паспорте ±2,6% → u = 2,6 / 1,732 = 1,50%',
  },
  {
    law: 'Нормальное (Гаусса)',
    formula: 'u = U_{серт} / k',
    divisor: '÷ k (обычно 2)',
    whenToUse: 'Свидетельство о калибровке или поверке эталона, где указана расширенная неопределённость U при k = 2',
    example: 'В сертификате U = 1,6% (k = 2) → u = 0,80%',
  },
  {
    law: 'U-образное (арксинусное)',
    formula: 'u = M / √2',
    divisor: '÷ 1,414',
    whenToUse: 'Рассогласование ВЧ/СВЧ-тракта (КСВН источника и датчика с неизвестной фазой отражения)',
    example: 'Предел рассогласования ±1,7% → u = 1,20%',
  },
  {
    law: 'Треугольное (Симпсона)',
    formula: 'u = a / √6',
    divisor: '÷ 2,449',
    whenToUse: 'Если значения чаще группируются ближе к центру допуска ±a, а крайние значения маловероятны',
    example: 'Температурный дрейф ±1,2% → u = 0,49%',
  },
];

export const UNCERTAINTY_COVERAGE_TABLE: UncertaintyCoverageRow[] = [
  {
    k: 'k = 1',
    probability: '68,3%',
    meaning: 'Соответствует стандартной неопределённости u_c (одна «сигма»). Используется в промежуточных расчётах.',
  },
  {
    k: 'k = 2',
    probability: '95,4%',
    meaning: 'Международный стандарт (GUM / ГОСТ Р 8.736) для протоколов калибровки и испытаний.',
  },
  {
    k: 'k = 3',
    probability: '99,7%',
    meaning: 'Повышенная надёжность (критические испытания безопасности, авиация, эталонные лаборатории).',
  },
];

export const UNCERTAINTY_STEPS = [
  {
    step: '1',
    title: 'Тип A — разброс повторных измерений',
    formula: 'u_A = s / √n',
    text: 'Если вы измерили сигнал несколько раз (n раз) и показания немного «плавают», найдите их стандартное отклонение s и разделите на √n. Чем больше замеров, тем меньше случайный шум.',
  },
  {
    step: '2',
    title: 'Тип B — данные из паспортов и сертификатов',
    formula: 'u_B = Δ / √3   или   U_{серт} / k',
    text: 'Всё, что нельзя оценить повторными замерами: паспортный предел прибора (±Δ делим на √3), сертификат эталона (делим на k = 2) и рассогласование ВЧ-разъёмов (делим на √2).',
  },
  {
    step: '3',
    title: 'Суммарная стандартная неопределённость u_c',
    formula: 'u_c = √(u_A^2 + u_{B1}^2 + u_{B2}^2 + ...)',
    text: 'Независимые вклады не складывают просто в сумму (иначе оценка будет чрезмерно завышена) — их складывают геометрически: возводят в квадрат, суммируют и берут корень.',
  },
  {
    step: '4',
    title: 'Расширенная неопределённость U для протокола',
    formula: 'U = k · u_c   (обычно k = 2 → 95%)',
    text: 'Умножаем u_c на коэффициент охвата k = 2. Получаем понятный доверительный коридор ±U, который и записывается в итоговый протокол измерений.',
  },
];
