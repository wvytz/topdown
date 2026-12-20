/**
 * Niezależny od Phasera zapis wciśniętych klawiszy (krok 209): nasłuch na `window` w fazie przechwytywania.
 * Phaser kolejkuje zdarzenia klawiatury i przetwarza je w klatce tylko wtedy, gdy scena przyjmuje wejście — zgubiony
 * `keyup` zostawiał klawisz „wciśniętym”, a przeciwny kierunek kasował ruch. `InputController` porównuje oba stany
 * i puszcza klawisze, które przeglądarka już puściła. Zdarzeń nie blokujemy ani nie zmieniamy.
 */
class RawKeys {
  private readonly codes = new Set<number>();
  private installed = false;

  install(): void {
    if (this.installed || typeof window === 'undefined') return;
    this.installed = true;
    const options: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('keydown', (e) => this.codes.add(e.keyCode), options);
    window.addEventListener('keyup', (e) => this.codes.delete(e.keyCode), options);
    // Okno bez fokusu nie dośle `keyup` — jak w Phaserze, czyścimy wszystko.
    window.addEventListener('blur', () => this.codes.clear(), options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.codes.clear();
    });
  }

  get down(): ReadonlySet<number> {
    return this.codes;
  }
}

export const rawKeys = new RawKeys();
