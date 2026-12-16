import { PLAYER_SIZE } from '@/config/gameConfig';
import type { CrusherConfig } from '@/systems/Crusher';

/**
 * Ołtarz zgniatacza (krok 193; od kroku 194 pierwsza „zabójcza” próba). Pokój z ołtarzem jest pusty (jak pokój zasadzki);
 * dotyk ołtarza zamyka kraty, ściany drżą i zbliżają się, a stare mury kruszą się w lukach. To wybór gracza (można
 * ominąć). Kara za zgniecenie i nagroda są wspólne dla wszystkich zabójczych prób (`config/deadlyTrialConfig.ts`).
 * Od kroku 195 ściany mogą jechać też z góry i z dołu (wariant pionowy).
 */
export const CRUSHER_CONFIG: CrusherConfig = {
  enabled: true,
  room: { minLength: 6, minAcross: 5 },
  niches: {
    count: { min: 2, max: 3 },
    size: { min: 2, max: 3 },
    totalTiles: { min: 4, max: 6 },
    minRevealFraction: 0.35,
  },
  timing: {
    windupMs: 1800,
    // Krok 195 (uwaga właściciela 16.12: „delikatnie przyspiesz”): ~11% szybciej niż w kroku 194 (3600 + 380/kafel).
    closeBaseMs: 3200,
    closePerTileMs: 340,
    easePower: 1.7,
    holdMs: 1400,
    retractMs: 2000,
  },
  crumbleWarnMs: 1000,
  halfBody: PLAYER_SIZE / 2,
  interactRadius: 44,
};

/** Wygląd i dźwięk (czysto wizualne; nic z tego nie wpływa na rozgrywkę). */
export const CRUSHER_VISUAL = {
  /** Mur tłoka: wypełnienie, spoiny, jasna krawędź czoła i pęknięcia. */
  wall: { fill: 0x5c5b52, mortar: 0x3b3a33, edge: 0x8d8c7e, crack: 0x25241f, shadow: 0x000000 },
  /** Cień czoła na podłodze (alfa), szerokość cienia (px). */
  shadowAlpha: 0.28,
  shadowWidth: 8,
  /** Znacznik luki na podłodze: jasna zieleń, jak światło wyjścia. */
  safe: { color: 0x7dffb0, fillAlpha: 0.14, lineAlpha: 0.85 },
  /** Ołtarz: kamień, runa i jej żar po uruchomieniu. */
  altar: { stone: 0x77766b, top: 0x9a998b, dark: 0x4a493f, rune: 0xff5a3c, runeHot: 0xffd27a, skull: 0xe8e2d0, skullEye: 0x1c1010, glow: 0xff3a3a },
  /** Drżenie kamery: telegraf (ms, siła), ciągłe drżenie w czasie ruchu ścian (siła) i uderzenie zwarcia. */
  windupShake: { ms: 1800, intensity: 0.0035 },
  moveShake: { intensity: 0.0022 },
  closeShake: { ms: 450, intensity: 0.006 },
  /**
   * Sypiący się tynk (krok 195): drobiny odpadają od czoła każdej jadącej ściany i spadają z sufitu w wolnej części
   * pokoju; im szybciej jadą ściany, tym gęściej. `perSecond` — drobin na sekundę na początku i na końcu ruchu.
   */
  plaster: {
    perSecond: { start: 18, end: 110 },
    /** Część drobin z sufitu (reszta od czół ścian). */
    ceilingShare: 0.35,
    lifeMs: { min: 500, max: 1100 },
    size: { min: 2, max: 3 },
    gravity: 90,
    colors: [0xe2dccb, 0xc9c2ad, 0xa39c88, 0x8d8c7e],
    /** Cap drobin naraz (wydajność). */
    max: 320,
  },
  /** Kruszenie: odłamki z czoła tłoka (liczba, czas życia ms). */
  debris: { perCrumble: 9, lifeMs: 700 },
  prompt: '[E] Uruchom ołtarz',
  promptColor: '#ff5a4a',
  crushedText: 'Zgnieciony!',
  crushedColor: '#ffb0a0',
} as const;
