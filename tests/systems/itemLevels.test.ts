import { describe, expect, it } from 'vitest';
import { HeroId } from '@/core/heroTypes';
import { ItemId, ItemKind, PickupKind } from '@/core/lootTypes';
import type { LootDrop } from '@/core/lootTypes';
import { createRng } from '@/core/random';
import { HERO_DEFINITIONS } from '@/config/heroConfig';
import { ITEM_EVOLUTION } from '@/config/itemEvolutionConfig';
import { ITEM_DEFINITIONS, ITEM_EFFECTS, ITEM_POOL, STAT_LIMITS } from '@/config/lootConfig';
import { atLevel, canTakeItem, itemLevel, replacementDrop, slotRow, takeableByAny, takeableItems, usedSlots } from '@/systems/ItemLevels';
import { usefulItemPool } from '@/systems/ItemUsefulness';

const many = (id: ItemId, n: number): ItemId[] => Array.from({ length: n }, () => id);
const FIVE = [ItemId.Blade, ItemId.Heart, ItemId.Boots, ItemId.Gloves, ItemId.Hourglass];
const take = (items: ItemId[], id: ItemId) => canTakeItem(items, id, ITEM_DEFINITIONS, ITEM_EVOLUTION);

describe('poziomy przedmiotów (krok 236)', () => {
  it('reguły: +5 to najwyższy poziom, 5 miejsc, przemiana na +3', () => {
    expect(ITEM_EVOLUTION).toMatchObject({ copies: 3, maxLevel: 5, slots: 5 });
  });

  it('wartość z tablicy: poziom 0 daje 0, powyżej tablicy zostaje ostatnia', () => {
    expect(atLevel([3, 6, 9], 0)).toBe(0);
    expect(atLevel([3, 6, 9], 2)).toBe(6);
    expect(atLevel([3, 6, 9], 7)).toBe(9);
  });

  it('ulepszenie do +5, potem nic', () => {
    expect(take(many(ItemId.Blade, 4), ItemId.Blade)).toBe(true);
    expect(take(many(ItemId.Blade, 5), ItemId.Blade)).toBe(false);
    expect(itemLevel(many(ItemId.Blade, 4), ItemId.Blade)).toBe(4);
  });

  it('pięć miejsc: nowy przedmiot tylko, gdy jest miejsce; posiadane dalej rosną', () => {
    expect(usedSlots([...FIVE, ItemId.Blade], ITEM_DEFINITIONS)).toBe(5);
    expect(take(FIVE, ItemId.Shuriken)).toBe(false);
    expect(take(FIVE, ItemId.Blade)).toBe(true);
    expect(take(FIVE.slice(0, 4), ItemId.Shuriken)).toBe(true);
  });

  it('relikwie nie zajmują miejsca i są pojedyncze', () => {
    expect(take(FIVE, ItemId.WetMop)).toBe(true);
    expect(take([...FIVE, ItemId.WetMop], ItemId.WetMop)).toBe(false);
    expect(usedSlots([...FIVE.slice(0, 4), ItemId.WetMop, ItemId.BaronPipe], ITEM_DEFINITIONS)).toBe(4);
  });

  it('pula łupów: przy pełnych miejscach tylko ulepszenia; w co-opie wystarczy, że weźmie ktoś', () => {
    const pool = takeableItems(ITEM_POOL, FIVE, ITEM_DEFINITIONS, ITEM_EVOLUTION);
    expect(pool.map((i) => i.id).sort()).toEqual([...FIVE].sort());
    const both = takeableByAny(ITEM_POOL, [FIVE, []], ITEM_DEFINITIONS, ITEM_EVOLUTION);
    expect(both).toHaveLength(ITEM_POOL.length);
    expect(both.every((i) => i.kind !== ItemKind.Relic)).toBe(true);
  });

  it('pełny zestaw +5 — pula pusta (łup zamieni się w złoto)', () => {
    const full = FIVE.flatMap((id) => many(id, 5));
    const hero = HERO_DEFINITIONS[HeroId.Barbarian];
    expect(usefulItemPool(ITEM_POOL, hero, full, ITEM_DEFINITIONS, STAT_LIMITS, ITEM_EFFECTS)).toEqual([]);
  });

  it('łup, którego nikt nie może wziąć, zamienia się w ulepszenie albo złoto', () => {
    const input = (heroes: ItemId[][]) => ({ pool: ITEM_POOL, heroes, definitions: ITEM_DEFINITIONS, rules: ITEM_EVOLUTION, rng: createRng(3), gold: 10 });
    const drop: LootDrop = { kind: PickupKind.Item, itemId: ItemId.Shuriken };
    const gold: LootDrop = { kind: PickupKind.Gold, amount: 1 };
    expect(replacementDrop(gold, input([FIVE]))).toBe(gold);
    expect(replacementDrop(drop, input([FIVE, []]))).toBe(drop);
    const upgrade = replacementDrop(drop, input([FIVE]));
    expect(upgrade.kind === PickupKind.Item && FIVE.includes(upgrade.itemId)).toBe(true);
    expect(replacementDrop(drop, input([FIVE.flatMap((id) => many(id, 5))]))).toEqual({ kind: PickupKind.Gold, amount: 10 });
  });

  it('HUD: kolejność znalezienia (relikwia w środku), wolne miejsca na końcu', () => {
    const found = [{ id: 'a' }, { id: 'relikwia', relic: true }, { id: 'b' }];
    const row = slotRow<{ id: string; relic?: boolean }>(found, 5);
    expect(row.map((i) => i?.id ?? '-')).toEqual(['a', 'relikwia', 'b', '-', '-', '-']);
  });

  it('HUD: relikwie nie zajmują miejsc — przy pełnych miejscach nie ma pustych ramek', () => {
    const found = [{ relic: true }, ...Array.from({ length: 5 }, () => ({ relic: false }))];
    expect(slotRow(found, 5)).toEqual(found);
  });
});
