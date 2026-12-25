import { describe, expect, it } from 'vitest';
import { GrowingPixels } from '@/systems/growingPixels';

/** Model warstwy: pasek pikseli, kolor zależy od grubości (do 3) i od tego, czy sąsiedzi są pokryci. */
function makeStrip() {
  const start = [2, 0.5, 4, 1, 3, 0, 5, 2.5];
  const finalAt = start.map((s, i) => Math.max(s + 3, start[i - 1] ?? 0, start[i + 1] ?? 0));
  return { start, finalAt };
}

function fullPaint(start: number[], level: number): string[] {
  const covered = start.map((s) => s < level);
  return start.map((s, i) => {
    if (!covered[i]) return '';
    const edge = !(covered[i - 1] ?? false) || !(covered[i + 1] ?? false);
    const thick = Math.min(3, level - s);
    return thick >= 3 ? 'deep' : `${edge ? 'edge' : 'in'}-${thick}`;
  });
}

describe('GrowingPixels', () => {
  it('po każdym kroku warstwa wygląda tak jak przemalowana w całości', () => {
    const { start, finalAt } = makeStrip();
    const pixels = new GrowingPixels(start, finalAt);
    const picture: string[] = start.map(() => '');
    const covered = start.map(() => false);
    let level = 0;
    const paint = (i: number): void => {
      const edge = !(covered[i - 1] ?? false) || !(covered[i + 1] ?? false);
      const thick = Math.min(3, level - start[i]!);
      picture[i] = thick >= 3 ? 'deep' : `${edge ? 'edge' : 'in'}-${thick}`;
    };
    const reset = (): void => {
      picture.fill('');
      covered.fill(false);
    };
    for (const next of [0.6, 1.6, 2.6, 3.6, 3.7, 6, 9, 12, 2, 4, 20]) {
      level = next;
      pixels.advance(level, reset, (i) => (covered[i] = true), paint);
      expect(picture).toEqual(fullPaint(start, level));
    }
  });

  it('nie maluje ponownie pikseli, które już się nie zmienią', () => {
    const { start, finalAt } = makeStrip();
    const pixels = new GrowingPixels(start, finalAt);
    const noop = (): void => {};
    pixels.advance(20, noop, noop, noop);
    let painted = 0;
    pixels.advance(21, noop, noop, () => painted++);
    expect(painted).toBe(0);
  });
});
