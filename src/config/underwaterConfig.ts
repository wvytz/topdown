import type { UnderwaterConfig } from '@/systems/Underwater';

/**
 * Zatopiona cysterna (krok 218): liczby podwodnego poziomu, do którego spada bohater po porażce w Zalewanej komnacie.
 * Chód w wodzie ok. 80% normalnego (175–215 → ok. 140–170 px/s), więc 16 s tlenu to ok. 2300–2700 px (70–80 kafli),
 * a bańki stoją co ok. 38 kafli drogi do wyrwy — tlen wystarcza z zapasem na objazd, ale nie na błądzenie.
 */
export const UNDERWATER_CONFIG: UnderwaterConfig = {
  enabled: true,
  generatorFloor: 2,
  seedSalt: 0x7a1d,
  oxygen: {
    maxMs: 16000,
    lowFraction: 0.3,
    refillRate: 5,
    drown: { damage: 8, intervalMs: 900 },
  },
  swim: { slowPct: 0.8, durationMs: 120 },
  pockets: { radiusPx: 44, spacingTiles: 38, startRoomPocket: true, sideRoomChance: 0.4 },
  currents: { atFractions: [0.25, 0.5, 0.75], radiusPx: 112, strengthPx: 75, againstChance: 0.4 },
  jellies: {
    perRoom: { min: 1, max: 2 },
    maxTotal: 8,
    patrolHalfTiles: 3.5,
    periodMs: { min: 3600, max: 5200 },
    stingRadiusPx: 18,
    damage: 12,
    knockbackPx: 220,
  },
  caches: { count: 2, radiusPx: 22, gold: { base: 35, perFloor: 10 } },
  breach: { radiusPx: 40, surfaceMs: 900, beaconTiles: 14 },
  /** Utonięcie: ile ekipa zostaje w kadrze cysterny, zanim ruszy ekran POLEGŁEŚ (napis pojawia się na tle cysterny). */
  defeat: { holdMs: 1100 },
};

/** Wygląd i napisy (czysto wizualne). */
export const UNDERWATER_VISUAL = {
  /** Mnożenie koloru świata (turkus) i ciemność dalej od bohatera. */
  tint: 0x56a4b6,
  deep: 0x0a2a38,
  caustic: 0xbff4ff,
  bubble: 0xcff6ff,
  pocket: { fill: 0xcff6ff, rim: 0xffffff },
  currentAssist: 0x7dffd8,
  currentAgainst: 0xff9a6a,
  jelly: { body: 0xd88cff, glow: 0xf3c8ff, sting: 0xffe0ff },
  cache: { body: 0xc89a3a, trim: 0xffe07a },
  beam: 0xfff3b0,
  text: {
    arrive: 'WPADŁEŚ POD WODĘ! Znajdź wyrwę w stropie',
    low: 'MAŁO TLENU — bańka powietrza!',
    drowning: 'DUSISZ SIĘ!',
    gold: (gold: number) => `Skrzynia z wraku: +${gold} złota`,
    surfaced: 'Wynurzasz się z powrotem na piętro',
    oxygenLabel: 'TLEN',
  },
  colors: { arrive: '#9be8ff', low: '#ffd36a', drowning: '#ff7a6a', gold: '#ffe07a', surfaced: '#9bffcf' },
} as const;
