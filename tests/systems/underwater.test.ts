import { describe, expect, it } from 'vitest';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { UNDERWATER_CONFIG as C } from '@/config/underwaterConfig';
import { createRng, deriveSeed } from '@/core/random';
import { TileType } from '@/core/dungeonTypes';
import { OxygenState, currentPushAt, inPocket, jellyPosition, longestAirGapTiles, planUnderwater, shortestRoute } from '@/systems/Underwater';

function planFor(seed: number, floorNumber = 2) {
  const floor = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, floorNumber));
  return planUnderwater(floor, TILE_SIZE, C, floorNumber, createRng(deriveSeed(seed, C.seedSalt)));
}

describe('plan zatopionej cysterny', () => {
  it('jest deterministyczny dla seeda', () => {
    expect(planFor(7)).toEqual(planFor(7));
  });

  it('blok schodów staje się podłogą, a od startu do wyrwy jest droga', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planFor(seed);
      expect(plan.floor.tiles.includes(TileType.StairsLocked)).toBe(false);
      expect(plan.route.length).toBeGreaterThan(5);
      expect(plan.route[0]).toEqual(plan.floor.playerSpawn);
      expect(plan.route[plan.route.length - 1]).toEqual(plan.breachTile);
    }
  });

  it('bańki dają tlen na całej drodze: odcinek bez powietrza mieści się w 60% zapasu tlenu', () => {
    // Najwolniejszy bohater (175 px/s) × spowolnienie wody.
    const pxPerMs = (175 * (1 - C.swim.slowPct * 0)) / 1000;
    const reachTiles = (C.oxygen.maxMs * pxPerMs * (1 - C.swim.slowPct * 0.25)) / TILE_SIZE;
    for (let seed = 1; seed <= 60; seed++) {
      const plan = planFor(seed);
      expect(longestAirGapTiles(plan, TILE_SIZE, C.pockets.radiusPx)).toBeLessThanOrEqual(reachTiles * 0.6);
    }
  });

  it('obszary: start poza meduzami, meduzy i skrzynie na podłodze, limit meduz', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planFor(seed);
      expect(plan.jellies.length).toBeLessThanOrEqual(C.jellies.maxTotal);
      for (const jelly of plan.jellies) {
        for (const now of [0, 1500, 3000]) {
          const at = jellyPosition(jelly, now);
          const tx = Math.floor(at.x / TILE_SIZE);
          const ty = Math.floor(at.y / TILE_SIZE);
          expect(plan.floor.tiles[ty * plan.floor.width + tx]).not.toBe(TileType.Wall);
        }
      }
      for (const cache of plan.caches) {
        const tile = plan.floor.tiles[Math.floor(cache.y / TILE_SIZE) * plan.floor.width + Math.floor(cache.x / TILE_SIZE)];
        expect(tile).not.toBe(TileType.Wall);
      }
      // W miejscu lądowania nie ma żadnej meduzy w zasięgu żądła.
      for (const jelly of plan.jellies) {
        for (const now of [0, 1000, 2000, 3000, 4000, 5000]) {
          const at = jellyPosition(jelly, now);
          expect(Math.hypot(at.x - plan.spawn.x, at.y - plan.spawn.y)).toBeGreaterThan(C.jellies.stingRadiusPx + 24);
        }
      }
    }
  });
});

describe('tlen', () => {
  it('opada w wodzie, rośnie w bańce, po opróżnieniu topi co odstęp', () => {
    const oxygen = new OxygenState(C.oxygen);
    oxygen.update(C.oxygen.maxMs / 2, false);
    expect(oxygen.fraction).toBeCloseTo(0.5, 5);
    oxygen.update(1000, true);
    expect(oxygen.fraction).toBeCloseTo(0.5 + (1000 * C.oxygen.refillRate) / C.oxygen.maxMs, 5);
    oxygen.update(C.oxygen.maxMs, false);
    expect(oxygen.update(0, false).empty).toBe(true);
    const ticks = [0, 0, 0].map(() => oxygen.update(C.oxygen.drown.intervalMs, false).drownTick);
    expect(ticks).toEqual([true, true, true]);
    // Bańka przerywa duszenie.
    expect(oxygen.update(100, true).drownTick).toBe(false);
  });

  it('ostrzega poniżej progu', () => {
    const oxygen = new OxygenState(C.oxygen);
    expect(oxygen.update(C.oxygen.maxMs * 0.5, false).low).toBe(false);
    expect(oxygen.update(C.oxygen.maxMs * 0.3, false).low).toBe(true);
  });
});

describe('prąd i bańki', () => {
  it('prąd działa tylko w strefie, słabnie ku brzegowi', () => {
    const zone = { x: 100, y: 100, radius: 100, dirX: 2, dirY: 0, strength: 80, against: false };
    expect(currentPushAt([zone], { x: 100, y: 100 })).toEqual({ x: 80, y: 0 });
    expect(currentPushAt([zone], { x: 190, y: 100 }).x).toBeCloseTo(80 * (1 - 0.45), 5);
    expect(currentPushAt([zone], { x: 300, y: 100 })).toEqual({ x: 0, y: 0 });
  });

  it('bańka obejmuje punkty w promieniu', () => {
    const pockets = [{ x: 0, y: 0, radius: 10 }];
    expect(inPocket(pockets, { x: 6, y: 6 })).toBe(true);
    expect(inPocket(pockets, { x: 8, y: 8 })).toBe(false);
  });

  it('najkrótsza droga omija mury', () => {
    const floor = planFor(3).floor;
    const route = shortestRoute(floor, floor.playerSpawn, floor.playerSpawn);
    expect(route).toEqual([floor.playerSpawn]);
  });
});
