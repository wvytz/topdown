import { describe, expect, it } from 'vitest';
import { samePaint } from '@/systems/paintOps';
import type { PaintOp } from '@/systems/paintOps';

const op = (over: Partial<PaintOp<string>> = {}): PaintOp<string> => ({ image: 'guzik', source: null, x: 10, y: 20, width: 30, height: 30, alpha: 1, ...over });

describe('samePaint', () => {
  it('identyczne listy — nic do przerysowania', () => {
    expect(samePaint([op(), op({ source: { x: 0, y: 0, width: 16, height: 16 } })], [op(), op({ source: { x: 0, y: 0, width: 16, height: 16 } })])).toBe(true);
  });

  it('zmiana miejsca, obrazu, przezroczystości, wycinka albo liczby stempli wymaga przerysowania', () => {
    const base = [op()];
    for (const next of [[op({ x: 11 })], [op({ image: 'wciśnięty' })], [op({ alpha: 0.5 })], [op({ source: { x: 16, y: 0, width: 16, height: 16 } })], [op(), op()], []]) {
      expect(samePaint(base, next)).toBe(false);
    }
  });
});
