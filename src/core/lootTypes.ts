/** Typy domenowe łupów i postępu runu — czyste dane, bez zależności od Phasera. */
import type { IntRange } from '@/core/dungeonTypes';
import type { HeroId } from '@/core/heroTypes';
import type { RunMode } from '@/core/runMode';

export enum PickupKind {
  Gold = 'gold',
  Health = 'health',
  Item = 'item',
}

export enum ItemId {
  Blade = 'blade',
  Heart = 'heart',
  Boots = 'boots',
  Gloves = 'gloves',
  Hourglass = 'hourglass',
  // Przedmioty z efektem broni (rzadsze).
  Shuriken = 'shuriken',
  ElectricArrow = 'electric-arrow',
  FireFist = 'fire-fist',
  Quiver = 'quiver',
  VampireFang = 'vampire-fang',
  StormDash = 'storm-dash',
  FrostShard = 'frost-shard',
  // Krok 170: relikwie bossów — po jednej na bossa kręgu, tylko z karty za tego bossa (decyzja właściciela 4a).
  SlimeCrown = 'slime-crown',
  SpiderSilk = 'spider-silk',
  DevourerTooth = 'devourer-tooth',
  HeadsmanAxe = 'headsman-axe',
  BaronPipe = 'baron-pipe',
  WetMop = 'wet-mop',
  StorkFeather = 'stork-feather',
}

/** Forma ikony przedmiotu (krok 220): 1 = pierwsza kopia, 2 = druga (więcej detali), 3 = przemiana. */
export type ItemIconTier = 1 | 2 | 3;

export enum ItemKind {
  /** Zmienia liczby (HP, obrażenia, cooldowny). */
  Stat = 'stat',
  /** Dodaje efekt broni (przebicie, podpalenie, ogłuszenie…). Kolejne kopie go wzmacniają. */
  Effect = 'effect',
  /** Krok 170: relikwia bossa — jedna sztuka, tylko z karty za bossa (nie z łupów ani kapliczki). */
  Relic = 'relic',
}

/**
 * Modyfikatory statystyk gracza. Wartości procentowe są ułamkami (0.1 = +10%).
 * Ujemny procent cooldownu = szybciej. Tempo ataku (krok 117) to dodatni procent szybkości: +0,12 = 12% więcej ciosów.
 */
export interface StatModifiers {
  readonly maxHp: number;
  readonly meleeDamage: number;
  readonly moveSpeedPct: number;
  readonly attackSpeedPct: number;
  readonly dashCooldownPct: number;
  /** Dodatkowe ładunki strzału. */
  readonly rangedCharges: number;
}

/**
 * Krok 236: modyfikatory przedmiotu według poziomu — kolejne wartości to suma na +1, +2, …; poziom powyżej
 * długości tablicy trzyma ostatnią (relikwie mają jedną).
 */
export type ItemModifiers = Partial<Record<keyof StatModifiers, readonly number[]>>;

export interface ItemDefinition {
  readonly id: ItemId;
  readonly kind: ItemKind;
  readonly name: string;
  /** Krótki opis efektu do HUD, np. „+3 obrażeń”. */
  readonly effect: string;
  readonly color: number;
  /** Waga losowania — im większa, tym częściej wypada. */
  readonly weight: number;
  readonly modifiers: ItemModifiers;
}

export type LootDrop =
  | { readonly kind: PickupKind.Gold; readonly amount: number }
  | { readonly kind: PickupKind.Health; readonly amount: number }
  | { readonly kind: PickupKind.Item; readonly itemId: ItemId };

export interface LootTable {
  readonly gold: IntRange;
  readonly goldChance: number;
  readonly healthChance: number;
  readonly healthAmount: number;
  readonly itemChance: number;
}

export interface LootScalingConfig {
  /** Przyrost złota na piętro powyżej pierwszego (0.2 = +20%). */
  readonly goldPerFloor: number;
}

/** Granice, w których mieszczą się statystyki niezależnie od liczby przedmiotów. */
export interface StatLimits {
  readonly minCooldownMultiplier: number;
  /** Krok 117: tempo ataku z przedmiotów najwyżej +tyle (0,6 = +60%, czas ataku ≥ 1/1,6 bazowego). */
  readonly maxAttackSpeedBonus: number;
  readonly maxMoveSpeedMultiplier: number;
  readonly maxRangedCharges: number;
}

/**
 * Siła efektów przedmiotów według poziomu (krok 236): tablice to wartości na +1, +2, …; ostatnia zostaje dla wyższych.
 * Liczby trzymamy w config/lootConfig.ts.
 */
export interface ItemEffectsConfig {
  readonly shuriken: { readonly pierce: readonly number[] };
  readonly electricArrow: { readonly stunMs: readonly number[] };
  readonly fireFist: {
    readonly tickDamage: readonly number[];
    readonly tickMs: number;
    readonly durationMs: number;
  };
  readonly vampireFang: {
    readonly heal: readonly number[];
    /** Krok 93: kieł leczy najwyżej tyle maks. HP na sekundę (0,04 = 4%); od kroku 117 bazowego HP bohatera. */
    readonly maxHpPctPerSec: number;
    /** Leczenie najwyżej raz na tyle ms — bez tego szybkie ciosy dają ogromną regenerację. */
    readonly cooldownMs: number;
  };
  readonly stormDash: { readonly damage: readonly number[] };
  /** Krok 150: przemiany przedmiotów (3. kopia), limity kopii i łańcuch pioruna. */
  readonly evolution: ItemEvolutionConfig;
  readonly frostShard: {
    readonly slowPct: readonly number[];
    readonly durationMs: number;
  };
  /** Krok 170: relikwie bossów. */
  readonly relics: RelicConfig;
}

/** Krok 170: liczby relikwii bossów (`config/relicConfig.ts`). */
export interface RelicConfig {
  /** Relikwia bossa danego piętra kręgu (1–7). */
  readonly byFloorInLoop: Readonly<Record<number, ItemId>>;
  /** Relikwie bez żadnego efektu na arenach bossów (tam są tylko bossowie i ich pomocnicy) — karta ich tam nie oferuje. */
  readonly inertInArenas: readonly ItemId[];
  /** Korona Szlamu: co `cooldownMs` jedno trafienie w bohatera zadaje `damageMultiplier` obrażeń. */
  readonly slimeCrown: { readonly cooldownMs: number; readonly damageMultiplier: number };
  /** Pajęczy jedwab: każde trafienie spowalnia wroga. */
  readonly spiderSilk: { readonly slowPct: number; readonly durationMs: number };
  /** Ząb Pożeracza: zabity wróg leczy. */
  readonly devourerTooth: { readonly heal: number };
  /** Topór Kata: zwykły wróg poniżej tej części HP ginie od trafienia (bossowie nie). */
  readonly headsmanAxe: { readonly executeBelowPct: number };
  /** Fajka Barona: mnożnik ładowania paska mocy z czasem. */
  readonly baronPipe: { readonly passiveMultiplier: number };
  /** Mokry mop: dodatkowe ładunki dasha. */
  readonly wetMop: { readonly extraDashCharges: number };
}

/** Stan runu przenoszony między piętrami (przez restart sceny). */
export interface RunSnapshot {
  /** Bohater wybrany na cały run (krok 37). */
  readonly hero: HeroId;
  readonly gold: number;
  readonly items: readonly ItemId[];
  /** null = pełne HP (początek runu). */
  readonly hp: number | null;
  /** Run testowy (start z `?floor=`/`?seed=`, krok 41g): wynik nie trafia na tablicę. */
  readonly practice?: boolean;
  /** Tryb gry (krok 90); brak = wspinaczka. */
  readonly mode?: RunMode;
  /** Run wczytany z ręcznego slotu zapisu (krok 91): wynik nie trafia na tablicę. */
  readonly fromSave?: boolean;
  /** Wybór piętra (krok 91): piętro startowe — R po śmierci zaczyna od niego. */
  readonly startFloor?: number;
  /** Czas gry od początku runu w ms (krok 247); brak = run sprzed pomiaru, czasu nie pokazujemy. */
  readonly timeMs?: number;
}

/** Krok 150: opis przemiany przedmiotu na kartach i w HUD. */
export interface ItemEvolutionText {
  /** Nazwa po przemianie, np. „Iskrownik”. */
  readonly name: string;
  /** Co daje przemiana — tekst karty „PRZEMIANA”. */
  readonly effect: string;
  /** Co daje poziom +2 (krok 236); brak = to samo co +1 (`ItemDefinition.effect`). */
  readonly next?: string;
  /** Co daje każdy poziom po przemianie (+4, +5). */
  readonly after: string;
}

/**
 * Krok 150 (decyzja właściciela): 3. kopia przedmiotu to przemiana — nowa mechanika zamiast samej liczby.
 * Krok 236 (decyzja właściciela 24.12): kopie to poziomy +1…+5, a bohater nosi najwyżej `slots` różnych przedmiotów.
 * Tablice po przemianie zaczynają się od +3 (indeks 0), ostatnia wartość zostaje dla wyższych.
 * Liczby w `config/itemEvolutionConfig.ts`.
 */
export interface ItemEvolutionConfig {
  /** Poziom, który przemienia przedmiot. */
  readonly copies: number;
  /** Najwyższy poziom przedmiotu; dalsze kopie nic nie dają i nie są proponowane. */
  readonly maxLevel: number;
  /** Ile różnych przedmiotów (bez relikwii) bohater może nosić naraz. */
  readonly slots: number;
  /** Przedmiot bez wpisu nie ma przemiany. */
  readonly items: Readonly<Partial<Record<ItemId, ItemEvolutionText>>>;
  readonly heart: { readonly bonusMaxHp: number };
  /** Elektryczna strzała (kopie 1–2 i dalej): łańcuch pioruna z trafionego celu. */
  readonly chain: { readonly range: number; readonly damageFraction: number; readonly targetsPerCopy: number; readonly maxTargets: number };
  readonly sparker: {
    readonly intervalMs: readonly number[];
    readonly range: number;
    readonly damage: number;
    readonly chains: number;
    readonly chainRange: number;
  };
  readonly bladeWave: {
    readonly every: number;
    readonly damageFraction: number;
    readonly speed: number;
    readonly lifetimeMs: number;
    readonly radius: number;
    readonly knockback: number;
  };
  readonly attackRamp: { readonly stepPct: number; readonly steps: number; readonly stepEveryMs: readonly number[]; readonly resetAfterMs: number };
  /** Pętla czasu; `guardAfterMs` — nietykalność jeszcze przez tyle po dashu. */
  readonly hourglass: { readonly dashCharges: number; readonly guardAfterMs: readonly number[] };
  readonly ricochet: { readonly bounces: number; readonly extraLifetimeMs: number };
  readonly pyre: { readonly radius: number; readonly damage: readonly number[] };
  readonly quiver: {
    readonly rechargeMultiplier: number;
    readonly twinSpreadDeg: number;
    readonly extraOrbs: number;
    readonly extraVolleyArrows: number;
    /** Mnożnik obrażeń strzału z ładunku (łuk: salwa, Czarodziejka: kula, barbarzyńca: strzał PPM). */
    readonly chargedDamage: readonly number[];
  };
  readonly bloodShield: { readonly maxBaseHpPct: readonly number[] };
  readonly stormTrail: { readonly durationMs: number; readonly tickMs: number; readonly radius: number; readonly damageFraction: number; readonly spacing: number };
  /** Krok U8c, Rozdeptanie (Buty ×3): dash przez wrogów rani i odrzuca na boki. */
  readonly stomp: { readonly damage: readonly number[]; readonly knockback: number; readonly radiusBonus: number };
  readonly frost: { readonly freezeMs: number; readonly shatterRadius: number; readonly shatterSlow: { readonly pct: number; readonly durationMs: number } };
}
