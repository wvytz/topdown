import type { HeroDefinition } from '@/core/heroTypes';
import type { ItemDefinition, ItemEffectsConfig, ItemId, StatLimits } from '@/core/lootTypes';
import { takeableItems } from '@/systems/ItemLevels';
import { computeHeroLoadout } from '@/systems/PlayerLoadout';

/**
 * Krok 117 (ocena właściciela: część kopii Butów i Klepsydry nic nie dawała): przedmiot, który bohaterowi
 * już nic nie zmieni (statystyka na limicie), nie trafia na karty za bossa ani do kapliczki — w jego miejsce
 * losuje się coś, co działa. Gdy nic nie zostanie, wraca pula tego, co bohater może wziąć.
 *
 * Krok 235: najpierw odpadają przedmioty, których nie da się wziąć (najwyższy poziom, brak miejsca) — pula
 * może wtedy wyjść pusta (wywołujący daje złoto albo samą relikwię).
 */
export function usefulItemPool(
  pool: readonly ItemDefinition[],
  hero: HeroDefinition,
  owned: readonly ItemId[],
  definitions: Readonly<Record<ItemId, ItemDefinition>>,
  limits: StatLimits,
  effects: ItemEffectsConfig,
): readonly ItemDefinition[] {
  const takeable = takeableItems(pool, owned, definitions, effects.evolution);
  const loadout = (items: readonly ItemId[]): string =>
    JSON.stringify(computeHeroLoadout(hero, items, definitions, limits, effects));
  const now = loadout(owned);
  const useful = takeable.filter((item) => loadout([...owned, item.id]) !== now);
  return useful.length > 0 ? useful : takeable;
}
