import { describe, expect, it } from 'vitest';
import { DeadlyTrialKind } from '@/systems/DeadlyTrials';
import { parseStartOverrides } from '@/systems/startOverrides';

describe('?pendulums=1 (krok 197)', () => {
  it('wymusza próbę Wahadeł i robi z runu run testowy', () => {
    const o = parseStartOverrides('?pendulums=1&floor=2');
    expect(o.trial).toBe(DeadlyTrialKind.Pendulums);
    expect(o.practice).toBe(true);
    expect(parseStartOverrides('?pendulums=0').trial).toBeUndefined();
  });
});
