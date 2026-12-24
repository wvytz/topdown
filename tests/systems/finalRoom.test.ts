import { describe, expect, it } from 'vitest';
import { ARTIFACT_FIELD, EXHIBITS, STUDY } from '@/config/finalRoomConfig';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { TRAP_VAULT_CONFIG } from '@/config/trapVaultConfig';
import { UNDERWATER_CONFIG } from '@/config/underwaterConfig';
import { TileType } from '@/core/dungeonTypes';
import { createRng, deriveSeed } from '@/core/random';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { tileKey } from '@/systems/BiomeProps';
import { ARTIFACTS, inRect, nearestExhibit, partitionBody, planStudy, planToiletHall } from '@/systems/FinalRoom';
import type { FinalRoomPlan } from '@/systems/FinalRoom';
import { planTrapVault, TrapdoorField, TrapdoorPhase } from '@/systems/TrapVault';
import { planUnderwater } from '@/systems/Underwater';

function generate(floorNumber: number, seed: number) {
  return new DungeonGenerator(getDungeonConfigForFloor(floorNumber)).generate(deriveSeed(seed, 2));
}

function toilet(seed: number) {
  const C = UNDERWATER_CONFIG;
  const uw = planUnderwater(generate(C.generatorFloor, seed), TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
  return { floor: uw.floor, exitTile: uw.breachTile, route: uw.route, hall: planToiletHall({ floor: uw.floor, tilePx: TILE_SIZE, exitTile: uw.breachTile, route: uw.route }) };
}

function study(seed: number, artifactPick = 0) {
  const C = TRAP_VAULT_CONFIG;
  const tv = planTrapVault(generate(C.generatorFloor, seed), TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
  return { floor: tv.floor, exitTile: tv.exitTile, route: tv.route, plan: tv, hall: planStudy({ floor: tv.floor, tilePx: TILE_SIZE, exitTile: tv.exitTile, route: tv.route, artifactPick }) };
}

const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

/** Rzeczy stoją na posadzce areny, poza blokiem wyjścia 3×3, i nie zachodzą na siebie. */
function checkProps(seed: number, floor: ReturnType<typeof generate>, hall: FinalRoomPlan, exitTile: { x: number; y: number }): void {
  const used = new Set<string>();
  for (const p of hall.props) {
    for (let dy = 0; dy < p.def.h; dy++) {
      for (let dx = 0; dx < p.def.w; dx++) {
        const x = p.tile.x + dx;
        const y = p.tile.y + dy;
        expect(floor.tiles[y * floor.width + x], `seed ${seed}: ${p.def.frame}`).not.toBe(TileType.Wall);
        expect(hall.reserved.has(tileKey(x, y)), `seed ${seed}: ${p.def.frame} w arenie`).toBe(true);
        expect(Math.abs(x - exitTile.x) <= 1 && Math.abs(y - exitTile.y) <= 1, `seed ${seed}: ${p.def.frame} na wyjściu`).toBe(false);
        // Płaskie drobiazgi leżą na posadzce; reszta nie może się nakładać.
        if (!p.def.flat) {
          expect(used.has(tileKey(x, y)), `seed ${seed}: ${p.def.frame} zachodzi`).toBe(false);
          used.add(tileKey(x, y));
        }
      }
    }
  }
}

describe('toaleta końcowa z biurem klozetowej (krok 235)', () => {
  it('jest deterministyczna', () => {
    expect(toilet(7).hall).toEqual(toilet(7).hall);
  });

  it('ma kabiny i umywalki, a rzeczy stoją w arenie i nie zachodzą na siebie', () => {
    for (const seed of seeds) {
      const { floor, exitTile, hall } = toilet(seed);
      expect(hall, `seed ${seed}`).not.toBeNull();
      checkProps(seed, floor, hall!, exitTile);
      const frames = hall!.props.map((p) => p.def.frame);
      expect(frames.filter((f) => f === 'stalls' || f === 'stalls_side' || f === 'toilet').length, `seed ${seed}: kabiny`).toBeGreaterThanOrEqual(2);
      expect(frames.some((f) => f === 'sinks' || f === 'sink'), `seed ${seed}: umywalki`).toBe(true);
    }
  });

  it('biuro stoi zawsze, ma regips z drzwiami i nie zagradza drogi do wyrwy', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { hall, route, exitTile } = toilet(seed);
      const office = hall?.office;
      expect(office, `seed ${seed}`).toBeTruthy();
      expect(inRect(office!, { x: (exitTile.x + 0.5) * TILE_SIZE, y: (exitTile.y + 0.5) * TILE_SIZE }), `seed ${seed}: wyrwa w biurze`).toBe(false);
      // Żaden krok drogi nie przecina ścianki (przejść można tylko drzwiami).
      const walls = hall!.partitions.map(partitionBody);
      route.forEach((tile, i) => {
        const prev = route[i - 1] ?? tile;
        const middle = { x: ((tile.x + prev.x + 1) / 2) * TILE_SIZE, y: ((tile.y + prev.y + 1) / 2) * TILE_SIZE };
        expect(walls.some((wall) => inRect(wall, middle)), `seed ${seed}: ścianka na drodze`).toBe(false);
      });
      // Drzwi: w jednej z poziomych ścianek zostaje przerwa szeroka na cały kafel.
      const rows = hall!.partitions.filter((p) => !p.vertical);
      const gap = (y: number): number => office!.width - rows.filter((p) => p.y === y).reduce((sum, p) => sum + p.length, 0);
      expect(Math.max(...rows.map((p) => gap(p.y))), `seed ${seed}: drzwi`).toBeGreaterThanOrEqual(TILE_SIZE);
      expect(hall!.props.some((p) => p.def.frame === 'desk' && inRect(office!, p)), `seed ${seed}: biurko w biurze`).toBe(true);
    }
  });
});

describe('gabinet złola przy drabinie (krok 235)', () => {
  it('jest deterministyczny', () => {
    expect(study(7).hall).toEqual(study(7).hall);
  });

  it('ma biurko i artefakty, a rzeczy stoją w arenie i nie zachodzą na siebie', () => {
    for (const seed of seeds) {
      const { floor, exitTile, hall } = study(seed);
      expect(hall, `seed ${seed}`).not.toBeNull();
      checkProps(seed, floor, hall!, exitTile);
      const frames = hall!.props.map((p) => p.def.frame);
      expect(frames, `seed ${seed}`).toContain(STUDY.desk.frame);
      expect(frames.filter((f) => f.startsWith('relic_')).length, `seed ${seed}: artefakty`).toBeGreaterThanOrEqual(2);
    }
  });

  it('w sali z drabiną nie ma pułapek ani przeszkód', () => {
    for (const seed of seeds) {
      const { plan, hall } = study(seed);
      const inArena = (x: number, y: number): boolean => hall!.reserved.has(tileKey(x, y));
      for (const o of plan.obstacles) expect(inArena(o.x, o.y), `seed ${seed}: przeszkoda`).toBe(false);
      const exitRoom = plan.rooms.find((r) => r.roomId === hall!.room.id);
      expect(exitRoom?.hazards ?? [], `seed ${seed}`).toEqual([]);
    }
  });
});

describe('artefakt na środku gabinetu i eksponaty (krok 243)', () => {
  it('stoi na wyspie w pierścieniu zapadni, poza wyjściem i rzeczami', () => {
    for (const seed of seeds) {
      const { floor, exitTile, hall } = study(seed, seed);
      const field = hall!.artifact;
      expect(field, `seed ${seed}`).not.toBeNull();
      expect([8, 24], `seed ${seed}`).toContain(field!.tiles.length);
      const occupied = new Set(hall!.props.filter((p) => !p.def.flat).map((p) => tileKey(p.tile.x, p.tile.y)));
      for (const t of [field!.island, ...field!.tiles]) {
        expect(floor.tiles[t.y * floor.width + t.x], `seed ${seed}`).not.toBe(TileType.Wall);
        expect(Math.abs(t.x - exitTile.x) <= 2 && Math.abs(t.y - exitTile.y) <= 2, `seed ${seed}: przy wyjściu`).toBe(false);
        expect(occupied.has(tileKey(t.x, t.y)), `seed ${seed}: rzecz na zapadni`).toBe(false);
      }
      // Artefakt ze środka nie stoi drugi raz przy biurku.
      expect(hall!.props.some((p) => p.def.frame === field!.prop.def.frame), `seed ${seed}`).toBe(false);
    }
  });

  it('wybór artefaktu zależy od artifactPick, a opisy mają wszystkie eksponaty', () => {
    expect(new Set(ARTIFACTS.map((_, i) => study(7, i).hall!.artifact!.prop.def.frame)).size).toBe(ARTIFACTS.length);
    for (const def of [...ARTIFACTS, STUDY.armor]) expect(EXHIBITS.info[def.frame], def.frame).toBeDefined();
    for (const seed of seeds) {
      const { hall } = study(seed);
      expect(hall!.exhibits.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      for (const exhibit of hall!.exhibits) expect(EXHIBITS.info[exhibit.frame], exhibit.frame).toBeDefined();
    }
  });

  it('[E] wybiera najbliższy eksponat w zasięgu', () => {
    const exhibits = study(7).hall!.exhibits;
    const first = exhibits[0]!;
    expect(nearestExhibit(exhibits, { x: first.x + 4, y: first.y })).toBe(first);
    expect(nearestExhibit(exhibits, { x: -500, y: -500 })).toBeNull();
  });

  it('po wzięciu pole zapada się pierścieniami od wyspy', () => {
    const field = study(7).hall!.artifact!;
    const cfg = ARTIFACT_FIELD.trapdoors;
    const traps = new TrapdoorField([{ id: 0, roomId: 0, tiles: field.tiles }], cfg);
    traps.collapse(field.island, 1000, ARTIFACT_FIELD.collapseRingMs);
    const ring = (n: number) => field.tiles.filter((t) => Math.max(Math.abs(t.x - field.island.x), Math.abs(t.y - field.island.y)) === n);
    expect(traps.update(1000 + cfg.warnMs).opened).toHaveLength(ring(1).length);
    for (const t of ring(2)) expect(traps.phaseOf(t)).toBe(TrapdoorPhase.Warn);
    expect(traps.update(1000 + cfg.warnMs + ARTIFACT_FIELD.collapseRingMs).opened).toHaveLength(ring(2).length);
  });
});
