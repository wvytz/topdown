import type { ItemDefinition, ItemEvolutionConfig, ItemId, LootDrop } from '@/core/lootTypes';
import { ItemKind, PickupKind } from '@/core/lootTypes';
import type { Rng } from '@/core/random';
import { pickWeightedItem } from '@/systems/Loot';

/**
 * Poziomy przedmiotów (krok 236, decyzja właściciela 24.12): kolejna kopia to poziom +1…+5, a bohater nosi
 * najwyżej `slots` różnych przedmiotów. Relikwie bossów: jedna sztuka, bez poziomu i bez miejsca.
 * Czysta logika — łupy, karty, kapliczka i próby pytają tu, co bohater może jeszcze wziąć.
 */

export type ItemLevelRules = Pick<ItemEvolutionConfig, 'maxLevel' | 'slots'>;

/** Wartość z tablicy według poziomu (1 = pierwszy wpis); powyżej długości zostaje ostatni, poziom 0 daje 0. */
export function atLevel(values: readonly number[], level: number): number {
  if (level <= 0 || values.length === 0) return 0;
  return values[Math.min(level, values.length) - 1] as number;
}

export function itemLevel(items: readonly ItemId[], id: ItemId): number {
  return items.reduce((n, item) => (item === id ? n + 1 : n), 0);
}

/** Ile miejsc zajmuje bohater: różne przedmioty bez relikwii. */
export function usedSlots(items: readonly ItemId[], definitions: Readonly<Record<ItemId, ItemDefinition>>): number {
  return new Set(items.filter((id) => definitions[id].kind !== ItemKind.Relic)).size;
}

/** Czy ten bohater może jeszcze wziąć przedmiot: ulepszenie posiadanego (do `maxLevel`) albo nowy, gdy jest miejsce. */
export function canTakeItem(
  items: readonly ItemId[],
  id: ItemId,
  definitions: Readonly<Record<ItemId, ItemDefinition>>,
  rules: ItemLevelRules,
): boolean {
  const level = itemLevel(items, id);
  if (definitions[id].kind === ItemKind.Relic) return level === 0;
  if (level >= rules.maxLevel) return false;
  return level > 0 || usedSlots(items, definitions) < rules.slots;
}

/** Przedmioty z puli, które bohater może wziąć (może być pusta — wtedy łup zamienia się w złoto). */
export function takeableItems(
  pool: readonly ItemDefinition[],
  items: readonly ItemId[],
  definitions: Readonly<Record<ItemId, ItemDefinition>>,
  rules: ItemLevelRules,
): ItemDefinition[] {
  return pool.filter((item) => canTakeItem(items, item.id, definitions, rules));
}

/** Pula łupów na ziemię (co-op): przedmioty, które może wziąć którykolwiek z bohaterów. */
export function takeableByAny(
  pool: readonly ItemDefinition[],
  heroes: readonly (readonly ItemId[])[],
  definitions: Readonly<Record<ItemId, ItemDefinition>>,
  rules: ItemLevelRules,
): ItemDefinition[] {
  return pool.filter((item) => heroes.some((items) => canTakeItem(items, item.id, definitions, rules)));
}

/**
 * Układ slotów w HUD: wszystko w kolejności znalezienia (relikwia też — decyzja właściciela, krok 242), a wolne
 * miejsca do `slots` na końcu (null = pusta ramka). Relikwie nie zajmują miejsc.
 */
export function slotRow<T extends { readonly relic?: boolean }>(items: readonly T[], slots: number | undefined): readonly (T | null)[] {
  if (slots === undefined) return items;
  const carried = items.filter((item) => !item.relic).length;
  const free = Array.from({ length: Math.max(0, slots - carried) }, () => null);
  return [...items, ...free];
}

export interface ReplacementInput {
  readonly pool: readonly ItemDefinition[];
  /** Przedmioty każdego bohatera drużyny (solo — jeden wpis). */
  readonly heroes: readonly (readonly ItemId[])[];
  readonly definitions: Readonly<Record<ItemId, ItemDefinition>>;
  readonly rules: ItemLevelRules;
  readonly rng: Rng;
  /** Złoto, gdy nikt nie może już wziąć żadnego przedmiotu. */
  readonly gold: number;
}

/**
 * Łup z przedmiotem, którego nikt w drużynie nie może wziąć (najwyższy poziom, pełne miejsca), zamienia się
 * w ulepszenie posiadanego przedmiotu, a gdy nie ma czego ulepszać — w złoto. Inny łup wraca bez zmian
 * (ten sam obiekt).
 */
export function replacementDrop(drop: LootDrop, input: ReplacementInput): LootDrop {
  if (drop.kind !== PickupKind.Item) return drop;
  const { heroes, definitions, rules } = input;
  if (heroes.some((items) => canTakeItem(items, drop.itemId, definitions, rules))) return drop;
  const id = pickWeightedItem(takeableByAny(input.pool, heroes, definitions, rules), input.rng);
  return id === null ? { kind: PickupKind.Gold, amount: input.gold } : { kind: PickupKind.Item, itemId: id };
}
