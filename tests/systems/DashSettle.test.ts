import { describe, expect, it } from 'vitest';
import { DashSettle, settleFromSearch } from '@/systems/DashSettle';

describe('DashSettle', () => {
  it('bez opóźnienia przepuszcza wciśnięcie od razu', () => {
    const s = new DashSettle(0);
    expect(s.update(0, true, false)).toBe(true);
    expect(s.update(16, false, false)).toBe(false);
  });

  it('czeka zadany czas i startuje bez ponownego wciśnięcia', () => {
    const s = new DashSettle(40);
    expect(s.update(1000, true, false)).toBe(false);
    expect(s.waiting).toBe(true);
    expect(s.update(1016, false, false)).toBe(false);
    expect(s.update(1033, false, false)).toBe(false);
    expect(s.update(1041, false, false)).toBe(true);
    expect(s.waiting).toBe(false);
    expect(s.update(1060, false, false)).toBe(false);
  });

  it('skos wciśnięty przed Spacją startuje od razu', () => {
    const s = new DashSettle(40);
    expect(s.update(1000, true, true)).toBe(true);
    expect(s.waiting).toBe(false);
  });

  it('parametr adresu: poprawna liczba, inaczej wartość domyślna', () => {
    expect(settleFromSearch('?settle=40', 0)).toBe(40);
    expect(settleFromSearch('?settle=abc', 0)).toBe(0);
    expect(settleFromSearch('?settle=9999', 0)).toBe(0);
    expect(settleFromSearch('', 25)).toBe(25);
  });
});
