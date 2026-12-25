import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { COMBO_VISUAL } from '@/config/coopConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import { drawBurstRing } from '@/effects/EvolutionEffects';
import { uiText } from '@/ui/UiText';

/** Błysk łączonego ataku (krok 248, co-op): pierścień, gwiazda promieni, napis i dźwięk. Tylko obraz. */
export function comboFlash(scene: Phaser.Scene, at: Vector2, radius: number): void {
  const v = COMBO_VISUAL;
  const size = radius + v.ringPaddingPx;
  drawBurstRing(scene, at, size, v.color);
  const star = scene.add.graphics({ x: at.x, y: at.y }).setDepth(RENDER_DEPTH.slash);
  star.lineStyle(2, v.core, 1);
  for (let i = 0; i < v.rays; i++) {
    const angle = (Math.PI * 2 * i) / v.rays + Math.PI / v.rays;
    star.lineBetween(Math.cos(angle) * size * 0.6, Math.sin(angle) * size * 0.6, Math.cos(angle) * size * 1.6, Math.sin(angle) * size * 1.6);
  }
  scene.tweens.add({ targets: star, alpha: 0, scale: 1.35, duration: v.flashMs, ease: 'Quad.easeOut', onComplete: () => star.destroy() });
  const label = uiText(scene, at.x, at.y - radius - 14, 'COMBO!', { color: v.textColor, size: 1 })
    .setOrigin(0.5)
    .setDepth(RENDER_DEPTH.worldText);
  scene.tweens.add({ targets: label, y: label.y - 16, alpha: 0, delay: 200, duration: 450, onComplete: () => label.destroy() });
  sound.play(SoundCue.Combo, at);
}
