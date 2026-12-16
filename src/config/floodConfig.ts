import type { FloodConfig } from '@/systems/Flood';

/**
 * Zalewana komnata (krok 197, próba wody). Kara i nagroda są wspólne dla zabójczych prób (`config/deadlyTrialConfig.ts`).
 * Dash ma ok. 70 px (2,2 kafla), więc przerwa między wyspami to 1 kafel (32 px): skok z połowy wyspy przy przerwie
 * ląduje w głębi następnej, a przekątna (45 px) też się mieści. Woda zalewa pokój w ok. 2 s, przełącznik wynurza się
 * chwilę później, a wyspy kruszą się po jednym użyciu — czas na przejście jest rozsądny tylko, gdy nie zwlekasz.
 */
export const FLOOD_CONFIG: FloodConfig = {
  enabled: true,
  // Siatka 3×2 wysp potrzebuje 8×5 kafli (albo 5×8); przy mniejszym pokoju przełącznik byłby o jeden skok od startu.
  room: { longSide: 8, shortSide: 5 },
  lattice: { islandSize: 2, gap: 1, maxPerAxis: 3 },
  extraIslandChance: 0.6,
  timing: {
    windupMs: 1800,
    ringMs: 520,
    emergeDelayMs: 250,
    startCrumbleMs: 4600,
    crumbleMs: 2700,
    crackMs: 1000,
    winHoldMs: 1500,
    failHoldMs: 1700,
  },
  waterGraceMs: 160,
  edgeSlackPx: 5,
  interactRadius: 44,
  bot: { dashPx: 70, landInsetPx: 4, launchInsetPx: 3, minLifeMs: 800, emergeLeadMs: 120 },
};

/** Wygląd i napisy (czysto wizualne). */
export const FLOOD_VISUAL = {
  /** Trucizna: głębia, jasna grzywa fali i bąble. */
  water: { deep: 0x1f5a38, mid: 0x2f7f45, foam: 0xb6f07a, glint: 0xd8ffa0, alpha: 0.9 },
  /** Kamień wysp: ściana boczna, wierzch, krawędź i pęknięcia. */
  stone: { side: 0x3f3e36, top: 0x8a8979, edge: 0xb3b2a1, crack: 0x25241f },
  /** Przełącznik: podstawa, dźwignia i barwa poświaty (zanurzony — kontur pod wodą). */
  lever: { base: 0x4a493f, handle: 0xe8e2d0, knob: 0xff5a3c, glow: 0xffe27a },
  shake: { windup: { ms: 900, intensity: 0.0028 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  text: {
    rise: 'WODA PRZYBIERA!',
    emerge: 'PRZEŁĄCZNIK!',
    win: 'ZALICZONE!',
    lost: 'TONIESZ!',
    shock: 'Porażenie!',
  },
  colors: { rise: '#9bf06a', emerge: '#ffe27a', win: '#7dffb0', fail: '#ff7a6a' },
} as const;
