import type Phaser from 'phaser';
import { MINIMAP_CONFIG } from '@/config/minimapConfig';
import type { MinimapExplorer } from '@/systems/Minimap';

const TEXTURE = 'hud-minimap-tiles';

const css = (color: number, alpha: number): string => `rgba(${(color >> 16) & 0xff},${(color >> 8) & 0xff},${color & 0xff},${alpha})`;

/**
 * Odkryte kafle minimapy jako jeden obrazek (krok 233). Jako grafika wektorowa odkryte piętro to ok. 3000 prostokątów
 * liczonych przez Phasera od nowa w każdej klatce — gra zwalniała tym bardziej, im dalej się zaszło. Teraz kafle
 * trafiają na płótno tylko po zmianie odkrytego obszaru.
 */
export class MinimapTiles {
  private readonly image: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene) {
    this.image = scene.add.image(0, 0, '__DEFAULT').setOrigin(0).setVisible(false);
  }

  draw(explorer: MinimapExplorer, originX: number, originY: number): void {
    const { width, height, tiles } = explorer.floor;
    const { tilePx, colors, wallAlpha, floorAlpha } = MINIMAP_CONFIG;
    const textures = this.scene.textures;
    const texture = (textures.exists(TEXTURE) ? textures.get(TEXTURE) : textures.createCanvas(TEXTURE, width * tilePx, height * tilePx)) as Phaser.Textures.CanvasTexture;
    if (texture.width !== width * tilePx || texture.height !== height * tilePx) texture.setSize(width * tilePx, height * tilePx);
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, texture.width, texture.height);
    const wallFill = css(colors.wall, wallAlpha);
    const floorFill = css(colors.floor, floorAlpha);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!explorer.isRevealed(x, y)) continue;
        ctx.fillStyle = tiles[y * width + x] === 0 ? wallFill : floorFill;
        ctx.fillRect(x * tilePx, y * tilePx, tilePx, tilePx);
      }
    }
    texture.refresh();
    this.image.setTexture(TEXTURE).setPosition(originX, originY).setVisible(true);
  }

  hide(): void {
    this.image.setVisible(false);
  }
}
