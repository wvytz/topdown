import { describe, expect, it } from 'vitest';
import { COOP_CONFIG } from '@/config/coopConfig';
import type { HitCredit, HitReport } from '@/core/combatTypes';
import { ENEMY_STATUS_RESISTANCE } from '@/config/combatConfig';
import { comboDamage, withCoopMark } from '@/systems/CoopCombo';
import { resolveMeleeSwing } from '@/systems/MeleeResolver';
import { StatusEffects } from '@/systems/StatusEffects';
import { BARBARIAN_COMBAT } from '@/config/heroConfig';

const credit = (seat: number): HitCredit => ({ seat, record: (_report: HitReport) => {} });
const burn = { burn: { tickDamage: 3, tickMs: 500, durationMs: 1500 } };
const slow = { slow: { pct: 0.3, durationMs: 1000 } };

describe('łączone ataki (krok 248)', () => {
  it('partner odpala combo na spowolnionym albo płonącym celu, autor statusu nie', () => {
    for (const status of [slow, burn]) {
      const target = new StatusEffects(ENEMY_STATUS_RESISTANCE);
      target.apply(status, 0, credit(0));
      expect(target.takeCombo(0, 100, 1000)).toBe(false);
      expect(target.takeCombo(1, 100, 1000)).toBe(true);
    }
  });

  it('combo działa najwyżej raz na odstęp i gaśnie razem ze statusem', () => {
    const target = new StatusEffects(ENEMY_STATUS_RESISTANCE);
    target.apply(burn, 0, credit(0));
    expect(target.takeCombo(1, 100, 1000)).toBe(true);
    expect(target.takeCombo(1, 600, 1000)).toBe(false);
    expect(target.takeCombo(1, 1200, 1000)).toBe(true);
    expect(target.takeCombo(1, 3000, 1000)).toBe(false);
  });

  it('gdy obaj naznaczyli cel, obaj mogą odpalić', () => {
    const target = new StatusEffects(ENEMY_STATUS_RESISTANCE);
    target.apply(burn, 0, credit(0));
    target.apply(slow, 0, credit(1));
    expect(target.takeCombo(0, 100, 100)).toBe(true);
    expect(target.takeCombo(1, 300, 100)).toBe(true);
  });

  it('bez autora (gra solo, otoczenie) i bez spowolnienia nie ma combo', () => {
    const target = new StatusEffects(ENEMY_STATUS_RESISTANCE);
    target.apply(slow, 0);
    target.apply({ stun: { durationMs: 500 } }, 0, credit(0));
    expect(target.takeCombo(1, 100, 1000)).toBe(false);
  });

  it('obrażenia: mnożnik z configu, boss słabiej i rzadziej niż zwykły wróg', () => {
    const c = COOP_CONFIG.combo;
    expect(comboDamage(20, c.multiplier)).toBe(40);
    expect(comboDamage(20, c.bossMultiplier)).toBe(32);
    expect(c.bossCooldownMs).toBeGreaterThan(c.cooldownMs);
  });

  it('znak drugiego ataku nie nadpisuje mocniejszego spowolnienia z przedmiotu', () => {
    const own = { slow: { pct: 0.5, durationMs: 1500 } };
    expect(withCoopMark(own, COOP_CONFIG.combo.mark)).toEqual(own);
    expect(withCoopMark({}, COOP_CONFIG.combo.mark)).toEqual(COOP_CONFIG.combo.mark);
    expect(withCoopMark(burn, COOP_CONFIG.combo.mark)).toEqual({ ...COOP_CONFIG.combo.mark, ...burn });
    expect(withCoopMark(burn, undefined)).toBe(burn);
  });

  it('cios niesie autora do celu', () => {
    const seats: (number | undefined)[] = [];
    const target = { x: 10, y: 0, radius: 8, takeHit: (hit: { credit?: HitCredit }) => (seats.push(hit.credit?.seat), { dealt: 1, died: false }) };
    resolveMeleeSwing({ origin: { x: 0, y: 0 }, angle: 0, combat: BARBARIAN_COMBAT, now: 0, credit: credit(1) }, [target]);
    expect(seats).toEqual([1]);
  });
});
