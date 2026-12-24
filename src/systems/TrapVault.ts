import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind, TileType } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import type { GoldCache, IntSpan } from '@/systems/Underwater';
import { shortestRoute, withoutStairs } from '@/systems/Underwater';
import type { CreatureSpawn, CreaturesConfig } from '@/systems/VaultCreatures';
import { planCreatures } from '@/systems/VaultCreatures';

/**
 * Komnaty Pułapek (krok 226): piętro niżej po zaliczeniu próby ruchomych ścian (zgniatacz). Czysta logika: plan sal
 * (ruchome ściany, kruszące się płyty, ruchome piaski, zapadnie, strzałki, skrzynie, drabina) i automaty pułapek.
 * Phaser (`scenes/TrapVaultScene.ts`) tylko rysuje i stosuje wyniki do bohaterów.
 */

export enum VaultHazard {
  Walls = 'walls',
  Crumble = 'crumble',
  Sand = 'sand',
  Trapdoors = 'trapdoors',
  Darts = 'darts',
}

export type WallSide = 'n' | 's' | 'w' | 'e';

export interface TrapVaultConfig {
  readonly enabled: boolean;
  /** Piętro, wg którego generator układa mapę (rozmiar i liczba pokojów). */
  readonly generatorFloor: number;
  readonly seedSalt: number;
  /** Ile ms po końcu próby zgniatacza otwiera się klapa pod bohaterami. */
  readonly dropDelayMs: number;
  readonly rooms: {
    /** Ile pułapek w sali (zakres); w sali bliżej drabiny o jedną więcej. */
    readonly hazardsPerRoom: IntSpan;
    /** Od jakiego ułamka drogi sala dostaje dodatkową pułapkę. */
    readonly denseFromFraction: number;
    readonly weights: Readonly<Record<VaultHazard, number>>;
    /** W promieniu tylu kafli od drabiny nie ma pułapek (oprócz strzałek z daleka). */
    readonly exitClearTiles: number;
  };
  readonly walls: {
    /** Szansa, że sala jest „ścienna” (większość ścian ruchoma); w pozostałych salach losowa część. */
    readonly mostRoomChance: number;
    readonly mostSegmentChance: number;
    readonly someSegmentChance: number;
    readonly lengthTiles: IntSpan;
    readonly depthTiles: IntSpan;
    readonly cycle: { readonly restMs: number; readonly warnMs: number; readonly extendMs: number; readonly holdMs: number; readonly retractMs: number };
    /** Obrażenia z uderzenia czołem ściany (raz na wysunięcie) i ze zgniecenia. */
    readonly shoveDamage: number;
    readonly crushDamage: number;
    readonly knockbackPx: number;
    readonly halfBody: number;
  };
  readonly crumble: {
    readonly patchTiles: IntSpan;
    /** Od nadepnięcia do pęknięcia płyty (telegraf drżenia) i od pęknięcia do zapadnięcia. */
    readonly crackMs: number;
    readonly fallMs: number;
    /** Po tylu ms od pęknięcia płyta przekazuje pęknięcie sąsiadkom. */
    readonly spreadMs: number;
    readonly fallDamage: number;
  };
  readonly sand: {
    readonly radiusTiles: IntSpan;
    readonly slowPct: number;
    readonly slowDurationMs: number;
    /** Wciąganie ku środkowi wiru (px/s) przy brzegu i w środku. */
    readonly pullPx: number;
  };
  readonly trapdoors: {
    readonly depthTiles: IntSpan;
    readonly warnMs: number;
    readonly openMs: number;
    readonly fallDamage: number;
  };
  readonly darts: {
    readonly perRoom: IntSpan;
    readonly telegraphMs: number;
    readonly cycleMs: number;
    readonly speedPx: number;
    readonly damage: number;
    readonly knockbackPx: number;
    readonly hitRadiusPx: number;
  };
  /** Przeszkody w salach: filary (pełny kafel pośrodku) i wystające cegły (garby muru); zmieniają kafle mapy na mur. */
  readonly obstacles: {
    /** 1 filar na tyle kafli powierzchni sali (zaokrąglone w dół), najwyżej `maxPerRoom`. */
    readonly tilesPerPillar: number;
    readonly maxPerRoom: number;
    /** Szansa na wystającą cegłę przy murze (na salę). */
    readonly stubChance: number;
    /** Tyle kafli wokół startu zostaje bez przeszkód. */
    readonly spawnClearTiles: number;
  };
  readonly creatures: CreaturesConfig;
  readonly caches: {
    readonly count: number;
    readonly radiusPx: number;
    readonly gold: { readonly base: number; readonly perFloor: number };
  };
  readonly exit: { readonly radiusPx: number; readonly climbMs: number };
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface WallPiston {
  readonly id: number;
  readonly roomId: number;
  readonly side: WallSide;
  /** Kierunek ruchu (do wnętrza sali). */
  readonly dirX: number;
  readonly dirY: number;
  /** Początek odcinka na linii muru (px). */
  readonly fx: number;
  readonly fy: number;
  readonly lengthPx: number;
  readonly depthPx: number;
  readonly offsetMs: number;
}

export interface CrumblePatch {
  readonly id: number;
  readonly roomId: number;
  readonly tiles: readonly TilePoint[];
}

export interface SandPatch {
  readonly id: number;
  readonly roomId: number;
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}

export interface TrapdoorBand {
  readonly id: number;
  readonly roomId: number;
  readonly tiles: readonly TilePoint[];
}

export interface DartTurret {
  readonly id: number;
  readonly roomId: number;
  readonly side: WallSide;
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  /** Długość linii strzału (px) — do przeciwległego muru. */
  readonly lengthPx: number;
  readonly offsetMs: number;
}

export interface VaultRoomPlan {
  readonly roomId: number;
  readonly hazards: readonly VaultHazard[];
}

export interface TrapVaultPlan {
  /** Poziom bez schodów (blok schodów to zwykła podłoga, w jego środku stoi drabina). */
  readonly floor: DungeonFloor;
  readonly spawn: Vector2;
  readonly exit: Vector2;
  readonly exitTile: TilePoint;
  /** Najkrótsza droga start → drabina (kafle). */
  readonly route: readonly TilePoint[];
  readonly rooms: readonly VaultRoomPlan[];
  readonly pistons: readonly WallPiston[];
  readonly crumbles: readonly CrumblePatch[];
  readonly sands: readonly SandPatch[];
  readonly trapdoors: readonly TrapdoorBand[];
  readonly darts: readonly DartTurret[];
  readonly caches: readonly GoldCache[];
  /** Filary i cegły, które w `floor` są już murem (lista do rysowania detali). */
  readonly obstacles: readonly ObstacleTile[];
  readonly creatures: readonly CreatureSpawn[];
}

export type ObstacleKind = 'pillar' | 'stub';

export interface ObstacleTile extends TilePoint {
  readonly kind: ObstacleKind;
}

const FOOTPRINT_ORDER: readonly VaultHazard[] = [VaultHazard.Trapdoors, VaultHazard.Walls, VaultHazard.Crumble, VaultHazard.Sand, VaultHazard.Darts];
const SIDES: readonly WallSide[] = ['n', 's', 'w', 'e'];
const DIRS: Readonly<Record<WallSide, readonly [number, number]>> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const key = (x: number, y: number): string => `${x},${y}`;

function isFloor(floor: DungeonFloor, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < floor.width && y < floor.height && floor.tiles[y * floor.width + x] !== TileType.Wall;
}

/** Czy punkt (px) leży w murze (albo poza planszą) — kolizja dla odpychania ściany i strzałek. */
export function solidAt(floor: DungeonFloor, tilePx: number, x: number, y: number): boolean {
  return !isFloor(floor, Math.floor(x / tilePx), Math.floor(y / tilePx));
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function inRoom(room: Room, x: number, y: number): boolean {
  return x >= room.x && y >= room.y && x < room.x + room.width && y < room.y + room.height;
}

/** Współrzędne (wzdłuż muru) wejść w danym boku sali — kafle pierścienia tuż za obrysem. */
function entranceAlong(floor: DungeonFloor, room: Room, side: WallSide): number[] {
  const out: number[] = [];
  if (side === 'n' || side === 's') {
    const y = side === 'n' ? room.y - 1 : room.y + room.height;
    for (let x = room.x; x < room.x + room.width; x++) if (isFloor(floor, x, y)) out.push(x);
  } else {
    const x = side === 'w' ? room.x - 1 : room.x + room.width;
    for (let y = room.y; y < room.y + room.height; y++) if (isFloor(floor, x, y)) out.push(y);
  }
  return out;
}

/** Prostokąt ściany o wysunięciu `ext` (px). */
export function pistonRect(p: WallPiston, ext: number): Rect {
  switch (p.side) {
    case 'n':
      return { x: p.fx, y: p.fy, w: p.lengthPx, h: ext };
    case 's':
      return { x: p.fx, y: p.fy - ext, w: p.lengthPx, h: ext };
    case 'w':
      return { x: p.fx, y: p.fy, w: ext, h: p.lengthPx };
    case 'e':
      return { x: p.fx - ext, y: p.fy, w: ext, h: p.lengthPx };
  }
}

export enum PistonPhase {
  Rest = 'rest',
  Warn = 'warn',
  Extend = 'extend',
  Hold = 'hold',
  Retract = 'retract',
}

export interface PistonState {
  readonly phase: PistonPhase;
  readonly progress: number;
  /** Wysunięcie w px (0..depthPx). */
  readonly ext: number;
  /** Numer cyklu — jedno wysunięcie rani bohatera najwyżej raz. */
  readonly cycle: number;
}

export function pistonCycleMs(cycle: TrapVaultConfig['walls']['cycle']): number {
  return cycle.restMs + cycle.warnMs + cycle.extendMs + cycle.holdMs + cycle.retractMs;
}

export function pistonState(p: WallPiston, cfg: TrapVaultConfig['walls'], now: number): PistonState {
  const c = cfg.cycle;
  const total = pistonCycleMs(c);
  const shifted = now + p.offsetMs;
  const cycle = Math.floor(shifted / total);
  const t = ((shifted % total) + total) % total;
  if (t < c.restMs) return { phase: PistonPhase.Rest, progress: t / c.restMs, ext: 0, cycle };
  const warnEnd = c.restMs + c.warnMs;
  if (t < warnEnd) return { phase: PistonPhase.Warn, progress: (t - c.restMs) / c.warnMs, ext: 0, cycle };
  const extendEnd = warnEnd + c.extendMs;
  if (t < extendEnd) {
    const u = (t - warnEnd) / c.extendMs;
    return { phase: PistonPhase.Extend, progress: u, ext: p.depthPx * (1 - (1 - u) ** 3), cycle };
  }
  const holdEnd = extendEnd + c.holdMs;
  if (t < holdEnd) return { phase: PistonPhase.Hold, progress: (t - extendEnd) / c.holdMs, ext: p.depthPx, cycle };
  const u = (t - holdEnd) / c.retractMs;
  return { phase: PistonPhase.Retract, progress: u, ext: p.depthPx * (1 - u), cycle };
}

export interface SqueezeResult {
  readonly kind: 'free' | 'pushed' | 'crushed';
  readonly x: number;
  readonly y: number;
}

/**
 * Ściana względem bohatera (środek `at`, połowa ciała `half`): wolny, odepchnięty przed czoło ściany, albo zgnieciony,
 * gdy odepchnięcie wpadłoby w mur. `blocked(x, y)` mówi, czy punkt jest murem.
 */
export function resolvePiston(p: WallPiston, ext: number, at: Vector2, half: number, blocked: (x: number, y: number) => boolean): SqueezeResult {
  if (ext <= 0.5) return { kind: 'free', ...at };
  const r = pistonRect(p, ext);
  if (at.x < r.x - half || at.x > r.x + r.w + half || at.y < r.y - half || at.y > r.y + r.h + half) return { kind: 'free', ...at };
  const target = { x: at.x, y: at.y };
  if (p.dirY > 0) target.y = r.y + r.h + half;
  else if (p.dirY < 0) target.y = r.y - half;
  else if (p.dirX > 0) target.x = r.x + r.w + half;
  else target.x = r.x - half;
  const crushed = [[0, 0], [half, 0], [-half, 0], [0, half], [0, -half]].some(([dx, dy]) => blocked(target.x + dx!, target.y + dy!));
  return crushed ? { kind: 'crushed', ...at } : { kind: 'pushed', ...target };
}

function tileCenter(tile: TilePoint, tilePx: number): Vector2 {
  return { x: (tile.x + 0.5) * tilePx, y: (tile.y + 0.5) * tilePx };
}

/** Kafle zamiatane przez ścianę przy pełnym wysunięciu. */
export function sweptTiles(p: WallPiston, tilePx: number): TilePoint[] {
  const r = pistonRect(p, p.depthPx);
  const out: TilePoint[] = [];
  for (let y = Math.floor(r.y / tilePx); y < Math.ceil((r.y + r.h) / tilePx); y++) {
    for (let x = Math.floor(r.x / tilePx); x < Math.ceil((r.x + r.w) / tilePx); x++) out.push({ x, y });
  }
  return out;
}

/** Czy od `from` do `to` jest droga po podłodze z pominięciem `blocked` (kafle). */
export function reachable(floor: DungeonFloor, from: TilePoint, to: TilePoint, blocked: ReadonlySet<string>): boolean {
  const seen = new Set<string>([key(from.x, from.y)]);
  const queue: TilePoint[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const k = key(nx, ny);
      if (seen.has(k) || blocked.has(k) || !isFloor(floor, nx, ny)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

interface PlanContext {
  readonly floor: DungeonFloor;
  readonly tilePx: number;
  readonly config: TrapVaultConfig;
  readonly rng: Rng;
  readonly lane: ReadonlySet<string>;
  readonly exitTile: TilePoint;
  readonly used: Set<string>;
  readonly pistons: WallPiston[];
  readonly crumbles: CrumblePatch[];
  readonly sands: SandPatch[];
  readonly trapdoors: TrapdoorBand[];
  readonly darts: DartTurret[];
}

function nearExit(ctx: PlanContext, tile: TilePoint): boolean {
  return Math.hypot(tile.x - ctx.exitTile.x, tile.y - ctx.exitTile.y) <= ctx.config.rooms.exitClearTiles;
}

function placeWalls(ctx: PlanContext, room: Room): boolean {
  const { config, rng, tilePx } = ctx;
  const w = config.walls;
  const segmentChance = rng.chance(w.mostRoomChance) ? w.mostSegmentChance : w.someSegmentChance;
  let placed = 0;
  const cycleMs = pistonCycleMs(w.cycle);
  for (const side of shuffled(SIDES, rng)) {
    if (!rng.chance(segmentChance)) continue;
    const horizontal = side === 'n' || side === 's';
    const span = horizontal ? room.width : room.height;
    const across = horizontal ? room.height : room.width;
    const maxLength = Math.min(w.lengthTiles.max, span - 2);
    const maxDepth = Math.min(w.depthTiles.max, Math.floor((across - 2) / 2));
    if (maxLength < w.lengthTiles.min || maxDepth < w.depthTiles.min) continue;
    const length = rng.int(w.lengthTiles.min, maxLength);
    const depth = rng.int(w.depthTiles.min, maxDepth);
    const doors = entranceAlong(ctx.floor, room, side);
    for (let attempt = 0; attempt < 6; attempt++) {
      const start = rng.int(0, span - length);
      const first = (horizontal ? room.x : room.y) + start;
      // Odcinek nie może zasłaniać wejścia ani sąsiadować z nim.
      if (doors.some((d) => d >= first - 1 && d <= first + length)) continue;
      const [dirX, dirY] = DIRS[side];
      const fx = horizontal ? first * tilePx : side === 'w' ? room.x * tilePx : (room.x + room.width) * tilePx;
      const fy = horizontal ? (side === 'n' ? room.y * tilePx : (room.y + room.height) * tilePx) : first * tilePx;
      const piston: WallPiston = {
        id: ctx.pistons.length,
        roomId: room.id,
        side,
        dirX,
        dirY,
        fx,
        fy,
        lengthPx: length * tilePx,
        depthPx: depth * tilePx,
        offsetMs: Math.round((placed * cycleMs) / 2.3 + rng.next() * cycleMs * 0.35) % cycleMs,
      };
      const swept = sweptTiles(piston, tilePx);
      if (swept.some((t) => ctx.used.has(key(t.x, t.y)) || nearExit(ctx, t))) continue;
      for (const t of swept) ctx.used.add(key(t.x, t.y));
      ctx.pistons.push(piston);
      placed++;
      break;
    }
  }
  return placed > 0;
}

function placeCrumble(ctx: PlanContext, room: Room): boolean {
  const { config, rng } = ctx;
  for (let attempt = 0; attempt < 14; attempt++) {
    const w = rng.int(config.crumble.patchTiles.min, Math.min(config.crumble.patchTiles.max, room.width - 2));
    const h = rng.int(config.crumble.patchTiles.min, Math.min(config.crumble.patchTiles.max, room.height - 2));
    if (w < config.crumble.patchTiles.min || h < config.crumble.patchTiles.min) return false;
    const x0 = rng.int(room.x + 1, room.x + room.width - 1 - w);
    const y0 = rng.int(room.y + 1, room.y + room.height - 1 - h);
    const tiles: TilePoint[] = [];
    let ok = true;
    for (let y = y0; y < y0 + h && ok; y++) {
      for (let x = x0; x < x0 + w; x++) {
        // Droga bohatera przez salę zostaje trwałym kamieniem.
        if (ctx.used.has(key(x, y)) || ctx.lane.has(key(x, y)) || nearExit(ctx, { x, y })) {
          ok = false;
          break;
        }
        tiles.push({ x, y });
      }
    }
    if (!ok) continue;
    for (const t of tiles) ctx.used.add(key(t.x, t.y));
    ctx.crumbles.push({ id: ctx.crumbles.length, roomId: room.id, tiles });
    return true;
  }
  return false;
}

function placeSand(ctx: PlanContext, room: Room): boolean {
  const { config, rng, tilePx } = ctx;
  for (let attempt = 0; attempt < 12; attempt++) {
    const rxT = rng.int(config.sand.radiusTiles.min, config.sand.radiusTiles.max);
    const ryT = rng.int(config.sand.radiusTiles.min, config.sand.radiusTiles.max);
    const cx = rng.int(room.x + 1, room.x + room.width - 2);
    const cy = rng.int(room.y + 1, room.y + room.height - 2);
    const tiles: TilePoint[] = [];
    for (let y = Math.floor(cy - ryT); y <= Math.ceil(cy + ryT); y++) {
      for (let x = Math.floor(cx - rxT); x <= Math.ceil(cx + rxT); x++) {
        if (!inRoom(room, x, y)) continue;
        if (((x - cx) / rxT) ** 2 + ((y - cy) / ryT) ** 2 <= 1) tiles.push({ x, y });
      }
    }
    if (tiles.some((t) => ctx.used.has(key(t.x, t.y)) || nearExit(ctx, t))) continue;
    for (const t of tiles) ctx.used.add(key(t.x, t.y));
    const center = tileCenter({ x: cx, y: cy }, tilePx);
    ctx.sands.push({ id: ctx.sands.length, roomId: room.id, x: center.x, y: center.y, rx: (rxT + 0.5) * tilePx, ry: (ryT + 0.5) * tilePx });
    return true;
  }
  return false;
}

function placeTrapdoors(ctx: PlanContext, room: Room, route: readonly TilePoint[]): boolean {
  const { config, rng } = ctx;
  const laneTiles = route.filter((t) => inRoom(room, t.x, t.y) && t.x > room.x && t.y > room.y && t.x < room.x + room.width - 1 && t.y < room.y + room.height - 1);
  if (laneTiles.length === 0) return false;
  for (let attempt = 0; attempt < 16; attempt++) {
    const at = laneTiles[rng.int(0, laneTiles.length - 1)]!;
    const index = route.findIndex((t) => t.x === at.x && t.y === at.y);
    const prev = route[Math.max(0, index - 1)]!;
    const next = route[Math.min(route.length - 1, index + 1)]!;
    // Pas w poprzek kierunku marszu: bohater idzie poziomo → pas pionowy.
    const walkingHorizontally = Math.abs(next.x - prev.x) >= Math.abs(next.y - prev.y);
    const depth = rng.int(config.trapdoors.depthTiles.min, config.trapdoors.depthTiles.max);
    const tiles: TilePoint[] = [];
    if (walkingHorizontally) {
      for (let x = at.x; x < at.x + depth; x++) for (let y = room.y; y < room.y + room.height; y++) if (inRoom(room, x, y)) tiles.push({ x, y });
    } else {
      for (let y = at.y; y < at.y + depth; y++) for (let x = room.x; x < room.x + room.width; x++) if (inRoom(room, x, y)) tiles.push({ x, y });
    }
    if (tiles.length < depth * 3 || tiles.some((t) => ctx.used.has(key(t.x, t.y)) || nearExit(ctx, t))) continue;
    for (const t of tiles) ctx.used.add(key(t.x, t.y));
    ctx.trapdoors.push({ id: ctx.trapdoors.length, roomId: room.id, tiles });
    return true;
  }
  return false;
}

function placeDarts(ctx: PlanContext, room: Room): boolean {
  const { config, rng, tilePx } = ctx;
  const count = rng.int(config.darts.perRoom.min, config.darts.perRoom.max);
  const taken = new Set<string>();
  let placed = 0;
  for (let k = 0; k < count; k++) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const side = SIDES[rng.int(0, SIDES.length - 1)]!;
      const horizontal = side === 'n' || side === 's';
      const span = horizontal ? room.width : room.height;
      const first = horizontal ? room.x : room.y;
      const along = first + rng.int(0, span - 1);
      if (entranceAlong(ctx.floor, room, side).some((d) => Math.abs(d - along) <= 1)) continue;
      const lineKey = `${horizontal ? 'c' : 'r'}${along}`;
      if (taken.has(lineKey)) continue;
      taken.add(lineKey);
      const [dirX, dirY] = DIRS[side];
      const x = horizontal ? (along + 0.5) * tilePx : side === 'w' ? room.x * tilePx : (room.x + room.width) * tilePx;
      const y = horizontal ? (side === 'n' ? room.y * tilePx : (room.y + room.height) * tilePx) : (along + 0.5) * tilePx;
      const length = (horizontal ? room.height : room.width) * tilePx;
      ctx.darts.push({ id: ctx.darts.length, roomId: room.id, side, x, y, dirX, dirY, lengthPx: length, offsetMs: rng.int(0, config.darts.cycleMs - 1) });
      placed++;
      break;
    }
  }
  return placed > 0;
}

function pickHazards(count: number, weights: TrapVaultConfig['rooms']['weights'], rng: Rng): VaultHazard[] {
  const pool = (Object.keys(weights) as VaultHazard[]).filter((h) => weights[h] > 0);
  const picked: VaultHazard[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, h) => sum + weights[h], 0);
    let roll = rng.next() * total;
    let index = 0;
    for (; index < pool.length - 1; index++) {
      roll -= weights[pool[index]!];
      if (roll < 0) break;
    }
    picked.push(pool.splice(index, 1)[0]!);
  }
  return picked;
}

function roomOfTile(floor: DungeonFloor, tile: TilePoint): Room | null {
  return floor.rooms.find((r) => inRoom(r, tile.x, tile.y)) ?? null;
}

/**
 * Układa Komnaty Pułapek na piętrze z generatora: start = miejsce startu piętra (sala bez pułapek), drabina = środek
 * bloku schodów w arenie (najdalej od startu). Każda inna sala dostaje 2–3 pułapki (więcej bliżej drabiny); droga
 * bohatera przez salę zostaje z trwałego kamienia, a przy pełnym wysunięciu wszystkich ścian zawsze da się dojść do
 * drabiny i do każdej skrzyni. Sala z drabiną (arena) zostaje bez pułapek — to gabinet złola (krok 235).
 */
export function planTrapVault(source: DungeonFloor, tilePx: number, config: TrapVaultConfig, floorNumber: number, rng: Rng): TrapVaultPlan {
  const floor = withoutStairs(source);
  const exitTile: TilePoint = { x: source.stairs.x + 1, y: source.stairs.y + 1 };
  const spawnTile = source.playerSpawn;
  const route = shortestRoute(floor, spawnTile, exitTile);
  const lane = new Set(route.map((t) => key(t.x, t.y)));
  const ctx: PlanContext = { floor, tilePx, config, rng, lane, exitTile, used: new Set(), pistons: [], crumbles: [], sands: [], trapdoors: [], darts: [] };

  // Kolejność sal po drodze: im dalej od startu, tym gęściej.
  const firstIndex = (room: Room): number => {
    const i = route.findIndex((t) => inRoom(room, t.x, t.y));
    return i < 0 ? Math.floor(route.length / 2) : i;
  };
  const rooms: VaultRoomPlan[] = [];
  const ordered = floor.rooms.filter((r) => r.kind !== RoomKind.Start).sort((a, b) => firstIndex(a) - firstIndex(b));
  for (const room of ordered) {
    const fraction = route.length > 0 ? firstIndex(room) / route.length : 0.5;
    // Sala z drabiną to gabinet złola (krok 235, `systems/FinalRoom.ts`): bez pułapek i przeszkód.
    if (inRoom(room, exitTile.x, exitTile.y)) {
      rooms.push({ roomId: room.id, hazards: [] });
      continue;
    }
    let count = rng.int(config.rooms.hazardsPerRoom.min, config.rooms.hazardsPerRoom.max);
    if (fraction >= config.rooms.denseFromFraction) count++;
    const hazards: VaultHazard[] = [];
    // Kolejność losowana z wag; gdy pułapka nie mieści się w sali, próbujemy następnej, aż będzie ich tyle, ile trzeba.
    const picks = pickHazards(Object.keys(config.rooms.weights).length, config.rooms.weights, rng);
    // Pułapki o dużym śladzie (pas zapadni, ściany) układamy pierwsze, by inne ich nie wyparły z sali.
    const footprint = (h: VaultHazard): number => FOOTPRINT_ORDER.indexOf(h);
    const order = [...picks.slice(0, count).sort((a, b) => footprint(a) - footprint(b)), ...picks.slice(count)];
    for (const hazard of order) {
      if (hazards.length >= count) break;
      const ok =
        hazard === VaultHazard.Walls
          ? placeWalls(ctx, room)
          : hazard === VaultHazard.Crumble
            ? placeCrumble(ctx, room)
            : hazard === VaultHazard.Sand
              ? placeSand(ctx, room)
              : hazard === VaultHazard.Trapdoors
                ? placeTrapdoors(ctx, room, route)
                : placeDarts(ctx, room);
      if (ok) hazards.push(hazard);
    }
    rooms.push({ roomId: room.id, hazards });
  }

  // Ściany nie mogą zamknąć drogi: gdy po pełnym wysunięciu wszystkich nie ma przejścia, zdejmujemy ostatnie.
  const caches = placeCaches(ctx, floorNumber, rooms);
  const blockedBy = (pistons: readonly WallPiston[]): Set<string> => new Set(pistons.flatMap((p) => sweptTiles(p, tilePx).map((t) => key(t.x, t.y))));
  const targets = (): TilePoint[] => [exitTile, ...caches.map((c) => ({ x: Math.floor(c.x / tilePx), y: Math.floor(c.y / tilePx) }))];
  while (ctx.pistons.length > 0) {
    const blocked = blockedBy(ctx.pistons);
    if (targets().every((to) => reachable(floor, spawnTile, to, blocked))) break;
    ctx.pistons.pop();
  }

  // Przeszkody (mur w środku sali) i mobki: po pułapkach i skrzyniach, na wolnych kaflach; droga do drabiny i skrzyń zostaje otwarta.
  const blockedByPistons = blockedBy(ctx.pistons);
  const obstacles = placeObstacles(ctx, caches, blockedByPistons, targets(), spawnTile);
  const finalFloor = obstacles.length > 0 ? withObstacles(floor, obstacles) : floor;
  const occupied = new Set<string>([...ctx.used, ...blockedByPistons, ...obstacles.map((o) => key(o.x, o.y)), ...ctx.crumbles.flatMap((c) => c.tiles.map((t) => key(t.x, t.y))), ...ctx.trapdoors.flatMap((b) => b.tiles.map((t) => key(t.x, t.y)))]);
  const creatures = planCreatures(finalFloor, tilePx, config.creatures, spawnTile, exitTile, occupied, rng);

  return {
    floor: finalFloor,
    spawn: tileCenter(spawnTile, tilePx),
    exit: tileCenter(exitTile, tilePx),
    exitTile,
    route,
    rooms,
    pistons: ctx.pistons,
    crumbles: ctx.crumbles,
    sands: ctx.sands,
    trapdoors: ctx.trapdoors,
    darts: ctx.darts,
    caches,
    obstacles,
    creatures,
  };
}

function withObstacles(floor: DungeonFloor, obstacles: readonly TilePoint[]): DungeonFloor {
  const tiles = floor.tiles.slice();
  for (const o of obstacles) tiles[o.y * floor.width + o.x] = TileType.Wall;
  return { ...floor, tiles };
}

/**
 * Filary w głębi sal (z wolnym kaflem wokół, nigdy na drodze, pułapce, skrzyni ani dziurze pod ścianą) i wystające cegły
 * przy murach. Każda przeszkoda jest sprawdzana: po jej dołożeniu start nadal łączy się ze wszystkimi celami, także przy
 * pełnym wysunięciu ścian.
 */
function placeObstacles(ctx: PlanContext, caches: readonly GoldCache[], pistonTiles: ReadonlySet<string>, targets: readonly TilePoint[], spawn: TilePoint): ObstacleTile[] {
  const { floor, config, rng, tilePx } = ctx;
  const cfg = config.obstacles;
  const out: ObstacleTile[] = [];
  const taken = new Set<string>([...ctx.used, ...pistonTiles, ...ctx.lane]);
  for (const c of caches) taken.add(key(Math.floor(c.x / tilePx), Math.floor(c.y / tilePx)));
  for (const p of ctx.crumbles) for (const t of p.tiles) taken.add(key(t.x, t.y));
  for (const b of ctx.trapdoors) for (const t of b.tiles) taken.add(key(t.x, t.y));
  for (const patch of ctx.sands) {
    const cx = Math.floor(patch.x / tilePx);
    const cy = Math.floor(patch.y / tilePx);
    const r = Math.ceil(Math.max(patch.rx, patch.ry) / tilePx) + 1;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) taken.add(key(x, y));
  }
  // Pasy strzałek (cała kolumna / rząd sali) zostają wolne, żeby pocisk nie leciał przez kamień.
  const dartCols = new Set<string>();
  for (const d of ctx.darts) dartCols.add(d.side === 'n' || d.side === 's' ? `c${d.roomId}:${Math.floor(d.x / tilePx)}` : `r${d.roomId}:${Math.floor(d.y / tilePx)}`);

  const tryAdd = (tile: ObstacleTile): boolean => {
    const trial = withObstacles(floor, [...out, tile]);
    const blocked = new Set<string>(pistonTiles);
    if (!targets.every((to) => reachable(trial, spawn, to, blocked))) return false;
    out.push(tile);
    taken.add(key(tile.x, tile.y));
    return true;
  };
  const free = (x: number, y: number): boolean => isFloor(floor, x, y);

  for (const room of floor.rooms) {
    if (inRoom(room, ctx.exitTile.x, ctx.exitTile.y)) continue;
    const area = room.width * room.height;
    const pillars = Math.min(cfg.maxPerRoom, Math.floor(area / cfg.tilesPerPillar));
    let placed = 0;
    for (let attempt = 0; attempt < 30 && placed < pillars; attempt++) {
      // Wnętrze sali z marginesem 1 kafla od murów: wokół filara zawsze da się przejść.
      if (room.width < 5 || room.height < 5) break;
      const x = room.x + 1 + rng.int(0, room.width - 3);
      const y = room.y + 1 + rng.int(0, room.height - 3);
      const k = key(x, y);
      if (taken.has(k) || dartCols.has(`c${room.id}:${x}`) || dartCols.has(`r${room.id}:${y}`)) continue;
      if (Math.hypot(x - spawn.x, y - spawn.y) < cfg.spawnClearTiles || nearExit(ctx, { x, y })) continue;
      // Odstęp od innych przeszkód i od kafli pułapek (8-sąsiedztwo), by nie powstawały wąskie szczeliny ani zamknięte kieszenie.
      let crowded = false;
      for (let dy = -1; dy <= 1 && !crowded; dy++) for (let dx = -1; dx <= 1; dx++) if (out.some((o) => o.x === x + dx && o.y === y + dy) || (ctx.used.has(key(x + dx, y + dy)) && (dx !== 0 || dy !== 0))) { crowded = true; break; }
      if (crowded || !free(x, y)) continue;
      if (tryAdd({ x, y, kind: 'pillar' })) placed++;
    }
    // Wystająca cegła: jeden kafel przy murze o trzech murowych sąsiadach z zewnątrz (bez przejść i wejść).
    if (rng.next() < cfg.stubChance && room.width >= 5 && room.height >= 5) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const horizontal = rng.next() < 0.5;
        const north = rng.next() < 0.5;
        const along = horizontal ? room.x + 1 + rng.int(0, room.width - 3) : room.y + 1 + rng.int(0, room.height - 3);
        const west = rng.next() < 0.5;
        const x = horizontal ? along : west ? room.x : room.x + room.width - 1;
        const y = horizontal ? (north ? room.y : room.y + room.height - 1) : along;
        const [ox, oy] = horizontal ? [0, north ? -1 : 1] : [west ? -1 : 1, 0];
        const [sx, sy] = horizontal ? [1, 0] : [0, 1];
        const wallsAround = [-1, 0, 1].every((d) => !free(x + ox + sx * d, y + oy + sy * d));
        if (!wallsAround || taken.has(key(x, y)) || Math.hypot(x - spawn.x, y - spawn.y) < cfg.spawnClearTiles || nearExit(ctx, { x, y })) continue;
        if (dartCols.has(`c${room.id}:${x}`) || dartCols.has(`r${room.id}:${y}`)) continue;
        if (out.some((o) => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1)) continue;
        if (tryAdd({ x, y, kind: 'stub' })) break;
      }
    }
  }
  return out;
}

/** Skrzynie ze złotem: przede wszystkim na kruchych płytach (nagroda za ryzyko), potem w środku sal bez pułapek na tym miejscu. */
function placeCaches(ctx: PlanContext, floorNumber: number, rooms: readonly VaultRoomPlan[]): GoldCache[] {
  const { config, tilePx } = ctx;
  const gold = Math.max(1, Math.round(config.caches.gold.base + config.caches.gold.perFloor * Math.max(0, floorNumber - 1)));
  const caches: GoldCache[] = [];
  const add = (tile: TilePoint): void => {
    const at = tileCenter(tile, tilePx);
    caches.push({ x: at.x, y: at.y, radius: config.caches.radiusPx, gold });
  };
  for (const patch of ctx.crumbles) {
    if (caches.length >= config.caches.count) break;
    const mid = patch.tiles[Math.floor(patch.tiles.length / 2)]!;
    add(mid);
  }
  // Brakujące skrzynie: środek najgłębszych sal, o ile ten kafel jest wolny.
  const deepest = [...rooms].reverse();
  for (const entry of deepest) {
    if (caches.length >= config.caches.count) break;
    const room = ctx.floor.rooms[entry.roomId];
    if (!room || inRoom(room, ctx.exitTile.x, ctx.exitTile.y)) continue;
    const center: TilePoint = { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
    if (ctx.used.has(key(center.x, center.y)) || caches.some((c) => Math.floor(c.x / tilePx) === center.x && Math.floor(c.y / tilePx) === center.y)) continue;
    ctx.used.add(key(center.x, center.y));
    add(center);
  }
  return caches;
}

/** Wir piasku pod punktem (albo null) i wektor wciągania ku środkowi (px/s, siła rośnie ku środkowi). */
export function sandPullAt(sands: readonly SandPatch[], at: Vector2, pullPx: number): { patch: SandPatch; pull: Vector2 } | null {
  for (const patch of sands) {
    const nx = (at.x - patch.x) / patch.rx;
    const ny = (at.y - patch.y) / patch.ry;
    const d = Math.hypot(nx, ny);
    if (d > 1) continue;
    const length = Math.hypot(patch.x - at.x, patch.y - at.y) || 1;
    const strength = pullPx * (0.45 + 0.55 * (1 - d));
    return { patch, pull: { x: ((patch.x - at.x) / length) * strength, y: ((patch.y - at.y) / length) * strength } };
  }
  return null;
}

// ───────────────────────── automaty: kruche płyty ─────────────────────────

export enum CrumblePhase {
  Solid = 'solid',
  Cracked = 'cracked',
  Fallen = 'fallen',
}

export interface CrumbleEvent {
  readonly kind: 'crack' | 'fall';
  readonly tile: TilePoint;
}

interface CrumbleCell {
  phase: CrumblePhase;
  /** Kiedy pękła (ms). */
  at: number;
  spread: boolean;
}

/** Kruche płyty: nadepnięta płyta pęka, po `spreadMs` zaraża sąsiadki z tego samego pola, po `fallMs` zapada się na stałe. */
export class CrumbleField {
  private readonly cells = new Map<string, CrumbleCell>();

  constructor(
    patches: readonly CrumblePatch[],
    private readonly config: TrapVaultConfig['crumble'],
  ) {
    for (const patch of patches) for (const t of patch.tiles) this.cells.set(key(t.x, t.y), { phase: CrumblePhase.Solid, at: 0, spread: false });
  }

  has(tile: TilePoint): boolean {
    return this.cells.has(key(tile.x, tile.y));
  }

  phaseOf(tile: TilePoint): CrumblePhase | null {
    return this.cells.get(key(tile.x, tile.y))?.phase ?? null;
  }

  /** Od kiedy płyta jest popękana (do drżenia); 0 dla pozostałych. */
  crackedAt(tile: TilePoint): number {
    return this.cells.get(key(tile.x, tile.y))?.at ?? 0;
  }

  /** Bohater stoi na płycie. Zwraca true, gdy właśnie pękła. */
  step(tile: TilePoint, now: number): boolean {
    const cell = this.cells.get(key(tile.x, tile.y));
    if (!cell || cell.phase !== CrumblePhase.Solid) return false;
    cell.phase = CrumblePhase.Cracked;
    cell.at = now;
    return true;
  }

  isPit(tile: TilePoint): boolean {
    return this.cells.get(key(tile.x, tile.y))?.phase === CrumblePhase.Fallen;
  }

  update(now: number): CrumbleEvent[] {
    const events: CrumbleEvent[] = [];
    const pending: [string, CrumbleCell][] = [];
    for (const [k, cell] of this.cells) {
      if (cell.phase !== CrumblePhase.Cracked) continue;
      const age = now - cell.at;
      const [x, y] = k.split(',').map(Number) as [number, number];
      if (!cell.spread && age >= this.config.spreadMs) {
        cell.spread = true;
        for (const [dx, dy] of NEIGHBORS) {
          const nk = key(x + dx, y + dy);
          const neighbour = this.cells.get(nk);
          if (neighbour && neighbour.phase === CrumblePhase.Solid) pending.push([nk, neighbour]);
        }
      }
      if (age >= this.config.fallMs) {
        cell.phase = CrumblePhase.Fallen;
        events.push({ kind: 'fall', tile: { x, y } });
      }
    }
    for (const [k, cell] of pending) {
      if (cell.phase !== CrumblePhase.Solid) continue;
      cell.phase = CrumblePhase.Cracked;
      cell.at = now;
      const [x, y] = k.split(',').map(Number) as [number, number];
      events.push({ kind: 'crack', tile: { x, y } });
    }
    return events;
  }
}

// ───────────────────────── automaty: zapadnie ─────────────────────────

export enum TrapdoorPhase {
  Closed = 'closed',
  Warn = 'warn',
  Open = 'open',
}

interface TrapdoorCell {
  phase: TrapdoorPhase;
  at: number;
}

/** Zapadnie: nadepnięta płyta drży `warnMs`, otwiera się na `openMs`, potem się zamyka. */
export class TrapdoorField {
  private readonly cells = new Map<string, TrapdoorCell>();

  constructor(
    bands: readonly TrapdoorBand[],
    private readonly config: TrapVaultConfig['trapdoors'],
  ) {
    for (const band of bands) for (const t of band.tiles) this.cells.set(key(t.x, t.y), { phase: TrapdoorPhase.Closed, at: 0 });
  }

  has(tile: TilePoint): boolean {
    return this.cells.has(key(tile.x, tile.y));
  }

  phaseOf(tile: TilePoint): TrapdoorPhase | null {
    return this.cells.get(key(tile.x, tile.y))?.phase ?? null;
  }

  /** Postęp fazy 0..1 (do animacji klapy). */
  progressOf(tile: TilePoint, now: number): number {
    const cell = this.cells.get(key(tile.x, tile.y));
    if (!cell) return 0;
    if (cell.phase === TrapdoorPhase.Warn) return Math.max(0, Math.min(1, (now - cell.at) / this.config.warnMs));
    if (cell.phase === TrapdoorPhase.Open) return Math.min(1, (now - cell.at) / this.config.openMs);
    return 0;
  }

  /** Bohater stoi na płycie. */
  step(tile: TilePoint, now: number): void {
    const cell = this.cells.get(key(tile.x, tile.y));
    if (cell && cell.phase === TrapdoorPhase.Closed) {
      cell.phase = TrapdoorPhase.Warn;
      cell.at = now;
    }
  }

  isOpen(tile: TilePoint): boolean {
    return this.cells.get(key(tile.x, tile.y))?.phase === TrapdoorPhase.Open;
  }

  /** Zawalanie od `center`: każdy następny pierścień (kafle w metryce szachowej) zaczyna drżeć `ringMs` później. */
  collapse(center: TilePoint, now: number, ringMs: number): void {
    for (const [k, cell] of this.cells) {
      if (cell.phase !== TrapdoorPhase.Closed) continue;
      const [x, y] = k.split(',').map(Number) as [number, number];
      cell.phase = TrapdoorPhase.Warn;
      cell.at = now + (Math.max(Math.abs(x - center.x), Math.abs(y - center.y)) - 1) * ringMs;
    }
  }

  /** Zwraca płyty, które właśnie się otworzyły albo zamknęły. */
  update(now: number): { opened: TilePoint[]; closed: TilePoint[] } {
    const opened: TilePoint[] = [];
    const closed: TilePoint[] = [];
    for (const [k, cell] of this.cells) {
      if (cell.phase === TrapdoorPhase.Warn && now - cell.at >= this.config.warnMs) {
        cell.phase = TrapdoorPhase.Open;
        cell.at = now;
        const [x, y] = k.split(',').map(Number) as [number, number];
        opened.push({ x, y });
      } else if (cell.phase === TrapdoorPhase.Open && now - cell.at >= this.config.openMs) {
        cell.phase = TrapdoorPhase.Closed;
        cell.at = now;
        const [x, y] = k.split(',').map(Number) as [number, number];
        closed.push({ x, y });
      }
    }
    return { opened, closed };
  }
}

// ───────────────────────── strzałki ─────────────────────────

export enum DartPhase {
  Idle = 'idle',
  Telegraph = 'telegraph',
  Flight = 'flight',
}

export interface DartState {
  readonly phase: DartPhase;
  readonly progress: number;
  readonly cycle: number;
  /** Odległość grotu od strzelnicy (px); poza lotem 0. */
  readonly head: number;
}

/** Stan strzelnicy w chwili `now` — czysto z czasu: cykl = telegraf + lot + przerwa. */
export function dartState(turret: DartTurret, cfg: TrapVaultConfig['darts'], now: number): DartState {
  const shifted = now + turret.offsetMs;
  const cycle = Math.floor(shifted / cfg.cycleMs);
  const t = ((shifted % cfg.cycleMs) + cfg.cycleMs) % cfg.cycleMs;
  const idleMs = Math.max(0, cfg.cycleMs - cfg.telegraphMs - (turret.lengthPx / cfg.speedPx) * 1000);
  if (t < idleMs) return { phase: DartPhase.Idle, progress: t / Math.max(1, idleMs), cycle, head: 0 };
  if (t < idleMs + cfg.telegraphMs) return { phase: DartPhase.Telegraph, progress: (t - idleMs) / cfg.telegraphMs, cycle, head: 0 };
  const head = ((t - idleMs - cfg.telegraphMs) / 1000) * cfg.speedPx;
  if (head >= turret.lengthPx) return { phase: DartPhase.Idle, progress: 1, cycle, head: 0 };
  return { phase: DartPhase.Flight, progress: head / turret.lengthPx, cycle, head };
}

export function dartHead(turret: DartTurret, head: number): Vector2 {
  return { x: turret.x + turret.dirX * head, y: turret.y + turret.dirY * head };
}

// ───────────────────────── wspólne ─────────────────────────

/** Kafel wolny od pułapek i od zamiatania ścian przy pełnym wysunięciu — bezpieczne miejsce na przeniesienie. */
export function isSafeTile(plan: TrapVaultPlan, tilePx: number, tile: TilePoint, crumble: CrumbleField, trapdoors: TrapdoorField): boolean {
  if (!isFloor(plan.floor, tile.x, tile.y) || crumble.has(tile) || trapdoors.has(tile)) return false;
  for (const p of plan.pistons) if (sweptTiles(p, tilePx).some((t) => t.x === tile.x && t.y === tile.y)) return false;
  for (const s of plan.sands) if (Math.hypot(tile.x * tilePx + tilePx / 2 - s.x, tile.y * tilePx + tilePx / 2 - s.y) < Math.max(s.rx, s.ry)) return false;
  return true;
}

/** Najbliższy bezpieczny kafel od `from` (pierścienie rosnące); gdy nic nie ma — start. */
export function nearestSafeTile(plan: TrapVaultPlan, tilePx: number, from: TilePoint, crumble: CrumbleField, trapdoors: TrapdoorField): Vector2 {
  for (let r = 0; r <= 8; r++) {
    let best: TilePoint | null = null;
    let bestD = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tile = { x: from.x + dx, y: from.y + dy };
        if (!isSafeTile(plan, tilePx, tile, crumble, trapdoors)) continue;
        const d = Math.hypot(dx, dy);
        if (d < bestD) {
          best = tile;
          bestD = d;
        }
      }
    }
    if (best) return tileCenter(best, tilePx);
  }
  return plan.spawn;
}

export function nearExitPoint(plan: Pick<TrapVaultPlan, 'exit'>, at: Vector2, radiusPx: number): boolean {
  return Math.hypot(at.x - plan.exit.x, at.y - plan.exit.y) <= radiusPx;
}

/** Sala pod punktem (kafel) — do testów i HUD. */
export function roomAtTile(plan: TrapVaultPlan, tile: TilePoint): Room | null {
  return roomOfTile(plan.floor, tile);
}
