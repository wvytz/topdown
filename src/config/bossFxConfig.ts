import { BossId } from '@/core/bossTypes';

/**
 * Oprawa wizualna bossów (krok 214, wielki upgrade bossów): aura wokół bossa, poświata na posadzce,
 * wejście na arenę (pierścień pyłu) i śmierć (pierścienie, odłamki, błysk). Same obrazy — liczby walk,
 * hitboxy i ataki zostają w `bossConfig.ts`. Styl bez zmian: pikselowe kwadraty, bez krwi, czytelnie.
 */

export interface BossFxTheme {
  /** Barwy cząstek aury w spokoju i we wściekłości (we wściekłości do spokojnych dochodzą te drugie). */
  readonly colors: readonly number[];
  readonly rageColors: readonly number[];
  /** Cząstek na sekundę przy Niskiej/Średniej jakości (Wysoka ×1,5) i dodatkowo we wściekłości. */
  readonly ratePerSec: number;
  readonly rageRatePerSec: number;
  readonly lifeMs: { readonly min: number; readonly max: number };
  /** Prędkość pionowa cząstek (px/s; ujemna = w górę) i rozrzut poziomy/pionowy. */
  readonly riseSpeed: number;
  readonly scatter: number;
  /** Przyspieszenie pionowe (px/s²) — dodatnie opadanie liści i popiołu, ujemne unoszenie bąbli. */
  readonly gravityY: number;
  /** Kształt cząstki: kwadracik albo bąbel (ramka 5×5 z refleksem). */
  readonly shape: 'dot' | 'bubble';
  /** Bok kwadracika w pikselach świata (2–3; całkowity — pikselowa kratka). */
  readonly size: 2 | 3;
  /** Cząstki świecą nad mrokiem (żar, zarodniki) albo leżą w cieniu (dym, liście). */
  readonly glows: boolean;
  /** Poświata na posadzce pod bossem: barwa, jasność, szerokość względem promienia ciała i rytm (ms). */
  readonly halo: { readonly color: number; readonly rageColor: number; readonly alpha: number; readonly widthRadii: number; readonly pulseMs: number };
  /** Wejście: pierścień pyłu od bossa i drżenie kamery. */
  readonly entrance: { readonly colors: readonly number[]; readonly pieces: number; readonly shakeMs: number; readonly shakeIntensity: number };
  /** Śmierć: dwa pierścienie, odłamki z łukiem opadania i barwa błysku ekranu. */
  readonly death: { readonly colors: readonly number[]; readonly pieces: number; readonly gravity: number; readonly flash: number };
}

/** Wspólne liczby kształtu efektów (pierścienie i odłamki). */
export const BOSS_FX_SHAPE = {
  /** Pierścień wejścia: promień końcowy w promieniach ciała i czas (ms). */
  entranceRadii: 3.2,
  entranceMs: 620,
  /** Pierścienie śmierci: promień końcowy (promienie ciała), czasy (ms), opóźnienie drugiego. */
  deathRingRadii: [3.6, 2.4] as const,
  deathRingMs: [560, 420] as const,
  deathRingDelayMs: 110,
  /** Odłamki śmierci: prędkość początkowa (px/s) i czas życia (ms). */
  deathPieceSpeed: { min: 50, max: 150 },
  deathPieceMs: { min: 520, max: 900 },
  /** Błysk ekranu przy śmierci (ms) — omijany przy „mniej błysków”. */
  deathFlashMs: 140,
  /** Halo na posadzce leży o tyle promieni poniżej środka sprite'a (stopy bossa). */
  haloFeetRadii: 0.45,
} as const;

export const BOSS_FX_THEMES: Readonly<Partial<Record<BossId, BossFxTheme>>> = {
  // Król Szlamu (Slimer): fioletowe bąble unoszą się z jego cielska i pękają, kałuża-poświata pod nim.
  [BossId.FloorGuardian]: {
    colors: [0x83558a, 0xb07ac0, 0xd8a8e0],
    rageColors: [0xe0508a, 0xff90b0],
    ratePerSec: 14,
    rageRatePerSec: 8,
    lifeMs: { min: 900, max: 1600 },
    riseSpeed: -16,
    scatter: 6,
    gravityY: -6,
    shape: 'bubble',
    size: 2,
    glows: true,
    halo: { color: 0x6a3a78, rageColor: 0xb0305a, alpha: 0.55, widthRadii: 3.4, pulseMs: 1800 },
    entrance: { colors: [0x5c3560, 0x83558a, 0xb07ac0], pieces: 30, shakeMs: 260, shakeIntensity: 0.004 },
    death: { colors: [0x5c3560, 0x83558a, 0xb07ac0, 0xd8a8e0], pieces: 42, gravity: 190, flash: 0xc890e8 },
  },
  // Matka Pająków: trujące zarodniki i nitki jedwabiu dryfują wokół niej, zielonkawa poświata.
  [BossId.SpiderQueen]: {
    colors: [0x9fbf4a, 0xd8ccb0, 0x658732],
    rageColors: [0xe05a3a, 0xffb070],
    ratePerSec: 13,
    rageRatePerSec: 12,
    lifeMs: { min: 1300, max: 2300 },
    riseSpeed: -5,
    scatter: 9,
    gravityY: 0,
    shape: 'dot',
    size: 3,
    glows: true,
    halo: { color: 0x4a6a2a, rageColor: 0xa83a22, alpha: 0.5, widthRadii: 3.3, pulseMs: 2000 },
    entrance: { colors: [0xd8ccb0, 0x9fbf4a, 0x7c6353], pieces: 30, shakeMs: 280, shakeIntensity: 0.0045 },
    death: { colors: [0xd8ccb0, 0x9fbf4a, 0x573e38, 0x658732], pieces: 40, gravity: 120, flash: 0xc8e890 },
  },
  // Król Pająków: fioletowo-zielone zarodniki i pył kości; chłodniejsza, ostrzejsza poświata niż u Matki.
  [BossId.SpiderKing]: {
    colors: [0x826c9b, 0xb89ad0, 0x658732],
    rageColors: [0xe05a3a, 0xffb070],
    ratePerSec: 13,
    rageRatePerSec: 12,
    lifeMs: { min: 1200, max: 2100 },
    riseSpeed: -7,
    scatter: 8,
    gravityY: 0,
    shape: 'dot',
    size: 3,
    glows: true,
    halo: { color: 0x503e64, rageColor: 0xa83a22, alpha: 0.55, widthRadii: 3.1, pulseMs: 1700 },
    entrance: { colors: [0x826c9b, 0xb89ad0, 0x456626], pieces: 30, shakeMs: 280, shakeIntensity: 0.0045 },
    death: { colors: [0x826c9b, 0xb89ad0, 0x503e64, 0x658732], pieces: 40, gravity: 120, flash: 0xb8a0f0 },
  },
  // Grzybowy Pożeracz: blade zarodniki opadają z kuli ciał jak śnieg, trupio-zielona poświata.
  [BossId.FungalDevourer]: {
    colors: [0xc9d7db, 0x9ad060, 0x91a2a9],
    rageColors: [0xe0703a, 0xffc070],
    ratePerSec: 16,
    rageRatePerSec: 10,
    lifeMs: { min: 1300, max: 2300 },
    riseSpeed: -4,
    scatter: 10,
    gravityY: 14,
    shape: 'dot',
    size: 3,
    glows: true,
    halo: { color: 0x4a7a3a, rageColor: 0xa04a20, alpha: 0.5, widthRadii: 3.5, pulseMs: 2200 },
    entrance: { colors: [0x91a2a9, 0xc9d7db, 0x9ad060], pieces: 34, shakeMs: 320, shakeIntensity: 0.005 },
    death: { colors: [0x91a2a9, 0xc9d7db, 0x9ad060, 0x5a656c], pieces: 46, gravity: 170, flash: 0xd8f0c8 },
  },
};
