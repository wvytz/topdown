import { PLAYER_SIZE } from '@/config/gameConfig';
import type { CrusherConfig } from '@/systems/Crusher';

/**
 * Ołtarz zgniatacza (krok 193; od kroku 194 pierwsza „zabójcza” próba). Pokój z ołtarzem jest pusty (jak pokój zasadzki);
 * dotyk ołtarza zamyka kraty, ściany drżą i zbliżają się, a stare mury kruszą się w lukach. To wybór gracza (można
 * ominąć). Kara za zgniecenie jest dotkliwa — 75% maks. HP i przeniesienie do luki (kto ma mniej, ginie) — dlatego
 * nagroda za przetrwanie jest wyraźnie większa niż w zwykłych wydarzeniach: dwa przedmioty i dużo złota.
 */
export const CRUSHER_CONFIG: CrusherConfig = {
  enabled: true,
  /** Piętro 1 rzadziej — nauka; dalej co trzeci–co drugi run. */
  chanceByFloor: [0.2, 0.3, 0.3, 0.35, 0.35, 0.35, 0.35],
  room: { minWidth: 6, minHeight: 5 },
  niches: {
    count: { min: 2, max: 3 },
    size: { min: 2, max: 3 },
    totalTiles: { min: 4, max: 6 },
    minRevealFraction: 0.35,
  },
  timing: {
    windupMs: 1800,
    closeBaseMs: 3600,
    closePerTileMs: 380,
    easePower: 1.7,
    holdMs: 1400,
    retractMs: 2000,
  },
  crumbleWarnMs: 1000,
  halfBody: PLAYER_SIZE / 2,
  crush: { damageFraction: 0.75, minDamage: 30 },
  interactRadius: 44,
  reward: { base: 70, perFloor: 15 },
  rewardItems: 2,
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
  /** Drżenie kamery: telegraf (ms, siła) i uderzenie zwarcia. */
  windupShake: { ms: 1800, intensity: 0.0035 },
  closeShake: { ms: 450, intensity: 0.006 },
  /** Kruszenie: odłamki z czoła tłoka (liczba, czas życia ms). */
  debris: { perCrumble: 9, lifeMs: 700 },
  prompt: '[E] Uruchom ołtarz',
  promptColor: '#ff5a4a',
  crushedText: 'Zgnieciony!',
  crushedColor: '#ffb0a0',
} as const;
