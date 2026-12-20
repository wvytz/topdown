import { describe, expect, it } from 'vitest';
import { ALTAR_AURA_CONFIG as C } from '@/config/altarAuraConfig';
import { altarAuraFrame } from '@/systems/AltarAura';

describe('Aura ołtarza: cykl spokój → ładowanie → wybuch', () => {
  it('spokój w środku cyklu, bez wybuchu', () => {
    const frame = altarAuraFrame(C.burstMs + 100, C);
    expect(frame.charge).toBe(0);
    expect(frame.burst).toBe(-1);
  });

  it('ładowanie rośnie 0 → 1 w ostatnich `chargeMs` cyklu', () => {
    const start = C.periodMs - C.chargeMs;
    expect(altarAuraFrame(start - 1, C).charge).toBe(0);
    expect(altarAuraFrame(start + C.chargeMs / 2, C).charge).toBeCloseTo(0.5, 5);
    expect(altarAuraFrame(C.periodMs - 1, C).charge).toBeGreaterThan(0.99);
  });

  it('wybuch zaczyna się z nowym cyklem i trwa `burstMs`', () => {
    expect(altarAuraFrame(C.periodMs, C).burst).toBe(0);
    expect(altarAuraFrame(C.periodMs + C.burstMs / 2, C).burst).toBeCloseTo(0.5, 5);
    expect(altarAuraFrame(C.periodMs + C.burstMs, C).burst).toBe(-1);
    expect(altarAuraFrame(C.periodMs, C).cycle).toBe(altarAuraFrame(0, C).cycle + 1);
  });

  it('przesunięcie fazy rozsuwa ołtarze', () => {
    expect(altarAuraFrame(0, C, 2000).charge).toBe(altarAuraFrame(2000, C).charge);
  });

  it('ładowanie i wybuch nigdy nie nakładają się na siebie', () => {
    for (let t = 0; t < C.periodMs * 3; t += 25) {
      const f = altarAuraFrame(t, C);
      expect(f.charge > 0 && f.burst >= 0).toBe(false);
    }
  });
});
