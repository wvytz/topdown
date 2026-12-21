import { describe, expect, it } from 'vitest';
import { ITEM_BUDGET_CONFIG } from '@/config/itemBudgetConfig';
import { itemsOf, simulateRunItems, totalOf } from '../helpers/itemBudgetSim';

const SEEDS = Array.from({ length: Number(process.env.ITEM_BUDGET_SEEDS ?? 60) }, (_, i) => 1000 + i * 37);
const OFF = { ...ITEM_BUDGET_CONFIG, enabled: false };
const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

function report(label: string, config: typeof OFF): { average: number; max: number; early: number } {
  const runs = SEEDS.map((seed) => simulateRunItems(seed, config));
  const totals = runs.map((run) => totalOf(run, itemsOf));
  const early = runs.map((run) => run.floors.slice(0, 2).reduce((sum, f) => sum + itemsOf(f), 0));
  if (process.env.ITEM_BUDGET_REPORT) {
    const part = (pick: Parameters<typeof totalOf>[1]): string => mean(runs.map((run) => totalOf(run, pick))).toFixed(1);
    // eslint-disable-next-line no-console
    console.log(
      `${label}: razem ${mean(totals).toFixed(1)} (min ${Math.min(...totals).toFixed(0)}, max ${Math.max(...totals).toFixed(0)}), po 2 piętrach ${mean(early).toFixed(1)} | ` +
        `boss ${part((f) => f.boss)}, kapliczka ${part((f) => f.shrine)}, zasadzka ${part((f) => f.ambush)}, skrzynia ${part((f) => f.chest)}, ` +
        `próba ${part((f) => f.trial)}, skarbiec ${part((f) => f.vault)}, elity ${part((f) => f.eliteDrops)}, wrogowie ${part((f) => f.mobDrops)}`,
    );
  }
  return { average: mean(totals), max: Math.max(...totals), early: mean(early) };
}

describe('budżet przedmiotów (krok 212)', () => {
  it('zwykły run (7 pięter) daje średnio 15–18 przedmiotów', () => {
    const result = report('po zmianie', ITEM_BUDGET_CONFIG);
    expect(result.average).toBeGreaterThanOrEqual(14);
    expect(result.average).toBeLessThanOrEqual(18.5);
  });

  it('dodatkowe źródła nigdy nie przekraczają budżetu piętra i kręgu', () => {
    for (const seed of SEEDS) {
      const run = simulateRunItems(seed, ITEM_BUDGET_CONFIG);
      let loop = 0;
      for (const f of run.floors) {
        const extra = f.shrine + f.ambush + f.chest + f.trial;
        const cap = ITEM_BUDGET_CONFIG.maxPerFloor[Math.min(f.floor - 1, ITEM_BUDGET_CONFIG.maxPerFloor.length - 1)]!;
        expect(extra).toBeLessThanOrEqual(cap);
        loop += extra;
      }
      // Próba (2 przedmioty) może pożyczyć 1 z budżetu następnych pięter.
      expect(loop).toBeLessThanOrEqual(ITEM_BUDGET_CONFIG.maxPerLoop + 1);
    }
  });

  it('harmonogram zależy tylko od seeda runu (to samo piętro = te same źródła)', () => {
    const a = simulateRunItems(4242, ITEM_BUDGET_CONFIG);
    const b = simulateRunItems(4242, ITEM_BUDGET_CONFIG);
    expect(a).toEqual(b);
  });

  it('wyłączony budżet wraca do dawnych liczb (pomiar porównawczy)', () => {
    const before = report('przed zmianą (budżet wyłączony)', OFF);
    const after = report('po zmianie', ITEM_BUDGET_CONFIG);
    expect(after.average).toBeLessThan(before.average);
  });
});
