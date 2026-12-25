/**
 * Które piksele rosnącej warstwy trzeba przemalować (krok 253): pełznący szlam przerysowywał całą arenę po każdym
 * pikselu wzrostu i gubił klatki na telefonie. Piksel pojawia się, gdy poziom przekroczy jego próg `start`,
 * a po przekroczeniu `finalAt` jego wygląd już się nie zmienia — przemalowujemy tylko te pomiędzy (czoło szlamu).
 */
export class GrowingPixels {
  /** Piksele w kolejności progów; `head` — pierwszy, który może się jeszcze zmienić. */
  private readonly order: Int32Array;
  private head = 0;
  private covered = 0;
  private level = -Infinity;

  constructor(
    private readonly start: ArrayLike<number>,
    private readonly finalAt: ArrayLike<number>,
  ) {
    this.order = Int32Array.from({ length: start.length }, (_, k) => k).sort((a, b) => start[a]! - start[b]!);
  }

  /**
   * Przejście na nowy poziom: najpierw `cover` dla wszystkich nowo pokrytych pikseli (kolory zależą od sąsiadów),
   * potem `paint` dla tych, których wygląd mógł się zmienić. Zwraca `true`, gdy poziom spadł — wtedy wołający
   * musi wcześniej wyczyścić warstwę, co robi `reset`.
   */
  advance(level: number, reset: () => void, cover: (k: number) => void, paint: (k: number) => void): void {
    const { order, start, finalAt } = this;
    if (level < this.level) {
      this.head = 0;
      this.covered = 0;
      this.level = -Infinity;
      reset();
    }
    while (this.covered < order.length && start[order[this.covered]!]! < level) cover(order[this.covered++]!);
    for (let j = this.head; j < this.covered; j++) {
      const k = order[j]!;
      if (finalAt[k]! >= this.level) paint(k);
    }
    while (this.head < this.covered && finalAt[order[this.head]!]! < level) this.head++;
    this.level = level;
  }
}
