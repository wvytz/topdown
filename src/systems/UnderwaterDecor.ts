import type { DungeonFloor, TilePoint } from '@/core/dungeonTypes';
import { TileType } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';

/**
 * Detale dna Zatopionej cysterny (krok 221, uwaga Wicia: „większa szczegółowość”): zmarszczki piasku, kamyki, koralowce,
 * wodorosty, kości, zardzewiałe rury i beczki, muszle i glony na licach murów. Czyste rozmieszczenie z seeda;
 * rysunek (tekstury z kodu) robi `scenes/UnderwaterScene.ts`. Dekoracje nie mają kolizji i omijają drogę do wyrwy.
 */

export type DecorKind = 'ripple' | 'pebbles' | 'coral' | 'fan' | 'kelp' | 'bones' | 'pipe' | 'barrel' | 'shell' | 'algae';

export interface DecorConfig {
  /** Szansa na dekorację danego rodzaju na kaflu (rozstrzygana kolejno, suma < 1). */
  readonly chance: Readonly<Record<DecorKind, number>>;
  /** Ile wariantów rysunku ma rodzaj. */
  readonly variants: Readonly<Record<DecorKind, number>>;
  /** Duże rekwizyty (koralowce, wodorosty, rury, beczki, kości) nie stoją bliżej drogi niż tyle kafli. */
  readonly routeClearTiles: number;
  /** Rozrzut pozycji w kaflu (px). */
  readonly jitterPx: number;
}

export interface DecorItem {
  readonly kind: DecorKind;
  readonly variant: number;
  readonly x: number;
  readonly y: number;
  readonly flip: boolean;
}

export interface DecorAvoid {
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
}

/** Rodzaje potrzebujące muru obok (rosną przy ścianie). */
const WALL_KINDS: ReadonlySet<DecorKind> = new Set(['coral', 'fan', 'kelp', 'pipe', 'barrel']);
/** Duże rekwizyty omijają drogę. */
const BIG_KINDS: ReadonlySet<DecorKind> = new Set(['coral', 'fan', 'kelp', 'pipe', 'barrel', 'bones']);
const ORDER: readonly DecorKind[] = ['kelp', 'coral', 'fan', 'barrel', 'pipe', 'bones', 'shell', 'pebbles', 'ripple'];

function isWall(floor: DungeonFloor, x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= floor.width || y >= floor.height || floor.tiles[y * floor.width + x] === TileType.Wall;
}

export function planDecor(floor: DungeonFloor, tilePx: number, rng: Rng, config: DecorConfig, route: readonly TilePoint[], avoid: readonly DecorAvoid[]): DecorItem[] {
  const clear = config.routeClearTiles;
  const nearRoute = new Set<number>();
  for (const tile of route) {
    for (let dy = -clear; dy <= clear; dy++) for (let dx = -clear; dx <= clear; dx++) nearRoute.add((tile.y + dy) * floor.width + tile.x + dx);
  }
  const items: DecorItem[] = [];
  const pick = (kind: DecorKind): number => Math.floor(rng.next() * config.variants[kind]) % config.variants[kind];
  const jitter = (): number => (rng.next() - 0.5) * 2 * config.jitterPx;
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      if (isWall(floor, x, y)) continue;
      const cx = (x + 0.5) * tilePx;
      const cy = (y + 0.5) * tilePx;
      const blocked = avoid.some((a) => Math.hypot(cx - a.x, cy - a.y) < a.radiusPx);
      const nearWall = isWall(floor, x - 1, y) || isWall(floor, x + 1, y) || isWall(floor, x, y - 1) || isWall(floor, x, y + 1);
      // Glony na licu północnego muru: tuż pod ścianą, zawsze przy drodze też (są płaskie, nie zasłaniają).
      if (isWall(floor, x, y - 1) && rng.next() < config.chance.algae) {
        items.push({ kind: 'algae', variant: pick('algae'), x: cx + jitter(), y: y * tilePx + 6, flip: rng.chance(0.5) });
      }
      const roll = rng.next();
      let acc = 0;
      for (const kind of ORDER) {
        acc += config.chance[kind];
        if (roll >= acc) continue;
        if (WALL_KINDS.has(kind) && !nearWall) break;
        if (BIG_KINDS.has(kind) && (blocked || nearRoute.has(y * floor.width + x))) break;
        items.push({ kind, variant: pick(kind), x: cx + jitter(), y: cy + jitter(), flip: rng.chance(0.5) });
        break;
      }
    }
  }
  return items;
}

/** Punkt na kaflu → środek w px (pomocnik dla wywołujących plan). */
export function tilePoint(tile: TilePoint, tilePx: number): Vector2 {
  return { x: (tile.x + 0.5) * tilePx, y: (tile.y + 0.5) * tilePx };
}
