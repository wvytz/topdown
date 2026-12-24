import { TRAP_VAULT_CONFIG } from '@/config/trapVaultConfig';
import { tileKey } from '@/systems/BiomeProps';
import { sweptTiles } from '@/systems/TrapVault';
import type { DungeonFloor } from '@/core/dungeonTypes';
import { TileType } from '@/core/dungeonTypes';
import type { TrapVaultPlan } from '@/systems/TrapVault';
import type { Vector2 } from '@/core/types';

/** Mapa murów bez filarów — o pojedynczy filar nic się nie opiera. */
export function wallsWithoutPillars(plan: TrapVaultPlan): DungeonFloor {
  const tiles = plan.floor.tiles.slice();
  for (const o of plan.obstacles) if (o.kind === 'pillar') tiles[o.y * plan.floor.width + o.x] = TileType.Floor;
  return { ...plan.floor, tiles };
}

/**
 * Kafle Komnat Pułapek, na których wystrój nie może stanąć (krok 232): pułapki i ich zapowiedzi muszą być widoczne,
 * a skrzynie, drabina i lądowisko — niczym nie przykryte.
 */
export function vaultReservedTiles(plan: TrapVaultPlan, tilePx: number): { reserved: Set<string>; blockedFaces: Set<string> } {
  const reserved = new Set<string>();
  const blockedFaces = new Set<string>();
  const add = (x: number, y: number): void => void reserved.add(tileKey(x, y));
  const around = (at: Vector2, tiles: number): void => {
    const cx = Math.floor(at.x / tilePx);
    const cy = Math.floor(at.y / tilePx);
    for (let y = cy - tiles; y <= cy + tiles; y++) for (let x = cx - tiles; x <= cx + tiles; x++) add(x, y);
  };
  for (const piston of plan.pistons) {
    for (const t of sweptTiles(piston, tilePx)) {
      add(t.x, t.y);
      // Lico nad pasem ściany wysuwanej z północy też zostaje czyste.
      blockedFaces.add(tileKey(t.x, t.y - 1));
    }
  }
  for (const patch of plan.crumbles) for (const t of patch.tiles) add(t.x, t.y);
  for (const band of plan.trapdoors) for (const t of band.tiles) add(t.x, t.y);
  for (const sand of plan.sands) {
    for (let y = Math.floor((sand.y - sand.ry) / tilePx); y <= Math.floor((sand.y + sand.ry) / tilePx); y++) {
      for (let x = Math.floor((sand.x - sand.rx) / tilePx); x <= Math.floor((sand.x + sand.rx) / tilePx); x++) add(x, y);
    }
  }
  for (const turret of plan.darts) {
    // Cała linia strzału: nic nie może jej zasłaniać; strzelnicy w murze nie przykrywamy ozdobą.
    for (let d = 0; d < turret.lengthPx; d += tilePx / 2) add(Math.floor((turret.x + turret.dirX * d) / tilePx), Math.floor((turret.y + turret.dirY * d) / tilePx));
    const wallX = Math.floor((turret.x - turret.dirX * 2) / tilePx);
    const wallY = Math.floor((turret.y - turret.dirY * 2) / tilePx);
    for (let dx = -1; dx <= 1; dx++) blockedFaces.add(tileKey(wallX + dx, wallY));
  }
  for (const cache of plan.caches) around(cache, 1);
  for (const o of plan.obstacles) {
    add(o.x, o.y);
    add(o.x, o.y - 1);
    blockedFaces.add(tileKey(o.x, o.y));
  }
  around(plan.exit, 2);
  around(plan.spawn, Math.min(1, TRAP_VAULT_CONFIG.obstacles.spawnClearTiles));
  return { reserved, blockedFaces };
}
