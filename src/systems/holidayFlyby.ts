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

/** Siatka obrócona o ćwierć w prawo (wiersze równej długości). */
export function rotateGrid(rows: readonly string[]): string[] {
  const width = rows[0]?.length ?? 0;
  return Array.from({ length: width }, (_, x) => rows.map((row) => row[x] ?? '.').reverse().join(''));
}

export interface PresentDrops {
  readonly firstMs: number;
  readonly everyMs: number;
  readonly from: { readonly x: number; readonly y: number };
  readonly minX: number;
  readonly maxX: number;
  readonly vx: number;
  readonly vy: number;
  readonly gravity: number;
  readonly floorY: number;
  readonly tumbleMs: number;
  /** Liczba klatek koziołkowania. */
  readonly turns: number;
  readonly boxes: readonly string[];
}

export interface FallingPresent {
  readonly x: number;
  readonly y: number;
  /** Barwa pudełka (indeks w `boxes`) i klatka koziołkowania. */
  readonly box: number;
  readonly frame: number;
}

/**
 * Prezenty w powietrzu po `atMs` przelotu (krok 238): co `everyMs` jeden wypada z sań i spada po paraboli.
 * Liczone wprost z czasu — bez stanu i losowania.
 */
export function presentsAt(pass: HolidayPass, atMs: number, drops: PresentDrops): readonly FallingPresent[] {
  const falling: FallingPresent[] = [];
  for (let k = 0, droppedAt = drops.firstMs; droppedAt <= atMs; k++, droppedAt += drops.everyMs) {
    const sleigh = flybyPoint(pass, droppedAt);
    const x = sleigh.x + drops.from.x;
    if (x < drops.minX || x > drops.maxX) continue;
    const t = atMs - droppedAt;
    const y = sleigh.y + drops.from.y + drops.vy * t + (drops.gravity * t * t) / 2;
    if (y > drops.floorY) continue;
    falling.push({ x: x + drops.vx * t, y, box: k % drops.boxes.length, frame: (Math.floor(t / drops.tumbleMs) + k) % drops.turns });
  }
  return falling;
}
