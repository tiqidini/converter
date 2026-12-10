export type ModuleKey = 'power' | 'antenna' | 'bench' | 'pulse' | 'reference' | 'journal';

export type JournalCategory = 'power' | 'antenna' | 'bench' | 'pulse';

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
    title: 'Калібрування генератора сигналів',
    inputSummary: '0,00 дБм · 50 Ом',
    resultSummary: '1,00 мВт · 223,61 мВ (СКЗ) · 106,99 дБмкВ',
    note: 'Контрольна точка 1 ГГц, тракт 50 Ом',
  },
  {
    id: 'demo-2',
    timestamp: '2026-12-10T09:42:00.000Z',
    category: 'antenna',
    title: 'Перевірка узгодження рупорної антени',
    inputSummary: 'КСХН 1,35 · КСХН джерела 1,15',
    resultSummary: 'RL 16,54 дБ · |S_11| 0,149 · Втрати 0,097 дБ',
    note: 'Діапазон X (8–12 ГГц), кабель SMA',
  },
  {
    id: 'demo-3',
    timestamp: '2026-12-10T10:05:00.000Z',
    category: 'bench',
    title: 'Стенд рупор–рупор: хмара графітового пилу',
    inputSummary: '10 ГГц · R = 2,0 м · d = 0,8 м · C = 15 г/м³',
    resultSummary: 'ΔS_21 = −1,68 дБ · Проходження 67,9% · Приймач запас +76 дБ',
    note: 'Дальня зона забезпечена (R_дз = 0,96 м)',
  },
];
