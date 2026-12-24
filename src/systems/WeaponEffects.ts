import type { EvolvedEffects, StatusApplication, WeaponEffects } from '@/core/combatTypes';
import type { ItemEffectsConfig } from '@/core/lootTypes';
import { ItemId } from '@/core/lootTypes';
import { atLevel, itemLevel } from '@/systems/ItemLevels';
import { NO_RELIC_EFFECTS, computeRelicEffects, withRelicStatus } from '@/systems/Relics';

/** Krok 150: brak przemian i łańcucha pioruna. */
export const NO_EVOLVED_EFFECTS: EvolvedEffects = {
  chain: null,
  sparker: null,
  bladeWave: null,
  attackRamp: null,
  dashCharges: 1,
  dashGuardAfterMs: 0,
  ricochet: 0,
  ricochetExtraLifetimeMs: 0,
  twinShot: false,
  twinSpreadDeg: 0,
  bloodShieldMax: 0,
  stormTrail: null,
  stomp: null,
};

export const NO_WEAPON_EFFECTS: WeaponEffects = {
  shotPierce: 0,
  shotStatus: {},
  meleeStatus: {},
  meleeHeal: 0,
  meleeHealCooldownMs: 0,
  meleeHealMaxPerSec: 0,
  dashDamage: 0,
  evolved: NO_EVOLVED_EFFECTS,
  relics: NO_RELIC_EFFECTS,
};

/**
 * Zlicza poziomy przedmiotów z efektem i zamienia je na efekty broni (krok 235: tablice według poziomu).
 * `baseMaxHp` — bazowe HP bohatera (bez Serc): od niego liczymy sufit leczenia kła (krok 117).
 */
export function computeWeaponEffects(itemIds: readonly ItemId[], config: ItemEffectsConfig, baseMaxHp = 100): WeaponEffects {
  const count = (id: ItemId): number => itemLevel(itemIds, id);

  const electric = count(ItemId.ElectricArrow);
  const frost = count(ItemId.FrostShard);
  const fire = count(ItemId.FireFist);
  const evo = config.evolution;
  const evolved = (stacks: number): boolean => stacks >= evo.copies;
  /** Poziom od przemiany dla tablic po przemianie (+3 → 1). */
  const past = (level: number): number => level - evo.copies + 1;

  const shotStatus: StatusApplication = {
    ...(electric > 0 && { stun: { durationMs: atLevel(config.electricArrow.stunMs, electric) } }),
    ...(frost > 0 && {
      slow: {
        pct: atLevel(config.frostShard.slowPct, frost),
        durationMs: config.frostShard.durationMs,
        // Krok 150, Zamrożenie (+3): trafienie spowolnionego zamraża, zamrożony pęka przy śmierci.
        ...(evolved(frost) && { freeze: { durationMs: evo.frost.freezeMs, shatterRadius: evo.frost.shatterRadius, shatterSlow: evo.frost.shatterSlow } }),
      },
    }),
  };

  const meleeStatus: StatusApplication = {
    ...(fire > 0 && {
      burn: {
        tickDamage: atLevel(config.fireFist.tickDamage, fire),
        tickMs: config.fireFist.tickMs,
        durationMs: config.fireFist.durationMs,
        // Krok 150, Pożoga (×3): płonący wróg wybucha przy śmierci.
        ...(evolved(fire) && { pyre: { radius: evo.pyre.radius, damage: atLevel(evo.pyre.damage, past(fire)) } }),
      },
    }),
  };

  const fangs = count(ItemId.VampireFang);
  const shuriken = count(ItemId.Shuriken);
  const storm = count(ItemId.StormDash);
  const dashDamage = atLevel(config.stormDash.damage, storm);
  const boots = count(ItemId.Boots);
  const hourglass = count(ItemId.Hourglass);

  const evolvedEffects: EvolvedEffects = {
    chain:
      electric > 0
        ? {
            targets: Math.min(evo.chain.maxTargets, electric * evo.chain.targetsPerCopy),
            range: evo.chain.range,
            damageFraction: evo.chain.damageFraction,
          }
        : null,
    sparker: evolved(electric)
      ? {
          intervalMs: atLevel(evo.sparker.intervalMs, past(electric)),
          range: evo.sparker.range,
          damage: evo.sparker.damage,
          chains: evo.sparker.chains,
          chainRange: evo.sparker.chainRange,
        }
      : null,
    bladeWave: evolved(count(ItemId.Blade)) ? { ...evo.bladeWave } : null,
    attackRamp: evolved(count(ItemId.Gloves))
      ? { ...evo.attackRamp, stepEveryMs: atLevel(evo.attackRamp.stepEveryMs, past(count(ItemId.Gloves))) }
      : null,
    dashCharges: (evolved(hourglass) ? evo.hourglass.dashCharges : 1) + (count(ItemId.WetMop) > 0 ? config.relics.wetMop.extraDashCharges : 0),
    dashGuardAfterMs: evolved(hourglass) ? atLevel(evo.hourglass.guardAfterMs, past(hourglass)) : 0,
    ricochet: evolved(shuriken) ? evo.ricochet.bounces : 0,
    ricochetExtraLifetimeMs: evolved(shuriken) ? evo.ricochet.extraLifetimeMs : 0,
    twinShot: evolved(count(ItemId.Quiver)),
    twinSpreadDeg: evolved(count(ItemId.Quiver)) ? evo.quiver.twinSpreadDeg : 0,
    bloodShieldMax: evolved(fangs) ? Math.round(atLevel(evo.bloodShield.maxBaseHpPct, past(fangs)) * baseMaxHp) : 0,
    stomp: evolved(boots) ? { damage: atLevel(evo.stomp.damage, past(boots)), knockback: evo.stomp.knockback, radiusBonus: evo.stomp.radiusBonus } : null,
    stormTrail: evolved(storm)
      ? {
          durationMs: evo.stormTrail.durationMs,
          tickMs: evo.stormTrail.tickMs,
          radius: evo.stormTrail.radius,
          damage: Math.max(1, Math.round(dashDamage * evo.stormTrail.damageFraction)),
          spacing: evo.stormTrail.spacing,
        }
      : null,
  };

  return {
    shotPierce: atLevel(config.shuriken.pierce, shuriken),
    // Krok 170: Pajęczy jedwab i Topór Kata działają na każde trafienie bohatera.
    shotStatus: withRelicStatus(shotStatus, itemIds, config.relics),
    meleeStatus: withRelicStatus(meleeStatus, itemIds, config.relics),
    meleeHeal: atLevel(config.vampireFang.heal, fangs),
    meleeHealCooldownMs: fangs > 0 ? config.vampireFang.cooldownMs : 0,
    meleeHealMaxPerSec: fangs > 0 ? config.vampireFang.maxHpPctPerSec * baseMaxHp : 0,
    dashDamage,
    evolved: evolvedEffects,
    relics: computeRelicEffects(itemIds, config.relics),
  };
}
