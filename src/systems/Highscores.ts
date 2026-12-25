/** Tablica wyników — czysta logika rankingu (zapis/odczyt jest osobno, w persistence/). */

export interface ScoreEntry {
  /** Wynik = złoto w chwili śmierci. */
  readonly score: number;
  readonly floor: number;
  /** Znacznik czasu (ms) — tylko informacyjnie, ranking go nie używa. */
  readonly timestamp: number;
  /** Imię gracza; brak = wpis anonimowy (także wszystkie wpisy sprzed imion). */
  readonly name?: string;
  /**
   * Bohater runu (`HeroId`, krok 89). Brak = wpis sprzed oznaczeń; nieznana wartość (np. bohater z nowszej wersji gry)
   * zostaje w danych, ale ekran śmierci jej nie oznacza.
   */
  readonly hero?: string;
  /** Co-op (etap C7): bohater P2 na tablicy co-op; brak w grze solo. */
  readonly partner?: string;
  /** Czas runu w ms (krok 247), tylko informacyjnie — nie wpływa na miejsce; brak we wpisach sprzed pomiaru. */
  readonly time?: number;
}

export interface RankedEntry {
  readonly rank: number;
  readonly entry: ScoreEntry;
  readonly isCurrent: boolean;
}

/** Skrócony widok na ekran śmierci: podium + (opcjonalnie) bieżący run pod nim. */
export interface ScoreboardView {
  readonly top: readonly RankedEntry[];
  /** Bieżący run, jeśli nie zmieścił się w `top`; null, gdy jest na podium. */
  readonly current: RankedEntry | null;
}

/** Porządek tablicy: ujemny = `a` jest lepszy. */
export type ScoreComparator = (a: ScoreEntry, b: ScoreEntry) => number;

/** Wspinaczka: najpierw wynik, przy remisie wyższe piętro. */
export function compareScores(a: ScoreEntry, b: ScoreEntry): number {
  return b.score - a.score || b.floor - a.floor;
}

/** Areny bossów (krok 91a; `floor` = osiągnięta arena): najpierw dalsza arena, przy remisie więcej złota. */
export function compareArenaScores(a: ScoreEntry, b: ScoreEntry): number {
  return b.floor - a.floor || b.score - a.score;
}

/**
 * Wstawia wynik do posortowanej listy. Przy pełnym remisie nowy wpis ląduje za starszymi
 * (wcześniejszy rekord zachowuje miejsce). Zwraca miejsce (od 1) — także gdy wpis wypada
 * poza `maxEntries` i nie zostaje zapisany.
 */
export function insertScore(
  entries: readonly ScoreEntry[],
  entry: ScoreEntry,
  maxEntries: number,
  compare: ScoreComparator = compareScores,
): { entries: ScoreEntry[]; rank: number } {
  const sorted = [...entries].sort(compare);
  const index = sorted.findIndex((existing) => compare(entry, existing) < 0);
  const position = index === -1 ? sorted.length : index;
  sorted.splice(position, 0, entry);
  return { entries: sorted.slice(0, Math.max(0, maxEntries)), rank: position + 1 };
}

/** Buduje widok: `topCount` najlepszych + bieżący run, jeśli jest niżej. */
export function buildScoreboard(
  entries: readonly ScoreEntry[],
  current: { entry: ScoreEntry; rank: number },
  topCount: number,
  compare: ScoreComparator = compareScores,
): ScoreboardView {
  const sorted = [...entries].sort(compare);
  const top: RankedEntry[] = sorted.slice(0, topCount).map((entry, i) => ({
    rank: i + 1,
    entry,
    isCurrent: i + 1 === current.rank,
  }));
  const onPodium = current.rank <= topCount;
  return {
    top,
    current: onPodium ? null : { rank: current.rank, entry: current.entry, isCurrent: true },
  };
}

/** Ten sam wpis (bez bohatera: stary worker go nie zwraca, a wpis i tak jest ten sam). */
export function isSameEntry(a: ScoreEntry, b: ScoreEntry): boolean {
  return a.score === b.score && a.floor === b.floor && a.timestamp === b.timestamp && a.name === b.name;
}

/** Dozwolony znak imienia: litery (także polskie), cyfry, spacja, „_” i „-”. */
export function isNameChar(char: string): boolean {
  return /^[\p{L}\p{N} _-]$/u.test(char);
}

/** Czyści imię gracza: tylko dozwolone znaki, pojedyncze spacje, bez spacji na brzegach, max `maxLength`. */
export function sanitizePlayerName(raw: string, maxLength: number): string {
  const kept = [...raw].filter(isNameChar).join('');
  return [...kept.replace(/\s+/g, ' ').trim()].slice(0, maxLength).join('').trim();
}
