import type { Rng } from '@/core/random';
import { createRng, deriveSeed } from '@/core/random';
import type { TowerLoopConfig } from '@/systems/TowerLoop';

/**
 * Budżet przedmiotów (krok 212, uwaga właściciela 21.12: „31 przedmiotów to przesada, prawie w każdym pokoju był
 * event gwarantujący przedmiot”). Przedmiot za bossa jest zawsze; źródła dodatkowe — kapliczka, zasadzka, przeklęta
 * skrzynia i zabójcza próba — dzielą budżet na piętro i na krąg wieży. Każde źródło dalej losuje swoją szansę
 * (zasadzka: harmonogram z seeda runu), ale budżet odcina nadmiar: nie ma piętra z czterema „gwarantowanymi”
 * przedmiotami, a cały run ma sufit. Czysta logika; harmonogram zależy tylko od seeda runu (to samo piętro =
 * te same źródła, także po wczytaniu zapisu albo wyborze piętra). Wyłączony budżet (`enabled: false`) zwraca null —
 * źródła działają wtedy po staremu, każde ze swoją szansą.
 */
export enum ItemSource {
  Shrine = 'shrine',
  Ambush = 'ambush',
  Chest = 'chest',
  Trial = 'trial',
}

export const ALL_ITEM_SOURCES: readonly ItemSource[] = [ItemSource.Trial, ItemSource.Ambush, ItemSource.Chest, ItemSource.Shrine];

export interface ItemBudgetConfig {
  /** Wyłącznik: false = wszystkie źródła jak przed krokiem 212 (każde tylko ze swoją szansą). */
  readonly enabled: boolean;
  /** Ile przedmiotów z dodatkowych źródeł wolno na piętrze (indeks = piętro − 1, dalej ostatnia). */
  readonly maxPerFloor: readonly number[];
  /**
   * Ile przedmiotów z dodatkowych źródeł wolno w całym kręgu wieży (7 pięter). Budżet narasta równo z piętrami
   * (do piętra n wolno najwyżej ⌈maxPerLoop · n / pięter w kręgu⌉), więc wczesne piętra nie wyczerpują go przed bossami z góry.
   */
  readonly maxPerLoop: number;
  /** Szansa kapliczki na piętrze (indeks = piętro − 1, dalej ostatnia); ofiara kosztuje złoto, więc nie na każdym. */
  readonly shrineChanceByFloor: readonly number[];
  /** Ile przedmiotów daje źródło (próba — `DEADLY_TRIAL_CONFIG.rewardItems`, podawane przy wywołaniu). */
  readonly cost: Readonly<Record<ItemSource, number>>;
}

/** Szanse źródeł na piętrze — liczone przez wywołującego z konfiguracji każdego źródła. */
export interface ItemSourceOdds {
  readonly ambush: (floor: number) => boolean;
  readonly chest: (floor: number) => number;
  readonly trial: (floor: number) => number;
}

const ITEM_BUDGET_SALT = 0x1b0d;

function byFloor(table: readonly number[], floor: number): number {
  return table[Math.min(Math.max(0, floor - 1), table.length - 1)] ?? 0;
}

export function shrineChance(config: ItemBudgetConfig, floor: number): number {
  return byFloor(config.shrineChanceByFloor, floor);
}

/**
 * Które dodatkowe źródła przedmiotów są na piętrze `floor` runu o seedzie `runSeed`. Symuluje piętra kręgu od
 * pierwszego do `floor`: źródła, którym wypadła szansa, ustawiają się w losowej kolejności i biorą budżet,
 * dopóki mieszczą się w limicie piętra i w narastającym budżecie kręgu. Losowania zawsze tyle samo na piętro — wynik jednego piętra
 * nie zależy od liczby źródeł, które się nie zmieściły.
 */
export function scheduledItemSources(
  runSeed: number,
  floor: number,
  config: ItemBudgetConfig,
  odds: ItemSourceOdds,
  loop: Pick<TowerLoopConfig, 'floorsPerLoop'>,
): ReadonlySet<ItemSource> | null {
  if (!config.enabled) return null;
  const loopIndex = Math.floor((Math.max(1, floor) - 1) / loop.floorsPerLoop);
  const first = loopIndex * loop.floorsPerLoop + 1;
  const rng = createRng(deriveSeed(runSeed, ITEM_BUDGET_SALT + loopIndex));
  let spentInLoop = 0;
  let result: ReadonlySet<ItemSource> = new Set();
  for (let current = first; current <= floor; current += 1) {
    const paceCap = Math.ceil((config.maxPerLoop * (current - first + 1)) / loop.floorsPerLoop);
    const chosen = rollFloor(current, config, odds, rng, paceCap - spentInLoop);
    spentInLoop += [...chosen].reduce((sum, source) => sum + config.cost[source], 0);
    result = chosen;
  }
  return result;
}

function rollFloor(floor: number, config: ItemBudgetConfig, odds: ItemSourceOdds, rng: Rng, loopLeft: number): ReadonlySet<ItemSource> {
  // Jedno losowanie szansy na źródło (zawsze w tej samej kolejności), potem tasowanie kolejności zajmowania budżetu.
  const rolled = ALL_ITEM_SOURCES.filter((source) => {
    const roll = rng.next();
    switch (source) {
      case ItemSource.Ambush:
        return odds.ambush(floor);
      case ItemSource.Chest:
        return roll < odds.chest(floor);
      case ItemSource.Trial:
        return roll < odds.trial(floor);
      case ItemSource.Shrine:
        return roll < shrineChance(config, floor);
    }
  });
  const order = [...rolled];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  let floorLeft = byFloor(config.maxPerFloor, floor);
  let left = loopLeft;
  const chosen = new Set<ItemSource>();
  for (const source of order) {
    const cost = config.cost[source];
    // Droższe źródło (próba, 2 przedmioty) może pożyczyć 1 z budżetu następnych pięter — inaczej nigdy by się nie zmieściło.
    const overdraft = cost > 1 ? 1 : 0;
    if (cost > floorLeft || cost > left + overdraft) continue;
    chosen.add(source);
    floorLeft -= cost;
    left -= cost;
  }
  return chosen;
}
