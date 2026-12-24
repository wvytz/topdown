import { PressBuffer } from '@/systems/PressBuffer';

/**
 * Niezależny od Phasera zapis wciśniętych klawiszy (krok 209): nasłuch na `window` w fazie przechwytywania.
 * Phaser kolejkuje zdarzenia klawiatury i przetwarza je w klatce tylko wtedy, gdy scena przyjmuje wejście — zgubiony
 * `keyup` zostawiał klawisz „wciśniętym”, a przeciwny kierunek kasował ruch. `InputController` porównuje oba stany
 * i puszcza klawisze, które przeglądarka już puściła. Zdarzeń nie blokujemy ani nie zmieniamy.
 */
/** Wciśnięcie starsze niż tyle ms nie odpala akcji (np. wciśnięte podczas pauzy). */
const INPUT_PRESS_MAX_AGE_MS = 150;

function isTextTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
}

class RawKeys {
  private readonly codes = new Set<number>();
  private readonly presses = new PressBuffer();
  private installed = false;

  install(): void {
    if (this.installed || typeof window === 'undefined') return;
    this.installed = true;
    const options: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener(
      'keydown',
      (e) => {
        this.codes.add(e.keyCode);
        // Pole tekstowe (np. „Napisz do autora”) nie wywołuje akcji gry.
        if (!e.repeat && !isTextTarget(e.target)) this.presses.press(e.keyCode, e.timeStamp);
      },
      options,
    );
    window.addEventListener('keyup', (e) => this.codes.delete(e.keyCode), options);
    // Okno bez fokusu nie dośle `keyup` — jak w Phaserze, czyścimy wszystko.
    window.addEventListener('blur', () => {
      this.codes.clear();
      this.presses.clear();
    }, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.codes.clear();
    });
  }

  /** Świeże wciśnięcie (nawet gdy klawisz już puszczony w tej samej klatce) — zużywa je. Patrz `PressBuffer`. */
  consumePress(keyCode: number): boolean {
    return this.presses.consume(keyCode, performance.now(), INPUT_PRESS_MAX_AGE_MS);
  }

  get down(): ReadonlySet<number> {
    return this.codes;
  }
}

export const rawKeys = new RawKeys();
