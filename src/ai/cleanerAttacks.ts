import type { AreaStrike, BossAttackPlan, BossDefinition } from '@/core/bossTypes';
import { BossAttackKind } from '@/core/bossTypes';
import type { AttackPlanContext } from '@/ai/bossAttacks';
import { EMPTY, required, telegraph, towardPoint } from '@/ai/planHelpers';

/**
 * Ataki sprzątaczek spoza wzoru z kroków 125–126 (krok 213, pomysł właściciela `#sprzataczki`: „niech zaczną się kręcić
 * wokół siebie z miotłą — duże obrażenia na dużym obszarze”). Czyste funkcje jak w `bossAttacks.ts` — poza RNG bez stanu.
 */

/** Liczba obrotów wiru: bazowa, we wściekłości o `enragedExtraRevolutions` więcej. */
export function broomSpinRevolutions(ctx: AttackPlanContext): number {
  const def = required(ctx.definition.broomSpin, BossAttackKind.BroomSpin, ctx);
  return def.revolutions + (ctx.enraged ? def.enragedExtraRevolutions : 0);
}

/**
 * Wir miotły: pierwsza strefa (`radius`) świeci od razu przez cały telegraf, a każda kolejna — szersza o `radiusGrowth` —
 * zaczyna się świecić w chwili poprzedniego uderzenia (gracz widzi, co zaraz dosięgnie). Uderzenia idą co obrót
 * (`revolutionMs`) wokół pozycji bossa z chwili planu — boss w trakcie wiru stoi. `spin` opisuje sam obrót
 * i ramię miotły dla warstwy wizualnej; zaczyna się `spinUpMs` przed pierwszym uderzeniem.
 */
export function planBroomSpin(ctx: AttackPlanContext): BossAttackPlan {
  const def = required(ctx.definition.broomSpin, BossAttackKind.BroomSpin, ctx);
  const firstImpactAt = ctx.now + telegraph(ctx, def.telegraphMs);
  const count = broomSpinRevolutions(ctx);
  const strikes: AreaStrike[] = [];
  for (let i = 0; i < count; i++) {
    const impactAt = firstImpactAt + i * def.revolutionMs;
    strikes.push({
      center: ctx.self,
      radius: def.radius + i * def.radiusGrowth,
      telegraphStartAt: i === 0 ? ctx.now : impactAt - def.revolutionMs,
      impactAt,
      damage: def.damage,
      knockback: def.knockback,
      look: 'spin',
    });
  }
  const last = strikes.at(-1)!;
  const toward = towardPoint(ctx.self, ctx.target);
  return {
    kind: BossAttackKind.BroomSpin,
    ...EMPTY,
    strikes,
    spin: {
      startAt: firstImpactAt - def.spinUpMs,
      endsAt: last.impactAt + Math.round(def.revolutionMs / 4),
      revolutionMs: def.revolutionMs,
      startAngle: Math.atan2(toward.y, toward.x),
      reachFrom: def.radius,
      reachTo: last.radius,
    },
    endsAt: last.impactAt + def.recoveryMs,
  };
}

/** Definicja bossa bez wiru miotły we wzorach — do porównań („przed” i „po”, `?spin=0`). */
export function withoutBroomSpin(definition: BossDefinition): BossDefinition {
  const keep = (kinds: readonly BossAttackKind[]): BossAttackKind[] => kinds.filter((kind) => kind !== BossAttackKind.BroomSpin);
  return {
    ...definition,
    pattern: keep(definition.pattern),
    ...(definition.enragedPattern && { enragedPattern: keep(definition.enragedPattern) }),
  };
}
