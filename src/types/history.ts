export type ModuleKey = 'power' | 'antenna' | 'pulse' | 'reference' | 'journal';

export type JournalCategory = 'power' | 'antenna' | 'pulse';

export interface JournalEntry {
  id: string;
  timestamp: string;
  category: JournalCategory;
  title: string;
  inputSummary: string;
  resultSummary: string;
  note?: string;
}

export const INITIAL_DEMO_JOURNAL: JournalEntry[] = [
  {
    id: 'demo-1',
    timestamp: '2026-12-10T09:15:00.000Z',
    category: 'power',
    title: 'Калибровка генератора сигналов',
    inputSummary: '0,00 дБм · 50 Ом',
    resultSummary: '1,00 мВт · 223,61 мВ (СКЗ) · 106,99 дБмкВ',
    note: 'Контрольная точка 1 ГГц, тракт 50 Ом',
  },
  {
    id: 'demo-2',
    timestamp: '2026-12-10T09:42:00.000Z',
    category: 'antenna',
    title: 'Проверка согласования рупорной антенны',
    inputSummary: 'КСВН 1,35 · КСВН источника 1,15',
    resultSummary: 'RL 16,54 дБ · |Γ| 0,149 · Потери 0,097 дБ',
    note: 'Диапазон X (8–12 ГГц), кабель SMA',
  },
  {
    id: 'demo-3',
    timestamp: '2026-12-10T10:05:00.000Z',
    category: 'pulse',
    title: 'Поверка импульсного аттенюатора',
    inputSummary: '10,0 В · τ = 1,0 мкс · T = 10,0 мкс · 50 Ом',
    resultSummary: 'D = 10,0% (Q = 10) · P_пик = 2,00 Вт · P_ср = 0,20 Вт',
    note: 'Видеоимпульс, фронт 3,5 нс',
  },
];
