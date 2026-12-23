import { describe, expect, it } from 'vitest';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { UNDERWATER_CONFIG as C } from '@/config/underwaterConfig';
import { createRng, deriveSeed } from '@/core/random';
import { TileType } from '@/core/dungeonTypes';
import { OctopusBrain } from '@/systems/Octopus';
import type { OctopusHero } from '@/systems/Octopus';
import { planUnderwater } from '@/systems/Underwater';

const O = C.octopi;
const SPOT = { id: 0, x: 500, y: 500 };
const hero = (dx: number, extra: Partial<OctopusHero> = {}): OctopusHero => ({ x: SPOT.x + dx, y: SPOT.y, alive: true, dashing: false, ...extra });

function step(brain: OctopusBrain, ms: number, heroes: OctopusHero[]) {
  const events: string[] = [];
  let pull = null as ReturnType<OctopusBrain['update']>['pull'];
  for (let t = 0; t < ms; t += 16) {
    const tick = brain.update(16, heroes);
    events.push(...tick.events.map((e) => e.kind));
    pull = tick.pull ?? pull;
  }
  return { events, pull };
}

describe('ośmiornica: automat chwytu', () => {
  it('bohater daleko: nic się nie dzieje', () => {
    const brain = new OctopusBrain(SPOT, O);
    expect(step(brain, 2000, [hero(O.senseRadiusPx + 40)]).events).toEqual([]);
    expect(brain.phase).toBe('idle');
  });

  it('bliski bohater: telegraf, potem chwyt i przyciąganie ku ciału', () => {
    const brain = new OctopusBrain(SPOT, O);
    const first = step(brain, 16, [hero(100)]);
    expect(first.events).toEqual(['telegraph']);
    expect(brain.phase).toBe('telegraph');
    const grab = step(brain, O.telegraphMs + 32, [hero(100)]);
    expect(grab.events).toContain('grab');
    const pulled = step(brain, 64, [hero(100)]);
    expect(pulled.pull?.hero).toBe(0);
    expect(pulled.pull!.x).toBeLessThan(0);
    const speed = Math.hypot(pulled.pull!.x, pulled.pull!.y);
    expect(speed).toBeGreaterThanOrEqual(O.pullStartPx);
    expect(speed).toBeLessThan(O.pullEndPx);
  });

  it('ucieczka poza zasięg w czasie telegrafu = chybienie', () => {
    const brain = new OctopusBrain(SPOT, O);
    step(brain, 16, [hero(100)]);
    const miss = step(brain, O.telegraphMs + 32, [hero(O.reachPx + 30)]);
    expect(miss.events).toContain('miss');
    expect(miss.events).not.toContain('grab');
  });

  it('dash w chwili chwytu unika go, dash w chwycie zrywa uścisk i ogłusza ośmiornicę', () => {
    const dodge = new OctopusBrain(SPOT, O);
    step(dodge, 16, [hero(100)]);
    expect(step(dodge, O.telegraphMs + 32, [hero(100, { dashing: true })]).events).toContain('miss');

    const brain = new OctopusBrain(SPOT, O);
    step(brain, 16, [hero(100)]);
    step(brain, O.telegraphMs + 32, [hero(100)]);
    expect(brain.phase).toBe('grab');
    const free = step(brain, 32, [hero(100, { dashing: true })]);
    expect(free.events).toContain('free');
    expect(brain.resting).toBe(true);
    // Ogłuszona nie łapie od razu, nawet gdy bohater stoi tuż obok.
    expect(step(brain, O.stunMs - 100, [hero(60)]).events).toEqual([]);
  });

  it('dociągnięty do ciała dostaje zmiażdżenie, a bez przeciągania macka sama się męczy', () => {
    const brain = new OctopusBrain(SPOT, O);
    step(brain, 16, [hero(100)]);
    step(brain, O.telegraphMs + 32, [hero(100)]);
    expect(step(brain, 32, [hero(O.bodyRadiusPx - 4)]).events).toContain('crush');

    const tired = new OctopusBrain(SPOT, O);
    step(tired, 16, [hero(100)]);
    step(tired, O.telegraphMs + 32, [hero(100)]);
    expect(step(tired, O.maxHoldMs + 100, [hero(100)]).events).toContain('tire');
  });

  it('poległy bohater przerywa telegraf', () => {
    const brain = new OctopusBrain(SPOT, O);
    step(brain, 16, [hero(100)]);
    step(brain, 100, [hero(100, { alive: false })]);
    expect(brain.phase).toBe('recover');
  });

  it('co-op: celuje w najbliższego', () => {
    const brain = new OctopusBrain(SPOT, O);
    brain.update(16, [hero(110), { x: SPOT.x, y: SPOT.y + 60, alive: true, dashing: false }]);
    expect(brain.target).toBe(1);
  });
});

describe('ośmiornice w planie cysterny', () => {
  it('są deterministyczne, na podłodze, poza lądowiskiem i wyrwą, w liczbie 1..max', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const floor = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, 2));
      const mk = () => planUnderwater(floor, TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
      const plan = mk();
      expect(mk().octopi).toEqual(plan.octopi);
      expect(plan.octopi.length).toBeGreaterThanOrEqual(1);
      expect(plan.octopi.length).toBeLessThanOrEqual(O.placement.maxTotal);
      for (const o of plan.octopi) {
        const tile = plan.floor.tiles[Math.floor(o.y / TILE_SIZE) * plan.floor.width + Math.floor(o.x / TILE_SIZE)];
        expect(tile).not.toBe(TileType.Wall);
        expect(Math.hypot(o.x - plan.spawn.x, o.y - plan.spawn.y)).toBeGreaterThanOrEqual(O.placement.minFromSpawnTiles * TILE_SIZE - 1);
        expect(Math.hypot(o.x - plan.breach.x, o.y - plan.breach.y)).toBeGreaterThanOrEqual(O.placement.minFromBreachTiles * TILE_SIZE - 1);
      }
    }
  });

  it('detale dna: leżą na podłodze, omijają drogę (duże rekwizyty) i są deterministyczne', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const floor = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, 2));
      const plan = planUnderwater(floor, TILE_SIZE, C, 2, createRng(deriveSeed(seed, C.seedSalt)));
      expect(plan.decor.length).toBeGreaterThan(30);
      const route = new Set(plan.route.map((t) => t.y * plan.floor.width + t.x));
      const big = new Set(['coral', 'fan', 'kelp', 'pipe', 'barrel', 'bones']);
      for (const item of plan.decor) {
        if (!big.has(item.kind)) continue;
        const tx = Math.floor(item.x / TILE_SIZE);
        const ty = Math.floor(item.y / TILE_SIZE);
        expect(route.has(ty * plan.floor.width + tx)).toBe(false);
      }
    }
  });
});
