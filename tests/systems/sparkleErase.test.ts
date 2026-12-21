import { describe, expect, it } from 'vitest';
import { findSparkleCells } from '@/systems/SparkleErase';

const SPARK = [232, 250, 255] as const;
const BODY = [200, 120, 60] as const;
const CENTRE = [250, 245, 230] as const;

/** Ikona 20×20 z iskrą w prawym górnym rogu (krzyżyk o środku w (18, 1)) i ciałem pośrodku. */
function icon(): (x: number, y: number) => readonly [number, number, number, number] | null {
  const cells = new Map<string, readonly [number, number, number, number]>();
  for (let y = 4; y < 16; y++) for (let x = 4; x < 16; x++) cells.set(`${x},${y}`, [...BODY, 255]);
  for (const [x, y] of [[18, 0], [17, 1], [19, 1], [18, 2]] as const) cells.set(`${x},${y}`, [...SPARK, 255]);
  cells.set('18,1', [...CENTRE, 255]);
  return (x, y) => cells.get(`${x},${y}`) ?? null;
}

describe('findSparkleCells', () => {
  const search = { width: 20, height: 20, color: SPARK, cornerSize: 4 } as const;

  it('znajduje ramiona iskry i jej środek', () => {
    const cells = findSparkleCells(search, icon()).sort((a, b) => a - b);
    expect(cells).toEqual([0 * 20 + 18, 1 * 20 + 17, 1 * 20 + 18, 1 * 20 + 19, 2 * 20 + 18]);
  });

  it('nie rusza ciała ikony ani pikseli o innej barwie', () => {
    const cells = findSparkleCells(search, icon());
    expect(cells).not.toContain(8 * 20 + 8);
  });

  it('pomija piksele w barwie iskry, które leżą poza narożnikami', () => {
    const base = icon();
    const withSpark = (x: number, y: number) => (x === 10 && y === 10 ? ([...SPARK, 255] as const) : base(x, y));
    expect(findSparkleCells(search, withSpark)).not.toContain(10 * 20 + 10);
  });

  it('bez iskier nic nie zwraca', () => {
    expect(findSparkleCells(search, () => null)).toEqual([]);
  });
});
