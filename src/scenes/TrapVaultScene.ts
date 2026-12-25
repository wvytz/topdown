import Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { heroLoadout } from '@/combat/HeroCombat';
import { TrialCombat } from '@/combat/TrialCombat';
import { SAND_VAULT_TILESET_ASSET } from '@/config/tilesetConfig';
import { biomeForFloor } from '@/config/biomeConfig';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH, TILE_SIZE, getDungeonConfigForFloor } from '@/config/gameConfig';
import { HERO_DEFINITIONS } from '@/config/heroConfig';
import { COOP_CONFIG } from '@/config/coopConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { MINIMAP_CONFIG } from '@/config/minimapConfig';
import { TRAP_VAULT_CONFIG as C, TRAP_VAULT_VISUAL as V } from '@/config/trapVaultConfig';
import { VAULT_PROPS } from '@/config/biomePropsConfig';
import { RenderQuality } from '@/core/displayTypes';
import { BiomePropsView } from '@/effects/BiomePropsView';
import { planBiomeProps } from '@/systems/BiomeProps';
import { ARTIFACTS, nearestExhibit, planStudy } from '@/systems/FinalRoom';
import type { Exhibit, FinalRoomPlan } from '@/systems/FinalRoom';
import { ARTIFACT_FIELD, EXHIBITS } from '@/config/finalRoomConfig';
import { ITEM_DEFINITIONS } from '@/config/lootConfig';
import { ExhibitCard } from '@/effects/ExhibitCard';
import { pickWeightedItem } from '@/systems/Loot';
import type { ItemId } from '@/core/lootTypes';
import { vaultReservedTiles, wallsWithoutPillars } from '@/systems/VaultPropSpace';
import type { TilesetMeta } from '@/core/tilesetTypes';
import { createRng, deriveSeed } from '@/core/random';
import type { HudData, HudSource, MinimapHudData, Vector2 } from '@/core/types';
import { SceneKey } from '@/core/types';
import type { TilePoint } from '@/core/dungeonTypes';
import type { VaultSceneData } from '@/core/trapVaultTypes';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { dressFloor } from '@/dungeon/FloorDressing';
import { DungeonView } from '@/dungeon/DungeonView';
import { screenFx } from '@/effects/ScreenFx';
import { CREATURE_FRAMES, ensureCreatureTextures } from '@/effects/VaultCreatureArt';
import { Player } from '@/entities/Player';
import { BotPartnerInput } from '@/input/BotPartnerInput';
import { createPlayerInput } from '@/input/playerInput';
import { bindPause } from '@/input/pauseBinding';
import type { PlayerInput } from '@/input/playerInput';
import { floorEffectsOf } from '@/systems/FloorModifiers';
import { MinimapExplorer } from '@/systems/Minimap';
import { leashPair, leashSpan, partyFocus } from '@/systems/CoopCamera';
import {
  CrumbleField,
  CrumblePhase,
  DartPhase,
  PistonPhase,
  TrapdoorField,
  TrapdoorPhase,
  dartHead,
  dartState,
  nearExitPoint,
  nearestSafeTile,
  pistonRect,
  pistonState,
  planTrapVault,
  resolvePiston,
  sandPullAt,
  solidAt,
  sweptTiles,
} from '@/systems/TrapVault';
import type { TrapVaultPlan } from '@/systems/TrapVault';
import { CreatureBody, CreatureKind, CreaturePhase, newBrain, stepCreature, strikeHead } from '@/systems/VaultCreatures';
import type { CreatureBrain } from '@/systems/VaultCreatures';
import { arcadeReach } from '@/systems/arcadeAttack';
import { hasLineOfSight } from '@/dungeon/lineOfSight';
import { FocusRing } from '@/effects/FocusRing';
import { CombatEffects } from '@/effects/CombatEffects';
import type { HeroKit } from '@/core/heroTypes';
import type { HeroId } from '@/core/heroTypes';
import { uiText } from '@/ui/UiText';
import type { UiText } from '@/ui/UiText';
import { installSmoothPhysics } from '@/world/SmoothPhysics';

enum VaultPhase {
  Exploring,
  /** Drabina dotknięta: ekran ciemnieje, bohaterowie się wspinają. */
  Climbing,
  /** Wszyscy polegli. */
  Lost,
}

const LIGHT_KEY = 'tv-light';
const DUST_KEY = 'tv-dust';

function ensureTextures(scene: Phaser.Scene): void {
  const make = (key: string, size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void): void => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    paint(tex.getContext(), size);
    tex.refresh();
  };
  make(LIGHT_KEY, 128, (ctx, size) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
  make(DUST_KEY, 4, (ctx) => {
    ctx.fillStyle = '#e8d6b0';
    ctx.fillRect(1, 1, 2, 2);
  });
}

interface Creature {
  readonly brain: CreatureBrain;
  readonly image: Phaser.GameObjects.Image;
  /** Cel ataków bohatera (krok 235). */
  readonly body: CreatureBody;
  /** Poprzednia faza i czas — do dźwięków i migania. */
  walkClock: number;
}

interface Mote {
  readonly image: Phaser.GameObjects.Image;
  speed: number;
  phase: number;
}

const tileOf = (at: Vector2): TilePoint => ({ x: Math.floor(at.x / TILE_SIZE), y: Math.floor(at.y / TILE_SIZE) });
const tileKey = (t: TilePoint): string => `${t.x},${t.y}`;

/**
 * Komnaty Pułapek (krok 226): piętro niżej po zaliczeniu próby zgniatacza. Klapa zrzuca tu ekipę; scena piętra jest tylko
 * uśpiona (`scene.sleep`), a drabina na końcu budzi ją z powrotem. To ruchome ściany, kruszące się płyty, piaski,
 * zapadnie i strzałki (`systems/TrapVault.ts`) oraz mobki i żyjątka, które od kroku 235 da się bić (`TrialCombat`).
 */
export class TrapVaultScene extends Phaser.Scene implements HudSource {
  private vault!: VaultSceneData;
  private plan!: TrapVaultPlan;
  private dungeonView!: DungeonView;
  private players: Player[] = [];
  private inputs: PlayerInput[] = [];
  private phase = VaultPhase.Exploring;
  private phaseAt = 0;
  private lastTime = -1;
  private finished = false;
  private gfx!: Phaser.GameObjects.Graphics;
  private floorGfx!: Phaser.GameObjects.Graphics;
  private glows: Phaser.GameObjects.Image[] = [];
  private motes: Mote[] = [];
  private focus: Phaser.GameObjects.Zone | null = null;
  private leashFrom: [Vector2, Vector2] | null = null;
  private minimap!: MinimapExplorer;
  private toast: { text: string; until: number } | null = null;
  private status!: UiText;
  private crumble!: CrumbleField;
  private trapdoors!: TrapdoorField;
  /** Gabinet złola (krok 243): zapadnie wokół artefaktu, karta eksponatu i to, co z artefaktu przyniesiemy na piętro. */
  private study: FinalRoomPlan | null = null;
  private relicTrap!: TrapdoorField;
  private artifactSeed = 0;
  private artifactTaken = false;
  private artifact: { slot: number; itemId: ItemId } | null = null;
  private card!: ExhibitCard;
  private cardFrame: string | null = null;
  private cardUntil = 0;
  private nearExhibit = false;
  /** Kafle, na których nie wolno zapisać „ostatniego pewnego miejsca” (płyty, strefy ścian). */
  private unsafe = new Set<string>();
  private lastSafe: Vector2[] = [];
  /** Trafienia już zaliczone w danym cyklu pułapki (jedno wysunięcie / strzałka rani raz). */
  private hitMemory = new Set<string>();
  private takenCaches = new Set<number>();
  private goldFound = 0;
  private lastShake = -Infinity;
  private creatures: Creature[] = [];
  private lastDt = 16;
  private creatureRng = createRng(1);
  private props: BiomePropsView | null = null;
  /** Ataki bohaterów (krok 235). */
  private combat!: TrialCombat;
  private effects!: CombatEffects;
  private focusRing: FocusRing | null = null;

  /** Dla sterowania na telefonie (przyciski ataku jak na piętrze). */
  get heroKit(): HeroKit['kind'] {
    return HERO_DEFINITIONS[this.heroId].kit.kind;
  }

  get heroId(): HeroId {
    return this.vault.heroes[0]!.hero;
  }

  constructor() {
    super(SceneKey.TrapVault);
  }

  init(data: VaultSceneData): void {
    this.vault = data;
    this.players = [];
    this.inputs = [];
    this.phase = VaultPhase.Exploring;
    this.lastTime = -1;
    this.finished = false;
    this.glows = [];
    this.motes = [];
    this.focus = null;
    this.leashFrom = null;
    this.toast = null;
    this.lastSafe = [];
    this.hitMemory = new Set();
    this.takenCaches = new Set();
    this.goldFound = 0;
    this.lastShake = -Infinity;
    this.creatures = [];
    this.focusRing = null;
  }

  create(): void {
    ensureTextures(this);
    ensureCreatureTextures(this);
    const { runSeed, floorNumber } = this.vault;
    const generator = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor));
    const seed = deriveSeed(deriveSeed(runSeed, floorNumber), C.seedSalt);
    const generated = generator.generate(seed);
    this.plan = planTrapVault(generated, TILE_SIZE, C, floorNumber, createRng(deriveSeed(seed, 0x61)));
    const { floor } = this.plan;
    this.crumble = new CrumbleField(this.plan.crumbles, C.crumble);
    this.trapdoors = new TrapdoorField(this.plan.trapdoors, C.trapdoors);
    this.unsafe = new Set();
    for (const p of this.plan.pistons) for (const t of sweptTiles(p, TILE_SIZE)) this.unsafe.add(tileKey(t));
    for (const patch of this.plan.crumbles) for (const t of patch.tiles) this.unsafe.add(tileKey(t));
    for (const band of this.plan.trapdoors) for (const t of band.tiles) this.unsafe.add(tileKey(t));
    this.artifactSeed = deriveSeed(seed, ARTIFACT_FIELD.seedSalt);
    this.study = planStudy({ floor: this.plan.floor, tilePx: TILE_SIZE, exitTile: this.plan.exitTile, route: this.plan.route, artifactPick: this.artifactSeed % ARTIFACTS.length });
    const ring = this.study?.artifact?.tiles ?? [];
    this.relicTrap = new TrapdoorField([{ id: -1, roomId: this.study?.room.id ?? -1, tiles: ring }], ARTIFACT_FIELD.trapdoors);
    for (const t of ring) this.unsafe.add(tileKey(t));
    this.artifactTaken = false;
    this.artifact = null;
    this.cardFrame = null;
    this.nearExhibit = false;

    // Kafle biomu piętra, z którego spadli; ciepły mrok lochu robi nakładka (własny arkusz — etap 2, docs).
    // Własny arkusz piaszczystej krypty (krok 226); wystrój ścian i podłogi z ruin, bo arkusz ma ten sam układ kafli.
    const biome = biomeForFloor(1);
    const asset = SAND_VAULT_TILESET_ASSET;
    const tileset = this.cache.json.get(asset.jsonKey) as TilesetMeta;
    const dressed = dressFloor(floor, tileset, biome.dressing, deriveSeed(seed, 0xd7));
    this.dungeonView = new DungeonView(this, floor, dressed, tileset, asset, null);
    this.minimap = new MinimapExplorer(floor, MINIMAP_CONFIG.revealRadius);
    this.physics.world.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    installSmoothPhysics(this);

    this.spawnHeroes();
    this.spawnCreatures();
    this.buildAtmosphere();
    this.buildProps(seed);
    this.effects = new CombatEffects(this);
    this.combat = new TrialCombat({
      scene: this,
      heroes: this.players.map((player, i) => ({ player, hero: this.vault.heroes[i]!.hero, items: this.vault.heroes[i]!.items })),
      floorNumber,
      floor: this.plan.floor,
      walls: this.dungeonView.collisionLayer,
      creatures: () => this.creatures.filter((c) => c.brain.hp > 0).map((c) => c.body),
      critters: () => this.props?.critterTargets() ?? [],
    });
    this.floorGfx = this.add.graphics().setDepth(RENDER_DEPTH.floorHazard);
    this.card = new ExhibitCard(this);
    this.gfx = this.add.graphics().setDepth(RENDER_DEPTH.crusher);
    this.status = uiText(this, 0, 0, '', { color: V.colors.hit, align: 'center' }).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.worldText).setVisible(false);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    cam.setZoom(CAMERA_CONFIG.zoom);
    const follow = this.players[1] ? this.setupPartyFocus() : (this.players[0] as Phaser.GameObjects.GameObject);
    cam.startFollow(follow, true, CAMERA_CONFIG.lerp, CAMERA_CONFIG.lerp);
    cam.setDeadzone(CAMERA_CONFIG.deadzoneWidth, CAMERA_CONFIG.deadzoneHeight);
    cam.roundPixels = true;
    cam.setBackgroundColor(V.background);
    cam.fadeIn(600, 0, 0, 0);

    (this.scene.get(SceneKey.Hud) as unknown as { useSource(source: HudSource): void }).useSource(this);
    this.say(V.text.arrive, 4200);
    sound.play(SoundCue.Stomp, this.plan.spawn);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.keyboard?.resetKeys());
    bindPause(this, this.vault.onPause);
    diag.note('vault-start', { floor: floorNumber, route: this.plan.route.length, pistons: this.plan.pistons.length, crumbles: this.plan.crumbles.length, sands: this.plan.sands.length, trapdoors: this.plan.trapdoors.length, darts: this.plan.darts.length });
  }

  /** Wystrój krypty (krok 232): posągi, sarkofagi, misy z ogniem, malowidła i żywe drobiazgi — bez kolizji, poza pułapkami. */
  private buildProps(seed: number): void {
    const space = vaultReservedTiles(this.plan, TILE_SIZE);
    // Sala z drabiną (krok 235): gabinet złola jak z Indiany Jonesa — biurko, artefakty, zbroja.
    const study = this.study;
    const random = planBiomeProps(
      { floor: this.plan.floor, walls: wallsWithoutPillars(this.plan), tilePx: TILE_SIZE, reserved: new Set([...space.reserved, ...(study?.reserved ?? [])]), blockedFaces: space.blockedFaces, route: this.plan.route },
      VAULT_PROPS,
      createRng(deriveSeed(seed, VAULT_PROPS.seedSalt)),
    );
    const relic = study?.artifact ? [study.artifact.prop] : [];
    const plan = study ? { props: [...random.props, ...study.props, ...relic], clutter: random.clutter, faces: [...random.faces, ...study.faces] } : random;
    this.props = new BiomePropsView(this, {
      theme: 'vault',
      floor: this.plan.floor,
      tilePx: TILE_SIZE,
      plan,
      spawn: this.plan.spawn,
      seed,
      lightKey: LIGHT_KEY,
      particleKey: DUST_KEY,
      lite: screenFx.quality === RenderQuality.Low,
      pillars: this.plan.obstacles,
    });
  }

  private spawnHeroes(): void {
    const { heroes, devices, botPartner } = this.vault;
    const walls = this.dungeonView.collisionLayer;
    const spawn = this.plan.spawn;
    heroes.forEach((entry, slot) => {
      const side = slot === 0 ? 0 : COOP_CONFIG.partnerSpawnOffsetPx;
      const at = { x: spawn.x + side, y: spawn.y };
      const loadout = heroLoadout(entry.hero, entry.items, floorEffectsOf(null), false);
      const player = new Player(this, at.x, at.y, entry.hero, loadout, entry.hp);
      this.physics.add.collider(player, walls);
      this.players.push(player);
      this.lastSafe.push({ ...at });
      if (slot === 0) this.inputs.push(createPlayerInput(this, devices?.[0]));
      else if (botPartner) {
        this.inputs.push(
          new BotPartnerInput(this, {
            self: () => player,
            leader: () => this.players[0]!,
            kit: HERO_DEFINITIONS[entry.hero].kit.kind,
            floor: () => this.plan.floor,
            warp: (to) => {
              player.setPosition(to.x, to.y);
              (player.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
            },
          }),
        );
      } else this.inputs.push(createPlayerInput(this, devices?.[1]));
    });
  }

  private spawnCreatures(): void {
    this.creatureRng = createRng(deriveSeed(this.dungeonView.widthPx, 0x6d6f62));
    for (const spawn of this.plan.creatures) {
      const frames = CREATURE_FRAMES[spawn.kind];
      const image = this.add.image(spawn.x, spawn.y, frames.walk[0]).setDepth(RENDER_DEPTH.enemy).setScale(C.creatures.spriteScale);
      const brain = newBrain(spawn, 0, C.creatures);
      const body = new CreatureBody(brain, C.creatures, (x, y) => solidAt(this.plan.floor, TILE_SIZE, x, y), (hit, result) => this.onCreatureHit(hit, result.died));
      this.creatures.push({ brain, image, body, walkClock: 0 });
    }
  }

  /** Trafienie mobka (krok 235): błysk rysuje `drawCreature`; zabity rozsypuje się (bez krwi). */
  private onCreatureHit(body: CreatureBody, died: boolean): void {
    const { brain } = body;
    sound.play(SoundCue.Impact, brain);
    if (!died) return;
    const creature = this.creatures.find((c) => c.brain === brain);
    if (!creature) return;
    this.effects.deathBurst(brain.x, brain.y, V.creatureDust[brain.kind], body.radius);
    this.tweens.add({ targets: creature.image, alpha: 0, scale: creature.image.scale * 1.35, angle: creature.image.angle + 70, duration: 260, onComplete: () => creature.image.destroy() });
    diag.note('vault-kill', { floor: this.vault.floorNumber, kind: brain.kind });
  }

  /** Mobki: automat z `systems/VaultCreatures.ts`; ranią tylko telegrafowanym ciosem (skok skorpiona, zamach strażnika). */
  private updateCreatures(time: number, dt: number): void {
    const blocked = (x: number, y: number): boolean => solidAt(this.plan.floor, TILE_SIZE, x, y);
    const living = this.players.filter((p) => !p.isDead);
    for (const creature of this.creatures) {
      const { brain } = creature;
      if (brain.hp <= 0) continue;
      const cfg = C.creatures.kinds[brain.kind];
      let target: Vector2 | null = null;
      let best = Infinity;
      for (const p of living) {
        const d = Math.hypot(p.x - brain.x, p.y - brain.y);
        if (d < best) {
          best = d;
          target = { x: p.x, y: p.y };
        }
      }
      const events = stepCreature(brain, C.creatures, time, dt, target, blocked, this.creatureRng);
      for (const event of events) {
        const at = { x: brain.x, y: brain.y };
        if (event === 'windup') sound.play(SoundCue.EnemyShot, at);
        else if (event === 'crash') {
          sound.play(SoundCue.Impact, at);
          this.floating(at, 'ogłuszony', V.colors.hint);
        } else if (brain.kind === CreatureKind.Sentinel) sound.play(SoundCue.Stomp, at);
      }
      if (brain.phase === CreaturePhase.Strike && !brain.hit) {
        const head = strikeHead(brain, cfg);
        for (const p of living) {
          if (Math.hypot(p.x - head.x, p.y - head.y) > cfg.hitRadiusPx + C.walls.halfBody * 0.6) continue;
          brain.hit = true;
          const len = Math.hypot(p.x - brain.x, p.y - brain.y) || 1;
          p.takeHit({ damage: cfg.damage, knockback: { x: ((p.x - brain.x) / len) * cfg.knockbackPx, y: ((p.y - brain.y) / len) * cfg.knockbackPx } }, time);
          sound.play(SoundCue.Impact, p);
          break;
        }
      }
      this.drawCreature(creature, time, dt);
    }
  }

  /** Cień pod mobkiem i telegraf ataku: pas skoku skorpiona, łuk zamachu strażnika (pulsują do chwili ciosu). */
  private drawCreatureMarks(g: Phaser.GameObjects.Graphics, time: number): void {
    for (const { brain } of this.creatures) {
      if (brain.hp <= 0) continue;
      const cfg = C.creatures.kinds[brain.kind];
      g.fillStyle(0x000000, 0.3).fillEllipse(brain.x, brain.y + 4, brain.kind === CreatureKind.Scorpion ? 16 : 13, 7);
      if (brain.phase === CreaturePhase.Telegraph) {
        const t = Math.min(1, (time - brain.phaseAt) / cfg.telegraphMs);
        const pulse = 0.35 + 0.35 * Math.abs(Math.sin(time / 90));
        if (brain.kind === CreatureKind.Scorpion) {
          const reach = (cfg.strikeSpeed * cfg.strikeMs) / 1000 + 6;
          const px = -brain.dirY;
          const py = brain.dirX;
          const w = 7;
          g.fillStyle(V.warn, pulse * 0.6);
          g.fillPoints(
            [
              new Phaser.Math.Vector2(brain.x + px * w, brain.y + py * w),
              new Phaser.Math.Vector2(brain.x - px * w, brain.y - py * w),
              new Phaser.Math.Vector2(brain.x - px * w + brain.dirX * reach * t, brain.y - py * w + brain.dirY * reach * t),
              new Phaser.Math.Vector2(brain.x + px * w + brain.dirX * reach * t, brain.y + py * w + brain.dirY * reach * t),
            ],
            true,
          );
        } else {
          const head = strikeHead(brain, cfg);
          g.fillStyle(V.warn, pulse * 0.55).fillCircle(head.x, head.y, cfg.hitRadiusPx * (0.5 + 0.5 * t));
          g.lineStyle(1, V.warnSoft, 0.8).strokeCircle(head.x, head.y, cfg.hitRadiusPx);
        }
      } else if (brain.phase === CreaturePhase.Stunned) {
        // Gwiazdki nad ogłuszonym skorpionem.
        for (let i = 0; i < 3; i++) {
          const a = time / 260 + (i * Math.PI * 2) / 3;
          g.fillStyle(0xffe07a, 0.9).fillRect(Math.round(brain.x + Math.cos(a) * 9), Math.round(brain.y - 9 + Math.sin(a) * 3), 2, 2);
        }
      }
    }
  }

  private drawCreature(creature: Creature, time: number, dt: number): void {
    const { brain, image } = creature;
    const frames = CREATURE_FRAMES[brain.kind];
    const moving = brain.phase === CreaturePhase.Idle && (brain.wanderX !== 0 || brain.wanderY !== 0 || brain.kind === CreatureKind.Sentinel);
    if (moving) creature.walkClock += dt;
    let texture: string = frames.walk[Math.floor(creature.walkClock / 180) % 2]!;
    image.clearTint();
    if (brain.phase === CreaturePhase.Telegraph) {
      texture = frames.windup;
      if (Math.floor(time / 110) % 2 === 0) image.setTint(0xff9a80);
    } else if (brain.phase === CreaturePhase.Strike && brain.kind === CreatureKind.Sentinel) {
      texture = CREATURE_FRAMES.sentinel.strike;
    }
    image.setTexture(texture);
    if (time - brain.hurtAt < 90) image.setTintFill(0xffffff);
    image.setPosition(Math.round(brain.x), Math.round(brain.y));
    // Sprite jest narysowany „w górę”; obrót ku kierunkowi ruchu / ataku.
    image.setRotation(Math.atan2(brain.dirY, brain.dirX) + Math.PI / 2);
    image.setAlpha(brain.phase === CreaturePhase.Stunned ? 0.75 + Math.sin(time / 70) * 0.2 : 1);
  }

  /** Ciepła nakładka lochu, światło wokół bohaterów i pył w powietrzu. */
  private buildAtmosphere(): void {
    const w = this.dungeonView.widthPx;
    const h = this.dungeonView.heightPx;
    this.add.rectangle(0, 0, w, h, V.tint, 1).setOrigin(0).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(RENDER_DEPTH.overhead + 0.8);
    for (let i = 0; i < this.players.length; i++) {
      this.glows.push(this.add.image(0, 0, LIGHT_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc880).setAlpha(0.3).setScale(3.6).setDepth(RENDER_DEPTH.overhead + 1));
    }
    for (let i = 0; i < 30; i++) {
      const image = this.add.image(0, 0, DUST_KEY).setDepth(RENDER_DEPTH.overhead + 1.1).setAlpha(0.5).setScale(Phaser.Math.FloatBetween(0.6, 1.2));
      const mote = { image, speed: Phaser.Math.FloatBetween(3, 10), phase: Math.random() * 6.28 };
      this.motes.push(mote);
      this.respawnMote(mote, true);
    }
  }

  private setupPartyFocus(): Phaser.GameObjects.Zone {
    const focus = this.add.zone(this.players[0]!.x, this.players[0]!.y, 1, 1);
    this.focus = focus;
    return focus;
  }

  private respawnMote(mote: Mote, anywhere: boolean): void {
    const view = this.cameras.main.worldView;
    const x = view.x + Math.random() * Math.max(view.width, GAME_WIDTH / CAMERA_CONFIG.zoom);
    const y = anywhere ? view.y + Math.random() * view.height : view.bottom + 4;
    mote.image.setPosition(x, y);
  }

  private say(text: string, ms: number): void {
    this.toast = { text, until: this.time.now + ms };
  }

  // ───────────────────────── HUD ─────────────────────────

  getHudData(): HudData {
    const base = this.vault.baseHud();
    const hero = this.players[0];
    const ready = Boolean(hero?.active);
    const now = this.time.now;
    const partner = this.players[1];
    return {
      ...base,
      hp: ready ? Math.round(hero!.health.value) : 0,
      maxHp: ready ? Math.round(hero!.health.max) : base.maxHp,
      dashReadiness: ready ? hero!.dashReadiness(now) : 1,
      ranged: ready ? hero!.rangedStatus(now) : base.ranged,
      beam: ready ? hero!.beamStatus(now) : null,
      enemiesAlive: 0,
      stairsUnlocked: false,
      onStairs: false,
      canInteract: this.nearExhibit || this.card.open,
      isPlayerDead: ready && this.players.every((p) => p.isDead),
      minimap: ready ? this.minimapData() : null,
      boss: null,
      bossPointers: [],
      floorModifier: null,
      toast: this.toast && this.toast.until > now ? { text: this.toast.text, remainingMs: this.toast.until - now } : null,
      partner: base.partner && partner ? { ...base.partner, hp: Math.round(partner.health.value), dashReadiness: partner.dashReadiness(now), downed: partner.isDead } : base.partner,
    };
  }

  private minimapData(): MinimapHudData {
    for (const member of this.players) if (!member.isDead) this.minimap.reveal(DungeonView.worldToTile(member.x, member.y));
    const hero = this.players[0]!;
    const partner = this.players[1];
    return {
      explorer: this.minimap,
      player: DungeonView.worldToTile(hero.x, hero.y),
      partner: partner ? DungeonView.worldToTile(partner.x, partner.y) : null,
      // Schody na minimapie oznaczają drabinę — znacznik pojawia się dopiero po jej odkryciu.
      stairs: this.plan.exitTile,
      boss: null,
      route: [],
      markers: [],
    };
  }

  // ───────────────────────── pętla ─────────────────────────

  override update(time: number): void {
    if (this.finished) return;
    const dt = this.lastTime < 0 ? 16 : Math.min(100, time - this.lastTime);
    this.lastTime = time;
    this.lastDt = dt;
    if (this.phase === VaultPhase.Exploring) this.updateExploring(time);
    else if (this.phase === VaultPhase.Climbing) this.updateClimbing(time);
    this.updateFocus();
    this.draw(time);
    this.updateAtmosphere(time, dt);
    this.props?.update(
      time,
      dt,
      this.players.map((p) => ({ x: p.x, y: p.y, active: !p.isDead, dashing: p.isDashing(time) })),
    );
  }

  private updateExploring(time: number): void {
    const { plan } = this;
    this.crumble.update(time).forEach((event) => {
      const at = { x: (event.tile.x + 0.5) * TILE_SIZE, y: (event.tile.y + 0.5) * TILE_SIZE };
      if (event.kind === 'fall') sound.play(SoundCue.AmbRubble, at);
      else sound.play(SoundCue.Impact, at);
    });
    for (const tile of [...this.trapdoors.update(time).opened, ...this.relicTrap.update(time).opened]) sound.play(SoundCue.Stomp, { x: (tile.x + 0.5) * TILE_SIZE, y: (tile.y + 0.5) * TILE_SIZE });

    let climbing = false;
    let near: Exhibit | null = null;
    this.players.forEach((player, i) => {
      if (player.isDead) return;
      const actions = this.inputs[i]!.getActions({
        origin: { x: player.x, y: player.y },
        targets: () => this.creatures.filter((c) => c.brain.hp > 0).map((c) => c.body),
        canSee: (point) => hasLineOfSight(plan.floor, player, point, TILE_SIZE),
        attackRange: arcadeReach(HERO_DEFINITIONS[this.vault.heroes[i]!.hero].kit.kind, player.combatConfig.meleeRange),
        hero: this.vault.heroes[i]!.hero,
      });
      const dashing = player.isDashing(time);
      const body = player.body as Phaser.Physics.Arcade.Body;
      const tile = tileOf(body.center);

      // Ruchome piaski: spowolnienie i wciąganie ku środkowi; dash wyrywa.
      const sand = dashing ? null : sandPullAt(plan.sands, body.center, C.sand.pullPx);
      if (sand) {
        player.applyTerrainSlow({ pct: C.sand.slowPct, durationMs: C.sand.slowDurationMs }, time);
        player.setWindPush(sand.pull);
        if (i === 0 && time - this.lastShake > 9000) {
          this.lastShake = time;
          this.say(V.text.sand, 2400);
        }
      } else {
        player.setWindPush({ x: 0, y: 0 });
      }
      this.combat.tick(i, actions, time);
      if (!(i > 0 && this.vault.botPartner)) near = this.examine(player, actions.interact, time) ?? near;
      this.takeArtifact(i, player, time);

      if (!dashing) {
        // Kruche płyty i zapadnie reagują na stanie bohatera; dash przelatuje nad nimi.
        if (this.crumble.has(tile)) {
          if (this.crumble.step(tile, time)) sound.play(SoundCue.Impact, player);
          if (this.crumble.isPit(tile)) this.fall(i, player, C.crumble.fallDamage, time);
        }
        if (this.trapdoors.has(tile)) {
          this.trapdoors.step(tile, time);
          if (this.trapdoors.isOpen(tile)) this.fall(i, player, C.trapdoors.fallDamage, time);
        }
        if (this.relicTrap.has(tile)) {
          this.relicTrap.step(tile, time);
          if (this.relicTrap.isOpen(tile)) this.fall(i, player, ARTIFACT_FIELD.trapdoors.fallDamage, time);
        }
        if (!player.isDead && !this.unsafe.has(tileKey(tile)) && !sand && !solidAt(plan.floor, TILE_SIZE, body.center.x, body.center.y)) {
          this.lastSafe[i] = { x: body.center.x, y: body.center.y };
        }
      }

      this.squeezeByWalls(i, player, time);
      this.hitByDarts(i, player, time);

      plan.caches.forEach((cache, k) => {
        if (this.takenCaches.has(k) || Math.hypot(player.x - cache.x, player.y - cache.y) > cache.radius + 12) return;
        this.takenCaches.add(k);
        this.goldFound += cache.gold;
        this.floating(player, V.text.gold(cache.gold), V.colors.gold);
        sound.play(SoundCue.Coin, player);
      });
      if (!player.isDead && nearExitPoint(plan, player, C.exit.radiusPx)) climbing = true;
    });
    this.updateCard(near, time);
    this.combat.update(time);
    this.updateCreatures(time, this.lastDt);
    const focusInput = this.inputs[0];
    if (focusInput?.focus) (this.focusRing ??= new FocusRing(this)).draw(this.players[0]!.isDead ? null : focusInput.focus());
    if (this.hitMemory.size > 600) this.hitMemory.clear();
    if (this.players.every((p) => p.isDead)) this.beginLost(time);
    else if (climbing) this.beginClimbing(time);
  }

  /** [E] przy eksponacie (krok 243): otwiera albo zamyka jego tabliczkę. Zwraca eksponat w zasięgu. */
  private examine(player: Player, pressed: boolean, time: number): Exhibit | null {
    const exhibit = nearestExhibit(this.study?.exhibits ?? [], player);
    if (pressed && this.card.open && (!exhibit || this.cardFrame === exhibit.frame)) this.closeCard();
    else if (pressed && exhibit) {
      const info = EXHIBITS.info[exhibit.frame]!;
      this.card.show(info.title, info.text, EXHIBITS.close, exhibit);
      this.cardFrame = exhibit.frame;
      this.cardUntil = Number.POSITIVE_INFINITY;
      sound.play(SoundCue.UiConfirm);
      diag.note('vault-exhibit', { frame: exhibit.frame, at: Math.round(time) });
    }
    return exhibit;
  }

  private closeCard(): void {
    if (this.card.open) sound.play(SoundCue.UiBack);
    this.card.hide();
    this.cardFrame = null;
  }

  /** Karta znika po odejściu od rzeczy (tabliczka artefaktu — po czasie); podpowiedź [E] nad najbliższą. */
  private updateCard(near: Exhibit | null, time: number): void {
    this.nearExhibit = near !== null;
    if (this.card.open) {
      const humans = this.players.filter((p, i) => !p.isDead && !(i > 0 && this.vault.botPartner));
      const reading = this.study?.exhibits.filter((e) => e.frame === this.cardFrame) ?? [];
      const gone = this.cardUntil === Number.POSITIVE_INFINITY && !humans.some((p) => nearestExhibit(reading, p, EXHIBITS.radiusPx + 26));
      if (gone || time >= this.cardUntil) this.closeCard();
    }
    this.card.layout();
    this.card.showPrompt(near && this.cardFrame !== near.frame ? near : null);
  }

  /** Artefakt z wyspy (krok 243): losowy przedmiot dla tego, kto go wziął, a posadzka wokół zaczyna się zapadać. */
  private takeArtifact(slot: number, player: Player, time: number): void {
    const field = this.study?.artifact;
    if (!field || this.artifactTaken || player.isDead || (slot > 0 && this.vault.botPartner)) return;
    const at = { x: (field.island.x + 0.5) * TILE_SIZE, y: (field.island.y + 0.5) * TILE_SIZE };
    const body = (player.body as Phaser.Physics.Arcade.Body).center;
    if (Math.hypot(body.x - at.x, body.y - at.y) > ARTIFACT_FIELD.takeRadiusPx) return;
    this.artifactTaken = true;
    const info = EXHIBITS.info[field.prop.def.frame]!;
    const itemId = pickWeightedItem(this.vault.artifactPool(slot), createRng(this.artifactSeed));
    let reward: string;
    if (itemId) {
      this.artifact = { slot, itemId };
      const def = ITEM_DEFINITIONS[itemId];
      reward = `ZDOBYTE: ${def.name} — ${def.effect}`;
    } else {
      this.goldFound += ARTIFACT_FIELD.fallbackGold;
      reward = V.text.gold(ARTIFACT_FIELD.fallbackGold);
    }
    this.props?.setPropFrame(field.prop, 'relic_empty');
    this.card.show(`ARTEFAKT: ${info.title}`, reward, '', { x: at.x, top: at.y - 40, bottom: at.y + TILE_SIZE });
    this.cardFrame = field.prop.def.frame;
    this.cardUntil = time + 5000;
    this.relicTrap.collapse(field.island, time, ARTIFACT_FIELD.collapseRingMs);
    this.say(V.text.artifact, 2600);
    sound.play(SoundCue.ItemPickup, player);
    sound.play(SoundCue.AmbRumble, player);
    screenFx.shake(this.cameras.main, 500, 0.005, { force: true });
    diag.note('vault-artifact', { floor: this.vault.floorNumber, slot, item: itemId ?? 'gold', frame: field.prop.def.frame });
  }

  /** Upadek (zapadnia albo dziura po kruchej płycie): obrażenia i powrót na ostatni pewny kafel. */
  private fall(index: number, player: Player, damage: number, time: number): void {
    player.takeHit({ damage, knockback: { x: 0, y: 0 } }, time);
    this.warp(player, this.lastSafe[index] ?? this.plan.spawn);
    this.floating(player, V.text.fall, V.colors.hit);
    screenFx.shake(this.cameras.main, 160, 0.004, { force: true });
    sound.play(SoundCue.Impact, player);
    diag.note('vault-fall', { floor: this.vault.floorNumber, damage });
  }

  private warp(player: Player, to: Vector2): void {
    const body = player.body as Phaser.Physics.Arcade.Body;
    body.reset(to.x, to.y);
    body.setVelocity(0, 0);
  }

  /** Każda ściana względem bohatera: odepchnięcie (lekki cios raz na wysunięcie) albo zgniecenie i przeniesienie na wolny kafel. */
  private squeezeByWalls(index: number, player: Player, time: number): void {
    const body = player.body as Phaser.Physics.Arcade.Body;
    const half = C.walls.halfBody;
    const blocked = (x: number, y: number): boolean => solidAt(this.plan.floor, TILE_SIZE, x, y);
    for (const piston of this.plan.pistons) {
      const state = pistonState(piston, C.walls, time);
      if (state.ext <= 0.5) continue;
      const center = { x: body.center.x, y: body.center.y };
      const result = resolvePiston(piston, state.ext, center, half, blocked);
      if (result.kind === 'free') continue;
      if (result.kind === 'crushed') {
        player.takeHit({ damage: C.walls.crushDamage, knockback: { x: 0, y: 0 } }, time);
        this.warp(player, nearestSafeTile(this.plan, TILE_SIZE, tileOf(center), this.crumble, this.trapdoors));
        this.floating(player, V.text.crushed, V.colors.hit);
        screenFx.shake(this.cameras.main, 200, 0.006, { force: true });
        sound.play(SoundCue.Impact, player);
        diag.note('vault-crush', { floor: this.vault.floorNumber });
        continue;
      }
      const { x: vx, y: vy } = body.velocity;
      body.reset(player.x + (result.x - center.x), player.y + (result.y - center.y));
      body.setVelocity(vx, vy);
      const memory = `w${piston.id}:${state.cycle}:${index}`;
      if (this.hitMemory.has(memory)) continue;
      this.hitMemory.add(memory);
      player.takeHit({ damage: C.walls.shoveDamage, knockback: { x: piston.dirX * C.walls.knockbackPx, y: piston.dirY * C.walls.knockbackPx } }, time);
      this.floating(player, V.text.walls, V.colors.hit);
      sound.play(SoundCue.Impact, player);
    }
  }

  private hitByDarts(index: number, player: Player, time: number): void {
    const cfg = C.darts;
    for (const turret of this.plan.darts) {
      const state = dartState(turret, cfg, time);
      if (state.phase !== DartPhase.Flight) continue;
      const head = dartHead(turret, state.head);
      if (Math.hypot(player.x - head.x, player.y - head.y) > cfg.hitRadiusPx + C.walls.halfBody * 0.5) continue;
      const memory = `d${turret.id}:${state.cycle}:${index}`;
      if (this.hitMemory.has(memory)) continue;
      this.hitMemory.add(memory);
      // Dash nie chroni (to nie podłoże), ale nietykalność po trafieniu tak.
      player.takeHit({ damage: cfg.damage, knockback: { x: turret.dirX * cfg.knockbackPx, y: turret.dirY * cfg.knockbackPx } }, time);
      sound.play(SoundCue.EnemyShot, player);
    }
  }

  private beginClimbing(time: number): void {
    this.phase = VaultPhase.Climbing;
    this.phaseAt = time;
    this.say(V.text.climb, 2000);
    sound.play(SoundCue.Elevator, this.plan.exit);
    this.cameras.main.fadeOut(C.exit.climbMs, 255, 230, 190);
    diag.note('vault-climb', { floor: this.vault.floorNumber, gold: this.goldFound, hp: this.players.map((p) => Math.round(p.health.value)).join(',') });
  }

  private updateClimbing(time: number): void {
    // Żywych ciągnie ku drabinie, zanim ekran zgaśnie.
    const { exit } = this.plan;
    for (const player of this.players) {
      if (player.isDead) continue;
      const body = player.body as Phaser.Physics.Arcade.Body;
      const dx = exit.x - player.x;
      const dy = exit.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      body.setVelocity((dx / len) * 60, (dy / len) * 60);
    }
    if (time - this.phaseAt >= C.exit.climbMs) this.finish('climbed');
  }

  private beginLost(time: number): void {
    this.phase = VaultPhase.Lost;
    this.phaseAt = time;
    // Bez zaciemnienia: ekran POLEGŁEŚ pojawia się na tle komnat (scena zostaje zamrożona po `finish`).
    diag.note('vault-lost', { floor: this.vault.floorNumber });
    this.time.delayedCall(1100, () => this.finish('defeat'));
  }

  private finish(outcome: 'climbed' | 'defeat'): void {
    if (this.finished) return;
    this.finished = true;
    const hp = this.players.map((p) => Math.max(0, Math.round(p.health.value)));
    this.vault.onClimb({ outcome, hp, gold: this.goldFound, artifact: this.artifact });
  }

  private floating(at: Vector2, text: string, color: string): void {
    this.status.setText(text).setColor(color).setPosition(at.x, at.y - 18).setVisible(true).setAlpha(1);
    this.tweens.add({ targets: this.status, y: at.y - 40, alpha: 0, duration: 900, onComplete: () => this.status.setVisible(false) });
  }

  private updateFocus(): void {
    if (!this.focus) return;
    const [a, b] = this.players;
    if (a && b && !a.isDead && !b.isDead) {
      const span = leashSpan({ x: GAME_WIDTH / CAMERA_CONFIG.zoom, y: GAME_HEIGHT / CAMERA_CONFIG.zoom }, COOP_CONFIG.leashMarginPx);
      const now: [Vector2, Vector2] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
      const [na, nb] = leashPair(this.leashFrom ?? now, now, span, null);
      for (const [hero, to] of [[a, na], [b, nb]] as const) {
        if (to.x === hero.x && to.y === hero.y) continue;
        hero.setPosition(to.x, to.y);
        (hero.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
      }
      this.leashFrom = [na, nb];
    } else {
      this.leashFrom = null;
    }
    const center = partyFocus(this.players.filter((p) => !p.isDead));
    if (center) this.focus.setPosition(center.x, center.y);
  }

  // ───────────────────────── rysunek ─────────────────────────

  private draw(time: number): void {
    const f = this.floorGfx;
    const g = this.gfx;
    f.clear();
    g.clear();
    const view = this.cameras.main.worldView;
    const near = (x: number, y: number, r: number): boolean => x > view.x - r && x < view.right + r && y > view.y - r && y < view.bottom + r;
    const { plan } = this;
    const T = TILE_SIZE;
    this.drawCreatureMarks(g, time);

    // Ruchome piaski: wir z jaśniejszymi obwodami i ciemnym środkiem.
    for (const sand of plan.sands) {
      if (!near(sand.x, sand.y, Math.max(sand.rx, sand.ry) + 8)) continue;
      f.fillStyle(V.sand.dark, 0.9).fillEllipse(sand.x, sand.y, sand.rx * 2 + 4, sand.ry * 2 + 4);
      f.fillStyle(V.sand.base, 1).fillEllipse(sand.x, sand.y, sand.rx * 2 - 2, sand.ry * 2 - 2);
      for (let ring = 1; ring <= 4; ring++) {
        const k = ring / 4.4;
        const spin = time / (1800 + ring * 380) * (ring % 2 === 0 ? 1 : -1);
        f.lineStyle(2, V.sand.swirl, 0.55);
        f.strokeEllipse(sand.x + Math.cos(spin) * 2, sand.y + Math.sin(spin) * 2, sand.rx * 2 * (1 - k * 0.78), sand.ry * 2 * (1 - k * 0.78));
      }
      f.fillStyle(V.sand.dark, 0.9).fillEllipse(sand.x, sand.y, sand.rx * 0.45, sand.ry * 0.45);
    }

    // Kruche płyty: jasny kamień → pęknięcia i drżenie → dziura.
    for (const patch of plan.crumbles) {
      for (const tile of patch.tiles) {
        const px = tile.x * T;
        const py = tile.y * T;
        if (!near(px, py, T)) continue;
        const phase = this.crumble.phaseOf(tile);
        if (phase === CrumblePhase.Fallen) {
          f.fillStyle(V.crumble.crack, 1).fillRect(px, py, T, T);
          f.fillStyle(0x000000, 0.7).fillRect(px + 3, py + 3, T - 6, T - 6);
          f.lineStyle(2, V.stone.light, 0.6).strokeRect(px + 1, py + 1, T - 2, T - 2);
          continue;
        }
        const cracked = phase === CrumblePhase.Cracked;
        const age = cracked ? time - this.crumble.crackedAt(tile) : 0;
        const shake = cracked ? Math.round(Math.sin(time / 28 + tile.x * 3 + tile.y) * (1 + (age / C.crumble.fallMs) * 1.5)) : 0;
        f.fillStyle(V.crumble.solid, 1).fillRect(px + 1 + shake, py + 1, T - 2, T - 2);
        f.fillStyle(V.stone.light, 0.55).fillRect(px + 2 + shake, py + 2, T - 4, 2);
        f.lineStyle(1, V.crumble.crack, 0.9).strokeRect(px + 1 + shake, py + 1, T - 2, T - 2);
        // Delikatne pęknięcia już na trwałej płycie — czytelny znak „kruchej”.
        f.lineStyle(1, V.crumble.crack, 0.55);
        f.lineBetween(px + 6 + shake, py + 5, px + 12 + shake, py + 12);
        f.lineBetween(px + 12 + shake, py + 12, px + 10 + shake, py + 20);
        if (cracked) {
          const spread = Math.min(1, age / C.crumble.fallMs);
          f.lineStyle(2, 0x000000, 0.9);
          f.lineBetween(px + 4 + shake, py + 4, px + T - 6 + shake, py + T - 5);
          f.lineBetween(px + T - 5 + shake, py + 5, px + 8 + shake, py + T - 4);
          f.fillStyle(V.warn, 0.12 + 0.25 * spread).fillRect(px + 1, py + 1, T - 2, T - 2);
        }
      }
    }

    // Zapadnie: deski z szparami i nitami; ostrzeżenie — drżą i czerwienieją; otwarte — czarna dziura z klapami.
    const bands: [TrapdoorField, readonly TilePoint[]][] = [
      [this.trapdoors, plan.trapdoors.flatMap((band) => band.tiles)],
      [this.relicTrap, this.study?.artifact?.tiles ?? []],
    ];
    for (const [traps, tiles] of bands) {
      for (const tile of tiles) {
        const px = tile.x * T;
        const py = tile.y * T;
        if (!near(px, py, T)) continue;
        const phase = traps.phaseOf(tile);
        const progress = traps.progressOf(tile, time);
        if (phase === TrapdoorPhase.Open) {
          const close = progress > 0.8 ? (progress - 0.8) / 0.2 : 0;
          f.fillStyle(V.trapdoor.open, 1).fillRect(px + 1, py + 1, T - 2, T - 2);
          f.fillStyle(V.trapdoor.plank, 1).fillRect(px + 1, py + 1, 4 + close * (T / 2 - 4), T - 2).fillRect(px + T - 5 - close * (T / 2 - 4), py + 1, 4 + close * (T / 2 - 4), T - 2);
          f.lineStyle(1, V.trapdoor.rivet, 0.7).strokeRect(px + 1, py + 1, T - 2, T - 2);
          continue;
        }
        const warn = phase === TrapdoorPhase.Warn;
        const shake = warn ? Math.round(Math.sin(time / 22 + tile.x) * 1.5) : 0;
        f.fillStyle(V.trapdoor.plank, 1).fillRect(px + 1 + shake, py + 1, T - 2, T - 2);
        f.fillStyle(V.trapdoor.seam, 1).fillRect(px + 1 + shake, py + T / 2 - 1, T - 2, 2).fillRect(px + T / 2 - 1 + shake, py + 1, 2, T - 2);
        f.fillStyle(V.trapdoor.rivet, 1);
        for (const [rx, ry] of [[4, 4], [T - 6, 4], [4, T - 6], [T - 6, T - 6]] as const) f.fillRect(px + rx + shake, py + ry, 2, 2);
        f.lineStyle(1, V.trapdoor.seam, 1).strokeRect(px + 1 + shake, py + 1, T - 2, T - 2);
        if (warn) f.fillStyle(V.warn, 0.25 + 0.4 * progress).fillRect(px + 1, py + 1, T - 2, T - 2);
      }
    }

    // Drabina w ostatniej sali: dziura w stropie ze słupem światła.
    const { exit } = plan;
    if (near(exit.x, exit.y, 200)) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 480);
      f.fillStyle(V.ladder.light, 0.08 + 0.05 * pulse).fillCircle(exit.x, exit.y, 70);
      f.fillStyle(V.ladder.light, 0.12 + 0.05 * pulse).fillCircle(exit.x, exit.y, 38);
      f.fillStyle(V.ladder.rail, 1).fillRect(exit.x - 12, exit.y - 26, 4, 52).fillRect(exit.x + 8, exit.y - 26, 4, 52);
      for (let r = -3; r <= 3; r++) f.fillStyle(V.ladder.rung, 1).fillRect(exit.x - 12, exit.y + r * 7 - 1, 24, 3);
      f.lineStyle(2, V.ladder.light, 0.7).strokeCircle(exit.x, exit.y, C.exit.radiusPx - 6 + 3 * pulse);
    }

    // Skrzynie.
    plan.caches.forEach((cache, i) => {
      if (this.takenCaches.has(i) || !near(cache.x, cache.y, 30)) return;
      f.fillStyle(0x3b2a12, 1).fillRect(cache.x - 11, cache.y - 8, 22, 16);
      f.fillStyle(V.cache.body, 1).fillRect(cache.x - 10, cache.y - 7, 20, 14);
      f.fillStyle(V.cache.trim, 1).fillRect(cache.x - 10, cache.y - 2, 20, 3).fillRect(cache.x - 2, cache.y - 3, 4, 6);
    });

    this.drawPistons(g, f, time, near);
    this.drawDarts(g, time, near);
  }

  private drawPistons(g: Phaser.GameObjects.Graphics, f: Phaser.GameObjects.Graphics, time: number, near: (x: number, y: number, r: number) => boolean): void {
    for (const piston of this.plan.pistons) {
      if (!near(piston.fx, piston.fy, Math.max(piston.depthPx, piston.lengthPx) + 40)) continue;
      const state = pistonState(piston, C.walls, time);
      const full = pistonRect(piston, piston.depthPx);
      // Pas ostrzegawczy w posadzce: ukośne smugi zamiatanego obszaru, mocniejsze tuż przed ruchem.
      const warn = state.phase === PistonPhase.Warn;
      const swept = state.phase === PistonPhase.Rest ? 0.05 : warn ? 0.18 + 0.3 * state.progress * (0.6 + 0.4 * Math.sin(time / 60)) : 0.1;
      f.fillStyle(V.warn, swept).fillRect(full.x, full.y, full.w, full.h);
      f.lineStyle(1, V.warn, warn ? 0.9 : 0.35).strokeRect(full.x + 0.5, full.y + 0.5, full.w - 1, full.h - 1);
      f.lineStyle(1, V.warn, warn ? 0.7 : 0.22);
      for (let k = -full.h; k < full.w; k += 10) {
        const x0 = Math.max(full.x, full.x + k);
        const y0 = full.y + Math.max(0, -k);
        const len = Math.min(full.x + full.w - x0, full.y + full.h - y0);
        if (len > 0) f.lineBetween(x0, y0, x0 + len, y0 + len);
      }
      // Blok kamienia: wysunięta część ściany z krawędzią i runą.
      const jitter = warn ? Math.round(Math.sin(time / 26) * 1.5) : 0;
      const ext = Math.max(state.ext, warn ? 3 + 4 * state.progress : 0);
      const r = pistonRect(piston, ext);
      if (ext > 0.5) {
        const rx = r.x + (piston.dirY !== 0 ? jitter : 0);
        const ry = r.y + (piston.dirX !== 0 ? jitter : 0);
        g.fillStyle(V.stone.edge, 1).fillRect(rx - 1, ry - 1, r.w + 2, r.h + 2);
        g.fillStyle(V.stone.face, 1).fillRect(rx, ry, r.w, r.h);
        // Mur z cegieł (rząd 8 px, fugi przesunięte co drugi rząd) — czytelnie „ruchomy kawał muru”.
        g.lineStyle(1, V.stone.mortar, 0.9);
        for (let y = ry + 8; y < ry + r.h; y += 8) g.lineBetween(rx, y, rx + r.w, y);
        for (let row = 0; row * 8 < r.h; row++) {
          for (let x = rx + (row % 2 === 0 ? 8 : 0); x < rx + r.w; x += 16) g.lineBetween(x, ry + row * 8, x, Math.min(ry + r.h, ry + row * 8 + 8));
        }
        // Jasna krawędź czoła (strona, którą ściana wjeżdża) i cień pod nim.
        g.fillStyle(V.stone.light, 1);
        if (piston.dirY > 0) g.fillRect(rx, ry + r.h - 3, r.w, 3);
        else if (piston.dirY < 0) g.fillRect(rx, ry, r.w, 3);
        else if (piston.dirX > 0) g.fillRect(rx + r.w - 3, ry, 3, r.h);
        else g.fillRect(rx, ry, 3, r.h);
        g.fillStyle(V.stone.rune, 0.9).fillRect(rx + r.w / 2 - 2, ry + r.h / 2 - 2, 4, 4);
      }
    }
  }

  private drawDarts(g: Phaser.GameObjects.Graphics, time: number, near: (x: number, y: number, r: number) => boolean): void {
    for (const turret of this.plan.darts) {
      if (!near(turret.x, turret.y, turret.lengthPx + 20)) continue;
      const state = dartState(turret, C.darts, time);
      const end = dartHead(turret, turret.lengthPx);
      // Strzelnica: ciemny otwór z kamienną oprawą na licu muru.
      const horizontal = turret.dirY !== 0;
      const ox = turret.x - (horizontal ? 5 : turret.dirX > 0 ? 0 : 5);
      const oy = turret.y - (horizontal ? (turret.dirY > 0 ? 0 : 5) : 5);
      g.fillStyle(V.stone.edge, 1).fillRect(ox - 1, oy - 1, 12, 7).fillStyle(0x000000, 1).fillRect(ox + 2, oy + 1, 6, 3);
      if (state.phase === DartPhase.Telegraph) {
        const blink = 0.35 + 0.5 * state.progress * (0.55 + 0.45 * Math.sin(time / 45));
        g.lineStyle(2, V.warn, blink).lineBetween(turret.x, turret.y, end.x, end.y);
        g.fillStyle(V.warn, 0.5 + 0.4 * state.progress).fillCircle(turret.x, turret.y, 4);
      } else if (state.phase === DartPhase.Idle) {
        g.lineStyle(1, V.warnSoft, 0.12).lineBetween(turret.x, turret.y, end.x, end.y);
      } else if (state.phase === DartPhase.Flight) {
        const head = dartHead(turret, state.head);
        const tail = dartHead(turret, Math.max(0, state.head - 14));
        g.lineStyle(3, V.dart.shaft, 1).lineBetween(tail.x, tail.y, head.x, head.y);
        g.fillStyle(V.dart.tip, 1).fillCircle(head.x, head.y, 3);
        g.fillStyle(V.dart.glow, 0.25).fillCircle(head.x, head.y, 8);
      }
    }
  }

  private updateAtmosphere(time: number, dt: number): void {
    this.glows.forEach((light, i) => {
      const player = this.players[i];
      if (player) light.setPosition(player.x, player.y).setVisible(!player.isDead);
    });
    const view = this.cameras.main.worldView;
    for (const mote of this.motes) {
      const image = mote.image;
      image.y -= (mote.speed * dt) / 1000;
      image.x += Math.sin(time / 900 + mote.phase) * 0.15;
      if (image.y < view.y - 8 || image.x < view.x - 20 || image.x > view.right + 20 || image.y > view.bottom + 20) this.respawnMote(mote, false);
    }
  }
}
