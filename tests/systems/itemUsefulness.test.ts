import { describe, expect, it } from 'vitest';
import { HeroId } from '@/core/heroTypes';
import { ItemId } from '@/core/lootTypes';
import { HERO_DEFINITIONS } from '@/config/heroConfig';
import { ITEM_DEFINITIONS, ITEM_EFFECTS, ITEM_POOL, STAT_LIMITS } from '@/config/lootConfig';
import { usefulItemPool } from '@/systems/ItemUsefulness';

const many = (id: ItemId, n: number): ItemId[] => Array.from({ length: n }, () => id);
const pool = (hero: HeroId, owned: ItemId[]) =>
  usefulItemPool(ITEM_POOL, HERO_DEFINITIONS[hero], owned, ITEM_DEFINITIONS, STAT_LIMITS, ITEM_EFFECTS).map((item) => item.id);

describe('usefulItemPool (krok 117)', () => {
  it('bez przedmiotów każdy przedmiot coś daje', () => {
    for (const hero of Object.values(HeroId)) expect(pool(hero, [])).toHaveLength(ITEM_POOL.length);
  });

  it('przedmioty na +5 znikają z puli', () => {
    const owned = [...many(ItemId.Hourglass, 5), ...many(ItemId.Gloves, 5)];
    const ids = pool(HeroId.Barbarian, owned);
    expect(ids).not.toContain(ItemId.Hourglass);
    expect(ids).not.toContain(ItemId.Gloves);
    expect(ids).toContain(ItemId.Blade);
    expect(ids).toContain(ItemId.Heart);
  });

  it('krok 235: Buty wypadają do +4, na +5 już nie', () => {
    expect(pool(HeroId.Barbarian, many(ItemId.Boots, 4))).toContain(ItemId.Boots);
    expect(pool(HeroId.Barbarian, many(ItemId.Boots, 5))).not.toContain(ItemId.Boots);
  });

  it('przemienione przedmioty wypadają dalej (+4, +5)', () => {
    const evolved = pool(HeroId.Barbarian, [...many(ItemId.Blade, 3), ...many(ItemId.Heart, 3), ...many(ItemId.ElectricArrow, 3)]);
    expect(evolved).toEqual(expect.arrayContaining([ItemId.Blade, ItemId.Heart, ItemId.ElectricArrow]));
  });

  it('przy pięciu zajętych miejscach w puli są tylko posiadane', () => {
    const owned = [ItemId.Blade, ItemId.Heart, ItemId.Boots, ItemId.Gloves, ItemId.VampireFang];
    expect(pool(HeroId.Barbarian, owned).sort()).toEqual([...owned].sort());
  });
});
