/**
 * Ekran wyboru nagrody za bossa (krok 214): barwy rzadkości, układ i czasy animacji.
 * Czyste dane — rysuje je `ui/RewardDecor.ts`, a scena `RewardScene` tylko składa ekran.
 */

/** Rzadkość karty: im wyżej, tym bogatsza oprawa (relikwia i przemiana mają własne, ruchome ozdoby). */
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
  /** Tło karty. */
  readonly fill: number;
  /** Poświata za ikoną i cząstki. */
  readonly glow: number;
  /** Barwy napisów (CSS) — krótka lista, bo każda barwa to osobna tekstura fontu. */
  readonly title: string;
  readonly subtitle: string;
  readonly footer: string;
  /** Napis stopki karty. */
  readonly footerText: string;
  /** Ozdoby: 0 — brak, 1 — nity i narożniki, 2 — dodatkowo druga ramka, klejnoty i ruchome iskry. */
  readonly richness: 0 | 1 | 2;
  /** Czy po karcie przebiega błysk. */
  readonly shine: boolean;
}

export const REWARD_THEMES: Record<RewardRarity, RewardTheme> = {
  base: {
    ribbon: null,
    accent: 0xa0a0b8,
    light: 0xd8d8ea,
    dark: 0x585870,
    fill: 0x1a1a24,
    glow: 0x8890b8,
    title: '#f1e2a9',
    subtitle: '#b8ab90',
    footer: '#b8ab90',
    footerText: 'przedmiot bazowy',
    richness: 0,
    shine: false,
  },
  effect: {
    ribbon: null,
    accent: 0xd0a040,
    light: 0xf5d98a,
    dark: 0x7a5c20,
    fill: 0x221c12,
    glow: 0xd0a040,
    title: '#f1e2a9',
    subtitle: '#d0b078',
    footer: '#e0b24c',
    footerText: '★ efekt broni',
    richness: 1,
    shine: false,
  },
  development: {
    ribbon: 'KARTA ROZWOJU',
    accent: 0x8affa0,
    light: 0xd0ffd8,
    dark: 0x3a8a50,
    fill: 0x14241a,
    glow: 0x6ae08a,
    title: '#e4ffe8',
    subtitle: '#9be08a',
    footer: '#9be08a',
    footerText: '▲ rozwija twój przedmiot',
    richness: 1,
    shine: false,
  },
  evolution: {
    ribbon: 'PRZEMIANA',
    accent: 0xf5c542,
    light: 0xfff0b0,
    dark: 0x9a7424,
    fill: 0x2a2414,
    glow: 0xf5c542,
    title: '#ffe48a',
    subtitle: '#f5c542',
    footer: '#f5c542',
    footerText: '★ efekt broni',
    richness: 2,
    shine: true,
  },
  relic: {
    ribbon: 'RELIKWIA',
    accent: 0xc8304a,
    light: 0xff8aa0,
    dark: 0x6a1426,
    fill: 0x2a1418,
    glow: 0xff4a68,
    title: '#ffd0d8',
    subtitle: '#ff8aa0',
    footer: '#ff8aa0',
    footerText: '◆ relikwia bossa',
    richness: 2,
    shine: true,
  },
};

export const REWARD_SCREEN = {
  layout: {
    /** Środek rzędu kart (płótno 960×540). */
    cardCenterY: 316,
    headingY: 62,
    hintY: 112,
    pickerY: 136,
    /** Odległość legendy od dołu kart. */
    legendGap: 22,
  },
  /** Wnętrze karty (od górnej krawędzi). */
  card: {
    iconFrameTop: 27,
    iconFrameSize: 62,
    iconCenterY: 58,
    titleTop: 102,
    /** Przerwy między kolejnymi wierszami wnętrza. */
    gap: 5,
    pipsHeight: 14,
    footerHeight: 22,
    /** Ile px wyżej niż w spoczynku unosi się karta pod myszą / padem. */
    hoverLift: 5,
    /** Szerokość łamania opisu (karta minus marginesy). */
    textMargin: 22,
  },
  /** Wejście ekranu (ms). Karty stają się aktywne po `BOSS_REWARD.armDelayMs`. */
  intro: {
    backdropMs: 280,
    headingDelayMs: 80,
    headingMs: 520,
    headingStartScale: 1.7,
    cardDelayMs: 220,
    cardStaggerMs: 110,
    cardRiseMs: 460,
    risePx: 38,
    /** Przygaszenie kart do chwili uaktywnienia (jak dawniej — sygnał „jeszcze nie klikaj”). */
    dimmedAlpha: 0.45,
  },
  /** Po wyborze: wybrana karta błyska, reszta gaśnie, potem gra rusza. */
  pick: { holdMs: 300, popScale: 1.07, othersAlpha: 0.12 },
  /** Promienie światła za kartami. */
  rays: { alpha: 0.075, degPerSec: 2.2, scale: 6, count: 14 },
  /** Cząstki: iskry z dołu ekranu i ozdobne mignięcia przy ikonach. */
  particles: { emberEveryMs: 95, emberLifeMs: [4500, 7500] as const, twinkleEveryMs: 340, glowPulseMs: 1500 },
  /** Błysk przebiegający po karcie przemiany i relikwii: co ile ms, ile trwa, szerokość pasa. */
  shine: { everyMs: 3400, sweepMs: 750, bandWidth: 26, alpha: 0.14 },
  /** Barwy akcentu nagłówka i tła. */
  heading: { text: '#ffe48a', gold: 0xf5c542, goldDark: 0x9a7424, plate: 0x0b0a10, plateAlpha: 0.88 },
} as const;
