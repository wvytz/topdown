/**
 * Tryb arcade na telefonie (krok 227): który cel bohater ma na oku i czy atakuje sam. Czysta logika —
 * `src/mobile/TouchInput` podaje cele i wykonuje wynik.
 */
import { TOUCH_ARCADE } from '@/config/touchConfig';
import type { HeroKit } from '@/core/heroTypes';
import type { Vector2 } from '@/core/types';
import type { AimTarget, SightCheck } from '@/systems/touchAim';

export interface ArcadeRanges {
  /** Zasięg, w którym wróg dostaje pierścień i na niego zwraca się bohater. */
  readonly focus: number;
  /** Zasięg automatycznego ataku (broń bohatera). */
  readonly attack: number;
  /** Zasięg rozbijania urn i skrzyń. */
  readonly breakable: number;
  readonly stickiness: number;
  readonly matchRadius: number;
}

export interface ArcadeFocus {
  readonly target: AimTarget;
  /** Atak rusza sam. */
  readonly attack: boolean;
}

/** Zasięg automatycznego ataku: miecz tylko, gdy cios sięgnie (pudło zbija Passę); kule i strzały z dystansu. */
export function arcadeReach(kit: HeroKit['kind'], meleeRange: number): number {
  if (kit === 'melee') return Math.max(0, meleeRange - TOUCH_ARCADE.meleeMargin);
  return kit === 'sorcery' ? TOUCH_ARCADE.sorceryRange : TOUCH_ARCADE.archeryRange;
}

/** Zasięg rozbijania urn: miecz jak w walce, bohaterowie dystansowi z bliska. */
export function arcadeBreakableReach(attackRange: number): number {
  return Math.min(attackRange, TOUCH_ARCADE.breakableRange);
}

interface Candidate {
  readonly target: AimTarget;
  /** Odległość do brzegu celu. */
  readonly edge: number;
}

function visible(origin: Vector2, targets: Iterable<AimTarget>, range: number, canSee: SightCheck): Candidate[] {
  const out: Candidate[] = [];
  for (const target of targets) {
    const edge = Math.hypot(target.x - origin.x, target.y - origin.y) - target.radius;
    if (edge <= range && canSee(target)) out.push({ target, edge });
  }
  return out;
}

const nearest = (candidates: readonly Candidate[]): Candidate | null =>
  candidates.reduce<Candidate | null>((best, c) => (best === null || c.edge < best.edge ? c : best), null);

/** Cel z poprzedniej klatki: najbliższy dawnemu miejscu, jeśli nie odskoczył dalej niż `matchRadius`. */
function sameAs(candidates: readonly Candidate[], previous: Vector2, matchRadius: number): Candidate | null {
  let best: Candidate | null = null;
  let bestDistance = matchRadius;
  for (const c of candidates) {
    const distance = Math.hypot(c.target.x - previous.x, c.target.y - previous.y);
    if (distance <= bestDistance) {
      best = c;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Wróg przed urną: bohater trzyma dotychczasowy cel, aż inny będzie wyraźnie bliżej albo tylko ten inny będzie
 * w zasięgu ataku. Gdy żaden wróg nie jest w zasięgu, rozbija urnę obok; inaczej patrzy na wroga bez ataku.
 */
export function arcadeFocus(
  origin: Vector2,
  enemies: Iterable<AimTarget>,
  breakables: Iterable<AimTarget>,
  previous: Vector2 | null,
  ranges: ArcadeRanges,
  canSee: SightCheck,
): ArcadeFocus | null {
  const candidates = visible(origin, enemies, ranges.focus, canSee);
  const closest = nearest(candidates);
  const current = previous ? sameAs(candidates, previous, ranges.matchRadius) : null;
  const keep =
    current !== null &&
    closest !== null &&
    closest.edge + ranges.stickiness >= current.edge &&
    !(current.edge > ranges.attack && closest.edge <= ranges.attack);
  const chosen = keep ? current : closest;
  if (chosen && chosen.edge <= ranges.attack) return { target: chosen.target, attack: true };
  const smash = nearest(visible(origin, breakables, ranges.breakable, canSee));
  if (smash) return { target: smash.target, attack: true };
  return chosen ? { target: chosen.target, attack: false } : null;
}
