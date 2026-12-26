/** Wybór pada w ustawieniach (krok 262): zapamiętany w przeglądarce, domyślnie rozpoznawany sam. */
import { browserLocalStorage } from '@/persistence/scopedStorage';
import { cyclePadChoice, parsePadChoice, type PadChoice } from '@/systems/padLayout';

export const PAD_CHOICE_STORAGE_KEY = 'tower-crawler.pad.v1';

class PadChoiceSetting {
  private choice: PadChoice | null = null;

  get current(): PadChoice {
    if (this.choice === null) {
      let stored: string | null = null;
      try {
        stored = browserLocalStorage()?.getItem(PAD_CHOICE_STORAGE_KEY) ?? null;
      } catch {
        // Zablokowany magazyn — rozpoznawanie samo.
      }
      this.choice = parsePadChoice(stored);
    }
    return this.choice;
  }

  cycle(step: 1 | -1 = 1): void {
    this.choice = cyclePadChoice(this.current, step);
    try {
      browserLocalStorage()?.setItem(PAD_CHOICE_STORAGE_KEY, this.choice);
    } catch {
      // Zablokowany magazyn — wybór zostaje do końca sesji.
    }
  }
}

export const padChoice = new PadChoiceSetting();
