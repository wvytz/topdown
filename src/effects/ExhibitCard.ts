import type Phaser from 'phaser';
import { EXHIBITS } from '@/config/finalRoomConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { currentPlatform } from '@/core/platform';
import { uiText } from '@/ui/UiText';
import type { UiText } from '@/ui/UiText';

/** Gdzie kotwiczy się karta: środek rzeczy i jej górna oraz dolna krawędź (px świata). */
export interface CardAnchor {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
}

const PAD = 7;
const GAP = 6;
/** Zapas od góry widoku: tam leży HUD (w px świata). */
const HUD_CLEARANCE = 44;

/** Na telefonie nie ma klawisza E — działa przycisk z dłonią. */
const forPlatform = (label: string): string => (currentPlatform() === 'mobile' ? label.replace('[E] ', '') : label);

/** Muzealna tabliczka eksponatu (krok 243) i mała podpowiedź [E] nad rzeczą. Rysowane w świecie, trzymane w kadrze. */
export class ExhibitCard {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly title: UiText;
  private readonly body: UiText;
  private readonly hint: UiText;
  private readonly prompt: UiText;
  private readonly promptBg: Phaser.GameObjects.Graphics;
  private anchor: CardAnchor | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    const depth = RENDER_DEPTH.worldText + 0.1;
    this.bg = scene.add.graphics().setDepth(depth - 0.05).setVisible(false);
    this.title = uiText(scene, 0, 0, '', { color: EXHIBITS.colors.title, wrap: EXHIBITS.wrapPx }).setDepth(depth).setVisible(false);
    this.body = uiText(scene, 0, 0, '', { color: EXHIBITS.colors.text, wrap: EXHIBITS.wrapPx, lineSpacing: 2 }).setDepth(depth).setVisible(false);
    this.hint = uiText(scene, 0, 0, '', { color: EXHIBITS.colors.hint }).setDepth(depth).setVisible(false);
    this.prompt = uiText(scene, 0, 0, forPlatform(EXHIBITS.prompt), { color: EXHIBITS.colors.title, align: 'center' }).setOrigin(0.5, 1).setDepth(depth).setVisible(false);
    this.promptBg = scene.add.graphics().setDepth(depth - 0.05).setVisible(false);
    this.promptBg.fillStyle(EXHIBITS.colors.bg, 0.85).fillRect(-this.prompt.width / 2 - 4, -this.prompt.height - 3, this.prompt.width + 8, this.prompt.height + 6);
  }

  get open(): boolean {
    return this.anchor !== null;
  }

  show(title: string, text: string, hint: string, anchor: CardAnchor): void {
    this.anchor = anchor;
    this.title.setText(title).setVisible(true);
    this.body.setText(text).setVisible(true);
    this.hint.setText(forPlatform(hint)).setVisible(hint.length > 0);
    this.bg.setVisible(true);
    this.layout();
  }

  hide(): void {
    this.anchor = null;
    for (const part of [this.bg, this.title, this.body, this.hint]) part.setVisible(false);
  }

  /** Podpowiedź nad rzeczą (null — schowaj). */
  showPrompt(at: CardAnchor | null): void {
    this.prompt.setVisible(at !== null);
    this.promptBg.setVisible(at !== null);
    if (!at) return;
    this.prompt.setPosition(Math.round(at.x), Math.round(at.top - 4));
    this.promptBg.setPosition(this.prompt.x, this.prompt.y);
  }

  /** Pozycja co klatkę: kamera się przesuwa, a karta ma zostać w kadrze. */
  layout(): void {
    if (!this.anchor) return;
    const view = this.scene.cameras.main.worldView;
    const width = Math.max(this.title.width, this.body.width, this.hint.visible ? this.hint.width : 0) + PAD * 2;
    const height = this.title.height + 4 + this.body.height + (this.hint.visible ? this.hint.height + 4 : 0) + PAD * 2;
    const above = this.anchor.top - height - GAP;
    const y = Math.round(above >= view.y + HUD_CLEARANCE ? above : this.anchor.bottom + GAP);
    const x = Math.round(Math.max(view.x + 4, Math.min(view.right - width - 4, this.anchor.x - width / 2)));
    const { bg, border } = EXHIBITS.colors;
    this.bg.clear();
    this.bg.fillStyle(bg, 0.94).fillRect(x, y, width, height);
    this.bg.lineStyle(2, border, 1).strokeRect(x, y, width, height);
    this.bg.lineStyle(1, border, 0.45).strokeRect(x + 3, y + 3, width - 6, height - 6);
    this.title.setPosition(x + PAD, y + PAD);
    this.body.setPosition(x + PAD, y + PAD + this.title.height + 4);
    this.hint.setPosition(x + PAD, y + height - PAD - this.hint.height);
  }
}
