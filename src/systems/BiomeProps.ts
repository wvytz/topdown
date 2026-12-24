import type { BiomePropsConfig, CritterConfig, PropDef, PropSpot } from '@/config/biomePropsConfig';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { RoomKind, TileType } from '@/core/dungeonTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';

/**
 * Wystrój Zatopionej cysterny i Komnat Pułapek (krok 232): czyste rozmieszczenie z seeda. Rzeczy nie mają kolizji,
 * więc nie zmieniają rozgrywki: omijają kafle pułapek i ważne miejsca (`reserved`), nie zachodzą na siebie, stojące
 * trzymają się murów (nie udają przeszkód na środku sali), a wysokie przy północnym murze mają za sobą dość ściany,
 * żeby nie wystawać do korytarza. Rysuje `effects/BiomePropsView.ts`.
 */

export interface PlacedProp {
  readonly def: PropDef;
  /** Stopy rzeczy: środek dolnej krawędzi śladu (px). */
  readonly x: number;
  readonly y: number;
  readonly flip: boolean;
  /** Lewy górny kafel śladu. */
  readonly tile: TilePoint;
}

export interface PlacedClutter {
  readonly frame: string;
  readonly x: number;
  readonly y: number;
  readonly flip: boolean;
}

export interface PlacedFace {
  readonly frame: string;
  /** Lewy górny róg pierwszego kafla lica (kafel muru). */
  readonly tile: TilePoint;
  readonly w: number;
}

export interface BiomePropsPlan {
  readonly props: readonly PlacedProp[];
  readonly clutter: readonly PlacedClutter[];
  readonly faces: readonly PlacedFace[];
}

export interface PropPlanInput {
  readonly floor: DungeonFloor;
  readonly tilePx: number;
  /** Mury, o które można coś oprzeć (bez pojedynczych filarów); domyślnie `floor`. */
  readonly walls?: DungeonFloor;
  /** Kafle (klucz `x,y`), na których nic nie staje: pułapki, skrzynie, start, wyjście, bańki. */
  readonly reserved: ReadonlySet<string>;
  /** Kafle drogi do wyjścia (duże rzeczy trzymają się od niej o `routeClearTiles`). */
  readonly route: readonly TilePoint[];
  /** Kafle murów, na których nie wieszamy ozdób (np. strzelnice). */
  readonly blockedFaces?: ReadonlySet<string>;
}

export const tileKey = (x: number, y: number): string => `${x},${y}`;

function isFloorTile(floor: DungeonFloor, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < floor.width && y < floor.height && floor.tiles[y * floor.width + x] !== TileType.Wall;
}

/** Kafle wejść: tuż za obrysem sali leży posadzka (korytarz) — przed nimi nic nie stawiamy. */
function doorways(floor: DungeonFloor): Set<string> {
  const out = new Set<string>();
  for (const room of floor.rooms) {
    for (let x = room.x; x < room.x + room.width; x++) {
      for (const [y, inner] of [[room.y - 1, room.y], [room.y + room.height, room.y + room.height - 1]] as const) {
        if (isFloorTile(floor, x, y)) out.add(tileKey(x, inner));
      }
    }
    for (let y = room.y; y < room.y + room.height; y++) {
      for (const [x, inner] of [[room.x - 1, room.x], [room.x + room.width, room.x + room.width - 1]] as const) {
        if (isFloorTile(floor, x, y)) out.add(tileKey(inner, y));
      }
    }
  }
  return out;
}

/** Ile rzędów muru musi być nad śladem, żeby wysoka rzecz nie wystawała na posadzkę za ścianą. */
export function wallRowsNeeded(def: PropDef, tilePx: number): number {
  return Math.max(1, Math.ceil((def.tallPx - def.h * tilePx) / tilePx));
}

function footprintFits(floor: DungeonFloor, def: PropDef, x: number, y: number, taken: ReadonlySet<string>): boolean {
  for (let dy = 0; dy < def.h; dy++) {
    for (let dx = 0; dx < def.w; dx++) {
      if (!isFloorTile(floor, x + dx, y + dy) || taken.has(tileKey(x + dx, y + dy))) return false;
    }
  }
  return true;
}

function northWalled(floor: DungeonFloor, def: PropDef, x: number, y: number, rows: number): boolean {
  for (let dx = 0; dx < def.w; dx++) for (let r = 1; r <= rows; r++) if (isFloorTile(floor, x + dx, y - r)) return false;
  return true;
}

function sideWalled(floor: DungeonFloor, def: PropDef, x: number, y: number): 'w' | 'e' | null {
  const column = (cx: number): boolean => {
    for (let dy = 0; dy < def.h; dy++) if (isFloorTile(floor, cx, y + dy)) return false;
    return true;
  };
  if (column(x - 1)) return 'w';
  if (column(x + def.w)) return 'e';
  return null;
}

function openAround(floor: DungeonFloor, def: PropDef, x: number, y: number): boolean {
  for (let dy = -1; dy <= def.h; dy++) for (let dx = -1; dx <= def.w; dx++) if (!isFloorTile(floor, x + dx, y + dy)) return false;
  return true;
}

/** Czy ślad w tym miejscu pasuje do rodzaju miejsca (`floor` — mury, o które wolno się oprzeć). */
export function spotMatches(floor: DungeonFloor, def: PropDef, x: number, y: number, tilePx: number): boolean {
  const north = northWalled(floor, def, x, y, wallRowsNeeded(def, tilePx));
  const side = sideWalled(floor, def, x, y);
  const anyNorth = northWalled(floor, def, x, y, 1);
  switch (def.spot as PropSpot) {
    case 'north':
      return north;
    case 'wall':
      // Przy bocznym murze wysoka rzecz wystaje w górę — potrzebuje muru z boku także nad śladem.
      return north || (side !== null && (def.tallPx <= def.h * tilePx + 8 || !isFloorTile(floor, side === 'w' ? x - 1 : x + def.w, y - 1)));
    case 'corner':
      return side !== null && anyNorth && north;
    case 'open':
      return openAround(floor, def, x, y);
  }
}

interface Placer {
  readonly input: PropPlanInput;
  readonly config: BiomePropsConfig;
  readonly rng: Rng;
  readonly taken: Set<string>;
  readonly nearRoute: Set<string>;
  readonly counts: Map<string, number>;
  readonly props: PlacedProp[];
}

function candidates(p: Placer, room: Room, def: PropDef): TilePoint[] {
  const { floor, tilePx } = p.input;
  const out: TilePoint[] = [];
  const walls = p.input.walls ?? floor;
  const big = def.w * def.h > 1 || def.tallPx > tilePx * 1.4;
  for (let y = room.y; y <= room.y + room.height - def.h; y++) {
    for (let x = room.x; x <= room.x + room.width - def.w; x++) {
      if (!footprintFits(floor, def, x, y, p.taken) || !spotMatches(walls, def, x, y, tilePx)) continue;
      if (big && p.config.routeClearTiles > 0) {
        let close = false;
        for (let dy = 0; dy < def.h && !close; dy++) for (let dx = 0; dx < def.w; dx++) if (p.nearRoute.has(tileKey(x + dx, y + dy))) { close = true; break; }
        if (close) continue;
      }
      out.push({ x, y });
    }
  }
  return out;
}

function place(p: Placer, room: Room, def: PropDef): boolean {
  if ((p.counts.get(def.frame) ?? 0) >= def.max) return false;
  const spots = candidates(p, room, def);
  if (spots.length === 0) return false;
  const tile = spots[p.rng.int(0, spots.length - 1)]!;
  const { tilePx } = p.input;
  // Rzecz przy bocznym murze patrzy do środka sali.
  const side = sideWalled(p.input.walls ?? p.input.floor, def, tile.x, tile.y);
  p.props.push({
    def,
    tile,
    x: (tile.x + def.w / 2) * tilePx,
    y: (tile.y + def.h) * tilePx - 3,
    flip: side === 'e' ? true : side === 'w' ? false : p.rng.chance(0.5),
  });
  // Margines jednego kafla w poziomie (a przy wysokich rzeczach także w pionie): sąsiednie rzeczy się nie zlewają.
  const rows = def.tallPx > tilePx * 1.3 ? 1 : 0;
  for (let dy = -rows; dy < def.h + rows; dy++) for (let dx = -1; dx <= def.w; dx++) p.taken.add(tileKey(tile.x + dx, tile.y + dy));
  p.counts.set(def.frame, (p.counts.get(def.frame) ?? 0) + 1);
  return true;
}

function weighted(defs: readonly PropDef[], rng: Rng): PropDef[] {
  // Kolejność losowana z wag (bez zwracania) — gdy pierwsza rzecz nie ma miejsca, próbujemy następnej.
  const pool = [...defs];
  const out: PropDef[] = [];
  while (pool.length > 0) {
    const total = pool.reduce((s, d) => s + (d.weight ?? 1), 0);
    let roll = rng.next() * total;
    let i = 0;
    while (i < pool.length - 1 && (roll -= pool[i]!.weight ?? 1) >= 0) i++;
    out.push(...pool.splice(i, 1));
  }
  return out;
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function planBiomeProps(input: PropPlanInput, config: BiomePropsConfig, rng: Rng): BiomePropsPlan {
  const { floor, tilePx, reserved, route } = input;
  const taken = new Set<string>([...reserved, ...doorways(floor)]);
  const nearRoute = new Set<string>();
  const clear = config.routeClearTiles;
  for (const t of route) for (let dy = -clear; dy <= clear; dy++) for (let dx = -clear; dx <= clear; dx++) nearRoute.add(tileKey(t.x + dx, t.y + dy));
  const placer: Placer = { input, config, rng, taken, nearRoute, counts: new Map(), props: [] };
  const rooms = shuffled(floor.rooms.filter((r) => r.kind !== RoomKind.Start), rng);

  // Znaleziska: talia bez powtórek; gdy sala nie mieści karty, bierzemy następną. Duże sale dostają drugie.
  // Pierwsza pozycja listy to wizytówka biomu — trafia na poziom zawsze, gdy tylko gdzieś się zmieści.
  const [showpiece, ...others] = config.landmarks;
  if (showpiece) [...rooms].sort((a, b) => b.width * b.height - a.width * a.height).some((room) => place(placer, room, showpiece));
  let deck = shuffled(others, rng);
  const landmarkRooms = [
    ...rooms.filter((r) => r.width * r.height >= config.landmarkMinArea),
    ...rooms.filter((r) => r.width * r.height >= config.landmarkMinArea * 2.5),
  ];
  for (const room of landmarkRooms) {
    if (deck.length === 0) deck = shuffled(others, rng);
    const i = deck.findIndex((def) => place(placer, room, def));
    if (i >= 0) deck.splice(i, 1);
  }
  // Rzeczy „na poziom”: rozkładane po salach, każda do swojego limitu.
  for (const def of config.specials) {
    for (const room of shuffled(rooms, rng)) {
      if ((placer.counts.get(def.frame) ?? 0) >= def.max) break;
      place(placer, room, def);
    }
  }
  // Wyposażenie sal: także startowa (pierwsze wrażenie), po kilka rzeczy wg pola sali.
  for (const room of floor.rooms) {
    const want = Math.min(config.maxPerRoom, Math.round((room.width * room.height) / config.tilesPerFurniture));
    let placed = 0;
    let tries = 0;
    while (placed < want && tries++ < want * 3) {
      if (weighted(config.furniture, rng).some((def) => place(placer, room, def))) placed++;
      else break;
    }
  }

  const clutter: PlacedClutter[] = [];
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      if (!isFloorTile(floor, x, y) || taken.has(tileKey(x, y))) continue;
      const roll = rng.next();
      let acc = 0;
      for (const c of config.clutter) {
        acc += c.chance;
        if (roll >= acc) continue;
        clutter.push({ frame: c.frame, x: (x + 0.5) * tilePx + (rng.next() - 0.5) * 12, y: (y + 0.5) * tilePx + (rng.next() - 0.5) * 12, flip: rng.chance(0.5) });
        break;
      }
    }
  }

  return { props: placer.props, clutter, faces: planFaces(input, config, rng, placer.props) };
}

/** Ozdoby lic: kafel muru z posadzką pod spodem (lico widać), nigdy nad wysoką rzeczą ani strzelnicą. */
function planFaces(input: PropPlanInput, config: BiomePropsConfig, rng: Rng, props: readonly PlacedProp[]): PlacedFace[] {
  const { floor, tilePx } = input;
  const used = new Set<string>(input.blockedFaces ?? []);
  for (const p of props) {
    if (p.def.flat || p.def.tallPx <= p.def.h * tilePx) continue;
    for (let dx = -1; dx <= p.def.w; dx++) used.add(tileKey(p.tile.x + dx, p.tile.y - 1));
  }
  const face = (x: number, y: number): boolean => !isFloorTile(floor, x, y) && y >= 0 && isFloorTile(floor, x, y + 1) && !input.reserved.has(tileKey(x, y + 1)) && !used.has(tileKey(x, y));
  const out: PlacedFace[] = [];
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      if (!face(x, y)) continue;
      const roll = rng.next();
      let acc = 0;
      for (const f of config.faces) {
        acc += f.chance;
        if (roll >= acc) continue;
        let fits = true;
        for (let dx = 1; dx < f.w; dx++) if (!face(x + dx, y)) fits = false;
        if (!fits) break;
        out.push({ frame: f.frame, tile: { x, y }, w: f.w });
        for (let dx = -1; dx <= f.w; dx++) used.add(tileKey(x + dx, y));
        break;
      }
    }
  }
  return out;
}

export interface CritterGroup {
  readonly roomId: number;
  /** Dom grupy (px). */
  readonly x: number;
  readonly y: number;
  readonly count: number;
}

/** Grupy żywych drobiazgów: po jednej w sali, w kolejności losowej, z dala od startu. */
export function planCritterGroups(floor: DungeonFloor, tilePx: number, config: CritterConfig, spawn: Vector2, rng: Rng): CritterGroup[] {
  const out: CritterGroup[] = [];
  const rooms = shuffled(floor.rooms, rng);
  for (let k = 0; out.length < config.groups && k < rooms.length * 2; k++) {
    const room = rooms[k % rooms.length]!;
    const tile = { x: room.x + rng.int(0, Math.max(0, room.width - 1)), y: room.y + rng.int(0, Math.max(0, room.height - 1)) };
    if (!isFloorTile(floor, tile.x, tile.y)) continue;
    const x = (tile.x + 0.5) * tilePx;
    const y = (tile.y + 0.5) * tilePx;
    if (Math.hypot(x - spawn.x, y - spawn.y) < tilePx * 2.5) continue;
    out.push({ roomId: room.id, x, y, count: rng.int(config.perGroup.min, config.perGroup.max) });
  }
  return out;
}
