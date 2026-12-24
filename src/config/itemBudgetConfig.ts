import type { ItemBudgetConfig } from '@/systems/ItemBudget';
import { ItemSource } from '@/systems/ItemBudget';
import { DEADLY_TRIAL_CONFIG } from '@/config/deadlyTrialConfig';

/**
 * Budżet przedmiotów z dodatkowych źródeł (krok 212, uwaga właściciela 21.12.2026: „31 przedmiotów to przesada”;
 * po bossach 2. piętra miał już 6 typów, a prawie w każdym pokoju czekał event z przedmiotem).
 *
 * Przedmiot za bossa (karta, 1 na piętro) jest zawsze. Kapliczka, zasadzka, przeklęta skrzynia i zabójcza próba
 * dzielą budżet: piętro 1 najwyżej 1 przedmiot, dalej najwyżej 2, w całym kręgu 7 pięter najwyżej `maxPerLoop`.
 * Cel zwykłego runu: ok. 15–18 przedmiotów razem z elitami i zwykłymi wrogami (pomiar: `tests/balance/itemBudget.test.ts`,
 * `ITEM_BUDGET_REPORT=1 npx vitest run tests/balance/itemBudget.test.ts`). `enabled: false` wraca do stanu sprzed
 * kroku 212 (każde źródło tylko ze swoją szansą).
 */
export const ITEM_BUDGET_CONFIG: ItemBudgetConfig = {
  enabled: true,
  maxPerFloor: [1, 2],
  maxPerLoop: 7,
  // Ofiara kosztuje złoto (= wynik), więc kapliczka nie musi stać na każdym piętrze.
  shrineChanceByFloor: [0.6],
  cost: {
    [ItemSource.Shrine]: 1,
    [ItemSource.Ambush]: 1,
    [ItemSource.Chest]: 1,
    [ItemSource.Trial]: DEADLY_TRIAL_CONFIG.rewardItems,
  },
};
