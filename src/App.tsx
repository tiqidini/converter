import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Moon, PenTool, Sun } from 'lucide-react';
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

type AppTheme = 'light' | 'dark' | 'notebook';

const THEME_OPTIONS: Array<{
  key: AppTheme;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'light',
    label: 'Светлая',
    shortLabel: 'Светлая',
    description: 'Чистый инженерный стиль',
  },
  {
    key: 'dark',
    label: 'Тёмная',
    shortLabel: 'Тёмная',
    description: 'Комфортная работа ночью',
  },
  {
    key: 'notebook',
    label: 'Тетрадь в клетку',
    shortLabel: 'Тетрадь',
    description: 'Рукописный стиль чернилами',
  },
];

const NAV_ITEMS: Array<{ key: ModuleKey; label: string; mobileLabel: string }> = [
  { key: 'power', label: 'Мощность', mobileLabel: 'Мощность' },
  { key: 'antenna', label: 'Антенны и ВЧ', mobileLabel: 'Антенны' },
  { key: 'pulse', label: 'Импульсы', mobileLabel: 'Импульсы' },
  { key: 'reference', label: 'Справочник', mobileLabel: 'Справка' },
  { key: 'journal', label: 'Журнал', mobileLabel: 'Журнал' },
];

export const App: React.FC = () => {
  const [activeModule, setActiveModule] = useState<ModuleKey>('power');
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark' || saved === 'notebook' || saved === 'light') {
        return saved;
      }
    } catch {
      // Fallback to light theme
    }
    return 'light';
  });
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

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
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('notebook', theme === 'notebook');

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      const color =
        theme === 'dark' ? '#0D1628' : theme === 'notebook' ? '#FAF6EC' : '#F8FAFC';
      themeColorMeta.setAttribute('content', color);
    }

    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [themeMenuOpen]);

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

  const activeThemeOption =
    THEME_OPTIONS.find((opt) => opt.key === theme) ?? THEME_OPTIONS[0];

  const renderThemeIcon = (themeKey: AppTheme, className = 'w-3.5 h-3.5') => {
    if (themeKey === 'dark') {
      return <Moon className={`${className} text-sky-400`} aria-hidden="true" />;
    }
    if (themeKey === 'notebook') {
      return <PenTool className={`${className} text-[#1842A0]`} aria-hidden="true" />;
    }
    return <Sun className={`${className} text-amber-500`} aria-hidden="true" />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] notebook:bg-transparent text-slate-900 dark:text-slate-100 notebook:text-[#182B52] transition-colors duration-150 relative">
      {/* Classic notebook crimson vertical margin line on tablet/desktop */}
      {theme === 'notebook' && (
        <div
          aria-hidden="true"
          className="hidden md:block fixed inset-y-0 left-[max(14px,calc(50%-668px))] w-[1.5px] bg-[#D94F5C]/40 pointer-events-none z-20"
        />
      )}

      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand mark + display wordmark */}
          <button
            type="button"
            onClick={() => setActiveModule('power')}
            className="inline-flex items-center gap-2.5 font-display text-lg notebook:text-2xl font-bold notebook:font-normal tracking-tight text-slate-900 dark:text-slate-50 notebook:text-[#14367A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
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
                      ? 'text-blue-700 dark:text-sky-400 notebook:text-[#1842A0] notebook:font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-0.5 notebook:h-[3px] notebook:rounded-full bg-blue-700 dark:bg-sky-400 notebook:bg-[#1842A0]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 clean theme selector control */}
          <div className="relative flex items-center shrink-0" ref={themeMenuRef}>
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={themeMenuOpen}
              aria-label={`Тема оформления: ${activeThemeOption.label}`}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 notebook:border-[#1C3F8E]/35 bg-white dark:bg-slate-900 notebook:bg-[#FFFDF6]/90 text-slate-700 dark:text-slate-200 notebook:text-[#182B52] hover:border-blue-500 dark:hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {renderThemeIcon(theme)}
              <span>{activeThemeOption.shortLabel}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  themeMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {themeMenuOpen && (
              <div
                role="menu"
                aria-label="Выбор темы оформления"
                className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5 z-50"
              >
                {THEME_OPTIONS.map((option) => {
                  const isSelected = theme === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setTheme(option.key);
                        setThemeMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-sky-500/15 notebook:bg-[#1842A0]/10 text-blue-800 dark:text-sky-300 notebook:text-[#1842A0]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 notebook:hover:bg-[#1842A0]/5'
                      }`}
                    >
                      <span className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 shrink-0">
                          {renderThemeIcon(option.key, 'w-4 h-4')}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold leading-tight">
                            {option.label}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {option.description}
                          </span>
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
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
                className={`px-1 py-2 text-[11px] notebook:text-[15px] notebook:font-semibold font-medium rounded-md transition-colors text-center whitespace-nowrap cursor-pointer ${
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
