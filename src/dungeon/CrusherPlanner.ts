import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import { isDeadEndRoom } from '@/dungeon/arenaGates';
import type { CrusherConfig } from '@/systems/Crusher';
import { crusherChance, fitsCrusher } from '@/systems/Crusher';

export interface CrusherPlan {
  /** Piętro z pokojem zmienionym na `RoomKind.Crusher` (planery wrogów, kapliczki i pułapek go pomijają). */
  readonly floor: DungeonFloor;
  readonly roomId: number;
  /** Kafel ołtarza: środek pokoju. */
  readonly altarTile: TilePoint;
}

/**
 * Pokój ołtarza zgniatacza (krok 193): zwykły pokój dość duży na luki i kilka wierszy tłoków, najpierw ślepe odnogi
 * (to wybór gracza, nie przeszkoda na trasie). Szansa wg piętra; `forced` (`?crusher=1`) — zawsze, gdy jest taki pokój.
 * Własny strumień RNG; null — brak pokoju albo los nie przyznał.
 */
export function planCrusherRoom(floor: DungeonFloor, floorNumber: number, config: CrusherConfig, rng: Rng, forced = false): CrusherPlan | null {
  if (!forced && !rng.chance(crusherChance(config, floorNumber))) return null;
  const fitting = floor.rooms.filter((room) => room.kind === RoomKind.Normal && fitsCrusher(room.width, room.height, config));
  const branches = fitting.filter((room) => isDeadEndRoom(floor, room));
  const candidates = branches.length > 0 ? branches : fitting;
  if (candidates.length === 0) return null;
  const room = candidates[rng.int(0, candidates.length - 1)]!;
  return {
    floor: { ...floor, rooms: floor.rooms.map((r) => (r.id === room.id ? { ...r, kind: RoomKind.Crusher } : r)) },
    roomId: room.id,
    altarTile: roomCenterTile(room),
  };
}

export function roomCenterTile(room: Room): TilePoint {
  return { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
}
