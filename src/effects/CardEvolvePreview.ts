import Phaser from 'phaser';
import { REWARD_SCREEN } from '@/config/rewardScreenConfig';
import { evolveCommitRange, evolvePreviewFrame, type EvolvePreviewFrame } from '@/systems/EvolvePreview';

/** Jedna ikona: klatka z atlasu albo własna tekstura (kopia bez iskier). */
export interface EvolveIcon {
  readonly texture: string;
  readonly frame?: string;
}

export interface CardEvolvePreviewOptions {
  readonly before: EvolveIcon;
  readonly after: EvolveIcon;
  /** Środek ikony we współrzędnych karty. */
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Barwa poświaty i pierścienia (akcent karty). */
  readonly color: number;
  /** Bez obrotu i pierścienia (ustawienie „mniej błysków”). */
  readonly calm: boolean;
}

/**
 * Podgląd przemiany wewnątrz karty nagrody (krok 229, prośba właściciela: „jako element karty, tam wirować
 * i ewoluować jako podgląd”). Pętla: stara forma → obrót → nowa forma → powrót; przygaszona poświata zostaje
 * w granicach cokołu. Scena dodaje `parts` do kontenera karty i woła `update` co klatkę.
 */
export class CardEvolvePreview {
  /** Elementy do włożenia w kontener karty (od spodu). */
  readonly parts: Phaser.GameObjects.GameObject[];
  private readonly halo: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly oldIcon: Phaser.GameObjects.Image;
  private readonly newIcon: Phaser.GameObjects.Image;
  private time = 0;
  private stopAt: number | null = null;
  private speed = 1;
  private onSwap: (() => void) | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly options: CardEvolvePreviewOptions,
  ) {
    const { x, y } = options;
    this.halo = scene.add.graphics({ x, y }).setBlendMode(Phaser.BlendModes.ADD);
    for (const { radius, alpha } of REWARD_SCREEN.previewLook.halo) {
      this.halo.fillStyle(options.color, alpha);
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
        this.halo.fillRect(-half, dy, half * 2 + 1, 1);
      }
    }
    this.ring = scene.add.graphics({ x, y }).setBlendMode(Phaser.BlendModes.ADD);
    this.oldIcon = this.makeIcon(scene, options.before);
    this.newIcon = this.makeIcon(scene, options.after);
    this.parts = [this.halo, this.ring, this.oldIcon, this.newIcon];
    this.apply(evolvePreviewFrame(0, REWARD_SCREEN.preview, options.calm));
  }

  private makeIcon(scene: Phaser.Scene, icon: EvolveIcon): Phaser.GameObjects.Image {
    const { x, y, scale } = this.options;
    const image = icon.frame === undefined ? scene.add.image(x, y, icon.texture) : scene.add.image(x, y, icon.texture, icon.frame);
    return image.setScale(scale);
  }

  /**
   * Karta wybrana: jeden szybszy obrót i nowa forma zostaje. `onSwap` woła się w chwili podmiany.
   * Zwraca, ile ms potrwa dojście do nowej formy.
   */
  commit(onSwap: () => void): number {
    const { from, to } = evolveCommitRange(REWARD_SCREEN.preview);
    this.time = from;
    this.stopAt = to;
    this.speed = REWARD_SCREEN.previewLook.commitSpeed;
    this.onSwap = onSwap;
    return (to - from) / this.speed;
  }

  update(delta: number): void {
    this.time += delta * this.speed;
    if (this.stopAt !== null) this.time = Math.min(this.time, this.stopAt);
    this.apply(evolvePreviewFrame(this.time, REWARD_SCREEN.preview, this.options.calm));
    if (this.onSwap && this.time >= REWARD_SCREEN.preview.restOldMs + REWARD_SCREEN.preview.spinUpMs) {
      this.onSwap();
      this.onSwap = null;
    }
  }

  private apply(frame: EvolvePreviewFrame): void {
    const look = REWARD_SCREEN.previewLook;
    const { scale } = this.options;
    const width = Math.max(look.edgeWidth, frame.width) * scale;
    for (const [icon, alpha] of [[this.oldIcon, frame.oldAlpha], [this.newIcon, frame.newAlpha]] as const) {
      icon.setAlpha(alpha).setVisible(alpha > 0).setScale(width, scale).setFlipX(frame.back);
      if (frame.back) icon.setTint(look.backTint);
      else icon.clearTint();
    }
    this.halo.setAlpha(frame.glow);
    this.ring.clear();
    if (frame.ring !== null) {
      const { from, to, alpha } = look.ring;
      this.ring.lineStyle(2, this.options.color, alpha * (1 - frame.ring));
      this.ring.strokeCircle(0, 0, from + (to - from) * frame.ring);
    }
  }
}
