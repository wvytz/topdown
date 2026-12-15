import type Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { MEMORY_VISUAL } from '@/config/memoryConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { MemoryLayout } from '@/systems/Memory';
import { MemoryPhase, plateCenter } from '@/systems/Memory';

/** Jak długo trwa błysk płytki po kroku (ms). */
const FLASH_MS = 420;

export interface MemoryFrame {
  readonly now: number;
  readonly phase: MemoryPhase;
  /** Płytka podświetlona w pokazie. */
  readonly lit: number | null;
  /** Ile czasu zostało na bieżący krok (0..1); tylko w fazie wejścia. */
  readonly timeLeft: number;
  /** Płytki zaliczone w tej rundzie (świecą zielono do końca rundy). */
  readonly done: ReadonlySet<number>;
  readonly coop: boolean;
}

/**
 * Widok próby Memory (krok 195): ołtarz z czaszką, płytki z runą i podświetleniem, pasek czasu na krok.
 * Wszystko rysowane w kodzie (jak ołtarz zgniatacza). Tylko rysuje; zasady liczy `systems/Memory`.
 */
export class MemoryView {
  private readonly altar: Phaser.GameObjects.Graphics;
  private readonly plates: Phaser.GameObjects.Graphics;
  private readonly flashes = new Map<number, { color: number; at: number }>();

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: MemoryLayout,
  ) {
    this.plates = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.4);
    this.altar = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
  }

  /** Błysk płytki (dobry krok — zielony, pomyłka — czerwony). */
  flash(plate: number, color: number, now: number): void {
    this.flashes.set(plate, { color, at: now });
  }

  /** Ołtarz: czaszka i czerwona poświata dopóki próba trwa albo czeka; po niej ruina. */
  drawAltar(center: Vector2, now: number, ruin: boolean): void {
    const g = this.altar.clear();
    const x = Math.round(center.x);
    const y = Math.round(center.y);
    const A = DEADLY_TRIAL_VISUAL;
    g.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    g.fillStyle(MEMORY_VISUAL.plate.dark, 1).fillRect(x - 11, y + 2, 22, 7);
    g.fillStyle(MEMORY_VISUAL.plate.stone, 1).fillRect(x - 8, y - 9, 16, 12);
    g.fillStyle(MEMORY_VISUAL.plate.top, 1).fillRect(x - 10, y - 12, 20, 4);
    if (ruin) {
      g.lineStyle(1, MEMORY_VISUAL.plate.dark, 1).lineBetween(x - 2, y - 12, x + 1, y - 3).lineBetween(x + 1, y - 3, x - 3, y + 2);
      return;
    }
    const alert = 0.35 + 0.25 * Math.sin(now / 260);
    g.fillStyle(A.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
    g.fillStyle(A.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
    g.fillStyle(A.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
    g.fillStyle(MEMORY_VISUAL.lit, 0.6).fillRect(x - 1, y - 7, 2, 5);
  }

  /** Płytki i pasek czasu. `armed` — płytki „obudzone” (po uruchomieniu); uśpione są wyblakłe. */
  draw(frame: MemoryFrame, altarAt: Vector2): void {
    const { now, phase, lit, timeLeft, done, coop } = frame;
    const V = MEMORY_VISUAL;
    const g = this.plates.clear();
    const armed = phase !== MemoryPhase.Idle;
    const half = this.layout.tilePx / 2 - 3;
    for (const plate of this.layout.plates) {
      const c = plateCenter(this.layout, plate);
      const x = Math.round(this.origin.x + c.x);
      const y = Math.round(this.origin.y + c.y);
      const flash = this.flashes.get(plate.id);
      const flashAge = flash ? now - flash.at : Number.POSITIVE_INFINITY;
      if (flash && flashAge > FLASH_MS) this.flashes.delete(plate.id);
      g.fillStyle(0x000000, 0.28).fillRect(x - half, y - half + 3, half * 2, half * 2);
      g.fillStyle(V.plate.dark, 1).fillRect(x - half, y - half, half * 2, half * 2);
      g.fillStyle(V.plate.stone, 1).fillRect(x - half + 1, y - half + 1, half * 2 - 2, half * 2 - 3);
      g.fillStyle(V.plate.top, 1).fillRect(x - half + 1, y - half + 1, half * 2 - 2, 2);
      // Obwódka właściciela w co-opie (podział płytek między bohaterów).
      if (coop) g.lineStyle(2, V.owners[plate.owner], armed ? 0.9 : 0.5).strokeRect(x - half + 2, y - half + 2, half * 2 - 4, half * 2 - 5);
      // Runa pośrodku.
      g.fillStyle(V.plate.rune, 1).fillRect(x - 2, y - 5, 4, 10).fillRect(x - 5, y - 2, 10, 4);
      let glow: { color: number; alpha: number } | null = null;
      if (lit === plate.id) glow = { color: coop ? V.owners[plate.owner] : V.lit, alpha: 1 };
      else if (done.has(plate.id)) glow = { color: V.ok, alpha: 0.45 };
      if (flash && flashAge <= FLASH_MS) glow = { color: flash.color, alpha: Math.max(glow?.alpha ?? 0, 1 - flashAge / FLASH_MS) };
      if (glow) {
        g.fillStyle(glow.color, 0.18 * glow.alpha).fillRect(x - half - 3, y - half - 3, half * 2 + 6, half * 2 + 6);
        g.fillStyle(glow.color, 0.75 * glow.alpha).fillRect(x - half + 2, y - half + 2, half * 2 - 4, half * 2 - 5);
        g.fillStyle(0xffffff, 0.5 * glow.alpha).fillRect(x - 3, y - 3, 6, 6);
      }
    }
    if (phase === MemoryPhase.Input) {
      const B = V.timerBar;
      const bx = Math.round(altarAt.x - B.width / 2);
      const by = Math.round(altarAt.y + 16);
      g.fillStyle(0x000000, 0.6).fillRect(bx - 1, by - 1, B.width + 2, B.height + 2);
      g.fillStyle(timeLeft < 0.3 ? B.low : B.color, 1).fillRect(bx, by, Math.max(0, Math.round(B.width * timeLeft)), B.height);
    }
  }

  clearPlates(): void {
    this.plates.clear();
    this.flashes.clear();
  }

  destroy(): void {
    this.altar.destroy();
    this.plates.destroy();
  }
}
