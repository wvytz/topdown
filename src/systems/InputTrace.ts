/** Wpis dziennika zdarzeń klawiatury w nakładce `?input=1` (krok 209). */
export interface KeyTraceEntry {
  readonly kind: 'down' | 'up' | 'blur';
  readonly code: string;
  /** Ms od pierwszego zdarzenia (do porównań „jak szybko po sobie”). */
  readonly at: number;
  /** Powtórzenie systemowe przytrzymanego klawisza (auto-repeat) — gra je pomija. */
  readonly repeat: boolean;
  /** Ile klawiszy było wciśniętych po tym zdarzeniu. */
  readonly heldAfter: number;
}

/**
 * Dziennik surowych zdarzeń klawiatury: co jest teraz wciśnięte, ostatnie zdarzenia i rekord jednoczesnych klawiszy.
 * Pozwala odróżnić błąd gry od ograniczeń sprzętu: gdy klawisz nie pojawia się tu wcale, przeglądarka go nie dostała
 * (klawiatura nie rozróżnia takiej kombinacji — tzw. ghosting). Czysta logika, bez DOM.
 */
export class InputTrace {
  private readonly heldCodes = new Set<string>();
  private readonly entries: KeyTraceEntry[] = [];
  private maxHeld = 0;
  private origin: number | null = null;

  constructor(private readonly capacity = 12) {}

  down(code: string, time: number, repeat = false): void {
    if (!repeat) this.heldCodes.add(code);
    this.maxHeld = Math.max(this.maxHeld, this.heldCodes.size);
    this.push('down', code, time, repeat);
  }

  up(code: string, time: number): void {
    this.heldCodes.delete(code);
    this.push('up', code, time, false);
  }

  /** Okno straciło fokus: przeglądarka nie dośle `keyup`, więc czyścimy wszystko (tak robi też gra). */
  blur(time: number): void {
    this.heldCodes.clear();
    this.push('blur', '—', time, false);
  }

  held(): readonly string[] {
    return [...this.heldCodes];
  }

  record(): number {
    return this.maxHeld;
  }

  log(): readonly KeyTraceEntry[] {
    return this.entries;
  }

  reset(): void {
    this.heldCodes.clear();
    this.entries.length = 0;
    this.maxHeld = 0;
    this.origin = null;
  }

  private push(kind: KeyTraceEntry['kind'], code: string, time: number, repeat: boolean): void {
    if (this.origin === null) this.origin = time;
    this.entries.push({ kind, code, at: Math.round(time - this.origin), repeat, heldAfter: this.heldCodes.size });
    if (this.entries.length > this.capacity) this.entries.shift();
  }
}
