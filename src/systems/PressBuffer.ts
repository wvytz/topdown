/**
 * Świeże wciśnięcia klawiszy do „zjedzenia” przez grę (krok 210). Phaser kasuje `justDown`, gdy `keydown` i `keyup`
 * wpadną w tę samą klatkę — szybkie stuknięcie krótsze niż klatka (przy 24–30 FPS to 33–42 ms) znikało, a dash się nie
 * wykonywał. Tu wciśnięcie czeka na odczyt do `maxAgeMs`, potem wygasa (wciśnięcie podczas pauzy nie odpali dasha po wznowieniu).
 */
export class PressBuffer {
  private readonly pressedAt = new Map<number, number>();

  press(code: number, at: number): void {
    this.pressedAt.set(code, at);
  }

  /** Czy od ostatniego odczytu było świeże wciśnięcie klawisza; odczyt je zużywa. */
  consume(code: number, now: number, maxAgeMs: number): boolean {
    const at = this.pressedAt.get(code);
    if (at === undefined) return false;
    this.pressedAt.delete(code);
    return now - at <= maxAgeMs;
  }

  clear(): void {
    this.pressedAt.clear();
  }
}
