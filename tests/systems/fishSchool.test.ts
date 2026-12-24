import { describe, expect, it } from 'vitest';
import { BIOME_CRITTERS } from '@/config/biomePropsConfig';
import { fishTarget, stepFish } from '@/systems/FishSchool';
import type { FishState } from '@/systems/FishSchool';

const C = BIOME_CRITTERS.fish;
const open: (x: number, y: number) => boolean = () => false;
const home = { x: 300, y: 300 };

function swim(state: FishState, ms: number, threats: readonly { x: number; y: number }[], solid = open): FishState {
  let s = state;
  for (let t = 0; t < ms; t += 16) s = stepFish(s, fishTarget(home, 0, 1, t, C), threats, 16, C, solid);
  return s;
}

describe('ławice ryb (krok 232)', () => {
  const start: FishState = { ...fishTarget(home, 0, 1, 0, C), vx: 0, vy: 0, heading: 0 };

  it('ucieka przed bohaterem, a potem wraca do ławicy', () => {
    const threat = { x: start.x - 10, y: start.y };
    const fled = swim(start, 300, [threat]);
    expect(Math.hypot(fled.x - threat.x, fled.y - threat.y)).toBeGreaterThan(30);
    const calm = swim(fled, 8000, []);
    const target = fishTarget(home, 0, 1, 7984, C);
    expect(Math.hypot(calm.x - target.x, calm.y - target.y)).toBeLessThan(12);
  });

  it('nie wpływa w mur', () => {
    const wall = (x: number): boolean => x > start.x + 4;
    const s = swim(start, 600, [{ x: start.x - 8, y: start.y }], wall);
    expect(s.x).toBeLessThanOrEqual(start.x + 4);
  });
});
