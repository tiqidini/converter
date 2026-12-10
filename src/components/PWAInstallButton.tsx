import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLang } from '../context/I18nContext';

export const PWAInstallButton: React.FC = () => {
  const { tr } = useLang();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 hover:text-blue-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>
          {isIOS
            ? tr('Встановити на iPhone', 'Установить на iPhone')
            : tr('Встановити застосунок (PWA)', 'Установить приложение (PWA)')}
        </span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2
                id="pwa-guide-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-50"
              >
                {isIOS
                  ? tr('Встановлення на iPhone / iPad', 'Установка на iPhone / iPad')
                  : tr('Встановлення застосунку (PWA)', 'Установка приложения (PWA)')}
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={tr('Закрити вікно інструкції', 'Закрыть окно инструкции')}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                <li>
                  {tr('Відкрийте застосунок у браузері ', 'Откройте приложение в браузере ')}
                  <strong>Safari</strong>.
                </li>
                <li>
                  {tr('Натисніть кнопку ', 'Нажмите кнопку ')}
                  <strong>{tr('«Поділитися»', '«Поделиться»')}</strong>
                  {tr(' на нижній панелі Safari.', ' на нижней панели Safari.')}
                </li>
                <li>
                  {tr('Оберіть пункт ', 'Выберите пункт ')}
                  <strong>{tr('«На початковий екран»', '«На экран «Домой»»')}</strong>
                  {tr(' і натисніть ', ' и нажмите ')}
                  <strong>{tr('«Додати»', '«Добавить»')}</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                <li>
                  {tr(
                    'Відкрийте застосунок в окремій вкладці браузера (Chrome, Edge або Safari).',
                    'Откройте приложение в отдельной вкладке браузера (Chrome, Edge или Safari).'
                  )}
                </li>
                <li>
                  {tr(
                    'Натисніть значок «Встановити застосунок» у правій частині адресного рядка або в меню браузера (⋮ → «Встановити»).',
                    'Нажмите значок «Установить приложение» в правой части адресной строки или в меню браузера (⋮ → «Установить приложение»).'
                  )}
                </li>
                <li>
                  {tr(
                    'Після встановлення застосунок запускатиметься в окремому вікні та працюватиме офлайн.',
                    'После установки приложение будет запускаться в отдельном окне и работать офлайн.'
                  )}
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              {tr('Зрозуміло', 'Понятно')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
