import type { PropDef } from '@/config/biomePropsConfig';
import { ARTIFACT_FIELD, DRYWALL, EXHIBITS, STUDY, TOILET_HALL } from '@/config/finalRoomConfig';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import { TileType } from '@/core/dungeonTypes';
import type { Vector2 } from '@/core/types';
import { tileKey } from '@/systems/BiomeProps';
import type { PlacedFace, PlacedProp } from '@/systems/BiomeProps';

/**
 * Sale końcowe podziemnych biomów (krok 235): stały, czytelny układ w arenie z wyjściem. Czysto i bez losowości —
 * zależy tylko od kształtu areny, wejść i drogi. Rzeczy nie mają kolizji; wyjątek to ścianki biura z regipsu.
 */

/** Odcinek ścianki działowej: poziomy albo pionowy, od punktu (px) o długości `length`. */
export interface Partition {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly vertical: boolean;
}

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Eksponat do obejrzenia: skąd działa [E] i gdzie kotwiczy się karta. */
export interface Exhibit {
  /** Klatka atlasu — klucz opisu w `EXHIBITS.info`. */
  readonly frame: string;
  readonly x: number;
  readonly y: number;
  /** Górna i dolna krawędź rzeczy (px). */
  readonly top: number;
  readonly bottom: number;
}

/** Artefakt na środku gabinetu: wyspa z piedestałem i pierścień zapadni wokół niej. */
export interface ArtifactField {
  readonly island: TilePoint;
  readonly tiles: readonly TilePoint[];
  readonly prop: PlacedProp;
}

export interface FinalRoomPlan {
  readonly room: Room;
  readonly props: readonly PlacedProp[];
  readonly faces: readonly PlacedFace[];
  readonly partitions: readonly Partition[];
  /** Wnętrze biura (px) — bez meduz i ośmiornic; null poza toaletami. */
  readonly office: PixelRect | null;
  /** Kafle areny: losowy wystrój ich nie rusza. */
  readonly reserved: ReadonlySet<string>;
  /** Gabinet złola: artefakt z zapadniami (null w toaletach albo gdy się nie mieści) i eksponaty do obejrzenia. */
  readonly artifact: ArtifactField | null;
  readonly exhibits: readonly Exhibit[];
}

export interface FinalRoomInput {
  readonly floor: DungeonFloor;
  readonly tilePx: number;
  /** Środek bloku wyjścia (3×3). */
  readonly exitTile: TilePoint;
  /** Droga start → wyjście: biuro jej nie zagradza. */
  readonly route: readonly TilePoint[];
  /** Który artefakt stoi na środku gabinetu (indeks, z zapasem — brany modulo). */
  readonly artifactPick?: number;
}

interface Ctx {
  readonly input: FinalRoomInput;
  readonly room: Room;
  /** Zajęte kafle: wyjście, wejścia i to, co już stoi. */
  readonly taken: Set<string>;
  readonly props: PlacedProp[];
  readonly faces: PlacedFace[];
}

const floorAt = (floor: DungeonFloor, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < floor.width && y < floor.height && floor.tiles[y * floor.width + x] !== TileType.Wall;

/** Kafle areny tuż przy wejściach (z korytarza za obrysem) i obok nich. */
function doorwayTiles(floor: DungeonFloor, room: Room): Set<string> {
  const out = new Set<string>();
  const mark = (x: number, y: number): void => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.add(tileKey(x + dx, y + dy));
  };
  for (let x = room.x; x < room.x + room.width; x++) {
    if (floorAt(floor, x, room.y - 1)) mark(x, room.y);
    if (floorAt(floor, x, room.y + room.height)) mark(x, room.y + room.height - 1);
  }
  for (let y = room.y; y < room.y + room.height; y++) {
    if (floorAt(floor, room.x - 1, y)) mark(room.x, y);
    if (floorAt(floor, room.x + room.width, y)) mark(room.x + room.width - 1, y);
  }
  return out;
}

function arenaOf(input: FinalRoomInput): Room | null {
  const { floor, exitTile } = input;
  return floor.rooms.find((r) => exitTile.x >= r.x && exitTile.y >= r.y && exitTile.x < r.x + r.width && exitTile.y < r.y + r.height) ?? null;
}

function context(input: FinalRoomInput, room: Room): Ctx {
  const taken = doorwayTiles(input.floor, room);
  // Blok wyjścia z obwódką zostaje wolny.
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) taken.add(tileKey(input.exitTile.x + dx, input.exitTile.y + dy));
  return { input, room, taken, props: [], faces: [] };
}

function inside(room: Room, x: number, y: number): boolean {
  return x >= room.x && y >= room.y && x < room.x + room.width && y < room.y + room.height;
}

function fits(ctx: Ctx, def: PropDef, x: number, y: number): boolean {
  for (let dy = 0; dy < def.h; dy++) {
    for (let dx = 0; dx < def.w; dx++) if (!inside(ctx.room, x + dx, y + dy) || !floorAt(ctx.input.floor, x + dx, y + dy) || ctx.taken.has(tileKey(x + dx, y + dy))) return false;
  }
  return true;
}

/** Stawia rzecz (lewy górny kafel śladu, stopy na dole) i zajmuje ślad. */
function put(ctx: Ctx, def: PropDef, x: number, y: number, flip = false): void {
  const t = ctx.input.tilePx;
  ctx.props.push({ def, tile: { x, y }, x: (x + def.w / 2) * t, y: (y + def.h) * t - 3, flip });
  for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) ctx.taken.add(tileKey(x + dx, y + dy));
}

function tryPut(ctx: Ctx, def: PropDef, x: number, y: number, flip = false): boolean {
  if (!fits(ctx, def, x, y)) return false;
  put(ctx, def, x, y, flip);
  return true;
}

/** Wolne ciągi kafli w rzędzie areny: [pierwsza kolumna, długość]. */
function freeRuns(ctx: Ctx, y: number): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let x = ctx.room.x; x <= ctx.room.x + ctx.room.width; x++) {
    const free = x < ctx.room.x + ctx.room.width && floorAt(ctx.input.floor, x, y) && !ctx.taken.has(tileKey(x, y));
    if (free && start < 0) start = x;
    if (!free && start >= 0) {
      runs.push([start, x - start]);
      start = -1;
    }
  }
  return runs;
}

/** Lico nad kaflem (mur od północy) — tylko tam, gdzie da się coś powiesić. */
const faceAt = (ctx: Ctx, x: number, w: number): boolean => {
  for (let dx = 0; dx < w; dx++) if (floorAt(ctx.input.floor, x + dx, ctx.room.y - 1) || !floorAt(ctx.input.floor, x + dx, ctx.room.y)) return false;
  return true;
};

/** Kolejność rysowania: rzeczy niżej na ekranie zasłaniają te za nimi. */
const byDepth = (props: readonly PlacedProp[]): PlacedProp[] => [...props].sort((a, b) => a.y - b.y || a.x - b.x);

function reservedArena(room: Room): Set<string> {
  const out = new Set<string>();
  for (let y = room.y; y < room.y + room.height; y++) for (let x = room.x; x < room.x + room.width; x++) out.add(tileKey(x, y));
  return out;
}

// ───────────────────────── toalety i biuro klozetowej ─────────────────────────

interface OfficeSpot {
  /** Lewy górny kafel biura. */
  readonly at: TilePoint;
  /** Bliżej zachodniej ściany (od tej strony liczone są kolumny wyposażenia). */
  readonly west: boolean;
  /** Przy południowym murze (drzwi od północy); inaczej przy północnym. */
  readonly south: boolean;
}

/**
 * Miejsca na biuro w kolejności wyboru: narożniki (południowe najpierw, żeby północny mur został dla kabin),
 * a gdy wszystkie zajęte wejściem albo wyrwą — dalej pod południowym i północnym murem, na końcu przy bocznych.
 */
function officeSpots(room: Room): OfficeSpot[] {
  const { w, h } = TOILET_HALL.office;
  const last = room.x + room.width - w;
  const spot = (x: number, south: boolean): OfficeSpot => ({ at: { x, y: south ? room.y + room.height - h : room.y }, west: x - room.x <= last - x, south });
  const corners = [true, false].flatMap((south) => [spot(room.x, south), spot(last, south)]);
  const between = [true, false].flatMap((south) => Array.from({ length: Math.max(0, last - room.x - 1) }, (_, i) => spot(room.x + 1 + i, south)));
  const sides = Array.from({ length: Math.max(0, room.height - h - 1) }, (_, i) => room.y + 1 + i).flatMap((y) =>
    [room.x, last].map((x): OfficeSpot => ({ at: { x, y }, west: x === room.x, south: true })),
  );
  return [...corners, ...between, ...sides];
}

/**
 * Czy miejsce nadaje się na biuro. Ściśle: droga w ogóle przez nie nie idzie. Luźno (gdy nigdzie nie da się
 * ominąć drogi): droga może przejść przez biuro, byle drzwiami — żaden jej krok nie przecina regipsu.
 */
function officeFits(ctx: Ctx, spot: OfficeSpot, strict: boolean): boolean {
  const { w, h } = TOILET_HALL.office;
  const { route, floor, tilePx: t } = ctx.input;
  const { at } = spot;
  const lane = new Set(strict ? route.map((tile) => tileKey(tile.x, tile.y)) : []);
  if (ctx.room.width < w + 3 || ctx.room.height < h + 3) return false;
  for (let y = at.y; y < at.y + h; y++) {
    for (let x = at.x; x < at.x + w; x++) if (ctx.taken.has(tileKey(x, y)) || lane.has(tileKey(x, y)) || !floorAt(floor, x, y)) return false;
  }
  const walls = officeWalls(ctx.room, spot, t).map(partitionBody);
  return route.every((tile, i) => {
    const prev = route[i - 1] ?? tile;
    const middle = { x: ((tile.x + prev.x + 1) / 2) * t, y: ((tile.y + prev.y + 1) / 2) * t };
    return !walls.some((wall) => inRect(wall, middle, 1));
  });
}

/** Regips wszędzie, gdzie biuro nie sięga muru; drzwi (w trzeciej kolumnie) od północy albo od południa. */
function officeWalls(room: Room, spot: OfficeSpot, t: number): Partition[] {
  const { w, h } = TOILET_HALL.office;
  const { at } = spot;
  const doorX = (spot.west ? at.x + 2 : at.x + w - 3) * t;
  const door = DRYWALL.doorTiles * t;
  const walls: Partition[] = [];
  const row = (y: number, hasDoor: boolean): void => {
    if (!hasDoor) walls.push({ x: at.x * t, y, length: w * t, vertical: false });
    else walls.push({ x: at.x * t, y, length: doorX - at.x * t, vertical: false }, { x: doorX + door, y, length: (at.x + w) * t - doorX - door, vertical: false });
  };
  if (at.y > room.y) row(at.y * t, spot.south);
  if (at.y + h < room.y + room.height) row((at.y + h) * t, !spot.south);
  if (at.x > room.x) walls.push({ x: at.x * t, y: at.y * t, length: h * t, vertical: true });
  if (at.x + w < room.x + room.width) walls.push({ x: (at.x + w) * t, y: at.y * t, length: h * t, vertical: true });
  return walls.filter((p) => p.length > 0);
}

function buildOffice(ctx: Ctx, spot: OfficeSpot): { partitions: Partition[]; office: PixelRect } {
  const { at } = spot;
  const t = ctx.input.tilePx;
  const { w, h } = TOILET_HALL.office;
  const F = TOILET_HALL.inOffice;
  // Kolumny liczone od zewnętrznej ściany biura (dla wschodniego narożnika — lustrzanie).
  const col = (c: number, width = 1): number => (spot.west ? at.x + c : at.x + w - c - width);
  // Rzędy od muru areny: przy południowym narożniku „od muru” to od dołu.
  const nearWall = spot.south ? h - 1 : 0;
  const middle = 1;
  const nearDoor = spot.south ? 0 : h - 1;
  put(ctx, F.shelf, col(0), at.y + nearWall);
  put(ctx, F.tea, col(3), at.y + middle);
  put(ctx, F.desk, col(1, 2), at.y + middle);
  put(ctx, F.lamp, col(0), at.y + middle);
  put(ctx, F.chair, col(1), at.y + (spot.south ? middle + 1 : nearDoor));
  put(ctx, F.knitting, col(3), at.y + nearWall);
  for (let y = at.y; y < at.y + h; y++) for (let x = at.x; x < at.x + w; x++) ctx.taken.add(tileKey(x, y));

  // Stolik klozetowej stoi w hali, obok drzwi.
  const outside = spot.south ? at.y - 1 : at.y + h;
  const tipCols = [col(3), col(1), col(0)];
  for (const x of tipCols) if (tryPut(ctx, TOILET_HALL.tip, x, outside)) break;
  // Pas przed ścianką (i przejście do drzwi) zostaje wolny od reszty wyposażenia.
  for (let x = at.x; x < at.x + w; x++) ctx.taken.add(tileKey(x, outside));
  return { partitions: officeWalls(ctx.room, spot, t), office: { x: at.x * t, y: at.y * t, width: w * t, height: h * t } };
}

/** Wypełnia wolne ciągi rzędu kolejnymi kompletami z listy (od `offset`), luki krótsze niż komplet — pojedynczymi. */
function fillRow(ctx: Ctx, y: number, offset: number): void {
  const list = TOILET_HALL.north;
  let next = offset;
  let filler = offset;
  for (const [start, length] of freeRuns(ctx, y)) {
    let x = start;
    while (x < start + length) {
      const left = start + length - x;
      const i = left >= 3 ? list.findIndex((_, k) => list[(next + k) % list.length]!.w <= left) : -1;
      const def = i >= 0 ? list[(next + i) % list.length]! : TOILET_HALL.fillers[filler++ % TOILET_HALL.fillers.length]!;
      if (i >= 0) next += i + 1;
      put(ctx, def, x, y);
      x += def.w;
    }
  }
}

export function planToiletHall(input: FinalRoomInput): FinalRoomPlan | null {
  const room = arenaOf(input);
  if (!room) return null;
  const ctx = context(input, room);
  let partitions: Partition[] = [];
  let office: PixelRect | null = null;
  const places = officeSpots(room);
  const chosen = places.find((c) => officeFits(ctx, c, true)) ?? places.find((c) => officeFits(ctx, c, false));
  if (chosen) ({ partitions, office } = buildOffice(ctx, chosen));

  // Kabiny pod bocznymi murami (po jednym komplecie na bok), potem rzędy pod północnym i południowym.
  const sides = [
    { x: room.x, flip: false },
    { x: room.x + room.width - 1, flip: true },
  ];
  for (const side of sides) {
    for (let y = room.y + 1; y + TOILET_HALL.sideStalls.h <= room.y + room.height - 1; y++) if (tryPut(ctx, TOILET_HALL.sideStalls, side.x, y, side.flip)) break;
  }
  fillRow(ctx, room.y, 0);
  fillRow(ctx, room.y + room.height - 1, 1);
  // Pod bocznymi murami co drugi kafel: umywalka po lewej, sedes po prawej.
  for (let y = room.y + 2; y < room.y + room.height - 2; y += 2) {
    tryPut(ctx, TOILET_HALL.sides.west, room.x, y);
    tryPut(ctx, TOILET_HALL.sides.east, room.x + room.width - 1, y);
  }

  // Drobiazgi na posadzce hali: w rzędach pod północnym murem i w środku, co kilka kafli.
  const spots: [number, number][] = [
    [2, 3],
    [room.width - 3, 4],
    [Math.floor(room.width / 2) - 2, 5],
    [Math.floor(room.width / 2) + 2, 3],
    [1, 2],
  ];
  TOILET_HALL.floorBits.forEach((def, i) => {
    const [dx, dy] = spots[i % spots.length]!;
    tryPut(ctx, def, room.x + dx, room.y + dy);
  });

  // Ozdoby lic nad niskimi rzeczami (wysokie same zasłaniają mur).
  const covered = new Set<string>();
  for (const p of ctx.props) if (p.tile.y === room.y && p.def.tallPx > input.tilePx + 6) for (let dx = 0; dx < p.def.w; dx++) covered.add(tileKey(p.tile.x + dx, room.y));
  let face = 0;
  for (let x = room.x; x < room.x + room.width; x++) {
    if (covered.has(tileKey(x, room.y)) || !faceAt(ctx, x, 1)) continue;
    ctx.faces.push({ frame: TOILET_HALL.faces[face++ % TOILET_HALL.faces.length]!, tile: { x, y: room.y - 1 }, w: 1 });
  }

  return { room, props: byDepth(ctx.props), faces: ctx.faces, partitions, office, reserved: reservedArena(room), artifact: null, exhibits: [] };
}

// ───────────────────────── gabinet złola ─────────────────────────

/** Kolumna biurka: środek najszerszego wolnego ciągu w rzędzie biurka (z miejscem na biurko). */
function deskSpot(ctx: Ctx): TilePoint | null {
  const { room } = ctx;
  for (const dy of [1, 2, Math.floor(room.height / 2), room.height - 3]) {
    const y = room.y + dy;
    const runs = freeRuns(ctx, y).filter(([, n]) => n >= STUDY.desk.w);
    if (runs.length === 0) continue;
    const [start, length] = runs.reduce((best, run) => (run[1] > best[1] ? run : best));
    // Jak najbliżej środka areny, ale w obrębie ciągu.
    const centered = room.x + Math.floor((room.width - STUDY.desk.w) / 2);
    return { x: Math.min(start + length - STUDY.desk.w, Math.max(start, centered)), y };
  }
  return null;
}

/** Artefakty, które mogą stanąć na środku (każdy rodzaj raz). */
export const ARTIFACTS = STUDY.relics.filter((def, i) => STUDY.relics.findIndex((other) => other.frame === def.frame) === i);

/** Pole zapadni jak najbliżej środka areny; większy rozmiar ma pierwszeństwo przed bliskością. */
function artifactField(ctx: Ctx, def: PropDef): ArtifactField | null {
  const { room } = ctx;
  const center = { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
  const offsets = [0, 1, -1, 2, -2];
  const spots = offsets.flatMap((dy) => offsets.map((dx) => ({ x: center.x + dx, y: center.y + dy, d: Math.abs(dx) + Math.abs(dy) }))).sort((a, b) => a.d - b.d);
  for (const size of ARTIFACT_FIELD.sizes) {
    const half = Math.floor(size / 2);
    for (const island of spots) {
      const tiles: TilePoint[] = [];
      let free = true;
      for (let y = island.y - half; y <= island.y + half && free; y++) {
        for (let x = island.x - half; x <= island.x + half && free; x++) {
          free = inside(room, x, y) && floorAt(ctx.input.floor, x, y) && !ctx.taken.has(tileKey(x, y));
          if (x !== island.x || y !== island.y) tiles.push({ x, y });
        }
      }
      if (!free) continue;
      const t = ctx.input.tilePx;
      const prop: PlacedProp = { def, tile: { x: island.x, y: island.y }, x: (island.x + 0.5) * t, y: (island.y + 1) * t - 3, flip: false };
      for (const tile of tiles) ctx.taken.add(tileKey(tile.x, tile.y));
      ctx.taken.add(tileKey(island.x, island.y));
      return { island: { x: island.x, y: island.y }, tiles, prop };
    }
  }
  return null;
}

/** Eksponaty z opisem: piedestały i zbroja po rzeczach, portret i mapa po licach. */
function exhibitsOf(ctx: Ctx): Exhibit[] {
  const t = ctx.input.tilePx;
  const things = ctx.props.filter((p) => p.def.frame in EXHIBITS.info).map((p) => ({ frame: p.def.frame, x: p.x, y: p.y - 8, top: p.y - p.def.tallPx, bottom: p.y + 4 }));
  const walls = ctx.faces
    .filter((face) => face.frame in EXHIBITS.info)
    .map((face) => ({ frame: face.frame, x: (face.tile.x + face.w / 2) * t, y: (face.tile.y + 1) * t + 10, top: face.tile.y * t, bottom: (face.tile.y + 2) * t }));
  return [...things, ...walls];
}

export function planStudy(input: FinalRoomInput): FinalRoomPlan | null {
  const room = arenaOf(input);
  if (!room) return null;
  const ctx = context(input, room);
  const desk = deskSpot(ctx);
  const pick = (input.artifactPick ?? 0) % ARTIFACTS.length;
  let artifact: ArtifactField | null = null;
  if (desk) {
    put(ctx, STUDY.desk, desk.x, desk.y);
    // Fotel i lampa wystają nad biurko — nad nim pod murem nic nie staje.
    for (let dx = 0; dx < STUDY.desk.w; dx++) ctx.taken.add(tileKey(desk.x + dx, desk.y - 1));
    artifact = artifactField(ctx, ARTIFACTS[pick]!);
    // Chodnik przed biurkiem (dwa rzędy; płaski): przed polem zapadni albo pod biurkiem.
    for (const dy of [2, 1]) {
      if (!tryPut(ctx, STUDY.carpet, desk.x, desk.y + dy)) continue;
      if (dy === 2) for (let dx = 0; dx < STUDY.carpet.w; dx++) ctx.taken.add(tileKey(desk.x + dx, desk.y + 1));
      break;
    }
    for (const dx of [-1, STUDY.desk.w]) tryPut(ctx, STUDY.brazier, desk.x + dx, desk.y - 1);
    // Aleja piedestałów po obu stronach, od biurka w dół sali.
    const relics = STUDY.relics.filter((def) => !artifact || def.frame !== artifact.prop.def.frame);
    let relic = 0;
    for (const dy of [0, 2, 4]) {
      for (const dx of [-2, STUDY.desk.w + 1]) {
        if (relic < relics.length && tryPut(ctx, relics[relic]!, desk.x + dx, desk.y + dy)) relic++;
      }
    }
    for (const dx of [-3, STUDY.desk.w + 2]) tryPut(ctx, STUDY.armor, desk.x + dx, desk.y);
    // Gdy przy biurku ciasno, reszta artefaktów staje pod bocznymi ścianami.
    for (let dy = 2; dy < room.height - 1 && relic < 4; dy += 2) {
      for (const x of [room.x, room.x + room.width - 1]) if (relic < Math.min(4, relics.length) && tryPut(ctx, relics[relic]!, x, room.y + dy)) relic++;
    }
  }
  // Regały pod północnym murem, gdzie zostało miejsce (najwyżej dwa).
  let bookcases = 0;
  for (const [start, length] of freeRuns(ctx, room.y)) {
    for (let x = start; x + STUDY.bookcase.w <= start + length && bookcases < 2; x += STUDY.bookcase.w + 1) if (tryPut(ctx, STUDY.bookcase, x, room.y)) bookcases++;
  }

  // Portret i mapa na licach, tam gdzie nic wysokiego nie stoi pod murem.
  const blocked = new Set<string>();
  for (const p of ctx.props) if (p.tile.y <= room.y + 1 && p.def.tallPx > input.tilePx + 6 && !p.def.flat) for (let dx = 0; dx < p.def.w; dx++) blocked.add(tileKey(p.tile.x + dx, room.y));
  const center = desk ? desk.x + 1 : room.x + Math.floor(room.width / 2);
  for (const def of [STUDY.faces.map, STUDY.faces.portrait]) {
    const columns = Array.from({ length: room.width - def.w + 1 }, (_, i) => room.x + i).sort((a, b) => Math.abs(a - center) - Math.abs(b - center) || a - b);
    const x = columns.find((c) => faceAt(ctx, c, def.w) && Array.from({ length: def.w }, (_, dx) => tileKey(c + dx, room.y)).every((k) => !blocked.has(k)));
    if (x === undefined) continue;
    ctx.faces.push({ frame: def.frame, tile: { x, y: room.y - 1 }, w: def.w });
    for (let dx = -1; dx <= def.w; dx++) blocked.add(tileKey(x + dx, room.y));
  }

  return { room, props: byDepth(ctx.props), faces: ctx.faces, partitions: [], office: null, reserved: reservedArena(room), artifact, exhibits: exhibitsOf(ctx) };
}

/** Prostokąt kolizji ścianki (px). */
export function partitionBody(p: Partition): PixelRect {
  const half = DRYWALL.thicknessPx / 2;
  return p.vertical ? { x: p.x - half, y: p.y, width: DRYWALL.thicknessPx, height: p.length } : { x: p.x, y: p.y - half, width: p.length, height: DRYWALL.thicknessPx };
}

export function inRect(rect: PixelRect, at: Vector2, margin = 0): boolean {
  return at.x >= rect.x - margin && at.y >= rect.y - margin && at.x <= rect.x + rect.width + margin && at.y <= rect.y + rect.height + margin;
}

/** Najbliższy eksponat w zasięgu [E] (odległość od punktu przy rzeczy). */
export function nearestExhibit(exhibits: readonly Exhibit[], at: Vector2, radius: number = EXHIBITS.radiusPx): Exhibit | null {
  let best: Exhibit | null = null;
  let bestDistance = radius;
  for (const exhibit of exhibits) {
    const d = Math.hypot(at.x - exhibit.x, at.y - exhibit.y);
    if (d > bestDistance) continue;
    best = exhibit;
    bestDistance = d;
  }
  return best;
}
