import { describe, expect, it } from 'vitest';
import { EliteAffix, EnemyType } from '@/core/combatTypes';
import { ItemId } from '@/core/lootTypes';
import { StatusId } from '@/core/statusIconTypes';
import { ENEMY_DEFINITIONS } from '@/config/combatConfig';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { AFFIX_STATUS, ITEM_STATUS, STATUS_CATEGORIES, STATUS_ICONS, STATUS_ICON_VISUAL } from '@/config/statusIconConfig';
import { applyElite } from '@/systems/Elites';
import { enemyStatusRow, heroEffectStatuses, iconRowOffsets, itemStatuses } from '@/systems/StatusIcons';

const CALM = { poisoned: false, burning: false, slowed: false, paralyzed: false, rooted: false, slipping: false, shielded: false };

describe('łańcuch umiejętność → status → kategoria', () => {
  it('każda cecha elity i każdy przedmiot mają status', () => {
    for (const affix of Object.values(EliteAffix)) expect(STATUS_ICONS[AFFIX_STATUS[affix]]).toBeDefined();
    for (const id of Object.values(ItemId)) expect(STATUS_ICONS[ITEM_STATUS[id]]).toBeDefined();
  });

  it('każdy status ma kategorię i znak 9×9, a znaki się nie powtarzają', () => {
    const drawn = new Set<string>();
    for (const id of Object.values(StatusId)) {
      const { category, glyph } = STATUS_ICONS[id];
      expect(STATUS_CATEGORIES[category]).toBeDefined();
      expect(glyph, id).toHaveLength(STATUS_ICON_VISUAL.glyph);
      for (const row of glyph) expect(row, `${id}: ${row}`).toMatch(new RegExp(`^[#+.]{${STATUS_ICON_VISUAL.glyph}}$`));
      drawn.add(glyph.join('|'));
    }
    expect(drawn.size).toBe(Object.values(StatusId).length);
  });
});

describe('ikony nad elitą', () => {
  it('najpierw cechy w kolejności napisu, potem sposób walki', () => {
    const affixes = [EliteAffix.Shielded, EliteAffix.Vampiric, EliteAffix.Swift];
    const elite = applyElite(ENEMY_DEFINITIONS[EnemyType.Rusher], affixes, ELITE_CONFIG);
    expect(enemyStatusRow(elite)).toEqual({
      traits: [StatusId.Shield, StatusId.Drain, StatusId.Haste],
      innate: [StatusId.Melee],
    });
  });

  it('strzelec ma ikonę strzału; cecha nie powtarza się w reszcie', () => {
    const elite = applyElite(ENEMY_DEFINITIONS[EnemyType.Kiter], [EliteAffix.Fiery], ELITE_CONFIG);
    const row = enemyStatusRow(elite);
    expect(row.traits).toEqual([StatusId.Fire]);
    expect(row.innate).toContain(StatusId.Ranged);
    expect(row.innate).not.toContain(StatusId.Fire);
  });
});

describe('ikony nad bohaterem', () => {
  it('po jednej na status, w kolejności zdobycia', () => {
    expect(itemStatuses([ItemId.Boots, ItemId.FireFist, ItemId.Boots, ItemId.StorkFeather])).toEqual([StatusId.Haste, StatusId.Fire]);
    expect(itemStatuses([])).toEqual([]);
  });

  it('nad postacią zostają tylko przedmioty od +3', () => {
    const items = [ItemId.Boots, ItemId.Heart, ItemId.Boots, ItemId.FireFist, ItemId.Boots, ItemId.Heart, ItemId.StorkFeather];
    expect(itemStatuses(items, STATUS_ICON_VISUAL.hero.itemMinLevel)).toEqual([StatusId.Haste]);
  });

  it('pokazuje to, co właśnie działa na bohatera', () => {
    expect(heroEffectStatuses(CALM)).toEqual([]);
    expect(heroEffectStatuses({ ...CALM, poisoned: true, rooted: true, shielded: true })).toEqual([StatusId.Root, StatusId.Poison, StatusId.Shield]);
  });

  it('rząd jest wyśrodkowany, a grupy rozsunięte', () => {
    expect(iconRowOffsets(1, 13, 1)).toEqual([0]);
    expect(iconRowOffsets(2, 13, 1)).toEqual([-7, 7]);
    expect(iconRowOffsets(3, 13, 1, 2, 4)).toEqual([-16, -2, 16]);
    expect(iconRowOffsets(0, 13, 1)).toEqual([]);
  });
});
