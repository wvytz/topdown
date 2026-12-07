import type Phaser from 'phaser';
import { DRAG_TRAIL } from '@/config/dragTrailConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { DragTrail } from '@/systems/DragTrail';

/**
 * Rysuje smugę spowolnienia (DragTrail) jednym obiektem Graphics tuż nad cieniem postaci, pod bohaterem.
 * Jeden widok na bohatera; znika razem z nim.
 */
export class DragTrailView {
  private readonly trail = new DragTrail(DRAG_TRAIL);
  private readonly gfx: Phaser.GameObjects.Graphics;
  private dirty = false;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(RENDER_DEPTH.actorShadow + 0.1);
  }

  update(emitting: boolean, x: number, y: number, now: number): void {
    this.trail.update(emitting, x, y, now);
    if (this.trail.size === 0 && !this.dirty) return;
    this.gfx.clear();
    this.dirty = this.trail.size > 0;
    for (const s of this.trail.segments(now)) {
      this.gfx.lineStyle(s.width, DRAG_TRAIL.color, s.alpha);
      this.gfx.lineBetween(s.x1, s.y1, s.x2, s.y2);
    }
  }

  clear(): void {
    this.trail.clear();
    this.gfx.clear();
    this.dirty = false;
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
