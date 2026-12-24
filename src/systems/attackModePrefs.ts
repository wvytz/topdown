import { HeroId } from '@/core/heroTypes';

/**
 * Krok 231: atak automatyczny na telefonie włączany osobno dla każdej postaci. Zapamiętujemy tylko te,
 * którym gracz go wyłączył — nowa postać i świeża przeglądarka mają go włączonego (tryb arcade, krok 227).
 */
export function parseManualHeroes(stored: string | null, legacy: string | null): ReadonlySet<HeroId> {
  const all = Object.values(HeroId);
  if (stored !== null) {
    try {
      const list: unknown = JSON.parse(stored);
      if (Array.isArray(list)) return new Set(all.filter((hero) => list.includes(hero)));
    } catch {
      // Zepsuty wpis — jak brak wyboru.
    }
    return new Set();
  }
  // Dawny wspólny wybór (krok 227): „ręczny” dotyczył wszystkich postaci.
  return new Set(legacy === 'manual' ? all : []);
}

export function serializeManualHeroes(manual: ReadonlySet<HeroId>): string {
  return JSON.stringify([...manual]);
}

export function toggleManualHero(manual: ReadonlySet<HeroId>, hero: HeroId): ReadonlySet<HeroId> {
  const next = new Set(manual);
  if (!next.delete(hero)) next.add(hero);
  return next;
}
