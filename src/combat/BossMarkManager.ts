import Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import type { BossEncounter } from '@/combat/BossEncounter';
import { BOSS_MARK_VISUAL, COOP_CONFIG } from '@/config/coopConfig';
import { TILE_SIZE } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { DamageResult, Hit } from '@/core/combatTypes';
import type { Vector2 } from '@/core/types';
import type { CombatEffects } from '@/effects/CombatEffects';
import { drawBurstRing } from '@/effects/EvolutionEffects';
import { BossMarks, markSpots } from '@/systems/BossMarks';
import type { DashSweep } from '@/systems/DashStrike';
import { resolveDashSweep } from '@/systems/DashStrike';
import type { MeleeSwing, MeleeTarget } from '@/systems/MeleeResolver';
import { resolveMeleeSwing } from '@/systems/MeleeResolver';
import type { PlayerShot } from '@/systems/ShotResolver';
import { resolvePlayerShot } from '@/systems/ShotResolver';
import type { BeamStrike, OrbSplash } from '@/systems/Sorcery';
import { resolveBeam, resolveSplash } from '@/systems/Sorcery';
import { uiText } from '@/ui/UiText';

export interface BossMarkManagerDeps {
  readonly scene: Phaser.Scene;
  readonly encounter: BossEncounter;
  readonly effects: CombatEffects;
  /** Środek areny bossa (px). */
  readonly center: Vector2;
  /** Czy w tym miejscu jest wolna podłoga (nie mur ani gruz). */
  readonly isFree: (at: Vector2) => boolean;
  /** Któryś bohater leży — drugi rozbija znaki sam. */
  readonly partnerDown: () => boolean;
}

/** Znak na arenie jako cel ciosów bohaterów. */
export interface MarkTarget extends MeleeTarget {
  readonly seat: number;
}

/**
 * Bossowie na dwoje (krok 249, co-op): przy progach HP boss się osłania i stają dwa znaki w barwach graczy.
 * Zasady w `systems/BossMarks`; tu cele ciosów, rysunek i dźwięk.
 */
export class BossMarkManager {
  private readonly marks = new BossMarks(COOP_CONFIG.bossMarks);
  private targets: MarkTarget[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;
  private now = 0;
  private lastWrongAt = -Infinity;

  constructor(private readonly deps: BossMarkManagerDeps) {
    this.gfx = deps.scene.add.graphics().setDepth(RENDER_DEPTH.telegraph + 0.1);
  }

  /** Stojące (nierozbite) znaki — do celowania i bota. */
  get aimTargets(): MarkTarget[] {
    return this.targets.filter((_, i) => this.marks.state[i]?.brokenAt === null);
  }

  /** Czy bot (miejsce `seat`) ma teraz bić swój znak: czeka z dobiciem, aż partner nadgoni. */
  botShouldHit(seat: number): boolean {
    if (this.deps.partnerDown()) return true;
    const own = this.marks.state.find((m) => m.seat === seat);
    const other = this.marks.state.find((m) => m.seat !== seat);
    if (!own || !other || own.brokenAt !== null) return false;
    const share = 1 / 3;
    const { hp } = COOP_CONFIG.bossMarks;
    return !(own.hp <= hp * share && other.brokenAt === null && other.hp > hp * share);
  }

  update(now: number): void {
    this.now = now;
    const { encounter } = this.deps;
    if (encounter.isDefeated) {
      this.marks.clear();
    } else if (!this.marks.active) {
      if (encounter.isFighting && this.marks.shouldRaise(encounter.hpFraction)) this.raise();
    } else {
      for (const i of this.marks.update(now, this.deps.partnerDown())) {
        const at = this.targets[i]!;
        this.deps.effects.floatingText(at.x, at.y - at.radius - 8, BOSS_MARK_VISUAL.regrowText, this.seatCss(at.seat));
        drawBurstRing(this.deps.scene, at, at.radius + 8, this.seatColor(at.seat));
      }
    }
    if (!this.marks.active) this.targets = [];
    encounter.setWarded(this.marks.active);
    this.draw(now);
  }

  private raise(): void {
    const { encounter, center, isFree, scene } = this.deps;
    const raise = this.marks.raise(encounter.hpFraction);
    const spots = markSpots(center, raise, COOP_CONFIG.bossMarks.spreadPx, TILE_SIZE, isFree);
    this.targets = spots.map((at, i) => this.target(i, at));
    for (const at of this.targets) drawBurstRing(scene, at, at.radius + 14, this.seatColor(at.seat));
    encounter.setWarded(true);
    this.banner(BOSS_MARK_VISUAL.raiseText);
    sound.play(SoundCue.BossRoar, center);
  }

  /** Napis nad środkiem areny: co się właśnie stało z osłoną. */
  private banner(text: string): void {
    const { scene, center } = this.deps;
    const label = uiText(scene, center.x, center.y - 56, text, { color: BOSS_MARK_VISUAL.textColor })
      .setOrigin(0.5)
      .setDepth(RENDER_DEPTH.worldText);
    scene.tweens.add({ targets: label, alpha: 0, delay: 1800, duration: 500, onComplete: () => label.destroy() });
  }

  private target(index: number, at: Vector2): MarkTarget {
    return {
      x: at.x,
      y: at.y,
      radius: BOSS_MARK_VISUAL.radius,
      seat: index,
      takeHit: (hit: Hit): DamageResult => this.takeHit(index, hit),
    };
  }

  private takeHit(index: number, hit: Hit): DamageResult {
    const at = this.targets[index];
    if (!at) return { dealt: 0, died: false };
    const result = this.marks.hit(index, hit.credit?.seat, hit.damage, this.now, this.deps.partnerDown());
    const { effects, scene, encounter } = this.deps;
    if (result.dealt === 0) {
      if (hit.credit && hit.credit.seat !== at.seat && this.now - this.lastWrongAt > 700) {
        this.lastWrongAt = this.now;
        effects.floatingText(at.x, at.y - at.radius - 8, BOSS_MARK_VISUAL.wrongText, this.seatCss(at.seat));
      }
      return { dealt: 0, died: false };
    }
    effects.floatingText(at.x, at.y - at.radius, `-${result.dealt}`, this.seatCss(at.seat));
    sound.play(SoundCue.BossHit, at);
    if (result.broke) {
      drawBurstRing(scene, at, at.radius + 12, this.seatColor(at.seat));
      sound.play(SoundCue.Impact, at);
    }
    if (result.cleared) {
      encounter.setWarded(false);
      encounter.stagger(COOP_CONFIG.bossMarks.staggerMs, this.now);
      this.banner(BOSS_MARK_VISUAL.breakText);
      sound.play(SoundCue.Combo, at);
    }
    return { dealt: result.dealt, died: false };
  }

  resolvePlayerMelee(swing: MeleeSwing): number {
    return resolveMeleeSwing(swing, this.aimTargets).hit.length;
  }

  resolvePlayerBeam(beam: BeamStrike): number {
    return resolveBeam(beam, this.aimTargets).hit.length;
  }

  resolveSplash(splash: OrbSplash): void {
    resolveSplash(splash, this.aimTargets);
  }

  resolveDashSweep(sweep: DashSweep, alreadyHit: Set<object>): void {
    resolveDashSweep(sweep, this.aimTargets, alreadyHit);
  }

  /** Pocisk gracza w swój znak (cudzy przelatuje dalej). */
  resolvePlayerShot(shot: PlayerShot): MarkTarget | null {
    const alone = this.deps.partnerDown();
    const own = this.aimTargets.filter((t) => alone || shot.credit?.seat === t.seat);
    return resolvePlayerShot(shot, own)?.target ?? null;
  }

  private seatColor(seat: number): number {
    return COOP_CONFIG.seatMarker.colors[seat] ?? BOSS_MARK_VISUAL.wardColor;
  }

  private seatCss(seat: number): string {
    return `#${this.seatColor(seat).toString(16).padStart(6, '0')}`;
  }

  /** Rysunek: nić od znaku do bossa, kamień znaku z paskiem, po rozbiciu odliczanie; osłona wokół bossów. */
  private draw(now: number): void {
    const g = this.gfx.clear();
    if (!this.marks.active) return;
    const bosses = this.deps.encounter.fightingPositions;
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    const { outline, wardColor } = BOSS_MARK_VISUAL;
    for (const boss of bosses) {
      g.lineStyle(3, outline, 0.6).strokeCircle(boss.x, boss.y, 30 + pulse * 2);
      g.lineStyle(2, wardColor, 0.65 + 0.35 * pulse).strokeCircle(boss.x, boss.y, 30 + pulse * 2);
      g.fillStyle(wardColor, 0.12).fillCircle(boss.x, boss.y, 29);
    }
    this.targets.forEach((at, i) => {
      const mark = this.marks.state[i];
      if (!mark) return;
      const color = this.seatColor(at.seat);
      const r = at.radius;
      if (mark.brokenAt !== null) {
        // Rozbity: blady ślad i kurczący się łuk — tyle zostało na drugi znak.
        g.lineStyle(1, color, 0.4).strokeEllipse(at.x, at.y + 4, r * 2, r);
        g.lineStyle(3, color, 0.9).beginPath();
        g.arc(at.x, at.y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.marks.regrowLeft(i, now));
        g.strokePath();
        return;
      }
      for (const boss of bosses) this.tether(g, at, boss, color, now);
      g.lineStyle(2, color, 0.5 + 0.4 * pulse).strokeEllipse(at.x, at.y + 6, r * 2.6, r * 1.3);
      // Kamień znaku: pikselowy romb z jaśniejszą połówką.
      const top = { x: at.x, y: at.y - r - 3 };
      const left = { x: at.x - r + 2, y: at.y - 2 };
      const right = { x: at.x + r - 2, y: at.y - 2 };
      const bottom = { x: at.x, y: at.y + r - 1 };
      g.fillStyle(color, 1).fillPoints([top, right, bottom, left], true);
      g.fillStyle(0xffffff, 0.35).fillPoints([top, { x: at.x, y: at.y - 2 }, bottom, left], true);
      g.lineStyle(2, outline, 1).strokePoints([top, right, bottom, left], true);
      // Pasek wytrzymałości nad kamieniem.
      const width = r * 2;
      const y = at.y - r - 10;
      g.fillStyle(outline, 1).fillRect(at.x - r - 1, y - 1, width + 2, 5);
      g.fillStyle(color, 1).fillRect(at.x - r, y, Math.ceil((width * mark.hp) / COOP_CONFIG.bossMarks.hp), 3);
    });
  }

  /** Przerywana nić od znaku do bossa: kreski płyną w stronę bossa. */
  private tether(g: Phaser.GameObjects.Graphics, from: Vector2, to: Vector2, color: number, now: number): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const shift = (now / 30) % 12;
    for (let d = 16 + shift; d < length - 32; d += 12) {
      g.lineStyle(2, color, 0.55).lineBetween(from.x + (dx / length) * d, from.y + (dy / length) * d, from.x + (dx / length) * (d + 5), from.y + (dy / length) * (d + 5));
    }
  }
}
