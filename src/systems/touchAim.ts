/**
 * Celowanie na dotyku (krok 96; z gałęzi testowej, kroki „49–49d”): gałki, wspomaganie i automatyczne celowanie.
 * Czysta matematyka — warstwa dotyku w `src/mobile/` tylko podaje dane i wykonuje wynik.
 */
import type { AimAssistConfig } from '@/config/touchConfig';
import type { MovementIntent, Vector2 } from '@/core/types';
import { normalize, wrapAngle } from '@/systems/CombatMath';

/** Wychylenie gałki: kierunek (wektor jednostkowy albo zero) i siła 0–1 po odjęciu martwej strefy. */
export interface StickState {
  readonly direction: Vector2;
  readonly strength: number;
}

const IDLE_STICK: StickState = { direction: { x: 0, y: 0 }, strength: 0 };

/**
 * Gałka: przesunięcie kciuka od środka (dx, dy) przy promieniu `radius`.
 * W martwej strefie (ułamek promienia) — zero; dalej siła rośnie liniowo do 1 na brzegu.
 */
export function stickState(dx: number, dy: number, radius: number, deadzone: number): StickState {
  const length = Math.hypot(dx, dy);
  if (radius <= 0 || length <= radius * deadzone) return IDLE_STICK;
  const strength = Math.min(1, (length / radius - deadzone) / (1 - deadzone));
  return { direction: { x: dx / length, y: dy / length }, strength };
}

/** Gałka ruchu → intencja ruchu (MovementSystem i tak normalizuje kierunek). */
export function stickToMovement(stick: StickState): MovementIntent {
  return stick.strength > 0 ? stick.direction : { x: 0, y: 0 };
}

/** Cel wspomagania: środek i promień (duży boss łapie się szybciej niż mały pająk). */
export interface AimTarget {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/**
 * Wspomaganie celowania: jeśli w stożku wokół `direction` (z zapasem na promień celu) jest cel w zasięgu,
 * kierunek dociąga do środka tego, który leży najbliżej osi celowania. Bez celu kierunek się nie zmienia —
 * gracz zawsze sam wybiera stronę, wspomaganie tylko poprawia niedokładność kciuka.
 */
export function assistAimDirection(
  origin: Vector2,
  direction: Vector2,
  targets: Iterable<AimTarget>,
  config: AimAssistConfig,
): Vector2 {
  if (config.coneHalfDeg <= 0 || config.range <= 0 || (direction.x === 0 && direction.y === 0)) return direction;
  const aimAngle = Math.atan2(direction.y, direction.x);
  const cone = (config.coneHalfDeg * Math.PI) / 180;
  let best: Vector2 | null = null;
  let bestOffset = Infinity;
  for (const target of targets) {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0 || dist > config.range) continue;
    const offset = Math.abs(wrapAngle(Math.atan2(dy, dx) - aimAngle));
    // Połowa kąta, pod jakim widać cel z miejsca gracza.
    const halfSize = Math.asin(Math.min(1, target.radius / dist));
    if (offset - halfSize > cone || offset >= bestOffset) continue;
    best = { x: dx / dist, y: dy / dist };
    bestOffset = offset;
  }
  return best ?? direction;
}

/**
 * Kierunek celowania z gałek. Pierwszeństwo ma gałka strzału (przycisk STRZAŁ/PROMIEŃ/SALWA przeciągnięty
 * w stronę celu — obrót o 180° i salwa jednym kciukiem), potem gałka ataku, a bez nich — kierunek ruchu
 * albo poprzedni kierunek.
 */
export function touchAimDirection(shot: Vector2 | null, attack: Vector2 | null, move: MovementIntent, previous: Vector2): Vector2 {
  if (shot) return shot;
  if (attack) return attack;
  return move.x === 0 && move.y === 0 ? previous : normalize(move);
}

/** Czy z miejsca bohatera widać punkt (krok 227: bez celowania przez ściany). */
export type SightCheck = (point: Vector2) => boolean;

const ALWAYS_CLEAR: SightCheck = () => true;

/**
 * Automatyczne celowanie po stuknięciu (jak w Brawl Stars): kierunek do najbliższego widocznego celu w zasięgu;
 * null, gdy nikogo nie ma — wtedy atak leci w bieżącym kierunku.
 */
export function autoAimDirection(origin: Vector2, targets: Iterable<AimTarget>, range: number, canSee: SightCheck = ALWAYS_CLEAR): Vector2 | null {
  if (range <= 0) return null;
  let best: Vector2 | null = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dist = Math.hypot(dx, dy);
    // Liczy się brzeg celu: duży boss obok jest „bliżej” niż mały pająk tuż za nim.
    const edge = dist - target.radius;
    if (dist === 0 || edge > range || edge >= bestDistance || !canSee(target)) continue;
    best = { x: dx / dist, y: dy / dist };
    bestDistance = edge;
  }
  return best;
}

/**
 * Przeciągnięcie przycisku ataku (krok 227): kierunek od miejsca dotknięcia, dopiero gdy kciuk odjedzie dalej
 * niż `threshold`. Bliżej to drgnięcie — null (celowanie samo, a puszczenie liczy się jako stuknięcie).
 */
export function dragDirection(dx: number, dy: number, threshold: number): Vector2 | null {
  const length = Math.hypot(dx, dy);
  return length > threshold ? { x: dx / length, y: dy / length } : null;
}

/** Odchylenia od „prosto od wroga” (rad), sprawdzane po kolei, gdy tam jest ściana. */
const ESCAPE_TURNS = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2] as const;

/**
 * Kierunek zrywu bez wychylonej gałki ruchu (krok 227): od najbliższego widocznego wroga w zasięgu, w razie ściany
 * skosem albo w bok. null — nikogo w pobliżu (zryw leci jak dawniej, w stronę celowania).
 */
export function escapeDirection(
  origin: Vector2,
  targets: Iterable<AimTarget>,
  range: number,
  probe: number,
  canSee: SightCheck = ALWAYS_CLEAR,
): Vector2 | null {
  const toward = autoAimDirection(origin, targets, range, canSee);
  if (!toward) return null;
  const away = Math.atan2(-toward.y, -toward.x);
  for (const turn of ESCAPE_TURNS) {
    const direction = { x: Math.cos(away + turn), y: Math.sin(away + turn) };
    if (canSee({ x: origin.x + direction.x * probe, y: origin.y + direction.y * probe })) return direction;
  }
  return { x: Math.cos(away), y: Math.sin(away) };
}
