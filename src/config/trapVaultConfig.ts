import { PLAYER_SIZE } from '@/config/gameConfig';
import type { TrapVaultConfig } from '@/systems/TrapVault';
import { VaultHazard } from '@/systems/TrapVault';

/**
 * Komnaty Pułapek (krok 219): liczby poziomu, do którego spada ekipa po zaliczeniu próby ruchomych ścian.
 * Chód bohaterów to 175–215 px/s (kafel = 32 px), więc zapadnia (0,45 s ostrzeżenia) łapie tylko tego, kto się
 * zatrzyma, ściana ma 0,8 s zapowiedzi, a strzałka 0,65 s błysku linii strzału.
 */
export const TRAP_VAULT_CONFIG: TrapVaultConfig = {
  enabled: true,
  generatorFloor: 2,
  seedSalt: 0x7ab1,
  dropDelayMs: 1300,
  rooms: {
    hazardsPerRoom: { min: 2, max: 2 },
    denseFromFraction: 0.5,
    weights: {
      [VaultHazard.Walls]: 3,
      [VaultHazard.Crumble]: 2,
      [VaultHazard.Sand]: 1.6,
      [VaultHazard.Trapdoors]: 3,
      [VaultHazard.Darts]: 2,
    },
    exitClearTiles: 3,
  },
  walls: {
    mostRoomChance: 0.4,
    mostSegmentChance: 0.95,
    someSegmentChance: 0.45,
    lengthTiles: { min: 2, max: 4 },
    depthTiles: { min: 1, max: 3 },
    cycle: { restMs: 1400, warnMs: 800, extendMs: 450, holdMs: 1100, retractMs: 900 },
    shoveDamage: 6,
    crushDamage: 20,
    knockbackPx: 140,
    halfBody: PLAYER_SIZE / 2,
  },
  crumble: {
    patchTiles: { min: 3, max: 4 },
    crackMs: 650,
    fallMs: 1250,
    spreadMs: 420,
    fallDamage: 10,
  },
  sand: {
    radiusTiles: { min: 2, max: 3 },
    slowPct: 0.5,
    slowDurationMs: 140,
    pullPx: 46,
  },
  trapdoors: {
    depthTiles: { min: 2, max: 3 },
    warnMs: 450,
    openMs: 1800,
    fallDamage: 12,
  },
  darts: {
    perRoom: { min: 1, max: 2 },
    telegraphMs: 650,
    cycleMs: 2600,
    speedPx: 330,
    damage: 9,
    knockbackPx: 120,
    hitRadiusPx: 11,
  },
  caches: { count: 3, radiusPx: 22, gold: { base: 45, perFloor: 12 } },
  exit: { radiusPx: 40, climbMs: 900 },
};

/** Wygląd i napisy (czysto wizualne). */
export const TRAP_VAULT_VISUAL = {
  /** Mnożenie koloru świata: ciepły, ciemny piaskowiec lochu. */
  tint: 0xc9b39a,
  background: 0x120d0a,
  warn: 0xff5a36,
  warnSoft: 0xffa066,
  stone: { face: 0x80857a, edge: 0x1f211b, light: 0xc3c7b6, mortar: 0x42463c, rune: 0xe8c36a },
  crumble: { solid: 0x8a7458, crack: 0x1a120c, dust: 0xd9c4a0 },
  sand: { base: 0xc9a65a, swirl: 0xe8d08a, dark: 0x8d6f33 },
  trapdoor: { plank: 0x5a3f26, seam: 0x1a110a, rivet: 0xc9a05a, open: 0x050302 },
  dart: { shaft: 0xe8e0c8, tip: 0xff7a4a, glow: 0xff5a36 },
  cache: { body: 0xc89a3a, trim: 0xffe07a },
  ladder: { rail: 0x7a5a30, rung: 0xc9a05a, light: 0xfff3b0 },
  text: {
    arrive: 'KLAPA! Wspinaj się drabiną na końcu komnat',
    walls: 'ŚCIANA!',
    crushed: 'ZGNIECIONY!',
    fall: 'WPADŁEŚ!',
    sand: 'Ruchome piaski — dashuj!',
    gold: (gold: number) => `Skrzynia: +${gold} złota`,
    climb: 'Wspinasz się na piętro',
    hint: 'Nie zatrzymuj się na zapadniach',
  },
  colors: { arrive: '#ffd49a', hit: '#ff8a5a', gold: '#ffe07a', hint: '#ffe0b0' },
  /** Klapa pod bohaterami po próbie zgniatacza (efekt na piętrze). */
  drop: { hatchTiles: 1.7, crackMs: 650, openMs: 450, fallMs: 420 },
} as const;
