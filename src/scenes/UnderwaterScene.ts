import Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { heroLoadout } from '@/combat/HeroCombat';
import { TrialCombat } from '@/combat/TrialCombat';
import { CombatEffects } from '@/effects/CombatEffects';
import { FocusRing } from '@/effects/FocusRing';
import { hasLineOfSight } from '@/dungeon/lineOfSight';
import { arcadeReach } from '@/systems/arcadeAttack';
import type { HeroId, HeroKit } from '@/core/heroTypes';
import { FLOODED_WC_DRESSING } from '@/config/dressingConfig';
import { FLOODED_WC_TILESET_ASSET } from '@/config/tilesetConfig';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH, TILE_SIZE, getDungeonConfigForFloor } from '@/config/gameConfig';
import { HERO_DEFINITIONS } from '@/config/heroConfig';
import { COOP_CONFIG } from '@/config/coopConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { MINIMAP_CONFIG } from '@/config/minimapConfig';
import { UNDERWATER_CONFIG as C, UNDERWATER_VISUAL as V } from '@/config/underwaterConfig';
import { UNDERWATER_PROPS } from '@/config/biomePropsConfig';
import { RenderQuality } from '@/core/displayTypes';
import type { TilesetMeta } from '@/core/tilesetTypes';
import { createRng, deriveSeed } from '@/core/random';
import type { HudData, HudSource, MinimapHudData, Vector2 } from '@/core/types';
import { SceneKey } from '@/core/types';
import type { DiveSceneData, OxygenHud } from '@/core/underwaterTypes';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { DungeonGenerator } from '@/dungeon/DungeonGenerator';
import { dressFloor } from '@/dungeon/FloorDressing';
import { DungeonView } from '@/dungeon/DungeonView';
import { Player } from '@/entities/Player';
import { BotPartnerInput } from '@/input/BotPartnerInput';
import { createPlayerInput } from '@/input/playerInput';
import { bindPause } from '@/input/pauseBinding';
import type { PlayerInput } from '@/input/playerInput';
import { BiomePropsView } from '@/effects/BiomePropsView';
import { screenFx } from '@/effects/ScreenFx';
import { decorTextureKey, ensureDecorTextures } from '@/effects/UnderwaterArt';
import { planBiomeProps, tileKey } from '@/systems/BiomeProps';
import type { BiomePropsPlan } from '@/systems/BiomeProps';
import { OctopusBrain } from '@/systems/Octopus';
import { inRect, partitionBody, planToiletHall } from '@/systems/FinalRoom';
import type { FinalRoomPlan } from '@/systems/FinalRoom';
import type { OctopusEvent } from '@/systems/Octopus';
import { floorEffectsOf } from '@/systems/FloorModifiers';
import { MinimapExplorer } from '@/systems/Minimap';
import { leashPair, leashSpan, partyFocus } from '@/systems/CoopCamera';
import {
  OxygenState,
  currentPushAt,
  inPocket,
  jellyPosition,
  JellyBody,
  nearBreach,
  planUnderwater,
} from '@/systems/Underwater';
import type { UnderwaterPlan } from '@/systems/Underwater';
import { uiText } from '@/ui/UiText';
import type { UiText } from '@/ui/UiText';
import { installSmoothPhysics } from '@/world/SmoothPhysics';

enum DivePhase {
  Diving,
  /** Wyrwa dotknięta: ekran ciemnieje, bohaterowie unoszą się. */
  Surfacing,
  /** Wszyscy pod wodą polegli. */
  Lost,
}

const BUBBLE_KEY = 'uw-bubble';
const LIGHT_KEY = 'uw-light';
const CAUSTIC_KEY = 'uw-caustic';

/** Pikselowe tekstury podwodnych efektów, rysowane raz z kodu (bez plików). */
function ensureTextures(scene: Phaser.Scene): void {
  const make = (key: string, size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void): void => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    paint(tex.getContext(), size);
    tex.refresh();
  };
  make(BUBBLE_KEY, 8, (ctx) => {
    ctx.fillStyle = '#cff6ff';
    for (const [x, y] of [[2, 0], [3, 0], [4, 0], [5, 0], [1, 1], [6, 1], [0, 2], [7, 2], [0, 3], [7, 3], [0, 4], [7, 4], [1, 5], [6, 5], [2, 6], [3, 6], [4, 6], [5, 6]] as const) ctx.fillRect(x, y, 1, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, 2, 1);
  });
  make(LIGHT_KEY, 128, (ctx, size) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
  make(CAUSTIC_KEY, 128, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const f = Math.sin(3 * u + 2 * Math.sin(2 * v)) * Math.sin(3 * v + 2 * Math.sin(2 * u));
        const near = Math.abs(f);
        // Trzy poziomy jasności (pikselowo): jasna nitka, poświata, nic.
        const a = near < 0.07 ? 255 : near < 0.16 ? 110 : 0;
        const i = (y * size + x) * 4;
        image.data[i] = 191;
        image.data[i + 1] = 244;
        image.data[i + 2] = 255;
        image.data[i + 3] = a;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

interface Bubble {
  readonly image: Phaser.GameObjects.Image;
  speed: number;
  sway: number;
  phase: number;
}

/**
 * Zatopiona cysterna (krok 222): podwodny poziom, do którego spada ekipa po porażce w Zalewanej komnacie.
 * Scena piętra jest tylko uśpiona (`scene.sleep`) — po wynurzeniu wyrwą wraca dokładnie taka, jaką ją zostawiono.
 * Od kroku 235 można bić meduzy i żyjątka (`TrialCombat`); ośmiornice są za duże. Tlen, prądy, meduzy i skrzynie:
 * `systems/Underwater.ts`.
 */
export class UnderwaterScene extends Phaser.Scene implements HudSource {
  private dive!: DiveSceneData;
  private plan!: UnderwaterPlan;
  private dungeonView!: DungeonView;
  private players: Player[] = [];
  private inputs: PlayerInput[] = [];
  private oxygen: OxygenState[] = [];
  private drowning: boolean[] = [];
  private phase = DivePhase.Diving;
  private phaseAt = 0;
  private lastTime = -1;
  private gfx!: Phaser.GameObjects.Graphics;
  private glows: Phaser.GameObjects.Image[] = [];
  private caustics: Phaser.GameObjects.TileSprite[] = [];
  private bubbles: Bubble[] = [];
  private focus: Phaser.GameObjects.Zone | null = null;
  private leashFrom: [Vector2, Vector2] | null = null;
  private minimap!: MinimapExplorer;
  private toast: { text: string; until: number } | null = null;
  private status!: UiText;
  private takenCaches = new Set<number>();
  private goldFound = 0;
  private lastLowWarn = -Infinity;
  private brains: OctopusBrain[] = [];
  private kelp: Phaser.GameObjects.Image[] = [];
  private props: BiomePropsView | null = null;
  private lastOctoWarn = -Infinity;
  /** Ataki bohaterów (krok 235) i meduzy jako cele. */
  private combat!: TrialCombat;
  private effects!: CombatEffects;
  private jellies: JellyBody[] = [];
  private focusRing: FocusRing | null = null;

  /** Dla sterowania na telefonie (przyciski ataku jak na piętrze). */
  get heroKit(): HeroKit['kind'] {
    return HERO_DEFINITIONS[this.heroId].kit.kind;
  }

  get heroId(): HeroId {
    return this.dive.heroes[0]!.hero;
  }

  constructor() {
    super(SceneKey.Underwater);
  }

  init(data: DiveSceneData): void {
    this.dive = data;
    this.players = [];
    this.inputs = [];
    this.oxygen = [];
    this.drowning = [];
    this.phase = DivePhase.Diving;
    this.lastTime = -1;
    this.glows = [];
    this.caustics = [];
    this.bubbles = [];
    this.focus = null;
    this.leashFrom = null;
    this.toast = null;
    this.takenCaches = new Set();
    this.goldFound = 0;
    this.lastLowWarn = -Infinity;
    this.brains = [];
    this.kelp = [];
    this.lastOctoWarn = -Infinity;
    this.jellies = [];
    this.focusRing = null;
  }

  create(): void {
    ensureTextures(this);
    const { runSeed, floorNumber } = this.dive;
    const generator = new DungeonGenerator(getDungeonConfigForFloor(C.generatorFloor));
    const seed = deriveSeed(deriveSeed(runSeed, floorNumber), C.seedSalt);
    const generated = generator.generate(seed);
    this.plan = planUnderwater(generated, TILE_SIZE, C, floorNumber, createRng(deriveSeed(seed, 0x51)));
    const { floor } = this.plan;

    // Zatopione toalety biurowca (krok 234): własny arkusz płytek i betonu, nad nim turkusowa nakładka wody.
    const asset = FLOODED_WC_TILESET_ASSET;
    const tileset = this.cache.json.get(asset.jsonKey) as TilesetMeta;
    const dressed = dressFloor(floor, tileset, FLOODED_WC_DRESSING, deriveSeed(seed, 0xd7));
    this.dungeonView = new DungeonView(this, floor, dressed, tileset, asset, null);
    this.minimap = new MinimapExplorer(floor, MINIMAP_CONFIG.revealRadius);
    this.physics.world.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    installSmoothPhysics(this);

    this.spawnHeroes();
    // Sala z wyrwą (krok 235): wielka toaleta z biurem klozetowej za regipsem.
    const hall = planToiletHall({ floor, tilePx: TILE_SIZE, exitTile: this.plan.breachTile, route: this.plan.route });
    const props = this.planProps(seed, hall);
    this.buildPartitions(hall);
    this.buildDecor(props);
    this.props = new BiomePropsView(this, {
      theme: 'underwater',
      floor,
      tilePx: TILE_SIZE,
      plan: props,
      spawn: this.plan.spawn,
      seed,
      lightKey: LIGHT_KEY,
      particleKey: BUBBLE_KEY,
      lite: screenFx.quality === RenderQuality.Low,
      highlight: UNDERWATER_PROPS.highlight,
      partitions: hall?.partitions ?? [],
    });
    // Biuro klozetowej należy do niej: bez ośmiornic i meduz w środku.
    const office = hall?.office;
    this.brains = this.plan.octopi.filter((spot) => !office || !inRect(office, spot, TILE_SIZE)).map((spot) => new OctopusBrain(spot, C.octopi));
    this.effects = new CombatEffects(this);
    this.jellies = this.plan.jellies.filter((jelly) => !office || !inRect(office, jelly, jelly.halfPx)).map((jelly) => new JellyBody(jelly, C.jellies.hp, C.jellies.hitRadiusPx, () => this.time.now, (body, died) => this.onJellyHit(body, died)));
    this.combat = new TrialCombat({
      scene: this,
      heroes: this.players.map((player, i) => ({ player, hero: this.dive.heroes[i]!.hero, items: this.dive.heroes[i]!.items })),
      floorNumber,
      floor,
      walls: this.dungeonView.collisionLayer,
      creatures: () => this.jellies.filter((j) => !j.dead),
      critters: () => this.props?.critterTargets() ?? [],
    });
    this.buildAtmosphere();
    this.gfx = this.add.graphics().setDepth(RENDER_DEPTH.overhead + 0.85);
    this.status = uiText(this, 0, 0, '', { color: V.colors.arrive, align: 'center' }).setOrigin(0.5, 1).setDepth(RENDER_DEPTH.worldText).setVisible(false);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.dungeonView.widthPx, this.dungeonView.heightPx);
    cam.setZoom(CAMERA_CONFIG.zoom);
    const follow = this.players[1] ? this.setupPartyFocus() : (this.players[0] as Phaser.GameObjects.GameObject);
    cam.startFollow(follow, true, CAMERA_CONFIG.lerp, CAMERA_CONFIG.lerp);
    cam.setDeadzone(CAMERA_CONFIG.deadzoneWidth, CAMERA_CONFIG.deadzoneHeight);
    cam.roundPixels = true;
    cam.setBackgroundColor(V.deep);
    cam.fadeIn(600, 0, 0, 0);

    // HUD czyta teraz z tej sceny.
    (this.scene.get(SceneKey.Hud) as unknown as { useSource(source: HudSource): void }).useSource(this);
    this.say(V.text.arrive, 4200);
    sound.play(SoundCue.Splash, this.plan.spawn);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.keyboard?.resetKeys());
    bindPause(this, this.dive.onPause);
    diag.note('dive-start', { floor: floorNumber, route: this.plan.route.length, pockets: this.plan.pockets.length, jellies: this.plan.jellies.length });
  }

  private spawnHeroes(): void {
    const { heroes, devices, botPartner } = this.dive;
    const walls = this.dungeonView.collisionLayer;
    const spawn = this.plan.spawn;
    heroes.forEach((entry, slot) => {
      const side = slot === 0 ? 0 : COOP_CONFIG.partnerSpawnOffsetPx;
      const at = { x: spawn.x + side, y: spawn.y };
      const loadout = heroLoadout(entry.hero, entry.items, floorEffectsOf(null), false);
      const player = new Player(this, at.x, at.y, entry.hero, loadout, entry.hp);
      this.physics.add.collider(player, walls);
      this.players.push(player);
      this.oxygen.push(new OxygenState(C.oxygen));
      this.drowning.push(false);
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

  /** Wystrój (kroki 232 i 234): kabiny, umywalki i biurowe graty, z dala od lądowiska, wyrwy, baniek, skrzyń i ośmiornic. */
  private planProps(seed: number, hall: FinalRoomPlan | null): BiomePropsPlan {
    const { floor, spawn, breach, pockets, caches, octopi, route } = this.plan;
    const reserved = new Set<string>();
    const reserve = (at: Vector2, radiusPx: number): void => {
      const r = Math.ceil(radiusPx / TILE_SIZE);
      const cx = Math.floor(at.x / TILE_SIZE);
      const cy = Math.floor(at.y / TILE_SIZE);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) reserved.add(tileKey(x, y));
    };
    reserve(spawn, TILE_SIZE);
    reserve(breach, TILE_SIZE * 2);
    for (const pocket of pockets) reserve(pocket, pocket.radius);
    for (const cache of caches) reserve(cache, TILE_SIZE / 2);
    for (const spot of octopi) reserve(spot, TILE_SIZE);
    for (const key of hall?.reserved ?? []) reserved.add(key);
    const plan = planBiomeProps({ floor, tilePx: TILE_SIZE, reserved, route }, UNDERWATER_PROPS, createRng(deriveSeed(seed, UNDERWATER_PROPS.seedSalt)));
    return hall ? { props: [...plan.props, ...hall.props], clutter: plan.clutter, faces: [...plan.faces, ...hall.faces] } : plan;
  }

  /** Ścianki biura: niewidzialne prostokąty kolizji pod rysunkiem z `BiomePropsView`. */
  private buildPartitions(hall: FinalRoomPlan | null): void {
    for (const partition of hall?.partitions ?? []) {
      const r = partitionBody(partition);
      const zone = this.add.zone(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height);
      this.physics.add.existing(zone, true);
      for (const player of this.players) this.physics.add.collider(player, zone);
    }
  }

  /** Detale dna (kroki 225 i 234): zmarszczki, okruchy płytek, beczki, rury i grzyb na licach murów. */
  private buildDecor(props: BiomePropsPlan): void {
    ensureDecorTextures(this, C.decor.variants);
    // Drobne detale pod dużym wystrojem znikają, żeby się nie nakładały.
    const covered = (x: number, y: number): boolean =>
      props.props.some((p) => {
        const left = p.tile.x * TILE_SIZE - 6;
        const top = p.tile.y * TILE_SIZE - 6;
        return x > left && x < left + p.def.w * TILE_SIZE + 12 && y > top && y < top + p.def.h * TILE_SIZE + 12;
      });
    for (const item of this.plan.decor) {
      if (item.kind !== 'algae' && item.kind !== 'ripple' && covered(item.x, item.y)) continue;
      const image = this.add.image(item.x, item.y, decorTextureKey(item.kind, item.variant)).setFlipX(item.flip);
      switch (item.kind) {
        case 'ripple':
        case 'pebbles':
        case 'shell':
          image.setDepth(RENDER_DEPTH.floorDecal + 0.1);
          break;
        case 'algae':
          image.setOrigin(0.5, 0).setDepth(RENDER_DEPTH.wallDecor - 0.05);
          break;
        case 'kelp':
          image.setOrigin(0.5, 0.95).setDepth(RENDER_DEPTH.ambientProp);
          this.kelp.push(image);
          break;
        default:
          image.setDepth(RENDER_DEPTH.ambientProp);
      }
    }
  }

  /** Nakładka koloru, kaustyki, światło wokół bohaterów i bąbelki w powietrzu (wodzie). */
  private buildAtmosphere(): void {
    const w = this.dungeonView.widthPx;
    const h = this.dungeonView.heightPx;
    // Turkusowy filtr na całym świecie (mnożenie) — wszystko pod wodą jest chłodniejsze i ciemniejsze.
    this.add.rectangle(0, 0, w, h, V.tint, 1).setOrigin(0).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(RENDER_DEPTH.overhead + 0.8);
    // Kaustyki: dwie przesuwające się siatki światła, jaśniejsze i gęstsze blisko bohaterów dzięki światłom ADD.
    for (const [scale, alpha] of [[1, 0.1], [1.7, 0.07]] as const) {
      const sprite = this.add.tileSprite(0, 0, w, h, CAUSTIC_KEY).setOrigin(0).setTileScale(scale).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(RENDER_DEPTH.overhead + 0.9);
      this.caustics.push(sprite);
    }
    for (let i = 0; i < this.players.length; i++) {
      this.glows.push(this.add.image(0, 0, LIGHT_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0x7fe8ff).setAlpha(0.34).setScale(3.4).setDepth(RENDER_DEPTH.overhead + 1));
    }
    for (let i = 0; i < 40; i++) {
      const image = this.add.image(0, 0, BUBBLE_KEY).setDepth(RENDER_DEPTH.overhead + 1.1).setAlpha(0.7).setScale(Phaser.Math.FloatBetween(0.5, 1.1));
      this.bubbles.push({ image, speed: Phaser.Math.FloatBetween(14, 40), sway: Phaser.Math.FloatBetween(2, 8), phase: Math.random() * 6.28 });
      this.respawnBubble(this.bubbles[i]!, true);
    }
  }

  private setupPartyFocus(): Phaser.GameObjects.Zone {
    const focus = this.add.zone(this.players[0]!.x, this.players[0]!.y, 1, 1);
    this.focus = focus;
    return focus;
  }

  private respawnBubble(bubble: Bubble, anywhere: boolean): void {
    const view = this.cameras.main.worldView;
    const x = view.x + Math.random() * Math.max(view.width, GAME_WIDTH / CAMERA_CONFIG.zoom);
    const y = anywhere ? view.y + Math.random() * view.height : view.bottom + 6;
    bubble.image.setPosition(x, y);
  }

  private say(text: string, ms: number): void {
    this.toast = { text, until: this.time.now + ms };
  }

  // ───────────────────────── HUD ─────────────────────────

  getHudData(): HudData {
    const base = this.dive.baseHud();
    const hero = this.players[0];
    const ready = Boolean(hero?.active);
    const now = this.time.now;
    const oxygen: OxygenHud[] = this.players.map((_, i) => ({
      fraction: this.oxygen[i]?.fraction ?? 1,
      low: (this.oxygen[i]?.fraction ?? 1) <= C.oxygen.lowFraction,
      drowning: this.drowning[i] ?? false,
    }));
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
      canInteract: false,
      isPlayerDead: ready && this.players.every((p) => p.isDead),
      minimap: ready ? this.minimapData() : null,
      boss: null,
      bossPointers: [],
      floorModifier: null,
      toast: this.toast && this.toast.until > now ? { text: this.toast.text, remainingMs: this.toast.until - now } : null,
      partner: base.partner && partner ? { ...base.partner, hp: Math.round(partner.health.value), dashReadiness: partner.dashReadiness(now), downed: partner.isDead } : base.partner,
      oxygen,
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
      // Schody w tym miejscu oznaczają wyrwę — znacznik pojawia się dopiero po jej odkryciu.
      stairs: this.plan.breachTile,
      boss: null,
      route: [],
      markers: [],
    };
  }

  // ───────────────────────── pętla ─────────────────────────

  override update(time: number): void {
    const dt = this.lastTime < 0 ? 16 : Math.min(100, time - this.lastTime);
    this.lastTime = time;
    if (this.phase === DivePhase.Diving) this.updateDiving(time, dt);
    else if (this.phase === DivePhase.Surfacing) this.updateSurfacing(time);
    this.updateFocus();
    this.drawWorld(time);
    this.updateAtmosphere(time, dt);
    this.props?.update(
      time,
      dt,
      this.players.map((p) => ({ x: p.x, y: p.y, active: !p.isDead, dashing: p.isDashing(time) })),
    );
  }

  private updateDiving(time: number, dt: number): void {
    const { plan } = this;
    let surfaced = false;
    // Ośmiornice (krok 225): telegraf, chwyt i przyciąganie; wynik to dodatkowy „prąd” dla trzymanego bohatera.
    const pulls = this.players.map(() => ({ x: 0, y: 0 }));
    if (this.brains.length > 0) {
      const octoHeroes = this.players.map((p) => ({ x: p.x, y: p.y, alive: !p.isDead, dashing: p.isDashing(time) }));
      for (const brain of this.brains) {
        const tick = brain.update(dt, octoHeroes);
        if (tick.pull) {
          pulls[tick.pull.hero]!.x += tick.pull.x;
          pulls[tick.pull.hero]!.y += tick.pull.y;
        }
        for (const event of tick.events) this.onOctopusEvent(brain, event, time);
      }
    }
    this.players.forEach((player, i) => {
      if (player.isDead) {
        this.drowning[i] = false;
        return;
      }
      const actions = this.inputs[i]!.getActions({
        origin: { x: player.x, y: player.y },
        targets: () => this.jellies.filter((j) => !j.dead),
        canSee: (point) => hasLineOfSight(plan.floor, player, point, TILE_SIZE),
        attackRange: arcadeReach(HERO_DEFINITIONS[this.dive.heroes[i]!.hero].kit.kind, player.combatConfig.meleeRange),
        hero: this.dive.heroes[i]!.hero,
      });
      player.applyTerrainSlow({ pct: C.swim.slowPct, durationMs: C.swim.durationMs }, time);
      const current = currentPushAt(plan.currents, player);
      player.setWindPush({ x: current.x + pulls[i]!.x, y: current.y + pulls[i]!.y });
      this.combat.tick(i, actions, time);

      const step = this.oxygen[i]!.update(dt, inPocket(plan.pockets, player));
      this.drowning[i] = step.empty;
      if (step.drownTick) {
        player.applyTrialPenalty(C.oxygen.drown.damage, time);
        this.floating(player, V.text.drowning, V.colors.drowning);
      } else if (step.low && !step.empty && i === 0 && time - this.lastLowWarn > 6000) {
        this.lastLowWarn = time;
        this.say(V.text.low, 2600);
      }

      for (const body of this.jellies) {
        if (body.dead) continue;
        const at = jellyPosition(body.jelly, time);
        const d = Math.hypot(player.x - at.x, player.y - at.y);
        if (d > C.jellies.stingRadiusPx + 10) continue;
        const nx = d > 0 ? (player.x - at.x) / d : 1;
        const ny = d > 0 ? (player.y - at.y) / d : 0;
        player.takeHit({ damage: C.jellies.damage, knockback: { x: nx * C.jellies.knockbackPx, y: ny * C.jellies.knockbackPx } }, time);
      }
      plan.caches.forEach((cache, k) => {
        if (this.takenCaches.has(k) || Math.hypot(player.x - cache.x, player.y - cache.y) > cache.radius + 12) return;
        this.takenCaches.add(k);
        this.goldFound += cache.gold;
        this.floating(player, V.text.gold(cache.gold), V.colors.gold);
        sound.play(SoundCue.Coin, player);
      });
      if (nearBreach(plan, player, C.breach.radiusPx)) surfaced = true;
    });
    this.combat.update(time);
    const focusInput = this.inputs[0];
    if (focusInput?.focus) (this.focusRing ??= new FocusRing(this)).draw(this.players[0]!.isDead ? null : focusInput.focus());
    // Zwarcie drużyny: ktoś dopłynął do wyrwy — wszyscy żywi wypływają razem.
    if (this.players.every((p) => p.isDead)) this.beginLost(time);
    else if (surfaced) this.beginSurfacing(time);
  }

  /** Meduza trafiona (krok 235): błysk rysuje `drawWorld`; zabita pęka w barwny obłoczek. */
  private onJellyHit(body: JellyBody, died: boolean): void {
    const at = { x: body.x, y: body.y };
    sound.play(died ? SoundCue.Splash : SoundCue.Impact, at);
    if (!died) return;
    this.effects.deathBurst(at.x, at.y, V.jelly.body, body.radius);
    diag.note('dive-kill', { floor: this.dive.floorNumber });
  }

  private onOctopusEvent(brain: OctopusBrain, event: OctopusEvent, time: number): void {
    const hero = this.players[event.hero];
    if (!hero) return;
    const spot = brain.spot;
    switch (event.kind) {
      case 'telegraph':
        sound.play(SoundCue.LurkWake, spot);
        if (event.hero === 0 && time - this.lastOctoWarn > 7000) {
          this.lastOctoWarn = time;
          this.say(V.text.tentacle, 2600);
        }
        break;
      case 'grab':
        sound.play(SoundCue.SludgeSplat, hero);
        if (event.hero === 0) this.say(V.text.grabbed, 2400);
        else this.floating(hero, V.text.grabbedPartner, V.colors.grabbed);
        break;
      case 'free':
        this.floating(hero, V.text.freed, V.colors.freed);
        break;
      case 'tire':
        break;
      case 'crush': {
        const d = Math.hypot(hero.x - spot.x, hero.y - spot.y) || 1;
        const k = C.octopi.knockbackPx;
        hero.takeHit({ damage: C.octopi.damage, knockback: { x: ((hero.x - spot.x) / d) * k, y: ((hero.y - spot.y) / d) * k } }, time);
        this.floating(hero, V.text.crushed, V.colors.crushed);
        sound.play(SoundCue.Impact, hero);
        this.cameras.main.shake(160, 0.004);
        break;
      }
      default:
        break;
    }
  }

  private beginSurfacing(time: number): void {
    this.phase = DivePhase.Surfacing;
    this.phaseAt = time;
    this.say(V.text.surfaced, 2000);
    sound.play(SoundCue.Splash, this.plan.breach);
    this.cameras.main.fadeOut(C.breach.surfaceMs, 200, 240, 255);
    diag.note('dive-surface', { floor: this.dive.floorNumber, gold: this.goldFound, hp: this.players.map((p) => Math.round(p.health.value)).join(',') });
  }

  private updateSurfacing(time: number): void {
    // Żywych ciągnie ku wyrwie, zanim ekran zgaśnie.
    const { breach } = this.plan;
    for (const player of this.players) {
      if (player.isDead) continue;
      const body = player.body as Phaser.Physics.Arcade.Body;
      const dx = breach.x - player.x;
      const dy = breach.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      body.setVelocity((dx / len) * 60, (dy / len) * 60);
    }
    if (time - this.phaseAt >= C.breach.surfaceMs) this.finish('surfaced');
  }

  private beginLost(time: number): void {
    this.phase = DivePhase.Lost;
    this.phaseAt = time;
    // Bez zaciemnienia: scena zostaje na ekranie jako tło POLEGŁEŚ (krok 224, uwaga Wicia) — napis pojawia się tu, gdzie się utopiliśmy.
    diag.note('dive-lost', { floor: this.dive.floorNumber });
    this.time.delayedCall(C.defeat.holdMs, () => this.finish('defeat'));
  }

  private finish(outcome: 'surfaced' | 'defeat'): void {
    if (this.lastTime < 0) return;
    this.lastTime = -1;
    const hp = this.players.map((p) => Math.max(0, Math.round(p.health.value)));
    this.dive.onSurface({ outcome, hp, gold: this.goldFound });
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

  private drawWorld(time: number): void {
    const g = this.gfx;
    g.clear();
    const view = this.cameras.main.worldView;
    const near = (x: number, y: number, r: number): boolean => x > view.x - r && x < view.right + r && y > view.y - r && y < view.bottom + r;
    const { plan } = this;

    // Prądy: ruchome smugi wzdłuż kierunku, miętowe (z prądem) albo pomarańczowe (pod prąd).
    for (const zone of plan.currents) {
      if (!near(zone.x, zone.y, zone.radius)) continue;
      const color = zone.against ? V.currentAgainst : V.currentAssist;
      const len = Math.hypot(zone.dirX, zone.dirY) || 1;
      const dx = zone.dirX / len;
      const dy = zone.dirY / len;
      for (let k = 0; k < 9; k++) {
        const lane = ((k * 37) % 9) / 9 - 0.5;
        const along = (((time / 900 + k * 0.37) % 1) - 0.5) * 2;
        const cx = zone.x + dx * along * zone.radius * 0.9 - dy * lane * zone.radius * 1.6;
        const cy = zone.y + dy * along * zone.radius * 0.9 + dx * lane * zone.radius * 1.6;
        if (Math.hypot(cx - zone.x, cy - zone.y) > zone.radius) continue;
        g.lineStyle(2, color, 0.55 * (1 - Math.abs(along)));
        g.lineBetween(cx - dx * 9, cy - dy * 9, cx + dx * 9, cy + dy * 9);
      }
    }

    // Bańki powietrza: kopuły z falującym blaskiem.
    for (const pocket of plan.pockets) {
      if (!near(pocket.x, pocket.y, pocket.radius + 20)) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time / 360 + pocket.x);
      g.fillStyle(V.pocket.fill, 0.16 + 0.08 * pulse).fillCircle(pocket.x, pocket.y, pocket.radius);
      g.lineStyle(2, V.pocket.rim, 0.65).strokeCircle(pocket.x, pocket.y, pocket.radius);
      g.lineStyle(1, V.pocket.rim, 0.3).strokeCircle(pocket.x, pocket.y, pocket.radius - 5 - 2 * pulse);
      g.fillStyle(V.pocket.rim, 0.55).fillRect(pocket.x - pocket.radius * 0.55, pocket.y - pocket.radius * 0.55, 6, 2);
    }

    // Skrzynie z wraków.
    plan.caches.forEach((cache, i) => {
      if (this.takenCaches.has(i) || !near(cache.x, cache.y, 30)) return;
      g.fillStyle(0x3b2a12, 1).fillRect(cache.x - 11, cache.y - 8, 22, 16);
      g.fillStyle(V.cache.body, 1).fillRect(cache.x - 10, cache.y - 7, 20, 14);
      g.fillStyle(V.cache.trim, 1).fillRect(cache.x - 10, cache.y - 2, 20, 3).fillRect(cache.x - 2, cache.y - 3, 4, 6);
    });

    // Meduzy: dzwon, macki, poświata.
    for (const { jelly, hurtAt, dead } of this.jellies) {
      if (dead) continue;
      const at = jellyPosition(jelly, time);
      if (!near(at.x, at.y, 24)) continue;
      const bob = Math.sin(time / 260 + jelly.phase) * 1.5;
      g.fillStyle(V.jelly.glow, 0.14).fillCircle(at.x, at.y + bob, 20);
      g.fillStyle(time - hurtAt < 90 ? 0xffffff : V.jelly.body, 0.95).fillEllipse(at.x, at.y + bob - 2, 20, 14);
      g.fillStyle(V.jelly.sting, 0.9).fillRect(at.x - 5, at.y + bob - 6, 4, 2);
      g.lineStyle(2, V.jelly.body, 0.9);
      for (let t = -2; t <= 2; t++) {
        const sway = Math.sin(time / 200 + t + jelly.phase) * 2.5;
        g.lineBetween(at.x + t * 3.5, at.y + bob + 3, at.x + t * 3.5 + sway, at.y + bob + 13);
      }
    }

    for (const brain of this.brains) this.drawOctopus(g, brain, time, near);

    // Wyrwa w stropie: słup światła (koncentryczne kręgi), promienie i bąble idące w górę.
    const { breach } = plan;
    if (near(breach.x, breach.y, 280)) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 520);
      for (let k = 6; k >= 1; k--) g.fillStyle(V.beam, 0.045 + 0.02 * pulse).fillCircle(breach.x, breach.y, 28 + k * 34);
      g.fillStyle(0xffffff, 0.55).fillCircle(breach.x, breach.y, 26);
      g.lineStyle(2, V.beam, 0.8).strokeCircle(breach.x, breach.y, C.breach.radiusPx - 4 + 3 * pulse);
      for (let r = 0; r < 12; r++) {
        const a = (r / 12) * Math.PI * 2 + time / 3000;
        g.lineStyle(2, V.beam, 0.22 + 0.12 * pulse);
        g.lineBetween(breach.x + Math.cos(a) * 30, breach.y + Math.sin(a) * 30, breach.x + Math.cos(a) * (84 + 24 * pulse), breach.y + Math.sin(a) * (84 + 24 * pulse));
      }
    }
  }

  /**
   * Radioaktywna ośmiornica (krok 225): zielona poświata, plamy na płaszczu, osiem macek. W spoczynku macki zwijają się
   * leniwie; w telegrafie jedna wyciąga się ku ofierze (pulsujący znak ostrzegawczy), w chwycie sięga do bohatera.
   */
  private drawOctopus(g: Phaser.GameObjects.Graphics, brain: OctopusBrain, time: number, near: (x: number, y: number, r: number) => boolean): void {
    const { x, y } = brain.spot;
    if (!near(x, y, 220)) return;
    const O = V.octopus;
    const resting = brain.resting;
    const pulse = 0.5 + 0.5 * Math.sin(time / 420 + x);
    const target = brain.target >= 0 ? this.players[brain.target] : undefined;
    const reaching = (brain.phase === 'telegraph' || brain.phase === 'grab') && target;
    const armCount = 8;

    // Poświata promieniowania i unoszące się zarodniki.
    g.fillStyle(O.glow, (resting ? 0.05 : 0.09) + 0.05 * pulse).fillCircle(x, y, 78);
    g.fillStyle(O.glow, (resting ? 0.07 : 0.13) + 0.05 * pulse).fillCircle(x, y, 46);
    for (let k = 0; k < 6; k++) {
      const t = ((time / 2600 + k / 6) % 1);
      g.fillStyle(O.armTip, 0.5 * (1 - t)).fillCircle(x + Math.sin(k * 2.1 + time / 900) * 34, y + 10 - t * 64, 1.5 + (k % 2));
    }

    const reachIndex = reaching ? Math.round((Math.atan2(target.y - y, target.x - x) / (Math.PI * 2)) * armCount + armCount) % armCount : -1;
    const armBase = (a: number): Vector2 => {
      const ang = (a / armCount) * Math.PI * 2;
      return { x: x + Math.cos(ang) * 13, y: y + Math.sin(ang) * 10 + 4 };
    };
    // Zwisające macki (te, które nie sięgają).
    for (let a = 0; a < armCount; a++) {
      if (a === reachIndex) continue;
      const base = armBase(a);
      const ang = (a / armCount) * Math.PI * 2;
      const length = resting ? 24 : 38 + 5 * Math.sin(time / 500 + a);
      const curl = (a % 2 === 0 ? 1 : -1) * (resting ? 1.5 : 0.9 + 0.35 * Math.sin(time / 700 + a));
      let hx = base.x;
      let hy = base.y;
      const segs = 9;
      for (let i = 0; i < segs; i++) {
        const t = i / segs;
        const heading = ang + curl * t * t + Math.sin(time / 380 + a * 1.7 + t * 4) * 0.35 * t;
        const nx = hx + Math.cos(heading) * (length / segs);
        const ny = hy + Math.sin(heading) * (length / segs);
        g.lineStyle(Math.max(1.5, 5.5 - t * 4), t > 0.75 ? O.armTip : O.arm, resting ? 0.8 : 1).lineBetween(hx, hy, nx, ny);
        hx = nx;
        hy = ny;
      }
    }

    // Płaszcz i brzuch, plamy radioaktywne.
    const body = resting ? 0x3a8a34 : O.body;
    g.fillStyle(0x1d4a1a, 1).fillEllipse(x, y - 3, 40, 34);
    g.fillStyle(body, 1).fillEllipse(x, y - 4, 36, 30);
    g.fillStyle(O.belly, 0.55).fillEllipse(x, y + 4, 24, 12);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25 + 0.4;
      g.fillStyle(O.belly, 0.45 + 0.4 * Math.sin(time / 300 + k)).fillCircle(x + Math.cos(a) * 9, y - 10 + Math.sin(a) * 5, 2);
    }
    // Oczy patrzą na najbliższego bohatera; ogłuszona — przymknięte.
    let look: Vector2 | null = target ? { x: target.x, y: target.y } : null;
    if (!look) {
      let best = 320;
      for (const p of this.players) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (!p.isDead && d < best) {
          best = d;
          look = { x: p.x, y: p.y };
        }
      }
    }
    for (const side of [-1, 1]) {
      const ex = x + side * 8;
      const ey = y - 2;
      if (resting) {
        g.lineStyle(2, 0x10310e, 1).lineBetween(ex - 3, ey, ex + 3, ey);
        continue;
      }
      g.fillStyle(O.eye, 1).fillCircle(ex, ey, 5);
      const dx = look ? look.x - x : 0;
      const dy = look ? look.y - y : 0;
      const len = Math.hypot(dx, dy) || 1;
      g.fillStyle(0x10310e, 1).fillCircle(ex + (dx / len) * 2, ey + (dy / len) * 2, 2.2);
    }
    if (resting) {
      // Ogłuszona: wirujące iskry nad głową.
      for (let k = 0; k < 3; k++) {
        const a = time / 260 + k * 2.1;
        g.fillStyle(O.armTip, 0.9).fillRect(x + Math.cos(a) * 14 - 1, y - 24 + Math.sin(a) * 4 - 1, 3, 3);
      }
    }

    // Macka sięgająca po ofiarę: telegraf (wyciąga się, ostrzeżenie) albo chwyt (łączy ciało z bohaterem).
    if (reaching) {
      const base = armBase(reachIndex);
      const grab = brain.phase === 'grab';
      const dist = Math.hypot(target.x - base.x, target.y - base.y) || 1;
      const ease = 1 - (1 - brain.progress) ** 2;
      const length = grab ? dist : Math.min(dist, 40 + (dist - 40) * ease);
      const ux = (target.x - base.x) / dist;
      const uy = (target.y - base.y) / dist;
      const amp = grab ? 4 + 2 * Math.sin(time / 90) : (1 - ease) * 12 + 3;
      const segs = 14;
      let px = base.x;
      let py = base.y;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const wave = Math.sin(t * 7 - time / 140) * amp * Math.sin(t * Math.PI);
        const nx = base.x + ux * length * t - uy * wave;
        const ny = base.y + uy * length * t + ux * wave;
        const width = Math.max(2, 6 - t * 3.5);
        g.lineStyle(width + 2, 0x1d4a1a, 1).lineBetween(px, py, nx, ny);
        g.lineStyle(width, t > 0.8 ? O.armTip : O.arm, 1).lineBetween(px, py, nx, ny);
        if (i % 2 === 0) g.fillStyle(O.belly, 0.9).fillCircle(nx - uy * 1.5, ny + ux * 1.5, 1.2);
        px = nx;
        py = ny;
      }
      if (grab) {
        // Uścisk: macka owija bohatera; pasek zmęczenia macki.
        g.lineStyle(3, O.armTip, 0.9).strokeCircle(target.x, target.y, 11 + Math.sin(time / 70));
        g.fillStyle(0x000000, 0.45).fillRect(x - 14, y + 26, 28, 4);
        g.fillStyle(O.warn, 0.9).fillRect(x - 13, y + 27, 26 * (1 - brain.progress), 2);
      } else {
        // Telegraf: pulsujący znak ostrzegawczy na ofierze i „!” nad ośmiornicą.
        const flash = 0.45 + 0.45 * Math.sin(time / 55);
        g.lineStyle(2, O.warn, flash).strokeCircle(target.x, target.y, 20 + 8 * (1 - brain.progress));
        g.fillStyle(O.warn, 0.9).fillRect(x - 1.5, y - 44, 3, 8).fillRect(x - 1.5, y - 33, 3, 3);
      }
    }
  }

  private updateAtmosphere(time: number, dt: number): void {
    for (let i = 0; i < this.caustics.length; i++) {
      const sprite = this.caustics[i]!;
      const dir = i === 0 ? 1 : -1;
      sprite.tilePositionX = (time / 90) * dir;
      sprite.tilePositionY = (time / 130) * dir * 0.7;
    }
    // Wodorosty kołyszą się w prądzie (tylko te w kadrze).
    const camView = this.cameras.main.worldView;
    for (const stalk of this.kelp) {
      if (stalk.x < camView.x - 20 || stalk.x > camView.right + 20 || stalk.y < camView.y - 40 || stalk.y > camView.bottom + 40) continue;
      stalk.setAngle(Math.sin(time / 700 + stalk.x * 0.05) * 5);
    }
    this.glows.forEach((light, i) => {
      const player = this.players[i];
      if (player) light.setPosition(player.x, player.y).setVisible(!player.isDead);
    });
    const view = this.cameras.main.worldView;
    for (const bubble of this.bubbles) {
      const image = bubble.image;
      image.y -= (bubble.speed * dt) / 1000;
      image.x += Math.sin(time / 500 + bubble.phase) * bubble.sway * (dt / 1000);
      if (image.y < view.y - 8 || image.x < view.x - 20 || image.x > view.right + 20) this.respawnBubble(bubble, false);
    }
    // Strumień bąbli z wyrwy.
    if (this.players.length > 0 && Math.random() < 0.35) {
      const spare = this.bubbles.find((b) => b.image.y < view.y - 4 || b.image.y > view.bottom + 4);
      const { breach } = this.plan;
      if (spare) spare.image.setPosition(breach.x + (Math.random() - 0.5) * 30, breach.y + (Math.random() - 0.5) * 16);
    }
  }
}
