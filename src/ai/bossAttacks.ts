import type {
  AimLead,
  AreaStrike,
  FungalPatchDefinition,
  BossAttackPlan,
  BossLeap,
  ThrownObject,
  BossDefinition,
  GrateRow,
  ProjectileBurst,
  WebShot,
} from '@/core/bossTypes';
import { BossAttackKind } from '@/core/bossTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { isCaughtByGroundArea } from '@/systems/Hurtbox';
import { EMPTY, required, telegraph, towardPoint } from '@/ai/planHelpers';
import { planBroomSpin } from '@/ai/cleanerAttacks';
import { planBirdDive, planFlowerEye, planStorkFlight, planWhirl } from '@/ai/witchAttacks';
import { withSludgePuddles } from '@/systems/Sludge';
import { planGrate } from '@/ai/stokerAttacks';

export interface AttackPlanContext {
  readonly kind: BossAttackKind;
  readonly definition: BossDefinition;
  readonly self: Vector2;
  readonly target: Vector2;
  readonly now: number;
  readonly enraged: boolean;
  readonly rng: Rng;
  /** Żywe pajączki z poprzednich wylęgów (limit `brood.maxAlive`). */
  readonly summonsAlive?: number;
  /** Paleniska areny (Kat Otchłani) — oddech zapala je wszystkie. */
  readonly braziers?: readonly Vector2[];
  /** Ruszty w posadzce areny (Palacz, krok 182) i zestaw rzędów, który buchnie pierwszy. */
  readonly grates?: readonly GrateRow[];
  readonly grateSet?: 0 | 1;
  /** Prędkość celu (px/s) z ostatnich klatek — wyprzedzenie ataków z `lead` (krok 111); brak = cel stoi. */
  readonly targetVelocity?: Vector2;
}

/** Buduje plan ataku (strefy, fale pocisków, czasy). Czysta funkcja — poza RNG nie ma stanu. */
export function planBossAttack(ctx: AttackPlanContext): BossAttackPlan {
  // Król Szlamu (krok 153): każde plucie zostawia kałuże szlamu.
  return withSludgePuddles(planAttackKind(ctx), ctx.definition.sludge);
}

function planAttackKind(ctx: AttackPlanContext): BossAttackPlan {
  switch (ctx.kind) {
    case BossAttackKind.Slam:
      return planSlam(ctx);
    case BossAttackKind.Nova:
      return planNova(ctx);
    case BossAttackKind.Barrage:
      return planBarrage(ctx);
    case BossAttackKind.Brood:
      return planBrood(ctx);
    case BossAttackKind.Web:
      return planWeb(ctx);
    case BossAttackKind.Leap:
      return planLeap(ctx);
    case BossAttackKind.Lash:
      return planLash(ctx);
    case BossAttackKind.Flurry:
      return planFlurry(ctx);
    case BossAttackKind.CocoonThrow:
      return planCocoonThrow(ctx);
    case BossAttackKind.Bloom:
      return planBloom(ctx);
    case BossAttackKind.Cleave:
      return planCleave(ctx);
    case BossAttackKind.Call:
      return planCall(ctx);
    case BossAttackKind.Hook:
      return planHook(ctx);
    case BossAttackKind.Roar:
      return planRoar(ctx);
    case BossAttackKind.Kindle:
      return planKindle(ctx);
    case BossAttackKind.Smoke:
      return planSmoke(ctx);
    case BossAttackKind.SporeVolley:
      return planSporeVolley(ctx);
    case BossAttackKind.Spill:
      return planSpill(ctx);
    case BossAttackKind.Tangle:
      return planTangle(ctx);
    case BossAttackKind.BroomSpin:
      return planBroomSpin(ctx);
    case BossAttackKind.StorkFlight:
      return planStorkFlight(ctx);
    case BossAttackKind.BirdDive:
      return planBirdDive(ctx);
    case BossAttackKind.FlowerEye:
      return planFlowerEye(ctx);
    case BossAttackKind.Whirl:
      return planWhirl(ctx);
    case BossAttackKind.Grate:
      return planGrate(ctx);
    case BossAttackKind.Feast:
      throw new Error(`Boss „${ctx.definition.name}”: uczta nie jest atakiem ze wzoru (planFeast).`);
  }
}

/** Lot wiadra na sznurze (czysto wizualny, kończy się z uderzeniem stref haka). */
const BUCKET_FLIGHT_MS = 220;

/** Strefa przed bossem: środek `reach` px w kierunku `dir` (domyślnie w stronę gracza). */
function frontStrike(
  ctx: AttackPlanContext,
  reach: number,
  radius: number,
  impactAt: number,
  damage: number,
  knockback: number,
  dir: Vector2 = towardTarget(ctx),
): AreaStrike {
  return {
    center: { x: ctx.self.x + dir.x * reach, y: ctx.self.y + dir.y * reach },
    radius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage,
    knockback,
  };
}

/** Cios tasakiem (krok 33; od kroku 34 zamach łapami Pożeracza): szeroka strefa przed bossem, długi zamach, ciężkie uderzenie. */
function planCleave(ctx: AttackPlanContext): BossAttackPlan {
  const cleave = required(ctx.definition.cleave, BossAttackKind.Cleave, ctx);
  const impactAt = ctx.now + telegraph(ctx, cleave.telegraphMs);
  // Krok 111: zamach w stronę, w którą gracz ucieka (wyprzedzenie), a nie tam, gdzie stał.
  const dir = cleave.lead ? towardPoint(ctx.self, aimPoint(ctx, cleave.lead)) : towardTarget(ctx);
  const strikes = [frontStrike(ctx, cleave.reach, cleave.radius, impactAt, cleave.damage, cleave.knockback, dir)];
  const { followUp } = cleave;
  if (followUp) {
    // Drugi zamach: telegraf od połowy pierwszego, uderza `delayMs` po nim, krok dalej w tym samym kierunku.
    const second = frontStrike(ctx, followUp.reach, followUp.radius, impactAt + followUp.delayMs, cleave.damage, cleave.knockback, dir);
    strikes.push({ ...second, telegraphStartAt: impactAt - telegraph(ctx, cleave.telegraphMs) / 2 });
  }
  const lastImpactAt = strikes.at(-1)!.impactAt;
  return { kind: BossAttackKind.Cleave, ...EMPTY, strikes, endsAt: lastImpactAt + cleave.recoveryMs };
}

/**
 * Wyprzedzenie celu (krok 111): miejsce gracza za `lead.ms` przy obecnej prędkości, najwyżej `lead.maxPx` dalej.
 * Bez prędkości (cel stoi, totem) — sam cel.
 */
export function aimPoint(ctx: Pick<AttackPlanContext, 'target' | 'targetVelocity'>, lead: AimLead): Vector2 {
  const v = ctx.targetVelocity;
  if (!v) return ctx.target;
  let dx = (v.x * lead.ms) / 1000;
  let dy = (v.y * lead.ms) / 1000;
  const len = Math.hypot(dx, dy);
  if (len > lead.maxPx) {
    dx = (dx / len) * lead.maxPx;
    dy = (dy / len) * lead.maxPx;
  }
  return { x: ctx.target.x + dx, y: ctx.target.y + dy };
}

/** Płat grzybów (krok 111) w punkcie `at`, wyrasta w `landAt` (bez lotu — telegrafem jest strąk albo sam boss). */
export function fungalPatch(at: Vector2, patch: FungalPatchDefinition, landAt: number, durationMs = patch.durationMs): WebShot {
  return {
    from: at,
    to: at,
    telegraphStartAt: landAt,
    launchAt: landAt,
    landAt,
    startRadius: patch.startRadius,
    maxRadius: patch.maxRadius,
    spreadMs: patch.spreadMs,
    expiresAt: landAt + durationMs,
    slow: patch.slow,
    look: 'mushrooms',
    status: { poison: patch.poison },
  };
}

/**
 * Wyrzut zarodników (Pożeracz, krok 111): pierwszy strąk tam, dokąd biegnie gracz, kolejne w wachlarzu
 * `behindDistance` za tym miejscem (droga ucieczki), co `intervalMs`. Każdy rani przy lądowaniu
 * i zostawia płat grzybów ze śladu.
 */
function planSporeVolley(ctx: AttackPlanContext): BossAttackPlan {
  const volley = required(ctx.definition.sporeVolley, BossAttackKind.SporeVolley, ctx);
  const patch = ctx.definition.trail?.patch;
  const firstLandAt = ctx.now + telegraph(ctx, volley.telegraphMs) + volley.flightMs;
  const count = volley.count + (ctx.enraged ? 1 : 0);
  const aim = aimPoint(ctx, volley.lead);
  const away = Math.atan2(aim.y - ctx.self.y, aim.x - ctx.self.x);
  const fan = (volley.fanDeg * Math.PI) / 180;
  const others = count - 1;
  const strikes: AreaStrike[] = [];
  const throws: ThrownObject[] = [];
  const webs: WebShot[] = [];
  for (let i = 0; i < count; i++) {
    const angle = others <= 1 ? away : away - fan / 2 + (fan * (i - 1)) / (others - 1);
    const center =
      i === 0 ? aim : { x: aim.x + Math.cos(angle) * volley.behindDistance, y: aim.y + Math.sin(angle) * volley.behindDistance };
    const landAt = firstLandAt + i * volley.intervalMs;
    strikes.push({
      center,
      radius: volley.radius,
      telegraphStartAt: ctx.now,
      impactAt: landAt,
      damage: volley.damage,
      knockback: volley.knockback,
      look: 'spores',
    });
    throws.push({ look: 'spore', from: ctx.self, to: center, launchAt: landAt - volley.flightMs, landAt });
    if (patch) webs.push(fungalPatch(center, patch, landAt));
  }
  const lastLandAt = strikes.at(-1)!.impactAt;
  return { kind: BossAttackKind.SporeVolley, ...EMPTY, strikes, throws, webs, endsAt: lastLandAt + volley.recoveryMs };
}

/**
 * Chlust z wiadra (sprzątaczki, krok 125): po zamachu woda uderza w miejsce gracza z chwili planu (strefa `splashRadius`,
 * lekkie obrażenia) i rozlewa się w kałuże — pierwsza tam, kolejne w wachlarzu `behindDistance` za graczem (droga
 * ucieczki). Kałuże wyrastają od razu w chwili chlustu (bez lotu); poślizg daje warstwa gry.
 */
function planSpill(ctx: AttackPlanContext): BossAttackPlan {
  const spill = required(ctx.definition.spill, BossAttackKind.Spill, ctx);
  const impactAt = ctx.now + telegraph(ctx, spill.telegraphMs);
  const count = spill.count + (ctx.enraged ? 1 : 0);
  const away = Math.atan2(ctx.target.y - ctx.self.y, ctx.target.x - ctx.self.x);
  const fan = (spill.fanDeg * Math.PI) / 180;
  const others = count - 1;
  const centers: Vector2[] = [ctx.target];
  for (let i = 0; i < others; i++) {
    const angle = others === 1 ? away : away - fan / 2 + (fan * i) / (others - 1);
    centers.push({ x: ctx.target.x + Math.cos(angle) * spill.behindDistance, y: ctx.target.y + Math.sin(angle) * spill.behindDistance });
  }
  const { puddle } = spill;
  const webs: WebShot[] = centers.map((to) => ({
    from: to,
    to,
    telegraphStartAt: ctx.now,
    launchAt: impactAt,
    landAt: impactAt,
    startRadius: puddle.startRadius,
    maxRadius: puddle.maxRadius,
    spreadMs: puddle.spreadMs,
    expiresAt: impactAt + puddle.durationMs,
    slip: spill.slip,
    look: 'water',
  }));
  const strike: AreaStrike = {
    center: ctx.target,
    radius: spill.splashRadius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage: spill.damage,
    knockback: spill.knockback,
    look: 'water',
  };
  return { kind: BossAttackKind.Spill, ...EMPTY, strikes: [strike], webs, endsAt: impactAt + spill.recoveryMs };
}

/**
 * Plątanie (brunetka, krok 126): strefa pod graczem z chwili planu; we wściekłości druga tam, dokąd biegnie
 * (`lead`). Trafienie unieruchamia (`root`) — warstwa gry pilnuje odporności po unieruchomieniu.
 */
function planTangle(ctx: AttackPlanContext): BossAttackPlan {
  const tangle = required(ctx.definition.tangle, BossAttackKind.Tangle, ctx);
  const impactAt = ctx.now + telegraph(ctx, tangle.telegraphMs);
  const centers = ctx.enraged ? [ctx.target, aimPoint(ctx, tangle.lead)] : [ctx.target];
  const strikes: AreaStrike[] = centers.map((center) => ({
    center,
    radius: tangle.radius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage: tangle.damage,
    knockback: tangle.knockback,
    root: tangle.root,
    look: 'tangle',
  }));
  return { kind: BossAttackKind.Tangle, ...EMPTY, strikes, endsAt: impactAt + tangle.recoveryMs };
}

/**
 * Hak (Kat Otchłani, krok 41f): linia stref od bossa w stronę gracza aż do `maxRange`, wszystkie uderzają
 * naraz po telegrafie; trafienie przyciąga gracza pod tarczę (`pullTo` tuż przed bossem). Potem uderzenie
 * tarczą przed sobą — złapany gracz ma chwilę na unik.
 */
function planHook(ctx: AttackPlanContext): BossAttackPlan {
  const hook = required(ctx.definition.hook, BossAttackKind.Hook, ctx);
  const impactAt = ctx.now + telegraph(ctx, hook.telegraphMs);
  const dir = towardTarget(ctx);
  const front = ctx.definition.radius + hook.radius;
  const pullTo = { x: ctx.self.x + dir.x * front, y: ctx.self.y + dir.y * front };
  const strikes: AreaStrike[] = [];
  for (let d = front; d <= hook.maxRange; d += hook.step) {
    strikes.push({
      center: { x: ctx.self.x + dir.x * d, y: ctx.self.y + dir.y * d },
      radius: hook.radius,
      telegraphStartAt: ctx.now,
      impactAt,
      damage: hook.damage,
      knockback: 0,
      pullTo,
    });
  }
  const { followUp } = hook;
  const bashAt = impactAt + followUp.delayMs;
  strikes.push({
    center: { x: ctx.self.x + dir.x * followUp.reach, y: ctx.self.y + dir.y * followUp.reach },
    radius: followUp.radius,
    telegraphStartAt: impactAt,
    impactAt: bashAt,
    damage: followUp.damage,
    knockback: followUp.knockback,
    ...(followUp.healOnHit && { healOnHit: followUp.healOnHit }),
  });
  // Wiadro na sznurze (sprzątaczka, krok 125): leci od bossa do końca linii i ląduje w chwili uderzenia stref.
  const end = strikes.at(-2)?.center ?? pullTo;
  const throws: ThrownObject[] =
    hook.look === 'bucket'
      ? [{ look: 'bucket', from: ctx.self, to: end, launchAt: impactAt - BUCKET_FLIGHT_MS, landAt: impactAt }]
      : hook.look === 'limbs'
        ? // Kończyny Pożeracza (krok 184): ręka wystrzela z kuli do końca linii, a potem zaciśnięta wraca do paszczy.
          [
            { look: 'hand', from: ctx.self, to: end, launchAt: impactAt - BUCKET_FLIGHT_MS, landAt: impactAt },
            { look: 'grip', from: end, to: pullTo, launchAt: impactAt, landAt: impactAt + followUp.delayMs * 0.6 },
          ]
        : [];
  return { kind: BossAttackKind.Hook, ...EMPTY, strikes, throws, endsAt: bashAt + hook.recoveryMs };
}

/**
 * Smuga dymu (Baron Dymu): ciąg stref od krawędzi bossa w stronę gracza (kierunek z chwili planu), promień
 * rośnie z dystansem (smuga się rozchodzi). Wszystkie uderzają naraz po telegrafie; każda trafiona przywołuje doga.
 */
function planSmoke(ctx: AttackPlanContext): BossAttackPlan {
  const smoke = required(ctx.definition.smoke, BossAttackKind.Smoke, ctx);
  const impactAt = ctx.now + telegraph(ctx, smoke.telegraphMs);
  const dir = towardTarget(ctx);
  const strikes: AreaStrike[] = [];
  for (let d = ctx.definition.radius + smoke.startRadius; d <= smoke.length; d += smoke.step) {
    const t = (d - ctx.definition.radius) / Math.max(1, smoke.length - ctx.definition.radius);
    strikes.push({
      center: { x: ctx.self.x + dir.x * d, y: ctx.self.y + dir.y * d },
      radius: smoke.startRadius + (smoke.endRadius - smoke.startRadius) * Math.min(1, t),
      telegraphStartAt: ctx.now,
      impactAt,
      damage: smoke.damage,
      knockback: smoke.knockback,
      summonsDog: true,
      look: 'smoke',
    });
  }
  return { kind: BossAttackKind.Smoke, ...EMPTY, strikes, endsAt: impactAt + smoke.recoveryMs };
}

/** Oddech palenisk: strefa wokół każdego paleniska areny, wszystkie naraz po telegrafie. */
function planKindle(ctx: AttackPlanContext): BossAttackPlan {
  const kindle = required(ctx.definition.kindle, BossAttackKind.Kindle, ctx);
  const impactAt = ctx.now + telegraph(ctx, kindle.telegraphMs);
  const strikes: AreaStrike[] = (ctx.braziers ?? []).map((center) => ({
    center,
    radius: kindle.radius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage: kindle.damage,
    knockback: kindle.knockback,
  }));
  return { kind: BossAttackKind.Kindle, ...EMPTY, strikes, endsAt: impactAt + kindle.recoveryMs };
}

/** Zew spiżarni: kokony drżą przez telegraf, potem `count` z nich pęka (po wściekłości jeden więcej). */
function planCall(ctx: AttackPlanContext): BossAttackPlan {
  const call = required(ctx.definition.call, BossAttackKind.Call, ctx);
  const at = ctx.now + telegraph(ctx, call.telegraphMs);
  const release = { count: call.count + (ctx.enraged ? 1 : 0), telegraphStartAt: ctx.now, at };
  return { kind: BossAttackKind.Call, ...EMPTY, release, endsAt: at + call.recoveryMs };
}

/** Uczta: boss stoi przy kokonie `larder` przez `durationMs`; kokon znika w paszczy na końcu. */
export function planFeast(definition: BossDefinition, larder: Vector2, now: number): BossAttackPlan {
  const feast = definition.feast;
  if (!feast) throw new Error(`Boss „${definition.name}”: uczta bez definicji.`);
  const at = now + feast.durationMs;
  return { kind: BossAttackKind.Feast, ...EMPTY, feast: { target: larder, at }, endsAt: at };
}

/** Ryk wściekłości: fala wokół bossa po stałym telegrafie (wściekłość go nie skraca — to jej zapowiedź). */
function planRoar(ctx: AttackPlanContext): BossAttackPlan {
  const roar = ctx.definition.enrage.roar;
  if (!roar) throw new Error(`Boss „${ctx.definition.name}”: ryk bez definicji (enrage.roar).`);
  const impactAt = ctx.now + roar.telegraphMs;
  const strike = { center: ctx.self, radius: roar.radius, telegraphStartAt: ctx.now, impactAt, damage: roar.damage, knockback: roar.knockback };
  return { kind: BossAttackKind.Roar, ...EMPTY, strikes: [strike], endsAt: impactAt + roar.recoveryMs };
}

function planSlam(ctx: AttackPlanContext): BossAttackPlan {
  const slam = required(ctx.definition.slam, BossAttackKind.Slam, ctx);
  const impactAt = ctx.now + telegraph(ctx, slam.telegraphMs);
  const strike: AreaStrike = {
    center: ctx.self,
    radius: slam.radius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage: slam.damage,
    knockback: slam.knockback,
  };
  return { kind: BossAttackKind.Slam, strikes: [strike], bursts: [], spawns: [], webs: [], leap: null, throws: [], endsAt: impactAt + slam.recoveryMs };
}

function planNova(ctx: AttackPlanContext): BossAttackPlan {
  const nova = required(ctx.definition.nova, BossAttackKind.Nova, ctx);
  const waves = nova.waves + (ctx.enraged ? 1 : 0);
  const firstFireAt = ctx.now + telegraph(ctx, nova.telegraphMs);
  const halfStep = Math.PI / nova.projectileCount;

  const bursts: ProjectileBurst[] = [];
  for (let wave = 0; wave < waves; wave++) {
    bursts.push({
      origin: ctx.self,
      count: nova.projectileCount,
      angleOffset: wave % 2 === 0 ? 0 : halfStep,
      speed: nova.projectileSpeed,
      damage: nova.damage,
      knockback: nova.knockback,
      lifetimeMs: nova.projectileLifetimeMs,
      telegraphStartAt: ctx.now,
      fireAt: firstFireAt + wave * nova.waveIntervalMs,
    });
  }
  const lastFireAt = firstFireAt + (waves - 1) * nova.waveIntervalMs;
  return { kind: BossAttackKind.Nova, strikes: [], bursts, spawns: [], webs: [], leap: null, throws: [], endsAt: lastFireAt + nova.recoveryMs };
}

function planBarrage(ctx: AttackPlanContext): BossAttackPlan {
  const barrage = required(ctx.definition.barrage, BossAttackKind.Barrage, ctx);
  const firstImpactAt = ctx.now + telegraph(ctx, barrage.telegraphMs);
  const zoneCount = barrage.zoneCount + (ctx.enraged ? 1 : 0);

  const strikes: AreaStrike[] = [];
  // Krok 153 (flegma Króla Szlamu): pierwsza strefa tam, dokąd gracz biegnie — bieg w kółko nie wystarcza.
  const aim = barrage.lead ? aimPoint(ctx, barrage.lead) : ctx.target;
  for (let i = 0; i < zoneCount; i++) {
    // Pierwsza strefa celuje dokładnie w gracza, kolejne losowo wokół niego.
    const angle = ctx.rng.next() * Math.PI * 2;
    const offset = i === 0 ? 0 : barrage.spread * (0.4 + 0.6 * ctx.rng.next());
    strikes.push({
      center: { x: aim.x + Math.cos(angle) * offset, y: aim.y + Math.sin(angle) * offset },
      radius: barrage.zoneRadius,
      telegraphStartAt: ctx.now + i * barrage.intervalMs,
      impactAt: firstImpactAt + i * barrage.intervalMs,
      damage: barrage.damage,
      knockback: barrage.knockback,
    });
  }
  const lastImpactAt = firstImpactAt + (zoneCount - 1) * barrage.intervalMs;
  // Puszki (Baron Dymu): każda strefa to puszka lecąca łukiem od bossa, lądująca w chwili uderzenia.
  const flightMs = barrage.thrown?.flightMs;
  const look = barrage.thrown?.look ?? 'can';
  const throws: ThrownObject[] =
    flightMs === undefined
      ? []
      : strikes.map((strike) => ({ look, from: ctx.self, to: strike.center, launchAt: strike.impactAt - flightMs, landAt: strike.impactAt }));
  return { kind: BossAttackKind.Barrage, strikes, bursts: [], spawns: [], webs: [], leap: null, throws, endsAt: lastImpactAt + barrage.recoveryMs };
}

/**
 * Wylęg z sufitu: po zewie (`birthMs`) pajączki spadają po kolei co `dropIntervalMs`, pierścieniem
 * `ringRadius` wokół gracza — kąty równo podzielone (od losowego początku, z odchyleniem `ringJitterDeg`),
 * więc gracz jest osaczony ze wszystkich stron. Miejsce to przesunięcie względem gracza z chwili
 * pojawienia się cienia. Liczba tylko do limitu żywych; przy pełnym limicie wylęg jest pusty.
 */
function planBrood(ctx: AttackPlanContext): BossAttackPlan {
  const brood = required(ctx.definition.brood, BossAttackKind.Brood, ctx);
  const firstShadowAt = ctx.now + telegraph(ctx, brood.birthMs);
  const wanted = brood.count + (ctx.enraged ? 1 : 0);
  const count = Math.max(0, Math.min(wanted, brood.maxAlive - (ctx.summonsAlive ?? 0)));

  const start = ctx.rng.next() * Math.PI * 2;
  const jitter = (brood.ringJitterDeg * Math.PI) / 180;
  const spawns = Array.from({ length: count }, (_, i) => {
    const angle = start + (i * Math.PI * 2) / count + (ctx.rng.next() * 2 - 1) * jitter;
    const telegraphStartAt = firstShadowAt + i * brood.dropIntervalMs;
    return {
      offset: { x: Math.cos(angle) * brood.ringRadius, y: Math.sin(angle) * brood.ringRadius },
      telegraphStartAt,
      at: telegraphStartAt + brood.fallMs,
    };
  });
  const lastLandAt = spawns.at(-1)?.at ?? firstShadowAt;
  return { kind: BossAttackKind.Brood, strikes: [], bursts: [], spawns, webs: [], leap: null, throws: [], endsAt: lastLandAt + brood.recoveryMs };
}

/**
 * Królewski skok: od razu znacznik strefy lądowania na miejscu gracza (z chwili planu), po przysiadzie
 * (`telegraphMs`) lot `flightMs`, przy lądowaniu fala `radius`. Po lądowaniu boss stoi `recoveryMs` —
 * okno na kontrę wręcz.
 */
function planLeap(ctx: AttackPlanContext): BossAttackPlan {
  const leapDef = required(ctx.definition.leap, BossAttackKind.Leap, ctx);
  const launchAt = ctx.now + telegraph(ctx, leapDef.telegraphMs);
  const landAt = launchAt + leapDef.flightMs;
  const to = leapDef.lead ? aimPoint(ctx, leapDef.lead) : ctx.target;
  const leap: BossLeap = { from: ctx.self, to, telegraphStartAt: ctx.now, launchAt, landAt };
  const patch = leapDef.leavesPatch ? ctx.definition.trail?.patch : undefined;
  const strike: AreaStrike = {
    center: to,
    radius: leapDef.radius,
    telegraphStartAt: ctx.now,
    impactAt: landAt,
    damage: leapDef.damage,
    knockback: leapDef.knockback,
  };
  const webs = patch ? [fungalPatch(to, patch, landAt)] : [];
  return { kind: BossAttackKind.Leap, strikes: [strike], bursts: [], spawns: [], webs, leap, throws: [], endsAt: landAt + leapDef.recoveryMs };
}

/**
 * Smagnięcie nogami: strefa `radius` przed bossem (środek `reach` px w stronę gracza), uderza po
 * `telegraphMs` i zatruwa trafionego gracza.
 */
function planLash(ctx: AttackPlanContext): BossAttackPlan {
  const lash = required(ctx.definition.lash, BossAttackKind.Lash, ctx);
  const impactAt = ctx.now + telegraph(ctx, lash.telegraphMs);
  const dx = ctx.target.x - ctx.self.x;
  const dy = ctx.target.y - ctx.self.y;
  const len = Math.hypot(dx, dy);
  const dir = len === 0 ? { x: 0, y: 1 } : { x: dx / len, y: dy / len };
  const strike: AreaStrike = {
    center: { x: ctx.self.x + dir.x * lash.reach, y: ctx.self.y + dir.y * lash.reach },
    radius: lash.radius,
    telegraphStartAt: ctx.now,
    impactAt,
    damage: lash.damage,
    knockback: lash.knockback,
    ...(lash.status && { status: lash.status }),
    ...(lash.healOnHit && { healOnHit: lash.healOnHit }),
  };
  return { kind: BossAttackKind.Lash, strikes: [strike], bursts: [], spawns: [], webs: [], leap: null, throws: [], endsAt: impactAt + lash.recoveryMs };
}

/** Kierunek boss → gracz (jednostkowy); gracz w miejscu bossa: w dół. */
function towardTarget(ctx: AttackPlanContext): { x: number; y: number } {
  return towardPoint(ctx.self, ctx.target);
}

/**
 * Grad sztyletów (Król): ukłucia w linii boss → gracz (kierunek z chwili planu), od `startDistance`
 * co `step` px, jedno po drugim co `intervalMs`. Po wściekłości dwa ukłucia więcej (dalej).
 */
function planFlurry(ctx: AttackPlanContext): BossAttackPlan {
  const flurry = required(ctx.definition.flurry, BossAttackKind.Flurry, ctx);
  const firstImpactAt = ctx.now + telegraph(ctx, flurry.telegraphMs);
  const count = flurry.count + (ctx.enraged ? 2 : 0);
  const dir = towardTarget(ctx);
  const strikes: AreaStrike[] = Array.from({ length: count }, (_, i) => {
    const d = flurry.startDistance + i * flurry.step;
    return {
      center: { x: ctx.self.x + dir.x * d, y: ctx.self.y + dir.y * d },
      radius: flurry.radius,
      telegraphStartAt: ctx.now + i * flurry.intervalMs,
      impactAt: firstImpactAt + i * flurry.intervalMs,
      damage: flurry.damage,
      knockback: flurry.knockback,
    };
  });
  const lastImpactAt = strikes.at(-1)?.impactAt ?? firstImpactAt;
  return { kind: BossAttackKind.Flurry, strikes, bursts: [], spawns: [], webs: [], leap: null, throws: [], endsAt: lastImpactAt + flurry.recoveryMs };
}

/**
 * Rzut kokonem (Król): kokon leci na miejsce gracza z chwili planu (strefa lądowania widoczna od razu),
 * przy lądowaniu obrażenia i paraliż. Po wściekłości dodatkowy kokon `behindDistance` za graczem
 * (w drodze ucieczki, jak sieć Matki Pająków).
 */
function planCocoonThrow(ctx: AttackPlanContext): BossAttackPlan {
  const def = required(ctx.definition.cocoonThrow, BossAttackKind.CocoonThrow, ctx);
  const launchAt = ctx.now + telegraph(ctx, def.telegraphMs);
  const landAt = launchAt + def.flightMs;
  const dir = towardTarget(ctx);
  const count = def.count + (ctx.enraged ? 1 : 0);
  const targets = Array.from({ length: count }, (_, i) =>
    i === 0 ? ctx.target : { x: ctx.target.x + dir.x * def.behindDistance, y: ctx.target.y + dir.y * def.behindDistance },
  );
  const throws: ThrownObject[] = targets.map((to) => ({ from: ctx.self, to, launchAt, landAt }));
  const strikes: AreaStrike[] = targets.map((center) => ({
    center,
    radius: def.radius,
    telegraphStartAt: ctx.now,
    impactAt: landAt,
    damage: def.damage,
    knockback: def.knockback,
    status: { paralysis: def.paralysis },
  }));
  return { kind: BossAttackKind.CocoonThrow, strikes, bursts: [], spawns: [], webs: [], leap: null, throws, endsAt: landAt + def.recoveryMs };
}

/**
 * Wysyp grzybni (Król): pierwszy płat pod graczem, kolejne w losowych miejscach `ring` px wokół niego.
 * Płaty to ten sam mechanizm co sieć Matki Pająków (rośnie, leży, spowalnia), ale bez lotu i z trucizną.
 * Po wściekłości jeden płat więcej.
 */
function planBloom(ctx: AttackPlanContext): BossAttackPlan {
  const bloom = required(ctx.definition.bloom, BossAttackKind.Bloom, ctx);
  const landAt = ctx.now + telegraph(ctx, bloom.telegraphMs);
  const count = bloom.count + (ctx.enraged ? 1 : 0);
  const webs: WebShot[] = Array.from({ length: count }, (_, i) => {
    const angle = ctx.rng.next() * Math.PI * 2;
    const dist = i === 0 ? 0 : bloom.ring.min + ctx.rng.next() * (bloom.ring.max - bloom.ring.min);
    const to = { x: ctx.target.x + Math.cos(angle) * dist, y: ctx.target.y + Math.sin(angle) * dist };
    return {
      from: to,
      to,
      telegraphStartAt: ctx.now,
      launchAt: landAt,
      landAt,
      startRadius: bloom.startRadius,
      maxRadius: bloom.maxRadius,
      spreadMs: bloom.spreadMs,
      expiresAt: landAt + bloom.durationMs,
      slow: bloom.slow,
      look: 'mycelium',
      status: { poison: bloom.poison },
    };
  });
  return { kind: BossAttackKind.Bloom, strikes: [], bursts: [], spawns: [], webs, leap: null, throws: [], endsAt: landAt + bloom.recoveryMs };
}

/** Postęp lotu skoku (0..1); poza lotem null. */
export function leapProgress(leap: BossLeap, now: number): number | null {
  if (now < leap.launchAt || now >= leap.landAt) return null;
  return (now - leap.launchAt) / (leap.landAt - leap.launchAt);
}

/**
 * Rzut siecią: miejsce lądowania `behindDistance` za graczem na linii boss → gracz (tam, dokąd gracz
 * ucieka); kolejne sieci w wachlarzu `fanDeg` wokół tego kierunku, w tej samej odległości od gracza.
 */
function planWeb(ctx: AttackPlanContext): BossAttackPlan {
  const web = required(ctx.definition.web, BossAttackKind.Web, ctx);
  const launchAt = ctx.now + telegraph(ctx, web.telegraphMs);
  const landAt = launchAt + web.flightMs;
  const count = web.count + (ctx.enraged ? 1 : 0);

  const dx = ctx.target.x - ctx.self.x;
  const dy = ctx.target.y - ctx.self.y;
  const away = dx === 0 && dy === 0 ? Math.PI / 2 : Math.atan2(dy, dx);
  const fan = (web.fanDeg * Math.PI) / 180;
  const webs: WebShot[] = Array.from({ length: count }, (_, i) => {
    const angle = count === 1 ? away : away - fan / 2 + (fan * i) / (count - 1);
    return {
      from: ctx.self,
      to: { x: ctx.target.x + Math.cos(angle) * web.behindDistance, y: ctx.target.y + Math.sin(angle) * web.behindDistance },
      telegraphStartAt: ctx.now,
      launchAt,
      landAt,
      startRadius: web.startRadius,
      maxRadius: web.maxRadius,
      spreadMs: web.spreadMs,
      expiresAt: landAt + web.durationMs,
      slow: web.slow,
    };
  });
  return { kind: BossAttackKind.Web, strikes: [], bursts: [], spawns: [], webs, leap: null, throws: [], endsAt: landAt + web.recoveryMs };
}

/** Promień plamy sieci w chwili `now` (0 przed wylądowaniem i po wygaśnięciu); rośnie liniowo przez `spreadMs`. */
export function webPatchRadius(web: WebShot, now: number): number {
  if (now < web.landAt || now >= web.expiresAt) return 0;
  const t = Math.min(1, (now - web.landAt) / web.spreadMs);
  return web.startRadius + (web.maxRadius - web.startRadius) * t;
}

/**
 * Czy bohater (środek postaci) stoi w plamie. Sieć i grzybnia liczą środek postaci; grzyby Pożeracza (krok 111)
 * łapią ślad stóp, jak strefy z kroku 110 — rysunek płatu kończy się na granicy zasięgu.
 */
export function isInWebPatch(web: WebShot, point: Vector2, now: number): boolean {
  const r = webPatchRadius(web, now);
  if (r <= 0) return false;
  if (web.look === 'mushrooms' || web.look === 'water' || web.look === 'sludge') return isCaughtByGroundArea(web.to, r, point);
  return Math.hypot(point.x - web.to.x, point.y - web.to.y) <= r;
}

/** Postęp lotu kłębu sieci (0..1); poza lotem null. */
export function webFlightProgress(web: WebShot, now: number): number | null {
  if (now < web.launchAt || now >= web.landAt) return null;
  return (now - web.launchAt) / (web.landAt - web.launchAt);
}

/**
 * Czas od `now` do pierwszego „wybuchu” ataku: wystrzału fali, uderzenia strefy, pierwszego cienia
 * wylęgu, rzutu sieci albo wybicia do skoku.
 * Warstwa widoku dopasowuje do niego animację ataku (np. plucie kończy się w chwili wystrzału).
 * 0, gdy plan nie ma żadnego zdarzenia albo pierwsze już minęło.
 */
export function attackLeadTimeMs(plan: BossAttackPlan, now: number): number {
  const moments = [
    ...plan.bursts.map((burst) => burst.fireAt),
    ...plan.strikes.map((strike) => strike.impactAt),
    ...plan.spawns.map((spawn) => spawn.telegraphStartAt),
    ...plan.webs.map((web) => web.launchAt),
    ...(plan.leap ? [plan.leap.launchAt] : []),
    ...plan.throws.map((thrown) => thrown.launchAt),
    ...(plan.feast ? [plan.feast.at] : []),
    ...(plan.release ? [plan.release.at] : []),
  ];
  if (moments.length === 0) return 0;
  return Math.max(0, Math.min(...moments) - now);
}
