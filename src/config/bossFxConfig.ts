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
  // Król Szlamu (Szlamgur): fioletowe bąble unoszą się z jego cielska i pękają, kałuża-poświata pod nim.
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
  // Palacz: żar z pieca unosi się nad nim jak iskry z komina, rozgrzana poświata na posadzce.
  [BossId.Stoker]: {
    colors: [0xee973f, 0xdf6f00, 0xffd070],
    rageColors: [0xfff0b0, 0xff5a20],
    ratePerSec: 15,
    rageRatePerSec: 14,
    lifeMs: { min: 800, max: 1500 },
    riseSpeed: -26,
    scatter: 10,
    gravityY: -8,
    shape: 'dot',
    size: 2,
    glows: true,
    halo: { color: 0x9a3a10, rageColor: 0xe05a20, alpha: 0.55, widthRadii: 3.2, pulseMs: 1500 },
    entrance: { colors: [0x664c37, 0xee973f, 0xdf6f00], pieces: 32, shakeMs: 340, shakeIntensity: 0.005 },
    death: { colors: [0xee973f, 0xdf6f00, 0xffd070, 0x664c37], pieces: 46, gravity: 60, flash: 0xffb060 },
  },
  // Kat Otchłani (poza wspinaczką): czerwone iskry i popiół Piekła.
  [BossId.AbyssExecutioner]: {
    colors: [0xc83a1a, 0xff7a30, 0x5a1a14],
    rageColors: [0xffd070, 0xff4020],
    ratePerSec: 14,
    rageRatePerSec: 12,
    lifeMs: { min: 800, max: 1500 },
    riseSpeed: -22,
    scatter: 10,
    gravityY: -6,
    shape: 'dot',
    size: 2,
    glows: true,
    halo: { color: 0x8a1a10, rageColor: 0xe03a20, alpha: 0.5, widthRadii: 3.2, pulseMs: 1600 },
    entrance: { colors: [0x5a1a14, 0xc83a1a, 0xff7a30], pieces: 32, shakeMs: 340, shakeIntensity: 0.005 },
    death: { colors: [0xc83a1a, 0xff7a30, 0xffd070, 0x5a1a14], pieces: 44, gravity: 70, flash: 0xff8060 },
  },
  // Strażnik Bram (poza wspinaczką): iskry z łańcucha i stali.
  [BossId.GateWarden]: {
    colors: [0xd8d0c0, 0xff9a40, 0x8a8a80],
    rageColors: [0xff5a20, 0xffd070],
    ratePerSec: 10,
    rageRatePerSec: 10,
    lifeMs: { min: 600, max: 1100 },
    riseSpeed: -14,
    scatter: 14,
    gravityY: 20,
    shape: 'dot',
    size: 2,
    glows: true,
    halo: { color: 0x6a3018, rageColor: 0xc04a20, alpha: 0.45, widthRadii: 3, pulseMs: 1700 },
    entrance: { colors: [0x8a8a80, 0xd8d0c0, 0xff9a40], pieces: 30, shakeMs: 320, shakeIntensity: 0.005 },
    death: { colors: [0x8a8a80, 0xd8d0c0, 0xff9a40, 0x403838], pieces: 40, gravity: 130, flash: 0xffd8a0 },
  },
  // Baron Dymu: kłęby szarego dymu snują się wokół niego, żarzące się drobiny od fajki.
  [BossId.SmokeBaron]: {
    colors: [0x9a9ea4, 0x6a6e74, 0x3b3d41],
    rageColors: [0xe0703a, 0xffb060],
    ratePerSec: 12,
    rageRatePerSec: 10,
    lifeMs: { min: 1400, max: 2400 },
    riseSpeed: -12,
    scatter: 8,
    gravityY: -3,
    shape: 'dot',
    size: 3,
    glows: false,
    halo: { color: 0x4a4e58, rageColor: 0xa04a20, alpha: 0.5, widthRadii: 3.4, pulseMs: 2400 },
    entrance: { colors: [0x9a9ea4, 0x6a6e74, 0x3b3d41], pieces: 34, shakeMs: 300, shakeIntensity: 0.0045 },
    death: { colors: [0x9a9ea4, 0x6a6e74, 0x3b3d41, 0xc38d75], pieces: 44, gravity: -30, flash: 0xc8ccd4 },
  },
  // Blond sprzątaczka „Mokra Podłoga”: bańki z mydlin unoszą się za jej mopem, błękitna poświata.
  [BossId.CleanerBlonde]: {
    colors: [0xcfe8f5, 0xffffff, 0xa0c8e0],
    rageColors: [0xd9bf6a, 0xff9060],
    ratePerSec: 10,
    rageRatePerSec: 9,
    lifeMs: { min: 1000, max: 1800 },
    riseSpeed: -14,
    scatter: 8,
    gravityY: -5,
    shape: 'bubble',
    size: 2,
    glows: true,
    halo: { color: 0x4a86a8, rageColor: 0xc08a30, alpha: 0.45, widthRadii: 3.2, pulseMs: 1800 },
    entrance: { colors: [0xcfe8f5, 0xa0c8e0, 0xffffff], pieces: 30, shakeMs: 280, shakeIntensity: 0.004 },
    death: { colors: [0xcfe8f5, 0xffffff, 0xa0c8e0, 0xd9bf6a], pieces: 42, gravity: 80, flash: 0xd8f0ff },
  },
  // Brunetka „Twarda Miotła”: chłodniejsze, ciemniejsze bańki z chloru, granatowa poświata.
  [BossId.CleanerDark]: {
    colors: [0x8aa0c0, 0xcfe0f0, 0x5a6c8a],
    rageColors: [0xc04040, 0xff8070],
    ratePerSec: 10,
    rageRatePerSec: 9,
    lifeMs: { min: 1000, max: 1800 },
    riseSpeed: -12,
    scatter: 8,
    gravityY: -4,
    shape: 'bubble',
    size: 2,
    glows: true,
    halo: { color: 0x3a4a78, rageColor: 0xa03030, alpha: 0.5, widthRadii: 3.2, pulseMs: 1700 },
    entrance: { colors: [0x5a6c8a, 0x8aa0c0, 0xcfe0f0], pieces: 30, shakeMs: 300, shakeIntensity: 0.0045 },
    death: { colors: [0x8aa0c0, 0xcfe0f0, 0x5a6c8a, 0x303a50], pieces: 42, gravity: 80, flash: 0xc0d0f0 },
  },
  // Brudna Wiedźma: liście i pióra bociana opadają wokół niej, pomarańczowe iskry z jej magii, fioletowa poświata.
  [BossId.DirtyWitch]: {
    colors: [0x5a8a3a, 0xe8e0d0, 0xdf6f00],
    rageColors: [0xee973f, 0xff4020],
    ratePerSec: 13,
    rageRatePerSec: 12,
    lifeMs: { min: 1300, max: 2200 },
    riseSpeed: 4,
    scatter: 12,
    gravityY: 10,
    shape: 'dot',
    size: 3,
    glows: true,
    halo: { color: 0x4a2a68, rageColor: 0xb04a20, alpha: 0.5, widthRadii: 3.3, pulseMs: 1900 },
    entrance: { colors: [0x5a8a3a, 0xe8e0d0, 0x4a2a68], pieces: 34, shakeMs: 320, shakeIntensity: 0.005 },
    death: { colors: [0x5a8a3a, 0xe8e0d0, 0xdf6f00, 0x4a2a68], pieces: 48, gravity: 90, flash: 0xe8d0ff },
  },
};
