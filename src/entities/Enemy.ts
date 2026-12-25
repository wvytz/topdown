import { SoundCue, sound } from '@/audio/SoundBoard';
import { combatFeel } from '@/effects/CombatFeel';
import { executeDamage } from '@/systems/Relics';
import Phaser from 'phaser';
import { COOP_CONFIG } from '@/config/coopConfig';
import { comboDamage } from '@/systems/CoopCombo';
import { comboFlash } from '@/effects/ComboFx';
import type {
  BroodAttackDefinition,
  DamageResult,
  EnemyDefinition,
  Hit,
  LobAttackDefinition,
  MeleeAttackDefinition,
  PounceAttackDefinition,
  ProjectileAttackDefinition,
} from '@/core/combatTypes';
import { AttackPhase, EliteAffix, EnemyAttackKind, EnemyState } from '@/core/combatTypes';
import type { Vector2 } from '@/core/types';
import { EnemyBrain } from '@/ai/EnemyBrain';
import { ENEMY_KNOCKBACK_TAKEN, ENEMY_STATUS_RESISTANCE, ENEMY_VIEW_RULE } from '@/config/combatConfig';
import { AttackCycle } from '@/systems/AttackCycle';
import { Health } from '@/systems/Health';
import { StatusEffects } from '@/systems/StatusEffects';
import { Timer } from '@/systems/Timer';
import { pounceDurationMs, pounceLanding } from '@/systems/HellAttacks';
import { statusTint } from '@/effects/statusTints';
import { ALPHA_SCALE_KEY, LIGHT_VISIBILITY_KEY } from '@/effects/EnemyVisibility';
import type { EnemyVisual } from '@/config/spriteConfig';
import { ENEMY_VISUALS, SPRITE_SHEETS } from '@/config/spriteConfig';
import { DirectionalAnimator } from '@/entities/DirectionalAnimator';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { attachGroundShadow } from '@/effects/GroundShadow';
import { ELITE_CONFIG } from '@/config/eliteConfig';
import { GHOST_VISUAL } from '@/config/spriteConfig';
import { attachEctoplasm } from '@/effects/Ectoplasm';
import { isPhased } from '@/systems/Ambush';
import { isShielded, turnToward } from '@/systems/Shield';
import { TwinShield, TwinStrike, type TwinHold } from '@/systems/TwinShield';
import { twinShieldBreak, twinShieldText } from '@/effects/TwinShieldFx';
import { TWIN_SHIELD_VISUAL } from '@/config/coopConfig';
import type { ShieldChargeConfig } from '@/systems/ShieldCharge';
import { ChargeOutcome, ChargePhase, ShieldCharge } from '@/systems/ShieldCharge';
import type { Lurk } from '@/systems/Lurk';
import { JellyPhase, JellyState } from '@/systems/Jelly';
import { JELLY_VISUAL } from '@/config/spriteConfig';
import { LURKER_CONFIG } from '@/config/lurkerConfig';
import { AttackWeight } from '@/core/combatWeightTypes';
import { COMBAT_WEIGHT_CONFIG } from '@/config/combatWeightConfig';
import { enemyAttackWeight, hasWindupMark } from '@/systems/AttackWeight';
import { type UiText, uiText } from '@/ui/UiText';
import { STATUS_ICON_VISUAL } from '@/config/statusIconConfig';

/** Wykonawca ataków — encja decyduje *kiedy*, a menedżer rozstrzyga *kogo* trafia. */
export interface EnemyAttackHandler {
  meleeStrike(enemy: Enemy, attack: MeleeAttackDefinition): void;
  fireProjectile(enemy: Enemy, attack: ProjectileAttackDefinition, target: Vector2): void;
  /** Skok ogara (krok 41d): czy w tej klatce trafił gracza (raz na skok). */
  pounceHit(enemy: Enemy, attack: PounceAttackDefinition): boolean;
  /** Smuga żaru na odcinku toru skoku pokonanym od poprzedniej klatki. */
  pounceTrail(enemy: Enemy, attack: PounceAttackDefinition, from: Vector2, to: Vector2): void;
  /** Rzut łukiem kultysty (krok 41d) w miejsce gracza z chwili rzutu. */
  lobBomb(enemy: Enemy, attack: LobAttackDefinition, target: Vector2): void;
  /** Szarża Tarczownika (krok 99): czy w tej klatce trafiła gracza (raz na szarżę). */
  chargeHit(enemy: Enemy, charge: ShieldChargeConfig): boolean;
  /** Tarczownik wbił się w ścianę — efekt uderzenia. */
  chargeWall(enemy: Enemy): void;
  /** Gniazdownik (krok 122): ile stworków może teraz wypluć (0 = nie zaczyna zamachu). */
  broodCapacity(enemy: Enemy, attack: BroodAttackDefinition): number;
  /** Wylęg po zamachu: stworki wachlarzem w stronę celu. */
  brood(enemy: Enemy, attack: BroodAttackDefinition, target: Vector2): void;
}

/** Skok w toku: tor, czas i to, czy już trafił. */
interface PounceFlight {
  readonly attack: PounceAttackDefinition;
  readonly to: Vector2;
  readonly endAt: number;
  hit: boolean;
  /** Miejsce ostatniego kawałka smugi. */
  trailFrom: Vector2;
}

export interface EnemyPerception {
  readonly target: Vector2;
  readonly canSeeTarget: boolean;
  /** Kraty odcięły cel (krok 132): wróg idzie tu i czeka, bez ataków. */
  readonly holdAt?: Vector2 | null;
  /** Mnożnik chodu, np. zryw po podniesieniu krat (krok 132). */
  readonly speedMultiplier?: number;
  /** Krok 152: droga omijająca rogi muru (punkt pośredni do celu). */
  readonly route?: ((from: Vector2, goal: Vector2) => Vector2) | undefined;
}

const HIT_STUN_MS = 150;
const HIT_FLASH_MS = 80;
const WINDUP_TINT = 0xffb347;
const BLOCKED_FLASH_TINT = 0x8a90a0;
/** Tarczownik ogłuszony po wbiciu w ścianę (krok 99) — chłodny, „przygaszony” odcień. */
const CHARGE_STUN_TINT = 0x8fa8ff;
/** Czyhacz w zadyszce po serii (krok 123) — przygaszony, jak zmęczony. */
const BREATHER_TINT = 0xb0a8a0;

/** Doskok Czyhacza z kryjówki (krok 123): prosto w strefę lądowania; obrażenia zadaje menedżer w chwili lądowania. */
interface LurkLeap {
  readonly to: Vector2;
  readonly speed: number;
  readonly startAt: number;
  readonly endAt: number;
}

export class Enemy extends Phaser.Physics.Arcade.Sprite {
  readonly definition: EnemyDefinition;
  readonly health: Health;

  private readonly brain: EnemyBrain;
  private readonly attackCycle: AttackCycle;
  private readonly hitStun = new Timer();
  private readonly hitFlash = new Timer();
  readonly status = new StatusEffects(ENEMY_STATUS_RESISTANCE);
  private readonly visual: EnemyVisual;
  private readonly animator: DirectionalAnimator;
  /** Ogar: cel skoku zapamiętany na początku zamachu (telegraf: linia do niego). */
  private pounceAim: Vector2 | null = null;
  private pounce: PounceFlight | null = null;
  /** Postój po chybionym skoku — okno na kontrę. */
  private readonly pounceRecovery = new Timer();
  /** Tarczownik (elita, krok 42): kąt tarczy, obracanej powoli w stronę gracza. */
  private shieldFacing = Math.PI / 2;
  /** Szarża Tarczownika (krok 99) zamiast skoku; null bez tarczy. */
  private readonly charge: ShieldCharge | null;
  /** Tarczownik po ciosie tarczą (krok 113): opuszczona tarcza — okno na pełne combo. */
  private readonly guardDown = new Timer();
  private lastTickAt: number | null = null;
  /** Ostatnie trafienie przyjęte na tarczę — błysk w kolorze stali zamiast bieli. */
  private lastHitBlocked = false;
  /** Para tarcz (krok 249, co-op); null bez tej cechy. */
  private readonly twin: TwinShield | null;
  /** Partner leży — samotny bohater nie ma jak zajść z dwóch stron, więc tarcze opadają (ustawia menedżer). */
  partnerDown = false;
  private twinHinted = false;
  /** Galareta (krok 246): śpi płasko do wejścia w nią albo ciosu; null u innych wrogów. */
  private readonly jelly: JellyState | null;
  /** Czyhacz (krok 123): kryjówka (null u innych wrogów), doskok i ogłuszenie po wywabieniu trafieniem. */
  readonly lurk: Lurk | null;
  private leap: LurkLeap | null = null;
  private readonly lurkStun = new Timer();
  /** Atak kary (krok U11a): wroga prowadzi `PunishManager` — własne AI i ataki stoją. */
  private seizedTint: number | null = null;
  /** Krok U11b: waga ataku — ciężki zamach dostaje pomarańczowe „!” nad głową. */
  readonly attackWeight: AttackWeight;
  private weightMark: UiText | null = null;

  /** Upiór (krok 49): przesunięcie fazy przenikania i koniec wynurzania (do tej chwili nietykalny i bierny). */
  private readonly phaseOffsetMs: number;
  private riseUntil: number;
  /** Eteryczna strzała w locie (krok 183): cielesna do tej chwili, mimo przenikania. */
  private solidUntil = 0;
  private readonly riseStart: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    definition: EnemyDefinition,
    options: { readonly phaseOffsetMs?: number; readonly riseMs?: number; readonly lurk?: Lurk } = {},
  ) {
    super(scene, x, y, SPRITE_SHEETS[ENEMY_VISUALS[definition.variant].sheet].key);
    this.definition = definition;
    this.health = new Health(definition.maxHp);
    this.brain = new EnemyBrain(definition.behaviour, definition.attack.range, ENEMY_VIEW_RULE);
    const series = definition.attack.kind === EnemyAttackKind.Melee ? definition.attack.series : undefined;
    this.attackCycle = new AttackCycle(definition.attack.windupMs, definition.attack.cooldownMs, series);
    this.charge = definition.affixes?.includes(EliteAffix.Shielded) ? new ShieldCharge(ELITE_CONFIG.shield.charge) : null;
    this.twin = definition.affixes?.includes(EliteAffix.TwinShield) ? new TwinShield(ELITE_CONFIG.twin) : null;
    this.attackWeight = enemyAttackWeight(definition);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Klatka 48×48 z postacią pośrodku — okrągłe ciało o promieniu z definicji, wyśrodkowane.
    this.setCircle(definition.radius, this.width / 2 - definition.radius, this.height / 2 - definition.radius);
    this.setDepth(RENDER_DEPTH.enemy);
    this.visual = ENEMY_VISUALS[definition.variant];
    this.animator = new DirectionalAnimator(this, this.visual.sheet);
    if (this.visual.groundShadow) attachGroundShadow(this, this.visual.groundShadow);
    this.animator.play(this.visual.idle ?? this.visual.move);
    this.jelly = definition.engulf ? new JellyState(definition.engulf.wakeMs) : null;
    // Śpiąca galareta leży na posadzce — pod postaciami i łupami.
    if (this.jelly) {
      this.setDepth(JELLY_VISUAL.dormantDepth);
      this.animator.play(JELLY_VISUAL.sleep);
    }
    this.phaseOffsetMs = options.phaseOffsetMs ?? 0;
    this.riseStart = scene.time.now;
    this.riseUntil = scene.time.now + (options.riseMs ?? 0);
    // Upiór świeci nad mrokiem (zasadzka przyciemnia światło).
    if (this.visual.aboveDarkness) this.setDepth(RENDER_DEPTH.darkness + 0.1);
    // Duchy świecą ektoplazmą (krok 183a).
    if (definition.phasing) attachEctoplasm(this);
    // Czyhacz w kryjówce: niewidoczny i nieruchomy (inni wrogowie go nie przepchną); trafienie w kryjówkę go wywabia.
    this.lurk = options.lurk ?? null;
    if (this.lurk) {
      this.setVisible(false);
      (this.body as Phaser.Physics.Arcade.Body).setImmovable(true);
    }
  }

  /** Galareta (krok 246), której nikt jeszcze nie obudził. */
  get isDormant(): boolean {
    return this.jelly?.isDormant ?? false;
  }

  /** Budzi galaretę: wypiętrza się (chwilę nie bije) i staje się zwykłym wrogiem. Inni wrogowie — nic. */
  wake(now: number): void {
    if (!this.jelly?.wake(now)) return;
    this.setDepth(RENDER_DEPTH.enemy);
    this.animator.play(JELLY_VISUAL.rise, this.definition.engulf!.wakeMs);
    sound.play(SoundCue.Brood, this);
  }

  /** Bohater w środku galarety: rysujemy ją nad nim i półprzezroczyście — widać, że w niej ugrzązł. */
  setEngulfing(inside: boolean): void {
    if (!this.jelly || this.jelly.isDormant) return;
    const scale = inside ? JELLY_VISUAL.engulfAlpha : 1;
    this.setDepth(inside ? JELLY_VISUAL.engulfDepth : RENDER_DEPTH.enemy);
    // Mnożnik dla widoczności w mroku (`EnemyVisibility`), która co klatkę nadaje alfę.
    const light = (this.getData(LIGHT_VISIBILITY_KEY) as number | undefined) ?? 1;
    this.setData(ALPHA_SCALE_KEY, scale).setAlpha(light * scale);
  }

  /**
   * Ciężki cios bohatera (Passa III, krok U11b): wróg w zamachu traci zamach i stoi ogłuszony.
   * Skoku, szarży i doskoku w locie nie da się przerwać. Zwraca true, gdy zamach przepadł.
   */
  stagger(now: number, stunMs: number): boolean {
    if (this.isDead || this.seizedTint !== null || this.pounce || this.leap || !this.attackCycle.isWindingUp(now)) return false;
    this.attackCycle.interrupt();
    this.pounceAim = null;
    this.status.apply({ stun: { durationMs: stunMs } }, now);
    return true;
  }

  /** Czy „!” wisiało w poprzedniej klatce — dźwięk gra tylko na początku zamachu (krok U9d). */
  private weightMarkShown = false;

  /** Znak wagi w zamachu (krok U11b): pomarańczowe „!” nad głową w ciężkim zamachu, miga; poza zamachem ukryty. */
  private updateWeightMark(now: number): void {
    if (!hasWindupMark(this.attackWeight)) return;
    const charging = this.charge?.phase(now) === ChargePhase.Windup;
    const show = this.active && this.visible && !this.isDead && this.seizedTint === null && (this.attackCycle.isWindingUp(now) || charging);
    if (!show) {
      this.weightMark?.setVisible(false);
      this.weightMarkShown = false;
      return;
    }
    // Krok U9d: początek ciężkiego zamachu słychać (raz na zamach).
    if (!this.weightMarkShown) sound.play(SoundCue.HeavyWindup, this);
    this.weightMarkShown = true;
    const { marks } = COMBAT_WEIGHT_CONFIG;
    if (!this.weightMark) {
      this.weightMark = uiText(this.scene, this.x, this.y, marks.heavyText, { color: marks.heavyCss, size: 2 })
        .setOrigin(0.5, 1)
        .setDepth(RENDER_DEPTH.worldText);
      this.once(Phaser.GameObjects.Events.DESTROY, () => this.weightMark?.destroy());
    }
    // Nad głową, ponad nazwą i ikonami elity (te stoją tuż nad ciałem).
    this.weightMark
      .setVisible(Math.floor(now / marks.blinkMs) % 2 === 0)
      .setPosition(Math.round(this.x), Math.round(this.y - this.definition.radius - marks.raisePx - (this.isElite ? STATUS_ICON_VISUAL.eliteRowPx : 0)));
  }

  protected override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.updateWeightMark(time);
  }

  /** Atak kary (krok U11a): przejęcie wroga — przerwany zamach przepada, AI stoi do `release`. */
  seize(tint: number): void {
    this.seizedTint = tint;
    this.attackCycle.interrupt();
    this.pounceAim = null;
  }

  release(): void {
    this.seizedTint = null;
    this.setVelocity(0, 0);
    this.updateTint(this.scene.time.now);
  }

  get isSeized(): boolean {
    return this.seizedTint !== null;
  }

  /**
   * Czy wróg może teraz przejść w atak kary: żywy, poza kryjówką, doskokiem, skokiem, szarżą, ogłuszeniem
   * i wynurzaniem, cielesny i nie Tarczownik (ma własną szarżę).
   */
  canBeSeized(now: number): boolean {
    return (
      !this.isDead &&
      this.active &&
      !this.isLurking &&
      !this.leap &&
      !this.pounce &&
      this.charge === null &&
      now >= this.riseUntil &&
      !this.isIntangible(now) &&
      !this.status.isStunned(now) &&
      !this.lurkStun.isActive(now) &&
      this.seizedTint === null
    );
  }

  /** Poza wroga w ataku kary: zamach (stoi przodem do celu) albo bieg taranu. */
  punishPose(direction: Vector2, running: boolean): void {
    this.animator.face(direction);
    if (running) this.animator.play(this.visual.move);
    else this.animator.play(this.visual.attack ?? this.visual.idle ?? this.visual.move);
  }

  /** Czyhacz jeszcze w kryjówce (także przy ostrzeżeniu) — nie celujemy w niego automatycznie. */
  /** Wróg ściga albo atakuje (nie stoi bezczynnie). */
  get isAlert(): boolean {
    return this.brain.currentState !== EnemyState.Idle;
  }

  get isLurking(): boolean {
    return this.lurk?.isHiding ?? false;
  }

  /** Doskok z kryjówki (krok 123) w strefę lądowania. */
  leapFromDen(to: Vector2, now: number): void {
    this.revealFromDen();
    const { speed } = LURKER_CONFIG.leap;
    this.leap = { to, speed, startAt: now, endAt: now + pounceDurationMs({ x: this.x, y: this.y }, to, speed) };
    this.animator.face({ x: to.x - this.x, y: to.y - this.y });
  }

  /**
   * Eteryczna strzała Zaduchu (krok 183): upiór kończy majaczenie i leci prosto do `to` (jak doskok Czyhacza);
   * w locie jest cielesny — da się go rozbić. Obrażenia i rozwianie po locie prowadzi AmbushManager.
   */
  dart(to: Vector2, speed: number, now: number): void {
    this.riseUntil = Math.min(this.riseUntil, now);
    const endAt = now + pounceDurationMs({ x: this.x, y: this.y }, to, speed);
    this.leap = { to, speed, startAt: now, endAt };
    this.solidUntil = endAt + 100;
    this.setAlpha(GHOST_VISUAL.solidAlpha);
    this.animator.face({ x: to.x - this.x, y: to.y - this.y });
  }

  /** Strzała jeszcze leci (krok 183). */
  get isDarting(): boolean {
    return this.leap !== null;
  }

  private revealFromDen(): void {
    this.setVisible(true);
    (this.body as Phaser.Physics.Arcade.Body).setImmovable(false);
  }

  /** Bezcielesny (przenikanie) albo jeszcze się wynurza — wtedy nietykalny i nie atakuje. */
  isIntangible(now: number): boolean {
    if (now < this.riseUntil) return true;
    if (now < this.solidUntil) return false;
    const phasing = this.definition.phasing;
    return phasing ? isPhased(phasing, this.phaseOffsetMs, now) : false;
  }

  /** Przezroczystość upiora: wynurzanie, potem cielesny/bezcielesny. */
  private updateGhostAlpha(now: number): void {
    if (!this.definition.phasing) return;
    if (now < this.riseUntil) {
      const t = (now - this.riseStart) / Math.max(1, this.riseUntil - this.riseStart);
      this.setAlpha(GHOST_VISUAL.riseFromAlpha + (GHOST_VISUAL.solidAlpha - GHOST_VISUAL.riseFromAlpha) * t);
      return;
    }
    this.setAlpha(this.isIntangible(now) ? GHOST_VISUAL.phasedAlpha : GHOST_VISUAL.solidAlpha);
  }

  get radius(): number {
    return this.definition.radius;
  }

  get isDead(): boolean {
    return this.health.isDead;
  }

  /** Elita (krok 42): wróg z choć jedną cechą. */
  get isElite(): boolean {
    return (this.definition.affixes?.length ?? 0) > 0;
  }

  hasAffix(affix: EliteAffix): boolean {
    return this.definition.affixes?.includes(affix) ?? false;
  }

  /** Kąt tarczy Tarczownika (radiany) albo null bez tarczy. */
  get shieldAngle(): number | null {
    return this.hasAffix(EliteAffix.Shielded) && !this.isShieldLowered(this.scene.time.now) ? this.shieldFacing : null;
  }

  /** Stan pary tarcz do rysunku i bota: trzymanie albo null; `null` w całości — tarcz nie ma albo są rozbite. */
  twinShield(now: number): { readonly hold: TwinHold | null } | null {
    if (!this.twin || this.partnerDown || this.twin.isOpen(now) || this.isDead) return null;
    return { hold: this.twin.held(now) };
  }

  /** Obrażenia od podpalenia należne do `now`; śmierć od ognia wykrywa menedżer po `isDead`. */
  tickBurn(now: number): number {
    const damage = this.status.takeBurnDamage(now);
    if (damage > 0 && !this.isDead) {
      const { dealt, died } = this.health.takeDamage(damage);
      this.status.burnAuthor?.record({ damage: dealt, killed: died, combo: false });
      this.hitFlash.start(now, HIT_FLASH_MS);
      this.lastHitBlocked = false;
    }
    return damage;
  }

  /** Tor szarży Tarczownika w trakcie zamachu (telegraf); null poza nim. */
  get chargeTelegraph(): { readonly from: Vector2; readonly to: Vector2 } | null {
    if (!this.charge || this.charge.phase(this.scene.time.now) !== ChargePhase.Windup) return null;
    return this.charge.lane({ x: this.x, y: this.y });
  }

  /** Cel skoku w trakcie zamachu (do rysowania telegrafu); null poza zamachem skoku. */
  get pounceTelegraph(): Vector2 | null {
    return this.attackCycle.phase(this.scene.time.now) === AttackPhase.Windup ? this.pounceAim : null;
  }

  tick(perception: EnemyPerception, now: number, handler: EnemyAttackHandler): void {
    if (this.isDead) return;
    if (this.isLurking) {
      this.setVelocity(0, 0);
      return;
    }
    if (this.leap) {
      this.updateLeap(now);
      return;
    }
    if (this.seizedTint !== null) {
      // Atak kary: ruch i pozę nadaje PunishManager; tu tylko barwa (błysk trafienia ma pierwszeństwo).
      if (this.hitFlash.isActive(now)) this.updateTint(now);
      else this.setTint(this.seizedTint);
      return;
    }
    if (this.lurkStun.isActive(now)) {
      // Wywabiony z kryjówki trafieniem: stoi ogłuszony (odrzut z trafienia działa).
      this.attackCycle.interrupt();
      if (!this.hitStun.isActive(now)) this.setVelocity(0, 0);
      this.animator.play(this.visual.idle ?? this.visual.move);
      this.updateTint(now);
      return;
    }
    if (this.jelly && this.jelly.phase(now) !== JellyPhase.Awake) {
      this.setVelocity(0, 0);
      this.animator.play(this.jelly.isDormant ? JELLY_VISUAL.sleep : JELLY_VISUAL.rise);
      this.updateTint(now);
      return;
    }
    this.turnShield(perception, now);
    this.updateGhostAlpha(now);
    if (now < this.riseUntil) {
      this.setVelocity(0, 0);
      return;
    }
    // Bezcielesny upiór dalej płynie do gracza, ale nie atakuje (przerwany zamach przepada).
    if (this.isIntangible(now)) {
      this.attackCycle.interrupt();
      const speed = this.definition.moveSpeed * this.status.speedMultiplier(now);
      const dx = perception.target.x - this.x;
      const dy = perception.target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      this.setVelocity((dx / d) * speed, (dy / d) * speed);
      this.animator.face({ x: dx, y: dy });
      this.animator.play(this.visual.move);
      this.updateTint(now);
      return;
    }
    if (this.pounce) {
      this.updatePounce(now, handler);
      return;
    }
    // Pod kratą (krok 132) szarża nie rusza; rozpoczętą kończy.
    const holdAt = perception.holdAt ?? null;
    if (this.charge && (!holdAt || this.charge.isBusy(now)) && this.updateCharge(this.charge, perception, now, handler)) return;
    if (this.guardDown.isActive(now)) {
      // Opuszczona tarcza: stoi (odrzut z trafienia działa) i nie zaczyna ataku.
      if (!this.hitStun.isActive(now)) this.setVelocity(0, 0);
      this.animator.play(this.visual.idle ?? this.visual.move);
      this.updateTint(now);
      return;
    }
    if (this.pounceRecovery.isActive(now)) {
      this.setVelocity(0, 0);
      if (this.visual.land) this.animator.play(this.visual.land);
      this.updateTint(now);
      return;
    }

    if (this.status.isStunned(now)) {
      this.attackCycle.interrupt();
      if (!this.hitStun.isActive(now)) this.setVelocity(0, 0);
      this.updateTint(now);
      return;
    }

    if (this.hitStun.isActive(now)) {
      this.updateTint(now);
      return; // odrzut po trafieniu — prędkość nadana w takeHit
    }

    if (this.attackCycle.isBreathing(now)) {
      // Zadyszka po serii ciosów (krok 123): stoi — okno na kontrę.
      this.setVelocity(0, 0);
      this.animator.play(this.visual.idle ?? this.visual.move);
      this.updateTint(now);
      return;
    }

    if (holdAt) {
      this.waitAtGate(holdAt, perception, now);
      return;
    }

    const decision = this.brain.think({
      self: { x: this.x, y: this.y },
      target: perception.target,
      canSeeTarget: perception.canSeeTarget,
      ...(perception.route && { route: perception.route }),
      attackPhase: this.attackCycle.phase(now),
    });

    if (decision.startAttack && this.canStartAttack(handler) && this.attackCycle.tryStart(now)) {
      // Skok leci w miejsce gracza z początku zamachu — widać je przez cały telegraf.
      this.pounceAim = { x: perception.target.x, y: perception.target.y };
    }
    if (this.attackCycle.consumeRelease(now)) {
      this.releaseAttack(perception.target, handler, now);
      if (this.pounce) return;
    }

    const speed = this.definition.moveSpeed * this.status.speedMultiplier(now) * (perception.speedMultiplier ?? 1);
    this.setVelocity(decision.move.x * speed, decision.move.y * speed);
    this.updateAnimation(perception, decision.move, now);
    this.updateTint(now);
  }

  /**
   * Kraty odcięły cel (krok 132): wróg podchodzi pod kratę i stoi przodem do celu, przebierając nogami
   * (animacja chodu w miejscu — „rwie się”). Nie atakuje; zaczęty zamach przepada.
   */
  private waitAtGate(post: Vector2, perception: EnemyPerception, now: number): void {
    this.attackCycle.interrupt();
    this.brain.alert(perception.target);
    const dx = post.x - this.x;
    const dy = post.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      this.setVelocity(0, 0);
      this.animator.face({ x: perception.target.x - this.x, y: perception.target.y - this.y });
    } else {
      const speed = this.definition.moveSpeed * this.status.speedMultiplier(now);
      // Krok 152: pod kratę też drogą wokół rogów.
      const step = perception.route ? perception.route({ x: this.x, y: this.y }, post) : post;
      const sx = step.x - this.x;
      const sy = step.y - this.y;
      const sd = Math.hypot(sx, sy) || 1;
      this.setVelocity((sx / sd) * speed, (sy / sd) * speed);
      this.animator.face({ x: sx, y: sy });
    }
    this.animator.play(this.visual.move);
    this.updateTint(now);
  }

  takeHit(hit: Hit, now: number, source: Vector2): DamageResult {
    // Trafiona kryjówka (krok 123): Czyhacz wypada od razu — bez doskoku i ogłuszony (nagroda za uważność).
    if (this.lurk?.provoke()) {
      this.revealFromDen();
      this.lurkStun.start(now, LURKER_CONFIG.provokedStunMs);
    }
    this.wake(now);
    // Bezcielesny upiór: ciosy i strzały przenikają przez niego; magia Czarodziejki trafia zawsze (krok 49b).
    if (this.isIntangible(now) && !hit.magic) return { dealt: 0, died: false };
    // Tarczownik: cios od frontu przyjmuje tylko część obrażeń (wybuch z góry — całość).
    const shield = ELITE_CONFIG.shield;
    const frontBlocked =
      this.hasAffix(EliteAffix.Shielded) &&
      !hit.unblockable &&
      !this.isShieldLowered(now) &&
      isShielded(this, this.shieldFacing, shield.arcDeg, source);
    // Para tarcz (krok 249): przepuszcza ułamek, dopóki drugi bohater nie uderzy z przeciwnej strony.
    const twin = this.twin && !this.partnerDown && !hit.unblockable ? this.twin.strike(this, source, hit.credit?.seat, now) : null;
    const twinBlocked = twin === TwinStrike.Blocked;
    if (twin === TwinStrike.Broke) {
      this.attackCycle.interrupt();
      this.pounceAim = null;
      this.status.apply({ stun: { durationMs: ELITE_CONFIG.twin.stunMs } }, now);
      twinShieldBreak(this.scene, this, this.radius);
    } else if (twinBlocked && !this.twinHinted && hit.credit !== undefined) {
      this.twinHinted = true;
      twinShieldText(this.scene, this, this.radius, TWIN_SHIELD_VISUAL.hintText);
    }
    const blocked = frontBlocked || twinBlocked;
    // Krok 248 (co-op): cel spowolniony albo podpalony przez partnera obrywa mocniej.
    const combo = !blocked && hit.credit !== undefined && this.status.takeCombo(hit.credit.seat, now, COOP_CONFIG.combo.cooldownMs);
    const raw = combo ? comboDamage(hit.damage, COOP_CONFIG.combo.multiplier) : hit.damage;
    const multiplier = twinBlocked ? ELITE_CONFIG.twin.blockedMultiplier : shield.frontMultiplier;
    const dealt = blocked ? Math.max(1, Math.round(hit.damage * multiplier)) : raw;
    // Topór Kata (krok 170): trafienie, po którym zostałoby mniej niż próg HP, dobija.
    const execute = hit.status?.execute;
    const damage = execute ? executeDamage(this.health.value, this.health.max, dealt, execute.belowPct) : dealt;
    const result = this.health.takeDamage(damage);
    hit.credit?.record({ damage: result.dealt, killed: result.died, combo });
    if (combo) comboFlash(this.scene, this, this.radius);
    this.hitFlash.start(now, HIT_FLASH_MS);
    this.lastHitBlocked = blocked;
    if (!result.died) sound.play(blocked ? SoundCue.ShieldBlock : SoundCue.EnemyHit, this);
    // Krok U2: iskry trafienia nad mrokiem, ciężki cios zatrzymuje obraz (tylko obraz).
    combatFeel.hit(this, source, damage, { blocked, magic: hit.magic });
    // Skoku i szarży nie da się zatrzymać trafieniem — bez odrzutu i ogłuszenia w biegu.
    if (!this.pounce && !this.leap && this.charge?.phase(now) !== ChargePhase.Charging) {
      this.hitStun.start(now, HIT_STUN_MS);
      this.setVelocity(hit.knockback.x * ENEMY_KNOCKBACK_TAKEN, hit.knockback.y * ENEMY_KNOCKBACK_TAKEN);
    }
    this.brain.alert(source);
    // Przez parę tarcz nie przechodzą statusy — inaczej ogień z jednej strony zjadałby elitę za tarczami.
    if (!result.died && !twinBlocked) this.status.apply(hit.status, now, hit.credit);
    return result;
  }

  /** Tarcza obraca się do widocznego gracza z ograniczoną prędkością (nie w locie skoku). */
  private turnShield(perception: EnemyPerception, now: number): void {
    const dt = this.lastTickAt === null ? 0 : now - this.lastTickAt;
    this.lastTickAt = now;
    if (!this.hasAffix(EliteAffix.Shielded) || this.pounce || !perception.canSeeTarget) return;
    // W trakcie szarży (zamach, bieg, ogłuszenie, postój) i z opuszczoną tarczą stoi — okno na obejście i combo.
    if (this.charge?.isBusy(now) || this.guardDown.isActive(now)) return;
    const target = Math.atan2(perception.target.y - this.y, perception.target.x - this.x);
    const step = ((ELITE_CONFIG.shield.turnRateDegPerSec * Math.PI) / 180) * (dt / 1000);
    this.shieldFacing = turnToward(this.shieldFacing, target, step);
  }

  /**
   * Zamach: patrzy na cel i (mag) rzuca — animacja trwa dokładnie tyle co zamach.
   * Poza tym patrzy w kierunku ruchu, a stojąc — na widocznego gracza.
   */
  private updateAnimation(perception: EnemyPerception, move: Vector2, now: number): void {
    const toTarget = { x: perception.target.x - this.x, y: perception.target.y - this.y };
    const moving = move.x !== 0 || move.y !== 0;

    if (this.attackCycle.phase(now) === AttackPhase.Windup) {
      this.animator.face(toTarget);
      this.animator.play(this.visual.attack ?? this.visual.idle ?? this.visual.move, this.definition.attack.windupMs);
      return;
    }
    if (moving) this.animator.face(move);
    else if (perception.canSeeTarget) this.animator.face(toTarget);
    this.animator.play(moving ? this.visual.move : (this.visual.idle ?? this.visual.move));
  }

  /** Gniazdo bez miejsca na stworki (limit żywych albo wyczerpany zapas) nie zaczyna zamachu. */
  private canStartAttack(handler: EnemyAttackHandler): boolean {
    const attack = this.definition.attack;
    return attack.kind !== EnemyAttackKind.Brood || handler.broodCapacity(this, attack) > 0;
  }

  private releaseAttack(target: Vector2, handler: EnemyAttackHandler, now: number): void {
    const attack = this.definition.attack;
    switch (attack.kind) {
      case EnemyAttackKind.Melee:
        handler.meleeStrike(this, attack);
        if (this.hasAffix(EliteAffix.Shielded)) this.guardDown.start(now, ELITE_CONFIG.shield.guardDownMs);
        break;
      case EnemyAttackKind.Projectile:
        handler.fireProjectile(this, attack, target);
        break;
      case EnemyAttackKind.Pounce: {
        const self = { x: this.x, y: this.y };
        const to = pounceLanding(self, this.pounceAim ?? target, attack.maxDistance);
        this.pounce = { attack, to, endAt: now + pounceDurationMs(self, to, attack.speed), hit: false, trailFrom: self };
        this.pounceAim = null;
        this.animator.face({ x: to.x - self.x, y: to.y - self.y });
        break;
      }
      case EnemyAttackKind.Lob:
        handler.lobBomb(this, attack, target);
        break;
      case EnemyAttackKind.Brood:
        handler.brood(this, attack, target);
        break;
    }
  }

  /** Lot w skoku: prosto do celu; trafia raz; zostawia smugę żaru; chybienie = postój. Ściana kończy skok. */
  private updatePounce(now: number, handler: EnemyAttackHandler): void {
    const pounce = this.pounce!;
    const here = { x: this.x, y: this.y };
    const trail = pounce.attack.trail;
    if (trail && Math.hypot(here.x - pounce.trailFrom.x, here.y - pounce.trailFrom.y) >= trail.spacing) {
      handler.pounceTrail(this, pounce.attack, pounce.trailFrom, here);
      pounce.trailFrom = here;
    }
    if (!pounce.hit && handler.pounceHit(this, pounce.attack)) pounce.hit = true;
    const dx = pounce.to.x - here.x;
    const dy = pounce.to.y - here.y;
    const d = Math.hypot(dx, dy);
    const blocked = this.body instanceof Phaser.Physics.Arcade.Body && !this.body.blocked.none;
    if (now >= pounce.endAt || d < 4 || blocked) {
      this.pounce = null;
      this.setVelocity(0, 0);
      if (!pounce.hit) this.pounceRecovery.start(now, pounce.attack.missRecoveryMs);
      if (this.visual.land) this.animator.play(this.visual.land);
      this.updateTint(now);
      return;
    }
    this.setVelocity((dx / d) * pounce.attack.speed, (dy / d) * pounce.attack.speed);
    if (this.visual.leap) this.animator.play(this.visual.leap);
    this.updateTint(now);
  }

  /** Lot doskoku Czyhacza: prosto do strefy lądowania; ściana albo koniec czasu kończy lot. */
  private updateLeap(now: number): void {
    const leap = this.leap!;
    const dx = leap.to.x - this.x;
    const dy = leap.to.y - this.y;
    const d = Math.hypot(dx, dy);
    // Przy murze kryjówki ciało zaczyna „zablokowane” — ścianę liczymy dopiero po chwili lotu.
    const blocked = this.body instanceof Phaser.Physics.Arcade.Body && !this.body.blocked.none && now - leap.startAt > 80;
    if (now >= leap.endAt || d < 4 || blocked) {
      this.leap = null;
      this.brain.alert(leap.to);
      this.setVelocity(0, 0);
      this.animator.play(this.visual.move);
      this.updateTint(now);
      return;
    }
    this.setVelocity((dx / d) * leap.speed, (dy / d) * leap.speed);
    if (this.visual.leap) this.animator.play(this.visual.leap);
    this.updateTint(now);
  }

  /**
   * Szarża Tarczownika (krok 99): rusza tylko w gotowości (nie w zamachu ciosu ani ogłuszony), gdy gracz jest
   * przed tarczą w zasięgu szarży. Zwraca true, gdy szarża zajmuje wroga w tej klatce.
   */
  private updateCharge(charge: ShieldCharge, perception: EnemyPerception, now: number, handler: EnemyAttackHandler): boolean {
    if (charge.phase(now) === ChargePhase.Ready) {
      const busy =
        this.status.isStunned(now) ||
        this.hitStun.isActive(now) ||
        this.guardDown.isActive(now) ||
        this.attackCycle.phase(now) === AttackPhase.Windup;
      if (busy || !charge.canStart(now, this, perception.target, perception.canSeeTarget, this.shieldFacing)) return false;
      charge.start(now, this, perception.target);
      this.shieldFacing = Math.atan2(charge.direction.y, charge.direction.x);
    }
    const config = ELITE_CONFIG.shield.charge;
    const dir = charge.direction;
    switch (charge.phase(now)) {
      case ChargePhase.Windup:
        this.setVelocity(0, 0);
        this.animator.face(dir);
        this.animator.play(this.visual.attack ?? this.visual.idle ?? this.visual.move, config.windupMs);
        break;
      case ChargePhase.Charging: {
        const blocked = this.body instanceof Phaser.Physics.Arcade.Body && !this.body.blocked.none;
        const outcome = charge.advance(now, this, blocked);
        if (outcome === ChargeOutcome.Continue && handler.chargeHit(this, config)) charge.registerHit(now);
        if (charge.phase(now) === ChargePhase.Charging) {
          this.setVelocity(dir.x * config.speed, dir.y * config.speed);
          this.animator.face(dir);
          this.animator.play(this.visual.move);
        } else {
          this.setVelocity(0, 0);
          if (outcome === ChargeOutcome.Wall) handler.chargeWall(this);
        }
        break;
      }
      default:
        this.setVelocity(0, 0);
        this.animator.play(this.visual.idle ?? this.visual.move);
    }
    this.updateTint(now);
    return true;
  }

  /** Tarczownik bez tarczy: po ciosie tarczą (krok 113) i ogłuszony po wbiciu w ścianę. */
  private isShieldLowered(now: number): boolean {
    return this.guardDown.isActive(now) || this.charge?.phase(now) === ChargePhase.Stunned;
  }

  private updateTint(now: number): void {
    const tint = statusTint(this.status, now);
    const chargePhase = this.charge?.phase(now);
    if (this.hitFlash.isActive(now)) {
      this.setTintFill(this.lastHitBlocked ? BLOCKED_FLASH_TINT : 0xffffff);
    } else if (tint !== null) {
      this.setTint(tint);
    } else if (chargePhase === ChargePhase.Stunned || this.lurkStun.isActive(now)) {
      this.setTint(CHARGE_STUN_TINT);
    } else if (this.attackCycle.isBreathing(now)) {
      this.setTint(BREATHER_TINT);
    } else if (this.attackCycle.phase(now) === AttackPhase.Windup || chargePhase === ChargePhase.Windup) {
      this.setTint(WINDUP_TINT);
    } else {
      this.clearTint();
    }
  }
}
