import type { HolidayPass } from '@/config/holidayConfig';

/** Świąteczny przelot na ekranie głównym (krok 236) — czysta logika czasu i toru; rysuje `effects/HolidayFlyby.ts`. */

export interface MonthDay {
  readonly month: number;
  readonly day: number;
}

export interface Season {
  readonly from: MonthDay;
  readonly to: MonthDay;
}

/** Czy data (bez roku) mieści się w okresie; okres może przechodzić przez Nowy Rok. */
export function isInSeason(date: MonthDay, season: Season): boolean {
  const key = ({ month, day }: MonthDay): number => month * 100 + day;
  const [now, from, to] = [key(date), key(season.from), key(season.to)];
  return from <= to ? now >= from && now <= to : now >= from || now <= to;
}

export interface FlybyState {
  readonly pass: HolidayPass;
  /** Ile ms trwa już ten przelot. */
  readonly atMs: number;
}

/** Który przelot widać po `elapsedMs` od otwarcia menu; null = przerwa. Kolejka przelotów zapętla się. */
export function flybyAt(elapsedMs: number, config: { readonly firstDelayMs: number; readonly passes: readonly HolidayPass[] }): FlybyState | null {
  const cycle = config.passes.reduce((sum, pass) => sum + pass.durationMs + pass.pauseMs, 0);
  if (elapsedMs < config.firstDelayMs || cycle <= 0) return null;
  let t = (elapsedMs - config.firstDelayMs) % cycle;
  for (const pass of config.passes) {
    if (t < pass.durationMs) return { pass, atMs: t };
    t -= pass.durationMs + pass.pauseMs;
    if (t < 0) return null;
  }
  return null;
}

/** Punkt toru po `atMs` od startu przelotu (także przed startem — tak rysuje się ogon). */
export function flybyPoint(pass: HolidayPass, atMs: number): { readonly x: number; readonly y: number } {
  const p = atMs / pass.durationMs;
  return {
    x: pass.fromX + (pass.toX - pass.fromX) * p,
    y: pass.fromY + (pass.toY - pass.fromY) * p + pass.amplitude * Math.sin(p * pass.waves * Math.PI * 2),
  };
}
