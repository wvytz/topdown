import { describe, expect, it } from 'vitest';
import { DashTravel } from '@/systems/DashTravel';

/** Symulacja klatek: ciało rusza się o prędkość × długość klatki, jak fizyka zsynchronizowana z klatką (krok 114). */
function simulate(speed: number, durationMs: number, frameMs: number, phaseMs: number, timeoutFactor = 1.6): number {
  const distance = (speed * durationMs) / 1000;
  const travel = new DashTravel();
  const pos = { x: 100, y: 50 };
  travel.begin(pos, { x: 1, y: 0 }, distance);
  const endAt = durationMs * timeoutFactor;
  let t = phaseMs;
  for (let i = 0; i < 400 && t < endAt; i++, t += frameMs) {
    const step = travel.step(pos, speed, frameMs);
    if (step.done) {
      pos.x -= step.pullBackPx;
      break;
    }
    pos.x += (step.speed * frameMs) / 1000;
  }
  return pos.x - 100;
}

describe('DashTravel', () => {
  it('blink Czarodziejki ląduje dokładnie na 77 px niezależnie od FPS i fazy klatki', () => {
    for (const fps of [20, 30, 45, 60, 75, 144, 240]) {
      for (const phase of [0, 3, 7, 11, 16]) {
        expect(simulate(1100, 70, 1000 / fps, phase)).toBeCloseTo(77, 0);
      }
    }
  });

  it('zwykły dash 500 px/s × 140 ms ląduje na 70 px', () => {
    for (const fps of [30, 60, 144]) expect(simulate(500, 140, 1000 / fps, 0)).toBeCloseTo(70, 0);
  });

  it('przelot (skok klatki) jest cofany do celu', () => {
    const travel = new DashTravel();
    travel.begin({ x: 0, y: 0 }, { x: 0, y: 1 }, 77);
    const step = travel.step({ x: 0, y: 95 }, 1100, 16);
    expect(step.done).toBe(true);
    expect(step.pullBackPx).toBeCloseTo(18, 5);
  });

  it('zatrzymany przez ścianę nie dochodzi do celu (kończy go limit czasu w kontrolerze)', () => {
    const travel = new DashTravel();
    travel.begin({ x: 0, y: 0 }, { x: 1, y: 0 }, 77);
    const step = travel.step({ x: 20, y: 0 }, 1100, 16);
    expect(step.done).toBe(false);
    expect(step.speed).toBeGreaterThan(0);
  });

  it('ruch po skosie liczy rzut na kierunek', () => {
    const d = Math.SQRT1_2;
    const travel = new DashTravel();
    travel.begin({ x: 0, y: 0 }, { x: d, y: d }, 70);
    expect(travel.travelled({ x: 35, y: 35 })).toBeCloseTo(49.5, 1);
  });
});
