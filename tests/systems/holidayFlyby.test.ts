import { describe, expect, it } from 'vitest';
import { HOLIDAY_FLYBY, HOLIDAY_SEASON, HOLIDAY_SPRITES, HOLIDAY_COLORS } from '@/config/holidayConfig';
import { flybyAt, flybyPoint, isInSeason } from '@/systems/holidayFlyby';

describe('świąteczny przelot (krok 236)', () => {
  it('okres trwa od 1 grudnia do 6 stycznia, przez Nowy Rok', () => {
    expect(isInSeason({ month: 12, day: 24 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 12, day: 1 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 1, day: 6 }, HOLIDAY_SEASON)).toBe(true);
    expect(isInSeason({ month: 1, day: 7 }, HOLIDAY_SEASON)).toBe(false);
    expect(isInSeason({ month: 11, day: 30 }, HOLIDAY_SEASON)).toBe(false);
  });

  it('Mikołaj i gwiazda lecą na zmianę, z przerwami, w pętli', () => {
    const [santa, star] = HOLIDAY_FLYBY.passes as [(typeof HOLIDAY_FLYBY.passes)[number], (typeof HOLIDAY_FLYBY.passes)[number]];
    const start = HOLIDAY_FLYBY.firstDelayMs;
    const starAt = start + santa.durationMs + santa.pauseMs;
    const cycle = santa.durationMs + santa.pauseMs + star.durationMs + star.pauseMs;
    expect(flybyAt(0, HOLIDAY_FLYBY)).toBeNull();
    expect(flybyAt(start, HOLIDAY_FLYBY)?.pass.kind).toBe('santa');
    expect(flybyAt(start + santa.durationMs + 1, HOLIDAY_FLYBY)).toBeNull();
    expect(flybyAt(starAt, HOLIDAY_FLYBY)?.pass.kind).toBe('star');
    expect(flybyAt(starAt + star.durationMs + 1, HOLIDAY_FLYBY)).toBeNull();
    expect(flybyAt(start + cycle + 5, HOLIDAY_FLYBY)).toEqual({ pass: santa, atMs: 5 });
  });

  it('przelot zaczyna się i kończy poza ekranem', () => {
    for (const pass of HOLIDAY_FLYBY.passes) {
      for (const x of [flybyPoint(pass, 0).x, flybyPoint(pass, pass.durationMs).x]) {
        expect(x < -80 || x > 960).toBe(true);
      }
    }
  });

  it('siatki zaprzęgu mają równe wiersze i znane kolory', () => {
    for (const rows of [HOLIDAY_SPRITES.sleigh, ...HOLIDAY_SPRITES.reindeer]) {
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
      for (const char of rows.join('')) expect(char === '.' || char in HOLIDAY_COLORS).toBe(true);
    }
  });
});
