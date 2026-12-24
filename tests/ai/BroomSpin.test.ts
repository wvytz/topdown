import { describe, expect, it } from 'vitest';
import { BossAttackKind } from '@/core/bossTypes';
import { CLEANER_BLONDE, CLEANER_DARK, scaleBossForFloor } from '@/config/bossConfig';
import { ENEMY_SCALING } from '@/config/combatConfig';
import { BOSS_VISUALS, SPRITE_SHEETS } from '@/config/spriteConfig';
import { BossId } from '@/core/bossTypes';
import type { AttackPlanContext } from '@/ai/bossAttacks';
import { planBossAttack } from '@/ai/bossAttacks';
import { BossBrain } from '@/ai/BossBrain';
import { withoutBroomSpin } from '@/ai/cleanerAttacks';
import { createRng } from '@/core/random';
import { scaleForFloor } from '@/systems/CombatMath';
import { broomSpinAngle, broomSpinReach, isBroomSpinning } from '@/systems/BroomSpin';

/** Wir miotły sprzątaczek (krok 213): kręci się wokół siebie, duże obrażenia dookoła, długi telegraf. */
describe('wir miotły sprzątaczek (krok 213)', () => {
  const ctx = (over: Partial<AttackPlanContext> = {}): AttackPlanContext => ({
    kind: BossAttackKind.BroomSpin,
    definition: CLEANER_DARK,
    self: { x: 100, y: 200 },
    target: { x: 160, y: 200 },
    now: 1000,
    enraged: false,
    rng: createRng(3),
    ...over,
  });

  it('obie sprzątaczki mają wir we wzorze ataków', () => {
    expect(CLEANER_BLONDE.pattern).toContain(BossAttackKind.BroomSpin);
    expect(CLEANER_DARK.pattern).toContain(BossAttackKind.BroomSpin);
  });

  it('strefy leżą na bossie, rosną z każdym obrotem i uderzają co `revolutionMs`', () => {
    const def = CLEANER_DARK.broomSpin;
    const plan = planBossAttack(ctx());
    expect(plan.kind).toBe(BossAttackKind.BroomSpin);
    expect(plan.strikes).toHaveLength(def.revolutions);
    plan.strikes.forEach((strike, i) => {
      expect(strike.center).toEqual({ x: 100, y: 200 });
      expect(strike.radius).toBe(def.radius + i * def.radiusGrowth);
      expect(strike.impactAt).toBe(1000 + def.telegraphMs + i * def.revolutionMs);
      expect(strike.damage).toBe(def.damage);
      expect(strike.look).toBe('spin');
    });
  });

  it('okno na reakcję: pierwszy krąg świeci od razu i przez cały telegraf, kolejne od poprzedniego uderzenia', () => {
    const def = CLEANER_DARK.broomSpin;
    const plan = planBossAttack(ctx());
    expect(plan.strikes[0]!.telegraphStartAt).toBe(1000);
    expect(plan.strikes[0]!.impactAt - plan.strikes[0]!.telegraphStartAt).toBeGreaterThanOrEqual(900);
    expect(plan.strikes[1]!.telegraphStartAt).toBe(plan.strikes[0]!.impactAt);
    // Od telegrafu do uderzenia gracz dobiega poza krąg: bieg + dash bohatera musi wystarczyć na promień kręgu.
    const heroRunPxPerS = 175;
    const dashPx = 70;
    expect((def.telegraphMs / 1000) * heroRunPxPerS + dashPx).toBeGreaterThan(def.radius + def.radiusGrowth * (def.revolutions - 1));
  });

  it('po wirze jest okno na kontratak dłuższe niż po zwykłym ciosie miotłą', () => {
    const plan = planBossAttack(ctx());
    expect(plan.endsAt - plan.strikes.at(-1)!.impactAt).toBe(CLEANER_DARK.broomSpin.recoveryMs);
    expect(CLEANER_DARK.broomSpin.recoveryMs).toBeGreaterThan(CLEANER_DARK.cleave.recoveryMs);
  });

  it('duże obrażenia na dużym obszarze: mocniej i szerzej niż cios miotłą, brunetka mocniej od blondynki', () => {
    for (const boss of [CLEANER_BLONDE, CLEANER_DARK]) {
      expect(boss.broomSpin.damage).toBeGreaterThanOrEqual(boss.cleave.damage - 2);
      // Obszar wiru obejmuje cały zasięg ciosu miotłą (środek strefy ciosu + jej promień) z zapasem.
      expect(boss.broomSpin.radius).toBeGreaterThan(boss.cleave.reach + boss.cleave.radius);
    }
    expect(CLEANER_DARK.broomSpin.damage).toBeGreaterThan(CLEANER_BLONDE.broomSpin.damage);
    expect(CLEANER_DARK.broomSpin.radius).toBeGreaterThan(CLEANER_BLONDE.broomSpin.radius);
  });

  it('wściekłość: krótszy telegraf i jeden obrót więcej', () => {
    const calm = planBossAttack(ctx());
    const angry = planBossAttack(ctx({ enraged: true }));
    expect(angry.strikes).toHaveLength(calm.strikes.length + CLEANER_DARK.broomSpin.enragedExtraRevolutions);
    expect(angry.strikes[0]!.impactAt).toBeLessThan(calm.strikes[0]!.impactAt);
  });

  it('obrót: zaczyna się przed pierwszym uderzeniem, kończy tuż po ostatnim; ramię rośnie i robi pełny obrót co obrót', () => {
    const def = CLEANER_DARK.broomSpin;
    const plan = planBossAttack(ctx());
    const spin = plan.spin!;
    expect(spin.startAt).toBe(plan.strikes[0]!.impactAt - def.spinUpMs);
    expect(spin.endsAt).toBeGreaterThan(plan.strikes.at(-1)!.impactAt);
    expect(spin.endsAt).toBeLessThan(plan.endsAt);
    // Pierwsze ramię celuje w gracza (kierunek +x).
    expect(spin.startAngle).toBeCloseTo(0, 6);
    expect(broomSpinAngle(spin, spin.startAt + def.revolutionMs)).toBeCloseTo(Math.PI * 2, 6);
    expect(broomSpinReach(spin, spin.startAt)).toBe(def.radius);
    expect(broomSpinReach(spin, spin.endsAt)).toBe(def.radius + def.radiusGrowth * (def.revolutions - 1));
    expect(isBroomSpinning(spin, spin.startAt - 1)).toBe(false);
    expect(isBroomSpinning(spin, spin.startAt)).toBe(true);
    expect(isBroomSpinning(spin, spin.endsAt)).toBe(false);
  });

  it('skalowanie piętra obejmuje wir (obrażenia), promień i czasy bez zmian', () => {
    const scaled = scaleBossForFloor(CLEANER_DARK, 16, ENEMY_SCALING);
    expect(scaled.broomSpin.damage).toBe(
      Math.round(scaleForFloor(CLEANER_DARK.broomSpin.damage, 16, ENEMY_SCALING.damagePerFloor) * (ENEMY_SCALING.damageMultiplier ?? 1)),
    );
    expect(scaled.broomSpin.radius).toBe(CLEANER_DARK.broomSpin.radius);
    expect(scaled.broomSpin.telegraphMs).toBe(CLEANER_DARK.broomSpin.telegraphMs);
  });

  it('wygląd: obrót ma animację w arkuszu, a wzór bez wiru (`?spin=0`) go nie zawiera', () => {
    for (const id of [BossId.CleanerBlonde, BossId.CleanerDark]) {
      const visual = BOSS_VISUALS[id];
      expect(SPRITE_SHEETS[visual.sheet].animations).toHaveProperty(visual.spin!);
      expect(SPRITE_SHEETS[visual.sheet].animations).toHaveProperty(visual.attacks[BossAttackKind.BroomSpin]!);
    }
    for (const boss of [CLEANER_BLONDE, CLEANER_DARK]) {
      expect(withoutBroomSpin(boss).pattern).not.toContain(BossAttackKind.BroomSpin);
      expect(withoutBroomSpin(boss).pattern.length).toBe(boss.pattern.length - 1);
    }
  });

  it('mózg bossa naprawdę używa wiru: w kilkunastu atakach pojawia się, ale nigdy dwa razy z rzędu', () => {
    for (const boss of [CLEANER_BLONDE, CLEANER_DARK]) {
      const brain = new BossBrain(boss, createRng(11));
      brain.activate(0);
      const kinds: BossAttackKind[] = [];
      let now = 0;
      for (let i = 0; i < 4000 && kinds.length < 18; i++) {
        now += 50;
        const decision = brain.think({ self: { x: 0, y: 0 }, target: { x: 60, y: 0 }, now, hpRatio: 1 });
        if (decision.newAttack) kinds.push(decision.newAttack.kind);
      }
      expect(kinds).toContain(BossAttackKind.BroomSpin);
      for (let i = 1; i < kinds.length; i++) expect(kinds[i] === BossAttackKind.BroomSpin && kinds[i - 1] === BossAttackKind.BroomSpin).toBe(false);
    }
  });
});
