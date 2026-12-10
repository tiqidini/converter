import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  INITIAL_DEMO_JOURNAL,
  JournalEntry,
  ModuleKey,
} from './types/history';
import { PowerConverter } from './components/PowerConverter';
import { AntennaConverter } from './components/AntennaConverter';
import { PulseConverter } from './components/PulseConverter';
import { ReferenceHandbook } from './components/ReferenceHandbook';
import { JournalView } from './components/JournalView';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_JOURNAL_KEY = 'metrolog_journal_v2';
const STORAGE_THEME_KEY = 'metrolog_theme_v2';

const NAV_ITEMS: Array<{ key: ModuleKey; label: string; mobileLabel: string }> = [
  { key: 'power', label: 'Мощность', mobileLabel: 'Мощность' },
  { key: 'antenna', label: 'Антенны и ВЧ', mobileLabel: 'Антенны' },
  { key: 'pulse', label: 'Импульсы', mobileLabel: 'Импульсы' },
  { key: 'reference', label: 'Справочник', mobileLabel: 'Справка' },
  { key: 'journal', label: 'Журнал', mobileLabel: 'Журнал' },
];

export const App: React.FC = () => {
  const [activeModule, setActiveModule] = useState<ModuleKey>('power');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_JOURNAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback to seeded demo entries
    }
    return INITIAL_DEMO_JOURNAL;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_JOURNAL_KEY, JSON.stringify(journalEntries));
    } catch {
      // Ignore storage quota errors
    }
  }, [journalEntries]);

  const handleSaveEntry = (entry: Omit<JournalEntry, 'id' | 'timestamp'>) => {
    const created: JournalEntry = {
      ...entry,
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setJournalEntries((prev) => [created, ...prev].slice(0, 100));
  };

  const handleDeleteEntry = (id: string) => {
    setJournalEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearJournal = () => {
    setJournalEntries([]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark + display wordmark */}
          <button
            type="button"
            onClick={() => setActiveModule('power')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
          >
            <BrandLogo className="w-9 h-9 shrink-0" />
            <span>Метролог Про</span>
          </button>

          {/* Zone 2: 5 clean single-line text navigation links */}
          <nav
            aria-label="Основная навигация"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeModule === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveModule(item.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-blue-700 dark:text-sky-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-700 dark:bg-sky-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>Светлая тема</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  <span>Тёмная тема</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky mobile navigation bar (fits all 5 sections cleanly on 390px) */}
      <nav
        aria-label="Мобильная навигация"
        className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80"
      >
        <div className="grid grid-cols-5 gap-1 px-2 py-2">
          {NAV_ITEMS.map((item) => {
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveModule(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-1.5 py-2 text-[11px] font-medium rounded-md transition-colors text-center whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.mobileLabel}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeModule === 'power' && <PowerConverter onSaveEntry={handleSaveEntry} />}
        {activeModule === 'antenna' && <AntennaConverter onSaveEntry={handleSaveEntry} />}
        {activeModule === 'pulse' && <PulseConverter onSaveEntry={handleSaveEntry} />}
        {activeModule === 'reference' && <ReferenceHandbook />}
        {activeModule === 'journal' && (
          <JournalView
            entries={journalEntries}
            onDelete={handleDeleteEntry}
            onClearAll={handleClearJournal}
          />
        )}
      </main>

      {/* Quiet Editorial Footer with In-App PWA Install Control */}
      <footer className="border-t border-slate-200 dark:border-slate-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Метролог Про · Инженерные расчёты в соответствии с СИ и ГОСТ Р 8.736</span>
          <div className="flex items-center gap-4">
            <span className="hidden md:inline">Офлайн-работа · Локальный журнал</span>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
};

export default App;
