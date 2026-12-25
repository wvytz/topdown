import type { ItemId, RunSnapshot } from '@/core/lootTypes';
import { HeroId } from '@/core/heroTypes';
import { RunMode } from '@/core/runMode';

export const NEW_RUN: RunSnapshot = { hero: HeroId.Barbarian, gold: 0, items: [], hp: null, practice: false, timeMs: 0 };

/**
 * Nowy run wybranym bohaterem; `practice` = run testowy z adresu (wynik nie trafia na tablicę); `mode` — tryb gry (krok 90);
 * `startFloor` — piętro startowe w trybie wyboru piętra (krok 91).
 */
export const newRun = (hero: HeroId, practice = false, mode = RunMode.Tower, startFloor?: number): RunSnapshot => {
  if (mode === RunMode.Tower) return { ...NEW_RUN, hero, practice };
  const run: RunSnapshot = { ...NEW_RUN, hero, practice, mode };
  return mode === RunMode.FloorSelect && startFloor !== undefined ? { ...run, startFloor } : run;
};

/** Postęp runu (złoto, przedmioty) — żyje przez jedno piętro, przenoszony jako RunSnapshot. */
export class RunState {
  readonly hero: HeroId;
  readonly practice: boolean;
  readonly mode: RunMode;
  /** Wczytany z ręcznego slotu (krok 91) — wynik nie trafia na tablicę. */
  readonly fromSave: boolean;
  /** Piętro startowe w trybie wyboru piętra (krok 91); null w innych trybach. */
  readonly startFloor: number | null;
  private goldAmount: number;
  private readonly itemIds: ItemId[];
  private elapsed: number | null;

  constructor(snapshot: RunSnapshot) {
    this.hero = snapshot.hero;
    this.practice = snapshot.practice ?? false;
    this.mode = snapshot.mode ?? RunMode.Tower;
    this.fromSave = snapshot.fromSave ?? false;
    this.startFloor = snapshot.startFloor ?? null;
    this.goldAmount = snapshot.gold;
    this.itemIds = [...snapshot.items];
    this.elapsed = snapshot.timeMs ?? null;
  }

  /** Czas gry runu w ms (krok 247); null = run zaczęty przed pomiarem. */
  get timeMs(): number | null {
    return this.elapsed === null ? null : Math.round(this.elapsed);
  }

  addTime(ms: number): void {
    if (this.elapsed !== null) this.elapsed += Math.max(0, ms);
  }

  get gold(): number {
    return this.goldAmount;
  }

  get items(): readonly ItemId[] {
    return this.itemIds;
  }

  addGold(amount: number): void {
    this.goldAmount += Math.max(0, Math.floor(amount));
  }

  /** Odejmuje złoto, jeśli wystarcza. Zwraca false (bez zmian), gdy brakuje. */
  spendGold(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    if (cost > this.goldAmount) return false;
    this.goldAmount -= cost;
    return true;
  }

  addItem(id: ItemId): void {
    this.itemIds.push(id);
  }

  /** Liczba sztuk każdego przedmiotu, w kolejności pierwszego zdobycia. */
  itemCounts(): Array<{ id: ItemId; count: number }> {
    const counts = new Map<ItemId, number>();
    for (const id of this.itemIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...counts].map(([id, count]) => ({ id, count }));
  }

  snapshot(hp: number | null): RunSnapshot {
    const base: RunSnapshot = { hero: this.hero, gold: this.goldAmount, items: [...this.itemIds], hp, practice: this.practice };
    const withMode = this.mode === RunMode.Tower ? base : { ...base, mode: this.mode };
    const withStart = this.startFloor === null ? withMode : { ...withMode, startFloor: this.startFloor };
    const withSave = this.fromSave ? { ...withStart, fromSave: true } : withStart;
    return this.timeMs === null ? withSave : { ...withSave, timeMs: this.timeMs };
  }
}
