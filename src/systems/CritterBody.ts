import type { DamageResult } from '@/core/combatTypes';
import type { Vector2 } from '@/core/types';
import type { MeleeTarget } from '@/systems/MeleeResolver';

/** Ozdobne żyjątko jako cel ataków (krok 235): jeden cios i po nim. */
export class CritterBody implements MeleeTarget {
  private dead = false;

  constructor(
    readonly radius: number,
    private readonly at: () => Vector2,
    private readonly onDeath: () => void,
  ) {}

  get x(): number {
    return this.at().x;
  }

  get y(): number {
    return this.at().y;
  }

  takeHit(): DamageResult {
    if (this.dead) return { dealt: 0, died: false };
    this.dead = true;
    this.onDeath();
    return { dealt: 1, died: true };
  }
}
