import type Phaser from 'phaser';
import type { StatusId } from '@/core/statusIconTypes';
import { STATUS_CATEGORIES, STATUS_ICONS, STATUS_ICON_VISUAL } from '@/config/statusIconConfig';

/**
 * Tekstura ikony statusu (krok 238), rysowana z siatki znaków. `active` — efekt działający teraz na bohatera:
 * tło w barwie statusu i ciemny znak (żeby nie mylił się z umiejętnością z przedmiotu).
 */
export function statusBadgeTexture(scene: Phaser.Scene, id: StatusId, active = false): string {
  const key = `tex-status-${id}${active ? '-active' : ''}`;
  if (scene.textures.exists(key)) return key;
  const { size, glyph, background, shade } = STATUS_ICON_VISUAL;
  const icon = STATUS_ICONS[id];
  const texture = scene.textures.createCanvas(key, size, size);
  const ctx = texture?.getContext();
  if (!texture || !ctx) throw new Error('statusBadges: nie udało się utworzyć tekstury ikony.');
  const css = (color: number, k = 1): string =>
    `rgb(${[16, 8, 0].map((shift) => Math.round(((color >> shift) & 0xff) * k)).join(',')})`;
  ctx.fillStyle = css(STATUS_CATEGORIES[icon.category].color);
  // Ramka ze ściętymi rogami.
  ctx.fillRect(1, 0, size - 2, size);
  ctx.fillRect(0, 1, size, size - 2);
  ctx.fillStyle = active ? css(icon.color) : css(background);
  ctx.fillRect(1, 1, size - 2, size - 2);
  const margin = (size - glyph) / 2;
  icon.glyph.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === '.') return;
      const k = cell === '+' ? shade : 1;
      ctx.fillStyle = active ? css(background, cell === '+' ? 2 : 1) : css(icon.color, k);
      ctx.fillRect(margin + x, margin + y, 1, 1);
    });
  });
  texture.refresh();
  return key;
}
