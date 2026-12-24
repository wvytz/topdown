import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import { FLOOD_VISUAL } from '@/config/floodConfig';
import { TILE_SIZE } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { DungeonFloor, Room, TilePoint } from '@/core/dungeonTypes';
import type { ItemDefinition, LootDrop } from '@/core/lootTypes';
import { PickupKind } from '@/core/lootTypes';
import type { Rng } from '@/core/random';
import { createRng, deriveSeed } from '@/core/random';
import type { Vector2 } from '@/core/types';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { findRoomEntrances } from '@/dungeon/arenaGates';
import { DungeonView } from '@/dungeon/DungeonView';
import type { CombatEffects } from '@/effects/CombatEffects';
import { AltarAura } from '@/effects/AltarAura';
import { FloodView } from '@/effects/FloodView';
import { screenFx } from '@/effects/ScreenFx';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import type { BotRefuge } from '@/ai/PartnerBotBrain';
import type { FloodBody, FloodConfig, FloodEvent, FloodLayout } from '@/systems/Flood';
import { FloodPhase, FloodState, assistDashDirection, planFloodHop, planFloodLayout, plateCenter, replanFloodRounds } from '@/systems/Flood';
import { eventGold } from '@/systems/RoomEvents';
import { UiText, uiText } from '@/ui/UiText';

/** Sól strumienia RNG losującego kolejność zatonięć przy uruchomieniu ołtarza. */
const FLOOD_ROUNDS_SALT = 0x5f1d;

export interface FloodSiteDeps {
  readonly scene: Phaser.Scene;
  readonly floor: DungeonFloor;
  readonly floorNumber: number;
  readonly room: Room;
  readonly config: FloodConfig;
  /** Wspólne liczby zabójczych prób: kara i nagroda. */
  readonly trial: DeadlyTrialConfig;
  readonly view: DungeonView;
  readonly party: Party;
  readonly effects: CombatEffects;
  /** Strumień RNG próby: układ wysp i przedmioty w nagrodzie. */
  readonly rng: Rng;
  /** Co-op: przy zamknięciu krat ściąga partnera spoza pokoju do bohatera w środku. */
  readonly gather: (anchor: Player, room: Room) => void;
  readonly poolFor: (hero: Player) => readonly ItemDefinition[];
  readonly dropLoot: (at: Vector2, drops: readonly LootDrop[]) => void;
  readonly onPlayerHit: (player: Player) => void;
  /** Bohater sterowany przez AI (bot-partner): jego dasha asysta nie dotyczy. */
  readonly isBot: (hero: Player) => boolean;
  /** Porażka w wodzie (krok 222): ekipa tonie i spada do Zatopionej cysterny (scena piętra zasypia). */
  readonly onSink: () => void;
}

/**
 * Zalewana komnata (kroki 198, 204): pusty pokój z ołtarzem na jednej z wypiętrzonych płyt. [E] zamyka kraty, trucizna
 * zalewa podłogę od muru do środka i zostają same płyty; potem toną po jednej (zapowiedź 1,5 s wcześniej), a trzeba
 * ratować się dashem z płyty na płytę, aż zostanie ostatnia — jeszcze chwila na niej i wygrana. W wodzie bohater brnie
 * (spowolnienie), a po chwili tonie: zostaje z 25 HP, a próba kończy się bez nagrody; wygrana — 2 przedmioty i złoto.
 * W co-opie pada każdy bohater osobno, ale porażka jednego kończy próbę dla obu; bot-partner skacze po płytach sam.
 * Ołtarz ma aurę (`effects/AltarAura`): mroczną obwódkę z energią, która co kilka sekund wybucha — bez szkody.
 */
export class FloodSite {
  /** Układ płyt; kolejność zatonięć losuje się od nowa przy każdym [E] (`rerollEachAttempt`). */
  layout: FloodLayout;
  private state: FloodState;
  private readonly view: FloodView;
  private readonly aura: AltarAura;
  private readonly prompt: UiText;
  private readonly status: UiText;
  private readonly origin: Vector2;
  private readonly altarAt: Vector2;
  private readonly entrances: TilePoint[];
  private activator: Player | null = null;
  private activatable = false;
  private opened = false;
  /** Zjazd ocalałej płyty trwa (po wygranej); przy końcu zjazdu ekran ciemnieje. */
  private descending = false;
  private faded = false;
  /** Kiedy ekipa spada pod wodę po porażce (po krótkim „TONIESZ!”); null — nie dotyczy. */
  private sinkAt: number | null = null;

  constructor(private readonly deps: FloodSiteDeps) {
    const { room, config, rng, scene } = deps;
    this.layout = planFloodLayout(room.width, room.height, TILE_SIZE, config, rng);
    this.state = new FloodState(this.layout, config);
    this.origin = { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE };
    const start = plateCenter(this.layout.plates[this.layout.startId]!);
    this.altarAt = { x: this.origin.x + start.x, y: this.origin.y + start.y };
    this.entrances = findRoomEntrances(deps.floor, room);
    this.view = new FloodView(scene, this.origin, this.layout);
    this.aura = new AltarAura(scene, this.altarAt, 0);
    this.prompt = uiText(scene, this.altarAt.x, this.altarAt.y - 30, FLOOD_VISUAL.prompt, { color: DEADLY_TRIAL_VISUAL.prompt, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.status = uiText(scene, this.origin.x + (room.width * TILE_SIZE) / 2, this.origin.y + TILE_SIZE / 2, '', { color: FLOOD_VISUAL.colors.rise, align: 'center' })
      .setOrigin(0.5, 0.5)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.view.draw(this.state, 0);
  }

  get phase(): FloodPhase {
    return this.state.phase;
  }

  get roomId(): number {
    return this.deps.room.id;
  }

  /** Ikonka na minimapie, dopóki ołtarz nie został uruchomiony. */
  get markerPending(): boolean {
    return this.state.phase === FloodPhase.Idle;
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

  private localOf(point: Vector2): Vector2 {
    return { x: point.x - this.origin.x, y: point.y - this.origin.y };
  }

  /**
   * Cel dla bota-partnera (świat) i znacznik dasha: stoi na wyspie startowej, potem skacze po wyspach do przełącznika
   * (`planFloodHop`). null — próba nie trwa.
   */
  refugeFor(from: Vector2, now: number): BotRefuge | null {
    const hop = planFloodHop(this.state, this.deps.config, this.localOf(from), now);
    if (!hop) return null;
    return { x: this.origin.x + hop.x, y: this.origin.y + hop.y, dash: hop.dash };
  }

  update(now: number, interactPressed: (hero: Player) => boolean): void {
    const { party, config } = this.deps;
    this.activatable = false;
    if (this.state.phase === FloodPhase.Done) return;

    if (this.state.phase === FloodPhase.Idle) {
      const hero = party.nearestLiving(this.altarAt);
      const near = hero !== null && hero !== undefined && Math.hypot(hero.x - this.altarAt.x, hero.y - this.altarAt.y) <= config.interactRadius;
      this.prompt.setVisible(near);
      this.activatable = near;
      this.view.draw(this.state, now);
      this.aura.update(now);
      if (near && interactPressed(hero)) this.activate(hero, now);
      return;
    }
    if (this.opened) return;
    this.aura.update(now);
    if (this.sinkAt !== null && now >= this.sinkAt) {
      this.sinkAt = null;
      this.deps.onSink();
      return;
    }

    const events: FloodEvent[] = this.state.update(now);
    const bodies: FloodBody[] = party.living.map((hero) => ({
      slot: this.slotOf(hero),
      x: hero.x - this.origin.x,
      y: hero.y - this.origin.y,
      dashing: hero.isDashing(now),
    }));
    events.push(...this.state.observe(now, bodies));
    // Brnięcie: kto stoi w wodzie poza dashem, idzie wolno — przerwy między płytami nie da się przejść piechotą.
    for (const hero of party.living) {
      const body = bodies[party.living.indexOf(hero)]!;
      if (this.state.wading(body, now)) hero.applyTerrainSlow(config.wade, now);
    }
    for (const event of events) this.handle(event, now);
    if (this.descending && !this.faded && this.state.descent(now) >= 0.68) {
      this.faded = true;
      const left = Math.max(120, (1 - this.state.descent(now)) * this.deps.config.timing.descentMs);
      this.deps.scene.cameras.main.fadeOut(left, 0, 0, 0);
    }
    if (events.some((e) => e.kind === 'done')) return;
    this.view.draw(this.state, now);
  }

  private activate(hero: Player, now: number): void {
    if (this.state.phase !== FloodPhase.Idle) return;
    if (this.deps.config.rerollEachAttempt) {
      // Test w laboratorium: kolejność zatonięć zależy od chwili uruchomienia, nie od seeda piętra — trasy nie da się zapamiętać.
      this.layout = replanFloodRounds(this.layout, this.deps.config, createRng(deriveSeed(Math.floor(now), FLOOD_ROUNDS_SALT)));
      this.state = new FloodState(this.layout, this.deps.config);
    }
    if (!this.state.start(now)) return;
    this.activator = hero;
    this.prompt.setVisible(false);
    const { scene, effects, room } = this.deps;
    for (const gate of this.entrances) this.deps.view.sealGate(gate);
    this.deps.gather(hero, room);
    screenFx.shake(scene.cameras.main, FLOOD_VISUAL.shake.windup.ms, FLOOD_VISUAL.shake.windup.intensity, { force: true });
    effects.impact(this.altarAt.x, this.altarAt.y, TILE_SIZE * 0.5);
    sound.play(SoundCue.GatesSlam, this.altarAt);
    this.aura.finish(now);
    this.installDashAssist();
    this.say(FLOOD_VISUAL.text.rise, FLOOD_VISUAL.colors.rise);
    diag.note('flood-start', { floor: this.deps.floorNumber, plates: this.layout.plates.length, coop: this.deps.party.members.length > 1 });
  }

  /**
   * Asysta dasha (krok 208): tylko na czas próby i tylko ludzkim bohaterom (nie botowi). Wyłączają ją flaga
   * `dashAssist.enabled` w configu i `?floodAssist=0` w adresie (porównanie z asystą i bez).
   */
  private installDashAssist(): void {
    const { config, party, isBot } = this.deps;
    const off = new URLSearchParams(window.location.search).get('floodAssist') === '0';
    if (!config.dashAssist.enabled || off) return;
    for (const hero of party.members) {
      if (isBot(hero)) continue;
      hero.dashAssist = (direction, at) =>
        assistDashDirection(this.layout, this.state, { x: hero.x - this.origin.x, y: hero.y - this.origin.y }, direction, hero.dashDistancePx, at, config);
    }
  }

  private clearDashAssist(): void {
    for (const hero of this.deps.party.members) hero.dashAssist = null;
  }

  private say(text: string, color: string): void {
    this.status.setText(text).setColor(color).setVisible(true);
  }

  private plateWorld(id: number): Vector2 {
    const c = plateCenter(this.layout.plates[id]!);
    return { x: this.origin.x + c.x, y: this.origin.y + c.y };
  }

  private handle(event: FloodEvent, now: number): void {
    const { effects, scene } = this.deps;
    const T = FLOOD_VISUAL.text;
    switch (event.kind) {
      case 'rise':
        sound.play(SoundCue.Explosion, this.altarAt);
        screenFx.shake(scene.cameras.main, 1500, 0.002, { force: true });
        break;
      case 'sinking':
        this.say(T.sink, FLOOD_VISUAL.colors.sink);
        break;
      case 'warn':
        sound.play(SoundCue.AmbRumble, this.plateWorld(event.plate));
        break;
      case 'sink': {
        const at = this.plateWorld(event.plate);
        this.view.sink(event.plate, now);
        effects.impact(at.x, at.y, TILE_SIZE * 0.8);
        sound.play(SoundCue.Explosion, at);
        break;
      }
      case 'win': {
        // Zjazd (krok 207): ocalała płyta z bohaterami jedzie w otwór; do końca zjazdu stoją na niej (unieruchomienie).
        this.say(T.win, FLOOD_VISUAL.colors.win);
        const at = this.plateWorld(this.layout.survivorId);
        effects.impact(at.x, at.y, TILE_SIZE * 0.8);
        sound.play(SoundCue.Shrine, at);
        sound.play(SoundCue.AmbRumble, at);
        screenFx.shake(scene.cameras.main, this.deps.config.timing.descentMs * 0.8, 0.0022, { force: true });
        for (const hero of this.deps.party.members) hero.applyRoot({ durationMs: this.deps.config.timing.descentMs, immunityMs: 0 }, now);
        this.descending = true;
        break;
      }
      case 'fail': {
        const { party } = this.deps;
        const named = party.members[event.slot];
        const victim = named && party.living.includes(named) ? named : this.activator && party.living.includes(this.activator) ? this.activator : party.leader;
        this.say(T.lost, FLOOD_VISUAL.colors.fail);
        // Krok 223 (decyzja właściciela): porażka w wodzie nie zostawia 25 HP — kara to sam spadek do Zatopionej cysterny,
        // a życie bohaterowie tracą dopiero tam (tlen, meduzy).
        effects.floatingText(victim.x, victim.y - 14, T.shock, FLOOD_VISUAL.colors.fail);
        effects.impact(victim.x, victim.y, 16);
        screenFx.shake(scene.cameras.main, FLOOD_VISUAL.shake.fail.ms, FLOOD_VISUAL.shake.fail.intensity, { force: true });
        sound.play(SoundCue.Explosion, victim);
        diag.note('flood-fail', { floor: this.deps.floorNumber });
        this.sinkAt = now + FLOOD_VISUAL.sinkDelayMs;
        break;
      }
      case 'done':
        this.finish(event.won);
        break;
    }
  }

  /**
   * Powrót z Zatopionej cysterny (krok 222): komnata jest już osuszona i otwarta, a bohaterowie wynurzają się w jej
   * środku, w otworze po zalaniu. Zwraca punkt wynurzenia (świat).
   */
  rescue(): Vector2 {
    this.sinkAt = null;
    this.finish(false);
    const room = this.deps.room;
    const center = { x: (room.x + room.width / 2) * TILE_SIZE, y: (room.y + room.height / 2) * TILE_SIZE };
    this.deps.party.members.forEach((hero, i) => {
      (hero.body as Phaser.Physics.Arcade.Body).reset(center.x + (i === 0 ? -12 : 12), center.y);
    });
    this.deps.effects.impact(center.x, center.y, TILE_SIZE * 0.8);
    return center;
  }

  /** Rząd komnaty wyboru po wynurzeniu (krok 223): pod północnym murem pokoju, tak szeroki, jak pokój pozwala. */
  vaultRow(): { readonly center: Vector2; readonly maxWidthPx: number } {
    const room = this.deps.room;
    return { center: { x: (room.x + room.width / 2) * TILE_SIZE, y: (room.y + 2) * TILE_SIZE }, maxWidthPx: Math.max(0, room.width * TILE_SIZE - 3 * TILE_SIZE) };
  }

  /** Koniec próby: woda opada, kraty w górę; po wygranej nagroda z ołtarza. */
  private finish(won: boolean): void {
    if (this.opened) return;
    this.opened = true;
    this.clearDashAssist();
    for (const gate of this.entrances) this.deps.view.releaseGate(gate);
    this.view.destroy();
    this.aura.destroy();
    this.status.setVisible(false);
    if (!won) {
      diag.note('flood-lost', { floor: this.deps.floorNumber });
      return;
    }
    const { rng, floorNumber, trial } = this.deps;
    const owner = this.activator ?? this.deps.party.leader;
    const pool = [...this.deps.poolFor(owner)];
    const drops: LootDrop[] = [{ kind: PickupKind.Gold, amount: eventGold(trial.reward, floorNumber) }];
    for (let i = 0; i < trial.rewardItems && pool.length > 0; i++) {
      drops.push({ kind: PickupKind.Item, itemId: pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id });
    }
    // Zjazd płyty (krok 207): bohaterowie lądują „piętro niżej” — przy wejściu do pokoju, a nagroda czeka obok nich.
    const room = this.deps.room;
    const door = this.entrances[0] ?? { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
    const tx = Math.min(room.x + room.width - 2, Math.max(room.x + 1, door.x));
    const ty = Math.min(room.y + room.height - 2, Math.max(room.y + 1, door.y));
    const landing = { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
    this.deps.party.members.forEach((hero, i) => {
      (hero.body as Phaser.Physics.Arcade.Body).reset(landing.x + i * 20, landing.y);
    });
    this.deps.scene.cameras.main.fadeIn(600, 0, 0, 0);
    const center = landing;
    this.deps.dropLoot(center, drops);
    this.deps.effects.impact(center.x, center.y, 18);
    sound.play(SoundCue.Shrine, center);
    diag.note('flood-survived', { floor: floorNumber });
  }
}
