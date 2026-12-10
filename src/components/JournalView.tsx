import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Trash2 } from 'lucide-react';
import { JournalCategory, JournalEntry } from '../types/history';
import { useLang } from '../context/I18nContext';
import { MathText } from './MathText';
import { mathToPlainText } from '../utils/mathFormat';

interface JournalViewProps {
  entries: JournalEntry[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const JournalView: React.FC<JournalViewProps> = ({
  entries,
  onDelete,
  onClearAll,
}) => {
  const { lang, tr } = useLang();
  const [filter, setFilter] = useState<'all' | JournalCategory>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categoryLabels: Record<JournalCategory, string> = {
    power: tr('Потужність', 'Мощность'),
    antenna: tr('Антени та ВЧ', 'Антенны и ВЧ'),
    bench: tr('Стенд ВЧ', 'Стенд ВЧ'),
    pulse: tr('Імпульси', 'Импульсы'),
  };

  const filtered = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter((e) => e.category === filter);
  }, [entries, filter]);

  const formatTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const copyEntry = (entry: JournalEntry) => {
    const line = mathToPlainText(
      `${entry.title} | ${tr('Вхід', 'Вход')}: ${entry.inputSummary} | ${tr('Результат', 'Результат')}: ${entry.resultSummary}${
        entry.note ? ` | ${tr('Примітка', 'Примечание')}: ${entry.note}` : ''
      }`
    );
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(line).catch(() => {});
    }
    setCopiedId(entry.id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  const exportCsv = () => {
    const headers = [
      tr('Дата', 'Дата'),
      tr('Розділ', 'Раздел'),
      tr('Найменування', 'Наименование'),
      tr('Вхідні дані', 'Входные данные'),
      tr('Результат', 'Результат'),
      tr('Примітка', 'Примечание'),
    ];
    const escapeCell = (s: string) => `"${mathToPlainText(s).replace(/"/g, '""')}"`;
    const rows = filtered.map((e) => [
      formatTimestamp(e.timestamp),
      categoryLabels[e.category],
      e.title,
      e.inputSummary,
      e.resultSummary,
      e.note ?? '',
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metrolog-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metrolog-journal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {tr(
              `Локальний протокол розрахунків · Усього записів: ${entries.length}`,
              `Локальный протокол расчётов · Всего записей: ${entries.length}`
            )}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mt-1">
            {tr('Журнал вимірювань', 'Журнал измерений')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tr('Експорт CSV', 'Экспорт CSV')}</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tr('Експорт JSON', 'Экспорт JSON')}</span>
          </button>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tr('Очистити', 'Очистить')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Bar */}
      <div
        role="tablist"
        aria-label={tr('Фільтр журналу за розділами', 'Фильтр журнала по разделам')}
        className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/90 w-fit max-w-full"
      >
        {(
          [
            { id: 'all', label: tr('Усі', 'Все') },
            { id: 'power', label: tr('Потужність', 'Мощность') },
            { id: 'antenna', label: tr('Антени та ВЧ', 'Антенны и ВЧ') },
            { id: 'bench', label: tr('Стенд ВЧ', 'Стенд ВЧ') },
            { id: 'pulse', label: tr('Імпульси', 'Импульсы') },
          ] as Array<{ id: 'all' | JournalCategory; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Journal List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {tr(
              'Записів у вибраній категорії поки немає. Натисніть «Зберегти в журнал» у будь-якому модулі, щоб зафіксувати розрахунок.',
              'Записей в выбранной категории пока нет. Нажмите «Сохранить в журнал» в любом модуле, чтобы зафиксировать расчёт.'
            )}
          </div>
        ) : (
          filtered.map((entry) => (
            <div
              key={entry.id}
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-blue-700 dark:text-sky-400">
                    {categoryLabels[entry.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono tabular-nums">{formatTimestamp(entry.timestamp)}</time>
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  <MathText text={entry.title} />
                </h2>
                <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {tr('Вхід', 'Вход')}: <MathText text={entry.inputSummary} />
                </div>
                <div className="text-sm font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  <MathText text={entry.resultSummary} />
                </div>
                {entry.note && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    {tr('Примітка', 'Примечание')}: <MathText text={entry.note} />
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyEntry(entry)}
                  aria-label={tr(`Скопіювати запис ${entry.title}`, `Скопировать запись ${entry.title}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400 cursor-pointer"
                >
                  {copiedId === entry.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>{tr('Скопійовано', 'Скопировано')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tr('Копіювати', 'Копировать')}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  aria-label={tr(`Видалити запис ${entry.title}`, `Удалить запись ${entry.title}`)}
                  className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
