/**
 * Napisy nowego HUD-u (krok U7) bez silnika: cel piętra w wersji pełnej i krótkiej, karta modyfikatora
 * piętra, złoto i widoczność napisów, które gasną po chwili (STYLEGUIDE §13.10: HUD nie zasłania walki).
 */

/** Stan potrzebny do podpowiedzi celu. */
export interface ObjectiveState {
  readonly bossRush: boolean;
  readonly boss: boolean;
  readonly stairsUnlocked: boolean;
  readonly onStairs: boolean;
  readonly enemiesAlive: number;
}

/** Barwa podpowiedzi: zwykła, schody, boss, areny. */
export type ObjectiveTone = 'plain' | 'stairs' | 'boss' | 'arena';

export interface ObjectiveHint {
  /** Zmienia się, gdy zmienia się sam cel (a nie liczba wrogów) — wtedy znów widać pełną podpowiedź. */
  readonly key: string;
  readonly long: string;
  readonly short: string;
  readonly tone: ObjectiveTone;
}

/** Teksty trybu aren (z `BOSS_RUSH_TEXT`). */
export interface ObjectiveTexts {
  readonly fightHint: string;
  readonly arenaHint: string;
}

/**
 * Podpowiedź celu: pełna po zmianie celu, potem krótka. `pressE` — „Naciśnij E” albo „Stuknij E”.
 * Krok U7e (właściciel: „usuń tekst o pokonanych wrogach — co on w ogóle oznacza?”): w zwykłej walce krótka
 * podpowiedź jest pusta — HUD mówi coś dopiero, gdy schody są otwarte albo trzeba wcisnąć E.
 */
export function objectiveHint(state: ObjectiveState, pressE: string, arena: ObjectiveTexts): ObjectiveHint {
  const enemies = `Wrogowie: ${state.enemiesAlive}`;
  if (state.bossRush) {
    return state.boss
      ? { key: 'arena-boss', long: arena.fightHint, short: '', tone: 'arena' }
      : { key: 'arena', long: `${enemies} · ${arena.arenaHint}`, short: '', tone: 'arena' };
  }
  if (state.stairsUnlocked) {
    return state.onStairs
      ? { key: 'on-stairs', long: `${pressE}, aby wspiąć się wyżej`, short: `${pressE}, aby wspiąć się wyżej`, tone: 'stairs' }
      : { key: 'stairs', long: `Schody otwarte — stań na nich i ${pressE.toLowerCase()}, aby wspiąć się wyżej`, short: 'Schody otwarte', tone: 'stairs' };
  }
  if (state.boss) return { key: 'boss', long: 'Pokonaj bossa, aby otworzyć schody · unikaj stref ataku', short: '', tone: 'boss' };
  return { key: 'explore', long: `${enemies} · znajdź komnatę bossa (zakratowane schody)`, short: '', tone: 'plain' };
}

/** Czasy karty modyfikatora piętra: wjazd, postój, zjazd (ms). */
export interface CardTimings {
  readonly inMs: number;
  readonly holdMs: number;
  readonly outMs: number;
}

/**
 * Karta przy wejściu na piętro (krok 251): `alpha` 0..1 i `shift` 1..0 — ułamek drogi, o który karta stoi
 * jeszcze (albo już) wyżej. `null` — karty nie ma.
 */
export function cardPhase(elapsedMs: number, t: CardTimings): { readonly alpha: number; readonly shift: number } | null {
  if (elapsedMs < 0 || elapsedMs >= t.inMs + t.holdMs + t.outMs) return null;
  const rise = t.inMs > 0 ? Math.min(1, elapsedMs / t.inMs) : 1;
  const left = t.outMs > 0 ? Math.min(1, (t.inMs + t.holdMs + t.outMs - elapsedMs) / t.outMs) : 1;
  const alpha = Math.min(rise, left);
  return { alpha, shift: 1 - alpha };
}

/** Krycie napisu widocznego przez `visibleMs`, który potem gaśnie przez `fadeMs`. */
export function fadingAlpha(elapsedMs: number, visibleMs: number, fadeMs: number): number {
  if (elapsedMs < visibleMs) return 1;
  if (fadeMs <= 0) return 0;
  return Math.max(0, 1 - (elapsedMs - visibleMs) / fadeMs);
}

/** Dopisek przy złocie: wynik nie trafia na tablicę albo trafia na tablicę aren. */
export function goldNote(state: { readonly bossRush: boolean; readonly practice: boolean }, arenaSuffix: string): string {
  if (state.bossRush) return arenaSuffix;
  if (state.practice) return 'run testowy — bez wyniku';
  // Zwykły run: samo złoto, bez dopisku (krok U7b, „zbędna informacja”).
  return '';
}
