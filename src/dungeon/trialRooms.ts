import type { Room, TilePoint } from '@/core/dungeonTypes';

/** Kafel ołtarza zabójczej próby: środek pokoju (ołtarz zgniatacza i Memory). */
export function roomCenterTile(room: Room): TilePoint {
  return { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
}
