import { describe, expect, it } from 'vitest';
import { ReviveProgress, downedToast, pressuredRevive, reviveHp } from '@/systems/Revive';

const config = { radiusPx: 30, durationMs: 3000, decaySlowdown: 3, hpFraction: 0.4 };
const downed = { x: 0, y: 0 };
const near = { x: 20, y: 0 };
const far = { x: 100, y: 0 };

describe('wskrzeszanie (co-op, etap C4)', () => {
  it('partner obok wskrzesza po pełnym czasie', () => {
    const revive = new ReviveProgress(config);
    expect(revive.update({ downed, helpers: [near], dtMs: 2000 })).toBe(false);
    expect(revive.progress).toBeCloseTo(2 / 3);
    expect(revive.update({ downed, helpers: [near], dtMs: 1000 })).toBe(true);
    expect(revive.progress).toBe(0);
  });

  it('bez partnera obok nic się nie dzieje', () => {
    const revive = new ReviveProgress(config);
    expect(revive.update({ downed, helpers: [far], dtMs: 10_000 })).toBe(false);
    expect(revive.update({ downed, helpers: [], dtMs: 10_000 })).toBe(false);
    expect(revive.progress).toBe(0);
  });

  it('odejście cofa postęp trzy razy wolniej', () => {
    const revive = new ReviveProgress(config);
    revive.update({ downed, helpers: [near], dtMs: 1500 });
    revive.update({ downed, helpers: [far], dtMs: 1500 });
    expect(revive.progress).toBeCloseTo(1000 / 3000);
    revive.update({ downed, helpers: [far], dtMs: 60_000 });
    expect(revive.progress).toBe(0);
  });

  it('HP po wstaniu to 40% maksimum, co najmniej 1', () => {
    expect(reviveHp(100, config)).toBe(40);
    expect(reviveHp(1, config)).toBe(1);
  });
});

describe('ratunek pod presją (krok 248)', () => {
  const penalty = { extraMs: 1500, maxDurationMs: 7500, hpLoss: 0.1, minHpFraction: 0.15 };

  it('pierwsze powalenie bez kary, kolejne trwają dłużej i dają mniej HP', () => {
    expect(pressuredRevive(config, penalty, 0)).toEqual(config);
    expect(pressuredRevive(config, penalty, 1)).toMatchObject({ durationMs: 4500, hpFraction: 0.3 });
    expect(pressuredRevive(config, penalty, 2)).toMatchObject({ durationMs: 6000, hpFraction: 0.2 });
  });

  it('kara ma sufit', () => {
    expect(pressuredRevive(config, penalty, 9)).toMatchObject({ durationMs: 7500, hpFraction: 0.15 });
  });

  it('napis od drugiego razu mówi, ile to kosztuje', () => {
    expect(downedToast('P2', 0, config)).toBe('P2 powalony — stań przy nim, by go podnieść!');
    expect(downedToast('P2', 1, pressuredRevive(config, penalty, 1))).toBe('P2 powalony 2. raz — podnoszenie 4,5 s, wstanie z 30% HP');
  });
});
