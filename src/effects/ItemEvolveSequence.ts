import Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { REWARD_SCREEN } from '@/config/rewardScreenConfig';
import { uiTextFromStyle } from '@/ui/UiText';

/** Jedna ikona: klatka z atlasu albo własna tekstura (kopia bez iskier). */
export interface EvolveIcon {
  readonly texture: string;
  readonly frame?: string;
}

export interface EvolveSequenceOptions {
  readonly before: EvolveIcon;
  readonly after: EvolveIcon;
  readonly beforeName: string;
  readonly afterName: string;
  readonly effect: string;
  /** Bez błysków (ustawienie „mniej błysków”): płynne przejście zamiast migotania sylwetki i białego błysku. */
  readonly calm: boolean;
  readonly onDone: () => void;
}

const DEPTH = 100;
const BONE = '#d8ccb0';
const GOLD = '#d8be6a';

/**
 * Animacja przemiany przedmiotu (krok 219, prośba właściciela: „jakby animacja ewolucji w Pokémonach z poświatą
 * dookoła”). Ekran gaśnie, stara ikona staje się białą sylwetką i coraz szybciej zmienia się w nową; błysk,
 * odsłonięcie nowej ikony, pierścienie i nazwa przemiany. Kliknięcie albo klawisz po `introMs` pomija resztę.
 */
export class ItemEvolveSequence {
  private done = false;
  private revealed = false;
  private readonly cx: number;
  private readonly cy: number;
  private readonly veil: Phaser.GameObjects.Rectangle;
  private readonly halo: Phaser.GameObjects.Graphics;
  private readonly oldIcon: Phaser.GameObjects.Image;
  private readonly newIcon: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Rectangle;
  private readonly rings: Phaser.GameObjects.Graphics;
  private beforeLabel: Phaser.GameObjects.GameObject | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: EvolveSequenceOptions,
  ) {
    const { width, height } = scene.scale;
    const cfg = REWARD_SCREEN.evolve;
    this.cx = width / 2;
    this.cy = height / 2 - 30;
    this.veil = scene.add.rectangle(width / 2, height / 2, width, height, 0x020204, 1).setAlpha(0).setDepth(DEPTH);
    this.halo = scene.add.graphics({ x: this.cx, y: this.cy }).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH + 1).setAlpha(0);
    cfg.haloRadii.forEach((radius, i) => {
      this.halo.fillStyle(cfg.halo, 0.08 + i * 0.05);
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
        this.halo.fillRect(-half, dy, half * 2 + 1, 1);
      }
    });
    this.rings = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH + 1);
    this.oldIcon = this.makeIcon(options.before).setAlpha(0);
    this.newIcon = this.makeIcon(options.after).setVisible(false);
    this.flash = scene.add.rectangle(width / 2, height / 2, width, height, 0xffffff, 1).setAlpha(0).setDepth(DEPTH + 3);
  }

  private makeIcon(icon: EvolveIcon): Phaser.GameObjects.Image {
    const image = icon.frame === undefined ? this.scene.add.image(this.cx, this.cy, icon.texture) : this.scene.add.image(this.cx, this.cy, icon.texture, icon.frame);
    return image.setScale(REWARD_SCREEN.evolve.iconScale).setDepth(DEPTH + 2);
  }

  private text(y: number, content: string, size: number, color: string, wrap = 0): Phaser.GameObjects.GameObject {
    const t = uiTextFromStyle(this.scene, this.cx, y, content, { fontSize: `${size}px`, color, align: 'center', ...(wrap > 0 && { wordWrap: { width: wrap } }) })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH + 2)
      .setAlpha(0);
    return t;
  }

  start(): void {
    const cfg = REWARD_SCREEN.evolve;
    const scene = this.scene;
    scene.tweens.add({ targets: this.veil, alpha: 1, duration: cfg.veilMs });
    scene.tweens.add({ targets: this.oldIcon, alpha: 1, duration: cfg.veilMs, delay: cfg.veilMs * 0.5 });
    scene.tweens.add({ targets: this.halo, alpha: 0.6, duration: cfg.introMs, delay: cfg.veilMs * 0.5 });
    const before = this.text(this.cy + 100, this.options.beforeName, 16, '#9c8f74');
    this.beforeLabel = before;
    scene.tweens.add({ targets: before, alpha: 1, duration: cfg.veilMs, delay: cfg.veilMs });
    // Pomijanie dopiero po wstępie, żeby kliknięcie z wyboru karty nie przerwało animacji w pierwszej klatce.
    scene.time.delayedCall(cfg.introMs, () => {
      if (this.done) return;
      scene.input.once(Phaser.Input.Events.POINTER_DOWN, () => this.finish());
      scene.input.keyboard?.once('keydown', () => this.finish());
    });
    if (this.options.calm) {
      scene.time.delayedCall(cfg.introMs, () => this.crossfade());
    } else {
      scene.time.delayedCall(cfg.introMs, () => this.flicker(0));
    }
  }

  /** Sylwetka starej ikony zmienia się w nową coraz szybciej, a poświata rośnie. */
  private flicker(step: number): void {
    if (this.done) return;
    const cfg = REWARD_SCREEN.evolve;
    const intervals = cfg.flickerMs;
    if (step === 0) {
      this.oldIcon.setTintFill(0xffffff);
      this.newIcon.setTintFill(0xffffff);
    }
    if (step >= intervals.length) {
      this.reveal();
      return;
    }
    const showNew = step % 2 === 1;
    this.oldIcon.setVisible(!showNew);
    this.newIcon.setVisible(showNew);
    const progress = step / intervals.length;
    const scale = cfg.iconScale * (1 + 0.07 * (1 - progress));
    this.oldIcon.setScale(scale);
    this.newIcon.setScale(scale);
    this.halo.setAlpha(0.6 + 0.4 * progress);
    this.halo.setScale(1 + progress * 0.25);
    sound.play(SoundCue.UiMove);
    this.scene.time.delayedCall(intervals[step]!, () => this.flicker(step + 1));
  }

  /** Wersja „mniej błysków”: powolne przenikanie starej ikony w nową, bez białych sylwetek i błysku. */
  private crossfade(): void {
    if (this.done) return;
    this.newIcon.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.oldIcon, alpha: 0, duration: 1100 });
    this.scene.tweens.add({ targets: this.newIcon, alpha: 1, duration: 1100 });
    this.scene.tweens.add({ targets: this.halo, alpha: 0.7, duration: 1100, onComplete: () => this.reveal() });
  }

  /** Błysk, nowa ikona w barwach, pierścienie, nazwa przemiany i opis. */
  private reveal(): void {
    if (this.done || this.revealed) return;
    this.revealed = true;
    const cfg = REWARD_SCREEN.evolve;
    const scene = this.scene;
    this.oldIcon.setVisible(false);
    if (this.beforeLabel) scene.tweens.add({ targets: this.beforeLabel, alpha: 0, duration: 120 });
    this.newIcon.clearTint().setVisible(true).setAlpha(1).setScale(cfg.iconScale);
    sound.play(SoundCue.ItemPickup);
    if (!this.options.calm) {
      this.flash.setAlpha(0.9);
      scene.tweens.add({ targets: this.flash, alpha: 0, duration: cfg.flashFadeMs, ease: 'Quad.easeOut' });
    }
    this.halo.setAlpha(1).setScale(1.15);
    scene.tweens.add({ targets: this.halo, alpha: 0.65, scale: 1, duration: cfg.revealMs * 2, ease: 'Sine.easeOut' });
    // Dwa pierścienie rozchodzące się od ikony.
    const state = { r: 30, a: 0.9 };
    const draw = (offset: number): void => {
      this.rings.clear();
      for (const k of [0, 1]) {
        const r = Math.max(0, state.r - k * 36 - offset);
        if (r <= 0) continue;
        this.rings.lineStyle(2, cfg.halo, Math.max(0, state.a - k * 0.25));
        this.rings.strokeCircle(this.cx, this.cy, r);
      }
    };
    scene.tweens.add({ targets: state, r: 230, a: 0, duration: cfg.ringMs, ease: 'Quad.easeOut', onUpdate: () => draw(0), onComplete: () => this.rings.clear() });
    const label = this.text(this.cy + 96, 'PRZEMIANA', 14, GOLD);
    const name = this.text(this.cy + 116, this.options.afterName, 30, '#eadca8');
    const effect = this.text(this.cy + 164, this.options.effect, 16, BONE, 560);
    for (const [target, delay] of [[label, 0], [name, 120], [effect, 320]] as const) {
      scene.tweens.add({ targets: target, alpha: 1, duration: cfg.revealMs, delay });
    }
    scene.time.delayedCall(cfg.revealMs + cfg.holdMs, () => this.finish());
  }

  /** Kończy animację (raz) i oddaje sterowanie scenie nagrody. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    this.options.onDone();
  }
}
