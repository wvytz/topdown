import { describe, expect, it } from 'vitest';
import { extrudePlan } from '@/systems/tileExtrude';

/** Arkusz jako siatka napisów „x,y” — każdy piksel inny, więc widać, skąd pochodzi. */
function render(width: number, height: number, tile: number, edge: number): string[][] {
  const plan = extrudePlan(width, height, tile, edge);
  const out = Array.from({ length: plan.height }, () => Array<string>(plan.width).fill(''));
  for (const c of plan.copies) {
    for (let y = 0; y < c.dh; y++) {
      for (let x = 0; x < c.dw; x++) {
        const sx = c.sx + Math.floor((x * c.sw) / c.dw);
        const sy = c.sy + Math.floor((y * c.sh) / c.dh);
        out[c.dy + y]![c.dx + x] = `${sx},${sy}`;
      }
    }
  }
  return out;
}

describe('extrudePlan — obwódka kafli przeciw liniom na szwach', () => {
  it('układ pasuje do margin = 1 i spacing = 2, liczba kolumn bez zmian', () => {
    const plan = extrudePlan(512, 320, 32, 1);
    expect([plan.width, plan.height]).toEqual([16 * 34, 10 * 34]);
    expect((plan.width - 2 + 2) / (32 + 2)).toBe(16);
  });

  it('środek kafla zostaje, obwódka powtarza skrajne piksele tego samego kafla', () => {
    const out = render(4, 2, 2, 1);
    expect(out).toEqual([
      ['0,0', '0,0', '1,0', '1,0', '2,0', '2,0', '3,0', '3,0'],
      ['0,0', '0,0', '1,0', '1,0', '2,0', '2,0', '3,0', '3,0'],
      ['0,1', '0,1', '1,1', '1,1', '2,1', '2,1', '3,1', '3,1'],
      ['0,1', '0,1', '1,1', '1,1', '2,1', '2,1', '3,1', '3,1'],
    ]);
  });
});
