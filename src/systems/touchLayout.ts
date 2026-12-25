/**
 * Układ sterowania dotykowego na ekranie telefonu (krok 141) — czysta geometria.
 * Przyciski walki i gałka ruchu żyją w pikselach CSS ekranu, nie płótna: płótno 16:9 na szerokim telefonie
 * zostawia po bokach czarne pasy, a kciuki leżą przy krawędziach ekranu — tam teraz są przyciski.
 * Rozmiar w pikselach CSS to też stały rozmiar pod kciukiem, niezależny od skali płótna.
 */
import type { Vector2 } from '@/core/types';

/** Okrągły przycisk: środek liczony od prawego dolnego rogu ekranu i promień (piksele CSS). */
export interface CornerButtonSpec {
  readonly right: number;
  readonly bottom: number;
  readonly radius: number;
}

/** Przycisk na ekranie: środek i promień w pikselach CSS. */
export interface ScreenButton {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ScreenSize {
  readonly width: number;
  readonly height: number;
}

/** Środek przycisku na ekranie danego rozmiaru. */
export function placeButton(spec: CornerButtonSpec, screen: ScreenSize, scale = 1): ScreenButton {
  return { x: screen.width - spec.right * scale, y: screen.height - spec.bottom * scale, radius: spec.radius * scale };
}

/** Skala sterowania do wysokości ekranu (px CSS), obcięta do `[min, max]`; zły rozmiar (0, NaN) daje 1. */
export function touchUiScale(screenHeight: number, config: { readonly referenceHeight: number; readonly min: number; readonly max: number }): number {
  if (!Number.isFinite(screenHeight) || screenHeight <= 0) return 1;
  return Math.min(config.max, Math.max(config.min, screenHeight / config.referenceHeight));
}

/**
 * Przycisk pod kciukiem: strefa dotyku to promień × `hitSlop`; przy nakładających się strefach wygrywa
 * najbliższy środek. Pomijane są przyciski, których `enabled` nie przepuszcza (np. E, gdy nic nie zrobi).
 */
export function buttonAt<Id extends string>(
  buttons: Readonly<Record<Id, ScreenButton>>,
  point: Vector2,
  hitSlop: number,
  enabled: (id: Id) => boolean = () => true,
): Id | null {
  let best: Id | null = null;
  let bestDistance = Infinity;
  for (const id of Object.keys(buttons) as Id[]) {
    if (!enabled(id)) continue;
    const button = buttons[id];
    const distance = Math.hypot(point.x - button.x, point.y - button.y);
    if (distance <= button.radius * hitSlop && distance < bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Gałka ruchu podąża za kciukiem: gdy kciuk wyjedzie poza promień, środek gałki przesuwa się za nim
 * (zostaje w odległości promienia). Zawrócenie nie wymaga wtedy cofania kciuka przez cały dawny środek —
 * kierunek zmienia się od razu, jak w grach zręcznościowych na telefon.
 */
export function followStickOrigin(origin: Vector2, thumb: Vector2, radius: number): Vector2 {
  const dx = thumb.x - origin.x;
  const dy = thumb.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length <= radius) return origin;
  const excess = (length - radius) / length;
  return { x: origin.x + dx * excess, y: origin.y + dy * excess };
}

/** Prostokąt płótna gry na stronie (px CSS). */
export interface CanvasRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface SystemKeysSpec {
  readonly margin: number;
  readonly gap: number;
  readonly rowTopCanvas: number;
  readonly columnRight: number;
}

/**
 * Klawisze pauzy i AUTO (krok 251): w czarnym pasie po prawej stronie gry — jeden pod drugim od góry ekranu;
 * gdy pasa nie ma (ekran 16:9, tablet) — obok siebie pod minimapą. `side` — bok klawisza w px CSS,
 * `canvasHeight` — wysokość płótna w jego własnych pikselach (540).
 */
export function placeSystemKeys(
  spec: SystemKeysSpec,
  side: number,
  screen: ScreenSize,
  safeRight: number,
  canvas: CanvasRect,
  canvasHeight: number,
  scale = 1,
): { readonly pause: ScreenButton; readonly auto: ScreenButton } {
  const half = side / 2;
  const right = screen.width - safeRight;
  const bar = right - (canvas.left + canvas.width);
  const key = (x: number, y: number): ScreenButton => ({ x, y, radius: half });
  if (bar >= side + 2 * spec.margin) {
    const x = right - Math.max(spec.margin + half, Math.min(bar / 2, spec.columnRight * scale));
    const y = spec.margin + half;
    return { pause: key(x, y), auto: key(x, y + side + spec.gap) };
  }
  const x = Math.min(right, canvas.left + canvas.width) - spec.margin - half;
  const y = canvas.top + (spec.rowTopCanvas * canvas.height) / canvasHeight + half;
  return { pause: key(x, y), auto: key(x - side - spec.gap, y) };
}

/** Czy palec trafił w kwadratowy klawisz (ze strefą powiększoną o `hitSlop`). */
export function onSquareKey(key: ScreenButton, point: Vector2, hitSlop: number): boolean {
  const reach = key.radius * hitSlop;
  return Math.abs(point.x - key.x) <= reach && Math.abs(point.y - key.y) <= reach;
}
