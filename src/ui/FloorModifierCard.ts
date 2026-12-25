import type Phaser from 'phaser';
import { FLOOR_MODIFIER_ICONS } from '@/config/floorModifierConfig';
import { HUD_LAYOUT as L, UI_PALETTE as P, UI_TEXT_COLORS as C } from '@/config/uiConfig';
import { FONT_TOP_ROW } from '@/core/pixelFont';
import type { HudFloorModifier } from '@/core/types';
import { cardPhase } from '@/systems/hudText';
import { drawFrame } from '@/ui/UiFrame';
import { uiText, type UiText } from '@/ui/UiText';

/**
 * Modyfikator piętra w HUD (krok 251, mniejsza od kroku 252): na wejściu na piętro mała karta u góry pośrodku
 * (ikona, nazwa, jedna krótka linia), po chwili znika i pod przedmiotami zostaje sama ikona. Pełny opis jest w pauzie.
 */
export class FloorModifierCard {
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly title: UiText;
  private readonly line: UiText;
  private readonly chip: Phaser.GameObjects.Image;
  /** Dolna krawędź karty, gdy jest na ekranie; inaczej 0 — żeby inny komunikat na środku nie wszedł na nią. */
  bottom = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const { iconScale, chipScale } = L.modifierCard;
    this.frame = scene.add.graphics();
    this.icon = scene.add.image(0, 0, FLOOR_MODIFIER_ICONS.key, 0).setOrigin(0).setScale(iconScale).setVisible(false);
    this.title = uiText(scene, 0, 0, '', { size: 2, color: C.gold }).setVisible(false);
    this.line = uiText(scene, 0, 0, '', { size: 2, color: C.text }).setVisible(false);
    this.chip = scene.add.image(0, 0, FLOOR_MODIFIER_ICONS.key, 0).setOrigin(0).setScale(chipScale).setVisible(false);
  }

  /**
   * Rysuje kartę i ikonę. `elapsedMs` — od wejścia na piętro; (`chipX`, `chipY`) — miejsce małej ikony.
   * Zwraca wysokość zajętą pod przedmiotami (0, gdy ikony nie ma).
   */
  update(modifier: HudFloorModifier | null, elapsedMs: number, chipX: number, chipY: number): number {
    const phase = modifier ? cardPhase(elapsedMs, L.modifierCard) : null;
    this.frame.clear();
    this.bottom = phase ? L.modifierCard.top + L.modifierCard.height : 0;
    for (const part of [this.icon, this.title, this.line]) part.setVisible(phase !== null);
    if (!modifier) {
      this.chip.setVisible(false);
      return 0;
    }
    const index = FLOOR_MODIFIER_ICONS.order.indexOf(modifier.id);
    if (phase) this.drawCard(modifier, index, phase.alpha, phase.shift);
    // Ikona pod przedmiotami: dopiero gdy karta zjeżdża, żeby nie było dwóch naraz.
    const settled = !phase || elapsedMs >= L.modifierCard.inMs + L.modifierCard.holdMs;
    this.chip.setVisible(settled).setFrame(index).setPosition(chipX, chipY);
    return settled ? this.chip.displayHeight + 4 : 0;
  }

  private drawCard(modifier: HudFloorModifier, index: number, alpha: number, shift: number): void {
    const { top, height, pad, slidePx, titleCapY, lineCapY, fillAlpha } = L.modifierCard;
    this.title.setText(modifier.name);
    this.line.setText(modifier.short);
    this.icon.setFrame(index);
    const textX = pad + this.icon.displayWidth + pad;
    const width = Math.ceil(textX + Math.max(this.title.width, this.line.width) + pad);
    const x = Math.round((this.scene.scale.width - width) / 2);
    const y = Math.round(top - shift * slidePx);
    drawFrame(this.frame, x, y, width, height, { fillAlpha, bevel: null, rivets: P.gold });
    this.frame.setAlpha(alpha);
    this.icon.setPosition(x + pad, y + Math.round((height - this.icon.displayHeight) / 2)).setAlpha(alpha);
    // Napisy ustawiane po wersalikach: nad nimi w teksturze jest obrys i trzy wiersze na akcenty.
    const capTop = 1 - FONT_TOP_ROW * this.title.fontSize;
    this.title.setPosition(x + textX, y + titleCapY - capTop).setAlpha(alpha);
    this.line.setPosition(x + textX, y + lineCapY - capTop).setAlpha(alpha);
  }
}
