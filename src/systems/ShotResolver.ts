import type { Hit, HitCredit, StatusApplication } from '@/core/combatTypes';
import type { Vector2 } from '@/core/types';
import { distance, knockbackFrom } from '@/systems/CombatMath';
import type { MeleeTarget } from '@/systems/MeleeResolver';

/** Lecący pocisk gracza w danej klatce. */
export interface PlayerShot {
  readonly position: Vector2;
  readonly velocity: Vector2;
  readonly radius: number;
  /** Miejsce wystrzału — trafiony wróg „słyszy” strzelca stamtąd. */
  readonly origin: Vector2;
  readonly damage: number;
  readonly knockback: number;
  readonly now: number;
  /** Statusy z przedmiotów (ogłuszenie, spowolnienie). */
  readonly status?: StatusApplication;
  /** Cele już trafione tym pociskiem (przebicie) — nie trafia ich drugi raz. */
  readonly ignore?: ReadonlySet<object>;
  /** Kula Czarodziejki: trafienie leczy jak cios z Wampirzym kłem (krok 37). */
  readonly vampiric?: boolean;
  /** Kula Czarodziejki to magia — trafia też bezcielesnych (krok 49b). */
  readonly magic?: boolean;
  /** Krok U11a, Szala: numer ataku bohatera (0 albo brak — nie liczy się do Passy). */
  readonly attackId?: number;
  /** Krok 248 (co-op): strzelec. */
  readonly credit?: HitCredit;
}

export interface ShotResult<T> {
  readonly target: T;
  readonly died: boolean;
}

/** Czy pocisk styka się z celem w tej klatce (bez zadawania obrażeń; pomija już trafione). */
export function shotTouches(shot: PlayerShot, target: MeleeTarget): boolean {
  return !shot.ignore?.has(target) && distance(shot.position, target) <= shot.radius + target.radius;
}

/**
 * Pocisk gracza trafia najbliższy cel, z którym się styka (jeden na klatkę), pomijając już trafione.
 * Odrzut działa w kierunku lotu. Zwraca null, gdy nic nie trafił.
 */
export function resolvePlayerShot<T extends MeleeTarget>(shot: PlayerShot, targets: readonly T[]): ShotResult<T> | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    if (shot.ignore?.has(target)) continue;
    const d = distance(shot.position, target);
    if (d <= shot.radius + target.radius && d < bestDistance) {
      best = target;
      bestDistance = d;
    }
  }
  if (!best) return null;

  const behind: Vector2 = { x: shot.position.x - shot.velocity.x, y: shot.position.y - shot.velocity.y };
  const hit: Hit = {
    damage: shot.damage,
    knockback: knockbackFrom(behind, best, shot.knockback),
    ...(shot.status && { status: shot.status }),
    ...(shot.magic && { magic: true }),
    ...(shot.credit && { credit: shot.credit }),
  };
  return { target: best, died: best.takeHit(hit, shot.now, shot.origin).died };
}
