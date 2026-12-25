import type { HeroKit } from '@/core/heroTypes';
import type { MovementIntent, Vector2 } from '@/core/types';
import type { BotKitTactics, PartnerBotConfig } from '@/config/partnerBotConfig';

/**
 * Mózg bota-partnera (krok 149, ukryty tryb `?bot=1`) — czysta logika, bez Phasera.
 * Co klatkę dostaje obraz świata (bot, gracz, cele) i zwraca te same akcje, które daje gracz z pada,
 * więc bohater bota walczy według tych samych zasad co człowiek.
 *
 * Priorytety: 1) powalony gracz — idź do niego i stój przy nim (wskrzeszanie); 2) gracz za daleko — wracaj;
 * 3) wróg w zasięgu przy graczu — walcz taktyką broni; 4) spokój — trzymaj się blisko gracza.
 * Gdy bot utknie albo zostanie daleko w tyle, prosi scenę o teleport obok gracza.
 */

/** Cel bota: wróg albo boss (środek i promień ciała). */
export interface BotTarget {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Boss (krok U9a): bot goni go po całej arenie, a nie tylko przy graczu. */
  readonly boss?: boolean;
  /** Kierunek od celu, z którego trzeba go bić (para tarcz, krok 249). */
  readonly flankDir?: Vector2;
}

/**
 * Zagrożenie do uniku (krok U11b): czerwona linia przeszywającego strzału albo pas taranu — odcinek z połową szerokości.
 * Bot w pasie odskakuje w bok (dash, gdy gotowy), jak gracz, który zna język czerwieni.
 */
export interface BotThreat {
  readonly from: Vector2;
  readonly to: Vector2;
  readonly halfWidth: number;
}

/** Miejsce, do którego bot ma iść w próbie (luka zgniatacza, kafel Memory, wyspa Zalewanej komnaty); `dash` — przeskocz dashem. */
export type BotRefuge = Vector2 & { readonly dash?: boolean };

export interface BotWorld {
  readonly now: number;
  readonly self: {
    readonly x: number;
    readonly y: number;
    readonly kit: HeroKit['kind'];
    /** Bot leży powalony — nic nie robi. */
    readonly downed: boolean;
    /** Ładunki ataku dodatkowego (PPM). */
    readonly charges: number;
    /** Pasek mocy pełny i ultimate nie trwa. */
    readonly ultimateReady: boolean;
  };
  readonly leader: { readonly x: number; readonly y: number; readonly downed: boolean };
  readonly targets: readonly BotTarget[];
  /** Czy bot widzi punkt po prostej (mury zasłaniają). */
  readonly canSee: (from: Vector2, to: Vector2) => boolean;
  /** Najbliższy punkt drogi do celu po kaflach; null — brak drogi. */
  readonly navigate: (from: Vector2, to: Vector2) => Vector2 | null;
  /** Ataki kary wymierzone teraz w drużynę (krok U11b); brak — bez uników. */
  readonly threats?: readonly BotThreat[];
  /** Luka w ścianach ołtarza zgniatacza (krok 193): punkt schronienia, gdy ściany się zbliżają; brak — null. */
  readonly refuge?: BotRefuge | null;
}

/** Akcje bohatera — ten sam kształt co `PlayerActions` gracza. */
export interface BotActions {
  readonly move: MovementIntent;
  readonly aim: Vector2;
  readonly attack: boolean;
  readonly dash: boolean;
  readonly shoot: boolean;
  readonly interact: boolean;
  readonly ultimate: boolean;
}

/** Co bot akurat robi — do diagnostyki i testów. */
export type BotMode = 'downed' | 'shelter' | 'dodge' | 'revive' | 'regroup' | 'fight' | 'follow';

export interface BotDecision {
  readonly actions: BotActions;
  readonly mode: BotMode;
  /** Prośba o teleport obok gracza (utknięcie albo zostanie w tyle); null — bez teleportu. */
  readonly warp: Vector2 | null;
}

const ZERO: MovementIntent = { x: 0, y: 0 };
const dist = (a: Vector2, b: Vector2): number => Math.hypot(a.x - b.x, a.y - b.y);

function towards(from: Vector2, to: Vector2): MovementIntent {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length < 1 ? ZERO : { x: dx / length, y: dy / length };
}

/**
 * Kierunek uniku z pasa zagrożenia (krok U11b): prostopadle do odcinka, na stronę, po której bot już stoi
 * (dokładnie na osi — w lewo względem kierunku ataku). Null — bot poza wszystkimi pasami.
 */
export function dodgeDirection(here: Vector2, threats: readonly BotThreat[], marginPx: number): MovementIntent | null {
  for (const threat of threats) {
    const dx = threat.to.x - threat.from.x;
    const dy = threat.to.y - threat.from.y;
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq < 1) continue;
    const t = Math.max(0, Math.min(1, ((here.x - threat.from.x) * dx + (here.y - threat.from.y) * dy) / lengthSq));
    const px = threat.from.x + dx * t;
    const py = threat.from.y + dy * t;
    if (Math.hypot(here.x - px, here.y - py) > threat.halfWidth + marginPx) continue;
    const length = Math.sqrt(lengthSq);
    const nx = -dy / length;
    const ny = dx / length;
    const side = (here.x - px) * nx + (here.y - py) * ny;
    return side >= 0 ? { x: nx, y: ny } : { x: -nx, y: -ny };
  }
  return null;
}

export class PartnerBotBrain {
  private lastDashAt = Number.NEGATIVE_INFINITY;
  /** Od kiedy bot jest dalej od gracza niż `warpDistancePx`; null — jest blisko. */
  private farSince: number | null = null;
  /** Punkt kontrolny utknięcia: gdzie bot był, gdy zaczął chcieć iść. */
  private stuckProbe: { readonly at: Vector2; readonly since: number } | null = null;
  /** Droga liczona co `repathMs`, żeby BFS nie szedł co klatkę. */
  private route: { readonly goal: Vector2; readonly waypoint: Vector2 | null; readonly at: number } | null = null;
  private lastAim: Vector2 | null = null;

  constructor(private readonly config: PartnerBotConfig) {}

  decide(world: BotWorld): BotDecision {
    const { self, leader, now } = world;
    const here: Vector2 = { x: self.x, y: self.y };
    if (self.downed) {
      this.reset();
      return { actions: this.idle(here), mode: 'downed', warp: null };
    }

    if (world.refuge) {
      // Ściany ołtarza zgniatacza jadą (krok 193): bot chowa się w luce i tam stoi — nic nie walczy w tym pokoju.
      this.route = null;
      const gap = dist(here, world.refuge);
      // Zalewana komnata (krok 197): schronienie może kazać przeskoczyć dashem na następną wyspę — do odnowienia dasha bot stoi.
      const hop = world.refuge.dash === true;
      const hopReady = now - this.lastDashAt >= this.config.refugeDashCooldownMs;
      const move = gap > 6 && (!hop || hopReady) ? towards(here, world.refuge) : ZERO;
      const dash = hop && hopReady && move !== ZERO;
      if (dash) this.lastDashAt = now;
      return { actions: { ...this.idle(here), move, dash, aim: world.refuge }, mode: 'shelter', warp: null };
    }

    const leaderAt: Vector2 = { x: leader.x, y: leader.y };
    const toLeader = dist(here, leaderAt);
    const tactics: BotKitTactics = this.config.tactics[self.kit];
    const target = this.pickTarget(world, here, leaderAt);
    // Krok U9a: w walce z bossem drużyna rozchodzi się po arenie — bot nie wraca do gracza co chwilę.
    const bossFight = world.targets.some((t) => t.boss === true);
    const followMaxPx = bossFight ? this.config.boss.followMaxPx : this.config.followMaxPx;

    let mode: BotMode;
    let move: MovementIntent = ZERO;
    let attack = false;
    let shoot = false;
    let dash = false;
    let aim: Vector2 = this.lastAim ?? leaderAt;

    const dodge = dodgeDirection(here, world.threats ?? [], this.config.dodgeMarginPx);
    if (dodge) {
      // Czerwony znaczy uciekaj (krok U11b): unik ma pierwszeństwo przed wszystkim, także przed wskrzeszaniem.
      mode = 'dodge';
      move = dodge;
      dash = this.dashReady(now);
    } else if (leader.downed) {
      mode = 'revive';
      if (toLeader > this.config.reviveStandPx) move = this.walk(world, here, leaderAt);
    } else if (toLeader > followMaxPx) {
      mode = 'regroup';
      move = this.walk(world, here, leaderAt);
      dash = toLeader > this.config.catchUpDashPx && world.canSee(here, leaderAt) && this.dashReady(now);
    } else if (target) {
      mode = 'fight';
      const gap = dist(here, target) - target.radius;
      const stand = target.flankDir && {
        x: target.x + target.flankDir.x * (target.radius + tactics.preferredRangePx),
        y: target.y + target.flankDir.y * (target.radius + tactics.preferredRangePx),
      };
      if (stand) {
        if (dist(here, stand) > this.config.flankSlackPx) move = this.walk(world, here, stand);
      } else if (gap > tactics.preferredRangePx) move = this.walk(world, here, target);
      else if (gap < tactics.retreatBelowPx) move = towards(target, here);
      dash = tactics.panicDashPx > 0 && gap < tactics.panicDashPx && this.dashReady(now);
    } else {
      mode = 'follow';
      if (toLeader > this.config.followIdlePx) move = this.walk(world, here, leaderAt);
    }

    // Bot strzela i bije zawsze, gdy ma cel w zasięgu — także wracając do gracza i stojąc przy powalonym.
    if (target) {
      const gap = dist(here, target) - target.radius;
      aim = { x: target.x, y: target.y };
      attack = gap <= tactics.attackRangePx;
      shoot = tactics.shootRangePx > 0 && self.charges > 0 && gap <= tactics.shootRangePx && gap > tactics.attackRangePx * 0.5;
    } else if (move !== ZERO) {
      aim = { x: here.x + move.x * 64, y: here.y + move.y * 64 };
    }
    // Odskok: dash w kierunku ruchu (od celu), doganianie: do gracza.
    if (dash && move === ZERO) dash = false;
    if (dash) this.lastDashAt = now;
    this.lastAim = aim;

    const ultimate = self.ultimateReady && target !== null && this.ultimateWorthIt(world, here, tactics);
    const warpDistancePx = bossFight ? this.config.boss.warpDistancePx : this.config.warpDistancePx;
    const warp = this.warpCheck(now, here, leaderAt, toLeader, move !== ZERO, warpDistancePx);
    return { actions: { move, aim, attack, dash, shoot, interact: false, ultimate }, mode, warp };
  }

  /**
   * Najbliższy widoczny cel w zasięgu bota i blisko gracza. Boss (krok U9a) — z dalszego zasięgu i bez względu
   * na odległość od gracza: łucznik i Czarodziejka-bot wcześniej prawie nie bili latającej Wiedźmy.
   */
  private pickTarget(world: BotWorld, here: Vector2, leaderAt: Vector2): BotTarget | null {
    let best: BotTarget | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const target of world.targets) {
      const d = dist(here, target) - target.radius;
      const boss = target.boss === true;
      if (d > (boss ? this.config.boss.engageRangePx : this.config.engageRangePx) || d >= bestDistance) continue;
      if (!boss && dist(leaderAt, target) - target.radius > this.config.engageLeaderRangePx) continue;
      if (!world.canSee(here, target)) continue;
      best = target;
      bestDistance = d;
    }
    return best;
  }

  private ultimateWorthIt(world: BotWorld, here: Vector2, tactics: BotKitTactics): boolean {
    const crowd = world.targets.filter((t) => dist(here, t) <= this.config.ultimateCrowdPx).length;
    if (crowd >= this.config.ultimateCrowd) return true;
    return world.targets.some((t) => t.radius >= this.config.ultimateBossRadiusPx && dist(here, t) - t.radius <= tactics.attackRangePx);
  }

  /** Kierunek ruchu do punktu po drodze z kafli (przeliczanej co `repathMs` albo po zmianie celu). */
  private walk(world: BotWorld, here: Vector2, goal: Vector2): MovementIntent {
    const route = this.route;
    const fresh = route && world.now - route.at < this.config.repathMs && dist(route.goal, goal) < 16;
    let waypoint = fresh ? route.waypoint : world.navigate(here, goal);
    if (!fresh) this.route = { goal, waypoint, at: world.now };
    // Doszedł do punktu drogi przed przeliczeniem — bierzemy następny od razu.
    if (waypoint && dist(here, waypoint) < 4 && dist(waypoint, goal) > 4) {
      waypoint = world.navigate(here, goal);
      this.route = { goal, waypoint, at: world.now };
    }
    return towards(here, waypoint ?? goal);
  }

  private dashReady(now: number): boolean {
    return now - this.lastDashAt >= this.config.dashCooldownMs;
  }

  /** Teleport obok gracza, gdy bot długo jest daleko albo chce iść, a stoi w miejscu. */
  private warpCheck(now: number, here: Vector2, leaderAt: Vector2, toLeader: number, moving: boolean, warpDistancePx: number): Vector2 | null {
    this.farSince = toLeader > warpDistancePx ? (this.farSince ?? now) : null;
    if (!moving) this.stuckProbe = null;
    else if (!this.stuckProbe || dist(here, this.stuckProbe.at) > this.config.stuckMovePx) this.stuckProbe = { at: here, since: now };
    const lagging = this.farSince !== null && now - this.farSince >= this.config.warpAfterMs;
    const stuck = this.stuckProbe !== null && now - this.stuckProbe.since >= this.config.stuckMs && toLeader > this.config.followIdlePx;
    if (!lagging && !stuck) return null;
    this.reset();
    return leaderAt;
  }

  private idle(here: Vector2): BotActions {
    return { move: ZERO, aim: this.lastAim ?? here, attack: false, dash: false, shoot: false, interact: false, ultimate: false };
  }

  private reset(): void {
    this.farSince = null;
    this.stuckProbe = null;
    this.route = null;
  }
}
