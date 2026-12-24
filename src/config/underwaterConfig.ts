import type { UnderwaterConfig } from '@/systems/Underwater';

/**
 * Zatopiona cysterna (krok 222): liczby podwodnego poziomu, do którego spada bohater po porażce w Zalewanej komnacie.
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
    // Krok 235: meduzę da się zabić — 2 ciosy miecza albo 2 kule, 3 strzały.
    hp: 24,
    hitRadiusPx: 11,
  },
  octopi: {
    placement: { maxTotal: 3, roomChance: 0.5, minFromSpawnTiles: 10, minFromBreachTiles: 5 },
    senseRadiusPx: 130,
    reachPx: 150,
    telegraphMs: 850,
    pullStartPx: 85,
    pullEndPx: 200,
    pullRampMs: 1300,
    bodyRadiusPx: 28,
    maxHoldMs: 3200,
    stunMs: 1800,
    missCooldownMs: 1400,
    tireCooldownMs: 2200,
    crushCooldownMs: 2600,
    damage: 14,
    knockbackPx: 260,
  },
  decor: {
    // Krok 234 (zatopione toalety): bez morskich wodorostów, koralowców, muszli i kości — zostają beczki, rury, okruchy i grzyb.
    chance: { kelp: 0, coral: 0, fan: 0, barrel: 0.02, pipe: 0.02, bones: 0, shell: 0, pebbles: 0.08, ripple: 0.2, algae: 0.35 },
    variants: { kelp: 3, coral: 3, fan: 2, barrel: 2, pipe: 2, bones: 2, shell: 2, pebbles: 3, ripple: 3, algae: 3 },
    routeClearTiles: 1,
    jitterPx: 7,
  },
  caches: { count: 2, radiusPx: 22, gold: { base: 35, perFloor: 10 } },
  breach: { radiusPx: 40, surfaceMs: 900, beaconTiles: 14 },
  /** Utonięcie: ile ekipa zostaje w kadrze cysterny, zanim ruszy ekran POLEGŁEŚ (napis pojawia się na tle cysterny). */
  defeat: { holdMs: 1100 },
};

/** Wygląd i napisy (czysto wizualne). */
export const UNDERWATER_VISUAL = {
  /** Mnożenie koloru świata (turkus) i ciemność dalej od bohatera. */
  tint: 0x6cb2c2,
  deep: 0x0a2a38,
  caustic: 0xbff4ff,
  bubble: 0xcff6ff,
  pocket: { fill: 0xcff6ff, rim: 0xffffff },
  currentAssist: 0x7dffd8,
  currentAgainst: 0xff9a6a,
  jelly: { body: 0xd88cff, glow: 0xf3c8ff, sting: 0xffe0ff },
  cache: { body: 0xc89a3a, trim: 0xffe07a },
  beam: 0xfff3b0,
  octopus: { body: 0x4fbf3a, belly: 0xb6ff6a, glow: 0x9dff4a, eye: 0xfff8a8, arm: 0x3a9a30, armTip: 0xcaff7a, warn: 0xff5a3a },
  text: {
    arrive: 'WPADŁEŚ POD WODĘ! Znajdź wyrwę w stropie',
    low: 'MAŁO TLENU — bańka powietrza!',
    drowning: 'DUSISZ SIĘ!',
    gold: (gold: number) => `Biurowy sejf: +${gold} złota`,
    tentacle: 'OŚMIORNICA! Odpłyń albo zrób dash (spacja)',
    grabbedPartner: 'Macka go łapie!',
    grabbed: 'MACKA CIĘ ŁAPIE! Dash (spacja) zrywa uścisk',
    freed: 'Wyrwałeś się!',
    crushed: 'Zmiażdżony przez ośmiornicę!',
    surfaced: 'Wynurzasz się z powrotem na piętro',
    oxygenLabel: 'TLEN',
  },
  colors: { arrive: '#9be8ff', low: '#ffd36a', drowning: '#ff7a6a', gold: '#ffe07a', grabbed: '#caff7a', freed: '#9bffcf', crushed: '#ff7a6a', surfaced: '#9bffcf' },
} as const;
