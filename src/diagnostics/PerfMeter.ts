import type Phaser from 'phaser';
import { PERF_CONFIG } from '@/config/perfConfig';
import { QUALITY_NAMES } from '@/config/renderQualityConfig';
import { screenFx } from '@/effects/ScreenFx';
import { FramePacer } from '@/systems/FramePacer';
import { FrameStats } from '@/systems/FrameStats';
import type { FrameSummary } from '@/systems/FrameStats';

/** Scena gry z licznikiem wrogów (bez importu `GameScene`, żeby licznik nie ciągnął całej gry). */
interface SceneWithEnemies {
  readonly enemies?: { readonly aliveCount?: number };
}

export interface PerfSnapshot extends FrameSummary {
  readonly enemies: number;
  readonly objects: number;
}

/**
 * Licznik wydajności `?perf=1` (krok U0): mały napis w rogu — FPS, 95. percentyl odstępu klatek, praca gry w klatce,
 * żywi wrogowie i obiekty sceny. Działa też w wersji produkcyjnej (podgląd na telefonie właściciela).
 * Krok 250: trzecia linia opisuje ekran telefonu (odświeżanie, piksele, układ graficzny) — ze zrzutu widać, co spowalnia.
 * Skrypt `npm run perf` czyta te same liczby przez `window.__perf()`.
 */
export function installPerfMeter(game: Phaser.Game): void {
  const stats = new FrameStats();
  // Odstęp = od początku poprzedniej klatki do początku tej; praca = od początku kroku do końca rysowania.
  let stepStart = 0;
  let prevStart = -1;
  game.events.on('prestep', () => {
    stepStart = performance.now();
  });
  game.events.on('postrender', () => {
    const now = performance.now();
    if (prevStart >= 0) stats.push(stepStart - prevStart, now - stepStart);
    prevStart = stepStart;
  });

  const snapshot = (): PerfSnapshot => {
    let enemies = 0;
    let objects = 0;
    for (const scene of game.scene.getScenes(true)) {
      objects += scene.children?.length ?? 0;
      enemies += (scene as unknown as SceneWithEnemies).enemies?.aliveCount ?? 0;
    }
    return { ...stats.summary(), enemies, objects };
  };
  (window as unknown as { __perf: () => PerfSnapshot; __perfReset: () => void }).__perf = snapshot;
  (window as unknown as { __perfReset: () => void }).__perfReset = () => stats.reset();

  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, {
    position: 'fixed',
    // Krok 250: u góry pośrodku — w lewym dolnym rogu zasłaniał gałkę i przyciski ekranu śmierci na telefonie.
    left: '50%',
    top: '2px',
    transform: 'translateX(-50%)',
    zIndex: '50',
    padding: '2px 6px',
    background: 'rgba(0,0,0,0.6)',
    color: '#d6f5c8',
    font: '10px/1.3 monospace',
    pointerEvents: 'none',
    whiteSpace: 'pre',
  });
  document.body.appendChild(box);
  // Odświeżanie ekranu mierzymy osobno: klatki gry bywają rzadsze (FramePacer).
  const screen = new FramePacer();
  const watch = (time: number): void => {
    screen.tick(time, 0);
    window.requestAnimationFrame(watch);
  };
  window.requestAnimationFrame(watch);
  // Renderer powstaje dopiero przy starcie gry, więc nazwę czytamy przy pierwszym wypisaniu.
  let gpu = '';
  const display = (): string => {
    const period = screen.refreshMs();
    const rect = game.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (!gpu && game.renderer) gpu = gpuName(game);
    return (
      `ekran ${period ? Math.round(1000 / period) : '?'} Hz  ${gpu}\nobraz ${game.canvas.width}×${game.canvas.height} → ` +
      `${Math.round(rect.width * dpr)}×${Math.round(rect.height * dpr)}  jakość ${QUALITY_NAMES[screenFx.quality]}`
    );
  };
  window.setInterval(() => {
    const s = snapshot();
    box.textContent =
      `${s.fps} FPS  p95 ${s.intervalP95} ms  maks ${s.intervalMax} ms\n` +
      `praca ${s.workP50}/${s.workP95} ms  <30FPS ${Math.round(s.jankShare * 100)}%  wrogów ${s.enemies}  obiektów ${s.objects}\n` +
      display();
  }, PERF_CONFIG.refreshMs);
}

/** Nazwa układu graficznego, jeśli przeglądarka ją podaje; bez WebGL „płótno 2D”. */
function gpuName(game: Phaser.Game): string {
  const gl = (game.renderer as Partial<Phaser.Renderer.WebGL.WebGLRenderer>).gl;
  if (!gl) return 'płótno 2D';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  // Chrome owija nazwę w „ANGLE (producent, układ, sterownik)” — wystarczy sam układ.
  return (/^ANGLE \([^,]*, ([^,]+)/.exec(name)?.[1] ?? name).slice(0, 48);
}
