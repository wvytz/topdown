/**
 * Opóźniony start dasha (krok 210): Spacja czeka `settleMs`, żeby drugi klawisz kierunku mógł dojść przed wyborem
 * kierunku dasha. Skos (oba klawisze już wciśnięte) startuje od razu. Czysta logika — `InputController` podaje czas i ruch.
 */
export class DashSettle {
  private pressedAt: number | null = null;

  constructor(private readonly settleMs: number) {}

  /**
   * Wołać co klatkę. `pressed` — świeże wciśnięcie Spacji w tej klatce, `diagonal` — oba klawisze skosu już wciśnięte.
   * Zwraca true w klatce, w której dash ma ruszyć (wtedy ruch w tej klatce to ostateczny kierunek).
   */
  update(now: number, pressed: boolean, diagonal: boolean): boolean {
    if (this.settleMs <= 0) return pressed;
    if (pressed) {
      if (diagonal) {
        this.pressedAt = null;
        return true;
      }
      this.pressedAt = now;
      return false;
    }
    if (this.pressedAt !== null && now - this.pressedAt >= this.settleMs) {
      this.pressedAt = null;
      return true;
    }
    return false;
  }

  /** Czy dash czeka na rozstrzygnięcie kierunku. */
  get waiting(): boolean {
    return this.pressedAt !== null;
  }

  reset(): void {
    this.pressedAt = null;
  }
}

/** Opóźnienie z adresu (`?settle=40`); brak lub błędna wartość — domyślne z configu. */
export function settleFromSearch(search: string, fallback: number): number {
  const raw = new URLSearchParams(search).get('settle');
  if (raw === null || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 200 ? Math.round(value) : fallback;
}
