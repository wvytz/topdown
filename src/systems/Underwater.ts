import type { DamageResult, Hit } from '@/core/combatTypes';
import type { MeleeTarget } from '@/systems/MeleeResolver';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind, TileType } from '@/core/dungeonTypes';
import { createRng } from '@/core/random';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import type { OctopusConfig, OctopusSpot } from '@/systems/Octopus';
import { planDecor } from '@/systems/UnderwaterDecor';
import type { DecorConfig, DecorItem } from '@/systems/UnderwaterDecor';

/**
 * Zatopiona cysterna (krok 222): podwodny poziom, do którego spada bohater po porażce w Zalewanej komnacie.
 * Czysta logika: plan poziomu (bańki powietrza, prądy, meduzy, skrzynie, wyrwa w stropie), tlen i ruch meduz.
 * Phaser (`scenes/UnderwaterScene.ts`) tylko rysuje i przesuwa bohaterów.
 */

export interface IntSpan {
  readonly min: number;
  readonly max: number;
}

export interface UnderwaterConfig {
  readonly defeat: { readonly holdMs: number };
  readonly enabled: boolean;
  /** Piętro, wg którego generator układa mapę cysterny (rozmiar i liczba pokojów). */
  readonly generatorFloor: number;
  /** Sól strumienia RNG planu (mieszana z seedem piętra). */
  readonly seedSalt: number;
  readonly oxygen: {
    /** Ile ms płynięcia zmieści pełny tlen. */
    readonly maxMs: number;
    /** Poniżej tego ułamka pasek miga na czerwono i pada ostrzeżenie. */
    readonly lowFraction: number;
    /** W bańce powietrza tlen rośnie tyle razy szybciej, niż opada. */
    readonly refillRate: number;
    /** Pusty tlen: co `intervalMs` bohater traci `damage` HP (kara pomija tarcze i nietykalność). */
    readonly drown: { readonly damage: number; readonly intervalMs: number };
  };
  /** Chód w wodzie: spowolnienie zakładane co klatkę (`Player.applyTerrainSlow`). */
  readonly swim: { readonly slowPct: number; readonly durationMs: number };
  readonly pockets: {
    readonly radiusPx: number;
    /** Co ile kafli drogi do wyrwy stoi bańka (przybliżenie; bańka ląduje na kaflu drogi). */
    readonly spacingTiles: number;
    /** Bańka w pierwszej sali, poza miejscem lądowania — pierwsza lekcja tlenu. */
    readonly startRoomPocket: boolean;
    /** Szansa na bańkę w środku sali bocznej (nagroda za objazd). */
    readonly sideRoomChance: number;
  };
  readonly currents: {
    /** Strefy prądu na drodze do wyrwy, w ułamkach jej długości. */
    readonly atFractions: readonly number[];
    readonly radiusPx: number;
    readonly strengthPx: number;
    /** Szansa, że prąd płynie pod prąd (przeciw drodze do wyrwy). */
    readonly againstChance: number;
  };
  readonly jellies: {
    /** Ile meduz w sali (bez sali startowej). */
    readonly perRoom: IntSpan;
    readonly maxTotal: number;
    /** Połowa długości toru (kafle), najwyżej tyle, ile mieści sala. */
    readonly patrolHalfTiles: number;
    readonly periodMs: IntSpan;
    readonly stingRadiusPx: number;
    readonly damage: number;
    readonly knockbackPx: number;
    /** Krok 235: życie i promień trafienia przez bohatera. */
    readonly hp: number;
    readonly hitRadiusPx: number;
  };
  readonly octopi: OctopusConfig;
  readonly decor: DecorConfig;
  readonly caches: {
    /** Ile skrzyń z wraków (w salach z dala od wyrwy i startu). */
    readonly count: number;
    readonly radiusPx: number;
    readonly gold: { readonly base: number; readonly perFloor: number };
  };
  readonly breach: {
    readonly radiusPx: number;
    /** Za ile ms od dotknięcia wyrwy bohater jest już na piętrze (czas wynurzenia, ekran ciemnieje w tym czasie). */
    readonly surfaceMs: number;
    /** Dalej niż tyle pikseli widać słup światła i bąble (w kaflach); poza tym — tylko ścieżka bąbli. */
    readonly beaconTiles: number;
  };
}

export interface AirPocket {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface CurrentZone {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Wektor jednostkowy kierunku prądu. */
  readonly dirX: number;
  readonly dirY: number;
  readonly strength: number;
  /** Prąd pod prąd (przeciw drodze do wyrwy) — rysowany inaczej. */
  readonly against: boolean;
}

export interface Jellyfish {
  readonly id: number;
  /** Środek toru i połowa jego długości (px); tor jest poziomy albo pionowy. */
  readonly x: number;
  readonly y: number;
  readonly halfPx: number;
  readonly vertical: boolean;
  readonly periodMs: number;
  readonly phase: number;
}

export interface GoldCache {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly gold: number;
}

export interface UnderwaterPlan {
  /** Poziom bez schodów (blok schodów to zwykła podłoga). */
  readonly floor: DungeonFloor;
  readonly spawn: Vector2;
  /** Wyrwa w stropie — cel. Środek i promień (px). */
  readonly breach: Vector2;
  readonly breachTile: TilePoint;
  readonly pockets: readonly AirPocket[];
  readonly currents: readonly CurrentZone[];
  readonly jellies: readonly Jellyfish[];
  readonly caches: readonly GoldCache[];
  /** Radioaktywne ośmiornice (krok 225). */
  readonly octopi: readonly OctopusSpot[];
  /** Detale dna (krok 225). */
  readonly decor: readonly DecorItem[];
  /** Droga najkrótsza od startu do wyrwy (kafle) — do testów i podpowiedzi bąbli. */
  readonly route: readonly TilePoint[];
}

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Poziom bez schodów: blok schodów staje się zwykłą podłogą (w jego środku jest wyrwa). */
export function withoutStairs(floor: DungeonFloor): DungeonFloor {
  return { ...floor, tiles: floor.tiles.map((t) => (t === TileType.StairsLocked ? TileType.Floor : t)) };
}

/** Osobny strumień detali, żeby ich ilość nie przestawiała układu reszty planu. */
function createDecorRng(rng: Rng): Rng {
  return createRng(Math.floor(rng.next() * 0xffffffff) >>> 0);
}

function walkable(floor: DungeonFloor, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < floor.width && y < floor.height && floor.tiles[y * floor.width + x] !== TileType.Wall;
}

/** Najkrótsza droga po podłodze (4 kierunki) od `from` do `to`; pusta, gdy nie ma drogi. */
export function shortestRoute(floor: DungeonFloor, from: TilePoint, to: TilePoint): TilePoint[] {
  const { width } = floor;
  const parent = new Int32Array(width * floor.height).fill(-2);
  const start = from.y * width + from.x;
  parent[start] = -1;
  const queue = [start];
  const goal = to.y * width + to.x;
  for (let head = 0; head < queue.length && parent[goal] === -2; head++) {
    const cur = queue[head]!;
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of NEIGHBORS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(floor, nx, ny)) continue;
      const index = ny * width + nx;
      if (parent[index] !== -2) continue;
      parent[index] = cur;
      queue.push(index);
    }
  }
  if (parent[goal] === -2) return [];
  const route: TilePoint[] = [];
  for (let at = goal; at !== -1; at = parent[at]!) route.push({ x: at % width, y: Math.floor(at / width) });
  return route.reverse();
}

function tileCenter(tile: TilePoint, tilePx: number): Vector2 {
  return { x: (tile.x + 0.5) * tilePx, y: (tile.y + 0.5) * tilePx };
}

function roomCenterTile(room: Room): TilePoint {
  return { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
}

function roomOfTile(floor: DungeonFloor, tile: TilePoint): Room | null {
  return floor.rooms.find((r) => tile.x >= r.x && tile.y >= r.y && tile.x < r.x + r.width && tile.y < r.y + r.height) ?? null;
}

/**
 * Układa cysternę na piętrze z generatora: start = miejsce startu piętra, wyrwa = środek bloku schodów w arenie
 * (najdalej od startu). Bańki powietrza stoją na drodze do wyrwy co `spacingTiles` kafli i w części sal bocznych,
 * prądy na drodze, meduzy w salach poza startową, skrzynie w salach bocznych.
 */
export function planUnderwater(source: DungeonFloor, tilePx: number, config: UnderwaterConfig, floorNumber: number, rng: Rng): UnderwaterPlan {
  const floor = withoutStairs(source);
  const breachTile: TilePoint = { x: source.stairs.x + 1, y: source.stairs.y + 1 };
  const spawnTile = source.playerSpawn;
  const route = shortestRoute(floor, spawnTile, breachTile);
  const spawn = tileCenter(spawnTile, tilePx);
  const breach = tileCenter(breachTile, tilePx);

  const pockets: AirPocket[] = [];
  const addPocket = (tile: TilePoint): void => {
    const at = tileCenter(tile, tilePx);
    pockets.push({ x: at.x, y: at.y, radius: config.pockets.radiusPx });
  };
  const startRoom = floor.rooms[floor.startRoomId];
  const roomsOnRoute = new Set<number>();
  for (const tile of route) {
    const room = roomOfTile(floor, tile);
    if (room) roomsOnRoute.add(room.id);
  }
  if (config.pockets.startRoomPocket && startRoom) {
    // Przy murze sali startowej, z dala od miejsca lądowania.
    const corner: TilePoint = { x: startRoom.x + (spawnTile.x - startRoom.x < startRoom.width / 2 ? startRoom.width - 2 : 1), y: startRoom.y + 1 };
    if (walkable(floor, corner.x, corner.y)) addPocket(corner);
  }
  // Droga do wyrwy: bańka co `spacingTiles`, pierwsza po pełnym odstępie od startu.
  for (let i = config.pockets.spacingTiles; i < route.length - 2; i += config.pockets.spacingTiles) addPocket(route[i]!);
  // Bańka tuż przed wyrwą — ostatni oddech przed dopłynięciem jest zawsze (cel nie może przegrać z tlenem o krok).
  if (route.length > config.pockets.spacingTiles * 0.6) addPocket(route[Math.max(0, route.length - 6)]!);
  for (const room of floor.rooms) {
    if (room.kind === RoomKind.Start || room.kind === RoomKind.Boss || roomsOnRoute.has(room.id)) continue;
    if (rng.chance(config.pockets.sideRoomChance)) addPocket(roomCenterTile(room));
  }

  const currents: CurrentZone[] = [];
  for (const fraction of config.currents.atFractions) {
    const i = Math.min(route.length - 2, Math.max(1, Math.round(route.length * fraction)));
    const here = route[i];
    const next = route[i + 1];
    if (!here || !next) continue;
    const against = rng.chance(config.currents.againstChance);
    const sign = against ? -1 : 1;
    const at = tileCenter(here, tilePx);
    currents.push({ x: at.x, y: at.y, radius: config.currents.radiusPx, dirX: sign * (next.x - here.x), dirY: sign * (next.y - here.y), strength: config.currents.strengthPx, against });
  }

  const jellies: Jellyfish[] = [];
  const caches: GoldCache[] = [];
  const sideRooms = floor.rooms.filter((r) => r.kind !== RoomKind.Start && !roomsOnRoute.has(r.id) && r.kind !== RoomKind.Boss);
  for (const room of floor.rooms) {
    if (room.kind === RoomKind.Start) continue;
    const count = rng.int(config.jellies.perRoom.min, config.jellies.perRoom.max);
    for (let k = 0; k < count && jellies.length < config.jellies.maxTotal; k++) {
      const vertical = rng.chance(0.5);
      const span = (vertical ? room.height : room.width) - 2;
      const halfTiles = Math.max(0, Math.min(config.jellies.patrolHalfTiles, span / 2 - 0.5));
      // Tor przez środek sali, przesunięty w poprzek, by dwie meduzy w jednej sali nie płynęły tą samą linią.
      const across = (vertical ? room.width : room.height) - 2;
      const offset = across > 1 ? rng.int(0, across - 1) - (across - 1) / 2 : 0;
      const cx = (room.x + room.width / 2 + (vertical ? offset : 0)) * tilePx;
      const cy = (room.y + room.height / 2 + (vertical ? 0 : offset)) * tilePx;
      jellies.push({
        id: jellies.length,
        x: cx,
        y: cy,
        halfPx: halfTiles * tilePx,
        vertical,
        periodMs: rng.int(config.jellies.periodMs.min, config.jellies.periodMs.max),
        phase: rng.next() * Math.PI * 2,
      });
    }
  }
  // Skrzynie: najchętniej najdalsze sale boczne od drogi (nagroda za objazd).
  const gold = Math.max(1, Math.round(config.caches.gold.base + config.caches.gold.perFloor * Math.max(0, floorNumber - 1)));
  const ordered = [...sideRooms].sort((a, b) => b.width * b.height - a.width * a.height);
  for (const room of ordered.slice(0, config.caches.count)) {
    const at = tileCenter(roomCenterTile(room), tilePx);
    caches.push({ x: at.x + tilePx, y: at.y, radius: config.caches.radiusPx, gold });
  }

  // Ośmiornice (krok 225): w salach poza startową, nie na lądowisku i nie na samej wyrwie; zawsze co najmniej jedna, jeśli jest gdzie.
  const octopi: OctopusSpot[] = [];
  const oc = config.octopi.placement;
  const farEnough = (room: Room): boolean => {
    const at = tileCenter(roomCenterTile(room), tilePx);
    return Math.hypot(at.x - spawn.x, at.y - spawn.y) >= oc.minFromSpawnTiles * tilePx && Math.hypot(at.x - breach.x, at.y - breach.y) >= oc.minFromBreachTiles * tilePx;
  };
  const octoRooms = floor.rooms.filter((r) => r.kind !== RoomKind.Start && farEnough(r));
  for (const room of octoRooms) {
    if (octopi.length >= oc.maxTotal) break;
    if (!rng.chance(oc.roomChance)) continue;
    const at = tileCenter(roomCenterTile(room), tilePx);
    octopi.push({ id: octopi.length, x: at.x, y: at.y });
  }
  if (octopi.length === 0 && octoRooms.length > 0) {
    const room = [...octoRooms].sort((a, b) => b.width * b.height - a.width * a.height)[0]!;
    const at = tileCenter(roomCenterTile(room), tilePx);
    octopi.push({ id: 0, x: at.x, y: at.y });
  }

  // Detale dna: omijają drogę, bańki, wyrwę, lądowisko i ciała ośmiornic.
  const avoid = [
    { x: spawn.x, y: spawn.y, radiusPx: tilePx * 3 },
    { x: breach.x, y: breach.y, radiusPx: tilePx * 3 },
    ...pockets.map((p) => ({ x: p.x, y: p.y, radiusPx: p.radius + 12 })),
    ...octopi.map((o) => ({ x: o.x, y: o.y, radiusPx: tilePx * 2 })),
    ...caches.map((c) => ({ x: c.x, y: c.y, radiusPx: tilePx })),
  ];
  const decor = planDecor(floor, tilePx, createDecorRng(rng), config.decor, route, avoid);
  return { floor, spawn, breach, breachTile, pockets, currents, jellies, caches, octopi, decor, route };
}

/** Pozycja meduzy w chwili `now` (ms): wahadło sinusoidalne po torze. */
export function jellyPosition(jelly: Jellyfish, now: number): Vector2 {
  const offset = Math.sin((now / jelly.periodMs) * Math.PI * 2 + jelly.phase) * jelly.halfPx;
  return jelly.vertical ? { x: jelly.x, y: jelly.y + offset } : { x: jelly.x + offset, y: jelly.y };
}

/** Meduza jako cel ataków (krok 235): po utracie życia pęka; odrzut na nią nie działa (płynie po torze). */
export class JellyBody implements MeleeTarget {
  hp: number;
  hurtAt = -Infinity;

  constructor(
    readonly jelly: Jellyfish,
    hp: number,
    readonly radius: number,
    private readonly clock: () => number,
    private readonly onHit: (body: JellyBody, died: boolean) => void,
  ) {
    this.hp = hp;
  }

  get dead(): boolean {
    return this.hp <= 0;
  }

  get x(): number {
    return jellyPosition(this.jelly, this.clock()).x;
  }

  get y(): number {
    return jellyPosition(this.jelly, this.clock()).y;
  }

  takeHit(hit: Hit, now: number): DamageResult {
    if (this.dead) return { dealt: 0, died: false };
    const dealt = Math.min(this.hp, hit.damage);
    this.hp -= dealt;
    this.hurtAt = now;
    this.onHit(this, this.dead);
    return { dealt, died: this.dead };
  }
}

/** Prędkość prądu w punkcie (px/s); strefy się sumują, siła maleje liniowo od środka do brzegu. */
export function currentPushAt(zones: readonly CurrentZone[], at: Vector2): Vector2 {
  let x = 0;
  let y = 0;
  for (const zone of zones) {
    const distance = Math.hypot(at.x - zone.x, at.y - zone.y);
    if (distance >= zone.radius) continue;
    const length = Math.hypot(zone.dirX, zone.dirY) || 1;
    const strength = zone.strength * (1 - (distance / zone.radius) * 0.5);
    x += (zone.dirX / length) * strength;
    y += (zone.dirY / length) * strength;
  }
  return { x, y };
}

export function inPocket(pockets: readonly AirPocket[], at: Vector2): boolean {
  return pockets.some((p) => Math.hypot(at.x - p.x, at.y - p.y) <= p.radius);
}

export function nearBreach(plan: Pick<UnderwaterPlan, 'breach'>, at: Vector2, radiusPx: number): boolean {
  return Math.hypot(at.x - plan.breach.x, at.y - plan.breach.y) <= radiusPx;
}

/** Wynik jednego kroku tlenu. */
export interface OxygenStep {
  /** Tlen jest pusty — bohater się dusi. */
  readonly empty: boolean;
  /** W tej klatce upłynął kolejny odstęp utonięcia: scena odejmuje HP. */
  readonly drownTick: boolean;
  /** Poniżej progu ostrzeżenia. */
  readonly low: boolean;
}

/** Tlen jednego bohatera: opada w wodzie, rośnie w bańce, po opróżnieniu zadaje obrażenia co odstęp. */
export class OxygenState {
  private current: number;
  private emptyFor = 0;

  constructor(private readonly config: UnderwaterConfig['oxygen'], startFraction = 1) {
    this.current = config.maxMs * Math.min(1, Math.max(0, startFraction));
  }

  get fraction(): number {
    return this.current / this.config.maxMs;
  }

  update(dtMs: number, inAir: boolean): OxygenStep {
    const dt = Math.max(0, dtMs);
    if (inAir) {
      this.current = Math.min(this.config.maxMs, this.current + dt * this.config.refillRate);
      this.emptyFor = 0;
    } else {
      this.current = Math.max(0, this.current - dt);
    }
    const empty = this.current <= 0;
    let drownTick = false;
    if (empty) {
      this.emptyFor += dt;
      if (this.emptyFor >= this.config.drown.intervalMs) {
        this.emptyFor -= this.config.drown.intervalMs;
        drownTick = true;
      }
    }
    return { empty, drownTick, low: this.fraction <= this.config.lowFraction };
  }
}

/** Najdłuższy odcinek drogi (kafle) między kolejnymi bańkami wzdłuż trasy start → wyrwa; do testów przejścia. */
export function longestAirGapTiles(plan: UnderwaterPlan, tilePx: number, pocketRadiusPx: number): number {
  let longest = 0;
  let sinceAir = 0;
  for (const tile of plan.route) {
    const at = tileCenter(tile, tilePx);
    if (inPocket(plan.pockets, at)) sinceAir = 0;
    else sinceAir++;
    longest = Math.max(longest, sinceAir);
  }
  void pocketRadiusPx;
  return longest;
}
