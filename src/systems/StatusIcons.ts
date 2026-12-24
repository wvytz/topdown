import type { EnemyDefinition } from '@/core/combatTypes';
import { EnemyAttackKind } from '@/core/combatTypes';
import type { ItemId } from '@/core/lootTypes';
import { StatusId } from '@/core/statusIconTypes';
import { AFFIX_STATUS, ENEMY_TYPE_STATUS, ITEM_STATUS } from '@/config/statusIconConfig';
import { itemLevel } from '@/systems/ItemLevels';

/** Które ikony statusów pokazać (krok 238). Czysta logika; rysuje `effects/statusBadges.ts`. */

export interface EnemyStatusRow {
  /** Cechy z napisu nad elitą, w tej samej kolejności. */
  readonly traits: readonly StatusId[];
  /** Reszta umiejętności: sposób walki i to, co dają ataki — bez powtórek z cech. */
  readonly innate: readonly StatusId[];
}

export function enemyStatusRow(definition: EnemyDefinition): EnemyStatusRow {
  const traits = unique((definition.affixes ?? []).map((affix) => AFFIX_STATUS[affix]));
  const { attack } = definition;
  const innate: StatusId[] = [ENEMY_TYPE_STATUS[definition.type]];
  if (attack.kind === EnemyAttackKind.Pounce) {
    innate.push(StatusId.Leap);
    if (attack.trail) innate.push(StatusId.Fire);
  }
  if (attack.kind === EnemyAttackKind.Lob) innate.push(StatusId.Explosion);
  const status = 'status' in attack ? attack.status : undefined;
  if (status?.poison) innate.push(StatusId.Poison);
  if (status?.burn) innate.push(StatusId.Fire);
  if (status?.slow) innate.push(StatusId.Slow);
  if (status?.paralysis) innate.push(StatusId.Root);
  if (definition.phasing) innate.push(StatusId.Phase);
  return { traits, innate: unique(innate).filter((id) => !traits.includes(id)) };
}

/**
 * Statusy z przedmiotów bohatera od poziomu `minLevel` (poziom = liczba kopii): po jednym na rodzaj,
 * w kolejności zdobycia. Relikwia jest pojedyncza, więc ma poziom 1.
 */
export function itemStatuses(items: readonly ItemId[], minLevel = 1): StatusId[] {
  return unique(items.filter((id) => itemLevel(items, id) >= minLevel).map((id) => ITEM_STATUS[id]));
}

/** To, co w tej chwili działa na bohatera. */
export interface HeroAfflictions {
  readonly poisoned: boolean;
  readonly burning: boolean;
  readonly slowed: boolean;
  readonly paralyzed: boolean;
  readonly rooted: boolean;
  readonly slipping: boolean;
  readonly shielded: boolean;
}

export function heroEffectStatuses(effects: HeroAfflictions): StatusId[] {
  const out: StatusId[] = [];
  if (effects.paralyzed || effects.rooted) out.push(StatusId.Root);
  if (effects.poisoned) out.push(StatusId.Poison);
  if (effects.burning) out.push(StatusId.Fire);
  if (effects.slowed) out.push(StatusId.Slow);
  if (effects.slipping) out.push(StatusId.Slip);
  if (effects.shielded) out.push(StatusId.Shield);
  return out;
}

/** Środki ikon rzędu wyśrodkowanego na 0; `gapAfter` — po tylu ikonach dodatkowy odstęp (grupy). */
export function iconRowOffsets(count: number, size: number, gap: number, gapAfter = 0, groupGap = 0): number[] {
  if (count <= 0) return [];
  const split = gapAfter > 0 && gapAfter < count;
  const width = count * size + (count - 1) * gap + (split ? groupGap : 0);
  return Array.from({ length: count }, (_, i) => -width / 2 + size / 2 + i * (size + gap) + (split && i >= gapAfter ? groupGap : 0));
}

function unique(ids: readonly StatusId[]): StatusId[] {
  return [...new Set(ids)];
}
