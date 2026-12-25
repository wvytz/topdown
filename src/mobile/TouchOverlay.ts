import { TOUCH_ARCADE_STYLE, TOUCH_ICON_SHEET, type ArcadeToneId, type TouchIconId } from '@/config/touchConfig';
import { ballSprite, baseSprite, buttonSprite, keySprite, PROGRESS_STEPS, type KeyLook } from '@/mobile/arcadeSprites';
import { placeLayer } from '@/systems/layerPlacement';
import { samePaint, type PaintOp } from '@/systems/paintOps';
import type { ScreenButton, ScreenSize } from '@/systems/touchLayout';

/** Gałka do narysowania: środek, pozycja gałki pod kciukiem i promień (px CSS). */
export interface OverlayStick {
  readonly originX: number;
  readonly originY: number;
  readonly knobX: number;
  readonly knobY: number;
  readonly radius: number;
}

export interface OverlayButton extends ScreenButton {
  readonly icon: TouchIconId;
  /** Barwa czaszy (krok 228). */
  readonly tone: ArcadeToneId;
  readonly state: 'idle' | 'active' | 'ready';
  /** Główne kółko ataku ma grubszy pierścień. */
  readonly primary?: boolean;
  /** Ładowanie 0..1 (zryw, ultimate): przygaszona ikona i złoty łuk na pierścieniu; 1 albo brak — gotowy. */
  readonly progress?: number | undefined;
}

/** Kwadratowy klawisz (pauza, AUTO — krok 251): środek w px CSS i wygląd. */
export interface OverlayKey extends ScreenButton, KeyLook {}

export interface OverlayFrame {
  readonly keys?: readonly OverlayKey[];
  readonly buttons: readonly OverlayButton[];
  readonly sticks: readonly OverlayStick[];
  /** Blada podpowiedź gałki ruchu, gdy kciuk jej nie trzyma. */
  readonly restHint: OverlayStick | null;
  /** Skala sterowania do ekranu (krok U12b): piksele guzików rosną razem z kółkami. */
  readonly scale?: number;
}

/** Płótno jednego elementu sterowania (guzik, klawisz, gniazdo gałki, kulka) i to, co na nim leży. */
interface Layer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  ops: readonly PaintOp<CanvasImageSource>[];
  x: number;
  y: number;
  z: number;
  shown: boolean;
}

/**
 * Warstwa rysunku sterowania dotykowego (krok 141): przezroczyste płótna 2D nad grą. Phaser rysuje tylko na swoim
 * płótnie 16:9, a przyciski leżą przy krawędziach ekranu — często w czarnych pasach obok płótna gry. Warstwa nie
 * łapie dotyku (`pointer-events: none`) — dotyk czyta TouchScene. Od kroku 252 każdy element ma własne małe płótno,
 * przesuwane przez CSS: jedno płótno na cały ekran telefon wysyłał do karty graficznej od nowa przy każdym ruchu gałki.
 */
export class TouchOverlay {
  private readonly root: HTMLDivElement;
  private readonly layers = new Map<string, Layer>();
  private size: ScreenSize = { width: 0, height: 0 };
  private dpr = 1;
  private scale = 1;
  /** Stemple bieżącej klatki według elementu, w kolejności rysowania (w px urządzenia). */
  private next = new Map<string, PaintOp<CanvasImageSource>[]>();
  private current: PaintOp<CanvasImageSource>[] = [];
  /** Arkusz ikon (krok 228); do czasu wczytania guziki są bez ikon. */
  private readonly icons = new Image();
  /** Próbnik bezpiecznego obszaru (wcięcie, pasek „home” na iPhonie) — padding z `env(safe-area-inset-*)`. */
  private readonly safeProbe: HTMLDivElement;
  private insets = { left: 0, right: 0, bottom: 0 };

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    // Wnętrze liczone w pikselach urządzenia i zmniejszone o dpr: każdy piksel płótna trafia w jeden piksel ekranu.
    Object.assign(this.root.style, { position: 'fixed', left: '0', top: '0', overflow: 'hidden', transformOrigin: '0 0', pointerEvents: 'none', zIndex: '5' });
    parent.appendChild(this.root);
    this.icons.src = TOUCH_ICON_SHEET.url;
    this.safeProbe = document.createElement('div');
    Object.assign(this.safeProbe.style, {
      position: 'fixed',
      visibility: 'hidden',
      pointerEvents: 'none',
      paddingLeft: 'env(safe-area-inset-left)',
      paddingRight: 'env(safe-area-inset-right)',
      paddingBottom: 'env(safe-area-inset-bottom)',
    });
    parent.appendChild(this.safeProbe);
  }

  /** Wcięcia bezpiecznego obszaru (px CSS): przyciski i gałka nie wchodzą pod wcięcie ekranu ani pasek „home”. */
  get safeArea(): { readonly left: number; readonly right: number; readonly bottom: number } {
    return this.insets;
  }

  /** Rozmiar warstwy w pikselach CSS (= rozmiar strony). */
  get screen(): ScreenSize {
    return this.size;
  }

  /** Dopasowanie do ekranu (obrót, pasek adresu) — wywoływać co klatkę, tanie, gdy nic się nie zmieniło. */
  fit(width: number, height: number): void {
    const dpr = window.devicePixelRatio || 1;
    if (width === this.size.width && height === this.size.height && dpr === this.dpr) return;
    const style = getComputedStyle(this.safeProbe);
    this.insets = { left: parseFloat(style.paddingLeft) || 0, right: parseFloat(style.paddingRight) || 0, bottom: parseFloat(style.paddingBottom) || 0 };
    this.size = { width, height };
    this.dpr = dpr;
    // Inny ekran to inne rozmiary w CSS — płótna powstaną od nowa.
    this.root.replaceChildren();
    this.layers.clear();
    this.root.style.width = `${Math.round(width * dpr)}px`;
    this.root.style.height = `${Math.round(height * dpr)}px`;
    this.root.style.transform = `scale(${1 / dpr})`;
  }

  draw(frame: OverlayFrame | null): void {
    this.next = new Map();
    if (frame) {
      this.scale = frame.scale ?? 1;
      if (frame.restHint) this.drawStick('hint', frame.restHint, 0.35);
      frame.buttons.forEach((button, i) => this.drawButton(`button-${i}`, button));
      (frame.keys ?? []).forEach((key, i) => {
        this.element(`key-${i}`);
        this.stamp(keySprite(key), key.x, key.y, this.unit());
      });
      frame.sticks.forEach((stick, i) => this.drawStick(`stick-${i}`, stick, 1));
    }
    this.present();
  }

  /** Kolejne stemple należą do elementu `id`. */
  private element(id: string): void {
    this.current = [];
    this.next.set(id, this.current);
  }

  /** Przesunięcie płótna nic nie kosztuje; rysujemy tylko te, których rysunek się zmienił (krok 233). */
  private present(): void {
    let z = 0;
    for (const [id, ops] of this.next) {
      const placement = placeLayer(ops);
      const layer = this.layers.get(id) ?? this.createLayer(id);
      const { canvas, ctx } = layer;
      const resized = canvas.width !== placement.width || canvas.height !== placement.height;
      if (resized) {
        // Zmiana rozmiaru czyści płótno.
        canvas.width = placement.width;
        canvas.height = placement.height;
      }
      if (resized || !samePaint(layer.ops, placement.ops)) {
        if (!resized) ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        for (const op of placement.ops) {
          ctx.globalAlpha = op.alpha;
          if (op.source) ctx.drawImage(op.image, op.source.x, op.source.y, op.source.width, op.source.height, op.x, op.y, op.width, op.height);
          else ctx.drawImage(op.image, op.x, op.y, op.width, op.height);
        }
        layer.ops = placement.ops;
      }
      if (placement.x !== layer.x || placement.y !== layer.y) {
        layer.x = placement.x;
        layer.y = placement.y;
        canvas.style.transform = `translate3d(${placement.x}px, ${placement.y}px, 0)`;
      }
      if (layer.z !== z) {
        layer.z = z;
        canvas.style.zIndex = String(z);
      }
      if (!layer.shown) {
        layer.shown = true;
        canvas.style.display = '';
      }
      z++;
    }
    for (const [id, layer] of this.layers) {
      if (!layer.shown || this.next.has(id)) continue;
      layer.shown = false;
      layer.canvas.style.display = 'none';
    }
  }

  private createLayer(id: string): Layer {
    const canvas = document.createElement('canvas');
    canvas.width = 0;
    canvas.height = 0;
    canvas.dataset.touch = id;
    Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', willChange: 'transform', imageRendering: 'pixelated' });
    this.root.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('TouchOverlay: brak kontekstu 2D.');
    const layer: Layer = { canvas, ctx, ops: [], x: NaN, y: NaN, z: -1, shown: true };
    this.layers.set(id, layer);
    return layer;
  }

  /** Bok jednego piksela guzika w pikselach urządzenia. */
  private unit(scale = this.scale): number {
    return Math.max(2, Math.round(TOUCH_ARCADE_STYLE.pixel * scale * this.dpr));
  }

  /** Bok klawisza (px CSS), tak jak będzie narysowany — strefa dotyku idzie za rysunkiem. */
  keySide(art: number, scale: number): number {
    return (art * this.unit(scale)) / this.dpr;
  }

  /** Płótno z guzikiem powiększone tak, żeby środek trafił w (x, y) podane w px CSS. */
  private stamp(sprite: HTMLCanvasElement, x: number, y: number, unit: number, alpha = 1): void {
    const side = sprite.width * unit;
    this.current.push({ image: sprite, source: null, x: Math.round(x * this.dpr - side / 2), y: Math.round(y * this.dpr - side / 2), width: side, height: side, alpha });
  }

  /** Promień w pikselach guzika dla promienia w px CSS. */
  private artRadius(radius: number, unit: number): number {
    return Math.max(6, Math.round((radius * this.dpr) / unit));
  }

  private drawButton(id: string, button: OverlayButton): void {
    this.element(id);
    const unit = this.unit();
    const radius = this.artRadius(button.radius, unit);
    const charging = button.progress !== undefined && button.progress < 1;
    const pressed = button.state === 'active';
    const blink = button.state === 'ready' && Math.floor(performance.now() / TOUCH_ARCADE_STYLE.readyBlinkMs) % 2 === 1;
    const sprite = buttonSprite({
      radius,
      tone: button.state === 'ready' ? 'ready' : button.tone,
      pressed: pressed || blink,
      primary: button.primary ?? false,
      progress: charging ? Math.round(Math.max(0, button.progress ?? 0) * PROGRESS_STEPS) : null,
    });
    this.stamp(sprite, button.x, button.y, unit);
    if (!this.icons.complete || this.icons.naturalWidth === 0) return;
    const { cell, order } = TOUCH_ICON_SHEET;
    const side = cell * unit;
    const drop = pressed ? unit : 0;
    this.current.push({
      image: this.icons,
      source: { x: order.indexOf(button.icon) * cell, y: 0, width: cell, height: cell },
      x: Math.round(button.x * this.dpr - side / 2),
      y: Math.round(button.y * this.dpr - side / 2) + drop,
      width: side,
      height: side,
      alpha: charging ? TOUCH_ARCADE_STYLE.chargingIconAlpha : 1,
    });
  }

  /** Joystick: gniazdo i czerwona kulka pod kciukiem; `alpha` < 1 — blada podpowiedź. */
  private drawStick(id: string, stick: OverlayStick, alpha: number): void {
    const unit = this.unit();
    this.element(`${id}-base`);
    this.stamp(baseSprite(this.artRadius(stick.radius, unit)), stick.originX, stick.originY, unit, alpha);
    this.element(`${id}-knob`);
    this.stamp(ballSprite(this.artRadius(stick.radius * 0.42, unit)), stick.knobX, stick.knobY, unit, alpha);
  }
}
