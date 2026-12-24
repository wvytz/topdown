import { SoundCue, sound } from '@/audio/SoundBoard';
import { combatFeel } from '@/effects/CombatFeel';
import { COMBAT_FEEL_CONFIG } from '@/config/combatFeelConfig';
import Phaser from 'phaser';
import type { Hit, PlayerCombatConfig, SlipEffect, StatusApplication, WeaponEffects } from '@/core/combatTypes';
import type { ArcheryConfig, HeroId, HeroKit, SorceryConfig, UltimateConfig } from '@/core/heroTypes';
import { archeryOf, sorceryOf } from '@/core/heroTypes';
import { AttackPhase } from '@/core/combatTypes';
import type { BeamHudData, MovementIntent, PlayerStats, RangedHudData, Vector2 } from '@/core/types';
import { PLAYER_SIZE } from '@/config/gameConfig';
import { PLAYER_STATUS_RESISTANCE } from '@/config/combatConfig';
import type { PlayerLoadout } from '@/systems/PlayerLoadout';
import { AttackCycle } from '@/systems/AttackCycle';
import { angleTo } from '@/systems/CombatMath';
import { ChargePool } from '@/systems/ChargePool';
import type { HeroVisual } from '@/config/spriteConfig';
import { HERO_CORPSE_TINT, HERO_HURT_POSE_MS, HERO_VISUALS, LOOT_ATLAS, LOOT_FRAMES, SORCERESS_ORB_VISUAL, SPRITE_SHEETS, animationKey } from '@/config/spriteConfig';
import { facingDirection } from '@/systems/Facing';
import { playerAnimationState } from '@/systems/PlayerAnimation';
import { DirectionalAnimator } from '@/entities/DirectionalAnimator';
import { DASH_TRAVEL_CONFIG } from '@/config/dashTravelConfig';
import { inputProbe } from '@/systems/inputProbe';
import { DashTravel } from '@/systems/DashTravel';
import { DashController } from '@/systems/DashController';
import { Health } from '@/systems/Health';
import { computeVelocity } from '@/systems/MovementSystem';
import { slideVelocity } from '@/systems/Slip';
import { RootState } from '@/systems/Root';
import type { RootEffect } from '@/core/bossTypes';
import { StatusEffects } from '@/systems/StatusEffects';
import { Timer } from '@/systems/Timer';
import { CombatScale, scaledDamage, weightsEnabled } from '@/systems/CombatScale';
import { COMBAT_WEIGHT_CONFIG } from '@/config/combatWeightConfig';
import { BeamChannel, OrbSeries, orbitOffsets } from '@/systems/Sorcery';
import { BowRepeater } from '@/systems/Archery';
import { UltimateGauge, gaugeConfigFor, ultimateActiveMs, ultimateGuardMs } from '@/systems/Ultimate';
import { ULTIMATE_GAUGE } from '@/config/ultimateConfig';
import { HERO_DEFINITIONS } from '@/config/heroConfig';
import { statusTint } from '@/effects/statusTints';
import { DragTrailView } from '@/effects/DragTrailView';
import { DRAG_TRAIL } from '@/config/dragTrailConfig';
import { dragTrailActive, showSlowTint } from '@/systems/DragTrail';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { attachGroundShadow } from '@/effects/GroundShadow';
import { JellyGuard } from '@/systems/Relics';
import { attachHeroOverhead } from '@/effects/HeroOverhead';
import type { HeroAfflictions } from '@/systems/StatusIcons';
import type { ItemId } from '@/core/lootTypes';

/** Krok 170: Korona Szlamu zbiła trafienie — scena pokazuje napis nad bohaterem. */
export const PLAYER_JELLY_EVENT = 'player-jelly';

/** Abstrakcyjne akcje gracza w danej klatce — produkuje je InputController. */
export interface PlayerActions {
  readonly move: MovementIntent;
  /** Punkt celowania w świecie (px). */
  readonly aim: Vector2;
  readonly attack: boolean;
  readonly dash: boolean;
  /** Strzał (PPM, przytrzymanie = seria w tempie shotIntervalMs, dopóki są ładunki). */
  readonly shoot: boolean;
  /** Interakcja z otoczeniem (np. kapliczka) — obsługuje scena, nie gracz. */
  readonly interact: boolean;
  /** Ultimate (R, krok 98) — jednorazowe wciśnięcie. */
  readonly ultimate: boolean;
  /**
   * Skąd punkt celowania (krok U12d): `auto` — dotyk celuje sam (stuknięcie, przytrzymanie); brak albo `manual` — ręka gracza
   * (mysz, pad, przeciągnięcie). Blokada celu łucznika dociąga strzałę bez pytania tylko przy `auto`.
   */
  readonly aimSource?: 'auto' | 'manual';
}

/** Co gracz zrobił w tej klatce — do rozstrzygnięcia przez scenę. */
export interface PlayerTickResult {
  /** Uderzenie bronią wręcz. */
  readonly struck: boolean;
  /** Kierunek wystrzelonego pocisku; null, gdy gracz nie strzelił. */
  readonly shot: Vector2 | null;
  /** Obrażenia od trucizny w tej klatce (0 = brak) — scena pokazuje liczbę nad graczem. */
  readonly poisonDamage: number;
  /** Czarodziejka: kierunek wypuszczonej kuli energii; null, gdy żadna nie wyleciała. */
  readonly orb: Vector2 | null;
  /** Czarodziejka: fala uderzeniowa wokół niej (rzut ostatniej kuli serii, krok 97). */
  readonly nova: boolean;
  /** Czarodziejka: promień świeci w tej klatce. */
  readonly beam: boolean;
  /** Czarodziejka: ile razy promień zadaje obrażenia w tej klatce. */
  readonly beamTicks: number;
  /** Czarodziejka: narastanie Wyrwy 0..1 (krok 181). */
  readonly beamCharge: number;
  /** Łucznik: strzała z łuku wypuszczona w tej klatce (kierunek, czy mocna); null = brak. */
  readonly arrow: { readonly direction: Vector2; readonly strong: boolean } | null;
  /** Łucznik: kierunek celowania salwy (wachlarz rozkłada scena); null = brak. */
  readonly volley: Vector2 | null;
  /** Ultimate użyte w tej klatce (krok 98) — skutki (szał, wybuch, totem) rozstrzyga scena. */
  readonly ultimate: UltimateConfig | null;
}

const IDLE: PlayerTickResult = {
  struck: false,
  shot: null,
  poisonDamage: 0,
  orb: null,
  nova: false,
  beam: false,
  beamTicks: 0,
  beamCharge: 0,
  arrow: null,
  volley: null,
  ultimate: null,
};
/** Barwa bohatera w trakcie nietykalności z ultimate: szał (czerwień) i tarcza Supernowej (błękit). */
const ULTIMATE_GUARD_TINT: Readonly<Record<UltimateConfig['kind'], number>> = { rage: 0xff8a6a, supernova: 0xd9b8ff, totem: 0xffffff };
/** Kolor znacznika celowania, gdy następna strzała serii będzie mocna. */
const STRONG_ARROW_AIM_TINT = 0xffe08a;
const KNOCKBACK_STUN_MS = 120;
const AIM_MARKER_DISTANCE = 22;

/** Widok + ciało fizyczne gracza. Zasady (HP, cooldowny, dash) delegowane do czystych systemów. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  /** Krok 152: odpychanie bańki partnera (co-op), px/s. */
  private bubblePush: Vector2 = { x: 0, y: 0 };
  /** Podmuch wiatru na tarasie (krok 160): doliczany do ruchu jak odpychanie bańki. */
  private windPush: Vector2 = { x: 0, y: 0 };
  readonly radius = PLAYER_SIZE / 2;

  private stats: PlayerStats;
  private combat: PlayerCombatConfig;
  private weaponEffects: WeaponEffects;
  /** Posiadane przedmioty (kopia z loadoutu) — nowa tablica przy każdej zmianie, po tym HUD nad głową poznaje zmianę. */
  private items: readonly ItemId[];
  /** Co-op: scena rysuje nad bohaterem trójkąt gracza (krok U5d) — pasek i ikony (krok 238) idą wyżej. */
  seatMarked = false;
  /** Numer bieżącego dasha — Burzowy pęd rani każdego wroga raz na dash. */
  private dashCount = 0;
  /** Poślizg z kałuży (krok 125) i chwila ostatniego ruchu — krok czasu bezwładności. */
  private slip: SlipEffect | null = null;
  private slipUntil = -Infinity;
  /** Plątanie brunetki (krok 126): bez ruchu i dasha, ataki wolno. */
  private readonly root = new RootState();
  private lastMoveAt: number | null = null;
  /** Krok 150: Krwawa tarcza (Wampirzy kieł ×3). */
  private bloodShield = 0;
  private attackCycle: AttackCycle;
  private dash: DashController;
  /** Droga bieżącego dasha (krok 209) — dokładna długość zamiast „na czas”. */
  private readonly dashTravel = new DashTravel();
  /** Do kiedy wciśnięty dash czeka na odnowienie (krok 209); 0 = nic nie czeka. */
  private dashBufferUntil = 0;
  /**
   * Asysta kierunku dasha (krok 208) — ustawiana tylko na czas próby (Zalewana komnata), poza nią null, więc dash jest wszędzie
   * jednakowy. Dostaje kierunek gracza, zwraca poprawiony albo null (bez zmian).
   */
  dashAssist: ((direction: Vector2, now: number) => Vector2 | null) | null = null;
  private shotCharges: ChargePool;
  private shotCycle: AttackCycle;
  private readonly invulnerability = new Timer();
  /**
   * Szala (krok U11a, wersja lekka systemu wag): Passa za trafienia, pęknięcia za przyjęte ciosy.
   * Pęknięcia zwiększają obrażenia w `takeHit`; Passę liczy `HeroCombat`. `?wagi=0` wyłącza.
   */
  readonly weights = new CombatScale(
    COMBAT_WEIGHT_CONFIG.streak,
    COMBAT_WEIGHT_CONFIG.cracks,
    weightsEnabled(typeof window === 'undefined' ? '' : window.location.search, COMBAT_WEIGHT_CONFIG.enabled),
  );
  /** Krok U2: krótki błysk barwą ostrzegawczą po trafieniu (sam obraz). */
  private readonly hurtFlash = new Timer();
  /** Krok U5a: poza trafienia (tylko arkusze 2.0). */
  private readonly hurtPose = new Timer();
  private readonly knockbackStun = new Timer();
  /** Statusy na graczu: spowolnienie (kokony, pajęczyny, krok 23d), trucizna (Matka Pająków, krok 27); dash nie spowalnia. */
  private status = new StatusEffects(PLAYER_STATUS_RESISTANCE);
  /** Do kiedy trwa spowolnienie z podłoża (pajęczyna, szlam) — wskaźnik to biała smuga, nie barwa postaci. */
  private terrainSlowUntil = -Infinity;
  /** Do kiedy trwa spowolnienie z innego źródła (wybuch kokonu, trafienie) — tylko ono barwi postać. */
  private otherSlowUntil = -Infinity;
  private dragTrail!: DragTrailView;
  private readonly aimMarker: Phaser.GameObjects.Image;
  private aimAngle = 0;
  private readonly animator: DirectionalAnimator;
  private readonly visual: HeroVisual;
  /** Broń bohatera: wręcz (barbarzyńca), magia (Czarodziejka, krok 37) albo łuk (łucznik, krok 82). */
  private kit: HeroKit;
  private orbPool: OrbSeries | null = null;
  private castCycle: AttackCycle | null = null;
  private beam: BeamChannel | null = null;
  private bow: BowRepeater | null = null;
  /** Chwila ostatniej strzały z łuku — animacja zwolnienia cięciwy trwa przez odstęp między strzałami. */
  private bowReleasedAt = -Infinity;
  /** Ultimate (R, krok 98): pasek mocy i nietykalność z szału albo tarczy. */
  private readonly ultimateConfig: UltimateConfig;
  private readonly ultimateGauge: UltimateGauge;
  private readonly jellyGuard = new JellyGuard();
  private readonly ultimateGuard = new Timer();
  /** Pętla czasu +4/+5 (krok 236): krótka nietykalność po dashu. */
  private readonly dashGuard = new Timer();
  /** Kule krążące wokół Czarodziejki (tyle, ile jest gotowych do rzutu). */
  private readonly orbitSprites: Phaser.GameObjects.Sprite[] = [];

  /**
   * @param loadout statystyki po zastosowaniu przedmiotów (PlayerLoadout)
   * @param startHp HP przeniesione z poprzedniego piętra; null = pełne
   */
  constructor(scene: Phaser.Scene, x: number, y: number, hero: HeroId, loadout: PlayerLoadout, startHp: number | null) {
    super(scene, x, y, SPRITE_SHEETS[HERO_VISUALS[hero].sheet].key);
    this.visual = HERO_VISUALS[hero];
    this.ultimateConfig = HERO_DEFINITIONS[hero].ultimate;
    this.ultimateGauge = new UltimateGauge(gaugeConfigFor(HERO_DEFINITIONS[hero], ULTIMATE_GAUGE));
    this.ultimateGauge.setPassiveMultiplier(loadout.effects.relics.ultimatePassiveMultiplier, scene.time.now);
    this.stats = loadout.stats;
    this.combat = loadout.combat;
    this.weaponEffects = loadout.effects;
    this.items = [...loadout.items];
    this.health = new Health(loadout.stats.maxHp, startHp ?? loadout.stats.maxHp);
    this.attackCycle = new AttackCycle(0, loadout.combat.attackCooldownMs);
    this.dash = new DashController(loadout.combat.dash);
    this.shotCharges = new ChargePool(loadout.combat.ranged.maxCharges, loadout.combat.ranged.rechargeMs);
    this.shotCycle = new AttackCycle(0, loadout.combat.ranged.shotIntervalMs);
    this.kit = loadout.kit;
    const sorcery = sorceryOf(loadout.kit);
    if (sorcery) {
      const { orbs, beam } = sorcery;
      this.orbPool = new OrbSeries(orbs.maxOrbs, orbs.rechargeMs, orbs.reloadMs);
      this.castCycle = new AttackCycle(orbs.castWindupMs, orbs.castCooldownMs);
      this.beam = new BeamChannel(beam);
    }
    const archery = archeryOf(loadout.kit);
    if (archery) this.bow = new BowRepeater(archery.bow);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Sprite 48×48 (postać ok. 32 px) — ciało fizyczne zostaje 24×24 pośrodku klatki.
    this.setBodySize(PLAYER_SIZE, PLAYER_SIZE, true);
    this.setCollideWorldBounds(true);
    this.setDepth(RENDER_DEPTH.player);
    this.animator = new DirectionalAnimator(this, this.visual.sheet);
    attachGroundShadow(this, this.visual.groundShadow);
    this.dragTrail = new DragTrailView(scene);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.dragTrail.destroy());
    this.animator.play(this.visual.idle);

    this.aimMarker = scene.add.image(x, y, LOOT_ATLAS.key, LOOT_FRAMES.aim[0]).setDepth(RENDER_DEPTH.aimMarker);
    attachHeroOverhead(this);
  }

  get isDead(): boolean {
    return this.health.isDead;
  }

  /** Aktualna konfiguracja walki (zmienia się wraz z przedmiotami). */
  /** Efekty broni z przedmiotów (przebicie, podpalenie, ogłuszenie…). */
  get effects(): WeaponEffects {
    return this.weaponEffects;
  }

  /** Numer bieżącego (lub ostatniego) dasha. */
  /** Posiadane przedmioty — do ikon nad postacią (krok 238). */
  get heldItems(): readonly ItemId[] {
    return this.items;
  }

  /** Efekty działające teraz na bohatera (ikony nad postacią, krok 238). */
  afflictions(now: number): HeroAfflictions {
    return {
      poisoned: this.status.isPoisoned(now),
      burning: this.status.isBurning(now),
      slowed: this.status.isSlowed(now),
      paralyzed: this.status.isParalyzed(now),
      rooted: this.root.isRooted(now),
      slipping: this.isSlipping(now),
      shielded: this.bloodShield > 0,
    };
  }

  get dashId(): number {
    return this.dashCount;
  }

  isDashing(now: number): boolean {
    return this.dash.isDashing(now);
  }

  get combatConfig(): PlayerCombatConfig {
    return this.combat;
  }

  /** Podmiana statystyk po zdobyciu przedmiotu. Wzrost maks. HP leczy o tę samą wartość. */
  applyLoadout(loadout: PlayerLoadout): void {
    const now = this.scene.time.now;
    this.stats = loadout.stats;
    // Krok 150: nowy loadout (przedmiot, szał, Rozpęd) nie zeruje trwającego ciosu ani odnowienia dasha.
    this.attackCycle = this.attackCycle.withTiming(0, loadout.combat.attackCooldownMs);
    this.dash = this.dash.reconfigured(loadout.combat.dash, now);
    // Ładunki zachowujemy przy zdobyciu przedmiotu; Kołczan dokłada nowe, od razu naładowane.
    this.shotCharges.resize(loadout.combat.ranged.maxCharges, now);
    this.shotCharges.setRechargeMs(loadout.combat.ranged.rechargeMs, now);
    this.bloodShield = Math.min(this.bloodShield, loadout.effects.evolved.bloodShieldMax);
    this.combat = loadout.combat;
    this.weaponEffects = loadout.effects;
    this.items = [...loadout.items];
    this.ultimateGauge.setPassiveMultiplier(loadout.effects.relics.ultimatePassiveMultiplier, now);
    this.health.setMax(loadout.stats.maxHp);
    this.kit = loadout.kit;
    const sorcery = sorceryOf(loadout.kit);
    if (sorcery) {
      const { orbs, beam } = sorcery;
      this.orbPool?.setTiming(orbs.rechargeMs, orbs.reloadMs);
      this.orbPool?.resize(orbs.maxOrbs, this.scene.time.now);
      this.castCycle = this.castCycle?.withTiming(orbs.castWindupMs, orbs.castCooldownMs) ?? new AttackCycle(orbs.castWindupMs, orbs.castCooldownMs);
      this.beam?.setConfig(beam);
    }
    const archery = archeryOf(loadout.kit);
    if (archery) this.bow?.setConfig(archery.bow);
  }

  /** Krok 150, Krwawa tarcza: bieżąca tarcza (HP, które trafienie zbije przed zdrowiem). */
  get shieldHp(): number {
    return this.bloodShield;
  }

  /** Krwawa tarcza: dokłada leczenie ponad pełne HP, do limitu z kłów. Zwraca, ile weszło. */
  addBloodShield(amount: number): number {
    const max = this.weaponEffects.evolved.bloodShieldMax;
    const added = Math.max(0, Math.min(amount, max - this.bloodShield));
    this.bloodShield += added;
    return added;
  }

  /** Zestaw Czarodziejki po przedmiotach; null = inny bohater. */
  get sorceryConfig(): SorceryConfig | null {
    return sorceryOf(this.kit);
  }

  /** Zestaw łucznika po przedmiotach; null = inny bohater. */
  get archeryConfig(): ArcheryConfig | null {
    return archeryOf(this.kit);
  }

  private get sorcery(): SorceryConfig | null {
    return sorceryOf(this.kit);
  }

  /** Promień do HUD; null u barbarzyńcy. */
  /** Krok 201: Przeciążenie promienia Supernowej (Czarodziejka); inni bohaterowie nic nie robią. */
  overchargeBeam(until: number, floor: number): void {
    this.beam?.overcharge(until, floor);
  }

  /** Krok 201: promień świeci w Przeciążeniu (rysunek jest wtedy jaśniejszy). */
  isBeamOvercharged(now: number): boolean {
    return this.beam?.isOvercharged(now) ?? false;
  }

  beamStatus(now: number): BeamHudData | null {
    return this.beam ? { active: this.beam.isActive(), readiness: this.beam.readiness(now) } : null;
  }

  rangedStatus(now: number): RangedHudData {
    // Czarodziejka: segmenty HUD to kule na orbicie.
    if (this.orbPool) {
      return {
        charges: this.orbPool.available(now),
        maxCharges: this.orbPool.maxOrbs,
        rechargeProgress: this.orbPool.rechargeProgress(now),
      };
    }
    return {
      charges: this.shotCharges.available(now),
      maxCharges: this.shotCharges.maxCharges,
      rechargeProgress: this.shotCharges.rechargeProgress(now),
    };
  }

  /** Spowolnienie z otoczenia (kokon). W trakcie dasha i nietykalności nie działa — jak obrażenia. */
  applySlow(slow: NonNullable<StatusApplication['slow']>, now: number): boolean {
    if (this.isDead || this.isInvulnerable(now)) return false;
    this.status.apply({ slow }, now);
    this.otherSlowUntil = Math.max(this.otherSlowUntil, now + slow.durationMs);
    return true;
  }

  /**
   * Spowolnienie z terenu (lepka pajęczyna): działa także w nietykalności po trafieniu,
   * bo to podłoże, nie atak — chroni przed nim tylko dash.
   */
  applyTerrainSlow(slow: NonNullable<StatusApplication['slow']>, now: number): boolean {
    if (this.isDead || this.dash.isDashing(now)) return false;
    this.status.apply({ slow }, now);
    this.terrainSlowUntil = Math.max(this.terrainSlowUntil, now + slow.durationMs);
    return true;
  }

  /**
   * Poślizg na mokrej posadzce (kałuża sprzątaczki, krok 125): odnawiany co klatkę w kałuży. Działa też w dashu —
   * po nim bohater sunie dalej. Zwraca true, gdy poślizg właśnie się zaczął (napis „Ślisko!”).
   */
  applyTerrainSlip(slip: SlipEffect, now: number): boolean {
    if (this.isDead) return false;
    const started = !this.isSlipping(now);
    this.slip = slip;
    this.slipUntil = now + slip.durationMs;
    return started;
  }

  /**
   * Unieruchomienie miotłą (krok 126) — skutek trafienia, więc scena woła je tylko po udanym `takeHit`
   * (ten już włączył nietykalność). Zwraca true, gdy się zaczęło.
   */
  applyRoot(effect: RootEffect, now: number): boolean {
    if (this.isDead) return false;
    return this.root.apply(effect, now);
  }

  isRooted(now: number): boolean {
    return this.root.isRooted(now);
  }

  isSlipping(now: number): boolean {
    return now < this.slipUntil;
  }

  isSlowed(now: number): boolean {
    return this.status.isSlowed(now);
  }

  heal(amount: number): void {
    this.health.heal(amount);
  }

  /** Co-op (etap C4): powalony bohater wstaje z `hp` HP, bez statusów i z chwilą nietykalności. */
  revive(hp: number, invulnerableMs: number, now: number): void {
    if (!this.isDead) return;
    this.health.revive(hp);
    this.weights.reset();
    this.status = new StatusEffects(PLAYER_STATUS_RESISTANCE);
    this.root.clear();
    this.invulnerability.start(now, invulnerableMs);
    this.setBodyCollision(true);
    this.clearTint();
    this.aimMarker.setVisible(true);
  }

  /**
   * Powalone ciało nie bierze udziału w kolizjach: partner, boss ani nikt inny go nie przepchnie (wcześniej dało się
   * je wypychać, np. w Szale), a wskrzeszający może stanąć tuż przy nim. Ruchu i tak nie ma — tick zeruje prędkość.
   */
  private setBodyCollision(enabled: boolean): void {
    (this.body as Phaser.Physics.Arcade.Body).checkCollision.none = !enabled;
  }

  getAimAngle(): number {
    return this.aimAngle;
  }

  /** Długość dasha w px (prędkość × czas) — dla asysty kierunku (krok 208). */
  get dashDistancePx(): number {
    const dash = this.combat.dash;
    return (dash.speed * dash.durationMs) / 1000;
  }

  /** Kierunek dasha (krok U8c, Rozdeptanie). */
  dashHeading(): Vector2 {
    return this.dash.heading;
  }

  dashReadiness(now: number): number {
    return this.dash.readiness(now);
  }

  isInvulnerable(now: number): boolean {
    return this.invulnerability.isActive(now) || this.dash.isDashing(now) || this.dashGuard.isActive(now) || this.ultimateGuard.isActive(now);
  }

  /** Pasek mocy do HUD: 0..1 (1 = R gotowe) i czy ultimate właśnie działa. */
  ultimateStatus(now: number): { readonly charge: number; readonly active: boolean } {
    return { charge: this.ultimateGauge.value(now), active: this.ultimateGauge.isActive(now) };
  }

  /** Zabity wróg ładuje pasek mocy. */
  addUltimateKill(now: number): void {
    if (!this.isDead) this.ultimateGauge.addKill(now);
  }

  /** R przy pełnym pasku: zużywa go i włącza nietykalność (szał, tarcza); resztę robi scena. */
  private tryUltimate(wanted: boolean, now: number): UltimateConfig | null {
    if (!wanted || !this.ultimateGauge.tryUse(now, ultimateActiveMs(this.ultimateConfig))) return null;
    const guard = ultimateGuardMs(this.ultimateConfig);
    if (guard > 0) this.ultimateGuard.start(now, guard);
    return this.ultimateConfig;
  }

  /**
   * Krok 152: odpychanie „żelowej” bańki partnera (px/s), doliczane do chodu w następnym `tick` —
   * nie w dashu, odrzucie ani paraliżu, i nie kumuluje się (scena ustawia je co klatkę).
   */
  /** Podmuch wiatru (krok 160); zero — bez wiatru. */
  setWindPush(push: Vector2): void {
    this.windPush = push;
  }

  setBubblePush(push: Vector2): void {
    this.bubblePush = push;
  }

  /** Ruch, dash i ataki w tej klatce; trafienia rozstrzyga scena na podstawie wyniku. */
  tick(actions: PlayerActions, now: number): PlayerTickResult {
    this.aimAngle = angleTo(this, actions.aim);
    this.updateAimMarker();

    if (this.isDead) {
      this.setVelocity(0, 0);
      return IDLE;
    }

    // Trucizna tyka niezależnie od nietykalności (to status, nie nowe trafienie) i może zabić.
    const poisonDamage = this.status.takePoisonDamage(now);
    if (poisonDamage > 0) {
      this.health.takeDamage(poisonDamage);
      if (this.isDead) {
        this.die();
        return { ...IDLE, poisonDamage };
      }
    }

    // Paraliż (krok 29): bez ruchu, ataku, strzału i dasha; odrzut z trafienia nadal działa.
    if (this.status.isParalyzed(now)) {
      if (!this.knockbackStun.isActive(now)) this.setVelocity(0, 0);
      this.beam?.interrupt(now);
      this.bow?.interrupt();
      this.updateVisuals(now);
      this.updateOrbit(now);
      this.animator.play(this.visual.idle);
      return { ...IDLE, poisonDamage };
    }

    const ultimate = this.tryUltimate(actions.ultimate, now);

    // Zaplątany (krok 126): stoi w miejscu — bez ruchu, dasha i animacji chodu; atakuje dalej.
    const rooted = this.root.isRooted(now);
    if (rooted) actions = { ...actions, move: { x: 0, y: 0 }, dash: false };
    if (rooted) this.dashBufferUntil = 0;
    // Krok 209: Spacja wciśnięta tuż przed końcem odnowienia (albo w trakcie dasha) nie przepada — dash rusza, gdy tylko może.
    if (actions.dash || now < this.dashBufferUntil) {
      const moving = actions.move.x !== 0 || actions.move.y !== 0;
      const wanted = moving ? actions.move : { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) };
      const direction = this.dashAssist && !this.dash.isDashing(now) ? (this.dashAssist(wanted, now) ?? wanted) : wanted;
      if (this.dash.tryStart(now, direction, DASH_TRAVEL_CONFIG.enabled ? DASH_TRAVEL_CONFIG.timeoutFactor : 1)) {
        this.dashCount++;
        inputProbe.dashesStarted++;
        inputProbe.nominalDashPx = this.dashDistancePx;
        if (DASH_TRAVEL_CONFIG.enabled) this.dashTravel.begin({ x: this.x, y: this.y }, this.dash.heading, this.dashDistancePx);
        // Dash przerywa promień — jak puszczenie przycisku — i zaczyna serię strzał od nowa.
        this.beam?.interrupt(now);
        this.bow?.interrupt();
        this.dashBufferUntil = 0;
      } else if (actions.dash) {
        this.dashBufferUntil = now + DASH_TRAVEL_CONFIG.inputBufferMs;
      }
    }
    // Krok 209: dash kończy się na dokładnej długości (prędkość × czas), nie „po zegarze” — blink nie lądował raz bliżej, raz dalej.
    let dashSpeed = this.combat.dash.speed;
    if (this.dashTravel.active) {
      const frameMs = this.lastMoveAt === null ? 1000 / 60 : now - this.lastMoveAt;
      const travel = this.dashTravel.step({ x: this.x, y: this.y }, dashSpeed, frameMs);
      if (travel.done) {
        inputProbe.lastDashPx = this.dashTravel.travelled({ x: this.x, y: this.y }) - travel.pullBackPx;
        if (travel.pullBackPx > 0) {
          const heading = this.dash.heading;
          (this.body as Phaser.Physics.Arcade.Body).reset(this.x - heading.x * travel.pullBackPx, this.y - heading.y * travel.pullBackPx);
        }
        this.dash.finish(now);
        this.dashTravel.end();
      } else if (!this.dash.isDashing(now)) {
        // Bezpiecznik czasu (np. dash zatrzymany ścianą): cel nieosiągnięty, kończymy tam, gdzie stanął.
        inputProbe.lastDashPx = this.dashTravel.travelled({ x: this.x, y: this.y });
        this.dashTravel.end();
      } else {
        dashSpeed = travel.speed;
      }
    }
    const beam = this.beam?.update(actions.shoot && !this.dash.isDashing(now), now) ?? { active: false, ticks: 0, charge: 0 };
    // Łucznik: salwa (PPM) przerywa serię; przytrzymany LPM strzela w kółko (krok 97).
    const aim = { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) };
    const volley = this.bow && actions.shoot && !this.dash.isDashing(now) && this.tryShoot(now) ? aim : null;
    if (volley) this.bow?.interrupt();
    const bow = this.bow?.update(actions.attack && !volley && !this.dash.isDashing(now), now) ?? null;

    const guardMs = this.weaponEffects.evolved.dashGuardAfterMs;
    if (guardMs > 0 && this.dash.isDashing(now)) this.dashGuard.start(now, guardMs);
    if (this.dash.isDashing(now)) {
      const heading = this.dash.heading;
      this.setVelocity(heading.x * dashSpeed, heading.y * dashSpeed);
    } else if (rooted && !this.knockbackStun.isActive(now)) {
      this.setVelocity(this.bubblePush.x + this.windPush.x, this.bubblePush.y + this.windPush.y);
    } else if (!this.knockbackStun.isActive(now)) {
      const velocity = computeVelocity(actions.move, this.stats);
      // Promień spowalnia Czarodziejkę (decyzja właściciela).
      // Ostrzał z łuku spowalnia łucznika (krok 82, od kroku 97 przy przytrzymanym LPM).
      const archery = this.archeryConfig;
      const channel =
        beam.active && this.sorcery
          ? this.sorcery.beam.moveSpeedMultiplier
          : bow?.firing && archery
            ? archery.bow.moveSpeedMultiplier
            : 1;
      const slow = this.status.speedMultiplier(now) * channel;
      const desired = {
        x: velocity.x * slow + this.bubblePush.x + this.windPush.x,
        y: velocity.y * slow + this.bubblePush.y + this.windPush.y,
      };
      const body = this.body as Phaser.Physics.Arcade.Body;
      // Na mokrym (krok 125) prędkość dąży do zamierzonej powoli — bohater sunie i skręca z bezwładnością.
      const sliding = this.slip && this.isSlipping(now) ? slideVelocity(body.velocity, desired, now - (this.lastMoveAt ?? now), this.slip.traction) : desired;
      this.setVelocity(sliding.x, sliding.y);
    }
    this.lastMoveAt = now;

    if (this.castCycle && this.orbPool) {
      // Czarodziejka: LPM rzuca kulę (seria przy przytrzymaniu), w trakcie promienia nie rzuca.
      const castStarted =
        actions.attack && !beam.active && this.orbPool.available(now) > 0 && this.castCycle.tryStart(now);
      const thrown = this.castCycle.consumeRelease(now) ? this.orbPool.tryThrow(now) : null;
      const orb = thrown ? { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) } : null;
      this.updateVisuals(now);
      this.updateOrbit(now);
      this.updateSorceryAnimation(actions, now, castStarted, beam.active);
      return { ...IDLE, poisonDamage, ultimate, orb, nova: thrown?.last ?? false, beam: beam.active, beamTicks: beam.ticks, beamCharge: beam.charge };
    }

    if (bow) {
      const arrow = bow.fired ? { direction: aim, strong: bow.fired.strong } : null;
      if (arrow) this.bowReleasedAt = now;
      this.updateVisuals(now);
      if (bow.firing && bow.nextStrong) this.aimMarker.setTint(STRONG_ARROW_AIM_TINT);
      else this.aimMarker.clearTint();
      this.updateArcherAnimation(actions, now, arrow !== null);
      return { ...IDLE, poisonDamage, ultimate, arrow, volley };
    }

    const swingStarted = actions.attack && this.attackCycle.tryStart(now);
    const struck = this.attackCycle.consumeRelease(now);

    const shot = actions.shoot && this.tryShoot(now) ? { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) } : null;

    this.updateVisuals(now);
    this.updateAnimation(actions, now, swingStarted);
    return { ...IDLE, struck, shot, poisonDamage, ultimate };
  }

  /** Kule na orbicie: tyle, ile gotowych do rzutu, równo rozłożone i obracające się wokół postaci. */
  private updateOrbit(now: number): void {
    if (!this.sorcery || !this.orbPool) return;
    const { orbitRadius, orbitPeriodMs } = this.sorcery.orbs;
    const count = this.isDead ? 0 : this.orbPool.available(now);
    while (this.orbitSprites.length < count) {
      const sprite = this.scene.add.sprite(this.x, this.y, SPRITE_SHEETS[SORCERESS_ORB_VISUAL.sheet].key);
      sprite.setDepth(RENDER_DEPTH.projectile).play(animationKey(SORCERESS_ORB_VISUAL.sheet, SORCERESS_ORB_VISUAL.animation));
      this.orbitSprites.push(sprite);
    }
    while (this.orbitSprites.length > count) this.orbitSprites.pop()?.destroy();
    const offsets = orbitOffsets(count, now, orbitRadius, orbitPeriodMs);
    this.orbitSprites.forEach((sprite, i) => {
      const offset = offsets[i]!;
      // Całe piksele świata (STYLEGUIDE §10) — kule nie „pływają” między pikselami.
      sprite.setPosition(Math.round(this.x + offset.x), Math.round(this.y + offset.y));
    });
  }

  /** Czarodziejka: promień ma pierwszeństwo, potem rzut kuli (cały cykl rzutu), potem chód. */
  private updateSorceryAnimation(actions: PlayerActions, now: number, castStarted: boolean, channeling: boolean): void {
    this.animator.face({ x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) });
    if (channeling && this.visual.channel) {
      this.animator.play(this.visual.channel);
      return;
    }
    const moving = actions.move.x !== 0 || actions.move.y !== 0;
    const state = playerAnimationState(this.castCycle!.phase(now), moving);
    if (state === 'attack') {
      const duration = Math.max(this.sorcery!.orbs.castCooldownMs, this.sorcery!.orbs.castWindupMs);
      if (castStarted) this.animator.restart(this.visual.attack, duration);
      else this.animator.play(this.visual.attack, duration);
      return;
    }
    this.playBase(state === 'move', now);
  }

  /** Łucznik: każda strzała odtwarza zwolnienie cięciwy na czas odstępu między strzałami, potem chód. */
  private updateArcherAnimation(actions: PlayerActions, now: number, released: boolean): void {
    this.animator.face({ x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) });
    const interval = this.archeryConfig?.bow.intervalMs ?? 0;
    if (now - this.bowReleasedAt < interval) {
      if (released) this.animator.restart(this.visual.attack, interval);
      else this.animator.play(this.visual.attack, interval);
      return;
    }
    const moving = actions.move.x !== 0 || actions.move.y !== 0;
    this.playBase(moving, now);
  }

  /** Strzał wymaga odstępu od poprzedniego i wolnego ładunku. */
  private tryShoot(now: number): boolean {
    if (this.shotCycle.phase(now) !== AttackPhase.Ready || this.shotCharges.available(now) <= 0) return false;
    this.shotCycle.tryStart(now);
    return this.shotCharges.tryConsume(now);
  }

  /** Zwraca true, jeśli trafienie zostało przyjęte (gracz nie był nietykalny). */
  takeHit(hit: Hit, now: number): boolean {
    if (this.isDead || this.isInvulnerable(now)) return false;

    // Szala (krok U11a): każde pęknięcie zwiększa obrażenia w nas; przyjęty cios zeruje Passę i dodaje pęknięcie.
    const damage = scaledDamage(hit.damage, this.weights.incomingMultiplier);
    this.weights.hurt(now);
    // Korona Szlamu (krok 170): co kilka sekund jedno trafienie o połowę słabsze.
    const jelly = this.jellyGuard.absorb(damage, now, this.weaponEffects.relics.jelly);
    if (jelly.absorbed) this.scene.events.emit(PLAYER_JELLY_EVENT, this);
    // Krwawa tarcza (krok 150) zbija obrażenia przed zdrowiem.
    const absorbed = Math.min(this.bloodShield, jelly.damage);
    this.bloodShield -= absorbed;
    this.health.takeDamage(jelly.damage - absorbed);
    this.hurtFlash.start(now, COMBAT_FEEL_CONFIG.heroHurt.ms);
    if (this.visual.hurt) {
      this.hurtPose.start(now, HERO_HURT_POSE_MS);
      this.animator.restart(this.visual.hurt, HERO_HURT_POSE_MS);
    }
    this.invulnerability.start(now, this.combat.invulnerabilityMs);
    this.knockbackStun.start(now, KNOCKBACK_STUN_MS);
    this.setVelocity(hit.knockback.x, hit.knockback.y);
    // Status z trafienia (trucizna smagnięcia Matki Pająków).
    this.status.apply(hit.status, now);
    if (hit.status?.slow) this.otherSlowUntil = Math.max(this.otherSlowUntil, now + hit.status.slow.durationMs);
    if (!this.isDead) sound.play(SoundCue.HeroHurt, this);

    if (this.isDead) this.die();
    return true;
  }

  /**
   * Kara zabójczej próby (krok 195): zostawia bohaterowi `leaveHp` HP bez względu na tarcze, Koronę Szlamu i nietykalność
   * (kara ma być przewidywalna). Kto ma mniej, zostaje przy swoich. Zwraca, czy coś odjęto.
   */
  applyTrialPenalty(damage: number, now: number): boolean {
    if (this.isDead || damage <= 0) return false;
    this.health.takeDamage(damage);
    this.hurtFlash.start(now, COMBAT_FEEL_CONFIG.heroHurt.ms);
    if (this.visual.hurt) {
      this.hurtPose.start(now, HERO_HURT_POSE_MS);
      this.animator.restart(this.visual.hurt, HERO_HURT_POSE_MS);
    }
    this.invulnerability.start(now, this.combat.invulnerabilityMs);
    this.setVelocity(0, 0);
    if (!this.isDead) sound.play(SoundCue.HeroHurt, this);
    if (this.isDead) this.die();
    return true;
  }

  isPoisoned(now: number): boolean {
    return this.status.isPoisoned(now);
  }

  isParalyzed(now: number): boolean {
    return this.status.isParalyzed(now);
  }

  /**
   * Status z terenu (grzybnia Króla, krok 29): działa także w nietykalności po trafieniu, chroni tylko dash
   * — jak lepkie pajęczyny.
   */
  applyTerrainStatus(status: StatusApplication, now: number): boolean {
    if (this.isDead || this.dash.isDashing(now)) return false;
    this.status.apply(status, now);
    if (status.slow) this.otherSlowUntil = Math.max(this.otherSlowUntil, now + status.slow.durationMs);
    return true;
  }

  private die(): void {
    this.dragTrail.clear();
    this.bloodShield = 0;
    this.weights.reset();
    sound.play(SoundCue.HeroDeath, this);
    this.setVelocity(0, 0);
    this.setBodyCollision(false);
    this.setAlpha(1);
    if (this.visual.death) {
      // Krok U5a: bohater pada i leży; lekka szarość odróżnia ciało od żywego partnera w co-opie.
      this.setTint(HERO_CORPSE_TINT);
      this.animator.restart(this.visual.death);
    } else {
      this.setTint(0x555555);
      this.animator.stop();
    }
    this.aimMarker.setVisible(false);
    this.beam?.interrupt(this.scene.time.now);
    this.bow?.interrupt();
    for (const sprite of this.orbitSprites.splice(0)) sprite.destroy();
  }

  private updateAimMarker(): void {
    this.aimMarker.setPosition(
      this.x + Math.cos(this.aimAngle) * AIM_MARKER_DISTANCE,
      this.y + Math.sin(this.aimAngle) * AIM_MARKER_DISTANCE,
    );
    // 8 klatek kierunku (obrót co 45° w arkuszu) zamiast obrotu o dowolny kąt.
    const direction = facingDirection({ x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) });
    if (direction !== null) this.aimMarker.setFrame(LOOT_FRAMES.aim[direction]!);
  }

  /** Chód albo bezruch; w arkuszach 2.0 dash i świeże trafienie mają pierwszeństwo (krok U5a). */
  private playBase(moving: boolean, now: number): void {
    if (this.visual.dash && this.dash.isDashing(now)) {
      this.animator.play(this.visual.dash);
      return;
    }
    if (this.visual.hurt && this.hurtPose.isActive(now)) return;
    this.animator.play(moving ? this.visual.move : this.visual.idle);
  }

  /** Barbarzyńca patrzy tam, gdzie celuje; idzie, gdy się porusza; cios trwa cały cykl ataku. */
  private updateAnimation(actions: PlayerActions, now: number, swingStarted: boolean): void {
    this.animator.face({ x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) });
    const moving = actions.move.x !== 0 || actions.move.y !== 0;
    const state = playerAnimationState(this.attackCycle.phase(now), moving);
    if (state === 'attack') {
      const duration = this.combat.attackCooldownMs;
      if (swingStarted) this.animator.restart(this.visual.attack, duration);
      else this.animator.play(this.visual.attack, duration);
      return;
    }
    this.playBase(state === 'move', now);
  }

  /** Biała smuga u stóp: tylko w ruchu i tylko dopóki podłoże spowalnia (znika po zatrzymaniu i po zejściu z pajęczyny). */
  private updateDragTrail(now: number): void {
    const velocity = this.body?.velocity;
    const speed = velocity ? Math.hypot(velocity.x, velocity.y) : 0;
    const active = dragTrailActive(now < this.terrainSlowUntil && !this.isDead, this.dash.isDashing(now), speed, DRAG_TRAIL.minSpeed);
    this.dragTrail.update(active, this.x, this.y + this.visual.groundShadow.offsetY, now);
  }

  private updateVisuals(now: number): void {
    // Trucizna migocze na zielono, spowolnienie barwi na niebiesko (statusTint).
    // Spowolnienie z podłoża nie barwi postaci — zamiast tego ciągnie się biała smuga u stóp (DragTrailView).
    const tint = statusTint(this.status, now, { slow: showSlowTint(this.terrainSlowUntil, this.otherSlowUntil, now) });
    this.updateDragTrail(now);
    // Krok U2: trafiony bohater błyska barwą ostrzegawczą (Średnia, Wysoka); Niska — jak przed upgradem.
    if (this.hurtFlash.isActive(now) && combatFeel.level.heroHurtFlash) this.setTintFill(COMBAT_FEEL_CONFIG.heroHurt.color);
    else if (tint !== null) this.setTint(tint);
    else if (this.ultimateGuard.isActive(now)) this.setTint(ULTIMATE_GUARD_TINT[this.ultimateConfig.kind]);
    else this.clearTint();
    if (this.dash.isDashing(now)) {
      // Krok 181: teleport Czarodziejki — postać znika na czas przeskoku.
      this.setAlpha(this.combat.dash.blink ? 0 : 0.5);
    } else if (this.invulnerability.isActive(now)) {
      // Miganie w trakcie nietykalności po trafieniu.
      this.setAlpha(Math.floor(now / 80) % 2 === 0 ? 0.35 : 1);
    } else {
      this.setAlpha(1);
    }
  }
}
