import type { GoldReward } from '@/systems/RoomEvents';

/**
 * Zabójcze próby (krok 195; zasady kategorii z kroku 194). Wspólne liczby wszystkich prób: szansa na piętro, kara,
 * mnożnik nagrody i barwa oznaczeń. Konkretna próba (ołtarz zgniatacza, Memory) ma własny plik z liczbami mechaniki.
 *
 * Zasady kategorii:
 *  1. oznaczenie — czerwona czaszka w świecie, czerwona ikonka na minimapie, czerwony napis;
 *  2. wybór, nie zasadzka — start tylko od [E] gracza, pusty pokój (najchętniej ślepa odnoga), można ominąć;
 *  3. najwyżej jedna próba na piętro, od piętra 2, nigdy w arenie bossa;
 *  4. kara — co najmniej 75% maks. HP (kto ma mniej, ginie), bez łaski i bez drugiej szansy w pokoju;
 *  5. nagroda — wyraźnie ponad zwykłe wydarzenia: 2 przedmioty i ok. 2–3× więcej złota.
 */

export interface DeadlyTrialConfig {
  readonly enabled: boolean;
  /** Szansa na próbę na piętrze (indeks = piętro − 1, dalej ostatnia). Piętro 1 — 0 (nauka). */
  readonly chanceByFloor: readonly number[];
  /** Waga losowania rodzaju próby; ołtarz zgniatacza ma dwa kierunki, więc razem waży tyle, co Memory. */
  readonly weights: { readonly crusherHorizontal: number; readonly crusherVertical: number; readonly memory: number };
  /** Kara za porażkę: ułamek maks. HP (nie mniej niż minimum). Dolna granica kategorii: 0,75. */
  readonly penalty: { readonly damageFraction: number; readonly minDamage: number };
  /** Ile różnych przedmiotów daje próba. */
  readonly rewardItems: number;
  /** Złoto za przetrwanie: baza + przyrost na piętro (zwykła sakiewka: 30 + 8 — próba płaci ok. 2–3 razy więcej). */
  readonly reward: GoldReward;
}

export const DEADLY_TRIAL_CONFIG: DeadlyTrialConfig = {
  enabled: true,
  chanceByFloor: [0, 0.3, 0.3, 0.35, 0.35, 0.35, 0.35],
  weights: { crusherHorizontal: 1, crusherVertical: 1, memory: 2 },
  penalty: { damageFraction: 0.75, minDamage: 30 },
  rewardItems: 2,
  reward: { base: 70, perFloor: 15 },
};

/** Wspólne oznaczenie prób (czysto wizualne). */
export const DEADLY_TRIAL_VISUAL = {
  glow: 0xff3a3a,
  skull: 0xe8e2d0,
  skullEye: 0x1c1010,
  prompt: '#ff5a4a',
} as const;
