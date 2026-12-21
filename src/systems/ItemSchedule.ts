import { AMBUSH_CONFIG } from '@/config/ambushConfig';
import { CURSED_CHEST_CONFIG } from '@/config/cursedChestConfig';
import { DEADLY_TRIAL_CONFIG } from '@/config/deadlyTrialConfig';
import { ITEM_BUDGET_CONFIG } from '@/config/itemBudgetConfig';
import { TOWER_CONFIG } from '@/config/towerConfig';
import { hasAmbush } from '@/systems/Ambush';
import { cursedChestChance } from '@/systems/CursedChest';
import { trialChance } from '@/systems/DeadlyTrials';
import type { ItemBudgetConfig, ItemSource } from '@/systems/ItemBudget';
import { scheduledItemSources } from '@/systems/ItemBudget';

/**
 * Które dodatkowe źródła przedmiotów (kapliczka, zasadzka, skrzynia, próba) są na piętrze runu — budżet z
 * `config/itemBudgetConfig.ts` na prawdziwych szansach źródeł. Null — budżet wyłączony, źródła po staremu.
 */
export function itemSourcesForFloor(runSeed: number, floor: number, budget: ItemBudgetConfig = ITEM_BUDGET_CONFIG): ReadonlySet<ItemSource> | null {
  return scheduledItemSources(
    runSeed,
    floor,
    budget,
    {
      ambush: (f) => hasAmbush(runSeed, f, AMBUSH_CONFIG),
      chest: (f) => cursedChestChance(CURSED_CHEST_CONFIG, f),
      trial: (f) => trialChance(DEADLY_TRIAL_CONFIG, f),
    },
    TOWER_CONFIG,
  );
}
