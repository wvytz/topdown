import { describe, expect, it } from 'vitest';
import { resolveAxis, staleKeyCodes } from '@/systems/axisInput';

const up = (since: number) => ({ down: true, since });
const none = { down: false, since: 500 };

describe('resolveAxis', () => {
  it('bez klawiszy i z jednym klawiszem', () => {
    expect(resolveAxis([none, none], [none, none])).toBe(0);
    expect(resolveAxis([up(10), none], [none, none])).toBe(-1);
    expect(resolveAxis([none, none], [none, up(10)])).toBe(1);
  });

  it('przeciwne strony: wygrywa świeższy klawisz (nie zero)', () => {
    expect(resolveAxis([up(100)], [up(200)])).toBe(1);
    expect(resolveAxis([up(300)], [up(200)])).toBe(-1);
  });

  it('puszczenie świeższego oddaje oś starszemu', () => {
    expect(resolveAxis([up(100)], [{ down: false, since: 200 }])).toBe(-1);
  });

  it('WASD i strzałki naraz: liczy się najświeższy klawisz każdej strony', () => {
    expect(resolveAxis([up(100), up(400)], [up(300), none])).toBe(-1);
    expect(resolveAxis([up(100), none], [up(300), up(50)])).toBe(1);
  });

  it('dokładny remis zostaje zerem; znacznik 0 też się liczy jako wciśnięty', () => {
    expect(resolveAxis([up(100)], [up(100)])).toBe(0);
    expect(resolveAxis([up(0)], [none])).toBe(-1);
  });
});

describe('staleKeyCodes', () => {
  it('zwraca klawisze wciśnięte w Phaserze, a puszczone w przeglądarce', () => {
    expect(staleKeyCodes([65, 68, 32], new Set([68]))).toEqual([65, 32]);
    expect(staleKeyCodes([], new Set([65]))).toEqual([]);
    expect(staleKeyCodes([65], new Set([65]))).toEqual([]);
  });
});
