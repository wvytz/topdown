/** Jeden klawisz osi ruchu: czy jest wciśnięty i od kiedy (znacznik czasu zdarzenia keydown). */
export interface HeldKey {
  readonly down: boolean;
  /** Moment ostatniego wciśnięcia (ms) — większy = świeższy. */
  readonly since: number;
}

/**
 * Jedna oś ruchu z kilku klawiszy na stronę (WASD i strzałki naraz). Krok 209: gdy wciśnięte są przeciwne strony,
 * wygrywa ta wciśnięta później („ostatni klawisz”), a nie zero.
 *
 * Wcześniej lewo+prawo dawało 0, więc przy szybkim przerzucaniu się z A na D (puszczenie dochodzi po wciśnięciu)
 * postać na ułamek sekundy stawała, a dash w tym momencie szedł w stronę myszy zamiast w stronę ruchu.
 * Remis (ten sam znacznik) zostaje zerem.
 */
export function resolveAxis(negative: readonly HeldKey[], positive: readonly HeldKey[]): -1 | 0 | 1 {
  const newest = (keys: readonly HeldKey[]): number => keys.reduce((best, key) => (key.down && key.since > best ? key.since : best), -Infinity);
  const neg = newest(negative);
  const pos = newest(positive);
  if (neg === pos) return 0;
  return pos > neg ? 1 : -1;
}

/**
 * Zawieszone klawisze (krok 209): Phaser uważa je za wciśnięte, a przeglądarka już je puściła (zgubiony `keyup`,
 * np. zdarzenie przyszło, gdy scena nie przyjmowała wejścia). Zwraca kody klawiszy do puszczenia.
 * Odwrotny przypadek (przeglądarka ma wciśnięty, Phaser nie) zostawiamy — to np. zdarzenie `defaultPrevented`.
 */
export function staleKeyCodes(phaserDown: readonly number[], browserDown: ReadonlySet<number>): number[] {
  return phaserDown.filter((code) => !browserDown.has(code));
}
