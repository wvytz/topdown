/**
 * Ekran wyboru nagrody za bossa (krok 216): barwy rzadkości, układ i czasy animacji.
 * Czyste dane — rysuje je `ui/RewardDecor.ts`, a scena `RewardScene` tylko składa ekran.
 */

/** Rzadkość karty: barwa obwódki i akcentów. Surowo: żadnych ruchomych ozdób ani poświat (decyzja właściciela 21.12). */
export type RewardRarity = 'base' | 'effect' | 'development' | 'evolution' | 'relic';

export interface RewardTheme {
  /** Wstążka u góry karty (null — brak). */
  readonly ribbon: string | null;
  /** Ramka, rogi, kropki. */
  readonly accent: number;
  /** Jasny odcień akcentu (rogi, błysk, nity). */
  readonly light: number;
  /** Ciemny odcień akcentu (wewnętrzna ramka, cień pod ikoną). */
  readonly dark: number;
  /** Tło karty: bardzo ciemne, z lekkim odcieniem rzadkości — kolor jest motywem przewodnim (obwódki, klejnoty, nagłówek), nie wypełnieniem. */
  readonly fill: number;
  /** Barwy napisów (CSS) — krótka lista, bo każda barwa to osobna tekstura fontu. */
  readonly title: string;
  readonly subtitle: string;
  readonly footer: string;
  /** Napis stopki karty. */
  readonly footerText: string;
  /** Oprawa: 0 — goła ramka, 1 — dodatkowo wewnętrzna linia i narożniki. */
  readonly richness: 0 | 1;
}

export const REWARD_THEMES: Record<RewardRarity, RewardTheme> = {
  base: {
    ribbon: null,
    accent: 0x8a8a98,
    light: 0xb8b8c4,
    dark: 0x4a4a5c,
    fill: 0x101016,
    title: '#f1e2a9',
    subtitle: '#b8ab90',
    footer: '#b8ab90',
    footerText: 'przedmiot bazowy',
    richness: 0,
  },
  effect: {
    ribbon: null,
    accent: 0xa88a48,
    light: 0xd0b878,
    dark: 0x5c4a24,
    fill: 0x14110b,
    title: '#f1e2a9',
    subtitle: '#c0a878',
    footer: '#c8a860',
    footerText: '★ efekt broni',
    richness: 1,
  },
  development: {
    ribbon: 'KARTA ROZWOJU',
    accent: 0x6aa07a,
    light: 0xa0cca8,
    dark: 0x335a40,
    fill: 0x0b130e,
    title: '#dcefe0',
    subtitle: '#9cc890',
    footer: '#9cc890',
    footerText: '▲ rozwija twój przedmiot',
    richness: 1,
  },
  evolution: {
    ribbon: 'PRZEMIANA',
    accent: 0xb89a44,
    light: 0xdcc27c,
    dark: 0x6a5420,
    fill: 0x15120a,
    title: '#eadca8',
    subtitle: '#d8be6a',
    footer: '#d8be6a',
    footerText: '★ efekt broni',
    richness: 1,
  },
  relic: {
    ribbon: 'RELIKWIA',
    accent: 0xa03a48,
    light: 0xd08090,
    dark: 0x5a1c28,
    fill: 0x170b10,
    title: '#ecd0d4',
    subtitle: '#d89aa6',
    footer: '#d89aa6',
    footerText: '◆ relikwia bossa',
    richness: 1,
  },
};

/** Iskry na ikonie przemiany (barwa jak `EVOLVED_SPARK` w `tools/loot_sprites.py`) znikają z karty nagrody. */
export const EVOLVED_SPARKLE = { color: [232, 250, 255] as const, cornerSize: 4 } as const;

export const REWARD_SCREEN = {
  layout: {
    /** Środek rzędu kart (płótno 960×540). */
    cardCenterY: 316,
    headingY: 56,
    hintY: 112,
    pickerY: 136,
    /** Krok 247: czas walki pod „kto wybiera” (co-op); w grze solo stoi na jego miejscu. */
    bossTimeGap: 15,
    /** Odległość legendy od dołu kart. */
    legendGap: 22,
  },
  /** Wnętrze karty (od górnej krawędzi). */
  card: {
    iconFrameTop: 27,
    iconFrameSize: 90,
    iconCenterY: 72,
    titleTop: 124,
    /** Przerwy między kolejnymi wierszami wnętrza. */
    gap: 5,
    pipsHeight: 14,
    footerHeight: 22,
    /** Ile pyłków (pojedynczych pikseli) rozsypanych po tle karty. */
    dust: 70,
    /** Ile px wyżej niż w spoczynku unosi się karta pod myszą / padem. */
    hoverLift: 3,
    /** Szerokość łamania opisu (karta minus marginesy). */
    textMargin: 22,
  },
  /** Wejście ekranu (ms). Karty stają się aktywne po `BOSS_REWARD.armDelayMs`. */
  intro: {
    backdropMs: 200,
    headingDelayMs: 40,
    headingMs: 260,
    cardDelayMs: 120,
    cardStaggerMs: 70,
    cardRiseMs: 300,
    risePx: 14,
    /** Przygaszenie kart do chwili uaktywnienia (jak dawniej — sygnał „jeszcze nie klikaj”). */
    dimmedAlpha: 0.45,
  },
  /**
   * Podgląd przemiany na karcie (krok 229, prośba właściciela 24.12: „jako element karty, tam wirować i ewoluować”;
   * zastępuje pełnoekranową animację z kroku 219): pętla stara forma → obrót → nowa forma → powrót.
   */
  preview: {
    restOldMs: 800,
    spinUpMs: 1000,
    spinDownMs: 750,
    restNewMs: 1400,
    fadeBackMs: 350,
    spinUpHalfTurns: 4.5,
    spinDownHalfTurns: 3.5,
    ringMs: 500,
  },
  previewLook: {
    /** Poświata wokół ikony — przygaszona, w granicach cokołu (krążki od zewnętrznego). */
    halo: [
      { radius: 43, alpha: 0.07 },
      { radius: 35, alpha: 0.08 },
      { radius: 26, alpha: 0.1 },
    ] as readonly { readonly radius: number; readonly alpha: number }[],
    ring: { from: 14, to: 44, alpha: 0.7 },
    /** Barwa ikony oglądanej „od tyłu” w obrocie. */
    backTint: 0x8c8c8c,
    /** Najmniejsza szerokość ikony na kancie. */
    edgeWidth: 0.06,
    /** Po wybraniu karty przemiany: przyspieszenie ostatniego obrotu i postój na nowej formie przed powrotem do gry. */
    commitSpeed: 1.4,
    commitHoldMs: 600,
  },
  /** Po wyborze zwykłej karty: wybrana karta zostaje, reszta gaśnie, potem gra rusza. */
  pick: { holdMs: 180, othersAlpha: 0.12 },
  /** Nagłówek: kostna barwa napisu i linia pod nim. */
  heading: { text: '#d8ccb0', rule: 0x6a6458 },
} as const;
