/**
 * Świąteczny przelot na ekranie głównym (krok 236, prośba właściciela w Wigilię): Mikołaj z zaprzęgiem
 * i gwiazda betlejemska przelatują na zmianę w tle menu. Widać je tylko w okresie świątecznym.
 * Grafika powstaje w kodzie z siatek znaków — jak reszta ekranu startowego, bez plików.
 */

/** Okres, w którym gra pokazuje przelot: od 1 grudnia do Trzech Króli (włącznie). */
export const HOLIDAY_SEASON = {
  from: { month: 12, day: 1 },
  to: { month: 1, day: 6 },
} as const;

export type HolidayPassKind = 'santa' | 'star';

/** Jeden przelot: skąd, dokąd (px płótna 960×540), jak długo i ile przerwy po nim. */
export interface HolidayPass {
  readonly kind: HolidayPassKind;
  readonly fromX: number;
  readonly toX: number;
  readonly fromY: number;
  readonly toY: number;
  /** Falowanie toru: wychylenie (px) i liczba fal na przelot. */
  readonly amplitude: number;
  readonly waves: number;
  readonly durationMs: number;
  readonly pauseMs: number;
}

export const HOLIDAY_FLYBY: { readonly firstDelayMs: number; readonly passes: readonly HolidayPass[] } = {
  firstDelayMs: 900,
  passes: [
    // Mikołaj leci w prawo, za literami TOP.
    { kind: 'santa', fromX: -140, toX: 1100, fromY: 112, toY: 92, amplitude: 12, waves: 2, durationMs: 11000, pauseMs: 2500 },
    // Gwiazda sunie w lewo i lekko opada; ogon ciągnie się za nią.
    { kind: 'star', fromX: 1000, toX: -220, fromY: 70, toY: 128, amplitude: 0, waves: 0, durationMs: 9000, pauseMs: 3500 },
  ],
};

export const HOLIDAY_COLORS = {
  R: 0xc23a34,
  r: 0x8a2229,
  W: 0xefe8d2,
  S: 0xf4c7a3,
  G: 0xe7b140,
  B: 0x96643f,
  b: 0x684029,
  A: 0xd1b184,
  N: 0xff4a3d,
  K: 0x1b1a22,
  C: 0x4d6b45,
} as const;

/** Sanie z Mikołajem i workiem, przodem w prawo. */
const SLEIGH = [
  '.........WW.............',
  '........RRR.............',
  '.......RRRRR............',
  '.......WWWWW............',
  '..CC...SSKS.............',
  '.CCCC..WWWWW............',
  'CCCCCC.RRWWRR...........',
  'CCCCCCRRRWRRRRR.......G.',
  'rrCCCCRRRRRRRRR......GG.',
  'rrrrrrrrrrrrrrrrrrrrrr..',
  '.rrrrrrrrrrrrrrrrrrrr...',
  '..rGGGGGGGGGGGGGGGGr....',
  '....G.........G.........',
  '.GGGGGGGGGGGGGGGGGGGGGG.',
] as const;

const REINDEER_BODY = [
  '..........A.A...',
  '..........AAA...',
  '...........A.A..',
  '...........AAA..',
  '...........BB...',
  '..........BBKBB.',
  '..........BBBBB.',
  'b.........BB....',
  '.bBBBBBBBBBB....',
  '..BBBBBBBBBB....',
  '..BBBBBBBBB.....',
] as const;

/** Dwie klatki galopu: nogi rozrzucone i zebrane. */
const REINDEER_LEGS = [
  ['..b.b....b.b....', '.b..b....b..b...', 'b...b....b...b..'],
  ['...bb.....bb....', '...bb.....bb....', '...b.b....b.b...'],
] as const;

export const HOLIDAY_SPRITES = {
  /** Piksel rysunku na ekranie. */
  scale: 3,
  frameMs: 160,
  sleigh: SLEIGH,
  reindeer: REINDEER_LEGS.map((legs) => [...REINDEER_BODY, ...legs]),
  /** Położenie części w siatce zaprzęgu: sanie, potem dwa renifery (ostatni prowadzi i ma czerwony nos). */
  sleighAt: { x: 0, y: 2 },
  reindeerAt: [
    { x: 27, y: 0 },
    { x: 43, y: 0 },
  ],
  /** Czerwony nos prowadzącego (w siatce renifera). */
  nose: { x: 15, y: 5 },
  /** Lejce: od przodu sań do szyi prowadzącego. */
  reins: { from: { x: 21, y: 9 }, to: { x: 55, y: 7 } },
} as const;

export const HOLIDAY_TRAIL = {
  santa: { count: 14, stepMs: 120, spread: 7, size: 3 },
  star: { count: 26, stepMs: 75, spread: 3, size: 6 },
  /** Ramiona gwiazdy (w pikselach rysunku): góra i boki, dłuższe dolne, skosy. */
  starRays: { side: 6, bottom: 10, diagonal: 3 },
  glowRadius: 30,
} as const;
