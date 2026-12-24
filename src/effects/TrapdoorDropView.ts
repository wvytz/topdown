import Phaser from 'phaser';
import { TILE_SIZE } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { TRAP_VAULT_VISUAL as V } from '@/config/trapVaultConfig';
import type { Vector2 } from '@/core/types';

/**
 * Klapa pod bohaterami po zaliczeniu próby zgniatacza (krok 226): posadzka pęka (rysy rosną od środka), potem deski
 * odchylają się na boki i otwiera się czarny otwór. Rysuje pod każdym bohaterem, razem z nim (klapa jedzie za bohaterem,
 * bo „podłoga ustępuje tam, gdzie stoisz”). Tylko wizualizacja — o zrzuceniu decyduje scena piętra.
 */
export class TrapdoorDropView {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private counter: Phaser.Tweens.Tween | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly centers: () => readonly Vector2[],
  ) {
    this.gfx = scene.add.graphics().setDepth(RENDER_DEPTH.groundFlash);
  }

  /** Pęknięcie → otwarcie; `onOpen` w chwili otwarcia klapy, po `holdMs` — `onDone`. */
  play(onOpen: () => void, onDone: () => void): void {
    const { crackMs, openMs, fallMs } = V.drop;
    let opened = false;
    this.counter = this.scene.tweens.addCounter({
      from: 0,
      to: crackMs + openMs + fallMs,
      duration: crackMs + openMs + fallMs,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        this.draw(t, crackMs, openMs);
        if (!opened && t >= crackMs) {
          opened = true;
          onOpen();
        }
      },
      onComplete: () => {
        this.gfx.clear();
        onDone();
      },
    });
  }

  destroy(): void {
    this.counter?.stop();
    this.gfx.destroy();
  }

  private draw(t: number, crackMs: number, openMs: number): void {
    const g = this.gfx;
    g.clear();
    const size = TILE_SIZE * V.drop.hatchTiles;
    const crack = Math.min(1, t / crackMs);
    const open = t < crackMs ? 0 : Math.min(1, (t - crackMs) / openMs);
    for (const c of this.centers()) {
      const half = size / 2;
      if (open <= 0) {
        // Rysy biegną od środka ku narożnikom; kruszyna drży.
        g.lineStyle(2, V.trapdoor.seam, 0.4 + 0.5 * crack);
        const reach = half * (0.25 + 0.75 * crack);
        for (const [dx, dy] of [[1, 0.35], [-1, 0.2], [0.3, 1], [-0.25, -1], [1, -0.8], [-1, 0.9]] as const) {
          g.lineBetween(c.x, c.y, c.x + dx * reach, c.y + dy * reach);
        }
        g.lineStyle(1, V.warn, 0.35 + 0.5 * crack).strokeRect(c.x - half * crack, c.y - half * crack, size * crack, size * crack);
        continue;
      }
      // Otwór rośnie od środka, dwie klapy z desek odchylają się na boki.
      const w = size * (0.35 + 0.65 * open);
      g.fillStyle(V.trapdoor.open, 1).fillRect(c.x - w / 2, c.y - half, w, size);
      const flap = (size / 2 - w / 2) + 3;
      g.fillStyle(V.trapdoor.plank, 1).fillRect(c.x - w / 2 - flap, c.y - half, flap, size).fillRect(c.x + w / 2, c.y - half, flap, size);
      g.lineStyle(1, V.trapdoor.rivet, 0.7).strokeRect(c.x - half, c.y - half, size, size);
    }
  }
}
