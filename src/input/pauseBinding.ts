import Phaser from 'phaser';
import { PAUSE_CONFIG } from '@/config/pauseConfig';
import { MenuCommand } from '@/systems/gamepadInput';
import { bindPadMenu } from '@/input/PadMenuInput';

/**
 * Pauza w próbach pod piętrem (krok 254): piętro wtedy śpi i nie słyszy klawiszy ani pada, więc Esc, P i Start
 * musi przyjąć scena, w którą gracz gra, i przekazać do piętra.
 */
export function bindPause(scene: Phaser.Scene, onPause: () => void): void {
  for (const key of PAUSE_CONFIG.keys) {
    scene.input.keyboard?.on(`keydown-${key}`, (event: KeyboardEvent) => {
      if (!event.repeat) onPause();
    });
  }
  bindPadMenu(scene, (command) => {
    if (command === MenuCommand.Pause) onPause();
  });
}
