import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'uk' | 'ru';

const STORAGE_LANG_KEY = 'metrolog_lang_v1';

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  tr: (uk: string, ru: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'uk',
  setLang: () => {},
  tr: (uk) => uk,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      if (saved === 'uk' || saved === 'ru') return saved;
    } catch {
      // Fallback to default Ukrainian
    }
    return 'uk';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'uk'
        ? 'Метролог Про — Інженерні конвертери та ВЧ-стенд для метролога'
        : 'Метролог Про — Инженерные конвертеры и ВЧ-стенд для метролога';
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      tr: (uk: string, ru: string) => (lang === 'uk' ? uk : ru),
    }),
    [lang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useLang(): I18nContextValue {
  return useContext(I18nContext);
}
