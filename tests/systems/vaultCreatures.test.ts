import { describe, expect, it } from 'vitest';
import { getDungeonConfigForFloor, TILE_SIZE } from '@/config/gameConfig';
import { TRAP_VAULT_CONFIG as C } from '@/config/trapVaultConfig';
import { RoomKind, TileType } from '@/core/dungeonTypes';
import { createRng, deriveSeed } from '@/core/random';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { planTrapVault, reachable, solidAt } from '@/systems/TrapVault';
import type { TrapVaultPlan } from '@/systems/TrapVault';
import { CreatureKind, CreaturePhase, hurtCreature, newBrain, stepCreature, strikeHead } from '@/systems/VaultCreatures';

function planFor(seed: number, floorNumber = 2): TrapVaultPlan {
  const floor = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor)).generate(deriveSeed(seed, floorNumber));
  return planTrapVault(floor, TILE_SIZE, C, floorNumber, createRng(deriveSeed(seed, C.seedSalt)));
}

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
const open = (): boolean => false;

describe('przeszkody w salach', () => {
  it('są murem w mapie planu, a droga do drabiny i skrzyń zostaje otwarta', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      for (const o of plan.obstacles) expect(plan.floor.tiles[o.y * plan.floor.width + o.x]).toBe(TileType.Wall);
      const spawn = plan.floor.playerSpawn;
      for (const to of [plan.exitTile, ...plan.caches.map((c) => ({ x: Math.floor(c.x / TILE_SIZE), y: Math.floor(c.y / TILE_SIZE) }))]) {
        expect(reachable(plan.floor, spawn, to, new Set())).toBe(true);
      }
    }
  });

  it('pojawiają się w większości map i nie stoją na drodze, przy starcie ani przy drabinie', () => {
    const counts = seeds.map((s) => planFor(s).obstacles.length);
    expect(counts.filter((n) => n > 0).length).toBeGreaterThan(seeds.length * 0.8);
    for (const seed of seeds) {
      const plan = planFor(seed);
      const lane = new Set(plan.route.map((t) => `${t.x},${t.y}`));
      for (const o of plan.obstacles) {
        expect(lane.has(`${o.x},${o.y}`)).toBe(false);
        expect(Math.hypot(o.x - plan.floor.playerSpawn.x, o.y - plan.floor.playerSpawn.y)).toBeGreaterThanOrEqual(C.obstacles.spawnClearTiles);
        expect(Math.hypot(o.x - plan.exitTile.x, o.y - plan.exitTile.y)).toBeGreaterThan(C.rooms.exitClearTiles);
      }
    }
  });
});

describe('rozstawienie mobków', () => {
  it('nie stoją w sali startowej, w murze ani blisko startu, i mieszczą się w limicie', () => {
    for (const seed of seeds) {
      const plan = planFor(seed);
      expect(plan.creatures.length).toBeLessThanOrEqual(C.creatures.maxTotal);
      for (const c of plan.creatures) {
        const room = plan.floor.rooms[c.roomId]!;
        expect(room.kind).not.toBe(RoomKind.Start);
        expect(solidAt(plan.floor, TILE_SIZE, c.x, c.y)).toBe(false);
        expect(Math.hypot(c.x / TILE_SIZE - plan.spawn.x / TILE_SIZE, c.y / TILE_SIZE - plan.spawn.y / TILE_SIZE)).toBeGreaterThanOrEqual(C.creatures.spawnClearTiles - 1);
      }
    }
  });

  it('jest w większości map przynajmniej kilka mobków obu rodzajów łącznie', () => {
    const kinds = new Set(seeds.flatMap((s) => planFor(s).creatures.map((c) => c.kind)));
    expect(kinds.has(CreatureKind.Scorpion)).toBe(true);
    expect(kinds.has(CreatureKind.Sentinel)).toBe(true);
  });
});

describe('automat mobków', () => {
  const rng = createRng(5);
  const spawn = { id: 0, kind: CreatureKind.Scorpion, roomId: 0, x: 100, y: 100 };

  it('skorpion: zapowiedź → skok → odpoczynek, rani tylko w skoku', () => {
    const brain = newBrain(spawn, 0, C.creatures);
    const cfg = C.creatures.kinds.scorpion;
    const target = { x: 100 + 80, y: 100 };
    let t = 0;
    const phases = new Set<CreaturePhase>();
    let telegraphX: number | null = null;
    for (; t < 4000; t += 16) {
      const before = brain.phase;
      stepCreature(brain, C.creatures, t, 16, target, open, rng);
      phases.add(brain.phase);
      if (brain.phase === CreaturePhase.Telegraph) {
        if (before !== CreaturePhase.Telegraph) telegraphX = brain.x;
        expect(brain.dirX).toBeGreaterThan(0.9);
        expect(brain.x).toBe(telegraphX); // w zapowiedzi stoi w miejscu
      }
    }
    expect(phases).toContain(CreaturePhase.Telegraph);
    expect(phases).toContain(CreaturePhase.Strike);
    expect(phases).toContain(CreaturePhase.Recover);
    expect(cfg.telegraphMs).toBeGreaterThanOrEqual(500);
  });

  it('skorpion po chybionym skoku w mur zostaje ogłuszony', () => {
    const brain = newBrain(spawn, 0, C.creatures);
    const wallAt = (x: number): boolean => x > 150;
    const events: string[] = [];
    for (let t = 0; t < 3000; t += 16) {
      events.push(...stepCreature(brain, C.creatures, t, 16, { x: 135, y: 100 }, (x) => wallAt(x), rng));
      if (brain.phase === CreaturePhase.Stunned) break;
    }
    expect(brain.phase).toBe(CreaturePhase.Stunned);
    expect(events).toContain('crash');
  });

  it('strażnik zamierza się z łukiem przed sobą i nie wychodzi z murów', () => {
    const brain = newBrain({ ...spawn, kind: CreatureKind.Sentinel }, 0, C.creatures);
    const cfg = C.creatures.kinds.sentinel;
    const target = { x: 100 + 25, y: 100 };
    let struck = false;
    for (let t = 0; t < 3000 && !struck; t += 16) {
      stepCreature(brain, C.creatures, t, 16, target, open, rng);
      if (brain.phase === CreaturePhase.Strike) {
        struck = true;
        const head = strikeHead(brain, cfg);
        expect(Math.hypot(head.x - target.x, head.y - target.y)).toBeLessThan(cfg.hitRadiusPx + 6);
      }
    }
    expect(struck).toBe(true);
  });

  it('bez bohatera tylko błądzi blisko gniazda', () => {
    const brain = newBrain(spawn, 0, C.creatures);
    for (let t = 0; t < 60000; t += 16) {
      stepCreature(brain, C.creatures, t, 16, null, open, rng);
      expect(brain.phase).toBe(CreaturePhase.Idle);
    }
    expect(Math.hypot(brain.x - spawn.x, brain.y - spawn.y)).toBeLessThan(120);
  });
});

describe('trafienia (krok 235)', () => {
  const rng = createRng(9);
  const spawn = { id: 0, kind: CreatureKind.Scorpion, roomId: 0, x: 100, y: 100 };
  const push = { x: 120, y: 0 };

  it('skorpion pada po dwóch ciosach miecza i nie da się go zranić drugi raz po śmierci', () => {
    const brain = newBrain(spawn, 0, C.creatures);
    expect(hurtCreature(brain, C.creatures, 20, push, 10, open)).toEqual({ dealt: 20, died: false });
    expect(hurtCreature(brain, C.creatures, 20, push, 20, open)).toEqual({ dealt: 10, died: true });
    expect(hurtCreature(brain, C.creatures, 20, push, 30, open)).toEqual({ dealt: 0, died: false });
    expect(stepCreature(brain, C.creatures, 40, 16, { x: 110, y: 100 }, open, rng)).toEqual([]);
  });

  it('trafienie przerywa zapowiedź skorpiona i cofa go, ale nie wciska w mur', () => {
    const brain = newBrain(spawn, 0, C.creatures);
    stepCreature(brain, C.creatures, 0, 16, { x: 160, y: 100 }, open, rng);
    expect(brain.phase).toBe(CreaturePhase.Telegraph);
    hurtCreature(brain, C.creatures, 5, push, 50, open);
    expect(brain.phase).toBe(CreaturePhase.Hurt);
    expect(brain.x).toBeGreaterThan(spawn.x);
    stepCreature(brain, C.creatures, 50 + C.creatures.kinds.scorpion.staggerMs, 16, null, open, rng);
    expect(brain.phase).toBe(CreaturePhase.Idle);
    const walled = newBrain(spawn, 0, C.creatures);
    hurtCreature(walled, C.creatures, 5, push, 0, (x) => x > 110);
    expect(walled.x).toBe(spawn.x);
  });

  it('strażnika cios nie przerywa', () => {
    const brain = newBrain({ ...spawn, kind: CreatureKind.Sentinel }, 0, C.creatures);
    stepCreature(brain, C.creatures, 0, 16, { x: 125, y: 100 }, open, rng);
    expect(brain.phase).toBe(CreaturePhase.Telegraph);
    hurtCreature(brain, C.creatures, 20, push, 50, open);
    expect(brain.phase).toBe(CreaturePhase.Telegraph);
  });
});
