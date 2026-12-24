import { describe, expect, it } from 'vitest';
import { ITEM_EVOLUTION } from '@/config/itemEvolutionConfig';
import { ItemId, ItemKind } from '@/core/lootTypes';
import { itemIconTier } from '@/systems/ItemIconTier';

describe('forma ikony przedmiotu (krok 220)', () => {
  it('rośnie z liczbą kopii: 1 → tier 1, 2 → tier 2, 3 i więcej → przemiana (tier 3)', () => {
    expect([1, 2, 3, 4, 5].map((copies) => itemIconTier(ItemId.Blade, ItemKind.Stat, copies, ITEM_EVOLUTION))).toEqual([1, 2, 3, 3, 3]);
  });

  it('0 kopii (przedmiot jeszcze niezdobyty) ma formę bazową', () => {
    expect(itemIconTier(ItemId.Heart, ItemKind.Stat, 0, ITEM_EVOLUTION)).toBe(1);
  });

  it('relikwia jest pojedyncza — zawsze tier 1', () => {
    for (const copies of [1, 2, 3, 5]) expect(itemIconTier(ItemId.SlimeCrown, ItemKind.Relic, copies, ITEM_EVOLUTION)).toBe(1);
  });

  it('przedmiot bez przemiany nie dochodzi do tieru 3', () => {
    const noEvolution = { ...ITEM_EVOLUTION, items: {} };
    expect([1, 2, 3, 6].map((copies) => itemIconTier(ItemId.Boots, ItemKind.Stat, copies, noEvolution))).toEqual([1, 2, 2, 2]);
  });
});
