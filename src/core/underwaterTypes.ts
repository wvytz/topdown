import type { HeroId } from '@/core/heroTypes';
import type { ItemId } from '@/core/lootTypes';
import type { HudData } from '@/core/types';
import type { PlayerDevices } from '@/systems/coopDevices';

/** Bohater schodzący pod wodę (krok 222): kto to, co ma przy sobie i ile ma HP. */
export interface DiveHero {
  readonly hero: HeroId;
  readonly items: readonly ItemId[];
  readonly hp: number;
}

/** Dane sceny podwodnej: piętro, z którego wpadli, ekipa i wyjście z powrotem na (uśpione) piętro. */
export interface DiveSceneData {
  readonly runSeed: number;
  readonly floorNumber: number;
  /** P1, a w co-opie P2. */
  readonly heroes: readonly DiveHero[];
  /** Urządzenia graczy w co-opie; null — solo. */
  readonly devices: readonly PlayerDevices[] | null;
  /** P2 prowadzi bot-partner. */
  readonly botPartner: boolean;
  /** HUD piętra (złoto, przedmioty, partner) — scena podwodna dokłada swoje pola. */
  readonly baseHud: () => HudData;
  /** Koniec nurkowania; scena piętra się budzi i dostaje wynik. */
  readonly onSurface: (result: DiveResult) => void;
  /** Esc, P albo Start pod wodą (krok 254) — pauzę prowadzi piętro. */
  readonly onPause: () => void;
}

export interface DiveResult {
  /** Wynurzenie wyrwą albo śmierć wszystkich pod wodą. */
  readonly outcome: 'surfaced' | 'defeat';
  /** HP bohaterów na wyjściu (P1, P2). */
  readonly hp: readonly number[];
  /** Złoto ze skrzyń z wraków. */
  readonly gold: number;
}

/** Stan tlenu do HUD-u: P1, a w co-opie P2. */
export interface OxygenHud {
  readonly fraction: number;
  readonly low: boolean;
  readonly drowning: boolean;
}
