import { describe, expect, it } from 'vitest';
import { COOP_CONFIG } from '@/config/coopConfig';
import { BossMarks, markSpots } from '@/systems/BossMarks';

const config = COOP_CONFIG.bossMarks;

function raised(): BossMarks {
  const marks = new BossMarks(config);
  marks.raise(0.6);
  return marks;
}

describe('Znaki na dwoje (krok 249)', () => {
  it('stają przy każdym progu raz, a przeskoczony próg przepada', () => {
    const marks = new BossMarks(config);
    expect(marks.shouldRaise(0.9)).toBe(false);
    expect(marks.shouldRaise(0.6)).toBe(true);
    marks.raise(0.6);
    expect(marks.shouldRaise(0.2)).toBe(false);
    marks.clear();
    expect(marks.shouldRaise(0.6)).toBe(false);
    expect(marks.shouldRaise(0.3)).toBe(true);
    const skipped = new BossMarks(config);
    skipped.raise(0.2);
    skipped.clear();
    expect(skipped.shouldRaise(0.1)).toBe(false);
  });

  it('każdy bije tylko swój znak', () => {
    const marks = raised();
    expect(marks.hit(0, 1, 20, 0, false).dealt).toBe(0);
    expect(marks.hit(0, undefined, 20, 0, false).dealt).toBe(0);
    expect(marks.hit(0, 0, 20, 0, false).dealt).toBe(20);
  });

  it('oba rozbite w oknie zdejmują osłonę', () => {
    const marks = raised();
    expect(marks.hit(0, 0, config.hp, 0, false)).toMatchObject({ broke: true, cleared: false });
    expect(marks.update(config.windowMs - 1, false)).toEqual([]);
    expect(marks.hit(1, 1, config.hp, config.windowMs - 1, false).cleared).toBe(true);
    expect(marks.active).toBe(false);
  });

  it('spóźniony partner: pierwszy znak odrasta z pełnym HP', () => {
    const marks = raised();
    marks.hit(0, 0, config.hp, 0, false);
    expect(marks.update(config.windowMs, false)).toEqual([0]);
    expect(marks.state[0]).toMatchObject({ hp: config.hp, brokenAt: null });
  });

  it('gdy partner leży, drugi rozbija oba i nic nie odrasta', () => {
    const marks = raised();
    marks.hit(0, 0, config.hp, 0, true);
    expect(marks.update(60_000, true)).toEqual([]);
    expect(marks.hit(1, 0, config.hp, 60_000, true).cleared).toBe(true);
  });

  it('po powstaniu partnera okno liczy się od nowa', () => {
    const marks = raised();
    marks.hit(0, 0, config.hp, 0, false);
    marks.update(10_000, true);
    expect(marks.update(10_000 + config.windowMs - 1, false)).toEqual([]);
  });

  it('ustawienie: na przemian w poziomie i w pionie, zajęte miejsce zastępuje sąsiednie', () => {
    const center = { x: 320, y: 320 };
    const free = () => true;
    expect(markSpots(center, 0, config.spreadPx, 32, free)).toEqual([
      { x: 320 - config.spreadPx.x, y: 320 },
      { x: 320 + config.spreadPx.x, y: 320 },
    ]);
    expect(markSpots(center, 1, config.spreadPx, 32, free)[0]).toEqual({ x: 320, y: 320 - config.spreadPx.y });
    const [left] = markSpots(center, 0, config.spreadPx, 32, (at) => at.x !== 320 - config.spreadPx.x || at.y !== 320);
    expect(Math.hypot(left.x - (320 - config.spreadPx.x), left.y - 320)).toBe(32);
  });
});
