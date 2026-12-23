import type Phaser from 'phaser';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { TOUCH_FOCUS_RING } from '@/config/touchConfig';

/** Złoty pierścień wokół celu, który bohater ma na oku (krok 227, telefon): pod postaciami, nad podłogą. */
export class FocusRing {
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(RENDER_DEPTH.telegraph);
  }

  draw(target: { readonly x: number; readonly y: number; readonly radius: number } | null): void {
    this.gfx.clear();
    if (!target) return;
    const { color, alpha, width, padding } = TOUCH_FOCUS_RING;
    this.gfx.lineStyle(width, color, alpha).strokeCircle(Math.round(target.x), Math.round(target.y), target.radius + padding);
  }
}
