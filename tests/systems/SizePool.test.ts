import { describe, expect, it } from 'vitest';
import { SizePool } from '@/systems/SizePool';

function pool(limit: number) {
  const made: string[] = [];
  const gone: string[] = [];
  const p = new SizePool<string>(
    (w, h) => {
      made.push(`${w}x${h}`);
      return `${w}x${h}`;
    },
    (item) => gone.push(item),
    limit,
  );
  return { p, made, gone };
}

describe('SizePool', () => {
  it('ten sam rozmiar dostaje ten sam obiekt bez ponownego tworzenia', () => {
    const { p, made } = pool(2);
    for (let i = 0; i < 3; i++) {
      p.get(648, 388);
      p.get(664, 404);
    }
    expect(made).toEqual(['648x388', '664x404']);
  });

  it('po przekroczeniu limitu wylatuje najdawniej używany', () => {
    const { p, gone } = pool(2);
    p.get(1, 1);
    p.get(2, 2);
    p.get(1, 1);
    p.get(3, 3);
    expect(gone).toEqual(['2x2']);
  });
});
