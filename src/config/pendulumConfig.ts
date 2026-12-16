import type { PendulumConfig } from '@/systems/Pendulums';

/**
 * Wahadła (krok 199): zabójcza próba rytmu. Kara i nagroda są wspólne dla kategorii (`config/deadlyTrialConfig.ts`).
 * Pokój 9–10 kafli długości mieści 3 pasy co 64 px (belka 16 px + ciało 14 px zostawia ok. 34 px wolnej posadzki
 * między pasami). Okres kołysania spada z 3,0 do 1,75 s przez 24 s od startu — „narastający rytm”.
 */
export const PENDULUM_CONFIG: PendulumConfig = {
  enabled: true,
  room: { minLength: 9, minAcross: 5 },
  lanes: { min: 3, max: 4, pitchPx: 64, edgeClearPx: 14, minSliverPx: 38 },
  blade: { halfU: 8, pendulumFraction: 0.5, scytheFraction: 0.64 },
  heroRadius: 7,
  tempo: { periodStartMs: 3000, periodEndMs: 1750, rampMs: 24000 },
  phaseOffsets: [0, 0.5, 0.25, 0.75],
  timing: { windupMs: 1800, winHoldMs: 1200, failHoldMs: 1700 },
  plate: { radius: 14, holdMs: 2000, resumeAtMs: 1000, rechargePerMs: 0.6 },
  interactRadius: 44,
  bot: { minSpeed: 140, maxSpeed: 260, reactMs: 120, stepMs: 30, marginPx: 3 },
};

/** Wygląd i napisy (czysto wizualne). */
export const PENDULUM_VISUAL = {
  /** Belka: stal, krawędź ostrza, uchwyt; „kosa” ma dodatkowy hak na końcu. */
  blade: { steel: 0xc9ced3, edge: 0xffffff, dark: 0x4a4f55, handle: 0x5a4636, hook: 0xe6e9ec },
  /** Szyna zawieszenia: belka pod sufitem biegnąca wzdłuż pasa, oraz uchwyty przy ścianach. */
  rail: { fill: 0x3b3a33, edge: 0x6b6a60 },
  /** Strefa śmierci pod belką (podłoga) i pasy ostrzegawcze, które pulsują w rytmie. */
  danger: { color: 0xff3a3a, zoneAlpha: 0.2, stripBase: 0.07, stripPulse: 0.16, beatFlashMs: 260 },
  /** Płytka wstrzymania (co-op) i znacznik wstrzymanego pasa. */
  plate: { stone: 0x6b6a60, top: 0x8a8979, ready: 0x58c8ff, locked: 0x555a66, held: 0xaee8ff },
  /** Meta: zielona poświata i strzałka. */
  goal: { color: 0x7dffb0, stone: 0x77766b },
  shake: { windup: { ms: 800, intensity: 0.0025 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  text: {
    go: 'NA DRUGĄ STRONĘ!',
    shock: 'Cięcie!',
    win: 'ZALICZONE!',
    lost: 'ŚCIĘTY!',
    hold: 'WSTRZYMANE',
  },
  colors: { go: '#7dffb0', fail: '#ff7a6a', win: '#7dffb0', hold: '#aee8ff' },
} as const;
