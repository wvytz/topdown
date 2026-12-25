import type { SecretRoomConfig } from '@/dungeon/SecretRoom';
import { EnemyType } from '@/core/combatTypes';
import type { ItemDefinition, ItemEffectsConfig, LootScalingConfig, LootTable, StatLimits } from '@/core/lootTypes';
import { ItemId, ItemKind } from '@/core/lootTypes';
import type { ShrineConfig } from '@/systems/Shrine';
import { ITEM_EVOLUTION } from '@/config/itemEvolutionConfig';
import { RELIC_CONFIG } from '@/config/relicConfig';

/**
 * Pula przedmiotów pasywnych (5 bazowych + 7 z efektem) — kumulują się w trakcie runu.
 * Krok 236: kopie to poziomy +1…+5 (limit i liczba miejsc w `ITEM_EVOLUTION`); tablice w `modifiers` to sumy na +1, +2, …
 */
export const ITEM_DEFINITIONS: Readonly<Record<ItemId, ItemDefinition>> = {
  [ItemId.Blade]: {
    id: ItemId.Blade,
    kind: ItemKind.Stat,
    name: 'Ostrze',
    effect: '+3 obrażeń',
    color: 0xd8dce8,
    weight: 10,
    modifiers: { meleeDamage: [3, 6, 9, 11, 13] },
  },
  [ItemId.Heart]: {
    id: ItemId.Heart,
    kind: ItemKind.Stat,
    name: 'Serce',
    effect: '+20 maks. HP',
    color: 0xff5a7a,
    weight: 10,
    modifiers: { maxHp: [20, 40, 60, 75, 90] },
  },
  [ItemId.Boots]: {
    id: ItemId.Boots,
    kind: ItemKind.Stat,
    name: 'Buty',
    effect: '+10% prędkości',
    color: 0x7fd36b,
    weight: 8,
    modifiers: { moveSpeedPct: [0.1, 0.2, 0.3, 0.34, 0.38] },
  },
  [ItemId.Gloves]: {
    id: ItemId.Gloves,
    kind: ItemKind.Stat,
    name: 'Rękawice',
    effect: '+12% tempa ataku',
    color: 0xf0a040,
    weight: 5,
    // Krok 117: tempo zamiast czasu ataku (wcześniej −12% czasu: 5 kopii = ×2 ciosów). Po +3 rośnie już tylko Rozpęd.
    modifiers: { attackSpeedPct: [0.12, 0.24, 0.36] },
  },
  [ItemId.Hourglass]: {
    id: ItemId.Hourglass,
    kind: ItemKind.Stat,
    name: 'Klepsydra',
    effect: '-20% odnowienia dasha',
    color: 0x6ec6ff,
    weight: 5,
    modifiers: { dashCooldownPct: [-0.2, -0.4, -0.5] },
  },

  // Przedmioty z efektem: rzadsze (mniejsza waga), kolejne kopie wzmacniają efekt (ITEM_EFFECTS).
  [ItemId.Shuriken]: {
    id: ItemId.Shuriken,
    kind: ItemKind.Effect,
    name: 'Szuriken',
    effect: 'strzał przebija wroga',
    color: 0xc8d0e0,
    weight: 3,
    modifiers: {},
  },
  [ItemId.ElectricArrow]: {
    id: ItemId.ElectricArrow,
    kind: ItemKind.Effect,
    name: 'Elektryczna strzała',
    // Krok 150: ogłuszenie nie działało na bossach — od 1. kopii piorun przeskakuje z trafionego na sąsiada.
    effect: 'strzał razi piorunem sąsiada i ogłusza',
    color: 0xfff06a,
    weight: 3,
    modifiers: {},
  },
  [ItemId.FireFist]: {
    id: ItemId.FireFist,
    kind: ItemKind.Effect,
    name: 'Ognista pięść',
    effect: 'cios podpala',
    color: 0xff6a2a,
    weight: 3,
    modifiers: {},
  },
  [ItemId.Quiver]: {
    id: ItemId.Quiver,
    kind: ItemKind.Effect,
    name: 'Kołczan',
    effect: '+1 ładunek strzału',
    color: 0xb07a40,
    weight: 3,
    modifiers: { rangedCharges: [1, 2, 3] },
  },
  [ItemId.VampireFang]: {
    id: ItemId.VampireFang,
    kind: ItemKind.Effect,
    name: 'Wampirzy kieł',
    effect: 'trafiony cios leczy',
    color: 0xb0203a,
    weight: 3,
    modifiers: {},
  },
  [ItemId.StormDash]: {
    id: ItemId.StormDash,
    kind: ItemKind.Effect,
    name: 'Burzowy pęd',
    effect: 'dash rani wrogów',
    color: 0x9a86ff,
    weight: 3,
    modifiers: {},
  },
  [ItemId.FrostShard]: {
    id: ItemId.FrostShard,
    kind: ItemKind.Effect,
    name: 'Lodowy odłamek',
    effect: 'strzał spowalnia',
    color: 0xa8f0ff,
    weight: 3,
    modifiers: {},
  },

  // Krok 170: relikwie bossów (decyzja właściciela 4a) — waga 0: tylko z karty za swojego bossa.
  [ItemId.SlimeCrown]: {
    id: ItemId.SlimeCrown,
    kind: ItemKind.Relic,
    name: 'Korona Szlamu',
    effect: 'co 8 s jedno trafienie zadaje ci połowę obrażeń',
    color: 0x9a5ad8,
    weight: 0,
    modifiers: {},
  },
  [ItemId.SpiderSilk]: {
    id: ItemId.SpiderSilk,
    kind: ItemKind.Relic,
    name: 'Pajęczy jedwab',
    effect: 'każde trafienie oplątuje: wróg −30% szybkości na 2 s',
    color: 0xe8e4f0,
    weight: 0,
    modifiers: {},
  },
  [ItemId.DevourerTooth]: {
    id: ItemId.DevourerTooth,
    kind: ItemKind.Relic,
    name: 'Ząb Pożeracza',
    effect: 'zabity wróg leczy 3 HP',
    color: 0x8fbf5a,
    weight: 0,
    modifiers: {},
  },
  [ItemId.HeadsmanAxe]: {
    id: ItemId.HeadsmanAxe,
    kind: ItemKind.Relic,
    // Krok 182: Kata Otchłani zastąpił Palacz — ta sama relikwia, nowa nazwa.
    name: 'Pogrzebacz Palacza',
    effect: 'wróg poniżej 20% HP ginie od trafienia (bossowie nie)',
    color: 0xd23a3a,
    weight: 0,
    modifiers: {},
  },
  [ItemId.BaronPipe]: {
    id: ItemId.BaronPipe,
    kind: ItemKind.Relic,
    name: 'Fajka Barona',
    effect: 'pasek mocy (R) ładuje się 2× szybciej',
    color: 0x9a8f84,
    weight: 0,
    modifiers: {},
  },
  [ItemId.WetMop]: {
    id: ItemId.WetMop,
    kind: ItemKind.Relic,
    name: 'Mokry mop',
    effect: '+1 ładunek dasha',
    color: 0x5ab8d8,
    weight: 0,
    modifiers: {},
  },
  [ItemId.StorkFeather]: {
    id: ItemId.StorkFeather,
    kind: ItemKind.Relic,
    name: 'Bocianie pióro',
    effect: '+15% prędkości i +10% tempa ataku',
    color: 0xf0ece0,
    weight: 0,
    modifiers: { moveSpeedPct: [0.15], attackSpeedPct: [0.1] },
  },
};

/** Siła efektów przedmiotów na poziomach +1, +2, … (krok 236; ostatnia wartość zostaje dla wyższych). */
export const ITEM_EFFECTS: ItemEffectsConfig = {
  shuriken: { pierce: [1, 2, 3, 4, 5] },
  electricArrow: { stunMs: [900, 1200, 1500] },
  // Krok 93: przyrost kolejnych poziomów maleje — tyknięcie 3 / 5 / 6 / 7 / 7 (wcześniej liniowo do 11).
  fireFist: { tickDamage: [3, 5, 6, 7, 7], tickMs: 500, durationMs: 2000 },
  // Krok 93: malejący przyrost i sufit 4% maks. HP/s.
  // Krok 117 (ocena właściciela: kieł to „jedyny słuszny wybór”): leczenie 2 / 3 / 4 / 4 raz na 1 s
  // (wcześniej 2 / 4 / 5 / 6 co 0,7 s), a sufit liczony od bazowego HP bohatera, więc Serca go nie podnoszą:
  // barbarzyńca 4 HP/s, łucznik 3,4, Czarodziejka 3 (wcześniej barbarzyńca z 260 HP — 10,4 HP/s).
  vampireFang: { heal: [2, 3, 4], maxHpPctPerSec: 0.04, cooldownMs: 1000 },
  stormDash: { damage: [10, 16, 22, 26, 30] },
  frostShard: { slowPct: [0.4, 0.5, 0.6, 0.65, 0.7], durationMs: 1500 },
  evolution: ITEM_EVOLUTION,
  relics: RELIC_CONFIG,
};

/** Pula łupów, kart i kapliczki — bez relikwii (krok 170: relikwia tylko z karty za swojego bossa). */
export const ITEM_POOL: readonly ItemDefinition[] = Object.values(ITEM_DEFINITIONS).filter((item) => item.kind !== ItemKind.Relic);

/** Wszystkie przedmioty z relikwiami (sloty HUD, opisy). */
export const ALL_ITEMS: readonly ItemDefinition[] = Object.values(ITEM_DEFINITIONS);

export const STAT_LIMITS: StatLimits = {
  /** Cooldowny nie spadną poniżej 50% bazowych. */
  minCooldownMultiplier: 0.5,
  /** Krok 117: Rękawice maks. +60% tempa ataku (5 kopii); szał barbarzyńcy ×0,8 dochodzi do 50% bazowego czasu. */
  maxAttackSpeedBonus: 0.6,
  /** Prędkość ruchu maks. +60%. */
  maxMoveSpeedMultiplier: 1.6,
  /** Kołczany: maks. 6 ładunków strzału. */
  maxRangedCharges: 6,
};

/**
 * Krok 212 (uwaga właściciela 21.12: „31 przedmiotów to przesada”): szanse na przedmiot z wroga o połowę niższe
 * (wcześniej 4–6%); elity — `ELITE_CONFIG.loot.itemChance`. Budżet źródeł dodatkowych: `config/itemBudgetConfig.ts`.
 */
export const ENEMY_LOOT: Readonly<Record<EnemyType, LootTable>> = {
  [EnemyType.Rusher]: {
    gold: { min: 1, max: 3 },
    goldChance: 0.8,
    healthChance: 0.12,
    healthAmount: 15,
    itemChance: 0.02,
  },
  [EnemyType.Kiter]: {
    gold: { min: 2, max: 4 },
    goldChance: 0.8,
    healthChance: 0.12,
    healthAmount: 15,
    itemChance: 0.025,
  },
  // Czyhacz (krok 123): nagroda za ryzyko zasadzki — zawsze złoto, więcej niż u gniazda.
  [EnemyType.Lurker]: {
    gold: { min: 4, max: 7 },
    goldChance: 1,
    healthChance: 0.15,
    healthAmount: 15,
    itemChance: 0.03,
  },
  // Galareta (krok 246): dodatkowy wróg — trochę złota, bez przedmiotów (budżet przedmiotów z kroku 212).
  [EnemyType.Jelly]: {
    gold: { min: 1, max: 3 },
    goldChance: 0.6,
    healthChance: 0.08,
    healthAmount: 15,
    itemChance: 0,
  },
  // Gniazdownik (krok 122): nagroda za wybicie gniazda — trochę więcej złota; czerwie nie mają łupu.
  [EnemyType.Nester]: {
    gold: { min: 3, max: 5 },
    goldChance: 0.9,
    healthChance: 0.12,
    healthAmount: 15,
    itemChance: 0.025,
  },
};

/** Boss: zawsze złoto i mikstura. Przedmiot gracz wybiera z kart (BOSS_REWARD), więc nie wypada na ziemię. */
export const BOSS_LOOT: LootTable = {
  gold: { min: 15, max: 25 },
  goldChance: 1,
  healthChance: 1,
  healthAmount: 30,
  itemChance: 0,
};

/** Nagroda za bossa: wybór 1 z tylu kart przedmiotów (różnych, losowanych z wagami z całej puli). */
export const BOSS_REWARD = {
  choices: 3,
  /** Karty są nieaktywne przez ten czas (ms) — chroni przed przypadkowym wyborem klikiem z walki. */
  armDelayMs: 900,
} as const;

export const LOOT_SCALING: LootScalingConfig = {
  goldPerFloor: 0.2,
};

/** Krok 236: złoto zamiast przedmiotu, którego nikt nie może już wziąć i nie ma czego ulepszać (rośnie z piętrem jak łupy). */
export const ITEM_OVERFLOW_GOLD = 10;

/**
 * Kapliczka: ofiara złota (= wyniku) w zamian za losowy bonus z puli przedmiotów.
 * Piętro 1 daje ~30 złota, więc ofiara to wyraźny, ale nie miażdżący koszt.
 */
export const SHRINE_CONFIG: ShrineConfig = {
  baseCost: 15,
  costPerFloor: 0.3,
  interactRadius: 40,
};

/** Ile wyników trzymamy i ile pokazujemy na podium. */
export const HIGHSCORE_CONFIG = {
  maxEntries: 50,
  /** Krok 89: testowo 5 (wcześniej 3) — czeka na ocenę właściciela. */
  podiumSize: 5,
  /** Limit czasu jednego zapytania do wspólnej listy; po nim zostaje lista lokalna. */
  remoteTimeoutMs: 5000,
  /** Ile niewysłanych wyników trzymamy w kolejce, gdy brak sieci. */
  maxOutbox: 20,
  /** Najdłuższe imię gracza na tablicy wyników. */
  nameMaxLength: 12,
} as const;

/**
 * Tablice wyników (krok 91a): wspinaczka i osobna tablica aren bossów — klucze magazynu i trasy workera.
 * `seenKey` (krok 94): ostatnio oglądane miejsce własnego rekordu na ekranie startowym.
 *
 * Wersja klucza (`vN`) podbijamy przy resecie tablic (krok 202, 20.12.2026: v1 → v2): stare lokalne rekordy,
 * kolejka niewysłanych wyników i zapamiętane miejsca nie trafiają wtedy na wyczyszczoną wspólną tablicę.
 * Klucze poprzednich wersji — `HIGHSCORE_LEGACY_KEYS` — gra kasuje przy starcie (z przyrostkiem `.mobile` też).
 */
export const HIGHSCORE_BOARDS = {
  tower: {
    storageKey: 'tower-crawler.highscores.v2',
    outboxKey: 'tower-crawler.highscores.outbox.v2',
    seenKey: 'tower-crawler.highscores.seen.v2',
    path: '/scores',
  },
  arenas: {
    storageKey: 'tower-crawler.arena-highscores.v2',
    outboxKey: 'tower-crawler.arena-highscores.outbox.v2',
    seenKey: 'tower-crawler.arena-highscores.seen.v2',
    path: '/arena-scores',
  },
  /** Co-op (etap C7, decyzja właściciela: osobna tablica): wynik drużyny = wspólne złoto w chwili śmierci obu. */
  coop: {
    storageKey: 'tower-crawler.coop-highscores.v2',
    outboxKey: 'tower-crawler.coop-highscores.outbox.v2',
    seenKey: 'tower-crawler.coop-highscores.seen.v2',
    path: '/coop-scores',
  },
} as const;

export type HighscoreBoardId = keyof typeof HIGHSCORE_BOARDS;

/** Klucze magazynu sprzed resetu tablic (v1), do usunięcia z przeglądarki gracza. */
export const HIGHSCORE_LEGACY_KEYS: readonly string[] = [
  'highscores',
  'arena-highscores',
  'coop-highscores',
].flatMap((board) => [`tower-crawler.${board}.v1`, `tower-crawler.${board}.outbox.v1`, `tower-crawler.${board}.seen.v1`]);

export const PICKUP_CONFIG = {
  /** Z tej odległości mikstury i przedmioty same lecą do gracza. */
  magnetRadius: 80,
  magnetSpeed: 340,
  /** Odległość zebrania (środek–środek). */
  collectRadius: 18,
  /** Chwila po wypadnięciu, zanim łup da się zebrać — widać „rozsypanie”. */
  collectDelayMs: 300,
  scatterSpeed: 120,
  /** Ile monet maksymalnie wypada z jednej kwoty złota. */
  maxCoinsPerDrop: 5,
  /**
   * Krok 143 (ocena właściciela: „dlaczego mam się cofać po coiny?”): złoto po rozsypaniu samo leci do najbliższego
   * żywego bohatera z każdej odległości i przez ściany, coraz szybciej. Mikstury i przedmioty zostają na ziemi.
   */
  goldHoming: { startSpeed: 160, acceleration: 1600, maxSpeed: 900 },
} as const;

/**
 * Ukryta komnata za areną (krok 46): widać ją z 2 kafli; jeden kokon z losowym przedmiotem. Od kroku U4f kokony
 * stoją na piedestałach skarbca (wielki + 1–2 pary, czyli 3–5 kokonów; było 4–6) — `config/spiderVaultConfig.ts`.
 */
export const SECRET_ROOM_CONFIG: SecretRoomConfig = {
  revealRadius: 2,
};

/** Urny i skrzynie w ruinach (krok 48): drobne złoto, rzadko mała mikstura, bez przedmiotów. */
export const BREAKABLE_LOOT: LootTable = {
  gold: { min: 1, max: 2 },
  goldChance: 0.6,
  healthChance: 0.06,
  healthAmount: 10,
  itemChance: 0,
};
