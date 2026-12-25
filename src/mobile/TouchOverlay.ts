import { TOUCH_ARCADE_STYLE, TOUCH_ICON_SHEET, type ArcadeToneId, type TouchIconId } from '@/config/touchConfig';
import { ballSprite, baseSprite, buttonSprite, keySprite, PROGRESS_STEPS, type KeyLook } from '@/mobile/arcadeSprites';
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

/**
 * Warstwa rysunku sterowania dotykowego (krok 141): przezroczyste płótno 2D na całym ekranie, nad grą.
 * Phaser rysuje tylko na swoim płótnie 16:9, a przyciski leżą przy krawędziach ekranu — często w czarnych
 * pasach obok płótna gry. Warstwa nie łapie dotyku (`pointer-events: none`) — dotyk czyta TouchScene.
 */
export class TouchOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private size: ScreenSize = { width: 0, height: 0 };
  private dpr = 1;
  private scale = 1;
  /** Krok 233: co leży na płótnie i co ma leżeć — przerysowujemy tylko różnicę między klatkami. */
  private painted: PaintOp<CanvasImageSource>[] = [];
  private next: PaintOp<CanvasImageSource>[] = [];
  /** Arkusz ikon (krok 228); do czasu wczytania guziki są bez ikon. */
  private readonly icons = new Image();
  /** Próbnik bezpiecznego obszaru (wcięcie, pasek „home” na iPhonie) — padding z `env(safe-area-inset-*)`. */
  private readonly safeProbe: HTMLDivElement;
  private insets = { left: 0, right: 0, bottom: 0 };

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '5' });
    parent.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('TouchOverlay: brak kontekstu 2D.');
    this.ctx = ctx;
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
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    // Zmiana rozmiaru czyści płótno.
    this.painted = [];
  }

  draw(frame: OverlayFrame | null): void {
    this.next = [];
    if (frame) {
      this.scale = frame.scale ?? 1;
      if (frame.restHint) this.drawStick(frame.restHint, 0.35);
      for (const button of frame.buttons) this.drawButton(button);
      for (const key of frame.keys ?? []) this.stamp(keySprite(key), key.x, key.y, this.unit());
      for (const stick of frame.sticks) this.drawStick(stick, 1);
    }
    this.present();
  }

  /**
   * Płótno na cały ekran telefonu to kilka milionów pikseli — czyszczone i rysowane co klatkę przycinało grę (krok 233).
   * Teraz bez zmian nie dzieje się nic, a po zmianie czyścimy tylko miejsca zajęte poprzednio.
   */
  private present(): void {
    const { ctx } = this;
    if (samePaint(this.painted, this.next)) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const op of this.painted) ctx.clearRect(op.x, op.y, op.width, op.height);
    ctx.imageSmoothingEnabled = false;
    for (const op of this.next) {
      ctx.globalAlpha = op.alpha;
      if (op.source) ctx.drawImage(op.image, op.source.x, op.source.y, op.source.width, op.source.height, op.x, op.y, op.width, op.height);
      else ctx.drawImage(op.image, op.x, op.y, op.width, op.height);
    }
    ctx.globalAlpha = 1;
    this.painted = this.next;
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
    this.next.push({ image: sprite, source: null, x: Math.round(x * this.dpr - side / 2), y: Math.round(y * this.dpr - side / 2), width: side, height: side, alpha });
  }

  /** Promień w pikselach guzika dla promienia w px CSS. */
  private artRadius(radius: number, unit: number): number {
    return Math.max(6, Math.round((radius * this.dpr) / unit));
  }

  private drawButton(button: OverlayButton): void {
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
    this.next.push({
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
  private drawStick(stick: OverlayStick, alpha: number): void {
    const unit = this.unit();
    this.stamp(baseSprite(this.artRadius(stick.radius, unit)), stick.originX, stick.originY, unit, alpha);
    this.stamp(ballSprite(this.artRadius(stick.radius * 0.42, unit)), stick.knobX, stick.knobY, unit, alpha);
  }
}
