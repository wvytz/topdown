import Phaser from 'phaser';
import type { AmbientProfile } from '@/config/lightingConfig';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import { buildLightStamp, lightTouchesView, overlayOrigin, playerLightStrength, pointLightStrength } from '@/systems/lighting';
import { stampTexture } from '@/effects/lightTextures';

/** Światło punktowe w świecie (pochodnia); promień zmienia się przy migotaniu. */
export interface PointLight {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Zapas (px świata) ponad kadr: kamera z lerp przesuwa się w jednej klatce o mniej niż tyle. */
const MARGIN = 24;

/**
 * Mrok i światła w jednej warstwie: co klatkę wypełniamy ją pełnym mrokiem w kolorze palety
 * i „wycieramy” (ERASE) stemple świateł — gracza i pochodni. Warstwa jest w rozdzielczości świata
 * i zakotwiczona w świecie (pełne piksele). Światło przechodzi płynnie (krok 28a), bez pasm.
 * Składana po fizyce (POST_UPDATE), żeby światło nie zostawało klatkę za graczem.
 */
export class LightingOverlay {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly halfW: number;
  private readonly halfH: number;
  private readonly playerKey: string;
  private readonly playerHalf: number;
  /** Mrok zasadzki (krok 49): druga warstwa ciemności z małym kręgiem światła gracza, siła 0..1. */
  private dread = 0;
  /** Krok U8a: kilka źródeł mroku (zasadzka, wydarzenia w pokojach) — działa najsilniejsze. */
  private readonly dreadSources = new Map<string, number>();
  private dreadLayer: { readonly rt: Phaser.GameObjects.RenderTexture; readonly key: string; readonly half: number; readonly darkness: number } | null =
    null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly profile: AmbientProfile,
    private readonly ambientColor: number,
    /** Czy pochodnie rozświetlają mrok (przy modyfikatorze „Mrok” nie — tam to mechanika piętra). */
    private readonly torchesLightUp: boolean,
  ) {
    this.halfW = Math.ceil(GAME_WIDTH / (2 * CAMERA_CONFIG.zoom)) + MARGIN;
    this.halfH = Math.ceil(GAME_HEIGHT / (2 * CAMERA_CONFIG.zoom)) + MARGIN;
    this.rt = scene.add.renderTexture(0, 0, this.halfW * 2, this.halfH * 2).setOrigin(0).setDepth(RENDER_DEPTH.darkness);
    const { fullLightRadius, edgeRadius, maxDarkness } = profile;
    this.playerKey = stampTexture(
      scene,
      `light-player-${fullLightRadius}-${edgeRadius}-${maxDarkness}`,
      () => buildLightStamp(edgeRadius, (d) => playerLightStrength(d, profile)),
      0xffffff,
    );
    this.playerHalf = Math.ceil(edgeRadius);
  }

  /**
   * Przyciemnienie zasadzki: nad zwykłym mrokiem druga warstwa w profilu `profile` (mały krąg światła gracza),
   * z siłą `level` 0..1 — przejście płynne, pochodnie jej nie rozjaśniają. `source` (krok U8a) — kto zaciemnia;
   * przy kilku naraz działa najsilniejszy, a warstwa zostaje w profilu pierwszego.
   */
  setDread(level: number, profile: AmbientProfile, source = 'ambush'): void {
    this.dreadSources.set(source, Math.min(1, Math.max(0, level)));
    this.dread = Math.max(0, ...this.dreadSources.values());
    if (this.dread > 0 && !this.dreadLayer) {
      const rt = this.scene.add.renderTexture(0, 0, this.halfW * 2, this.halfH * 2).setOrigin(0).setDepth(RENDER_DEPTH.darkness + 0.01);
      const key = stampTexture(
        this.scene,
        `light-player-${profile.fullLightRadius}-${profile.edgeRadius}-${profile.maxDarkness}`,
        () => buildLightStamp(profile.edgeRadius, (d) => playerLightStrength(d, profile)),
        0xffffff,
      );
      this.dreadLayer = { rt, key, half: Math.ceil(profile.edgeRadius), darkness: profile.maxDarkness };
    }
  }

  /**
   * `players` — bohaterowie z własnym kręgiem światła (co-op, etap C2: dwóch; solo — jeden).
   * `flares` — światło ognia walki (krok 144): rozjaśnia mrok zawsze, także przy „Mroku”, bo trwa chwilę.
   * `dynamic` — światła pocisków, magii i wybuchów (krok U3): jak `flares`, a do tego przebijają mrok zasadzki.
   */
  render(
    players: readonly { readonly x: number; readonly y: number }[],
    lights: readonly PointLight[],
    flares: readonly PointLight[] = [],
    dynamic: readonly PointLight[] = [],
  ): void {
    // Warstwa trzyma się kadru kamery (przycięta do granic świata jak kamera), a nie środka bohatera.
    const camera = this.scene.cameras.main;
    const view = { x: camera.worldView.centerX, y: camera.worldView.centerY };
    const { x: ox, y: oy } = overlayOrigin(view, { x: this.halfW, y: this.halfH }, camera.getBounds());
    const rt = this.rt;
    rt.setPosition(ox, oy);
    rt.clear();
    rt.fill(this.ambientColor, this.profile.maxDarkness);
    this.renderDread(players, dynamic, ox, oy);
    // Krok 233: wszystkie światła jednym wycięciem. Każde osobne `erase` to osobny bufor i przejście karty graficznej
    // (kilkanaście–kilkadziesiąt na klatkę) — na telefonie właśnie to przycinało. Obraz wychodzi ten sam.
    rt.beginDraw();
    for (const player of players) {
      rt.batchDrawFrame(this.playerKey, undefined, Math.round(player.x) - ox - this.playerHalf, Math.round(player.y) - oy - this.playerHalf);
    }
    const area = { x: ox, y: oy, width: this.halfW * 2, height: this.halfH * 2 };
    for (const light of this.torchesLightUp ? [...lights, ...flares, ...dynamic] : [...flares, ...dynamic]) {
      if (!lightTouchesView(light, light.radius, area)) continue;
      this.stampLight(rt, light, ox, oy);
    }
    rt.endDraw(true);
  }

  /** Obszar warstwy mroku w świecie (kadr z zapasem) — światła dynamiczne wybierane są tylko w nim. */
  get area(): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } {
    const camera = this.scene.cameras.main;
    const view = { x: camera.worldView.centerX, y: camera.worldView.centerY };
    const { x, y } = overlayOrigin(view, { x: this.halfW, y: this.halfH }, camera.getBounds());
    return { x, y, width: this.halfW * 2, height: this.halfH * 2 };
  }

  /** Stempel światła w otwartym rysowaniu warstwy (między `beginDraw` a `endDraw(true)`). */
  private stampLight(rt: Phaser.GameObjects.RenderTexture, light: PointLight, ox: number, oy: number): void {
    const half = Math.ceil(light.radius);
    rt.batchDrawFrame(torchLightKey(this.scene, light.radius), undefined, Math.round(light.x) - ox - half, Math.round(light.y) - oy - half);
  }

  /**
   * Warstwa mroku zasadzki: w tym samym miejscu co główna, ciemność × siła, wytarte kręgi bohaterów
   * i (krok U3) światła pocisków — strzały w Zaduchu są czytelne. Na Niskiej `dynamic` jest puste.
   */
  private renderDread(
    players: readonly { readonly x: number; readonly y: number }[],
    dynamic: readonly PointLight[],
    ox: number,
    oy: number,
  ): void {
    const layer = this.dreadLayer;
    if (!layer) return;
    layer.rt.setVisible(this.dread > 0);
    if (this.dread <= 0) return;
    layer.rt.setPosition(ox, oy);
    layer.rt.clear();
    layer.rt.fill(this.ambientColor, layer.darkness * this.dread);
    layer.rt.beginDraw();
    for (const player of players) {
      layer.rt.batchDrawFrame(layer.key, undefined, Math.round(player.x) - ox - layer.half, Math.round(player.y) - oy - layer.half);
    }
    for (const light of dynamic) this.stampLight(layer.rt, light, ox, oy);
    layer.rt.endDraw(true);
  }
}

/** Stempel światła pochodni o danym promieniu (biały — do wycierania mroku i, z odcieniem, do poświaty). */
export function torchLightKey(scene: Phaser.Scene, radius: number): string {
  return stampTexture(scene, `light-torch-${radius}`, () => buildLightStamp(radius, (d) => pointLightStrength(d, radius)), 0xffffff);
}
