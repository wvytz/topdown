import type Phaser from 'phaser';
import type { AmbientProfile } from '@/config/lightingConfig';
import type { PointLight } from '@/effects/LightingOverlay';
import { partyVisibility } from '@/systems/lighting';

/** Klucz danych sprite'a z jego widocznością w świetle — cień postaci (GroundShadow) bierze z niego alfę. */
export const LIGHT_VISIBILITY_KEY = 'lightVisibility';
/** Własna przezroczystość postaci (galareta z bohaterem w środku, krok 246) — mnożona przez widoczność w świetle. */
export const ALPHA_SCALE_KEY = 'alphaScale';

export interface EnemyVisibilityDeps {
  readonly profile: AmbientProfile;
  readonly revealStrength: number;
  /** Światła odsłaniające wrogów poza bohaterem (latarnie w mgle); w „Mroku” pusto. */
  readonly lights: () => readonly PointLight[];
  /** Bohaterowie z własnym światłem (co-op, etap C2: żywi; solo — gracz). */
  readonly players: () => readonly { readonly x: number; readonly y: number }[];
  /** Wrogowie do ukrywania w tej klatce. */
  readonly actors: () => Iterable<Phaser.GameObjects.Sprite>;
}

/**
 * Ograniczony widok („Mrok”, mgła Grzybni; krok 30): wrogowie pokazują się dopiero w świetle. Co klatkę
 * alfa każdego wroga = jego widoczność z czystej krzywej (`actorVisibility`). Pociski, czerwone strefy
 * ataków i boss zostają widoczne (decyzja właściciela).
 */
export class EnemyVisibility {
  constructor(private readonly deps: EnemyVisibilityDeps) {}

  update(): void {
    const { profile, revealStrength } = this.deps;
    const lights = this.deps.lights();
    const players = this.deps.players();
    for (const actor of this.deps.actors()) {
      const visibility = partyVisibility(actor, players, profile, lights, revealStrength);
      const scale = (actor.getData(ALPHA_SCALE_KEY) as number | undefined) ?? 1;
      actor.setAlpha(visibility * scale).setData(LIGHT_VISIBILITY_KEY, visibility);
    }
  }
}
