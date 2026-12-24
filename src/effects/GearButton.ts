import Phaser from 'phaser';
import { GEAR_BUTTON, SPEAKER_BUTTON } from '@/config/audioConfig';
import { MENU_PALETTE } from '@/config/menuConfig';
import { UiText, uiText } from '@/ui/UiText';

/** Zębatka: liczba zębów oraz promienie (px płótna). */
const TEETH = 8;
const BODY_RADIUS = 8;
const TOOTH_RADIUS = 11.5;
const TOOTH_HALF_ANGLE = 0.2;
const HOLE_RADIUS = 3.5;

/**
 * Zębatka „Sterowanie” w menu głównym (krok 236), obok głośnika i w tym samym kształcie.
 * Scena decyduje, co robi najechanie i kliknięcie; `setSelected` pokazuje, że kursor stoi na zębatce.
 */
export class GearButton {
  private readonly icon: Phaser.GameObjects.Graphics;
  private readonly label: UiText;
  private selected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, onHover: () => void, onPress: () => void) {
    const radius = SPEAKER_BUTTON.radius;
    this.icon = scene.add.graphics({ x, y });
    // Podpis po lewej — pod spodem pokazuje się podpis głośnika.
    this.label = uiText(scene, x - radius - 8, y, GEAR_BUTTON.label, { color: MENU_PALETTE.itemSelected })
      .setOrigin(1, 0.5)
      .setVisible(false);
    scene.add
      .zone(x, y, radius * 2 + 8, radius * 2 + 8)
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, onHover)
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onPress);
    this.draw();
  }

  setSelected(selected: boolean): void {
    this.selected = selected;
    this.label.setVisible(selected);
    this.draw();
  }

  private draw(): void {
    const { radius, colors: C } = SPEAKER_BUTTON;
    const color = this.selected ? C.hover : C.icon;
    const g = this.icon.clear();
    g.fillStyle(C.fill, C.fillAlpha).fillCircle(0, 0, radius);
    g.lineStyle(2, this.selected ? C.icon : C.border, 1).strokeCircle(0, 0, radius);
    g.fillStyle(color, 1);
    for (let i = 0; i < TEETH; i++) {
      const angle = (i / TEETH) * Math.PI * 2;
      const point = (r: number, offset: number): Phaser.Math.Vector2 =>
        new Phaser.Math.Vector2(Math.cos(angle + offset) * r, Math.sin(angle + offset) * r);
      g.fillPoints(
        [
          point(BODY_RADIUS - 1, -TOOTH_HALF_ANGLE * 1.6),
          point(TOOTH_RADIUS, -TOOTH_HALF_ANGLE),
          point(TOOTH_RADIUS, TOOTH_HALF_ANGLE),
          point(BODY_RADIUS - 1, TOOTH_HALF_ANGLE * 1.6),
        ],
        true,
      );
    }
    g.fillCircle(0, 0, BODY_RADIUS);
    g.fillStyle(C.fill, 1).fillCircle(0, 0, HOLE_RADIUS);
  }
}
