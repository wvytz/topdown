import type { ItemDefinition, ItemId } from '@/core/lootTypes';
import type { DiveHero } from '@/core/underwaterTypes';
import type { HudData } from '@/core/types';
import type { PlayerDevices } from '@/systems/coopDevices';

/** Dane sceny Komnat Pułapek (krok 226): piętro nad nią, ekipa i wyjście z powrotem na (uśpione) piętro. */
export interface VaultSceneData {
  readonly runSeed: number;
  readonly floorNumber: number;
  /** P1, a w co-opie P2. */
  readonly heroes: readonly DiveHero[];
  /** Urządzenia graczy w co-opie; null — solo. */
  readonly devices: readonly PlayerDevices[] | null;
  /** P2 prowadzi bot-partner. */
  readonly botPartner: boolean;
  /** HUD piętra (złoto, przedmioty, partner) — scena dokłada swoje pola. */
  readonly baseHud: () => HudData;
  /** Przedmioty, które bohater `slot` może dostać za artefakt z gabinetu (krok 243). */
  readonly artifactPool: (slot: number) => readonly ItemDefinition[];
  /** Koniec: scena piętra się budzi i dostaje wynik. */
  readonly onClimb: (result: VaultResult) => void;
  /** Esc, P albo Start w komnatach (krok 254) — pauzę prowadzi piętro. */
  readonly onPause: () => void;
}

export interface VaultResult {
  /** Wspięcie drabiną albo śmierć wszystkich w komnatach. */
  readonly outcome: 'climbed' | 'defeat';
  /** HP bohaterów na wyjściu (P1, P2). */
  readonly hp: readonly number[];
  /** Złoto ze skrzyń. */
  readonly gold: number;
  /** Przedmiot za artefakt i kto go wziął (krok 243); null — nie wzięty. */
  readonly artifact: { readonly slot: number; readonly itemId: ItemId } | null;
}
