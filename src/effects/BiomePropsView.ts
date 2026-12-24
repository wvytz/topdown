import Phaser from 'phaser';
import { BIOME_ATMOSPHERE, BIOME_CRITTERS, PILLAR_FADE_ALPHA, VAULT_PILLARS, VAULT_STUB } from '@/config/biomePropsConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { createRng } from '@/core/random';
import type { DungeonFloor, TilePoint } from '@/core/dungeonTypes';
import { TileType } from '@/core/dungeonTypes';
import type { Vector2 } from '@/core/types';
import { ScuttlePhase, initialScuttler, stepScuttler } from '@/systems/AmbientCritters';
import type { ScuttlerState } from '@/systems/AmbientCritters';
import type { ScuttlerConfig } from '@/config/ambientConfig';
import { planCritterGroups } from '@/systems/BiomeProps';
import type { BiomePropsPlan, PlacedFace, PlacedProp } from '@/systems/BiomeProps';
import { fishTarget, stepFish } from '@/systems/FishSchool';
import type { FishState } from '@/systems/FishSchool';
import { CritterBody } from '@/systems/CritterBody';
import { DRYWALL } from '@/config/finalRoomConfig';
import type { Partition } from '@/systems/FinalRoom';

/**
 * Rysuje wystrój zatopionych toalet i Komnat Pułapek (kroki 232 i 234). Plan i ruch liczą czyste funkcje; tu tylko sprite'y.
 * Wydajność (telefon): jeden atlas na biom, rzeczy poza kadrem są niewidoczne (sprawdzane co kilka klatek), animacje
 * i stworki liczą się tylko w kadrze, a na niskiej jakości znikają promienie światła i połowa stworków.
 */

export const UW_PROPS_ATLAS = 'uw-props';
export const VAULT_PROPS_ATLAS = 'vault-props';

export function loadBiomePropAtlases(scene: Phaser.Scene): void {
  for (const key of [UW_PROPS_ATLAS, VAULT_PROPS_ATLAS]) scene.load.atlas(key, `assets/sprites/biomes/${key}.png`, `assets/sprites/biomes/${key}.json`);
}

export interface PropHero {
  readonly x: number;
  readonly y: number;
  readonly active: boolean;
  readonly dashing: boolean;
}

export interface BiomePropsViewOptions {
  readonly theme: 'underwater' | 'vault';
  readonly floor: DungeonFloor;
  readonly tilePx: number;
  readonly plan: BiomePropsPlan;
  readonly spawn: Vector2;
  readonly seed: number;
  /** Tekstura miękkiej plamy światła sceny (128×128). */
  readonly lightKey: string;
  /** Tekstura bąbelka / ziarna pyłu. */
  readonly particleKey: string;
  /** Niska jakość: mniej ozdób w ruchu. */
  readonly lite: boolean;
  /** Jasność addytywnej kopii rzeczy nad nakładką koloru sceny (0 — bez). */
  readonly highlight?: number;
  /** Ścianki z regipsu biura klozetowej (krok 235); kolizję robi scena. */
  readonly partitions?: readonly Partition[];
  /** Filary z kolizją (Komnaty): przykrywane posągami. */
  readonly pillars?: readonly (TilePoint & { readonly kind: 'pillar' | 'stub' })[];
}

/** Obiekt sceny, który znika poza kadrem. */
interface Culled {
  readonly object: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite;
  readonly x: number;
  readonly y: number;
}

interface Animated {
  readonly image: Phaser.GameObjects.Image;
  readonly prop: PlacedProp;
  readonly phase: number;
  glow: Phaser.GameObjects.Image | null;
  /** Rozjaśniona kopia nad nakładką — idzie za klatką i ruchem rzeczy. */
  readonly shine: Phaser.GameObjects.Image | null;
  nextBubbleAt: number;
  clamState: number;
}

interface Fish {
  readonly image: Phaser.GameObjects.Image;
  readonly home: Vector2;
  readonly index: number;
  readonly seed: number;
  readonly color: number;
  state: FishState;
  /** Cel ciosu (krok 235). */
  body: CritterBody | null;
}

interface Scuttler {
  readonly image: Phaser.GameObjects.Image;
  readonly frames: readonly string[];
  readonly config: ScuttlerConfig;
  readonly bounds: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
  /** Rysunek patrzy w prawo (obracamy zgodnie z biegiem); żaby skaczą i się nie obracają. */
  readonly turns: boolean;
  state: ScuttlerState;
  body: CritterBody | null;
}

interface Drop {
  readonly image: Phaser.GameObjects.Image;
  readonly x: number;
  readonly y: number;
  readonly offset: number;
}

interface Ray {
  readonly image: Phaser.GameObjects.Image;
  readonly phase: number;
  readonly alpha: number;
}

const CULL_EVERY = 5;
const CULL_MARGIN = 110;
const DEPTH_FLAT = RENDER_DEPTH.floorDecal + 0.15;
const DEPTH_STAND = RENDER_DEPTH.wallDecor + 0.05;
const DEPTH_FACE = RENDER_DEPTH.wallDecor + 0.02;
const DEPTH_PILLAR = RENDER_DEPTH.overhead + 0.1;
const DEPTH_GLOW = RENDER_DEPTH.overhead + 0.95;
const DEPTH_RAY = RENDER_DEPTH.overhead + 0.92;
/** Promienie trafienia żyjątek (px). */
const CRITTER_RADIUS = { fish: 5, frog: 7, scarab: 5, snake: 8 } as const;

/** Miękki słup światła z góry (ukośny), rysowany raz. */
function ensureRayTexture(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const w = 96;
  const h = 192;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const half = 12 + t * 22;
    const center = 34 + t * 28;
    const fade = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.9;
    const g = ctx.createLinearGradient(center - half, 0, center + half, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${fade.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(center - half, y, half * 2, 1);
  }
  tex.refresh();
}

export class BiomePropsView {
  private readonly culled: Culled[] = [];
  private animated: Animated[] = [];
  private readonly byProp = new Map<PlacedProp, { image: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null }>();
  private readonly fish: Fish[] = [];
  private readonly scuttlers: Scuttler[] = [];
  private readonly drops: Drop[] = [];
  private readonly rays: Ray[] = [];
  private readonly pillarTops: { readonly image: Phaser.GameObjects.Image; readonly tile: TilePoint }[] = [];
  private readonly bubbles: { image: Phaser.GameObjects.Image; baseX: number; fromY: number; born: number }[] = [];
  private tick = 0;
  private readonly atlas: string;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: BiomePropsViewOptions,
  ) {
    this.atlas = options.theme === 'underwater' ? UW_PROPS_ATLAS : VAULT_PROPS_ATLAS;
    if (!scene.textures.exists(this.atlas)) return;
    this.buildProps();
    this.buildClutter();
    this.buildFaces();
    this.buildPillars();
    this.buildCritters();
    this.buildPartitions();
    if (!options.lite) this.buildRays();
  }

  private track<T extends Phaser.GameObjects.Image>(object: T, x: number, y: number): T {
    this.culled.push({ object, x, y });
    return object;
  }

  private glow(x: number, y: number, color: number, radius: number, alpha: number): Phaser.GameObjects.Image {
    const image = this.scene.add.image(x, y, this.options.lightKey).setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(alpha).setDisplaySize(radius * 2, radius * 2).setDepth(DEPTH_GLOW);
    return this.track(image, x, y);
  }

  /** Rzecz dostaje nową klatkę i gaśnie jej poświata (krok 243: pusty piedestał po artefakcie). */
  setPropFrame(prop: PlacedProp, frame: string): void {
    const entry = this.byProp.get(prop);
    if (!entry) return;
    entry.image.setFrame(frame);
    entry.glow?.setVisible(false);
    this.animated = this.animated.filter((item) => item.prop !== prop);
  }

  private buildProps(): void {
    this.options.plan.props.forEach((prop, i) => {
      const { def } = prop;
      const first = def.effect === 'clam' ? `${def.frame}_0` : def.frames ? `${def.frame}_0` : def.frame;
      const image = this.scene.add
        .image(Math.round(prop.x), Math.round(prop.y + 2), this.atlas, first)
        .setOrigin(0.5, 1)
        .setFlipX(prop.flip)
        .setDepth(def.flat ? DEPTH_FLAT : DEPTH_STAND);
      this.track(image, prop.x, prop.y - def.tallPx / 2);
      const glow = def.glow ? this.glow(prop.x, prop.y + def.glow.dy, def.glow.color, def.glow.radius, def.glow.alpha) : null;
      const shine = this.shine(image, prop.y - def.tallPx / 2);
      this.byProp.set(prop, { image, glow });
      if (def.frames || def.effect || def.glow) this.animated.push({ image, prop, phase: i * 1.7, glow, shine, nextBubbleAt: 0, clamState: 0 });
    });
  }

  /** Pod turkusową nakładką rzeczy gasną — lekka addytywna kopia nad nią przywraca im barwy. */
  private shine(source: Phaser.GameObjects.Image, y: number): Phaser.GameObjects.Image | null {
    const alpha = this.options.highlight ?? 0;
    if (alpha <= 0) return null;
    const copy = this.scene.add
      .image(source.x, source.y, this.atlas, source.frame.name)
      .setOrigin(source.originX, source.originY)
      .setFlipX(source.flipX)
      .setAlpha(alpha)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH_GLOW - 0.02);
    return this.track(copy, source.x, y);
  }

  /** Regips w rzucie 3/4: jasny grzbiet, pod poziomą ścianką lico z łączeniami płyt, przy drzwiach drewniane słupki. */
  private buildPartitions(): void {
    const parts = this.options.partitions ?? [];
    if (parts.length === 0) return;
    const { thicknessPx: t, facePx, panelPx, panel, panelRim, cap, face, shade, seam, outline, frame } = DRYWALL;
    const half = t / 2;
    const g = this.scene.add.graphics().setDepth(DEPTH_STAND - 0.01);
    for (const p of parts) {
      if (p.vertical) {
        g.fillStyle(outline, 1).fillRect(p.x - half - 1, p.y - 1, t + 2, p.length + facePx + 2);
        g.fillStyle(cap, 1).fillRect(p.x - half, p.y, t, p.length);
        g.fillStyle(shade, 1).fillRect(p.x + half - 2, p.y, 2, p.length);
        g.fillStyle(face, 1).fillRect(p.x - half, p.y + p.length, t, facePx);
        g.fillStyle(panel, 1).fillRect(p.x - half, p.y + p.length + facePx - panelPx, t, panelPx);
        continue;
      }
      g.fillStyle(0x000000, 0.25).fillRect(p.x, p.y + half + facePx, p.length, 4);
      g.fillStyle(outline, 1).fillRect(p.x - 1, p.y - half - 1, p.length + 2, t + facePx + 2);
      g.fillStyle(cap, 1).fillRect(p.x, p.y - half, p.length, t);
      g.fillStyle(face, 1).fillRect(p.x, p.y + half, p.length, facePx);
      g.fillStyle(panel, 1).fillRect(p.x, p.y + half + facePx - panelPx, p.length, panelPx);
      g.fillStyle(panelRim, 1).fillRect(p.x, p.y + half + facePx - panelPx, p.length, 2);
      g.fillStyle(shade, 1).fillRect(p.x, p.y + half + facePx - 3, p.length, 3);
      for (let x = p.x + 40; x < p.x + p.length - 6; x += 40) g.fillStyle(seam, 1).fillRect(x, p.y + half + 1, 1, facePx - panelPx - 2);
      // Kalendarz klozetowej na najdłuższym kawałku regipsu.
      if (p.length >= 56) {
        const x = p.x + 10;
        g.fillStyle(outline, 1).fillRect(x - 1, p.y + half, 13, 15);
        g.fillStyle(DRYWALL.calendar.paper, 1).fillRect(x, p.y + half + 1, 11, 13);
        g.fillStyle(DRYWALL.calendar.header, 1).fillRect(x, p.y + half + 1, 11, 4);
        g.fillStyle(outline, 1);
        for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) g.fillRect(x + 1 + col * 3, p.y + half + 7 + row * 2, 1, 1);
      }
    }
    // Ościeżnica: słupki po obu stronach przerwy między dwoma poziomymi odcinkami.
    const rows = parts.filter((p) => !p.vertical).sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 1; i < rows.length; i++) {
      const before = rows[i - 1]!;
      const after = rows[i]!;
      if (before.y !== after.y) continue;
      for (const x of [before.x + before.length - 3, after.x]) {
        g.fillStyle(outline, 1).fillRect(x - 1, after.y - half - 5, 5, t + facePx + 6);
        g.fillStyle(frame, 1).fillRect(x, after.y - half - 4, 3, t + facePx + 4);
      }
    }
  }

  private buildClutter(): void {
    for (const item of this.options.plan.clutter) {
      this.track(this.scene.add.image(Math.round(item.x), Math.round(item.y), this.atlas, item.frame).setFlipX(item.flip).setDepth(DEPTH_FLAT), item.x, item.y);
    }
  }

  private buildFaces(): void {
    const { tilePx, plan } = this.options;
    let falls = 0;
    for (const face of plan.faces) {
      if (face.frame === 'sandfall') {
        if (falls++ < BIOME_ATMOSPHERE.sandFalls.count) this.buildSandFall(face);
        continue;
      }
      const x = face.tile.x * tilePx + (face.w * tilePx) / 2;
      const top = face.tile.y * tilePx;
      const y = face.frame === 'roots' ? top + 2 : face.frame === 'pipes' ? top - 8 : face.frame.startsWith('banner') ? top - 3 : top + 4;
      this.track(this.scene.add.image(x, y, this.atlas, face.frame).setOrigin(0.5, 0).setDepth(DEPTH_FACE), x, y + 16);
    }
  }

  /** Strużka piasku ze szczeliny w murze: ziarna lecą w dół na kupkę u podnóża. */
  private buildSandFall(face: PlacedFace): void {
    const { tilePx } = this.options;
    const x = face.tile.x * tilePx + tilePx / 2;
    const top = face.tile.y * tilePx + 8;
    const pileY = (face.tile.y + 1) * tilePx + 8;
    this.track(this.scene.add.image(x, pileY, this.atlas, 'sandpile').setDepth(DEPTH_FLAT), x, pileY);
    this.track(this.scene.add.image(x, top - 2, this.options.particleKey).setTint(0x1a100a).setDisplaySize(10, 4).setDepth(DEPTH_FACE), x, top);
    const grains = this.options.lite ? Math.ceil(BIOME_ATMOSPHERE.sandFalls.grains / 2) : BIOME_ATMOSPHERE.sandFalls.grains;
    for (let i = 0; i < grains; i++) {
      const image = this.scene.add.image(x, top, this.options.particleKey).setScale(0.9).setTint(0xf0d08a).setDepth(DEPTH_STAND);
      this.track(image, x, top + 20);
      this.drops.push({ image, x, y: top, offset: i / grains });
    }
  }

  private buildPillars(): void {
    const { tilePx, pillars, seed } = this.options;
    if (!pillars) return;
    const rng = createRng(seed ^ 0x51ab);
    for (const pillar of pillars) {
      const frame = pillar.kind === 'stub' ? VAULT_STUB : VAULT_PILLARS[rng.int(0, VAULT_PILLARS.length - 1)]!;
      const x = pillar.x * tilePx;
      const y = pillar.y * tilePx;
      if (pillar.kind === 'stub') {
        this.track(this.scene.add.image(x, y, this.atlas, frame).setOrigin(0).setDepth(DEPTH_PILLAR), x + 16, y + 16);
        continue;
      }
      // Dół (na kaflu) zawsze pełny; góra blednie, gdy ktoś stoi za posągiem.
      const base = this.scene.add.image(x, y - tilePx, this.atlas, frame).setOrigin(0).setDepth(DEPTH_PILLAR);
      base.setCrop(0, tilePx, tilePx, tilePx);
      const top = this.scene.add.image(x, y - tilePx, this.atlas, frame).setOrigin(0).setDepth(DEPTH_PILLAR);
      top.setCrop(0, 0, tilePx, tilePx);
      this.track(base, x + 16, y);
      this.track(top, x + 16, y - 16);
      this.pillarTops.push({ image: top, tile: pillar });
    }
  }

  private buildCritters(): void {
    const { floor, tilePx, spawn, seed, theme, lite } = this.options;
    const rng = createRng(seed ^ 0x7c3);
    const half = (n: number): number => (lite ? Math.ceil(n / 2) : n);
    if (theme === 'underwater') {
      const cfg = BIOME_CRITTERS.fish;
      for (const group of planCritterGroups(floor, tilePx, { groups: half(cfg.groups), perGroup: cfg.perGroup }, spawn, rng)) {
        const color = rng.int(0, cfg.colors - 1);
        const groupSeed = rng.next() * Math.PI * 2;
        for (let i = 0; i < group.count; i++) {
          const home = { x: group.x, y: group.y };
          const at = fishTarget(home, i, groupSeed, 0, cfg);
          const image = this.scene.add.image(at.x, at.y, this.atlas, `fish${color}_0`).setDepth(RENDER_DEPTH.enemy - 0.5);
          const fish: Fish = { image, home, index: i, seed: groupSeed, color, state: { x: at.x, y: at.y, vx: 0, vy: 0, heading: 0 }, body: null };
          fish.body = new CritterBody(CRITTER_RADIUS.fish, () => fish.state, () => this.kill(this.fish, fish));
          this.fish.push(fish);
        }
      }
      this.spawnScuttlers(BIOME_CRITTERS.frogs, ['frog_0', 'frog_1'], false, CRITTER_RADIUS.frog, half, rng);
    } else {
      this.spawnScuttlers(BIOME_CRITTERS.scarabs, ['scarab_0', 'scarab_1'], true, CRITTER_RADIUS.scarab, half, rng);
      this.spawnScuttlers(BIOME_CRITTERS.snakes, ['snake_0', 'snake_1', 'snake_2'], true, CRITTER_RADIUS.snake, half, rng);
    }
  }

  /** Żyjątka w kadrze jako cele ataków (krok 235); ukryty w szczelinie wąż jest poza zasięgiem. */
  critterTargets(): CritterBody[] {
    const out: CritterBody[] = [];
    for (const fish of this.fish) if (fish.body && fish.image.visible) out.push(fish.body);
    for (const s of this.scuttlers) if (s.body && s.image.visible && s.state.phase !== ScuttlePhase.Hidden) out.push(s.body);
    return out;
  }

  /** Trafione żyjątko znika: w wodzie w bąbelkach, w krypcie w obłoczku piasku (bez krwi). */
  private kill<T extends { readonly image: Phaser.GameObjects.Image }>(list: T[], item: T): void {
    const index = list.indexOf(item);
    if (index < 0) return;
    list.splice(index, 1);
    const { x, y } = item.image;
    item.image.destroy();
    for (let i = 0; i < 5; i++) {
      const bit = this.scene.add.image(x, y, this.options.particleKey).setScale(0.5 + Math.random() * 0.5).setDepth(DEPTH_GLOW);
      this.scene.tweens.add({
        targets: bit,
        x: x + (Math.random() - 0.5) * 24,
        y: y + (this.options.theme === 'underwater' ? -10 - Math.random() * 22 : (Math.random() - 0.5) * 18),
        alpha: 0,
        duration: 380 + Math.random() * 240,
        onComplete: () => bit.destroy(),
      });
    }
  }

  private spawnScuttlers(
    cfg: { readonly groups: number; readonly perGroup: { readonly min: number; readonly max: number }; readonly scuttle: ScuttlerConfig },
    frames: readonly string[],
    turns: boolean,
    radius: number,
    half: (n: number) => number,
    rng: ReturnType<typeof createRng>,
  ): void {
    const { floor, tilePx, spawn } = this.options;
    for (const group of planCritterGroups(floor, tilePx, { groups: half(cfg.groups), perGroup: cfg.perGroup }, spawn, rng)) {
      const room = floor.rooms.find((r) => r.id === group.roomId);
      if (!room) continue;
      const bounds = { left: room.x * tilePx, top: room.y * tilePx, right: (room.x + room.width) * tilePx, bottom: (room.y + room.height) * tilePx };
      for (let i = 0; i < group.count; i++) {
        const x = Phaser.Math.Clamp(group.x + (rng.next() - 0.5) * 36, bounds.left + 8, bounds.right - 8);
        const y = Phaser.Math.Clamp(group.y + (rng.next() - 0.5) * 28, bounds.top + 8, bounds.bottom - 8);
        const angle = rng.next() * Math.PI * 2;
        const image = this.scene.add.image(x, y, this.atlas, frames[0]).setDepth(RENDER_DEPTH.ambientCritter);
        if (turns) image.setRotation(angle);
        const scuttler: Scuttler = { image, frames, config: cfg.scuttle, bounds, turns, state: initialScuttler(x, y, Math.cos(angle), Math.sin(angle)), body: null };
        scuttler.body = new CritterBody(radius, () => scuttler.state, () => this.kill(this.scuttlers, scuttler));
        this.scuttlers.push(scuttler);
      }
    }
  }

  private buildRays(): void {
    const { theme, plan, floor, tilePx, seed } = this.options;
    const cfg = theme === 'underwater' ? BIOME_ATMOSPHERE.godRays : BIOME_ATMOSPHERE.sunShafts;
    const key = 'biome-ray';
    ensureRayTexture(this.scene, key);
    const rng = createRng(seed ^ 0x2a9);
    // Najpierw nad znaleziskami (światło prowadzi wzrok), potem w losowych salach.
    const spots: Vector2[] = plan.props.filter((p) => p.def.w >= 2 && p.def.tallPx >= 40).map((p) => ({ x: p.x, y: p.y }));
    for (let k = 0; spots.length < cfg.count && k < floor.rooms.length; k++) {
      const room = floor.rooms[rng.int(0, floor.rooms.length - 1)]!;
      spots.push({ x: (room.x + 1 + rng.next() * Math.max(1, room.width - 2)) * tilePx, y: (room.y + 1 + rng.next() * Math.max(1, room.height - 2)) * tilePx });
    }
    for (const spot of spots.slice(0, cfg.count)) {
      const image = this.scene.add.image(spot.x, spot.y + 16, key).setOrigin(0.64, 1).setTint(cfg.color).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH_RAY).setAlpha(cfg.alpha);
      this.track(image, spot.x, spot.y - 80);
      this.rays.push({ image, phase: rng.next() * Math.PI * 2, alpha: cfg.alpha });
    }
  }

  update(time: number, dtMs: number, heroes: readonly PropHero[]): void {
    if (!this.scene.textures.exists(this.atlas)) return;
    const view = this.scene.cameras.main.worldView;
    const inView = (x: number, y: number, m = CULL_MARGIN): boolean => x > view.x - m && x < view.right + m && y > view.y - m && y < view.bottom + m;
    if (this.tick++ % CULL_EVERY === 0) {
      for (const item of this.culled) item.object.setVisible(inView(item.x, item.y));
    }
    const alive = heroes.filter((h) => h.active);
    this.updateProps(time, alive, inView);
    this.updateFish(time, dtMs, alive, inView);
    this.updateScuttlers(time, dtMs, alive, inView);
    this.updateBubbles(time);
    this.updateDrops(time);
    for (const ray of this.rays) {
      if (!ray.image.visible) continue;
      const pulse = this.options.theme === 'underwater' ? BIOME_ATMOSPHERE.godRays.pulse : BIOME_ATMOSPHERE.sunShafts.pulse;
      ray.image.setAlpha(ray.alpha + Math.sin(time / 1100 + ray.phase) * pulse);
    }
    for (const top of this.pillarTops) {
      const left = top.tile.x * this.options.tilePx;
      const y = top.tile.y * this.options.tilePx;
      const behind = alive.some((h) => h.x > left - 10 && h.x < left + this.options.tilePx + 10 && h.y > y - 46 && h.y < y + 2);
      top.image.setAlpha(behind ? PILLAR_FADE_ALPHA : 1);
    }
  }

  private updateProps(time: number, heroes: readonly PropHero[], inView: (x: number, y: number) => boolean): void {
    for (const item of this.animated) {
      const { prop, image, glow } = item;
      if (!inView(prop.x, prop.y)) continue;
      const { def } = prop;
      if (def.frames) image.setFrame(`${def.frame}_${Math.floor((time / 1000) * (def.fps ?? 4) + item.phase) % def.frames}`);
      if (glow && def.glow) {
        const flicker = def.frame === 'brazier' ? Math.sin(time / 90 + item.phase) * 0.06 + Math.sin(time / 37 + item.phase * 3) * 0.04 : Math.sin(time / 620 + item.phase) * 0.05;
        glow.setAlpha(Math.max(0, def.glow.alpha + flicker));
      }
      if (def.effect === 'clam') {
        const near = heroes.reduce((d, h) => Math.min(d, Math.hypot(h.x - prop.x, h.y - prop.y)), Infinity);
        const state = near < 62 ? 2 : near < 96 ? 1 : 0;
        if (state !== item.clamState) {
          item.clamState = state;
          image.setFrame(`${def.frame}_${state}`);
        }
        glow?.setAlpha(state === 0 ? 0 : (def.glow?.alpha ?? 0.4) * (state / 2));
      } else if (def.effect === 'bob') {
        image.y = prop.y - 4 + Math.sin(time / 520 + item.phase) * 3;
        image.setAngle(Math.sin(time / 760 + item.phase) * 8);
      } else if (def.effect === 'bubbles' && time >= item.nextBubbleAt) {
        item.nextBubbleAt = time + 260 + Math.random() * 500;
        const fromY = prop.y - def.tallPx + 8;
        const bubble = this.scene.add.image(prop.x + (Math.random() - 0.5) * 14, fromY, this.options.particleKey).setScale(0.45 + Math.random() * 0.4).setDepth(DEPTH_GLOW);
        this.bubbles.push({ image: bubble, baseX: bubble.x, fromY, born: time });
      }
      item.shine?.setFrame(image.frame.name).setPosition(image.x, image.y).setAngle(image.angle);
    }
  }

  private updateBubbles(time: number): void {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]!;
      const age = time - b.born;
      if (age > 1600) {
        b.image.destroy();
        this.bubbles.splice(i, 1);
        continue;
      }
      b.image.setPosition(b.baseX + Math.sin(age / 180) * 3, b.fromY - age * 0.032);
      b.image.setAlpha(0.8 * (1 - age / 1600));
    }
  }

  private updateFish(time: number, dtMs: number, heroes: readonly PropHero[], inView: (x: number, y: number, m?: number) => boolean): void {
    const cfg = BIOME_CRITTERS.fish;
    const { floor, tilePx } = this.options;
    const solid = (x: number, y: number): boolean => {
      const tx = Math.floor(x / tilePx);
      const ty = Math.floor(y / tilePx);
      return tx < 0 || ty < 0 || tx >= floor.width || ty >= floor.height || floor.tiles[ty * floor.width + tx] === TileType.Wall;
    };
    for (const fish of this.fish) {
      const visible = inView(fish.state.x, fish.state.y, 60);
      fish.image.setVisible(visible);
      if (!visible && !inView(fish.home.x, fish.home.y, 100)) continue;
      const threats = heroes.filter((h) => Math.abs(h.x - fish.state.x) < cfg.fleeRadius && Math.abs(h.y - fish.state.y) < cfg.fleeRadius);
      fish.state = stepFish(fish.state, fishTarget(fish.home, fish.index, fish.seed, time, cfg), threats, dtMs, cfg, solid);
      const speed = Math.hypot(fish.state.vx, fish.state.vy);
      fish.image
        .setPosition(Math.round(fish.state.x), Math.round(fish.state.y))
        .setRotation(fish.state.heading)
        .setFrame(`fish${fish.color}_${Math.floor(time / (speed > 30 ? 80 : 220) + fish.index) % 2}`);
      // Rysunek patrzy w prawo: płynąc w lewo odbijamy go w pionie, żeby nie płynął do góry brzuchem.
      fish.image.setFlipY(Math.abs(fish.state.heading) > Math.PI / 2);
    }
  }

  private updateScuttlers(time: number, dtMs: number, heroes: readonly PropHero[], inView: (x: number, y: number) => boolean): void {
    for (const s of this.scuttlers) {
      if (s.state.phase === ScuttlePhase.Hidden || !inView(s.state.x, s.state.y)) {
        s.image.setVisible(false);
        continue;
      }
      let threat: { x: number; y: number; distance: number; dashing: boolean } | null = null;
      for (const h of heroes) {
        const distance = Math.hypot(h.x - s.state.x, h.y - s.state.y);
        if (!threat || distance < threat.distance) threat = { x: h.x, y: h.y, distance, dashing: h.dashing };
      }
      const jitter = (Math.random() - 0.5) * 2 * s.config.spread;
      s.state = stepScuttler(s.state, time, Math.min(50, dtMs), threat, s.bounds, s.config, jitter).state;
      if (s.state.phase === ScuttlePhase.Hidden) {
        s.image.setVisible(false);
        continue;
      }
      const running = s.state.phase === ScuttlePhase.Run;
      s.image
        .setVisible(true)
        .setPosition(Math.round(s.state.x), Math.round(s.state.y))
        .setFrame(s.frames[running ? Math.floor(time / 90) % s.frames.length : 0]!);
      if (s.turns) s.image.setRotation(Math.atan2(s.state.dirY, s.state.dirX));
    }
  }

  private updateDrops(time: number): void {
    const cfg = BIOME_ATMOSPHERE.sandFalls;
    for (const drop of this.drops) {
      if (!drop.image.visible) continue;
      const t = ((time / 1000) * (cfg.speedPx / cfg.dropPx) + drop.offset) % 1;
      drop.image.setPosition(drop.x + Math.sin(drop.offset * 40 + time / 90) * 1.5 * t, drop.y + t * t * cfg.dropPx);
      drop.image.setAlpha(t > 0.85 ? (1 - t) / 0.15 : 1);
    }
  }
}
