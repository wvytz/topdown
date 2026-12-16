import type { LightTrialConfig } from '@/systems/LightTrial';

/**
 * Pochodnie (krok 197): zabójcza próba światła. Kara i nagroda są wspólne dla kategorii (`config/deadlyTrialConfig.ts`).
 * Czas palenia wynika z szacunku okrążenia: pochodnia pali się ok. 1,6× tyle, ile zajmuje idealne okrążenie w tempie
 * 170 px/s (w pokoju 9×8 to ok. 1,5 s, więc ok. 2,4 s palenia: trzeba biec po obwodzie, ścinać rogi, najlepiej z dashem),
 * a pochodnie dalej od ołtarza gasną odrobinę szybciej.
 */
export const LIGHT_TRIAL_CONFIG: LightTrialConfig = {
  enabled: true,
  room: { minWidth: 7, minHeight: 5 },
  torches: { ringSpacing: 3.75, minCount: 6, maxCount: 8, entranceClearance: 2 },
  timing: { windupMs: 1800, limitMs: 20000, winHoldMs: 1400, failHoldMs: 1600 },
  burn: { refSpeed: 170, tourFactor: 1.6, perTileMs: 250, minMs: 1500, coopScale: 1 },
  igniteRadius: 20,
  interactRadius: 44,
};

/** Sól strumienia RNG układu pochodni (krok 197; pozostałe sole prób są w `GameScene`). */
export const LIGHT_TRIAL_SEED_SALT = 0xc7b0;

/** Wygląd i napisy (czysto wizualne). */
export const LIGHT_TRIAL_VISUAL = {
  stand: { iron: 0x1b1a22, steel: 0x646c79, bowl: 0x3a3c46 },
  /** Mrok pokoju w pełni próby i jego barwa. */
  dark: { color: 0x03040a, alpha: 0.94 },
  /** Barwy płomieni: solo (ciepły) i właściciele w co-opie (iskra pierwszego i drugiego bohatera). */
  solo: 0xffb84a,
  owners: [0x58c8ff, 0xff9a4a] as const,
  /** Promienie światła (px): bohatera, pochodni przy pełnym paliwie i przy ostatnim płomyku. */
  light: { hero: 30, torchFull: 76, torchLow: 22, altar: 18 },
  /** Poniżej tej części paliwa płomień migocze (ostrzeżenie przed zgaśnięciem). */
  warnFraction: 0.28,
  timerBar: { width: 38, height: 4, color: 0xffcf6a, low: 0xff3a3a },
  shake: { windup: { ms: 700, intensity: 0.0025 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  text: {
    dark: 'ZAPAL POCHODNIE',
    count: (lit: number, total: number) => `${lit}/${total}`,
    shock: 'Porażenie!',
    win: 'ZALICZONE!',
    lost: 'ZA CIEMNO!',
  },
  colors: { dark: '#ffcf6a', fail: '#ff7a6a', win: '#7dffb0' },
} as const;
