import type { JellyPlacement } from '@/dungeon/EncounterPlanner';

/**
 * Rozstawienie galaret (krok 246): na każdym piętrze, w innym kolorze (`config/biomeConfig.ts`). Statystyki,
 * spowolnienie i czas budzenia — w `ENEMY_DEFINITIONS` (`config/combatConfig.ts`).
 */
const PLACEMENT = { minRoomSide: 5, doorDistanceTiles: 2 } as const;

/** Indeks = piętro − 1, dalej ostatnia. Piętro 1 — nauka; piętro 2 — w każdym pokoju (trudniejsze na życzenie właściciela). */
const BY_FLOOR: readonly JellyPlacement[] = [
  { ...PLACEMENT, roomChance: 0.5, perRoom: { min: 1, max: 1 } },
  { ...PLACEMENT, roomChance: 1, perRoom: { min: 1, max: 2 } },
  { ...PLACEMENT, roomChance: 0.75, perRoom: { min: 1, max: 2 } },
];

/** Co-op: tyle galaret więcej w pokoju (zagęszczenie, krok 246). */
export const JELLY_COOP_EXTRA = 1;

export function jellyPlacementForFloor(floor: number, coop: boolean): JellyPlacement {
  const base = BY_FLOOR[Math.min(Math.max(1, floor), BY_FLOOR.length) - 1]!;
  if (!coop) return base;
  return { ...base, perRoom: { min: base.perRoom.min + JELLY_COOP_EXTRA, max: base.perRoom.max + JELLY_COOP_EXTRA } };
}
