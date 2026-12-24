import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import { MEMORY_VISUAL } from '@/config/memoryConfig';
import { TILE_SIZE } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import type { ItemDefinition, LootDrop } from '@/core/lootTypes';
import { PickupKind } from '@/core/lootTypes';
import type { Rng } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { findRoomEntrances } from '@/dungeon/arenaGates';
import { DungeonView } from '@/dungeon/DungeonView';
import { roomCenterTile } from '@/dungeon/trialRooms';
import type { CombatEffects } from '@/effects/CombatEffects';
import { AltarAura } from '@/effects/AltarAura';
import { MemoryView } from '@/effects/MemoryView';
import { screenFx } from '@/effects/ScreenFx';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import { trialPenalty } from '@/systems/DeadlyTrials';
import type { MemoryConfig, MemoryEvent, MemoryLayout } from '@/systems/Memory';
import { MemoryPhase, MemoryState, memoryPath, nearestFreeTile, planMemoryLayout, plateUnder, tileOf } from '@/systems/Memory';
import { eventGold } from '@/systems/RoomEvents';
import { UiText, uiText } from '@/ui/UiText';

export interface MemorySiteDeps {
  readonly scene: Phaser.Scene;
  readonly floor: DungeonFloor;
  readonly floorNumber: number;
  readonly room: Room;
  readonly config: MemoryConfig;
  /** Wspólne liczby zabójczych prób: kara i nagroda. */
  readonly trial: DeadlyTrialConfig;
  readonly view: DungeonView;
  readonly party: Party;
  readonly effects: CombatEffects;
  /** Strumień RNG próby: układ płytek, sekwencja, przedmioty w nagrodzie. */
  readonly rng: Rng;
  /** Co-op: przy zamknięciu krat ściąga partnera spoza pokoju do bohatera w środku. */
  readonly gather: (anchor: Player, room: Room) => void;
  readonly poolFor: (hero: Player) => readonly ItemDefinition[];
  readonly dropLoot: (at: Vector2, drops: readonly LootDrop[]) => void;
  readonly onPlayerHit: (player: Player) => void;
}

/**
 * Próba Memory (krok 195): pusty pokój z ołtarzem i siatką płytek. [E] zamyka kraty, runy na płytkach świecą po kolei, a bohater
 * musi wejść na nie w tej samej kolejności, 2 s na krok; sekwencja rośnie z rundy na rundę. Pomyłka albo spóźnienie to
 * porażenie (bohater, który zawinił, zostaje z 25 HP) i koniec próby bez nagrody; komplet rund — 2 przedmioty i złoto.
 * W co-opie płytki są podzielone między bohaterów (szachownica), a bot-partner dostaje drogę omijającą płytki.
 */
export class MemorySite {
  readonly layout: MemoryLayout;
  private readonly state: MemoryState;
  private readonly view: MemoryView;
  private readonly aura: AltarAura;
  private readonly prompt: UiText;
  private readonly status: UiText;
  private readonly origin: Vector2;
  private readonly altarAt: Vector2;
  private readonly entrances: TilePoint[];
  private readonly coop: boolean;
  private activator: Player | null = null;
  private activatable = false;
  private lastPlate = new Map<Player, number | null>();
  private done = new Set<number>();
  private lastLit: number | null = null;
  private opened = false;

  constructor(private readonly deps: MemorySiteDeps) {
    const { room, config, rng, scene, party } = deps;
    this.coop = party.members.length > 1;
    this.layout = planMemoryLayout(room.width, room.height, TILE_SIZE, config, this.coop, rng);
    this.state = new MemoryState(this.layout, config);
    this.origin = { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE };
    this.altarAt = DungeonView.tileToWorldCenter(roomCenterTile(room));
    this.entrances = findRoomEntrances(deps.floor, room);
    this.view = new MemoryView(scene, this.origin, this.layout);
    // Aura ołtarza (krok 204): mroczna obwódka z energią, która co kilka sekund wybucha bez szkody.
    this.aura = new AltarAura(scene, this.altarAt, 0);
    this.prompt = uiText(scene, this.altarAt.x, this.altarAt.y - 30, MEMORY_VISUAL.prompt, { color: DEADLY_TRIAL_VISUAL.prompt, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    // Napis stanu w górnym, wolnym rzędzie pokoju (płytki zaczynają się od drugiego kafla), nad siatką płytek.
    this.status = uiText(scene, this.origin.x + (room.width * TILE_SIZE) / 2, this.origin.y + TILE_SIZE / 2, '', { color: MEMORY_VISUAL.colors.watch, align: 'center' })
      .setOrigin(0.5, 0.5)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.view.drawAltar(this.altarAt, 0, false);
    this.view.draw({ now: 0, phase: MemoryPhase.Idle, lit: null, timeLeft: 1, done: this.done, coop: this.coop }, this.altarAt);
  }

  get phase(): MemoryPhase {
    return this.state.phase;
  }

  get roomId(): number {
    return this.deps.room.id;
  }

  /** Ikonka na minimapie, dopóki ołtarz nie został uruchomiony. */
  get markerPending(): boolean {
    return this.state.phase === MemoryPhase.Idle;
  }

  get canActivate(): boolean {
    return this.activatable;
  }

  /** Próba trwa (kraty zamknięte). */
  get active(): boolean {
    return this.state.active;
  }

  /** Kto zalicza płytkę: w co-opie jej właściciel (gdy żyje), inaczej każdy. */
  private ownerOf(plateId: number): 0 | 1 | null {
    if (!this.coop) return null;
    const owner = this.layout.plates[plateId]?.owner ?? null;
    if (owner === null) return null;
    const member = this.deps.party.members[owner];
    return member && this.deps.party.living.includes(member) ? owner : null;
  }

  private slotOf(hero: Player): 0 | 1 {
    return this.deps.party.members.indexOf(hero) === 1 ? 1 : 0;
  }

  private localOf(point: Vector2): Vector2 {
    return { x: point.x - this.origin.x, y: point.y - this.origin.y };
  }

  private worldOfTile(tile: { tx: number; ty: number }): Vector2 {
    return { x: this.origin.x + (tile.tx + 0.5) * TILE_SIZE, y: this.origin.y + (tile.ty + 0.5) * TILE_SIZE };
  }

  /**
   * Cel dla bota-partnera (świat): gdy jego krok — droga po kaflach omijająca płytki do płytki z sekwencji; w pozostałym
   * czasie stoi (zeszłoby z płytki, gdyby na niej stał). null — próba nie trwa albo bot jest poza pokojem.
   */
  refugeFor(from: Vector2): Vector2 | null {
    if (!this.state.active) return null;
    const hero = this.deps.party.nearestLiving(from);
    if (!hero) return null;
    const tile = tileOf(this.layout, this.localOf(from));
    if (!tile) return null;
    const expected = this.state.expected;
    if (expected && this.coop && this.ownerOf(expected.id) === this.slotOf(hero)) {
      const path = memoryPath(this.layout, tile, { tx: expected.tx, ty: expected.ty });
      const next = path?.[0];
      if (next) return this.worldOfTile(next);
    }
    if (plateUnder(this.layout, this.localOf(from), this.deps.config.plateHalf + 2)) return this.worldOfTile(nearestFreeTile(this.layout, tile));
    return from;
  }

  update(now: number, interactPressed: (hero: Player) => boolean): void {
    const { party, config } = this.deps;
    this.activatable = false;
    if (this.state.phase === MemoryPhase.Done) return;
    this.aura.update(now);

    if (this.state.phase === MemoryPhase.Idle) {
      const hero = party.nearestLiving(this.altarAt);
      const near = hero !== null && hero !== undefined && Math.hypot(hero.x - this.altarAt.x, hero.y - this.altarAt.y) <= config.interactRadius;
      this.prompt.setVisible(near);
      this.activatable = near;
      this.view.drawAltar(this.altarAt, now, false);
      if (near && interactPressed(hero)) this.activate(hero, now);
      return;
    }

    const events: MemoryEvent[] = [];
    this.detectSteps(now, events);
    events.push(...this.state.update(now, (id) => this.ownerOf(id)));
    for (const event of events) this.handle(event, now);

    const lit = this.state.litPlate(now);
    if (lit !== null && lit !== this.lastLit) sound.play(SoundCue.UiMove, this.altarAt);
    this.lastLit = lit;
    if (events.some((e) => e.kind === 'done')) return;
    this.view.drawAltar(this.altarAt, now, false);
    this.view.draw({ now, phase: this.state.phase, lit, timeLeft: this.state.stepTimeLeft(now), done: this.done, coop: this.coop }, this.altarAt);
  }

  private activate(hero: Player, now: number): void {
    if (!this.state.start(now)) return;
    this.activator = hero;
    this.aura.finish(now);
    this.prompt.setVisible(false);
    const { scene, effects, room } = this.deps;
    for (const gate of this.entrances) this.deps.view.sealGate(gate);
    this.deps.gather(hero, room);
    screenFx.shake(scene.cameras.main, MEMORY_VISUAL.shake.windup.ms, MEMORY_VISUAL.shake.windup.intensity, { force: true });
    effects.impact(this.altarAt.x, this.altarAt.y, TILE_SIZE * 0.5);
    sound.play(SoundCue.GatesSlam, this.altarAt);
    this.say(MEMORY_VISUAL.text.watch, MEMORY_VISUAL.colors.watch);
    diag.note('memory-start', { floor: this.deps.floorNumber, plates: this.layout.plates.length, coop: this.coop });
  }

  /** Wejście na płytkę liczy się przy przekroczeniu jej granicy (stanie na niej od wcześniej nie jest krokiem). */
  private detectSteps(now: number, events: MemoryEvent[]): void {
    const { party, config } = this.deps;
    for (const hero of party.living) {
      const plate = plateUnder(this.layout, this.localOf({ x: hero.x, y: hero.y }), config.plateHalf);
      const id = plate?.id ?? null;
      const before = this.lastPlate.get(hero) ?? null;
      this.lastPlate.set(hero, id);
      if (id === null || id === before) continue;
      events.push(...this.state.stepOn(now, id, this.slotOf(hero), this.ownerOf(id)));
      if (this.state.phase === MemoryPhase.Fail) break;
    }
  }

  private say(text: string, color: string): void {
    this.status.setText(text).setColor(color).setVisible(true);
  }

  private handle(event: MemoryEvent, now: number): void {
    const { effects, scene } = this.deps;
    const T = MEMORY_VISUAL.text;
    switch (event.kind) {
      case 'show-start':
        this.done.clear();
        this.say(`${T.round(event.round + 1, this.state.rounds)}  ${T.watch}`, MEMORY_VISUAL.colors.watch);
        break;
      case 'input-start':
        this.say(T.go, MEMORY_VISUAL.colors.go);
        sound.play(SoundCue.UiConfirm, this.altarAt);
        break;
      case 'step-ok':
        this.done.add(event.plate);
        this.view.flash(event.plate, MEMORY_VISUAL.ok, now);
        sound.play(SoundCue.UiConfirm, this.altarAt);
        break;
      case 'round-ok':
        sound.play(SoundCue.Shrine, this.altarAt);
        break;
      case 'win':
        this.say(T.win, MEMORY_VISUAL.colors.win);
        effects.impact(this.altarAt.x, this.altarAt.y, 18);
        break;
      case 'fail': {
        const { party } = this.deps;
        const named = event.culprit === null ? null : party.members[event.culprit];
        const victim = named && party.living.includes(named) ? named : (this.activator && party.living.includes(this.activator) ? this.activator : party.leader);
        if (event.plate !== null) this.view.flash(event.plate, MEMORY_VISUAL.fail, now);
        this.say(event.reason === 'late' ? T.late : T.lost, MEMORY_VISUAL.colors.fail);
        const damage = trialPenalty(victim.health.value, this.deps.trial);
        if (victim.applyTrialPenalty(damage, now)) this.deps.onPlayerHit(victim);
        effects.floatingText(victim.x, victim.y - 14, T.shock, MEMORY_VISUAL.colors.fail);
        effects.impact(victim.x, victim.y, 16);
        screenFx.shake(scene.cameras.main, MEMORY_VISUAL.shake.fail.ms, MEMORY_VISUAL.shake.fail.intensity, { force: true });
        sound.play(SoundCue.Explosion, victim);
        diag.note('memory-fail', { floor: this.deps.floorNumber, reason: event.reason, damage, round: this.state.round, step: this.state.step });
        break;
      }
      case 'done':
        this.finish(event.won);
        break;
    }
  }

  /** Koniec próby: kraty w górę, płytki gasną; po wygranej nagroda z ołtarza. */
  private finish(won: boolean): void {
    if (this.opened) return;
    this.opened = true;
    for (const gate of this.entrances) this.deps.view.releaseGate(gate);
    this.view.clearPlates();
    this.aura.destroy();
    this.view.drawAltar(this.altarAt, 0, true);
    this.status.setVisible(false);
    if (!won) {
      diag.note('memory-lost', { floor: this.deps.floorNumber });
      return;
    }
    const { rng, floorNumber, trial } = this.deps;
    const owner = this.activator ?? this.deps.party.leader;
    const pool = [...this.deps.poolFor(owner)];
    const drops: LootDrop[] = [{ kind: PickupKind.Gold, amount: eventGold(trial.reward, floorNumber) }];
    for (let i = 0; i < trial.rewardItems && pool.length > 0; i++) {
      drops.push({ kind: PickupKind.Item, itemId: pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id });
    }
    this.deps.dropLoot({ x: this.altarAt.x, y: this.altarAt.y + 14 }, drops);
    this.deps.effects.impact(this.altarAt.x, this.altarAt.y, 18);
    sound.play(SoundCue.Shrine, this.altarAt);
    diag.note('memory-survived', { floor: floorNumber });
  }
}
