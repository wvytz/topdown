import Phaser from 'phaser';
import { RENDER_CULL_MARGIN_PX } from '@/config/perfConfig';
import { areaInView } from '@/systems/viewCull';
import type { Area } from '@/systems/viewCull';

/**
 * Krok 233: Phaser nie pomija grafik wektorowych spoza kadru — rysowana komnata próby (tysiące prostokątów) kosztowała
 * w każdej klatce, także z drugiego końca piętra. Gdy `area` wypada z kadru, kamera przestaje je rysować (filtr kamery,
 * więc `setVisible` widoku działa dalej po swojemu). Sama logika próby działa bez zmian.
 */
export function cullWhenOffscreen(scene: Phaser.Scene, objects: readonly Phaser.GameObjects.GameObject[], area: Area): void {
  let hidden = false;
  const apply = (): void => {
    const camera = scene.cameras.main;
    const next = !areaInView(area, camera.worldView, RENDER_CULL_MARGIN_PX);
    if (next === hidden) return;
    hidden = next;
    for (const object of objects) object.cameraFilter = next ? object.cameraFilter | camera.id : object.cameraFilter & ~camera.id;
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, apply);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, apply));
}
