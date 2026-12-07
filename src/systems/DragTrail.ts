import type { DragTrailConfig } from '@/config/dragTrailConfig';

export interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  /** Czy punkt otwiera nowy odcinek (po przerwie w emisji) — nie łączymy go z poprzednim. */
  readonly start: boolean;
}

export interface TrailSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly alpha: number;
  readonly width: number;
}

/**
 * Smuga u stóp bohatera (czysta logika, bez Phasera): lista ostatnich punktów stóp.
 * Emituje punkty tylko wtedy, gdy bohater idzie po lepkim terenie; stare punkty blakną i znikają.
 */
export class DragTrail {
  private points: TrailPoint[] = [];
  private breakNext = true;

  constructor(private readonly config: DragTrailConfig) {}

  /**
   * Wołane co klatkę. `emitting` = bohater jest spowolniony przez podłoże i faktycznie się porusza.
   */
  update(emitting: boolean, x: number, y: number, now: number): void {
    this.prune(now);
    if (!emitting) {
      this.breakNext = true;
      return;
    }
    const last = this.points[this.points.length - 1];
    if (last && !this.breakNext && Math.hypot(x - last.x, y - last.y) < this.config.minStepPx) return;
    this.points.push({ x, y, at: now, start: this.breakNext || !last });
    this.breakNext = false;
    if (this.points.length > this.config.maxPoints) this.points.shift();
  }

  /** Odcinki do narysowania: im starszy punkt, tym jaśniej znika i cieniej wygląda. */
  segments(now: number): TrailSegment[] {
    const { lifeMs, maxAlpha, width } = this.config;
    const out: TrailSegment[] = [];
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      if (!a || !b || b.start) continue;
      const fresh = 1 - Math.max(0, Math.min(1, (now - b.at) / lifeMs));
      if (fresh <= 0) continue;
      out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, alpha: maxAlpha * fresh, width: width.tail + (width.head - width.tail) * fresh });
    }
    return out;
  }

  get size(): number {
    return this.points.length;
  }

  clear(): void {
    this.points = [];
    this.breakNext = true;
  }

  private prune(now: number): void {
    const { lifeMs } = this.config;
    for (let first = this.points[0]; first && now - first.at >= lifeMs; first = this.points[0]) this.points.shift();
  }
}

/** Czy bohater ma ciągnąć smugę: spowolniony przez podłoże, nie w dashu i faktycznie się porusza. */
export function dragTrailActive(terrainSlowed: boolean, dashing: boolean, speedPxPerSec: number, minSpeed: number): boolean {
  return terrainSlowed && !dashing && speedPxPerSec >= minSpeed;
}

/** Czy barwić postać na kolor spowolnienia: nie wtedy, gdy spowolnienie pochodzi tylko z podłoża (tam jest smuga). */
export function showSlowTint(terrainSlowUntil: number, otherSlowUntil: number, now: number): boolean {
  return !(now < terrainSlowUntil && now >= otherSlowUntil);
}
