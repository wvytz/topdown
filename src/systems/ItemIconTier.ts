import type { ItemEvolutionConfig, ItemIconTier, ItemId } from '@/core/lootTypes';
import { ItemKind } from '@/core/lootTypes';

/** Od ilu kopii ikona przedmiotu przechodzi na formę tieru 2 (krok 220). */
export const SECOND_TIER_COPIES = 2;

/**
 * Forma ikony przedmiotu (krok 220, prośba właściciela: „formy przedmiotów ulepszają się z każdym tierem”):
 * 1 kopia — tier 1, 2 kopie — tier 2 (dodatkowe detale), przemiana (3. kopia) — tier 3 (największa forma, błękitna
 * obwódka). Relikwia jest pojedyncza, więc zawsze ma tier 1; przedmiot bez przemiany dochodzi najwyżej do tieru 2.
 * Czysta logika — ikonę wybierają `config/spriteConfig.ts` i sceny.
 */
export function itemIconTier(id: ItemId, kind: ItemKind, copies: number, config: ItemEvolutionConfig): ItemIconTier {
  if (kind === ItemKind.Relic) return 1;
  if (config.items[id] !== undefined && copies >= config.copies) return 3;
  return copies >= SECOND_TIER_COPIES ? 2 : 1;
}
