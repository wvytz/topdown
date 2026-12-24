import type { MemoryConfig } from '@/systems/Memory';

/**
 * Memory (krok 195): zabójcza próba z płytkami. Kara i nagroda są wspólne dla kategorii (`config/deadlyTrialConfig.ts`).
 * Sekwencja: 4 rundy po 3, 4, 5 i 6 płytek; na każdy krok 2 s (pierwszy krok rundy +1,5 s na dojście).
 */
export const MEMORY_CONFIG: MemoryConfig = {
  enabled: true,
  room: { minWidth: 7, minHeight: 5 },
  grid: { spacings: [3, 2], maxCols: 5, maxRows: 3, minPlates: 6, runes: 15 },
  rounds: { startLength: 3, count: 4 },
  timing: {
    windupMs: 1500,
    showMs: 650,
    showGapMs: 280,
    roundPauseMs: 1100,
    stepWindowMs: 2000,
    firstStepBonusMs: 1500,
    winHoldMs: 1200,
    failHoldMs: 1700,
  },
  // Strefa płytki mniejsza niż kafel (połowa boku 10 px z 16): mijanie płytki bokiem nie liczy się jako krok.
  plateHalf: 10,
  interactRadius: 44,
};

/** Wygląd i napisy (czysto wizualne). */
export const MEMORY_VISUAL = {
  plate: { stone: 0x6b6a60, top: 0x8a8979, dark: 0x3f3e36, rune: 0x4a4940 },
  /** Barwa podświetlenia w pokazie, po dobrym kroku i po porażce. */
  lit: 0xffe27a,
  ok: 0x7dffb0,
  fail: 0xff3a3a,
  /** Barwy właścicieli płytek w co-opie (obwódka i rdzeń podświetlenia). */
  owners: [0x58c8ff, 0xff9a4a] as const,
  /** Pasek czasu na krok nad ołtarzem. */
  timerBar: { width: 38, height: 4, color: 0xffe27a, low: 0xff3a3a },
  shake: { windup: { ms: 700, intensity: 0.0025 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  text: {
    watch: 'ZAPAMIĘTAJ',
    go: 'TERAZ TY!',
    round: (round: number, rounds: number) => `RUNDA ${round}/${rounds}`,
    shock: 'Porażenie!',
    win: 'ZALICZONE!',
    lost: 'POMYŁKA!',
    late: 'ZA WOLNO!',
  },
  colors: { watch: '#ffe27a', go: '#7dffb0', fail: '#ff7a6a', win: '#7dffb0' },
} as const;

/**
 * Runy płytek (krok 195, uwaga właściciela 16.12): 15 różnych znaków 7×7 — każda płytka w pokoju ma własny, a w pokazie
 * podświetla się sama runa, nie cała płytka. `#` to zapalony piksel.
 */
export const MEMORY_RUNES: readonly (readonly string[])[] = [
  ['...#...', '..###..', '.#.#.#.', '...#...', '...#...', '...#...', '...#...'],
  ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  ['...#...', '..#.#..', '.#...#.', '#.....#', '.#...#.', '..#.#..', '...#...'],
  ['#.....#', '#.....#', '#.###.#', '#..#..#', '#.###.#', '#.....#', '#.....#'],
  ['#......', '##.....', '#.#....', '#..#...', '#.#....', '##.....', '#......'],
  ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
  ['#######', '...#...', '...#...', '...#...', '...#...', '...#...', '#######'],
  ['#.....#', '##...##', '#.#.#.#', '#..#..#', '#.....#', '#.....#', '#.....#'],
  ['..#....', '..#....', '..###..', '..#..#.', '..#...#', '..#....', '..#....'],
  ['.#...#.', '.#...#.', '.#...#.', '.#####.', '...#...', '...#...', '...#...'],
  ['###....', '#..#...', '#...#..', '#....#.', '#...#..', '#..#...', '###....'],
  ['...#...', '...#...', '#######', '...#...', '...#...', '..#.#..', '.#...#.'],
  ['#.....#', '.#...#.', '..#.#..', '#######', '..#.#..', '.#...#.', '#.....#'],
  ['..###..', '..#.#..', '###.###', '#.....#', '###.###', '..#.#..', '..###..'],
  ['#.#.#.#', '#.#.#.#', '#.#.#.#', '#######', '...#...', '...#...', '...#...'],
];
