import Phaser from 'phaser';
import { RENDER_QUALITY_CONFIG } from '@/config/renderQualityConfig';
import { SizePool } from '@/systems/SizePool';

/**
 * Krok 233 (przycinanie na telefonie i w co-opie): Phaser rysuje do warstw `RenderTexture` przez jeden wspólny bufor
 * pośredni i **zmienia jego rozmiar** na rozmiar warstwy. Warstwy mroku i ognia mają różne rozmiary, więc z płomieniami
 * na posadzce karta graficzna co klatkę kasowała i tworzyła teksturę i bufor dwa razy. Tu każdy rozmiar dostaje własny,
 * trwały bufor. Korzysta z `beginCapture`/`endCapture` Phasera 3.90; w trybie Canvas nic nie robi.
 */
export function installCaptureTargets(game: Phaser.Game): void {
  const renderer = game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const gl = renderer as Phaser.Renderer.WebGL.WebGLRenderer & { renderTarget: Phaser.Renderer.WebGL.RenderTarget };
  const pool = new SizePool<Phaser.Renderer.WebGL.RenderTarget>(
    (width, height) => new Phaser.Renderer.WebGL.RenderTarget(gl, width, height, 1, 0, true, true),
    (target) => target.destroy(),
    RENDER_QUALITY_CONFIG.captureTargets,
  );
  const begin = gl.beginCapture.bind(gl);
  const end = gl.endCapture.bind(gl);
  let shared = gl.renderTarget;
  gl.beginCapture = (width = gl.width, height = gl.height) => {
    shared = gl.renderTarget;
    gl.renderTarget = pool.get(width, height);
    begin(width, height);
  };
  gl.endCapture = () => {
    const target = end();
    gl.renderTarget = shared;
    return target;
  };
}
