import Phaser from 'phaser';
import { HeroCombat } from '@/combat/HeroCombat';
import type { HeroStrikeTargets } from '@/combat/HeroCombat';
import { PlayerShotManager } from '@/combat/PlayerShotManager';
import type { DungeonFloor } from '@/core/dungeonTypes';
import type { HeroId } from '@/core/heroTypes';
import type { ItemId } from '@/core/lootTypes';
import { CombatEffects } from '@/effects/CombatEffects';
import { combatFeel } from '@/effects/CombatFeel';
import { dynamicLights } from '@/effects/DynamicLights';
import type { Player, PlayerActions } from '@/entities/Player';
import { resolveDashSweep } from '@/systems/DashStrike';
import { floorEffectsOf } from '@/systems/FloorModifiers';
import { resolveMeleeSwing } from '@/systems/MeleeResolver';
import type { MeleeTarget } from '@/systems/MeleeResolver';
import { resolvePlayerShot, shotTouches } from '@/systems/ShotResolver';
import { resolveBeam, resolveSplash } from '@/systems/Sorcery';
import type { AimTarget } from '@/systems/touchAim';

export interface TrialHero {
  readonly player: Player;
  readonly hero: HeroId;
  readonly items: readonly ItemId[];
}

export interface TrialCombatDeps {
  readonly scene: Phaser.Scene;
  readonly heroes: readonly TrialHero[];
  readonly floorNumber: number;
  readonly floor: DungeonFloor;
  readonly walls: Phaser.Tilemaps.TilemapLayer;
  /** Stwory sceny (skorpiony, strażnicy, meduzy): liczą się do kła i Szali, w nie celują strzały i bot. */
  readonly creatures: () => readonly MeleeTarget[];
  /** Ozdobne żyjątka (skarabeusze, węże, żaby, ryby): da się je zabić, ale nic poza tym nie dają. */
  readonly critters: () => readonly MeleeTarget[];
}

/**
 * Walka w scenach pod piętrem (krok 235, prośba właściciela: „musimy mieć możliwość atakowania tych skorpionów i innych
 * mniejszych stworzeń”). Te same ataki i przedmioty co na piętrze (`HeroCombat`); ultimate zostaje na górze —
 * bohater sceny próby ma własny, pełny pasek, więc byłby darmowy.
 */
export class TrialCombat {
  private readonly shots: PlayerShotManager;
  private readonly fighters: HeroCombat[];

  constructor(private readonly deps: TrialCombatDeps) {
    const { scene } = deps;
    const restoreFeel = combatFeel.suspend();
    const restoreLights = dynamicLights.suspend();
    const effects = new CombatEffects(scene);
    this.shots = new PlayerShotManager(scene, deps.walls);
    // Po zamknięciu sceny (po procedurach z `bind` i `attach`) płótna i światła wracają do piętra.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      restoreFeel();
      restoreLights();
    });
    const strikes = this.strikes();
    this.fighters = deps.heroes.map(
      ({ player, hero, items }) =>
        new HeroCombat({
          scene,
          player,
          hero,
          items: () => items,
          floorEffects: floorEffectsOf(null),
          floorNumber: deps.floorNumber,
          effects,
          playerShots: this.shots,
          walls: deps.walls,
          floor: deps.floor,
          strikes,
          aimTargets: () => this.aimTargets(),
        }),
    );
  }

  /** Jedna klatka bohatera: chód, dash i ataki (bez ultimate i interakcji). */
  tick(index: number, actions: PlayerActions, time: number): void {
    this.fighters[index]?.tick({ ...actions, interact: false, ultimate: false }, time);
  }

  /** Lot pocisków; wołać raz na klatkę po `tick` bohaterów. */
  update(time: number): void {
    this.shots.update(
      time,
      (shot, owner) => {
        // Strzały przelatują przez żyjątka i lecą dalej — ławica nie zasłania skorpiona.
        for (const critter of this.deps.critters()) if (shotTouches(shot, critter)) critter.takeHit({ damage: shot.damage, knockback: { x: 0, y: 0 } }, time, shot.origin);
        const target = resolvePlayerShot(shot, this.deps.creatures())?.target ?? null;
        if (target) this.fighters.find((f) => f.player === owner)?.afterShotHit(shot, target, true, time);
        return target;
      },
      () => this.aimTargets(),
    );
  }

  private aimTargets(): AimTarget[] {
    return this.deps.creatures().map((c) => ({ x: c.x, y: c.y, radius: c.radius }));
  }

  private strikes(): HeroStrikeTargets {
    const { creatures, critters } = this.deps;
    return {
      melee: (swing) => {
        resolveMeleeSwing(swing, critters());
        return resolveMeleeSwing(swing, creatures()).hit.length;
      },
      beam: (beam) => {
        resolveBeam(beam, critters());
        return resolveBeam(beam, creatures()).hit.length;
      },
      splash: (strike) => {
        resolveSplash(strike, critters());
        resolveSplash(strike, creatures());
      },
      clearShots: () => 0,
      dash: (sweep, alreadyHit) => {
        resolveDashSweep(sweep, critters(), alreadyHit);
        resolveDashSweep(sweep, creatures(), alreadyHit);
      },
    };
  }
}
