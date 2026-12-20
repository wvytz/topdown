import { SoundCue, sound } from '@/audio/SoundBoard';
import Phaser from 'phaser';
import type { UltimateConfig } from '@/core/heroTypes';
import type { Vector2 } from '@/core/types';
import type { Player } from '@/entities/Player';
import type { CombatEffects } from '@/effects/CombatEffects';
import type { PlayerShotManager, ShotLook } from '@/combat/PlayerShotManager';
import type { OrbSplash } from '@/systems/Sorcery';
import type { AimTarget } from '@/systems/touchAim';
import { dueSupernovaWaves, nearestInRange, supernovaTimeline, windupProgress } from '@/systems/Ultimate';
import { SORCERY_COLORS } from '@/config/heroColorConfig';
import { facingDirection } from '@/systems/Facing';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { ARCHER_ARROW_VISUAL, HERO_SPRITES_V2, SPRITE_SHEETS, ULTIMATE_VISUAL, animationKey } from '@/config/spriteConfig';
import { diag } from '@/diagnostics/DiagnosticsHub';
import { screenFx } from '@/effects/ScreenFx';

type Totem = Extract<UltimateConfig, { kind: 'totem' }>;
type Supernova = Extract<UltimateConfig, { kind: 'supernova' }>;

/** Trwająca Supernowa (krok 201): rozbieg, fale, Przeciążenie. */
interface ActiveNova {
  readonly config: Supernova;
  readonly startedAt: number;
  /** Ile fal już wybuchło. */
  fired: number;
}

export interface UltimateManagerDeps {
  readonly scene: Phaser.Scene;
  readonly player: Player;
  readonly effects: CombatEffects;
  readonly playerShots: PlayerShotManager;
  /** Wybuch Supernowej: rani wrogów i bossa jak fala uderzeniowa. */
  readonly blast: (strike: OrbSplash) => void;
  /** Cele totemu: żywi, widoczni wrogowie i boss z pomocnikami. */
  readonly targets: () => Iterable<AimTarget>;
  /** Szał zaczął się albo skończył — scena przelicza loadout gracza. */
  readonly onRageChanged: () => void;
  /** Supernowa zdmuchuje pociski wrogów w kole (krok 201); zwraca liczbę usuniętych. */
  readonly clearShots: (center: Vector2, radius: number) => number;
  readonly floorNumber: number;
}

/** Stojący totem łucznika. */
interface ActiveTotem {
  readonly config: Totem;
  readonly at: Vector2;
  readonly until: number;
  nextShotAt: number;
  readonly gfx: Phaser.GameObjects.Graphics;
  /** Krok U5c: rzeźbiony słup z generatora (brak = dawny rysunek z figur). */
  readonly sprite: Phaser.GameObjects.Sprite | null;
}

/**
 * Ultimate (R, krok 98): skutki w świecie — szał barbarzyńcy (czas i loadout), Supernowa Czarodziejki
 * (wybuch i poświata tarczy), totem łucznika (wabik, który strzela). Pasek mocy i nietykalność trzyma `Player`.
 */
export class UltimateManager {
  private rageUntil: number | null = null;
  private shieldUntil = -Infinity;
  private nova: ActiveNova | null = null;
  /** Koniec Przeciążenia promienia (krok 201): do tego czasu wokół bohaterki kręcą się łuki. */
  private overchargeUntil = -Infinity;
  private totem: ActiveTotem | null = null;
  private readonly aura: Phaser.GameObjects.Graphics;

  constructor(private readonly deps: UltimateManagerDeps) {
    this.aura = deps.scene.add.graphics().setDepth(RENDER_DEPTH.groundFlash);
  }

  /** Szał trwa — scena mnoży loadout gracza (`applyRage`). */
  isRaging(now: number): boolean {
    return this.rageUntil !== null && now < this.rageUntil;
  }

  /** Punkt, w który celują wrogowie i bossowie: stojący totem; null — gracz. */
  get aggroTarget(): Vector2 | null {
    return this.totem?.at ?? null;
  }

  use(ultimate: UltimateConfig, now: number): void {
    const { player, effects, scene } = this.deps;
    diag.note('ultimate', { floor: this.deps.floorNumber, kind: ultimate.kind });
    effects.floatingText(player.x, player.y - player.radius - 10, `${ultimate.name}!`, ULTIMATE_VISUAL.text[ultimate.kind]);
    screenFx.shake(scene.cameras.main, ULTIMATE_VISUAL.shakeMs, ULTIMATE_VISUAL.shakeIntensity);
    sound.play(SoundCue.Ultimate, player);
    switch (ultimate.kind) {
      case 'rage':
        this.rageUntil = now + ultimate.durationMs;
        this.deps.onRageChanged();
        return;
      case 'supernova': {
        // Krok 201: wybuch nie jest już natychmiastowy — rozbieg, fale i Przeciążenie liczy `update`.
        this.nova = { config: ultimate, startedAt: now, fired: 0 };
        this.shieldUntil = now + ultimate.windupMs + ultimate.shieldMs;
        return;
      }
      case 'totem': {
        this.removeTotem();
        const at = { x: Math.round(player.x), y: Math.round(player.y) };
        this.totem = {
          config: ultimate,
          at,
          until: now + ultimate.durationMs,
          nextShotAt: now,
          gfx: scene.add.graphics().setDepth(RENDER_DEPTH.groundFlash),
          sprite: HERO_SPRITES_V2 ? this.spawnTotemSprite(at) : null,
        };
        return;
      }
    }
  }

  update(now: number): void {
    if (this.rageUntil !== null && now >= this.rageUntil) {
      this.rageUntil = null;
      this.deps.onRageChanged();
    }
    if (this.deps.player.isDead) {
      this.removeTotem();
      this.shieldUntil = -Infinity;
      this.nova = null;
      this.overchargeUntil = -Infinity;
    }
    this.updateNova(now);
    this.drawAura(now);
    this.updateTotem(now);
  }

  /** Krok 201: fale Supernowej w swoich chwilach; pierwsza fala zapala Przeciążenie promienia i błyska ekranem. */
  private updateNova(now: number): void {
    const nova = this.nova;
    if (!nova) return;
    const { config } = nova;
    const elapsed = now - nova.startedAt;
    const { player, effects, scene } = this.deps;
    for (const index of dueSupernovaWaves(config, elapsed, nova.fired)) {
      const wave = config.waves[index];
      if (!wave) continue;
      const center = { x: player.x, y: player.y };
      if (nova.fired === 0) {
        const v = ULTIMATE_VISUAL.supernova;
        this.flashScreen();
        screenFx.shake(scene.cameras.main, v.shakeMs, v.shakeIntensity);
        this.overchargeUntil = now + config.overchargeMs;
        player.overchargeBeam(this.overchargeUntil, config.overchargeFloor);
      }
      this.deps.blast({ center, radius: wave.radius, damage: wave.damage, knockback: config.knockback, now, source: center, exclude: null });
      const cleared = config.clearsShots ? this.deps.clearShots(center, wave.radius) : 0;
      effects.supernovaWave(center.x, center.y, wave.radius);
      sound.play(SoundCue.Nova, center);
      diag.note('supernova-wave', { floor: this.deps.floorNumber, wave: index, cleared });
      nova.fired++;
    }
    if (now - nova.startedAt >= supernovaTimeline(config).end) this.nova = null;
  }

  /**
   * Krótki, półprzezroczysty błysk fioletu na cały widok (nie pełna biel — nie zasłania walki); przy „mniej błysków” pomijany.
   * Prostokąt w świecie: kamera ma zoom, więc liczymy go z `worldView`.
   */
  private flashScreen(): void {
    if (!screenFx.profile.screenFlash) return;
    const { scene } = this.deps;
    const v = ULTIMATE_VISUAL.supernova;
    const view = scene.cameras.main.worldView;
    const flash = scene.add
      .rectangle(view.centerX, view.centerY, view.width * 1.3, view.height * 1.3, v.flashColor, v.flashAlpha)
      .setDepth(RENDER_DEPTH.combatFx);
    scene.tweens.add({ targets: flash, alpha: 0, duration: v.flashMs, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
  }

  /** Rozbieg Supernowej: pierścień zapada się do jądra, które rośnie i jaśnieje; po nim łuki Przeciążenia. */
  private drawNovaAura(now: number): void {
    const { player } = this.deps;
    const v = ULTIMATE_VISUAL.supernova;
    const nova = this.nova;
    if (nova && nova.fired === 0) {
      const t = windupProgress(nova.config, now - nova.startedAt);
      const ring = v.windupRingRadius * (1 - t) + player.radius;
      this.aura.lineStyle(2, SORCERY_COLORS.light, 0.35 + 0.6 * t).strokeCircle(player.x, player.y, ring);
      this.aura.lineStyle(1, SORCERY_COLORS.base, 0.3 + 0.4 * t).strokeCircle(player.x, player.y, ring * 0.6 + player.radius * 0.4);
      this.aura.fillStyle(SORCERY_COLORS.core, 0.25 + 0.6 * t).fillCircle(player.x, player.y, v.windupCoreRadius * (0.3 + 0.7 * t));
      this.aura.fillStyle(SORCERY_COLORS.light, 0.18 * t).fillCircle(player.x, player.y, v.windupCoreRadius * 2.2 * t);
      return;
    }
    if (now < this.overchargeUntil) {
      // Przeciążenie: obracające się łuki; mrugają w ostatniej sekundzie, żeby było widać koniec.
      const left = this.overchargeUntil - now;
      const blink = left > 800 || Math.floor(now / 90) % 2 === 0;
      if (!blink) return;
      const spin = ((now % v.auraSpinMs) / v.auraSpinMs) * Math.PI * 2;
      const radius = player.radius + v.auraRadius - 8;
      const arc = (Math.PI * 2) / v.auraArcs;
      this.aura.lineStyle(3, SORCERY_COLORS.core, 0.9);
      for (let i = 0; i < v.auraArcs; i++) {
        const from = spin + i * arc;
        this.aura.beginPath();
        this.aura.arc(player.x, player.y, radius, from, from + arc * 0.55);
        this.aura.strokePath();
      }
      this.aura.lineStyle(1, SORCERY_COLORS.light, 0.55).strokeCircle(player.x, player.y, radius + 3);
    }
  }

  /** Poświata wokół bohatera: czerwona w szale, błękitna tarcza po Supernowej. */
  private drawAura(now: number): void {
    const { player } = this.deps;
    this.aura.clear();
    const pulse = 0.5 + 0.5 * Math.sin(now / 90);
    if (this.isRaging(now)) {
      this.aura.lineStyle(2, ULTIMATE_VISUAL.rage, 0.5 + 0.4 * pulse).strokeCircle(player.x, player.y, player.radius + 6 + pulse * 2);
    }
    if (now < this.shieldUntil) {
      this.aura.fillStyle(ULTIMATE_VISUAL.shield, 0.12).fillCircle(player.x, player.y, player.radius + 8);
      this.aura.lineStyle(2, ULTIMATE_VISUAL.shield, 0.6 + 0.3 * pulse).strokeCircle(player.x, player.y, player.radius + 8);
    }
    this.drawNovaAura(now);
  }

  private updateTotem(now: number): void {
    const totem = this.totem;
    if (!totem) return;
    if (now >= totem.until) {
      this.removeTotem();
      return;
    }
    this.drawTotem(totem, now);
    if (now < totem.nextShotAt) return;
    const target = nearestInRange(totem.at, [...this.deps.targets()], totem.config.range);
    if (!target) return;
    totem.nextShotAt = now + totem.config.shotIntervalMs;
    this.fireFromTotem(totem, target);
  }

  private fireFromTotem(totem: ActiveTotem, target: Vector2): void {
    const { config, at } = totem;
    const origin = { x: at.x, y: at.y - ULTIMATE_VISUAL.totem.height };
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const length = Math.hypot(dx, dy) || 1;
    const direction = { x: dx / length, y: dy / length };
    const sheet = ARCHER_ARROW_VISUAL.sheet;
    // Strzały totemu: magia (trafiają upiory), bez statusów i leczenia z przedmiotów.
    const look: ShotLook = {
      texture: SPRITE_SHEETS[sheet].key,
      animation: animationKey(sheet, ARCHER_ARROW_VISUAL.animation, facingDirection(direction) ?? 0),
      status: {},
      vampiric: false,
      magic: true,
    };
    this.deps.playerShots.fire(
      origin,
      direction,
      { damage: config.damage, knockback: config.knockback, projectileSpeed: config.speed, projectileLifetimeMs: config.lifetimeMs, projectileRadius: 4 },
      this.deps.player.effects,
      look,
      this.deps.player,
    );
  }

  /** Krok U5c: totem wyrasta z ziemi i stoi z pulsującymi oczami; głębokość jak postacie (sortowanie po y). */
  private spawnTotemSprite(at: Vector2): Phaser.GameObjects.Sprite {
    const v = ULTIMATE_VISUAL.totem;
    const sprite = this.deps.scene.add.sprite(at.x, at.y + 3, SPRITE_SHEETS[v.sheet].key).setOrigin(0.5, v.originY);
    sprite.setDepth(RENDER_DEPTH.enemy).play(animationKey(v.sheet, v.rise));
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.play(animationKey(v.sheet, v.idle)));
    return sprite;
  }

  /** Totem: pierścień wabika, cień i pasek czasu; sam słup to sprite (albo dawne figury przy wyłączniku U5). */
  private drawTotem(totem: ActiveTotem, now: number): void {
    const { gfx, at, until, config } = totem;
    const v = ULTIMATE_VISUAL.totem;
    const left = Math.max(0, (until - now) / config.durationMs);
    const pulse = 0.5 + 0.5 * Math.sin(now / 120);
    gfx.clear();
    gfx.lineStyle(1, v.glow, 0.25 + 0.25 * pulse).strokeCircle(at.x, at.y, 14 + pulse * 6);
    gfx.fillStyle(0x000000, 0.35).fillEllipse(at.x, at.y + 2, 16, 6);
    if (totem.sprite) {
      gfx.fillStyle(0x000000, 0.6).fillRect(at.x - 9, at.y + 6, 18, 2);
      gfx.fillStyle(v.glow, 1).fillRect(at.x - 9, at.y + 6, 18 * left, 2);
      return;
    }
    gfx.fillStyle(v.wood, 1).fillRect(at.x - 4, at.y - v.height, 8, v.height);
    gfx.fillStyle(v.woodDark, 1).fillRect(at.x - 4, at.y - v.height + 6, 8, 2).fillRect(at.x - 4, at.y - v.height + 13, 8, 2);
    gfx.fillStyle(v.glow, 0.6 + 0.4 * pulse).fillCircle(at.x, at.y - v.height, 3);
    // Ile zostało: cienki pasek pod totemem.
    gfx.fillStyle(0x000000, 0.6).fillRect(at.x - 9, at.y + 6, 18, 2);
    gfx.fillStyle(v.glow, 1).fillRect(at.x - 9, at.y + 6, 18 * left, 2);
  }

  private removeTotem(): void {
    this.totem?.gfx.destroy();
    this.totem?.sprite?.destroy();
    this.totem = null;
  }

  destroy(): void {
    this.removeTotem();
    this.aura.destroy();
  }
}
