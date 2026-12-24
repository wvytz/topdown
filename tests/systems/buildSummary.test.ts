import { describe, expect, it } from 'vitest';
import { ItemId } from '@/core/lootTypes';
import { ITEM_DEFINITIONS, ITEM_EFFECTS } from '@/config/lootConfig';
import { summarizeBuild } from '@/systems/BuildSummary';

const summary = (items: ItemId[]) => summarizeBuild(items, ITEM_DEFINITIONS, ITEM_EFFECTS.evolution);

describe('summarizeBuild (krok 162)', () => {
  it('pusto bez przedmiotów', () => {
    expect(summary([])).toEqual([]);
  });

  it('pokazuje poziom „+N” w kolejności pierwszego zdobycia', () => {
    const rows = summary([ItemId.Heart, ItemId.Blade, ItemId.Heart]);
    expect(rows.map((r) => r.id)).toEqual([ItemId.Heart, ItemId.Blade]);
    expect(rows[0]!.title).toBe('Serce +2');
    expect(rows[1]!.title).toBe('Ostrze +1');
  });

  it('przed przemianą mówi, na którym poziomie i w co się zmieni', () => {
    const [row] = summary([ItemId.Blade]);
    expect(row!.evolved).toBe(false);
    expect(row!.detail).toContain('na +3 przemiana');
    expect(row!.detail).toContain(ITEM_EFFECTS.evolution.items[ItemId.Blade]!.name);
  });

  it('po przemianie pokazuje nową mechanikę', () => {
    const [row] = summary([ItemId.Blade, ItemId.Blade, ItemId.Blade]);
    const evolution = ITEM_EFFECTS.evolution.items[ItemId.Blade]!;
    expect(row!.evolved).toBe(true);
    expect(row!.title).toContain(evolution.name);
    expect(row!.detail).toContain(evolution.effect);
  });

  it('po przemianie mówi, co da kolejny poziom; na +5 — że to maksimum', () => {
    const [gloves] = summary([ItemId.Gloves, ItemId.Gloves, ItemId.Gloves]);
    expect(gloves!.detail).toContain(`kolejny poziom: ${ITEM_EFFECTS.evolution.items[ItemId.Gloves]!.after}`);
    const [max] = summary(Array.from({ length: 5 }, () => ItemId.Gloves));
    expect(max!.title).toContain('+5');
    expect(max!.detail).toContain('maksymalny poziom');
  });
});
