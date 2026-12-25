import type Phaser from 'phaser';
import { TILE_SIZE } from '@/config/gameConfig';
import { TILESET_EXTRUDE_PX } from '@/config/tilesetConfig';
import type { TilesetAsset } from '@/config/tilesetConfig';
import { extrudePlan } from '@/systems/tileExtrude';

/**
 * Podmienia załadowany arkusz kafli na wersję z obwódką (krok 250, `systems/tileExtrude.ts`) — pod tymi samymi
 * kluczami, więc kafle mapy i klatki sprite'ów (pochodnie, ślady walki) czytają już arkusz bez szwów.
 */
export function extrudeTilesetTextures(scene: Phaser.Scene, asset: TilesetAsset): void {
  const textures = scene.textures;
  const texture = textures.get(asset.imageKey);
  // Kilka biomów może dzielić arkusz — drugie przejście zepsułoby układ klatek.
  if ((texture.customData as { extruded?: boolean }).extruded) return;
  const source = texture.getSourceImage() as HTMLImageElement;
  const plan = extrudePlan(source.width, source.height, TILE_SIZE, TILESET_EXTRUDE_PX);
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.imageSmoothingEnabled = false;
  for (const c of plan.copies) context.drawImage(source, c.sx, c.sy, c.sw, c.sh, c.dx, c.dy, c.dw, c.dh);

  textures.remove(asset.imageKey);
  const extruded = textures.addCanvas(asset.imageKey, canvas);
  if (extruded) (extruded.customData as { extruded?: boolean }).extruded = true;
  textures.remove(asset.sheetKey);
  textures.addSpriteSheet(asset.sheetKey, canvas as unknown as HTMLImageElement, {
    frameWidth: TILE_SIZE,
    frameHeight: TILE_SIZE,
    margin: TILESET_EXTRUDE_PX,
    spacing: 2 * TILESET_EXTRUDE_PX,
  });
}
