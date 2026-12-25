import type { Vector2 } from '@/core/types';
import { angleDelta } from '@/systems/Shield';

/**
 * Para tarcz (krok 249, `#coop`): elita co-opu ma dwie tarcze. Trafienie jednego bohatera „trzyma” tarczę od jego
 * strony; dopiero cios drugiego z przeciwnej strony rozbija obie na chwilę. Czysta logika.
 */
export interface TwinShieldConfig {
  /** Jak długo trafienie pierwszego bohatera trzyma tarczę. */
  readonly holdMs: number;
  /** Ile trwa okno bez tarcz po rozbiciu. */
  readonly openMs: number;
  /** Najmniejszy kąt (stopnie, widziany od elity) między stronami obu trafień. */
  readonly minAngleDeg: number;
  /** Ułamek obrażeń, który przechodzi przez tarcze. */
  readonly blockedMultiplier: number;
  /** Ogłuszenie elity w chwili rozbicia tarcz. */
  readonly stunMs: number;
  /** HP tej elity zamiast ogólnego `hpMultiplier` elit. */
  readonly hpMultiplier: number;
}

export enum TwinStrike {
  /** Tarcze trzymają — przechodzi tylko ułamek obrażeń. */
  Blocked = 'blocked',
  /** Ten cios rozbił obie tarcze (pełne obrażenia). */
  Broke = 'broke',
  /** Tarcze są rozbite — pełne obrażenia. */
  Open = 'open',
}

/** Kto trzyma tarczę: miejsce gracza i strona (kąt od elity, radiany). */
export interface TwinHold {
  readonly seat: number;
  readonly angle: number;
  readonly until: number;
}

export class TwinShield {
  private holds: (TwinHold | null)[] = [null, null];
  private openUntil = -Infinity;

  constructor(private readonly config: TwinShieldConfig) {}

  isOpen(now: number): boolean {
    return now < this.openUntil;
  }

  /** Cios z punktu `from` w elitę stojącą w `center`; `seat` — który bohater (brak: zagrożenia, przedmioty). */
  strike(center: Vector2, from: Vector2, seat: number | undefined, now: number): TwinStrike {
    if (this.isOpen(now)) return TwinStrike.Open;
    if (seat !== 0 && seat !== 1) return TwinStrike.Blocked;
    const angle = Math.atan2(from.y - center.y, from.x - center.x);
    const other = this.holds[1 - seat];
    if (other && now < other.until && Math.abs(angleDelta(other.angle, angle)) >= (this.config.minAngleDeg * Math.PI) / 180) {
      this.openUntil = now + this.config.openMs;
      this.holds = [null, null];
      return TwinStrike.Broke;
    }
    this.holds[seat] = { seat, angle, until: now + this.config.holdMs };
    return TwinStrike.Blocked;
  }

  /** Najświeższe trzymanie tarczy (do rysunku i bota) albo null. */
  held(now: number): TwinHold | null {
    let best: TwinHold | null = null;
    for (const hold of this.holds) if (hold && now < hold.until && (!best || hold.until > best.until)) best = hold;
    return best;
  }
}
