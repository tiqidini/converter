import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Moon, PenTool, Sun } from 'lucide-react';
import {
  INITIAL_DEMO_JOURNAL,
  JournalEntry,
  ModuleKey,
} from './types/history';
import { AppLanguage, useLang } from './context/I18nContext';
import { PowerConverter } from './components/PowerConverter';
import { AntennaConverter } from './components/AntennaConverter';
import { ExperimentBench } from './components/ExperimentBench';
import { PulseConverter } from './components/PulseConverter';
import { ReferenceHandbook } from './components/ReferenceHandbook';
import { JournalView } from './components/JournalView';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_JOURNAL_KEY = 'metrolog_journal_v3';
const STORAGE_THEME_KEY = 'metrolog_theme_v2';

type AppTheme = 'light' | 'dark' | 'notebook';

export const App: React.FC = () => {
  const { lang, setLang, tr } = useLang();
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
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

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

  const navItems: Array<{ key: ModuleKey; label: string; mobileLabel: string }> = [
    { key: 'power', label: tr('Потужність', 'Мощность'), mobileLabel: tr('Потужність', 'Мощность') },
    { key: 'antenna', label: tr('Антени та ВЧ', 'Антенны и ВЧ'), mobileLabel: tr('Антени', 'Антенны') },
    { key: 'bench', label: tr('Стенд ВЧ', 'Стенд ВЧ'), mobileLabel: tr('Стенд ВЧ', 'Стенд ВЧ') },
    { key: 'pulse', label: tr('Імпульси', 'Импульсы'), mobileLabel: tr('Імпульси', 'Импульсы') },
    { key: 'reference', label: tr('Довідник', 'Справочник'), mobileLabel: tr('Довідник', 'Справка') },
    { key: 'journal', label: tr('Журнал', 'Журнал'), mobileLabel: tr('Журнал', 'Журнал') },
  ];

  const themeOptions: Array<{
    key: AppTheme;
    label: string;
    description: string;
  }> = [
    {
      key: 'light',
      label: tr('Світла', 'Светлая'),
      description: tr('Чистий інженерний стиль', 'Чистый инженерный стиль'),
    },
    {
      key: 'dark',
      label: tr('Темна', 'Тёмная'),
      description: tr('Комфортна робота вночі', 'Комфортная работа ночью'),
    },
    {
      key: 'notebook',
      label: tr('Зошит у клітинку', 'Тетрадь в клетку'),
      description: tr('Рукописний стиль чорнилами', 'Рукописный стиль чернилами'),
    },
  ];

  const languageOptions: Array<{ key: AppLanguage; label: string; code: string }> = [
    { key: 'uk', label: 'Українська', code: 'УКР' },
    { key: 'ru', label: 'Русский', code: 'РУС' },
  ];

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
    if (!settingsMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(event.target as Node)) {
        setSettingsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsMenuOpen]);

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
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Brand mark + display wordmark */}
          <button
            type="button"
            onClick={() => setActiveModule('power')}
            className="inline-flex items-center gap-2.5 font-display text-lg notebook:text-2xl font-bold notebook:font-normal tracking-tight text-slate-900 dark:text-slate-50 notebook:text-[#14367A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
          >
            <BrandLogo className="w-9 h-9 shrink-0" />
            <span>Метролог Про</span>
          </button>

          {/* Zone 2: 6 clean single-line text navigation links */}
          <nav
            aria-label={tr('Основна навігація', 'Основная навигация')}
            className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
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

          {/* Zone 3: Single unified Appearance & Language control */}
          <div className="relative flex items-center shrink-0" ref={settingsMenuRef}>
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={settingsMenuOpen}
              aria-label={tr('Мова та тема оформлення', 'Язык и тема оформления')}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 notebook:border-[#1C3F8E]/35 bg-white dark:bg-slate-900 notebook:bg-[#FFFDF6]/90 text-slate-700 dark:text-slate-200 notebook:text-[#182B52] hover:border-blue-500 dark:hover:border-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {renderThemeIcon(theme)}
              <span className="font-mono font-semibold">{lang === 'uk' ? 'УКР' : 'РУС'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  settingsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {settingsMenuOpen && (
              <div
                role="menu"
                aria-label={tr('Налаштування мови та теми', 'Настройки языка и темы')}
                className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-2 z-50"
              >
                {/* Language Switch Section */}
                <div className="px-3.5 pb-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tr('Мова інтерфейсу', 'Язык интерфейса')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {languageOptions.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={lang === opt.key}
                        onClick={() => setLang(opt.key)}
                        className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          lang === opt.key
                            ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme Selector Section */}
                <div className="pt-2">
                  <div className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {tr('Тема оформлення', 'Тема оформления')}
                  </div>
                  {themeOptions.map((option) => {
                    const isSelected = theme === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setTheme(option.key);
                          setSettingsMenuOpen(false);
                        }}
                        className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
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
                        {isSelected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Non-sticky mobile navigation bar (3x2 grid fits all 6 modules cleanly on 390px) */}
      <nav
        aria-label={tr('Мобільна навігація', 'Мобильная навигация')}
        className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80"
      >
        <div className="grid grid-cols-3 gap-1.5 px-2.5 py-2">
          {navItems.map((item) => {
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveModule(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-2 py-2 text-xs notebook:text-[15px] notebook:font-semibold font-medium rounded-md transition-colors text-center whitespace-nowrap cursor-pointer ${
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
        {activeModule === 'bench' && <ExperimentBench onSaveEntry={handleSaveEntry} />}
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
          <span>
            {tr(
              'Метролог Про · Інженерні розрахунки відповідно до СІ та GUM / ДСТУ',
              'Метролог Про · Инженерные расчёты в соответствии с СИ и ГОСТ Р 8.736'
            )}
          </span>
          <div className="flex items-center gap-4">
            <span className="hidden md:inline">
              {tr('Офлайн-робота · Локальний журнал', 'Офлайн-работа · Локальный журнал')}
            </span>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
};

export default App;
