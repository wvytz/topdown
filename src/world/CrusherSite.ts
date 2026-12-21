import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { CRUSHER_VISUAL } from '@/config/crusherConfig';
import type { DeadlyTrialConfig } from '@/config/deadlyTrialConfig';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { TILE_SIZE } from '@/config/gameConfig';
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
import { CrusherView } from '@/effects/CrusherView';
import { screenFx } from '@/effects/ScreenFx';
import type { Party } from '@/entities/Party';
import type { Player } from '@/entities/Player';
import { distance } from '@/systems/CombatMath';
import type { CrusherAxis, CrusherConfig, CrusherLayout } from '@/systems/Crusher';
import {
  CrumbleState,
  CrusherPhase,
  CrusherState,
  crumbleState,
  crusherDims,
  nicheCenters,
  planCrusherLayout,
  resolveSqueeze,
  toLayoutSpace,
} from '@/systems/Crusher';
import { trialPenalty } from '@/systems/DeadlyTrials';
import { eventGold } from '@/systems/RoomEvents';
import { UiText, uiText } from '@/ui/UiText';

export interface CrusherSiteDeps {
  readonly scene: Phaser.Scene;
  readonly floor: DungeonFloor;
  readonly floorNumber: number;
  readonly room: Room;
  readonly config: CrusherConfig;
  /** Wspólne liczby zabójczych prób: kara i nagroda. */
  readonly trial: DeadlyTrialConfig;
  /** Oś ruchu ścian: `x` — z lewej i prawej, `y` — z góry i z dołu (krok 195). */
  readonly axis: CrusherAxis;
  readonly view: DungeonView;
  readonly party: Party;
  readonly effects: CombatEffects;
  /** Strumień RNG ołtarza: układ luk, przedmiot w nagrodzie. */
  readonly rng: Rng;
  /** Co-op: przy zamknięciu krat ściąga partnera spoza pokoju do bohatera w środku (jak zasadzka). */
  readonly gather: (anchor: Player, room: Room) => void;
  /** Przedmioty, które aktywującemu jeszcze coś dadzą (krok 117). */
  readonly poolFor: (hero: Player) => readonly ItemDefinition[];
  readonly dropLoot: (at: Vector2, drops: readonly LootDrop[]) => void;
  /** Bohater zgnieciony i ranny (efekt trafienia w scenie). */
  readonly onPlayerHit: (player: Player) => void;
  /** Próba zaliczona (ściany cofnięte, nagroda wypadła): pod bohaterami otwiera się klapa do Komnat Pułapek (krok 220). */
  readonly onSurvived?: () => void;
}

/**
 * Ołtarz zgniatacza (krok 193): pusty pokój z ołtarzem pośrodku. [E] przy ołtarzu zamyka kraty, ściany drżą i jadą
 * ku sobie, część kruszy się w luki; po zwarciu ściany stoją chwilę, potem się odsuwają, kraty wracają w górę,
 * a ołtarz oddaje przedmiot i złoto. Każdy żywy bohater w pokoju jest co klatkę rozstrzygany względem tłoków:
 * ściana odpycha, a gdy nie ma miejsca — zgniecenie (obrażenia i przeniesienie do luki).
 */
export class CrusherSite {
  readonly layout: CrusherLayout;
  private readonly state: CrusherState;
  private readonly view: CrusherView;
  private readonly aura: AltarAura;
  private readonly prompt: UiText;
  private readonly origin: Vector2;
  private readonly altarAt: Vector2;
  private readonly entrances: TilePoint[];
  private activator: Player | null = null;
  private activatable = false;
  private crumbled = new Set<string>();
  private lastRumbleAt = 0;

  constructor(private readonly deps: CrusherSiteDeps) {
    const { room, config, rng, scene } = deps;
    const dims = crusherDims(room.width, room.height, deps.axis);
    this.layout = planCrusherLayout(dims.length, dims.rows, TILE_SIZE, config, rng);
    this.state = new CrusherState(this.layout, config);
    this.origin = { x: room.x * TILE_SIZE, y: room.y * TILE_SIZE };
    this.altarAt = DungeonView.tileToWorldCenter(roomCenterTile(room));
    this.entrances = findRoomEntrances(deps.floor, room);
    this.view = new CrusherView(scene, this.origin, this.layout, config, deps.axis);
    // Aura ołtarza (krok 204): mroczna obwódka z energią, która co kilka sekund wybucha bez szkody.
    this.aura = new AltarAura(scene, this.altarAt, 0);
    this.prompt = uiText(scene, this.altarAt.x, this.altarAt.y - 30, CRUSHER_VISUAL.prompt, { color: DEADLY_TRIAL_VISUAL.prompt, align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_DEPTH.worldText)
      .setVisible(false);
    this.view.drawAltar(this.altarAt, 0, 0, false);
  }

  get phase(): CrusherPhase {
    return this.state.phase;
  }

  /** Pokój z ołtarzem (minimapa, bot). */
  get roomId(): number {
    return this.deps.room.id;
  }

  /** Ikonka na minimapie, dopóki ołtarz nie został uruchomiony. */
  get markerPending(): boolean {
    return this.state.phase === CrusherPhase.Idle;
  }

  /** Bohater stoi przy uśpionym ołtarzu — E zadziała (HUD: przycisk E na dotyku). */
  get canActivate(): boolean {
    return this.activatable;
  }

  /** Ściany trwają (drżą, jadą albo stoją zwarte) — bot szuka luki, bohater nie wychodzi. */
  get active(): boolean {
    return this.state.active;
  }

  /**
   * Cel dla bota: środek luki najbliższej `from` (świat). Luki są znane z układu — bot-partner nie zgaduje jak gracz,
   * ale idzie do najbliższej, a ściana odpycha go w wiersz luki jak każdego.
   */
  refugeFor(from: Vector2): Vector2 | null {
    if (!this.state.active) return null;
    let best: Vector2 | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const center of nicheCenters(this.layout)) {
      const local = toLayoutSpace(center, this.deps.axis);
      const world = { x: this.origin.x + local.x, y: this.origin.y + local.y };
      const d = distance(from, world);
      if (d < bestDistance) {
        best = world;
        bestDistance = d;
      }
    }
    return best;
  }

  /** `interactPressed(bohater)` — czy ten bohater wcisnął E w tej klatce. */
  update(now: number, interactPressed: (hero: Player) => boolean): void {
    const { party, config } = this.deps;
    this.activatable = false;
    const phase = this.state.phase;
    if (phase === CrusherPhase.Done) return;
    this.aura.update(now);

    if (phase === CrusherPhase.Idle) {
      const hero = party.nearestLiving(this.altarAt);
      const near = hero !== null && hero !== undefined && distance(hero, this.altarAt) <= config.interactRadius;
      this.prompt.setVisible(near);
      this.activatable = near;
      this.view.drawAltar(this.altarAt, now, 0, false);
      if (near && interactPressed(hero)) this.activate(hero, now);
      return;
    }

    const change = this.state.update(now);
    if (change === CrusherPhase.Closing) {
      // Ciągłe drżenie przez cały ruch ścian (krok 195), nie jednorazowy wstrząs.
      screenFx.shake(this.deps.scene.cameras.main, this.layout.closeMs, CRUSHER_VISUAL.moveShake.intensity, { force: true });
      sound.play(SoundCue.GatesSlam, this.altarAt);
    } else if (change === CrusherPhase.Hold) {
      this.view.slam(now, this.state.travel(now));
      screenFx.shake(this.deps.scene.cameras.main, CRUSHER_VISUAL.closeShake.ms, CRUSHER_VISUAL.closeShake.intensity * 1.6, { force: true });
      this.deps.effects.impact(this.altarAt.x, this.altarAt.y, TILE_SIZE * 0.8);
      sound.play(SoundCue.GatesSlam, this.altarAt);
    } else if (change === CrusherPhase.Retract) {
      this.openGates();
      sound.play(SoundCue.AmbRumble, this.altarAt);
    } else if (change === CrusherPhase.Done) {
      this.finish();
      return;
    }

    const current = this.state.phase;
    const travel = this.state.travel(now);
    const elapsed = this.state.closeElapsed(now);
    if (current === CrusherPhase.Windup && now - this.lastRumbleAt > 600) {
      this.lastRumbleAt = now;
      sound.play(SoundCue.AmbRumble, this.altarAt);
    }
    this.notifyCrumbles(now, current, travel, elapsed);
    this.view.drawAltar(this.altarAt, now, 1, false);
    this.view.draw(now, current, travel, elapsed);
    if (current === CrusherPhase.Closing || current === CrusherPhase.Hold || current === CrusherPhase.Retract) this.squeezeParty(now, travel);
  }

  private activate(hero: Player, now: number): void {
    if (!this.state.start(now)) return;
    this.activator = hero;
    this.aura.finish(now);
    this.prompt.setVisible(false);
    const { scene, effects, room } = this.deps;
    for (const gate of this.entrances) this.deps.view.sealGate(gate);
    this.deps.gather(hero, room);
    screenFx.shake(scene.cameras.main, CRUSHER_VISUAL.windupShake.ms, CRUSHER_VISUAL.windupShake.intensity, { force: true });
    effects.impact(this.altarAt.x, this.altarAt.y, TILE_SIZE * 0.5);
    sound.play(SoundCue.GatesSlam, this.altarAt);
    this.lastRumbleAt = now;
    diag.note('crusher-start', { floor: this.deps.floorNumber, axis: this.deps.axis, niches: this.layout.niches.length, widthTiles: this.layout.widthTiles });
  }

  /** Chwila skruszenia tłoka luki — odłamki i dźwięk, raz na tłok. */
  private notifyCrumbles(now: number, phase: CrusherPhase, travel: number, elapsed: number): void {
    if (phase !== CrusherPhase.Closing) return;
    for (const niche of this.layout.niches) {
      for (const side of ['left', 'right'] as const) {
        const key = `${niche.row}:${side}`;
        if (this.crumbled.has(key)) continue;
        if (crumbleState(this.layout, niche.row, side, elapsed, this.deps.config) !== CrumbleState.Crumbled) continue;
        this.crumbled.add(key);
        this.view.burst(now, niche.row, side, travel);
        const along = side === 'left' ? travel : this.layout.widthTiles * TILE_SIZE - travel;
        const at = toLayoutSpace({ x: Math.min(Math.max(along, 0), this.layout.widthTiles * TILE_SIZE), y: niche.row * TILE_SIZE }, this.deps.axis);
        sound.play(SoundCue.LurkBurst, { x: this.origin.x + at.x, y: this.origin.y + at.y });
      }
    }
  }

  /** Każdy żywy bohater w pokoju względem tłoków: odepchnięcie albo zgniecenie. */
  private squeezeParty(now: number, travel: number): void {
    const { config } = this.deps;
    const { axis } = this.deps;
    // Rozmiar pokoju w świecie (układ jest transponowany przy osi `y`).
    const width = (axis === 'x' ? this.layout.widthTiles : this.layout.heightTiles) * TILE_SIZE;
    const height = (axis === 'x' ? this.layout.heightTiles : this.layout.widthTiles) * TILE_SIZE;
    for (const hero of this.deps.party.living) {
      const body = hero.body as Phaser.Physics.Arcade.Body;
      const center = body.center;
      const local = { x: center.x - this.origin.x, y: center.y - this.origin.y };
      // Poza pokojem (korytarz, partner jeszcze w drodze) — ściany go nie dotyczą.
      if (local.x < -TILE_SIZE || local.x > width + TILE_SIZE || local.y < -TILE_SIZE || local.y > height + TILE_SIZE) continue;
      const result = resolveSqueeze(this.layout, travel, toLayoutSpace(local, axis), config.halfBody);
      if (result.kind === 'free') continue;
      // Wynik w układzie ruchu ścian — z powrotem na współrzędne świata pokoju.
      const back = toLayoutSpace(result, axis);
      // `body.reset` ustawia pozycję i poprzednią pozycję (bez skoku w postUpdate), ale zeruje prędkość — a fizyka liczy
      // ruch przed aktualizacją sceny, więc wyzerowana prędkość odbierała ruch co drugą klatkę i bohater przyklejał się
      // do ściany. Dlatego prędkość przywracamy.
      const { x: vx, y: vy } = body.velocity;
      body.reset(hero.x + (back.x - local.x), hero.y + (back.y - local.y));
      body.setVelocity(vx, vy);
      if (result.kind !== 'crushed') continue;
      const damage = trialPenalty(hero.health.value, this.deps.trial);
      if (hero.applyTrialPenalty(damage, now)) this.deps.onPlayerHit(hero);
      this.deps.effects.floatingText(hero.x, hero.y - 14, CRUSHER_VISUAL.crushedText, CRUSHER_VISUAL.crushedColor);
      this.deps.effects.impact(hero.x, hero.y, 16);
      sound.play(SoundCue.GatesSlam, hero);
      diag.note('crusher-crush', { floor: this.deps.floorNumber, damage });
    }
  }

  private openGates(): void {
    for (const gate of this.entrances) this.deps.view.releaseGate(gate);
  }

  /** Ściany cofnięte: nagroda z ołtarza, ołtarz staje się ruiną. */
  private finish(): void {
    const { rng, floorNumber, trial } = this.deps;
    this.view.clearWalls();
    this.aura.destroy();
    this.view.drawAltar(this.altarAt, 0, 0, true);
    const owner = this.activator ?? this.deps.party.leader;
    const pool = [...this.deps.poolFor(owner)];
    const drops: LootDrop[] = [{ kind: PickupKind.Gold, amount: eventGold(trial.reward, floorNumber) }];
    for (let i = 0; i < trial.rewardItems && pool.length > 0; i++) {
      drops.push({ kind: PickupKind.Item, itemId: pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id });
    }
    this.deps.dropLoot({ x: this.altarAt.x, y: this.altarAt.y + 14 }, drops);
    this.deps.effects.impact(this.altarAt.x, this.altarAt.y, 18);
    sound.play(SoundCue.Shrine, this.altarAt);
    diag.note('crusher-survived', { floor: floorNumber });
    this.deps.onSurvived?.();
  }

  /** Rząd komnaty wyboru po powrocie z Komnat Pułapek (krok 220): pod północnym murem pokoju, tak szeroki, jak pokój pozwala. */
  vaultRow(): { readonly center: Vector2; readonly maxWidthPx: number } {
    const room = this.deps.room;
    return { center: { x: (room.x + room.width / 2) * TILE_SIZE, y: (room.y + 1.5) * TILE_SIZE }, maxWidthPx: Math.max(0, room.width * TILE_SIZE - TILE_SIZE) };
  }

  /** Miejsce wynurzenia z Komnat Pułapek (krok 220): tuż pod ołtarzem, obok nagrody. */
  surfacePoint(): Vector2 {
    return { x: this.altarAt.x, y: this.altarAt.y + 34 };
  }
}
