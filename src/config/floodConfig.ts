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
  // Krok 206 (ocena właściciela): wąski mostek (6 px, z zapasem 3 px na bok ok. 12 px pasa) — ostateczność „na farcie”.
  bridge: { widthPx: 6, slackPx: 3 },
  // Test w laboratorium: kolejność zatonięć losuje się od nowa przy każdym [E], więc po pierwszym razie nie znasz trasy.
  rerollEachAttempt: true,
  // Krok 205 (ocena właściciela): w drugiej turze toną dwie płyty naraz, od trzeciej odstęp i zapowiedź są o połowę krótsze.
  rounds: { doubleRound: 2, fastFromRound: 3, fastFactor: 0.5 },
  // Krok 208 (ocena właściciela: skok po skosie na ostatnią płytę chybiał w ok. 1/10 prób): ostatnia para zawsze w osi,
  // a dash w tej próbie dostaje lekką asystę kierunku (stożek ±16°, dociąga 85% odchylenia, do 120 px od bohatera).
  finalPairOrthogonal: true,
  dashAssist: { enabled: true, coneDeg: 16, pull: 0.85, reachPx: 120, insetPx: 10 },
  timing: {
    windupMs: 1800,
    ringMs: 430,
    sinkDelayMs: 900,
    sinkIntervalMs: 2600,
    sinkIntervalStepMs: 200,
    sinkIntervalMinMs: 1800,
    warnMs: 1500,
    finalHoldMs: 2200,
    descentMs: 2800,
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
  /** Trucizna: głębia (ciemna, żeby jasne płyty odcinały się od wody), jasna grzywa fali i bąble. */
  water: { deep: 0x0f3824, mid: 0x1f5f35, foam: 0xb6f07a, glint: 0xd8ffa0, alpha: 0.92 },
  /** Kamień płyt: wierzch (jasny), ściana boczna (górna jaśniejsza, dolna przy wodzie ciemna), krawędź, pęknięcia, nacieg. */
  stone: { side: 0x5a594e, sideLow: 0x2a2923, top: 0x9d9c8a, edge: 0xd0cfbb, crack: 0x25241f, seep: 0x7fe05a, mossy: 0x4a6a3a },
  /** Mostek: wierzch na poziomie płyt i jego krawędzie. */
  bridge: { top: 0x8d8c7b, edge: 0xbfbea9, rim: 0x2a2923 },
  /** O ile px płyta jest wypiętrzona nad wodą (ściana boczna pod płytą) i jak długo tonie. */
  raise: { height: 14, sinkMs: 520 },
  shake: { windup: { ms: 900, intensity: 0.0028 }, fail: { ms: 500, intensity: 0.007 } },
  prompt: '[E] Uruchom próbę',
  /** Ile ms po „TONIESZ!” ekipa spada do Zatopionej cysterny (krok 218). */
  sinkDelayMs: 900,
  text: {
    rise: 'WODA PRZYBIERA!',
    sink: 'PŁYTY TONĄ!',
    win: 'ZALICZONE!',
    lost: 'TONIESZ!',
    shock: 'Porażenie!',
  },
  colors: { rise: '#9bf06a', sink: '#ffe27a', win: '#7dffb0', fail: '#ff7a6a' },
} as const;
