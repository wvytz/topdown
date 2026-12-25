import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLOOR_MODIFIER_ICONS, FLOOR_MODIFIER_POOL } from '@/config/floorModifierConfig';

describe('karta modyfikatora piętra (krok 251)', () => {
  it('arkusz ikon ma po jednej ikonie 16×16 na modyfikator, w kolejności z configu', () => {
    const png = readFileSync(new URL(`../../public/${FLOOR_MODIFIER_ICONS.url}`, import.meta.url));
    expect(png.readUInt32BE(16)).toBe(FLOOR_MODIFIER_ICONS.cell * FLOOR_MODIFIER_ICONS.order.length);
    expect(png.readUInt32BE(20)).toBe(FLOOR_MODIFIER_ICONS.cell);
    for (const modifier of FLOOR_MODIFIER_POOL) expect(FLOOR_MODIFIER_ICONS.order).toContain(modifier.id);
  });

  it('linia na karcie jest krótka — karta nie może zasłaniać gry', () => {
    for (const modifier of FLOOR_MODIFIER_POOL) expect(modifier.short.length, modifier.id).toBeLessThanOrEqual(22);
  });
});
