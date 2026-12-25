import type Phaser from 'phaser';
import { SoundCue, sound } from '@/audio/SoundBoard';
import { TWIN_SHIELD_VISUAL } from '@/config/coopConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import { drawBurstRing } from '@/effects/EvolutionEffects';
import { uiText } from '@/ui/UiText';

/** Krótki napis nad elitą z parą tarcz (krok 249): „druga strona” albo „tarcze pękły”. */
export function twinShieldText(scene: Phaser.Scene, at: Vector2, radius: number, text: string): void {
  const label = uiText(scene, at.x, at.y + radius + 8, text, { color: TWIN_SHIELD_VISUAL.textColor })
    .setOrigin(0.5)
    .setDepth(RENDER_DEPTH.worldText);
  scene.tweens.add({ targets: label, y: label.y + 10, alpha: 0, delay: 500, duration: 500, onComplete: () => label.destroy() });
}

/** Obie tarcze pękają: pierścień, odłamki w obie strony, napis i dźwięk. Tylko obraz. */
export function twinShieldBreak(scene: Phaser.Scene, at: Vector2, radius: number): void {
  const v = TWIN_SHIELD_VISUAL;
  drawBurstRing(scene, at, radius + v.gap + 6, v.breakColor);
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI * 2 * i) / 8;
    const r = radius + v.gap;
    const shard = scene.add.rectangle(at.x + Math.cos(angle) * r, at.y + Math.sin(angle) * r, 3, 3, v.idleColor).setDepth(RENDER_DEPTH.slash);
    scene.tweens.add({
      targets: shard,
      x: at.x + Math.cos(angle) * r * 2.2,
      y: at.y + Math.sin(angle) * r * 2.2,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => shard.destroy(),
    });
  }
  twinShieldText(scene, at, radius, v.breakText);
  sound.play(SoundCue.Impact, at);
}
