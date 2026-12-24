import { describe, expect, it } from 'vitest';
import { createRng } from '@/core/random';
import { CRUSHER_CONFIG } from '@/config/crusherConfig';
import { DEADLY_TRIAL_CONFIG as T } from '@/config/deadlyTrialConfig';
import { MEMORY_CONFIG } from '@/config/memoryConfig';
import {
  ALL_TRIAL_KINDS,
  DeadlyTrialKind,
  forceAllows,
  hpAfterPenalty,
  isCrusherKind,
  rollTrialOrder,
  trialChance,
} from '@/systems/DeadlyTrials';

describe('zasady kategorii zabójczych prób (kroki 194–195)', () => {
  it('kara zostawia 25 HP; nagroda: co najmniej 2 przedmioty i znacznie więcej złota niż sakiewka', () => {
    expect(T.penalty.leaveHp).toBe(25);
    for (const hp of [60, 85, 100, 140, 200]) expect(hpAfterPenalty(hp, T)).toBe(25);
    // Kto ma mniej, zostaje przy swoich (kara nie leczy).
    expect(hpAfterPenalty(12, T)).toBe(12);
    expect(T.rewardItems).toBeGreaterThanOrEqual(2);
    // Zwykła sakiewka (krok U8a): 30 + 8 na piętro; próba ma płacić 2–3 razy więcej.
    for (const floor of [2, 4, 7]) {
      const purse = 30 + 8 * (floor - 1);
      const trial = T.reward.base + T.reward.perFloor * (floor - 1);
      expect(trial / purse).toBeGreaterThanOrEqual(2);
    }
  });

  it('nie zdarza się na piętrze 1; wyłącznik gasi całość', () => {
    expect(trialChance(T, 1)).toBe(0);
    expect(trialChance(T, 2)).toBeGreaterThan(0);
    expect(trialChance(T, 20)).toBe(T.chanceByFloor[T.chanceByFloor.length - 1]);
    expect(trialChance({ ...T, enabled: false }, 3)).toBe(0);
  });

  it('losowanie kolejności obejmuje każdy dozwolony rodzaj raz, deterministycznie, z wagami', () => {
    const order = rollTrialOrder(T, createRng(3));
    expect([...order].sort()).toEqual([...ALL_TRIAL_KINDS].sort());
    expect(rollTrialOrder(T, createRng(3))).toEqual(order);
    expect(rollTrialOrder(T, createRng(3), [DeadlyTrialKind.Memory])).toEqual([DeadlyTrialKind.Memory]);
    let memoryFirst = 0;
    for (let seed = 0; seed < 400; seed++) if (rollTrialOrder(T, createRng(seed))[0] === DeadlyTrialKind.Memory) memoryFirst++;
    // Udział Memory wynika z wag (2 z sumy wszystkich prób): ±70 z 400 losowań.
    const share = T.weights.memory / Object.values(T.weights).reduce((a, b) => a + b, 0);
    expect(Math.abs(memoryFirst - 400 * share)).toBeLessThan(70);
    expect(rollTrialOrder({ ...T, weights: { ...T.weights, memory: 0 } }, createRng(1))).not.toContain(DeadlyTrialKind.Memory);
  });

  it('wymuszenie z adresu zawęża rodzaje', () => {
    expect(forceAllows('any', DeadlyTrialKind.Memory)).toBe(true);
    expect(forceAllows('crusher', DeadlyTrialKind.CrusherVertical)).toBe(true);
    expect(forceAllows('crusher', DeadlyTrialKind.Memory)).toBe(false);
    expect(forceAllows(DeadlyTrialKind.CrusherHorizontal, DeadlyTrialKind.CrusherVertical)).toBe(false);
    expect(isCrusherKind(DeadlyTrialKind.Memory)).toBe(false);
    expect(forceAllows(DeadlyTrialKind.Torches, DeadlyTrialKind.Torches)).toBe(true);
    expect(forceAllows('crusher', DeadlyTrialKind.Torches)).toBe(false);
    expect(isCrusherKind(DeadlyTrialKind.Torches)).toBe(false);
    expect(forceAllows(DeadlyTrialKind.Pendulums, DeadlyTrialKind.Pendulums)).toBe(true);
    expect(forceAllows('crusher', DeadlyTrialKind.Pendulums)).toBe(false);
  });

  it('konfiguracje prób są spójne', () => {
    expect(CRUSHER_CONFIG.enabled).toBe(true);
    expect(MEMORY_CONFIG.timing.stepWindowMs).toBe(2000);
    expect(ALL_TRIAL_KINDS).toContain(DeadlyTrialKind.Pendulums);
  });
});
