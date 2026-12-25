import { BossId } from '@/core/bossTypes';

/** Czasy walk z bossami i tablica rekordów (krok 247). */
export const BOSS_RECORD_CONFIG = {
  /** Rekordy tej przeglądarki. */
  storageKey: 'tower-crawler.boss-records.v1',
  /** Ostatnio pobrane wspólne rekordy — walka porównuje się z nimi bez czekania na sieć. */
  sharedKey: 'tower-crawler.boss-records.shared.v1',
  path: '/boss-times',
  /** Ekran główny: co tyle środek przełącza widok wyników ↔ widok czasów (krok 258). */
  rotateMs: 10_000,
  /** Komunikat z czasem po walce. */
  toastMs: 4500,
} as const;

/** Bossowie wspinaczki w kolejności pięter; klucz rekordu = boss gospodarz areny (duet liczy się raz). */
export const BOSS_RECORD_ORDER: ReadonlyArray<{ readonly id: BossId; readonly label: string }> = [
  { id: BossId.FloorGuardian, label: 'Szlamgur' },
  { id: BossId.SpiderKing, label: 'Pająki' },
  { id: BossId.FungalDevourer, label: 'Pożeracz' },
  { id: BossId.Stoker, label: 'Palacz' },
  { id: BossId.SmokeBaron, label: 'Baron Dymu' },
  { id: BossId.CleanerDark, label: 'Sprzątaczki' },
  { id: BossId.DirtyWitch, label: 'Wiedźma' },
];

export const BOSS_RECORD_TEXT = {
  /** Przełącznik nad tablicami (krok 258): widok wyników i widok czasów. */
  tabs: ['WYNIKI', 'CZASY'],
  solo: 'CZASY SOLO',
  coop: 'CZASY CO-OP',
  empty: 'pokonaj bossa, żeby wpisać czas',
  /** Pod paskiem bossa w trakcie walki. */
  timer: (time: string, record: string | null, holder: string | null): string =>
    record === null ? `CZAS ${time}` : `CZAS ${time}  ·  REKORD ${record}${holder ? ` ${holder}` : ''}`,
  defeated: (boss: string, time: string, verdict: 'record' | 'personal' | 'none'): string => {
    const tail = verdict === 'record' ? ' — NOWY REKORD!' : verdict === 'personal' ? ' — TWÓJ NAJLEPSZY CZAS!' : '';
    return `${boss}: ${time}${tail}`;
  },
} as const;
