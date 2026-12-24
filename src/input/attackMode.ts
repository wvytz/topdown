/**
 * Sposób atakowania na telefonie (krok 227): tryb arcade (atak leci sam, domyślny) albo ręczny przycisk ataku.
 * Od kroku 231 osobno dla każdej postaci: suwak AUTO pod pauzą w grze albo pozycja w pauzie → Sterowanie.
 */
import type { HeroId } from '@/core/heroTypes';
import { browserLocalStorage } from '@/persistence/scopedStorage';
import { parseManualHeroes, serializeManualHeroes, toggleManualHero } from '@/systems/attackModePrefs';

export const ATTACK_MODE_STORAGE_KEY = 'tower-crawler.touch-attack.v2';
/** Wspólny wybór z kroku 227 — czytany, dopóki nie ma nowego wpisu. */
const LEGACY_STORAGE_KEY = 'tower-crawler.touch-attack.v1';

class AttackModeSetting {
  private manual: ReadonlySet<HeroId> | null = null;

  private load(): ReadonlySet<HeroId> {
    if (this.manual === null) {
      let stored: string | null = null;
      let legacy: string | null = null;
      try {
        const storage = browserLocalStorage();
        stored = storage?.getItem(ATTACK_MODE_STORAGE_KEY) ?? null;
        legacy = storage?.getItem(LEGACY_STORAGE_KEY) ?? null;
      } catch {
        // Zablokowany magazyn — tryb domyślny.
      }
      this.manual = parseManualHeroes(stored, legacy);
    }
    return this.manual;
  }

  /** Czy tej postaci atak leci sam. */
  autoFor(hero: HeroId): boolean {
    return !this.load().has(hero);
  }

  toggle(hero: HeroId): void {
    this.manual = toggleManualHero(this.load(), hero);
    try {
      browserLocalStorage()?.setItem(ATTACK_MODE_STORAGE_KEY, serializeManualHeroes(this.manual));
    } catch {
      // Zablokowany magazyn — wybór zostaje do końca sesji.
    }
  }
}

export const attackMode = new AttackModeSetting();
