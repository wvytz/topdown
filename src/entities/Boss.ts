import { SoundCue, sound } from '@/audio/SoundBoard';
import { combatFeel } from '@/effects/CombatFeel';
import Phaser from 'phaser';
import { COOP_CONFIG } from '@/config/coopConfig';
import { comboDamage } from '@/systems/CoopCombo';
import { comboFlash } from '@/effects/ComboFx';
import type { BossAttackPlan, BossDefinition, BroomSpinMotion, GrateRow } from '@/core/bossTypes';
import { BossPhase } from '@/core/bossTypes';
import { attackLeadTimeMs } from '@/ai/bossAttacks';
import { withoutBroomSpin } from '@/ai/cleanerAttacks';
import { broomSpinAngle } from '@/systems/BroomSpin';
import type { BossVisual } from '@/config/spriteConfig';
import { BOSS_VISUALS, SPRITE_SHEETS } from '@/config/spriteConfig';
import { DirectionalAnimator } from '@/entities/DirectionalAnimator';
import type { DamageResult, Hit } from '@/core/combatTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { BossBrain } from '@/ai/BossBrain';
import { Health } from '@/systems/Health';
import type { MeleeTarget } from '@/systems/MeleeResolver';
import { Timer } from '@/systems/Timer';
import { StatusEffects } from '@/systems/StatusEffects';
import { BOSS_STATUS_RESISTANCE } from '@/config/bossConfig';
import { statusTint } from '@/effects/statusTints';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { ShieldGuard, isGuardLowered, isShielded, turnToward } from '@/systems/Shield';
import { escapeCappedDamage } from '@/systems/BossEscape';

const HIT_FLASH_MS = 70;
const ENRAGE_TINT = 0xff7050;
/** Boss uciekający windą jest „na miejscu” tak blisko drzwi (px). */
const FLEE_ARRIVE_PX = 4;

/** Widok + ciało bossa. Decyzje podejmuje BossBrain; wykonanie ataków — BossFight. */
export class Boss extends Phaser.Physics.Arcade.Sprite implements MeleeTarget {
  readonly definition: BossDefinition;
  readonly health: Health;

  private readonly brain: BossBrain;
  private readonly hitFlash = new Timer();
  readonly status = new StatusEffects(BOSS_STATUS_RESISTANCE);
  private enraged = false;
  private readonly animator: DirectionalAnimator;
  readonly visual: BossVisual;
  /** Do kiedy trwa animacja ataku (plucie trzyma ostatnią klatkę do końca ataku). */
  private attackPoseUntil = -Infinity;
  /** Kierunek tarczy (radiany; Strażnik Bram, krok 41e) — obraca się do gracza z ograniczoną prędkością. */
  private shieldFacing = Math.PI / 2;
  private lastTickAt: number | null = null;
  /** Wytrzymałość tarczy (krok 74); null = tarcza niezniszczalna albo brak tarczy. */
  private readonly guard: ShieldGuard | null;
  private guardNow = 0;
  private shieldBreakPending = false;
  /** Przegrzanie drzwiczek (Palacz, krok 182): do tej chwili boss stoi. */
  private staggeredUntil = -Infinity;
  /** Koniec ostatniego ataku — od niego liczy się okno z opuszczoną tarczą (krok 113). */
  private lastAttackEndsAt = -Infinity;
  /** Ucieczka windą (krok 125): boss biegnie do windy i nie walczy. */
  private fleeing = false;
  /** Stoi i gra animację `idle` (sprzątaczka poleruje posadzkę). */
  private standingIdle = false;
  /** Osłona znaków (krok 249, co-op): póki stoją, boss nie przyjmuje obrażeń. */
  private warded = false;
  /** Poślizg na mokrej posadzce (krok 160): do kiedy i z jaką prędkością boss sunie bez sterowania. */
  private slideUntil = -Infinity;
  private slideVelocity = { x: 0, y: 0 };
  /** Wir miotły (krok 213): obrót ciała razem z ramieniem; null poza wirem. */
  private spin: BroomSpinMotion | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, definition: BossDefinition, rng: Rng) {
    super(scene, x, y, SPRITE_SHEETS[BOSS_VISUALS[definition.id].sheet].key);
    this.definition = definition;
    this.visual = BOSS_VISUALS[definition.id];
    this.health = new Health(definition.maxHp);
    // `?spin=0` (krok 213): sprzątaczki bez wiru miotły — porównanie z poprzednią walką (pomiar botem).
    const noSpin = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('spin') === '0';
    this.brain = new BossBrain(noSpin ? withoutBroomSpin(definition) : definition, rng);
    const guard = definition.shield?.guard;
    this.guard = guard ? new ShieldGuard(guard.hp, guard.breakMs) : null;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Klatka 96×96 z bossem pośrodku — okrągłe ciało o promieniu z definicji, wyśrodkowane.
    this.setCircle(definition.radius, this.width / 2 - definition.radius, this.height / 2 - definition.radius);
    // Ciężki przeciwnik: nie da się go przepchnąć ani odrzucić.
    this.setImmovable(true);
    this.setPushable(false);
    this.setDepth(RENDER_DEPTH.boss);
    this.animator = new DirectionalAnimator(this, this.visual.sheet);
    this.animator.play(this.visual.move);
  }

  get radius(): number {
    return this.definition.radius;
  }

  get isDead(): boolean {
    return this.health.isDead;
  }

  setWarded(warded: boolean): void {
    this.warded = warded;
  }

  /** Osłoniętego bossa strzały i automatyczne celowanie omijają (idą w znaki). */
  get untargetable(): boolean {
    return this.warded;
  }

  get isFighting(): boolean {
    return this.brain.currentPhase === BossPhase.Fighting;
  }

  /** Kierunek patrzenia (wiersz arkusza) — animacja śmierci zachowuje go. */
  get facing(): number {
    return this.animator.facing;
  }

  /** Kierunek tarczy (radiany) albo null, gdy boss nie ma tarczy. */
  get shieldAngle(): number | null {
    return this.definition.shield && !this.isGuardLowered(this.guardNow) ? this.shieldFacing : null;
  }

  /** Czy atak z punktu `from` trafia w tarczę (przód bossa). */
  isShieldedFrom(from: Vector2): boolean {
    const shield = this.definition.shield;
    if (!shield || !this.isFighting || this.isShieldBroken || this.isGuardLowered(this.guardNow)) return false;
    return isShielded(this, this.shieldFacing, shield.arcDeg, from);
  }

  /** Tarcza pęknięta (krok 74) — boss odsłonięty ze wszystkich stron. */
  /** Kierunek tarczy (radiany) — także przy opuszczonej (buchnięcie przegrzanego pieca idzie w tę stronę). */
  get facingAngle(): number {
    return this.shieldFacing;
  }

  /**
   * Pocisk albo tyknięcie promienia w drzwiczki (Palacz, krok 182): obrażenia idą w wytrzymałość tarczy, nie w HP.
   * Pęknięcie zgłasza `consumeShieldBreak`.
   */
  absorbIntoShield(damage: number, now: number): void {
    if (this.warded) return;
    this.guardNow = now;
    this.activate(now);
    if (this.guard?.absorb(damage, now)) this.shieldBreakPending = true;
  }

  /** Boss stoi `ms` i odkłada kolejny atak (przegrzanie drzwiczek Palacza). */
  stagger(ms: number, now: number): void {
    this.staggeredUntil = now + ms;
    this.brain.delay(ms);
  }

  get isShieldBroken(): boolean {
    return this.guard?.isBroken(this.guardNow) ?? false;
  }

  /** Pozostała wytrzymałość tarczy (0..1); 1, gdy tarcza jej nie ma. */
  get shieldFraction(): number {
    return this.guard?.fraction(this.guardNow) ?? 1;
  }

  /** Tarcza właśnie pękła — jednorazowo, żeby gra pokazała efekt. */
  consumeShieldBreak(): boolean {
    const broke = this.shieldBreakPending;
    this.shieldBreakPending = false;
    return broke;
  }

  get isEnraged(): boolean {
    return this.enraged;
  }

  activate(now: number): void {
    this.brain.activate(now);
  }

  get isFleeing(): boolean {
    return this.fleeing;
  }

  /** Stoi i poleruje (animacja `idle`) — gra sypie wtedy błyski spod miotły. */
  get isIdling(): boolean {
    return this.standingIdle && !this.fleeing;
  }

  /** Początek ucieczki windą: od teraz boss tylko biegnie (`fleeTick`). */
  startFleeing(): void {
    this.fleeing = true;
    this.standingIdle = false;
    this.clearTint();
  }

  /**
   * Bieg do windy (`to`) z prędkością chodu × `speedMultiplier`; zwraca true, gdy boss dotarł (wtedy stoi tyłem
   * do kamery, przodem do drzwi).
   */
  fleeTick(to: Vector2, speedMultiplier: number): boolean {
    const dx = to.x - this.x;
    const dy = to.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= FLEE_ARRIVE_PX) {
      this.setVelocity(0, 0);
      this.animator.face({ x: 0, y: -1 });
      this.animator.play(this.visual.move);
      this.anims.pause();
      return true;
    }
    const speed = this.definition.moveSpeed * speedMultiplier;
    this.setVelocity((dx / dist) * speed, (dy / dist) * speed);
    this.animator.face({ x: dx, y: dy });
    this.animator.play(this.visual.move);
    return false;
  }

  /** Poślizg na mokrym (krok 160): przez `ms` boss sunie z prędkością `velocity`, nie steruje i nie atakuje. */
  startSlide(velocity: { readonly x: number; readonly y: number }, ms: number, now: number): void {
    this.slideVelocity = { x: velocity.x, y: velocity.y };
    this.slideUntil = now + ms;
  }

  isSliding(now: number): boolean {
    return now < this.slideUntil;
  }

  /** Koniec poślizgu (uderzenie w mur). */
  stopSlide(): void {
    this.slideUntil = -Infinity;
    this.setVelocity(0, 0);
  }

  /**
   * Ogłuszenie z otoczenia (uderzenie w mur w poślizgu, krok 160) — z odpornością bossa jak każde ogłuszenie;
   * zwraca faktyczny czas (0 — odporny). Ogłuszenie odsuwa też kolejny atak.
   */
  daze(durationMs: number, now: number): number {
    const { stunnedMs } = this.status.apply({ stun: { durationMs } }, now);
    if (stunnedMs > 0) this.brain.delay(stunnedMs);
    return stunnedMs;
  }

  /** Leczenie (uczta i kąsanie Grzybowego Pożeracza). */
  heal(amount: number): void {
    this.health.heal(amount);
  }

  /** Pożeracz zjadł kokon — kolejny stos wzmocnienia. */
  feasted(): void {
    this.brain.feasted();
  }

  get feastStacks(): number {
    return this.brain.feastStacks;
  }

  /**
   * Zwraca nowy plan ataku, jeśli boss właśnie go rozpoczyna. `summonsAlive` — żywe pajączki z wylęgów;
   * `larders` — kokony spiżarni, które Pożeracz może pożreć.
   */
  tick(
    target: Vector2,
    now: number,
    summonsAlive = 0,
    larders: readonly Vector2[] = [],
    braziers: readonly Vector2[] = [],
    grates: readonly GrateRow[] = [],
  ): BossAttackPlan | null {
    if (this.isDead) {
      this.setVelocity(0, 0);
      return null;
    }
    if (this.status.isStunned(now)) {
      this.setVelocity(0, 0);
      this.anims.pause(); // ogłuszony boss zamiera w klatce
      this.updateTint(now);
      return null;
    }
    if (this.anims.isPaused) this.anims.resume();
    if (this.isSliding(now)) {
      // Poślizg (krok 160): boss sunie w kierunku szarży i nie zaczyna ataku; uderzenie w mur ogłusza (BossFight).
      this.setVelocity(this.slideVelocity.x, this.slideVelocity.y);
      this.updateTint(now);
      return null;
    }
    const decision = this.brain.think({
      self: { x: this.x, y: this.y },
      target,
      now,
      hpRatio: this.health.value / this.health.max,
      summonsAlive,
      larders,
      braziers,
      grates,
    });
    this.enraged = decision.enraged;
    if (decision.newAttack) this.lastAttackEndsAt = decision.newAttack.endsAt;
    // Opuszczona tarcza po ataku (krok 113): boss stoi — okno na combo.
    const speed = this.isGuardLowered(now) || now < this.staggeredUntil ? 0 : decision.speed * this.status.speedMultiplier(now);
    this.setVelocity(decision.move.x * speed, decision.move.y * speed);
    this.updateAnimation(target, decision.newAttack, now, speed === 0);
    this.updateTint(now);
    return decision.newAttack;
  }

  takeHit(hit: Hit, now: number, source: Vector2): DamageResult {
    // Trafienie budzi bossa, nawet jeśli gracz zaatakował go z progu areny.
    this.activate(now);
    // Krok 249: osłona znaków — nic nie przechodzi, także statusy i combo.
    if (this.warded) {
      sound.play(SoundCue.ShieldBlock, this);
      return { dealt: 0, died: false };
    }
    this.hitFlash.start(now, HIT_FLASH_MS);
    // Cios w tarczę (z przodu) zadaje tylko część obrażeń; pociski i promień obsługuje BossFight wcześniej.
    const shield = this.definition.shield;
    this.guardNow = now;
    const blocked = Boolean(shield) && this.isShieldedFrom(source);
    const raw = shield && blocked ? Math.max(1, Math.round(hit.damage * shield.frontMeleeMultiplier)) : hit.damage;
    // Boss z ucieczką windą (krok 125) nie spada poniżej 1 HP — ucieczka przy progu zawsze nastąpi.
    // Krok 248 (co-op): combo na bossie — słabsze i rzadsze niż na zwykłych wrogach.
    const combo = !blocked && hit.credit !== undefined && this.status.takeCombo(hit.credit.seat, now, COOP_CONFIG.combo.bossCooldownMs);
    const boosted = combo ? comboDamage(raw, COOP_CONFIG.combo.bossMultiplier) : raw;
    const damage = escapeCappedDamage(boosted, this.health.value, this.definition.escape);
    if (blocked && this.guard?.absorb(hit.damage, now)) this.shieldBreakPending = true;
    const result = this.health.takeDamage(damage);
    hit.credit?.record({ damage: result.dealt, killed: result.died, combo });
    if (combo) comboFlash(this.scene, this, this.radius);
    sound.play(blocked ? SoundCue.ShieldBlock : SoundCue.BossHit, this);
    combatFeel.hit(this, source, damage, { blocked, magic: hit.magic });
    if (!result.died) {
      // Ogłuszenie odsuwa też kolejny atak — boss „traci” ten czas, a nie tylko stoi.
      const { stunnedMs } = this.status.apply(hit.status, now, hit.credit);
      if (stunnedMs > 0) this.brain.delay(stunnedMs);
    }
    return result;
  }

  /** Obrażenia od podpalenia należne do `now`; śmierć od ognia wykrywa BossFight po `isDead`. */
  tickBurn(now: number): number {
    const burn = this.status.takeBurnDamage(now);
    const damage = this.warded ? 0 : escapeCappedDamage(burn, this.health.value, this.definition.escape);
    if (damage > 0 && !this.isDead) {
      const { dealt, died } = this.health.takeDamage(damage);
      this.status.burnAuthor?.record({ damage: dealt, killed: died, combo: false });
      this.hitFlash.start(now, HIT_FLASH_MS);
    }
    return damage;
  }

  /**
   * W walce boss zawsze patrzy na gracza (uśpiony — przodem do kamery). Przed atakami z `attacks`
   * gra ich animację (plucie, zew, smagnięcie): trwa do pierwszego wystrzału / wybuchu / wylęgu,
   * a ostatnia klatka trzyma się do końca ataku. Pusty wylęg (limit pajączków) nie ma animacji.
   */
  private updateAnimation(target: Vector2, newAttack: BossAttackPlan | null, now: number, standing: boolean): void {
    const dt = this.lastTickAt === null ? 0 : now - this.lastTickAt;
    this.guardNow = now;
    this.lastTickAt = now;
    const toTarget = Math.atan2(target.y - this.y, target.x - this.x);
    if (this.definition.shield) {
      // Tarcza: na początku ataku boss zwraca się do gracza, w trakcie ataku stoi; poza atakiem obraca się wolno.
      if (newAttack) this.shieldFacing = toTarget;
      else if (this.isFighting && now >= this.attackPoseUntil && !this.isGuardLowered(now)) {
        const step = ((this.definition.shield.turnRateDegPerSec * Math.PI) / 180) * (dt / 1000);
        this.shieldFacing = turnToward(this.shieldFacing, toTarget, step);
      }
      if (this.isFighting) this.animator.face({ x: Math.cos(this.shieldFacing), y: Math.sin(this.shieldFacing) });
    } else if (this.isFighting) {
      this.animator.face({ x: target.x - this.x, y: target.y - this.y });
    }

    if (newAttack?.spin) this.spin = newAttack.spin;
    if (this.spin) {
      const motion = this.spin;
      if (now >= motion.endsAt || this.fleeing) this.spin = null;
      else if (now >= motion.startAt && this.visual.spin) {
        // Wir miotły: ciało obraca się w tym samym tempie co ramię, a pętla animacji sypie błyskami spod włosia.
        this.standingIdle = false;
        this.animator.face({ x: Math.cos(broomSpinAngle(motion, now)), y: Math.sin(broomSpinAngle(motion, now)) });
        this.animator.play(this.visual.spin);
        return;
      }
    }

    const animation = newAttack ? this.visual.attacks[newAttack.kind] : undefined;
    const hasEvents =
      newAttack !== null &&
      (newAttack.strikes.length + newAttack.bursts.length + newAttack.spawns.length > 0 || Boolean(newAttack.feast ?? newAttack.release));
    if (newAttack && animation && hasEvents) {
      this.attackPoseUntil = newAttack.endsAt;
      this.standingIdle = false;
      this.animator.restart(animation, attackLeadTimeMs(newAttack, now));
      return;
    }
    if (now < this.attackPoseUntil) return;
    // Stojąc (uśpiony albo przy graczu) boss z animacją `idle` gra ją — sprzątaczka poleruje posadzkę.
    this.standingIdle = standing && this.visual.idle !== undefined;
    this.animator.play(this.standingIdle && this.visual.idle ? this.visual.idle : this.visual.move);
  }

  /** Tarcza opuszczona po ataku (krok 113); bossowie bez tarczy — nigdy. */
  private isGuardLowered(now: number): boolean {
    const shield = this.definition.shield;
    return shield ? isGuardLowered(this.lastAttackEndsAt, shield.loweredAfterAttackMs, now) : false;
  }

  private updateTint(now: number): void {
    const tint = statusTint(this.status, now);
    if (this.hitFlash.isActive(now)) this.setTintFill(0xffffff);
    else if (tint !== null) this.setTint(tint);
    else if (this.enraged) this.setTint(ENRAGE_TINT);
    else this.clearTint();
  }
}
