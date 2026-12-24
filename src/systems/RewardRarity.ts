import { ItemKind } from '@/core/lootTypes';
import type { RewardRarity } from '@/config/rewardScreenConfig';
import type { RewardCardKind } from '@/systems/ItemEvolution';

/**
 * Rzadkość karty nagrody (krok 216) — od niej zależy oprawa karty. Kolejność jak od kroku 170:
 * przemiana, relikwia, karta rozwoju, efekt broni, przedmiot bazowy.
 */
export function rewardRarity(cardKind: RewardCardKind, itemKind: ItemKind, development: boolean): RewardRarity {
  if (cardKind === 'evolution') return 'evolution';
  if (itemKind === ItemKind.Relic) return 'relic';
  if (development) return 'development';
  if (itemKind === ItemKind.Effect) return 'effect';
  return 'base';
}
