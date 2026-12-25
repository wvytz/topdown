import { describe, expect, it } from 'vitest';
import { placeLayer } from '@/systems/layerPlacement';
import { samePaint, type PaintOp } from '@/systems/paintOps';

const op = (x: number, y: number, side: number): PaintOp<string> => ({ image: 'a', source: null, x, y, width: side, height: side, alpha: 1 });

describe('placeLayer', () => {
  it('obejmuje wszystkie stemple i przesuwa je do rogu', () => {
    const layer = placeLayer([op(100, 200, 60), op(110, 215, 30)]);
    expect(layer).toMatchObject({ x: 100, y: 200, width: 60, height: 60 });
    expect(layer.ops.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [10, 15],
    ]);
  });

  it('sam ruch elementu nie zmienia rysunku', () => {
    const before = placeLayer([op(100, 200, 60)]);
    const after = placeLayer([op(137, 181, 60)]);
    expect(samePaint(before.ops, after.ops)).toBe(true);
    expect([after.x, after.y]).toEqual([137, 181]);
  });

  it('brak stempli daje pustą warstwę', () => {
    expect(placeLayer([])).toMatchObject({ width: 0, height: 0 });
  });
});
