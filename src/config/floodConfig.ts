import type { FloodConfig } from '@/systems/Flood';

/**
 * Zalewana komnata (kroki 198, 204; próba wody). Kara i nagroda są wspólne dla zabójczych prób (`config/deadlyTrialConfig.ts`).
 *
 * Schemat odległości (krok 204): dash ma stałe ok. 70 px (77 u Czarodziejki), płyta ma 64 px, a przerwa 24 px. Skok z płyty
 * ląduje w głębi sąsiedniej, gdy zaczniesz go z jej „wewnętrznych” dwóch trzecich (od 22 px do krawędzi, czyli 42 px
 * z 64) — nie trzeba trafiać w piksel. Przy przekątnej przerwa jest krótsza (34 px między rogami). Przerwa jest dość
 * szeroka, by przejście po niej piechotą nie dało się przeżyć: w wodzie bohater brnie (spowolnienie), a po chwili tonie.
 * Płyty toną turami do ostatniej (zostaje jedna): tura 1 — jedna płyta, tura 2 — dwie naraz, od tury 3 czas (odstęp i
 * zapowiedź) jest o połowę krótszy. Każda zapowiada się wcześniej (pęknięcia, zielony nacieg), a tury są dobrane tak, by
 * z każdej tonącej płyty zawsze był skok na płytę, która zostaje po turze.
 */
export const FLOOD_CONFIG: FloodConfig = {
  enabled: true,
  // Siatka 3×2 płyt (6 sztuk) potrzebuje 8×5 kafli (albo 5×8).
  room: { longSide: 8, shortSide: 5 },
  lattice: { plateSizePx: 64, gapPx: 24, maxPerAxis: 3, minPlates: 6 },
  // Krok 205 (ocena właściciela): w drugiej turze toną dwie płyty naraz, od trzeciej odstęp i zapowiedź są o połowę krótsze.
  rounds: { doubleRound: 2, fastFromRound: 3, fastFactor: 0.5 },
  timing: {
    windupMs: 1800,
    ringMs: 520,
    sinkDelayMs: 900,
    sinkIntervalMs: 2600,
    sinkIntervalStepMs: 200,
    sinkIntervalMinMs: 1800,
    warnMs: 1500,
    finalHoldMs: 2200,
    winHoldMs: 1500,
    failHoldMs: 1700,
  },
  waterGraceMs: 140,
  edgeSlackPx: 5,
  interactRadius: 44,
  wade: { pct: 0.6, durationMs: 120 },
  bot: { dashPx: 76, landInsetPx: 4, launchInsetPx: 3, minLifeMs: 800, hopLeadMs: 2000 },
};

/** Wygląd i napisy (czysto wizualne). */
export const FLOOD_VISUAL = {
  /** Trucizna: głębia, jasna grzywa fali i bąble. */
  water: { deep: 0x1f5a38, mid: 0x2f7f45, foam: 0xb6f07a, glint: 0xd8ffa0, alpha: 0.9 },
  /** Kamień płyt: ściana boczna, wierzch, krawędź, pęknięcia i nacieg wody przed zatonięciem. */
  stone: { side: 0x3f3e36, top: 0x8a8979, edge: 0xb3b2a1, crack: 0x25241f, seep: 0x7fe05a },
  /** O ile px płyta jest wypiętrzona nad posadzką (ściana boczna) i jak głęboko tonie. */
  raise: { height: 8, sinkMs: 520 },
  shake: { windup: { ms: 900, intensity: 0.0028 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  text: {
    rise: 'WODA PRZYBIERA!',
    sink: 'PŁYTY TONĄ!',
    win: 'ZALICZONE!',
    lost: 'TONIESZ!',
    shock: 'Porażenie!',
  },
  colors: { rise: '#9bf06a', sink: '#ffe27a', win: '#7dffb0', fail: '#ff7a6a' },
} as const;
