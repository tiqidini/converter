import React, { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { getReferenceData } from '../data/referenceData';
import { useLang } from '../context/I18nContext';
import { MathText } from './MathText';
import { mathToPlainText } from '../utils/mathFormat';

type RefSection =
  | 'all'
  | 'uncertainty'
  | 'formulas'
  | 'tables'
  | 'bands'
  | 'connectors'
  | 'constants';

const UNCERTAINTY_SEARCH_INDEX = [
  'невизначеність',
  'неопределенность',
  'неопределённость',
  'gum',
  'дсту',
  'гост 8.736',
  'тип a',
  'тип b',
  'прямокутн',
  'прямоугольное',
  'нормальн',
  'u-подібн',
  'u-образное',
  'трикутн',
  'треугольное',
  'коефіцієнт охоплення',
  'коэффициент охвата',
  'k=2',
  'k = 2',
  '95%',
  'rss',
  'сумарна',
  'суммарная',
  'розширена',
  'расширенная',
  'неузгоджен',
  'рассогласование',
  'похибка',
  'погрешность',
  'приклад',
  'пример',
  'ватметр',
  'ваттметр',
].join(' ');

export const ReferenceHandbook: React.FC = () => {
  const { lang, tr } = useLang();
  const [section, setSection] = useState<RefSection>('all');
  const [query, setQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const data = useMemo(() => getReferenceData(lang), [lang]);

  const formulaCategoryLabels: Record<string, string> = useMemo(
    () => ({
      power: tr('Потужність і рівні', 'Мощность и уровни'),
      antenna: tr('Антени, S-параметри та ВЧ-стенд', 'Антенны, S-параметры и ВЧ-стенд'),
      pulse: tr('Імпульсні сигнали', 'Импульсные сигналы'),
      uncertainty: tr('Похибка та невизначеність', 'Погрешность и неопределённость'),
    }),
    [tr]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const matchesUncertainty = useMemo(() => {
    if (!normalizedQuery) return true;
    if (UNCERTAINTY_SEARCH_INDEX.includes(normalizedQuery)) return true;
    return (
      data.uncertaintyDistributions.some(
        (d) =>
          d.law.toLowerCase().includes(normalizedQuery) ||
          d.whenToUse.toLowerCase().includes(normalizedQuery) ||
          d.example.toLowerCase().includes(normalizedQuery)
      ) ||
      data.uncertaintySteps.some(
        (s) =>
          s.title.toLowerCase().includes(normalizedQuery) ||
          s.text.toLowerCase().includes(normalizedQuery)
      )
    );
  }, [normalizedQuery, data]);

  const filteredFormulas = useMemo(() => {
    if (!normalizedQuery) return data.formulas;
    return data.formulas.filter(
      (f) =>
        f.title.toLowerCase().includes(normalizedQuery) ||
        f.formula.toLowerCase().includes(normalizedQuery) ||
        f.description.toLowerCase().includes(normalizedQuery) ||
        formulaCategoryLabels[f.category].toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data, formulaCategoryLabels]);

  const filteredDbTable = useMemo(() => {
    if (!normalizedQuery) return data.dbTable;
    return data.dbTable.filter(
      (r) =>
        r.db.toLowerCase().includes(normalizedQuery) ||
        r.note.toLowerCase().includes(normalizedQuery) ||
        r.powerErrPct.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data]);

  const filteredPowerTable = useMemo(() => {
    if (!normalizedQuery) return data.powerTable;
    return data.powerTable.filter(
      (r) =>
        r.dbm.toLowerCase().includes(normalizedQuery) ||
        r.watts.toLowerCase().includes(normalizedQuery) ||
        r.context.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data]);

  const filteredBands = useMemo(() => {
    if (!normalizedQuery) return data.bands;
    return data.bands.filter(
      (b) =>
        b.band.toLowerCase().includes(normalizedQuery) ||
        b.range.toLowerCase().includes(normalizedQuery) ||
        b.application.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data]);

  const filteredConnectors = useMemo(() => {
    if (!normalizedQuery) return data.connectors;
    return data.connectors.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedQuery) ||
        c.maxFreq.toLowerCase().includes(normalizedQuery) ||
        c.notes.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data]);

  const filteredConstants = useMemo(() => {
    if (!normalizedQuery) return data.constants;
    return data.constants.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedQuery) ||
        c.symbol.toLowerCase().includes(normalizedQuery) ||
        c.value.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, data]);

  const copyFormula = (id: string, text: string) => {
    const cleanText = mathToPlainText(text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cleanText).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  const showSection = (target: RefSection) => section === 'all' || section === target;

  const hasAnyResults =
    (showSection('uncertainty') && matchesUncertainty) ||
    (showSection('formulas') && filteredFormulas.length > 0) ||
    (showSection('tables') && (filteredDbTable.length > 0 || filteredPowerTable.length > 0)) ||
    (showSection('bands') && filteredBands.length > 0) ||
    (showSection('connectors') && filteredConnectors.length > 0) ||
    (showSection('constants') && filteredConstants.length > 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              'Невизначеність вимірювань · Формули (вкл. S-параметри) · Таблиці · Діапазони · Зʼєднувачі · СІ',
              'Неопределённость измерений · Формулы (вкл. S-параметры) · Таблицы · Диапазоны · Соединители · СИ'
            )}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            {tr('Довідник метролога', 'Справочник метролога')}
          </h1>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="reference-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Пошук: S21, графіт, КСХН, SMA...', 'Поиск: S21, графит, КСВН, SMA...')}
            aria-label={tr('Пошук по довіднику метролога', 'Поиск по справочнику метролога')}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-sky-400"
          />
        </div>
      </div>

      <div
        role="tablist"
        aria-label={tr('Розділи довідника', 'Разделы справочника')}
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-fit max-w-full"
      >
        {(
          [
            { id: 'all', label: tr('Усі розділи', 'Все разделы') },
            { id: 'uncertainty', label: tr('Невизначеність', 'Неопределённость') },
            { id: 'formulas', label: tr('Формули', 'Формулы') },
            { id: 'tables', label: tr('Таблиці дБ / дБм', 'Таблицы дБ / дБм') },
            { id: 'bands', label: tr('Діапазони', 'Диапазоны') },
            { id: 'connectors', label: tr('Зʼєднувачі', 'Соединители') },
            { id: 'constants', label: tr('Константи СІ', 'Константы СИ') },
          ] as Array<{ id: RefSection; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === tab.id
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!hasAnyResults && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          {tr(
            `За запитом «${query}» нічого не знайдено. Спробуйте інший термін, наприклад: невизначеність, S21, графіт, Фрііс або SMA.`,
            `По запросу «${query}» ничего не найдено. Попробуйте другой термин, например: неопределённость, S21, графит, Фриис или SMA.`
          )}
        </div>
      )}

      {/* MEASUREMENT UNCERTAINTY GUIDE */}
      {showSection('uncertainty') && matchesUncertainty && (
        <section aria-labelledby="ref-uncertainty-heading" className="space-y-6">
          <div className="space-y-1">
            <h2
              id="ref-uncertainty-heading"
              className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50"
            >
              {tr(
                'Невизначеність вимірювань — просто і наочно (GUM / ДСТУ ISO/IEC)',
                'Неопределённость измерений — просто и наглядно (GUM / ГОСТ Р 8.736)'
              )}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-4xl">
              {tr(
                'Будь-яке вимірювання має невеликий розкид. Невизначеність — це чесні межі інтервалу навколо виміряного числа, всередині яких із високою ймовірністю лежить істинне значення величини.',
                'Любое измерение имеет небольшой разброс. Неопределённость — это честные границы интервала вокруг измеренного числа, внутри которых с высокой вероятностью находится истинное значение величины.'
              )}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr('Як читати і записувати результат у протоколі', 'Как читать и записывать результат в протоколе')}
                </div>
                <div className="text-xl sm:text-2xl font-mono font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  <span className="text-blue-700 dark:text-sky-400">10,00</span>{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">± 0,25</span> дБм{' '}
                  <span className="text-sm sm:text-base font-medium text-amber-700 dark:text-amber-400">
                    (k = 2, P = 95%)
                  </span>
                </div>
              </div>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
                {tr(
                  'Цей запис означає: виміряна потужність дорівнює 10,00 дБм, а істинне значення з ймовірністю 95% лежить у коридорі від 9,75 до 10,25 дБм.',
                  'Эта запись означает: измеренная мощность равна 10,00 дБм, а истинное значение с вероятностью 95% лежит в коридоре от 9,75 до 10,25 дБм.'
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-blue-700 dark:text-sky-400">
                  {tr('10,00 дБм — оцінка величини', '10,00 дБм — оценка величины')}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'Середній показ приладу з урахуванням усіх відомих поправок (загасання кабелю або фактора калібрування).',
                    'Среднее показание прибора с учётом всех известных поправок (затухания кабеля или фактора калибровки).'
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {tr('± 0,25 дБм — розширена U', '± 0,25 дБм — расширенная U')}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'Півширина довірчого інтервалу. На відміну від «похибки», невизначеність чесно показує ступінь довіри до результату.',
                    'Полуширина доверительного интервала. В отличие от «погрешности», неопределённость показывает степень доверия к результату.'
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {tr('k = 2, P = 95% — рівень довіри', 'k = 2, P = 95% — уровень доверия')}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'Без коефіцієнта охоплення k запис ±U неповний: при k = 1 інтервал удвічі вужчий, але накриває істину лише у 68% випадків.',
                    'Без указания коэффициента охвата k запись ±U неполна: при k = 1 интервал вдвое уже, но накрывает истину лишь в 68% случаев.'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.uncertaintySteps.map((item) => (
              <div
                key={item.step}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-md bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 font-mono font-bold text-sm inline-flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-50">
                    <MathText text={item.title} />
                  </h3>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 font-mono text-xs sm:text-[13px] text-blue-800 dark:text-sky-300">
                  <MathText text={item.formula} />
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <MathText text={item.text} />
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {tr(
                  'Шпаргалка за типом B: на що ділити дані з паспортів і сертифікатів',
                  'Шпаргалка по типу B: на что делить данные из паспортов и сертификатов'
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr(
                  'Щоб скласти різні джерела за формулою RSS, їх спочатку зводять до одного рівня — стандартної невизначеності u.',
                  'Чтобы сложить разные источники по формуле RSS, их сначала приводят к одному уровню — стандартной неопределённости u.'
                )}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">{tr('Закон розподілу', 'Закон распределения')}</th>
                    <th className="py-3 px-4">{tr('Формула', 'Формула')}</th>
                    <th className="py-3 px-4">{tr('Дільник', 'Делитель')}</th>
                    <th className="py-3 px-4">{tr('Коли застосовується', 'Когда применяется')}</th>
                    <th className="py-3 px-5">{tr('Приклад', 'Пример')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {data.uncertaintyDistributions.map((row) => (
                    <tr key={row.law} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.law}
                      </td>
                      <td className="py-3 px-4 font-mono text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        <MathText text={row.formula} />
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.divisor}
                      </td>
                      <td className="py-3 px-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 min-w-[210px]">
                        {row.whenToUse}
                      </td>
                      <td className="py-3 px-5 text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <MathText text={row.example} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {tr('Вибір коефіцієнта охоплення k', 'Выбор коэффициента охвата k')}
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.uncertaintyCoverage.map((item) => (
                  <div key={item.k} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sm text-blue-700 dark:text-sky-400">
                        {item.k}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {tr('Довіра', 'Доверие')} ≈ {item.probability}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <MathText text={item.meaning} />
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <div className="text-xs font-medium text-blue-700 dark:text-sky-400">
                  {tr('Живий приклад розрахунку крок за кроком', 'Живой пример расчёта шаг за шагом')}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
                  {tr(
                    'Калібрування НВЧ-ватметра на рівні 0 дБм (1,000 мВт)',
                    'Калибровка СВЧ-ваттметра на уровне 0 дБм (1,000 мВт)'
                  )}
                </h3>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {tr('1. Паспорт датчика (±2,6%):', '1. Паспорт датчика (±2,6%):')}
                    </strong>{' '}
                    {tr('ділимо на √3 (прямокутний закон)', 'делим на √3 (прямоугольный закон)')}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <MathText text="u_1 = 1,50%" />
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {tr('2. Сертифікат калібратора (±1,6%, k = 2):', '2. Сертификат калибратора (±1,6%, k = 2):')}
                    </strong>{' '}
                    {tr('ділимо на 2', 'делим на 2')}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <MathText text="u_2 = 0,80%" />
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {tr('3. Неузгодженість тракту (±1,7%):', '3. Рассогласование тракта (±1,7%):')}
                    </strong>{' '}
                    {tr('ділимо на √2 (U-подібний закон)', 'делим на √2 (U-образный закон)')}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <MathText text="u_3 = 1,20%" />
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {tr('4. Сумарна стандартна:', '4. Суммарная стандартная:')}
                    </strong>{' '}
                    <span className="font-mono text-xs">
                      <MathText text="√(1,50^2 + 0,80^2 + 1,20^2)" />
                    </span>
                  </span>
                  <span className="font-mono font-semibold text-blue-700 dark:text-sky-400 whitespace-nowrap">
                    <MathText text="u_c = 2,08%" />
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-blue-50/70 dark:bg-sky-950/35 border border-blue-200/80 dark:border-sky-800/60 px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                <strong>{tr('Підсумок для протоколу (k = 2, P = 95%):', 'Итог для протокола (k = 2, P = 95%):')}</strong>{' '}
                <span className="font-mono font-semibold text-blue-800 dark:text-sky-300">
                  U = 2 × 2,08% = ±4,16% (±0,18 дБ)
                </span>
                <span className="block text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {tr(
                    'Запис: P = 1,000 ± 0,042 мВт (або 0,00 ± 0,18 дБм) при k = 2, P = 95%. Ці ж значення завантажені за замовчуванням у калькуляторі RSS на вкладці «Потужність».',
                    'Запись: P = 1,000 ± 0,042 мВт (или 0,00 ± 0,18 дБм) при k = 2, P = 95%. Эти же значения загружены по умолчанию в калькуляторе RSS на вкладке «Мощность».'
                  )}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* FORMULAS */}
      {showSection('formulas') && filteredFormulas.length > 0 && (
        <section aria-labelledby="ref-formulas-heading" className="space-y-4">
          <h2 id="ref-formulas-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {tr('Ключові розрахункові формули', 'Ключевые расчётные формулы')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredFormulas.map((item) => (
              <article
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {formulaCategoryLabels[item.category]}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    <MathText text={item.title} />
                  </h3>
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <code className="text-xs sm:text-[13px] font-mono text-blue-800 dark:text-sky-300 break-words leading-relaxed">
                      <MathText text={item.formula} />
                    </code>
                    <button
                      type="button"
                      onClick={() => copyFormula(item.id, item.formula)}
                      aria-label={tr(`Скопіювати формулу ${item.title}`, `Скопировать формулу ${item.title}`)}
                      className="p-1.5 rounded text-slate-400 hover:text-blue-700 dark:hover:text-sky-400 shrink-0 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    <MathText text={item.description} />
                  </p>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <MathText text={item.variables} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* DB & POWER LOOKUP TABLES */}
      {showSection('tables') && (filteredDbTable.length > 0 || filteredPowerTable.length > 0) && (
        <section aria-labelledby="ref-tables-heading" className="space-y-6">
          <h2 id="ref-tables-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {tr('Довідкові таблиці децибелів і рівнів потужності', 'Справочные таблицы децибел и уровней мощности')}
          </h2>

          {filteredDbTable.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {tr('Відповідність дБ ↔ рази ↔ відносна похибка (%)', 'Соответствие дБ ↔ разы ↔ относительная погрешность (%)')}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Δ, дБ</th>
                      <th className="py-3 px-4">{tr('За потужністю', 'По мощности')}</th>
                      <th className="py-3 px-4">{tr('За напругою', 'По напряжению')}</th>
                      <th className="py-3 px-4">{tr('Похибка потужн.', 'Погрешность мощн.')}</th>
                      <th className="py-3 px-4">{tr('Похибка напр.', 'Погрешность напр.')}</th>
                      <th className="py-3 px-5">{tr('Застосування', 'Применение')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredDbTable.map((row) => (
                      <tr key={row.db} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-5 font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400 whitespace-nowrap">
                          {row.db} дБ
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          <MathText text={row.powerRatio} />
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          <MathText text={row.voltageRatio} />
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <MathText text={row.powerErrPct} />
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <MathText text={row.voltageErrPct} />
                        </td>
                        <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {filteredPowerTable.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {tr(
                    'Опорні рівні дБм ↔ Вт ↔ напруга СКЗ на навантаженні 50 Ом',
                    'Опорные уровни дБм ↔ Вт ↔ напряжение СКЗ на нагрузке 50 Ом'
                  )}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">{tr('Рівень, дБм', 'Уровень, дБм')}</th>
                      <th className="py-3 px-4">{tr('Потужність', 'Мощность')}</th>
                      <th className="py-3 px-4">
                        <MathText text="U_СКЗ (50 Ом)" />
                      </th>
                      <th className="py-3 px-4">дБмкВ (50 Ом)</th>
                      <th className="py-3 px-5">{tr('Типовий контекст', 'Типовой контекст')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredPowerTable.map((row) => (
                      <tr key={row.dbm} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-5 font-mono tabular-nums font-semibold text-blue-700 dark:text-sky-400 whitespace-nowrap">
                          {row.dbm}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.watts}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.vRms50}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.dbuv50}
                        </td>
                        <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">{row.context}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* FREQUENCY BANDS */}
      {showSection('bands') && filteredBands.length > 0 && (
        <section aria-labelledby="ref-bands-heading" className="space-y-4">
          <h2 id="ref-bands-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {tr('Частотні діапазони радіохвиль (IEEE / МСЕ)', 'Частотные диапазоны радиоволн (IEEE / МСЭ)')}
          </h2>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">{tr('Діапазон', 'Диапазон')}</th>
                    <th className="py-3 px-4">{tr('Частоти', 'Частоты')}</th>
                    <th className="py-3 px-4">{tr('Довжина хвилі λ', 'Длина волны λ')}</th>
                    <th className="py-3 px-5">{tr('Основні задачі вимірювань', 'Основные задачи измерений')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredBands.map((b) => (
                    <tr key={b.band} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {b.band}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        {b.range}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {b.wavelength}
                      </td>
                      <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">{b.application}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* COAXIAL CONNECTORS */}
      {showSection('connectors') && filteredConnectors.length > 0 && (
        <section aria-labelledby="ref-coax-heading" className="space-y-4">
          <h2 id="ref-coax-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {tr('Вимірювальні коаксіальні зʼєднувачі', 'Измерительные коаксиальные соединители')}
          </h2>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">{tr('Тип розʼєму', 'Тип разъёма')}</th>
                    <th className="py-3 px-4">{tr('Імпеданс', 'Импеданс')}</th>
                    <th className="py-3 px-4">{tr('Гранична частота', 'Предельная частота')}</th>
                    <th className="py-3 px-4">{tr('Типовий КСХН', 'Типовой КСВН')}</th>
                    <th className="py-3 px-5">{tr('Особливості експлуатації', 'Особенности эксплуатации')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredConnectors.map((c) => (
                    <tr key={c.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {c.name}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {c.impedance}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        {c.maxFreq}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {c.typicalVswr}
                      </td>
                      <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">{c.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* PHYSICAL CONSTANTS */}
      {showSection('constants') && filteredConstants.length > 0 && (
        <section aria-labelledby="ref-const-heading" className="space-y-4">
          <h2 id="ref-const-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            {tr('Фундаментальні константи та співвідношення СІ', 'Фундаментальные константы и соотношения СИ')}
          </h2>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredConstants.map((c) => (
              <div
                key={c.symbol}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono font-semibold text-blue-700 dark:text-sky-400 min-w-[6rem]">
                    <MathText text={c.symbol} />
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-300">{c.name}</span>
                </div>
                <div className="flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    <MathText text={c.value} />
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    <MathText text={c.unit} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
