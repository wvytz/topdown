import type { Vector2 } from '@/core/types';

/**
 * Bossowie na dwoje (krok 249, `#coop`): przy progach HP boss osłania się, a na arenie stają dwa znaki w barwach
 * graczy. Każdy bije swój; rozbity znak odrasta, jeśli drugi nie padnie w oknie — trzeba je rozbić niemal naraz.
 * Gdy partner leży, znaki przyjmują ciosy od każdego i nie odrastają. Czysta logika.
 */
export interface BossMarksConfig {
  /** Progi HP (ułamek, malejąco), przy których stają znaki — każdy raz na walkę. */
  readonly thresholds: readonly number[];
  readonly hp: number;
  /** Ile czasu na rozbicie drugiego znaku, zanim pierwszy odrośnie. */
  readonly windowMs: number;
  /** Na ile boss staje po rozbiciu obu znaków. */
  readonly staggerMs: number;
  /** Odległość znaków od środka areny (px): w poziomie, a przy co drugim razie — w pionie. */
  readonly spreadPx: Vector2;
}

export interface MarkState {
  /** Miejsce gracza, który bije ten znak (0 albo 1). */
  readonly seat: number;
  readonly hp: number;
  /** Kiedy rozbity; null — stoi. */
  readonly brokenAt: number | null;
}

export interface MarkHit {
  /** Zadane obrażenia (0: zły gracz albo znak już rozbity). */
  readonly dealt: number;
  readonly broke: boolean;
  /** Oba znaki rozbite — osłona pada. */
  readonly cleared: boolean;
}

const MISS: MarkHit = { dealt: 0, broke: false, cleared: false };

export class BossMarks {
  private marks: MarkState[] = [];
  private nextThreshold = 0;
  private raises = 0;

  constructor(private readonly config: BossMarksConfig) {}

  /** Czy znaki stoją (boss osłonięty). */
  get active(): boolean {
    return this.marks.length > 0;
  }

  get state(): readonly MarkState[] {
    return this.marks;
  }

  /** Czy czas postawić znaki przy tym ułamku HP bossa. */
  shouldRaise(hpFraction: number): boolean {
    const threshold = this.config.thresholds[this.nextThreshold];
    return !this.active && threshold !== undefined && hpFraction > 0 && hpFraction <= threshold;
  }

  /** Stawia znaki; zwraca numer kolejny (0, 1, …) do wyboru ustawienia. Przeskoczone progi przepadają. */
  raise(hpFraction: number): number {
    while ((this.config.thresholds[this.nextThreshold] ?? -1) >= hpFraction) this.nextThreshold += 1;
    this.marks = [0, 1].map((seat) => ({ seat, hp: this.config.hp, brokenAt: null }));
    return this.raises++;
  }

  /** Cios w znak `index` od gracza `seat`; `alone` — partner leży. */
  hit(index: number, seat: number | undefined, damage: number, now: number, alone: boolean): MarkHit {
    const mark = this.marks[index];
    if (!mark || mark.brokenAt !== null || damage <= 0) return MISS;
    if (!alone && seat !== mark.seat) return MISS;
    const dealt = Math.min(mark.hp, damage);
    const hp = mark.hp - dealt;
    const broke = hp <= 0;
    this.marks[index] = { ...mark, hp, brokenAt: broke ? now : null };
    const cleared = this.marks.every((m) => m.brokenAt !== null);
    if (cleared) this.marks = [];
    return { dealt, broke, cleared };
  }

  /** Odrastanie rozbitego znaku po oknie; zwraca indeksy, które właśnie wróciły. */
  update(now: number, alone: boolean): number[] {
    const regrown: number[] = [];
    this.marks.forEach((mark, i) => {
      if (mark.brokenAt === null) return;
      // Partner leży: nie odrasta, a okno liczy się od nowa po jego powrocie.
      if (alone) this.marks[i] = { ...mark, brokenAt: now };
      else if (now - mark.brokenAt >= this.config.windowMs) {
        this.marks[i] = { seat: mark.seat, hp: this.config.hp, brokenAt: null };
        regrown.push(i);
      }
    });
    return regrown;
  }

  /** Ile okna zostało rozbitemu znakowi (1 → 0). */
  regrowLeft(index: number, now: number): number {
    const brokenAt = this.marks[index]?.brokenAt;
    return brokenAt == null ? 0 : Math.max(0, 1 - (now - brokenAt) / this.config.windowMs);
  }

  clear(): void {
    this.marks = [];
  }
}

/**
 * Miejsca dwóch znaków: symetrycznie wokół środka areny (co drugi raz w pionie). Zajęte miejsce (mur, gruz)
 * zastępuje najbliższe wolne na siatce `stepPx`.
 */
export function markSpots(center: Vector2, raise: number, spread: Vector2, stepPx: number, isFree: (at: Vector2) => boolean): [Vector2, Vector2] {
  const offset = raise % 2 === 0 ? { x: spread.x, y: 0 } : { x: 0, y: spread.y };
  const spot = (sign: number): Vector2 => {
    const wanted = { x: center.x + sign * offset.x, y: center.y + sign * offset.y };
    for (let ring = 0; ring <= 4; ring++) {
      const candidates: Vector2[] = [];
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) candidates.push({ x: wanted.x + dx * stepPx, y: wanted.y + dy * stepPx });
        }
      }
      candidates.sort((a, b) => Math.hypot(a.x - wanted.x, a.y - wanted.y) - Math.hypot(b.x - wanted.x, b.y - wanted.y));
      const free = candidates.find(isFree);
      if (free) return free;
    }
    return center;
  };
  return [spot(-1), spot(1)];
}
