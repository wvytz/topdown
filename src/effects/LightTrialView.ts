import Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { LIGHT_TRIAL_VISUAL } from '@/config/lightTrialConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import { torchLightKey } from '@/effects/LightingOverlay';
import type { LightLayout } from '@/systems/LightTrial';
import { LightPhase, torchCenter } from '@/systems/LightTrial';

/** Zaokrąglenie promienia światła (px) — mało tekstur stempli. */
const LIGHT_STEP = 8;

export interface LightTrialFrame {
  readonly now: number;
  readonly phase: LightPhase;
  /** Siła mroku w pokoju 0..1 (rośnie w fazie przygotowania, opada po zakończeniu). */
  readonly darkness: number;
  /** Paliwo pochodni 0..1 (0 — zgaszona), w kolejności id. */
  readonly fuses: readonly number[];
  /** Ile czasu zostało do końca próby (0..1). */
  readonly timeLeft: number;
  readonly heroes: readonly { readonly x: number; readonly y: number; readonly slot: 0 | 1 }[];
  readonly coop: boolean;
}

/**
 * Widok próby Pochodnie (krok 197): ołtarz z czaszką, żelazne kosze na pochodnie, płomienie w barwie iskry i mrok pokoju.
 * Mrok to osobna warstwa tylko nad pokojem (z murami), z której wycieramy światło bohaterów i palących się pochodni —
 * płomienie i iskry leżą nad nią, żeby były widać w ciemności. Wszystko rysowane w kodzie; zasady liczy `systems/LightTrial`.
 */
export class LightTrialView {
  private readonly stands: Phaser.GameObjects.Graphics;
  private readonly altar: Phaser.GameObjects.Graphics;
  private readonly fire: Phaser.GameObjects.Graphics;
  private readonly dark: Phaser.GameObjects.RenderTexture;
  private readonly pad: number;

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: LightLayout,
    private readonly coop: boolean,
  ) {
    this.pad = layout.tilePx;
    const width = layout.widthTiles * layout.tilePx + this.pad * 2;
    const height = layout.heightTiles * layout.tilePx + this.pad * 2;
    this.stands = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.3);
    this.altar = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
    this.dark = scene.add.renderTexture(origin.x - this.pad, origin.y - this.pad, width, height).setOrigin(0).setDepth(RENDER_DEPTH.darkness + 0.03).setVisible(false);
    this.fire = scene.add.graphics().setDepth(RENDER_DEPTH.darkness + 0.06);
    this.drawStands();
  }

  private torchWorld(index: number): { x: number; y: number } {
    const c = torchCenter(this.layout, this.layout.torches[index]!);
    return { x: Math.round(this.origin.x + c.x), y: Math.round(this.origin.y + c.y) };
  }

  /** Barwa płomienia pochodni: w co-opie barwa właściciela, solo ciepła. */
  private colorOf(index: number): number {
    return this.coop ? LIGHT_TRIAL_VISUAL.owners[this.layout.torches[index]!.owner] : LIGHT_TRIAL_VISUAL.solo;
  }

  /** Żelazne kosze (statyczne, pod mrokiem — bez kolizji, to dekoracja). */
  private drawStands(): void {
    const g = this.stands.clear();
    const S = LIGHT_TRIAL_VISUAL.stand;
    this.layout.torches.forEach((_, i) => {
      const { x, y } = this.torchWorld(i);
      g.fillStyle(0x000000, 0.35).fillEllipse(x, y + 5, 14, 5);
      g.fillStyle(S.iron, 1).fillRect(x - 1, y - 8, 3, 13).fillRect(x - 5, y - 10, 11, 3);
      g.fillStyle(S.steel, 1).fillRect(x, y - 7, 1, 11).fillRect(x - 4, y - 10, 9, 1);
      g.fillStyle(S.bowl, 1).fillRect(x - 4, y - 9, 9, 2);
    });
  }

  /** Ołtarz: czaszka i czerwona poświata dopóki próba trwa albo czeka; po niej ruina. */
  drawAltar(center: Vector2, now: number, ruin: boolean): void {
    const g = this.altar.clear();
    const x = Math.round(center.x);
    const y = Math.round(center.y);
    const A = DEADLY_TRIAL_VISUAL;
    const S = LIGHT_TRIAL_VISUAL.stand;
    g.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    g.fillStyle(0x3f3e36, 1).fillRect(x - 11, y + 2, 22, 7);
    g.fillStyle(0x6b6a60, 1).fillRect(x - 8, y - 9, 16, 12);
    g.fillStyle(0x8a8979, 1).fillRect(x - 10, y - 12, 20, 4);
    if (ruin) {
      g.lineStyle(1, 0x3f3e36, 1).lineBetween(x - 2, y - 12, x + 1, y - 3).lineBetween(x + 1, y - 3, x - 3, y + 2);
      return;
    }
    const alert = 0.35 + 0.25 * Math.sin(now / 260);
    g.fillStyle(A.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
    g.fillStyle(A.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
    g.fillStyle(A.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
    g.fillStyle(S.steel, 0.9).fillRect(x - 1, y - 7, 2, 5);
  }

  /** Promień światła (px) pochodni o paliwie `fuse`: pełny, a przy końcu coraz mniejszy. */
  private torchRadius(fuse: number): number {
    const L = LIGHT_TRIAL_VISUAL.light;
    return Math.max(LIGHT_STEP, Math.round((L.torchLow + (L.torchFull - L.torchLow) * Math.sqrt(fuse)) / LIGHT_STEP) * LIGHT_STEP);
  }

  /** Mrok, światła i płomienie jednej klatki. */
  draw(frame: LightTrialFrame, altarAt: Vector2): void {
    const { now, phase, darkness, fuses, heroes, timeLeft } = frame;
    const V = LIGHT_TRIAL_VISUAL;
    const g = this.fire.clear();
    const visible = darkness > 0.01;
    this.dark.setVisible(visible);
    if (visible) {
      const rt = this.dark.clear();
      rt.fill(V.dark.color, V.dark.alpha * darkness);
      const erase = (radius: number, wx: number, wy: number): void => {
        const half = Math.ceil(radius);
        rt.batchDrawFrame(torchLightKey(this.scene, radius), undefined, Math.round(wx - this.origin.x + this.pad) - half, Math.round(wy - this.origin.y + this.pad) - half);
      };
      rt.beginDraw();
      for (const hero of heroes) erase(V.light.hero, hero.x, hero.y);
      erase(V.light.altar, altarAt.x, altarAt.y);
      fuses.forEach((fuse, i) => {
        if (fuse <= 0) return;
        const at = this.torchWorld(i);
        erase(this.torchRadius(fuse), at.x, at.y - 10);
      });
      rt.endDraw(true);
    }

    // Pochodnie: płomień (barwa właściciela) albo tlący się wskaźnik zgaszonej.
    fuses.forEach((fuse, i) => {
      const { x, y } = this.torchWorld(i);
      const color = this.colorOf(i);
      if (fuse > 0) {
        const warn = fuse < V.warnFraction && Math.floor(now / 90) % 2 === 0;
        const size = 0.55 + 0.45 * Math.sqrt(fuse);
        const flick = Math.sin(now / 70 + i * 1.7) * 1.2;
        const h = Math.round((8 + flick) * size);
        const w = Math.round(7 * size);
        g.fillStyle(color, warn ? 0.35 : 0.9).fillRect(x - Math.floor(w / 2), y - 10 - h, w, h);
        g.fillStyle(0xffe9a0, warn ? 0.3 : 0.95).fillRect(x - Math.floor(w / 4), y - 10 - Math.round(h * 0.7), Math.max(2, Math.round(w / 2)), Math.round(h * 0.7));
        g.fillStyle(0xffffff, warn ? 0.2 : 0.8).fillRect(x - 1, y - 10 - Math.round(h * 0.4), 2, Math.max(2, Math.round(h * 0.35)));
        g.fillStyle(color, 0.14).fillCircle(x, y - 14, 14 * size);
      } else if (phase !== LightPhase.Idle) {
        const pulse = 0.4 + 0.25 * Math.sin(now / 240 + i);
        g.fillStyle(color, 0.12 + 0.06 * Math.sin(now / 240 + i)).fillCircle(x, y - 12, 12);
        g.fillStyle(color, pulse).fillRect(x - 1, y - 12, 3, 3);
        g.lineStyle(1, color, 0.55).strokeCircle(x, y - 11, 6 + 1.2 * Math.sin(now / 300 + i));
      }
    });

    // Iskry bohaterów: mały płomyk nad głową w barwie właściciela (w co-opie dwie barwy).
    if (phase === LightPhase.Play || phase === LightPhase.Windup) {
      for (const hero of heroes) {
        const color = this.coop ? V.owners[hero.slot] : V.solo;
        const bob = Math.sin(now / 160 + hero.slot) * 1.5;
        g.fillStyle(color, 0.2).fillCircle(hero.x, hero.y - 20 + bob, 7);
        g.fillStyle(color, 0.95).fillRect(hero.x - 1, hero.y - 22 + bob, 3, 3);
        g.fillStyle(0xffffff, 0.9).fillRect(hero.x, hero.y - 21 + bob, 1, 1);
      }
    }

    if (phase === LightPhase.Play) {
      const B = V.timerBar;
      const bx = Math.round(altarAt.x - B.width / 2);
      const by = Math.round(altarAt.y + 16);
      g.fillStyle(0x000000, 0.6).fillRect(bx - 1, by - 1, B.width + 2, B.height + 2);
      g.fillStyle(timeLeft < 0.3 ? B.low : B.color, 1).fillRect(bx, by, Math.max(0, Math.round(B.width * timeLeft)), B.height);
    }
  }

  /** Koniec próby: mrok i płomienie znikają, zostają kosze. */
  clearFire(): void {
    this.fire.clear();
    this.dark.setVisible(false);
  }

  destroy(): void {
    this.stands.destroy();
    this.altar.destroy();
    this.fire.destroy();
    this.dark.destroy();
  }
}
