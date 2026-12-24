import { describe, expect, it } from 'vitest';
import { HOLIDAY_FLYBY, HOLIDAY_PRESENTS, HOLIDAY_SEASON, HOLIDAY_SPRITES, HOLIDAY_COLORS } from '@/config/holidayConfig';
import { flybyAt, flybyPoint, isInSeason, presentsAt, rotateGrid } from '@/systems/holidayFlyby';

describe('świąteczny przelot (krok 236)', () => {
  it('okres trwa od 1 grudnia do 6 stycznia, przez Nowy Rok', () => {
    expect(isInSeason({ month: 12, day: 24 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 12, day: 1 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 1, day: 6 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 1, day: 7 }, HOLIDAY_SEASON)).toBe(false);
    expect(isInSeason({ month: 11, day: 30 }, HOLIDAY_SEASON)).toBe(false);
  });

  it('Mikołaj, śpiący Mikołaj i gwiazda lecą po kolei, z przerwami, w pętli', () => {
    const [santa, sleeper] = HOLIDAY_FLYBY.passes;
    let start = HOLIDAY_FLYBY.firstDelayMs;
    expect(flybyAt(0, HOLIDAY_FLYBY)).toBeNull();
    for (const pass of HOLIDAY_FLYBY.passes) {
      expect(flybyAt(start, HOLIDAY_FLYBY)).toEqual({ pass, atMs: 0 });
      expect(flybyAt(start + pass.durationMs + 1, HOLIDAY_FLYBY)).toBeNull();
      start += pass.durationMs + pass.pauseMs;
    }
    expect(HOLIDAY_FLYBY.passes.map((pass) => pass.kind)).toEqual(['santa', 'sleeper', 'star']);
    expect(flybyAt(start + 5, HOLIDAY_FLYBY)).toEqual({ pass: santa, atMs: 5 });
    expect(sleeper?.kind).toBe('sleeper');
  });

  it('ze śpiącego Mikołaja wypadają prezenty, spadają i wszystkie dolatują przed końcem przelotu', () => {
    const sleeper = HOLIDAY_FLYBY.passes.find((pass) => pass.kind === 'sleeper')!;
    expect(presentsAt(sleeper, 0, HOLIDAY_PRESENTS)).toEqual([]);
    const early = presentsAt(sleeper, 4000, HOLIDAY_PRESENTS);
    expect(early.length).toBeGreaterThan(0);
    const [first] = early;
    const later = presentsAt(sleeper, 4400, HOLIDAY_PRESENTS).find((present) => present.box === first!.box && present.y > first!.y);
    expect(later).toBeDefined();
    for (let t = 0; t <= sleeper.durationMs; t += 100) expect(presentsAt(sleeper, t, HOLIDAY_PRESENTS).length).toBeLessThanOrEqual(14);
    expect(presentsAt(sleeper, sleeper.durationMs, HOLIDAY_PRESENTS)).toEqual([]);
  });

  it('przelot zaczyna się i kończy poza ekranem', () => {
    for (const pass of HOLIDAY_FLYBY.passes) {
      for (const x of [flybyPoint(pass, 0).x, flybyPoint(pass, pass.durationMs).x]) {
        expect(x < -80 || x > 960).toBe(true);
      }
    }
  });

  it('siatki zaprzęgu mają równe wiersze i znane kolory', () => {
    for (const rows of [HOLIDAY_SPRITES.sleigh, HOLIDAY_SPRITES.sleighAsleep, ...HOLIDAY_SPRITES.reindeer]) {
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
      for (const char of rows.join('')) expect(char === '.' || char in HOLIDAY_COLORS).toBe(true);
    }
  });

  it('prezent koziołkuje: cztery ćwierćobroty wracają do początku', () => {
    let rows: readonly string[] = HOLIDAY_PRESENTS.box;
    expect(rotateGrid(['ab', 'cd'])).toEqual(['ca', 'db']);
    for (let i = 0; i < 4; i++) rows = rotateGrid(rows);
    expect(rows).toEqual([...HOLIDAY_PRESENTS.box]);
  });
});
