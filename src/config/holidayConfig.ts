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

/** `sleeper` — drugi wariant Mikołaja (krok 238): śpi odchylony do tyłu, a prezenty same wypadają z sań. */
export type HolidayPassKind = 'santa' | 'star' | 'sleeper';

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
    // Śpiący Mikołaj: kołysze się mocniej; tor kończy się daleko za ekranem, żeby prezenty zdążyły dolecieć.
    { kind: 'sleeper', fromX: -140, toX: 1400, fromY: 108, toY: 118, amplitude: 16, waves: 3, durationMs: 13000, pauseMs: 1500 },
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
  /** Pudełka prezentów. */
  E: 0x3f8a52,
  U: 0x4a70b8,
} as const;

/** Płozy i skrzynia sań — wspólne dla obu wariantów. */
const SLEIGH_BASE = [
  'rrrrrrrrrrrrrrrrrrrrrr..',
  '.rrrrrrrrrrrrrrrrrrrr...',
  '..rGGGGGGGGGGGGGGGGr....',
  '....G.........G.........',
  '.GGGGGGGGGGGGGGGGGGGGGG.',
] as const;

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
  ...SLEIGH_BASE,
] as const;

/** Mikołaj śpi: głowa odchylona w tył, czapka zsunięta, zamknięte oko, otwarte usta, buty na przodzie sań. */
const SLEIGH_ASLEEP = [
  '........................',
  '........................',
  '..RRR...................',
  '.RRRRWSSS...............',
  'WW..WSKKSSS.............',
  '....WSSSSKSW............',
  '.CC..WWWWWWWW.......KK..',
  'CCCC..RRWWWRRRRRRR..KKG.',
  'CCCCCRRRRRWRRRRRRRRR.GG.',
  ...SLEIGH_BASE,
] as const;

/** Prezent z kokardą: `P` to barwa pudełka, `G` — wstążka. Koziołkuje — klatki to jego obroty o ćwierć. */
const PRESENT = ['.GG.GG.', '..GGG..', 'PPPGPPP', 'PPPGPPP', 'GGGGGGG', 'PPPGPPP', 'PPPGPPP'] as const;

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
  sleighAsleep: SLEIGH_ASLEEP,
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

/** Śpiący Mikołaj: chrapanie „Z z z” i prezenty wypadające z tyłu sań. */
export const HOLIDAY_SLEEP = {
  /** Skąd lecą literki (w siatce sań) i jak daleko odpływają (px). */
  head: { x: 9, y: 2 },
  zzz: { count: 3, periodMs: 2400, riseX: 26, riseY: 40 },
  letter: ['WWWW', '..W.', '.W..', 'WWWW'],
} as const;

export const HOLIDAY_PRESENTS = {
  box: PRESENT,
  turns: 4,
  /** Barwy pudełek (klucze `HOLIDAY_COLORS`), na zmianę. */
  boxes: ['R', 'E', 'U'],
  firstMs: 900,
  everyMs: 550,
  /** Punkt wypadania względem środka zaprzęgu (px) — tył sań z workiem. */
  from: { x: -80, y: 0 },
  /** Wypadają tylko, gdy sanie są na ekranie. */
  minX: 20,
  maxX: 940,
  /** Ruch (px/ms i px/ms²): lekkie podbicie, potem w dół, wolniej niż sanie. */
  vx: 0.025,
  vy: -0.06,
  gravity: 0.00022,
  floorY: 560,
  tumbleMs: 200,
} as const;

export const HOLIDAY_TRAIL = {
  santa: { count: 14, stepMs: 120, spread: 7, size: 3 },
  star: { count: 26, stepMs: 75, spread: 3, size: 6 },
  /** Ramiona gwiazdy (w pikselach rysunku): góra i boki, dłuższe dolne, skosy. */
  starRays: { side: 6, bottom: 10, diagonal: 3 },
  glowRadius: 30,
} as const;
