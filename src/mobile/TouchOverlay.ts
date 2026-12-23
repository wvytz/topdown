import { TOUCH_ARCADE_STYLE, TOUCH_ICON_SHEET, type ArcadeToneId, type TouchIconId } from '@/config/touchConfig';
import { ballSprite, baseSprite, buttonSprite, PROGRESS_STEPS } from '@/mobile/arcadeSprites';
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

export interface OverlayFrame {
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
  private empty = true;
  private scale = 1;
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
    this.empty = false;
  }

  draw(frame: OverlayFrame | null): void {
    const { ctx } = this;
    if (!frame) {
      if (this.empty) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.empty = true;
      return;
    }
    this.empty = false;
    this.scale = frame.scale ?? 1;
    // Guziki liczone w pikselach urządzenia: piksele czaszy i ikony są równe i ostre.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    if (frame.restHint) this.drawStick(frame.restHint, 0.35);
    for (const button of frame.buttons) this.drawButton(button);
    for (const stick of frame.sticks) this.drawStick(stick, 1);
  }

  /** Bok jednego piksela guzika w pikselach urządzenia. */
  private unit(): number {
    return Math.max(2, Math.round(TOUCH_ARCADE_STYLE.pixel * this.scale * this.dpr));
  }

  /** Płótno z guzikiem powiększone tak, żeby środek trafił w (x, y) podane w px CSS. */
  private stamp(sprite: HTMLCanvasElement, x: number, y: number, unit: number): void {
    const side = sprite.width * unit;
    this.ctx.drawImage(sprite, Math.round(x * this.dpr - side / 2), Math.round(y * this.dpr - side / 2), side, side);
  }

  /** Promień w pikselach guzika dla promienia w px CSS. */
  private artRadius(radius: number, unit: number): number {
    return Math.max(6, Math.round((radius * this.dpr) / unit));
  }

  private drawButton(button: OverlayButton): void {
    const { ctx } = this;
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
    ctx.globalAlpha = charging ? TOUCH_ARCADE_STYLE.chargingIconAlpha : 1;
    ctx.drawImage(this.icons, order.indexOf(button.icon) * cell, 0, cell, cell, Math.round(button.x * this.dpr - side / 2), Math.round(button.y * this.dpr - side / 2) + drop, side, side);
    ctx.globalAlpha = 1;
  }

  /** Joystick: gniazdo i czerwona kulka pod kciukiem; `alpha` < 1 — blada podpowiedź. */
  private drawStick(stick: OverlayStick, alpha: number): void {
    const { ctx } = this;
    const unit = this.unit();
    ctx.globalAlpha = alpha;
    this.stamp(baseSprite(this.artRadius(stick.radius, unit)), stick.originX, stick.originY, unit);
    this.stamp(ballSprite(this.artRadius(stick.radius * 0.42, unit)), stick.knobX, stick.knobY, unit);
    ctx.globalAlpha = 1;
  }
}
