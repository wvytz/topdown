/**
 * Zegar pauzy (krok 70). `scene.pause()` zatrzymuje scenę, ale czas gry płynie dalej — po wznowieniu wszystkie
 * czasy odnowienia, zamachy bossów i komunikaty uznałyby, że minęły. Zegar „zamraża” czas przekazywany scenom
 * na czas pauzy i po wznowieniu ciągnie go dalej od tego samego punktu (czas pauzy wypada z osi czasu gry).
 * Czysta logika: `shift` dostaje surowy czas z pętli Phasera, zwraca czas gry.
 */
export class PauseClock {
  private offset = 0;
  private pausedAt: number | null = null;
  private lastRaw = 0;

  get isPaused(): boolean {
    return this.pausedAt !== null;
  }

  /** Czas gry dla surowego czasu klatki; w pauzie stoi w miejscu. Wołać w każdej klatce. */
  shift(raw: number): number {
    this.lastRaw = raw;
    return (this.pausedAt ?? raw) - this.offset;
  }

  /** Bieżący czas gry — początek wstawki, którą `skipSince` wytnie z osi czasu gry. */
  mark(): number {
    return (this.pausedAt ?? this.lastRaw) - this.offset;
  }

  /**
   * Wycina z osi czasu gry wszystko, co działo się od `mark` (krok 222: scena piętra śpi, gdy bohaterowie są pod wodą —
   * po wybudzeniu żaden czas odnowienia ani zamach nie powinien „wygasnąć”). Scena podwodna biegnie w tym czasie normalnie.
   * Znacznik to czas gry, nie surowy (krok 244): pauza w trakcie wstawki jest już w przesunięciu, więc liczona z surowego
   * czasu wypadała dwa razy — czas cofał się przed wejście i dash albo odnowienia bohatera „wisiały” w przyszłości.
   */
  skipSince(mark: number): void {
    this.offset += Math.max(0, this.mark() - mark);
  }

  /** Zamraża czas od ostatnio widzianej klatki. */
  begin(): void {
    if (this.pausedAt === null) this.pausedAt = this.lastRaw;
  }

  /** Wznawia: czas pauzy dodaje do przesunięcia, więc czas gry płynie od miejsca zatrzymania. */
  end(): void {
    if (this.pausedAt === null) return;
    this.offset += this.lastRaw - this.pausedAt;
    this.pausedAt = null;
  }
}

export interface AutoPauseContext {
  /** `location.search` strony. */
  readonly search: string;
  /** Tryb dev (Vite): auto-pauza domyślnie wyłączona, bo panel narzędzi zabiera fokus. */
  readonly dev: boolean;
  /** `navigator.webdriver` — bot (smoke) nie może się zatrzymać. */
  readonly webdriver: boolean;
}

/** Czy utrata fokusu ma pauzować grę. Parametr adresu ma pierwszeństwo przed domyślnym zachowaniem. */
export function autoPauseEnabled(ctx: AutoPauseContext, param: string): boolean {
  const value = new URLSearchParams(ctx.search).get(param);
  if (value === '1') return true;
  if (value === '0') return false;
  return !ctx.dev && !ctx.webdriver;
}
