import { describe, expect, it } from 'vitest';
import { FramePacer } from '@/systems/FramePacer';

/** Sekunda odświeżania co `refresh` ms; zwraca czasy przekazane grze po rozpoznaniu ekranu. */
function run(refresh: number, seconds = 2): number[] {
  const pacer = new FramePacer();
  const passed: number[] = [];
  for (let time = 0, i = 0; time < seconds * 1000; i++) {
    time = i * refresh;
    const delta = pacer.tick(time, refresh);
    if (delta !== null && time >= 1000) passed.push(delta);
  }
  return passed;
}

describe('FramePacer — równe 60 klatek na szybkim ekranie telefonu', () => {
  it('120 Hz: co drugie odświeżenie, czas pomijanego przechodzi na następne', () => {
    const passed = run(1000 / 120);
    expect(passed.length).toBeGreaterThanOrEqual(59);
    expect(passed.length).toBeLessThanOrEqual(61);
    for (const delta of passed) expect(delta).toBeCloseTo(1000 / 60, 5);
  });

  it('144 Hz: co drugie odświeżenie (72 klatki)', () => {
    expect(run(1000 / 144).length).toBeGreaterThanOrEqual(71);
    expect(run(1000 / 144).length).toBeLessThanOrEqual(73);
  });

  it('60 Hz i 90 Hz: każda klatka, bez zmian', () => {
    expect(run(1000 / 60).length).toBeGreaterThanOrEqual(59);
    expect(run(1000 / 90).length).toBeGreaterThanOrEqual(89);
  });

  it('spóźnione klatki na 120 Hz nie wyłączają ograniczenia i nie gubią czasu', () => {
    const pacer = new FramePacer();
    let time = 0;
    let fed = 0;
    let passed = 0;
    for (let i = 0; i < 600; i++) {
      const gap = i % 5 === 0 ? 25 : 1000 / 120;
      time += gap;
      fed += gap;
      passed += pacer.tick(time, gap) ?? 0;
    }
    expect(pacer.refreshMs()).toBeCloseTo(1000 / 120, 5);
    expect(fed - passed).toBeLessThan(1000 / 60);
  });
});
