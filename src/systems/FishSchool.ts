import type { BIOME_CRITTERS } from '@/config/biomePropsConfig';
import type { Vector2 } from '@/core/types';

/**
 * Ławice ryb w zatopionych toaletach (krok 232) — czysty ruch: ryba płynie za swoim miejscem w ławicy (ławica krąży
 * wokół domu), a gdy ktoś podpłynie, odskakuje i po chwili wraca. Tylko wygląd.
 */

export type FishConfig = (typeof BIOME_CRITTERS)['fish'];

export interface FishState {
  readonly x: number;
  readonly y: number;
  /** Prędkość ucieczki (px/s), gaśnie po spłoszeniu. */
  readonly vx: number;
  readonly vy: number;
  /** Zwrot głowy: kąt w radianach. */
  readonly heading: number;
}

/** Gdzie w chwili `now` powinna być ryba numer `i` z ławicy o domu `home`. */
export function fishTarget(home: Vector2, i: number, seed: number, now: number, config: FishConfig): Vector2 {
  const t = (now / 1000) * config.orbitSpeed + seed;
  const offset = i * 2.39996 + seed; // kąt złoty — ryby nie siedzą jedna na drugiej
  const spread = config.spreadPx * Math.sqrt((i + 1) / 8);
  return {
    x: home.x + Math.cos(t) * config.orbitPx + Math.cos(offset) * spread + Math.sin(t * 2.3 + i) * 3,
    y: home.y + Math.sin(t) * config.orbitPx * 0.55 + Math.sin(offset) * spread * 0.7 + Math.cos(t * 1.9 + i) * 3,
  };
}

export function stepFish(state: FishState, target: Vector2, threats: readonly Vector2[], dtMs: number, config: FishConfig, solid: (x: number, y: number) => boolean): FishState {
  const dt = Math.min(0.05, dtMs / 1000);
  let { vx, vy } = state;
  const decay = Math.exp(-config.calm * dt);
  vx *= decay;
  vy *= decay;
  for (const threat of threats) {
    const dx = state.x - threat.x;
    const dy = state.y - threat.y;
    const d = Math.hypot(dx, dy);
    if (d >= config.fleeRadius) continue;
    const push = config.fleePx * (1 - d / config.fleeRadius);
    vx += (d > 0 ? dx / d : 1) * push * dt * 8;
    vy += (d > 0 ? dy / d : 0) * push * dt * 8;
  }
  const speed = Math.hypot(vx, vy);
  if (speed > config.fleePx) {
    vx = (vx / speed) * config.fleePx;
    vy = (vy / speed) * config.fleePx;
  }
  // Powrót na miejsce w ławicy (nie szybciej niż rejsowa prędkość), słabszy, gdy jeszcze ucieka.
  const tx = target.x - state.x;
  const ty = target.y - state.y;
  const dist = Math.hypot(tx, ty);
  const cruise = Math.min(dist, config.cruisePx * dt * (speed > 40 ? 0.3 : 1));
  const homeX = dist > 0 ? (tx / dist) * cruise : 0;
  const homeY = dist > 0 ? (ty / dist) * cruise : 0;
  let x = state.x + vx * dt + homeX;
  let y = state.y + vy * dt + homeY;
  if (solid(x, state.y)) {
    x = state.x;
    vx = -vx * 0.5;
  }
  if (solid(x, y)) {
    y = state.y;
    vy = -vy * 0.5;
  }
  const mx = x - state.x;
  const my = y - state.y;
  const heading = Math.hypot(mx, my) > 0.02 ? Math.atan2(my, mx) : state.heading;
  return { x, y, vx, vy, heading };
}
