import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import type { CrusherConfig } from '@/systems/Crusher';
import { fitsCrusher } from '@/systems/Crusher';
import type { LightTrialConfig } from '@/systems/LightTrial';
import { fitsLightTrial } from '@/systems/LightTrial';
import type { FloodConfig } from '@/systems/Flood';
import { fitsFlood } from '@/systems/Flood';
import type { MemoryConfig } from '@/systems/Memory';
import { fitsMemory } from '@/systems/Memory';
import type { PendulumConfig } from '@/systems/Pendulums';
import { fitsPendulums } from '@/systems/Pendulums';
import { TILE_SIZE } from '@/config/gameConfig';
import type { TrialForce } from '@/systems/DeadlyTrials';
import { ALL_TRIAL_KINDS, DeadlyTrialKind, forceAllows, isCrusherKind, rollTrialOrder, trialChance } from '@/systems/DeadlyTrials';
import { isDeadEndRoom } from '@/dungeon/arenaGates';
import { roomCenterTile } from '@/dungeon/trialRooms';

export interface DeadlyTrialPlan {
  /** Piętro z pokojem zmienionym na pokój próby (planery wrogów, kapliczek i pułapek go pomijają). */
  readonly floor: DungeonFloor;
  readonly roomId: number;
  readonly kind: DeadlyTrialKind;
  /** Kafel ołtarza: środek pokoju. */
  readonly altarTile: TilePoint;
}

export interface TrialConfigs {
  readonly trial: DeadlyTrialConfig;
  readonly crusher: CrusherConfig;
  readonly memory: MemoryConfig;
  readonly light: LightTrialConfig;
  readonly flood: FloodConfig;
  readonly pendulums: PendulumConfig;
}

export function roomKindOf(kind: DeadlyTrialKind): RoomKind {
  if (kind === DeadlyTrialKind.Torches) return RoomKind.Torches;
  if (kind === DeadlyTrialKind.Flood) return RoomKind.Flood;
  if (kind === DeadlyTrialKind.Pendulums) return RoomKind.Pendulums;
  return isCrusherKind(kind) ? RoomKind.Crusher : RoomKind.Memory;
}

/** Czy pokój nadaje się na tę próbę. */
export function fitsTrial(room: Room, kind: DeadlyTrialKind, configs: TrialConfigs): boolean {
  switch (kind) {
    case DeadlyTrialKind.CrusherHorizontal:
      return fitsCrusher(room.width, room.height, configs.crusher, 'x');
    case DeadlyTrialKind.CrusherVertical:
      return fitsCrusher(room.width, room.height, configs.crusher, 'y');
    case DeadlyTrialKind.Memory:
      return fitsMemory(room.width, room.height, configs.memory);
    case DeadlyTrialKind.Torches:
      return fitsLightTrial(room.width, room.height, configs.light);
    case DeadlyTrialKind.Flood:
      return fitsFlood(room.width, room.height, configs.flood, TILE_SIZE);
    case DeadlyTrialKind.Pendulums:
      return fitsPendulums(room.width, room.height, configs.pendulums, TILE_SIZE);
  }
}

/**
 * Zabójcza próba na piętrze (krok 195): najwyżej jedna, od szansy wg piętra (`forced` — zawsze, gdy jest pasujący pokój).
 * Rodzaj losowany z wagami; gdy na wylosowany nie ma pokoju, następny w kolejności. Najpierw ślepe odnogi (to wybór
 * gracza, nie przeszkoda na trasie). Własny strumień RNG; null — brak próby.
 */
export function planDeadlyTrial(floor: DungeonFloor, floorNumber: number, configs: TrialConfigs, rng: Rng, forced: TrialForce | null = null): DeadlyTrialPlan | null {
  if (forced === null && !rng.chance(trialChance(configs.trial, floorNumber))) return null;
  const allowed = forced === null ? ALL_TRIAL_KINDS : ALL_TRIAL_KINDS.filter((kind) => forceAllows(forced, kind));
  for (const kind of rollTrialOrder(configs.trial, rng, allowed)) {
    const fitting = floor.rooms.filter((room) => room.kind === RoomKind.Normal && fitsTrial(room, kind, configs));
    const branches = fitting.filter((room) => isDeadEndRoom(floor, room));
    const candidates = branches.length > 0 ? branches : fitting;
    if (candidates.length === 0) continue;
    const room = candidates[rng.int(0, candidates.length - 1)]!;
    return {
      floor: { ...floor, rooms: floor.rooms.map((r) => (r.id === room.id ? { ...r, kind: roomKindOf(kind) } : r)) },
      roomId: room.id,
      kind,
      altarTile: roomCenterTile(room),
    };
  }
  return null;
}
