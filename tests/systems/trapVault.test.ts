import { describe, expect, it } from 'vitest';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { TRAP_VAULT_CONFIG as C } from '@/config/trapVaultConfig';
import { TileType } from '@/core/dungeonTypes';
import { createRng, deriveSeed } from '@/core/random';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import type { TrapVaultPlan } from '@/systems/TrapVault';
import {
  CrumbleField,
  CrumblePhase,
  DartPhase,
  PistonPhase,
  TrapdoorField,
  TrapdoorPhase,
  VaultHazard,
  dartHead,
  dartState,
  isSafeTile,
  nearestSafeTile,
  pistonCycleMs,
  pistonRect,
  pistonState,
  planTrapVault,
  reachable,
  resolvePiston,
  sandPullAt,
  solidAt,
} from '@/systems/TrapVault';

function planFor(seed: number, floorNumber = 2): TrapVaultPlan {
  const floor = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, floorNumber));
  return planTrapVault(floor, TILE_SIZE, C, floorNumber, createRng(deriveSeed(seed, C.seedSalt)));
}

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

describe('plan Komnat Pułapek', () => {
  it('jest deterministyczny dla seeda', () => {
    expect(planFor(7)).toEqual(planFor(7));
  });

  it('blok schodów jest podłogą, a od startu do drabiny prowadzi droga', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      expect(plan.floor.tiles.includes(TileType.StairsLocked)).toBe(false);
      expect(plan.route.length).toBeGreaterThan(5);
      expect(plan.route[plan.route.length - 1]).toEqual(plan.exitTile);
    }
  });

  it('sala startowa i okolice drabiny są wolne od pułapek', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      const start = plan.floor.rooms[plan.floor.startRoomId]!;
      const inStart = (x: number, y: number) => x >= start.x && y >= start.y && x < start.x + start.width && y < start.y + start.height;
      const clear = C.rooms.exitClearTiles * TILE_SIZE;
      for (const patch of plan.crumbles) {
        for (const t of patch.tiles) {
          expect(inStart(t.x, t.y)).toBe(false);
          expect(Math.hypot((t.x + 0.5) * TILE_SIZE - plan.exit.x, (t.y + 0.5) * TILE_SIZE - plan.exit.y)).toBeGreaterThan(clear * 0.9);
        }
      }
      for (const band of plan.trapdoors) for (const t of band.tiles) expect(inStart(t.x, t.y)).toBe(false);
      for (const sand of plan.sands) expect(Math.hypot(sand.x - plan.exit.x, sand.y - plan.exit.y)).toBeGreaterThan(clear * 0.9);
      for (const piston of plan.pistons) expect(plan.rooms.find((r) => r.roomId === piston.roomId)).toBeDefined();
      expect(plan.rooms.some((r) => r.roomId === plan.floor.startRoomId)).toBe(false);
    }
  });

  it('kruche płyty omijają drogę bohatera, wszystkie płyty leżą na podłodze', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      const lane = new Set(plan.route.map((t) => `${t.x},${t.y}`));
      for (const patch of plan.crumbles) {
        for (const t of patch.tiles) {
          expect(lane.has(`${t.x},${t.y}`)).toBe(false);
          expect(plan.floor.tiles[t.y * plan.floor.width + t.x]).not.toBe(TileType.Wall);
        }
      }
      for (const band of plan.trapdoors) for (const t of band.tiles) expect(plan.floor.tiles[t.y * plan.floor.width + t.x]).not.toBe(TileType.Wall);
    }
  });

  it('po pełnym wysunięciu wszystkich ścian da się dojść do drabiny i do każdej skrzyni', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      const blocked = new Set<string>();
      for (const p of plan.pistons) {
        const r = pistonRect(p, p.depthPx);
        for (let y = Math.floor(r.y / TILE_SIZE); y < Math.ceil((r.y + r.h) / TILE_SIZE); y++) {
          for (let x = Math.floor(r.x / TILE_SIZE); x < Math.ceil((r.x + r.w) / TILE_SIZE); x++) blocked.add(`${x},${y}`);
        }
      }
      const spawn = plan.floor.playerSpawn;
      expect(reachable(plan.floor, spawn, plan.exitTile, blocked)).toBe(true);
      for (const cache of plan.caches) {
        expect(reachable(plan.floor, spawn, { x: Math.floor(cache.x / TILE_SIZE), y: Math.floor(cache.y / TILE_SIZE) }, blocked)).toBe(true);
      }
    }
  });

  it('wszystkie rodzaje pułapek występują, a ściany mieszczą się w salach i nie zasłaniają wejść', () => {
    const seen = new Set<VaultHazard>();
    for (const seed of seeds) {
      const plan = planFor(seed);
      for (const room of plan.rooms) for (const h of room.hazards) seen.add(h);
      for (const p of plan.pistons) {
        const room = plan.floor.rooms[p.roomId]!;
        const r = pistonRect(p, p.depthPx);
        expect(r.x).toBeGreaterThanOrEqual(room.x * TILE_SIZE - 0.001);
        expect(r.y).toBeGreaterThanOrEqual(room.y * TILE_SIZE - 0.001);
        expect(r.x + r.w).toBeLessThanOrEqual((room.x + room.width) * TILE_SIZE + 0.001);
        expect(r.y + r.h).toBeLessThanOrEqual((room.y + room.height) * TILE_SIZE + 0.001);
      }
    }
    for (const hazard of Object.values(VaultHazard)) expect(seen.has(hazard)).toBe(true);
  });

  it('skrzynie leżą na podłodze i jest ich co najmniej jedna na większości map', () => {
    let withCache = 0;
    for (const seed of seeds) {
      const plan = planFor(seed);
      for (const cache of plan.caches) expect(solidAt(plan.floor, TILE_SIZE, cache.x, cache.y)).toBe(false);
      if (plan.caches.length > 0) withCache++;
    }
    expect(withCache).toBeGreaterThan(seeds.length * 0.8);
  });
});

describe('ruchome ściany', () => {
  const plan = (() => {
    for (const seed of seeds) {
      const p = planFor(seed);
      if (p.pistons.length > 0) return p;
    }
    throw new Error('brak ścian w żadnym planie');
  })();
  const piston = plan.pistons[0]!;
  const cfg = C.walls;

  it('cykl: spoczynek → zapowiedź → wysunięcie → trzymanie → cofanie, wysunięcie rośnie do głębokości', () => {
    const phases = new Set<PistonPhase>();
    let maxExt = 0;
    for (let t = 0; t < pistonCycleMs(cfg.cycle); t += 25) {
      const s = pistonState({ ...piston, offsetMs: 0 }, cfg, t);
      phases.add(s.phase);
      maxExt = Math.max(maxExt, s.ext);
      expect(s.ext).toBeGreaterThanOrEqual(0);
      expect(s.ext).toBeLessThanOrEqual(piston.depthPx + 0.001);
    }
    expect([...phases].sort()).toEqual([PistonPhase.Extend, PistonPhase.Hold, PistonPhase.Rest, PistonPhase.Retract, PistonPhase.Warn].sort());
    expect(maxExt).toBeCloseTo(piston.depthPx, 5);
  });

  it('zapowiedź trwa tyle, ile w configu, i ściana wtedy jeszcze stoi w murze', () => {
    const p = { ...piston, offsetMs: 0 };
    const start = cfg.cycle.restMs;
    expect(pistonState(p, cfg, start + 10).phase).toBe(PistonPhase.Warn);
    expect(pistonState(p, cfg, start + cfg.cycle.warnMs - 10).ext).toBe(0);
    expect(pistonState(p, cfg, start + cfg.cycle.warnMs + 10).phase).toBe(PistonPhase.Extend);
  });

  it('ściana odpycha bohatera przed swoje czoło, a przy murze za plecami — zgniata', () => {
    const half = cfg.halfBody;
    const r = pistonRect(piston, piston.depthPx);
    const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const free = resolvePiston(piston, piston.depthPx, { x: mid.x + 2000, y: mid.y }, half, () => false);
    expect(free.kind).toBe('free');
    const pushed = resolvePiston(piston, piston.depthPx, mid, half, () => false);
    expect(pushed.kind).toBe('pushed');
    const front = piston.dirY !== 0 ? (piston.dirY > 0 ? r.y + r.h + half : r.y - half) : piston.dirX > 0 ? r.x + r.w + half : r.x - half;
    expect(piston.dirY !== 0 ? pushed.y : pushed.x).toBeCloseTo(front, 5);
    const crushed = resolvePiston(piston, piston.depthPx, mid, half, () => true);
    expect(crushed.kind).toBe('crushed');
    expect(resolvePiston(piston, 0, mid, half, () => true).kind).toBe('free');
  });
});

describe('kruche płyty', () => {
  const patch = { id: 0, roomId: 1, tiles: [0, 1, 2, 3].map((x) => ({ x, y: 0 })) };
  const cfg = C.crumble;

  it('nadepnięta płyta pęka, pęknięcie przeskakuje na sąsiadki, a płyty zapadają się na stałe', () => {
    const field = new CrumbleField([patch], cfg);
    expect(field.step({ x: 0, y: 0 }, 1000)).toBe(true);
    expect(field.step({ x: 0, y: 0 }, 1001)).toBe(false);
    expect(field.phaseOf({ x: 1, y: 0 })).toBe(CrumblePhase.Solid);
    field.update(1000 + cfg.spreadMs + 1);
    expect(field.phaseOf({ x: 1, y: 0 })).toBe(CrumblePhase.Cracked);
    expect(field.isPit({ x: 0, y: 0 })).toBe(false);
    const events = field.update(1000 + cfg.fallMs + 1);
    expect(events.some((e) => e.kind === 'fall' && e.tile.x === 0)).toBe(true);
    expect(field.isPit({ x: 0, y: 0 })).toBe(true);
    expect(field.step({ x: 0, y: 0 }, 99999)).toBe(false);
    expect(field.phaseOf({ x: 7, y: 7 })).toBeNull();
  });

  it('po dostatecznie długim czasie całe pole zapada się, a płyty poza polem nie', () => {
    const field = new CrumbleField([patch], cfg);
    field.step({ x: 0, y: 0 }, 0);
    for (let t = 0; t < 6000; t += 50) field.update(t);
    for (const t of patch.tiles) expect(field.isPit(t)).toBe(true);
  });
});

describe('zapadnie', () => {
  const band = { id: 0, roomId: 1, tiles: [{ x: 3, y: 3 }, { x: 4, y: 3 }] };
  const cfg = C.trapdoors;

  it('płyta drży, potem otwiera się na ustalony czas i zamyka', () => {
    const field = new TrapdoorField([band], cfg);
    const tile = band.tiles[0]!;
    expect(field.phaseOf(tile)).toBe(TrapdoorPhase.Closed);
    field.step(tile, 100);
    expect(field.phaseOf(tile)).toBe(TrapdoorPhase.Warn);
    expect(field.update(100 + cfg.warnMs - 1).opened).toHaveLength(0);
    expect(field.isOpen(tile)).toBe(false);
    expect(field.update(100 + cfg.warnMs).opened).toEqual([tile]);
    expect(field.isOpen(tile)).toBe(true);
    expect(field.update(100 + cfg.warnMs + cfg.openMs).closed).toEqual([tile]);
    expect(field.isOpen(tile)).toBe(false);
    // Druga płyta nie drgnęła.
    expect(field.phaseOf(band.tiles[1]!)).toBe(TrapdoorPhase.Closed);
  });

  it('bohater idący 175 px/s przebiega pas o głębokości z configu bez upadku', () => {
    const field = new TrapdoorField([{ id: 0, roomId: 1, tiles: Array.from({ length: cfg.depthTiles.max }, (_, i) => ({ x: i, y: 0 })) }], cfg);
    const speed = 175 / 1000;
    let fell = false;
    for (let t = 0; t < 2000; t += 10) {
      const x = t * speed;
      const tile = { x: Math.floor(x / TILE_SIZE), y: 0 };
      if (tile.x >= cfg.depthTiles.max) break;
      field.update(t);
      if (field.isOpen(tile)) fell = true;
      field.step(tile, t);
    }
    expect(fell).toBe(false);
  });
});

describe('strzałki i piasek', () => {
  const turret = { id: 0, roomId: 1, side: 'n' as const, x: 100, y: 0, dirX: 0, dirY: 1, lengthPx: 200, offsetMs: 0 };

  it('cykl: przerwa → błysk linii → lot, a grot leci od strzelnicy w głąb sali i kończy na murze', () => {
    const phases = new Set<DartPhase>();
    let lastHead = -1;
    for (let t = 0; t < C.darts.cycleMs; t += 10) {
      const s = dartState(turret, C.darts, t);
      phases.add(s.phase);
      if (s.phase === DartPhase.Flight) {
        expect(s.head).toBeGreaterThanOrEqual(lastHead);
        lastHead = s.head;
        expect(dartHead(turret, s.head).y).toBeLessThanOrEqual(turret.lengthPx);
      }
    }
    expect(phases.has(DartPhase.Telegraph)).toBe(true);
    expect(phases.has(DartPhase.Flight)).toBe(true);
    expect(lastHead).toBeGreaterThan(turret.lengthPx * 0.8);
  });

  it('piasek wciąga ku środkowi mocniej w głębi i nie działa poza wirem', () => {
    const sand = { id: 0, roomId: 1, x: 200, y: 200, rx: 64, ry: 64 };
    expect(sandPullAt([sand], { x: 400, y: 200 }, C.sand.pullPx)).toBeNull();
    const edge = sandPullAt([sand], { x: 255, y: 200 }, C.sand.pullPx)!;
    const deep = sandPullAt([sand], { x: 215, y: 200 }, C.sand.pullPx)!;
    expect(edge.pull.x).toBeLessThan(0);
    expect(Math.hypot(deep.pull.x, deep.pull.y)).toBeGreaterThan(Math.hypot(edge.pull.x, edge.pull.y));
  });
});

describe('bezpieczne miejsce', () => {
  it('najbliższy bezpieczny kafel leży na podłodze i poza pułapkami', () => {
    for (const seed of seeds.slice(0, 20)) {
      const plan = planFor(seed);
      const crumble = new CrumbleField(plan.crumbles, C.crumble);
      const doors = new TrapdoorField(plan.trapdoors, C.trapdoors);
      for (const band of plan.trapdoors) {
        const at = nearestSafeTile(plan, TILE_SIZE, band.tiles[0]!, crumble, doors);
        const tile = { x: Math.floor(at.x / TILE_SIZE), y: Math.floor(at.y / TILE_SIZE) };
        expect(isSafeTile(plan, TILE_SIZE, tile, crumble, doors)).toBe(true);
      }
    }
  });
});
