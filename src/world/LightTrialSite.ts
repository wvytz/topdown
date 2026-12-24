import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import { LIGHT_TRIAL_VISUAL } from '@/config/lightTrialConfig';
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
import { LightTrialView } from '@/effects/LightTrialView';
import { screenFx } from '@/effects/ScreenFx';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import { trialPenalty } from '@/systems/DeadlyTrials';
import type { LightEvent, LightLayout, LightTrialConfig } from '@/systems/LightTrial';
import { LightPhase, LightTrialState, planLightLayout, torchCenter } from '@/systems/LightTrial';
import { eventGold } from '@/systems/RoomEvents';
import { UiText, uiText } from '@/ui/UiText';

export interface LightTrialSiteDeps {
  readonly scene: Phaser.Scene;
  readonly floor: DungeonFloor;
  readonly floorNumber: number;
  readonly room: Room;
  readonly config: LightTrialConfig;
  /** Wspólne liczby zabójczych prób: kara i nagroda. */
  readonly trial: DeadlyTrialConfig;
  readonly view: DungeonView;
  readonly party: Party;
  readonly effects: CombatEffects;
  /** Strumień RNG próby: układ pochodni i przedmioty w nagrodzie. */
  readonly rng: Rng;
  /** Co-op: przy zamknięciu krat ściąga partnera spoza pokoju do bohatera w środku. */
  readonly gather: (anchor: Player, room: Room) => void;
  readonly poolFor: (hero: Player) => readonly ItemDefinition[];
  readonly dropLoot: (at: Vector2, drops: readonly LootDrop[]) => void;
  readonly onPlayerHit: (player: Player) => void;
}

/**
 * Próba Pochodnie (krok 197): pusty pokój z ołtarzem. [E] zamyka kraty i gasi światło; bohater niesie iskrę i zapala
 * pochodnie, podchodząc do nich. Pochodnie wypalają się (te dalej od ołtarza szybciej) — trzeba, żeby paliły się
 * wszystkie naraz, zanim minie czas. Porażka zostawia winnemu 25 HP (wspólna kara kategorii); wygrana — 2 przedmioty
 * i złoto. W co-opie iskry i pochodnie mają dwie barwy, a bot-partner sam zapala swoje.
 */
export class LightTrialSite {
  readonly layout: LightLayout;
  private readonly state: LightTrialState;
  private readonly view: LightTrialView;
  private readonly aura: AltarAura;
  private readonly prompt: UiText;
  private readonly status: UiText;
  private readonly origin: Vector2;
  private readonly altarAt: Vector2;
  private readonly entrances: TilePoint[];
  private readonly coop: boolean;
  private activator: Player | null = null;
  private activatable = false;
  /** Które pochodnie każdy bohater ma w zasięgu iskry (zapalenie dopiero przy wejściu w zasięg). */
  private readonly inReach = new Map<Player, Set<number>>();
  private opened = false;

  constructor(private readonly deps: LightTrialSiteDeps) {
    const { room, config, rng, scene, party } = deps;
    this.coop = party.members.length > 1;
    this.entrances = findRoomEntrances(deps.floor, room);
    const localEntrances = this.entrances.map((t) => ({ tx: t.x - room.x, ty: t.y - room.y }));
    this.layout = planLightLayout(room.width, room.height, TILE_SIZE, localEntrances, config, this.coop, rng);
    this.state = new LightTrialState(this.layout, config);
    this.origin = { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE };
    this.altarAt = DungeonView.tileToWorldCenter(roomCenterTile(room));
    this.view = new LightTrialView(scene, this.origin, this.layout, this.coop);
    // Aura ołtarza (krok 204): mroczna obwódka z energią, która co kilka sekund wybucha bez szkody.
    this.aura = new AltarAura(scene, this.altarAt, 0);
    this.prompt = uiText(scene, this.altarAt.x, this.altarAt.y - 30, LIGHT_TRIAL_VISUAL.prompt, { color: DEADLY_TRIAL_VISUAL.prompt, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    // Napis stanu w górnym rzędzie pokoju (pochodnie stoją przy murze, więc napis leży tuż nad nimi, nad ołtarzem).
    this.status = uiText(scene, this.altarAt.x, this.altarAt.y - 44, '', { color: LIGHT_TRIAL_VISUAL.colors.dark, align: 'center' })
      .setOrigin(0.5, 0.5)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.view.drawAltar(this.altarAt, 0, false);
    this.drawFrame(0);
  }

  get phase(): LightPhase {
    return this.state.phase;
  }

  get roomId(): number {
    return this.deps.room.id;
  }

  /** Ikonka na minimapie, dopóki ołtarz nie został uruchomiony. */
  get markerPending(): boolean {
    return this.state.phase === LightPhase.Idle;
  }

  get canActivate(): boolean {
    return this.activatable;
  }

  /** Próba trwa (kraty zamknięte). */
  get active(): boolean {
    return this.state.active;
  }

  /** Czyja to pochodnia: w co-opie jej właściciel (gdy żyje), inaczej każdy. */
  private ownerOf(torchId: number): 0 | 1 | null {
    if (!this.coop) return null;
    const owner = this.layout.torches[torchId]?.owner ?? null;
    if (owner === null) return null;
    const member = this.deps.party.members[owner];
    return member && this.deps.party.living.includes(member) ? owner : null;
  }

  private slotOf(hero: Player): 0 | 1 {
    return this.deps.party.members.indexOf(hero) === 1 ? 1 : 0;
  }

  private torchWorld(torchId: number): Vector2 {
    const c = torchCenter(this.layout, this.layout.torches[torchId]!);
    return { x: this.origin.x + c.x, y: this.origin.y + c.y };
  }

  /**
   * Cel dla bota-partnera (świat): najbliższa zgaszona pochodnia jego barwy. Gdy bot stoi tuż przy zgaszonej pochodni
   * (wypaliła się pod nim), odchodzi za zasięg iskry i wraca — iskra zapala dopiero przy wejściu w zasięg.
   * Poza grą, i gdy wszystkie jego pochodnie płoną, stoi. null — próba nie trwa.
   */
  refugeFor(from: Vector2, now: number): Vector2 | null {
    if (!this.state.active) return null;
    // Bot poza pokojem (kraty zamknięte): zwykłe dołączanie do gracza — samo go ściągnie do środka.
    const tx = Math.floor((from.x - this.origin.x) / TILE_SIZE);
    const ty = Math.floor((from.y - this.origin.y) / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= this.layout.widthTiles || ty >= this.layout.heightTiles) return null;
    if (this.state.phase !== LightPhase.Play) return from;
    const hero = this.deps.party.nearestLiving(from);
    if (!hero) return null;
    const slot = this.slotOf(hero);
    let best: { id: number; d: number } | null = null;
    for (const torch of this.layout.torches) {
      if (this.state.isLit(torch.id, now) || (this.coop && this.ownerOf(torch.id) !== slot)) continue;
      const at = this.torchWorld(torch.id);
      const d = Math.hypot(at.x - from.x, at.y - from.y);
      if (!best || d < best.d) best = { id: torch.id, d };
    }
    if (!best) return from;
    if (best.d <= this.deps.config.igniteRadius) return this.altarAt;
    return this.torchWorld(best.id);
  }

  update(now: number, interactPressed: (hero: Player) => boolean): void {
    const { party, config } = this.deps;
    this.activatable = false;
    if (this.state.phase === LightPhase.Done) return;
    this.aura.update(now);

    if (this.state.phase === LightPhase.Idle) {
      const hero = party.nearestLiving(this.altarAt);
      const near = hero !== null && hero !== undefined && Math.hypot(hero.x - this.altarAt.x, hero.y - this.altarAt.y) <= config.interactRadius;
      this.prompt.setVisible(near);
      this.activatable = near;
      this.view.drawAltar(this.altarAt, now, false);
      if (near && interactPressed(hero)) this.activate(hero, now);
      return;
    }

    const events: LightEvent[] = [];
    this.detectIgnitions(now, events);
    events.push(...this.state.update(now, (id) => this.ownerOf(id)));
    for (const event of events) this.handle(event, now);
    if (events.some((e) => e.kind === 'done')) return;
    this.view.drawAltar(this.altarAt, now, false);
    if (this.state.phase === LightPhase.Play) this.say(LIGHT_TRIAL_VISUAL.text.count(this.state.litCount(now), this.state.total), LIGHT_TRIAL_VISUAL.colors.dark);
    this.drawFrame(now);
  }

  private drawFrame(now: number): void {
    const { party } = this.deps;
    const phase = this.state.phase;
    const age = this.state.phaseAge(now);
    const { windupMs, winHoldMs } = this.deps.config.timing;
    let darkness = 0;
    if (phase === LightPhase.Windup) darkness = Math.min(1, age / windupMs);
    else if (phase === LightPhase.Play || phase === LightPhase.Fail) darkness = 1;
    else if (phase === LightPhase.Win) darkness = Math.max(0, 1 - age / winHoldMs);
    this.view.draw(
      {
        now,
        phase,
        darkness,
        fuses: this.layout.torches.map((t) => this.state.fuse(t.id, now)),
        timeLeft: this.state.timeLeft(now),
        heroes: party.living.map((hero) => ({ x: hero.x, y: hero.y, slot: this.slotOf(hero) })),
        coop: this.coop,
      },
      this.altarAt,
    );
  }

  private activate(hero: Player, now: number): void {
    if (!this.state.start(now)) return;
    this.activator = hero;
    this.aura.finish(now);
    this.prompt.setVisible(false);
    const { scene, effects, room } = this.deps;
    for (const gate of this.entrances) this.deps.view.sealGate(gate);
    this.deps.gather(hero, room);
    screenFx.shake(scene.cameras.main, LIGHT_TRIAL_VISUAL.shake.windup.ms, LIGHT_TRIAL_VISUAL.shake.windup.intensity, { force: true });
    effects.impact(this.altarAt.x, this.altarAt.y, TILE_SIZE * 0.5);
    sound.play(SoundCue.GatesSlam, this.altarAt);
    sound.play(SoundCue.CandleSnuff, this.altarAt);
    this.say(LIGHT_TRIAL_VISUAL.text.dark, LIGHT_TRIAL_VISUAL.colors.dark);
    diag.note('torches-start', { floor: this.deps.floorNumber, torches: this.layout.torches.length, coop: this.coop });
  }

  /** Iskra zapala pochodnię, gdy bohater wchodzi w jej zasięg (stanie obok od wcześniej nie zapala jej od nowa). */
  private detectIgnitions(now: number, events: LightEvent[]): void {
    const { party, config } = this.deps;
    for (const hero of party.living) {
      const before = this.inReach.get(hero) ?? new Set<number>();
      const reach = new Set<number>();
      for (const torch of this.layout.torches) {
        const at = this.torchWorld(torch.id);
        if (Math.hypot(hero.x - at.x, hero.y - at.y) > config.igniteRadius) continue;
        reach.add(torch.id);
        if (before.has(torch.id)) continue;
        events.push(...this.state.ignite(now, torch.id, this.slotOf(hero), this.ownerOf(torch.id)));
      }
      this.inReach.set(hero, reach);
    }
  }

  private say(text: string, color: string): void {
    this.status.setText(text).setColor(color).setVisible(true);
  }

  private handle(event: LightEvent, now: number): void {
    const { effects, scene } = this.deps;
    const T = LIGHT_TRIAL_VISUAL.text;
    switch (event.kind) {
      case 'play-start':
        sound.play(SoundCue.UiConfirm, this.altarAt);
        break;
      case 'ignite': {
        const at = this.torchWorld(event.torch);
        effects.impact(at.x, at.y - 10, 6);
        sound.play(SoundCue.UiConfirm, at);
        break;
      }
      case 'burnout': {
        const at = this.torchWorld(event.torch);
        effects.impact(at.x, at.y - 10, 5);
        sound.play(SoundCue.CandleSnuff, at);
        break;
      }
      case 'win':
        this.say(T.win, LIGHT_TRIAL_VISUAL.colors.win);
        effects.impact(this.altarAt.x, this.altarAt.y, 18);
        break;
      case 'fail': {
        const { party } = this.deps;
        const named = event.culprit === null ? null : party.members[event.culprit];
        const victim = named && party.living.includes(named) ? named : this.activator && party.living.includes(this.activator) ? this.activator : party.leader;
        this.say(T.lost, LIGHT_TRIAL_VISUAL.colors.fail);
        const damage = trialPenalty(victim.health.value, this.deps.trial);
        if (victim.applyTrialPenalty(damage, now)) this.deps.onPlayerHit(victim);
        effects.floatingText(victim.x, victim.y - 14, T.shock, LIGHT_TRIAL_VISUAL.colors.fail);
        effects.impact(victim.x, victim.y, 16);
        screenFx.shake(scene.cameras.main, LIGHT_TRIAL_VISUAL.shake.fail.ms, LIGHT_TRIAL_VISUAL.shake.fail.intensity, { force: true });
        sound.play(SoundCue.Explosion, victim);
        diag.note('torches-fail', { floor: this.deps.floorNumber, damage, lit: this.state.litCount(now) });
        break;
      }
      case 'done':
        this.finish(event.won);
        break;
    }
  }

  /** Koniec próby: kraty w górę, światło wraca; po wygranej nagroda z ołtarza. */
  private finish(won: boolean): void {
    if (this.opened) return;
    this.opened = true;
    for (const gate of this.entrances) this.deps.view.releaseGate(gate);
    this.view.clearFire();
    this.aura.destroy();
    this.view.drawAltar(this.altarAt, 0, true);
    this.status.setVisible(false);
    if (!won) {
      diag.note('torches-lost', { floor: this.deps.floorNumber });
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
    diag.note('torches-survived', { floor: floorNumber });
  }
}
