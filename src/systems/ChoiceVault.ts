import type { ItemDefinition } from '@/core/lootTypes';
import type { ItemId } from '@/core/lootTypes';
import type { Rng } from '@/core/random';

/**
 * Komnata wyboru (krok 223): rząd piedestałów z różnymi przedmiotami, z których każdy bohater bierze dokładnie jeden
 * (solo — jeden, co-op — po jednym, nikt nie bierze dwóch). Współdzielony składnik: używa go Zatopiona cysterna i
 * biom pułapek. Czysta logika; Phaser (`world/ChoiceVaultSite.ts`) rysuje piedestały i woła `claim`.
 */

/** Losuje `count` różnych przedmiotów z puli, ważąc `weight` (rzadkie wypadają rzadziej). Krótsza pula — krótszy rząd. */
export function pickVaultItems(pool: readonly ItemDefinition[], count: number, rng: Rng): ItemId[] {
  const left = [...pool];
  const picked: ItemId[] = [];
  while (picked.length < count && left.length > 0) {
    const total = left.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
    let roll = rng.next() * (total > 0 ? total : left.length);
    let index = 0;
    for (let i = 0; i < left.length; i++) {
      roll -= total > 0 ? Math.max(0, left[i]!.weight) : 1;
      if (roll < 0) {
        index = i;
        break;
      }
      index = i;
    }
    picked.push(left.splice(index, 1)[0]!.id);
  }
  return picked;
}

export type VaultClaim = 'ok' | 'taken' | 'already' | 'invalid';

/** Stan wyboru: kto (slot bohatera: 0 = P1, 1 = P2) wziął który piedestał. */
export class ChoiceVaultState {
  private readonly owners: (number | null)[];

  constructor(readonly items: readonly ItemId[]) {
    this.owners = items.map(() => null);
  }

  /** Slot bohatera, który wziął piedestał; null — nikt. */
  ownerOf(index: number): number | null {
    return this.owners[index] ?? null;
  }

  hasClaimed(slot: number): boolean {
    return this.owners.includes(slot);
  }

  /** Bohater `slot` bierze piedestał `index`: tylko raz na bohatera i tylko wolny piedestał. */
  claim(index: number, slot: number): VaultClaim {
    if (index < 0 || index >= this.items.length) return 'invalid';
    if (this.owners[index] !== null) return 'taken';
    if (this.hasClaimed(slot)) return 'already';
    this.owners[index] = slot;
    return 'ok';
  }

  /** Wszyscy wskazani bohaterowie (żywi) już wzięli — reszta przedmiotów znika. */
  isDone(slots: readonly number[]): boolean {
    return slots.every((slot) => this.hasClaimed(slot)) || this.owners.every((o) => o !== null);
  }
}
