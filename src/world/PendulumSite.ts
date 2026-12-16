import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import { PENDULUM_VISUAL } from '@/config/pendulumConfig';
import { TILE_SIZE } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import type { ItemDefinition, LootDrop } from '@/core/lootTypes';
import { PickupKind } from '@/core/lootTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { findRoomEntrances } from '@/dungeon/arenaGates';
import type { DungeonView } from '@/dungeon/DungeonView';
import type { CombatEffects } from '@/effects/CombatEffects';
import type { PendulumFrame } from '@/effects/PendulumView';
import { PendulumView } from '@/effects/PendulumView';
import { screenFx } from '@/effects/ScreenFx';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import { trialPenalty } from '@/systems/DeadlyTrials';
import type { PendulumConfig, PendulumEvent, PendulumHero, PendulumLayout } from '@/systems/Pendulums';
import { PendulumPhase, PendulumState, localToUv, pendulumBotTarget, pendulumDims, planPendulumLayout } from '@/systems/Pendulums';
import { eventGold } from '@/systems/RoomEvents';
import { UiText, uiText } from '@/ui/UiText';

export interface PendulumSiteDeps {
  readonly scene: Phaser.Scene;
  readonly floor: DungeonFloor;
  readonly floorNumber: number;
  readonly room: Room;
  readonly config: PendulumConfig;
  /** Wspólne liczby zabójczych prób: kara i nagroda. */
  readonly trial: DeadlyTrialConfig;
  readonly view: DungeonView;
  readonly party: Party;
  readonly effects: CombatEffects;
  /** Strumień RNG próby: fazy pasów i przedmioty w nagrodzie. */
  readonly rng: Rng;
  /** Co-op: przy zamknięciu krat ściąga partnera spoza pokoju do bohatera w środku. */
  readonly gather: (anchor: Player, room: Room) => void;
  readonly poolFor: (hero: Player) => readonly ItemDefinition[];
  readonly dropLoot: (at: Vector2, drops: readonly LootDrop[]) => void;
  readonly onPlayerHit: (player: Player) => void;
}

/**
 * Próba Wahadeł (krok 197): pusty pokój z ołtarzem startowym przy wejściu i metą na drugim końcu; w poprzek drogi
 * kołyszą się belki i kosy w narastającym rytmie. [E] zamyka kraty; trafiony bohater zostaje z 25 HP, a próba kończy się
 * bez nagrody; komplet żywych bohaterów na mecie — 2 przedmioty i złoto. W co-opie płytki wstrzymują pasy, a bot-partner
 * przechodzi pasy sam, w oknach między belkami.
 */
export class PendulumSite {
  readonly layout: PendulumLayout;
  private readonly state: PendulumState;
  private readonly view: PendulumView;
  private readonly prompt: UiText;
  private readonly status: UiText;
  private readonly origin: Vector2;
  private readonly startAt: Vector2;
  private readonly finishAt: Vector2;
  private readonly entrances: TilePoint[];
  private readonly coop: boolean;
  private readonly beatAt: number[];
  private activator: Player | null = null;
  private activatable = false;
  private opened = false;

  constructor(private readonly deps: PendulumSiteDeps) {
    const { room, config, rng, scene, party } = deps;
    this.coop = party.members.length > 1;
    this.origin = { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE };
    this.entrances = findRoomEntrances(deps.floor, room);
    // Koniec startowy — od strony wejść do pokoju (ołtarz nie wypada na drugim końcu drogi gracza).
    const dims = pendulumDims(room.width, room.height);
    const along = this.entrances.map((e) => (dims.axis === 'x' ? e.x - room.x + 0.5 : e.y - room.y + 0.5) * TILE_SIZE);
    const mean = along.length > 0 ? along.reduce((a, b) => a + b, 0) / along.length : 0;
    const flip = mean > (dims.length * TILE_SIZE) / 2;
    this.layout = planPendulumLayout(room.width, room.height, TILE_SIZE, config, this.coop, flip, rng);
    this.state = new PendulumState(this.layout, config);
    this.beatAt = this.layout.lanes.map(() => Number.NEGATIVE_INFINITY);
    this.view = new PendulumView(scene, this.origin, this.layout, config);
    this.startAt = this.view.worldAt(this.layout.startAltar.u, this.layout.startAltar.v);
    this.finishAt = this.view.worldAt(this.layout.finishAltar.u, this.layout.finishAltar.v);
    this.prompt = uiText(scene, this.startAt.x, this.startAt.y - 30, PENDULUM_VISUAL.prompt, { color: DEADLY_TRIAL_VISUAL.prompt, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.status = uiText(scene, this.startAt.x, this.startAt.y - 34, '', { color: PENDULUM_VISUAL.colors.go, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.view.drawAltars(0, false);
    this.view.draw(this.frame(0));
  }

  get phase(): PendulumPhase {
    return this.state.phase;
  }

  get roomId(): number {
    return this.deps.room.id;
  }

  /** Ikonka na minimapie, dopóki ołtarz nie został uruchomiony. */
  get markerPending(): boolean {
    return this.state.phase === PendulumPhase.Idle;
  }

  get canActivate(): boolean {
    return this.activatable;
  }

  /** Próba trwa (kraty zamknięte). */
  get active(): boolean {
    return this.state.active;
  }

  private slotOf(hero: Player): 0 | 1 {
    return this.deps.party.members.indexOf(hero) === 1 ? 1 : 0;
  }

  private uvOf(point: Vector2): { u: number; v: number } {
    return localToUv(this.layout, { x: point.x - this.origin.x, y: point.y - this.origin.y });
  }

  private heroes(): PendulumHero[] {
    return this.deps.party.living.map((hero) => ({ slot: this.slotOf(hero), ...this.uvOf(hero) }));
  }

  /**
   * Cel dla bota-partnera (świat): od pasa do pasa po krawędzi pokoju, w oknach między belkami. W wstępie, po wygranej
   * i po porażce stoi. null — próba nie trwa (bot idzie za graczem jak zawsze).
   */
  refugeFor(from: Vector2): Vector2 | null {
    if (!this.state.active) return null;
    if (this.state.phase !== PendulumPhase.Run) return from;
    const target = pendulumBotTarget(this.layout, this.state, this.uvOf(from), this.deps.config);
    return this.view.worldAt(target.u, target.v);
  }

  update(now: number, interactPressed: (hero: Player) => boolean): void {
    const { party, config } = this.deps;
    this.activatable = false;
    if (this.state.phase === PendulumPhase.Done) return;

    if (this.state.phase === PendulumPhase.Idle) {
      const hero = party.nearestLiving(this.startAt);
      const near = hero !== null && hero !== undefined && Math.hypot(hero.x - this.startAt.x, hero.y - this.startAt.y) <= config.interactRadius;
      this.prompt.setVisible(near);
      this.activatable = near;
      this.view.drawAltars(now, false);
      if (near && interactPressed(hero)) this.activate(hero, now);
      return;
    }

    const events = this.state.update(now, this.heroes());
    for (const event of events) this.handle(event, now);
    if (events.some((e) => e.kind === 'done')) return;
    this.view.drawAltars(now, false);
    this.view.draw(this.frame(now));
  }

  private frame(now: number): PendulumFrame {
    const heroes = this.state.phase === PendulumPhase.Idle ? [] : this.heroes();
    return {
      now,
      phase: this.state.phase,
      windup: this.state.windupProgress(now),
      lanes: this.layout.lanes.map((lane) => ({
        barV: this.state.barV(lane.index),
        held: this.state.laneHeld(lane.index),
        speed: this.state.laneSpeed(lane.index),
        beatAt: this.beatAt[lane.index] ?? Number.NEGATIVE_INFINITY,
      })),
      plates: this.layout.plates.map((plate, i) => {
        const { charge, locked } = this.state.plateCharge(i);
        const occupied = heroes.some((h) => Math.hypot(h.u - plate.u, h.v - plate.v) <= this.deps.config.plate.radius);
        return { charge, locked, occupied };
      }),
    };
  }

  private activate(hero: Player, now: number): void {
    if (!this.state.start(now)) return;
    this.activator = hero;
    this.prompt.setVisible(false);
    const { scene, effects, room } = this.deps;
    for (const gate of this.entrances) this.deps.view.sealGate(gate);
    this.deps.gather(hero, room);
    screenFx.shake(scene.cameras.main, PENDULUM_VISUAL.shake.windup.ms, PENDULUM_VISUAL.shake.windup.intensity, { force: true });
    effects.impact(this.startAt.x, this.startAt.y, TILE_SIZE * 0.5);
    sound.play(SoundCue.GatesSlam, this.startAt);
    this.say(PENDULUM_VISUAL.text.go, PENDULUM_VISUAL.colors.go);
    diag.note('pendulums-start', { floor: this.deps.floorNumber, lanes: this.layout.lanes.length, coop: this.coop });
  }

  private say(text: string, color: string): void {
    this.status.setText(text).setColor(color).setVisible(true);
  }

  private handle(event: PendulumEvent, now: number): void {
    const { effects, scene, party } = this.deps;
    const T = PENDULUM_VISUAL.text;
    switch (event.kind) {
      case 'run-start':
        sound.play(SoundCue.UiConfirm, this.startAt);
        break;
      case 'beat': {
        this.beatAt[event.lane] = now;
        const lane = this.layout.lanes[event.lane];
        if (lane) sound.play(SoundCue.UiMove, this.view.worldAt(lane.u, this.layout.acrossPx / 2));
        break;
      }
      case 'hold':
        if (event.on) {
          const lane = this.layout.lanes[event.lane];
          if (lane) effects.floatingText(this.view.worldAt(lane.u, this.layout.acrossPx / 2).x, this.view.worldAt(lane.u, this.layout.acrossPx / 2).y - 10, T.hold, PENDULUM_VISUAL.colors.hold);
          sound.play(SoundCue.UiConfirm, this.startAt);
        }
        break;
      case 'reach':
        sound.play(SoundCue.UiConfirm, this.finishAt);
        break;
      case 'win':
        this.say(T.win, PENDULUM_VISUAL.colors.win);
        effects.impact(this.finishAt.x, this.finishAt.y, 18);
        break;
      case 'hit': {
        const named = party.members[event.hero];
        const victim = named && party.living.includes(named) ? named : (this.activator && party.living.includes(this.activator) ? this.activator : party.leader);
        this.say(T.lost, PENDULUM_VISUAL.colors.fail);
        const damage = trialPenalty(victim.health.value, this.deps.trial);
        if (victim.applyTrialPenalty(damage, now)) this.deps.onPlayerHit(victim);
        effects.floatingText(victim.x, victim.y - 14, T.shock, PENDULUM_VISUAL.colors.fail);
        effects.impact(victim.x, victim.y, 16);
        screenFx.shake(scene.cameras.main, PENDULUM_VISUAL.shake.fail.ms, PENDULUM_VISUAL.shake.fail.intensity, { force: true });
        sound.play(SoundCue.Explosion, victim);
        diag.note('pendulums-fail', { floor: this.deps.floorNumber, lane: event.lane, hero: event.hero, damage });
        break;
      }
      case 'done':
        this.finish(event.won);
        break;
    }
  }

  /** Koniec próby: kraty w górę, belki znikają; po wygranej nagroda przy mecie. */
  private finish(won: boolean): void {
    if (this.opened) return;
    this.opened = true;
    for (const gate of this.entrances) this.deps.view.releaseGate(gate);
    this.view.clear();
    this.view.drawAltars(0, true);
    this.status.setVisible(false);
    if (!won) {
      diag.note('pendulums-lost', { floor: this.deps.floorNumber });
      return;
    }
    const { rng, floorNumber, trial } = this.deps;
    const owner = this.activator ?? this.deps.party.leader;
    const pool = [...this.deps.poolFor(owner)];
    const drops: LootDrop[] = [{ kind: PickupKind.Gold, amount: eventGold(trial.reward, floorNumber) }];
    for (let i = 0; i < trial.rewardItems && pool.length > 0; i++) {
      drops.push({ kind: PickupKind.Item, itemId: pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id });
    }
    this.deps.dropLoot({ x: this.finishAt.x, y: this.finishAt.y + 14 }, drops);
    this.deps.effects.impact(this.finishAt.x, this.finishAt.y, 18);
    sound.play(SoundCue.Shrine, this.finishAt);
    diag.note('pendulums-survived', { floor: floorNumber });
  }
}
