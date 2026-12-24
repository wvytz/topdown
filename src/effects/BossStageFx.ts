import Phaser from 'phaser';
import type { Vector2 } from '@/core/types';
import type { BossFxTheme } from '@/config/bossFxConfig';
import { BOSS_FX_SHAPE } from '@/config/bossFxConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { screenFx } from '@/effects/ScreenFx';

const PIXEL_TEXTURE = 'tex-bossfx-px';
const BUBBLE_TEXTURE = 'tex-bossfx-bubble';
const HALO_TEXTURE = 'tex-bossfx-halo';
const HALO_W = 96;
const HALO_H = 48;
const HALO_BANDS = 5;
/** Poświata leży pod postaciami, nad plamami i łupami. */
const HALO_DEPTH = RENDER_DEPTH.boss - 0.5;

/** Minimalny widok bossa, którego potrzebuje oprawa (bez zależności od klasy `Boss`). */
export interface BossFxTarget {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly visible: boolean;
  readonly alpha: number;
  readonly isEnraged: boolean;
}

function ensureTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(PIXEL_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 2, 2);
    g.generateTexture(PIXEL_TEXTURE, 2, 2);
    g.destroy();
  }
  if (!scene.textures.exists(BUBBLE_TEXTURE)) {
    // Bąbel 5×5: pusta ramka z jasnym refleksem w rogu — czytelny na jasnej posadzce i w mroku.
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 0.9).fillRect(1, 0, 3, 1).fillRect(1, 4, 3, 1).fillRect(0, 1, 1, 3).fillRect(4, 1, 1, 3);
    g.fillStyle(0xffffff, 1).fillRect(1, 1, 1, 1);
    g.generateTexture(BUBBLE_TEXTURE, 5, 5);
    g.destroy();
  }
  if (!scene.textures.exists(HALO_TEXTURE)) {
    // Poświata z pikseli: kilka zagnieżdżonych elips o stałej alfie daje twarde pasma jak reszta oprawy (bez gładkiego gradientu).
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    for (let band = 0; band < HALO_BANDS; band++) {
      const k = 1 - band / HALO_BANDS;
      g.fillStyle(0xffffff, 0.2).fillEllipse(HALO_W / 2, HALO_H / 2, HALO_W * k, HALO_H * k);
    }
    g.generateTexture(HALO_TEXTURE, HALO_W, HALO_H);
    g.destroy();
  }
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

/**
 * Kwadraty lecące promieniście (pierścień) albo losowo (odłamki), z opadaniem i zanikaniem. Czysto wizualne,
 * więc `Math.random` jest dozwolony; pozycje zaokrąglane do pikseli. Obiekty znikają same.
 */
function flyPieces(
  scene: Phaser.Scene,
  at: Vector2,
  options: { readonly count: number; readonly colors: readonly number[]; readonly speed: (i: number) => number; readonly angle: (i: number) => number; readonly gravity: number; readonly ms: () => number; readonly size: number; readonly depth: number; readonly squashY: number },
): void {
  const count = Math.max(1, Math.round(screenFx.particles(options.count)));
  for (let i = 0; i < count; i++) {
    const angle = options.angle(i * (options.count / count));
    const speed = options.speed(i);
    const ms = options.ms();
    const rect = scene.add.rectangle(Math.round(at.x), Math.round(at.y), options.size, options.size, pick(options.colors), 1).setDepth(options.depth);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed * options.squashY;
    const state = { t: 0 };
    scene.tweens.add({
      targets: state,
      t: 1,
      duration: ms,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        const sec = (state.t * ms) / 1000;
        rect.setPosition(Math.round(at.x + vx * sec), Math.round(at.y + vy * sec + 0.5 * options.gravity * sec * sec));
        rect.setAlpha(state.t < 0.6 ? 1 : 1 - (state.t - 0.6) / 0.4);
      },
      onComplete: () => rect.destroy(),
    });
  }
}

/**
 * Oprawa jednego bossa (krok 214): aura z cząstek, poświata na posadzce, wejście i śmierć.
 * Tworzona razem z bossem, niszczona na końcu walki (śmierć albo odjazd windą).
 */
export class BossStageFx {
  private readonly calm: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly rage: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly halo: Phaser.GameObjects.Image;
  private entered = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly theme: BossFxTheme,
    radius: number,
  ) {
    ensureTextures(scene);
    const depth = theme.glows ? RENDER_DEPTH.ambientGlow : RENDER_DEPTH.boss + 0.1;
    this.calm = this.makeEmitter(theme.colors, theme.ratePerSec, radius, depth);
    this.rage = this.makeEmitter(theme.rageColors, theme.rageRatePerSec, radius, depth);
    this.rage.stop();
    this.halo = scene.add
      .image(0, 0, HALO_TEXTURE)
      .setDepth(HALO_DEPTH)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(theme.halo.color)
      .setAlpha(0)
      .setScale((radius * theme.halo.widthRadii) / HALO_W);
  }

  private makeEmitter(colors: readonly number[], rate: number, radius: number, depth: number): Phaser.GameObjects.Particles.ParticleEmitter {
    const t = this.theme;
    const zone = new Phaser.Geom.Ellipse(0, 0, radius * 2.3, radius * 2);
    return this.scene.add
      .particles(0, 0, t.shape === 'bubble' ? BUBBLE_TEXTURE : PIXEL_TEXTURE, {
        emitZone: { type: 'random', source: zone, quantity: 1 },
        lifespan: { min: t.lifeMs.min, max: t.lifeMs.max },
        speedX: { min: -t.scatter, max: t.scatter },
        speedY: { min: t.riseSpeed - t.scatter * 0.5, max: t.riseSpeed + t.scatter * 0.5 },
        gravityY: t.gravityY,
        scale: t.shape === 'bubble' ? { start: 1, end: 0.6 } : { start: t.size / 2, end: Math.max(1, t.size - 1) / 2 },
        alpha: { start: 0.95, end: 0 },
        tint: [...colors],
        frequency: 1000 / (rate * screenFx.profile.ambientParticles),
        maxAliveParticles: screenFx.particles(60),
      })
      .setDepth(depth);
  }

  /** Co klatkę: aura idzie za bossem, a poświata pulsuje (szybciej i czerwieniej we wściekłości). */
  update(boss: BossFxTarget, now: number): void {
    const t = this.theme;
    const shown = boss.visible && boss.alpha > 0.6;
    const enraged = boss.isEnraged;
    this.calm.setPosition(boss.x, boss.y);
    this.rage.setPosition(boss.x, boss.y);
    if (shown && !this.calm.emitting) this.calm.start();
    if (!shown && this.calm.emitting) this.calm.stop();
    if (shown && enraged && !this.rage.emitting) this.rage.start();
    if (!shown && this.rage.emitting) this.rage.stop();
    const pulse = 0.5 + 0.5 * Math.sin((now / (enraged ? t.halo.pulseMs * 0.45 : t.halo.pulseMs)) * Math.PI * 2);
    this.halo
      .setPosition(Math.round(boss.x), Math.round(boss.y + boss.radius * BOSS_FX_SHAPE.haloFeetRadii))
      .setTint(enraged ? t.halo.rageColor : t.halo.color)
      .setAlpha(shown ? t.halo.alpha * (0.65 + 0.35 * pulse) * (enraged ? 1.25 : 1) : 0);
  }

  /** Wejście na arenę (pierwsze przebudzenie): pierścień pyłu rozchodzi się po posadzce. Tylko raz. */
  enter(boss: Vector2, radius: number): void {
    if (this.entered) return;
    this.entered = true;
    const at: Vector2 = { x: boss.x, y: boss.y };
    const e = this.theme.entrance;
    flyPieces(this.scene, at, {
      count: e.pieces,
      colors: e.colors,
      speed: () => (radius * BOSS_FX_SHAPE.entranceRadii * 1000) / BOSS_FX_SHAPE.entranceMs,
      angle: (i) => (i / e.pieces) * Math.PI * 2,
      gravity: 0,
      ms: () => BOSS_FX_SHAPE.entranceMs,
      size: 2,
      depth: RENDER_DEPTH.groundFlash + 0.2,
      squashY: 0.55,
    });
    screenFx.shake(this.scene.cameras.main, e.shakeMs, e.shakeIntensity, { ifIdle: true });
  }

  /** Śmierć bossa: dwa pierścienie, deszcz odłamków i krótki błysk ekranu (obok istniejącego rozbłysku i hitstopu). */
  death(boss: Vector2, radius: number): void {
    // Kopia pozycji: sprite bossa jest niszczony zaraz po wywołaniu.
    const at: Vector2 = { x: boss.x, y: boss.y };
    const d = this.theme.death;
    BOSS_FX_SHAPE.deathRingRadii.forEach((radii, ring) => {
      const ms = BOSS_FX_SHAPE.deathRingMs[ring] ?? 500;
      const start = () =>
        flyPieces(this.scene, at, {
          count: 26 + ring * 4,
          colors: d.colors,
          speed: () => (radius * radii * 1000) / ms,
          angle: (i) => (i / (26 + ring * 4)) * Math.PI * 2 + ring * 0.12,
          gravity: 0,
          ms: () => ms,
          size: 2,
          depth: RENDER_DEPTH.combatFx,
          squashY: 0.6,
        });
      if (ring === 0) start();
      else this.scene.time.delayedCall(BOSS_FX_SHAPE.deathRingDelayMs, start);
    });
    flyPieces(this.scene, at, {
      count: d.pieces,
      colors: d.colors,
      speed: () => Phaser.Math.Between(BOSS_FX_SHAPE.deathPieceSpeed.min, BOSS_FX_SHAPE.deathPieceSpeed.max),
      angle: () => Math.random() * Math.PI * 2,
      gravity: d.gravity,
      ms: () => Phaser.Math.Between(BOSS_FX_SHAPE.deathPieceMs.min, BOSS_FX_SHAPE.deathPieceMs.max),
      size: 2,
      depth: RENDER_DEPTH.combatFx,
      squashY: 1,
    });
    // Błysk w miejscu bossa (zamiast zalania całego ekranu): jasna tarcza ADD gaśnie w ułamku sekundy.
    if (screenFx.profile.screenFlash) {
      const disc = this.scene.add.circle(Math.round(at.x), Math.round(at.y), radius * 1.3, d.flash, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(RENDER_DEPTH.combatFx);
      this.scene.tweens.add({ targets: disc, scale: 1.5, alpha: 0, duration: BOSS_FX_SHAPE.deathFlashMs * 1.5, ease: 'Quad.easeOut', onComplete: () => disc.destroy() });
    }
  }

  destroy(): void {
    this.calm.destroy();
    this.rage.destroy();
    this.halo.destroy();
  }
}
