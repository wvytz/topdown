import { TOUCH_ARCADE_STYLE, type ArcadeTone, type ArcadeToneId } from '@/config/touchConfig';

/**
 * Pikselowe guziki w stylu automatu z lat 80 (krok 228): czasza z odblaskiem w metalowym pierścieniu i kulka
 * joysticka. Rysowane piksel po pikselu do małych płócien (jeden piksel płótna = jeden „piksel” guzika) i trzymane
 * w pamięci — warstwa sterowania tylko je powiększa bez wygładzania.
 */
export interface ButtonLook {
  /** Promień w pikselach guzika. */
  readonly radius: number;
  readonly tone: ArcadeToneId;
  readonly pressed: boolean;
  /** Grubszy pierścień — główny przycisk pod kciukiem. */
  readonly primary: boolean;
  /** Postęp ładowania 0..`PROGRESS_STEPS` zaznaczony na pierścieniu; `null` — gotowy (bez łuku). */
  readonly progress: number | null;
}

/** Na tyle kroków dzielimy łuk ładowania (mniej płócien w pamięci, ruch i tak płynny). */
export const PROGRESS_STEPS = 48;

const OUTLINE = '#1b1a22';
const RIM = { base: '#5c5c76', light: '#a0a0bc', dark: '#34344a' } as const;
const RIM_GOLD = { base: '#e0ac34', light: '#fff0a0', dark: '#8a6220' } as const;
const RIM_EMPTY = { base: '#2c2c3a', light: '#44445a', dark: '#1e1e28' } as const;
const GLINT = '#ffffff';
/** Jasny nadruk na klawiszach pauzy i AUTO. */
const KEY_INK = '#fff4d0';
const CACHE_LIMIT = 240;

const cache = new Map<string, HTMLCanvasElement>();

function cached(key: string, size: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let canvas = cache.get(key);
  if (canvas) return canvas;
  if (cache.size >= CACHE_LIMIT) cache.clear();
  canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  cache.set(key, canvas);
  return canvas;
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Barwa czaszy w punkcie (dx, dy) od środka: odblask z lewej góry, cień z prawej dołu; wciśnięta — cień u góry. */
function domeColor(tone: ArcadeTone, dx: number, dy: number, radius: number, pressed: boolean): string {
  const bevel = Math.max(1.6, radius * 0.16);
  const topLeft = Math.hypot(dx - bevel, dy - bevel) > radius;
  if (pressed) return topLeft ? tone.dark : tone.light;
  if (topLeft) return tone.light;
  if (Math.hypot(dx + bevel, dy + bevel) > radius) return tone.dark;
  return tone.base;
}

/** Dwa białe piksele odblasku na szkle guzika. */
function glint(ctx: CanvasRenderingContext2D, centre: number, radius: number): void {
  const x = Math.round(centre - radius * 0.56);
  const y = Math.round(centre - radius * 0.34);
  for (const [ox, oy] of [[0, 0], [0, -1], [1, -2], [2, -3], [3, -3]] as const) pixel(ctx, x + ox, y + oy, GLINT, 0.75);
}

export function buttonSprite(look: ButtonLook): HTMLCanvasElement {
  const { radius, tone, pressed, primary, progress } = look;
  const size = radius * 2 + 1;
  return cached(`b:${radius}:${tone}:${Number(pressed)}:${Number(primary)}:${progress ?? '-'}`, size, (ctx) => {
    const { domeAlpha, rimAlpha, tones } = TOUCH_ARCADE_STYLE;
    const rimWidth = primary ? 3 : 2;
    const domeRadius = radius - rimWidth - 2;
    const drop = pressed ? 1 : 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const d = Math.hypot(dx, dy);
        if (d > radius + 0.35) continue;
        if (d > radius - 0.65) {
          pixel(ctx, x, y, OUTLINE, rimAlpha);
        } else if (d > radius - 0.65 - rimWidth) {
          // Kąt od godziny dwunastej, zgodnie z ruchem wskazówek zegara (0..1) — łuk ładowania.
          const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
          const rim = progress === null ? (tone === 'ready' ? RIM_GOLD : RIM) : turn * PROGRESS_STEPS < progress ? RIM_GOLD : RIM_EMPTY;
          const side = (dx + dy) / (d || 1);
          pixel(ctx, x, y, side < -0.55 ? rim.light : side > 0.55 ? rim.dark : rim.base, rimAlpha);
        } else if (Math.hypot(dx, dy - drop) > domeRadius + 0.35) {
          pixel(ctx, x, y, OUTLINE, rimAlpha);
        } else {
          pixel(ctx, x, y, domeColor(tones[tone], dx, dy - drop, domeRadius, pressed), domeAlpha);
        }
      }
    }
    if (!pressed) glint(ctx, radius, domeRadius);
    ctx.globalAlpha = 1;
  });
}

/** Kulka joysticka (gałka pod kciukiem). */
export function ballSprite(radius: number): HTMLCanvasElement {
  const size = radius * 2 + 1;
  return cached(`k:${radius}`, size, (ctx) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - radius, y - radius);
        if (d > radius + 0.35) continue;
        const color = d > radius - 0.65 ? OUTLINE : domeColor(TOUCH_ARCADE_STYLE.tones.stick, x - radius, y - radius, radius - 1, false);
        pixel(ctx, x, y, color, 0.85);
      }
    }
    glint(ctx, radius, radius - 1);
    ctx.globalAlpha = 1;
  });
}

/** Gniazdo joysticka: cienki metalowy pierścień z ciemnym, prawie przezroczystym środkiem. */
export function baseSprite(radius: number): HTMLCanvasElement {
  const size = radius * 2 + 1;
  return cached(`s:${radius}`, size, (ctx) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const d = Math.hypot(dx, dy);
        if (d > radius + 0.35) continue;
        if (d > radius - 0.65 || (d <= radius - 2.65 && d > radius - 3.65)) pixel(ctx, x, y, OUTLINE, 0.55);
        else if (d > radius - 2.65) pixel(ctx, x, y, dx + dy < 0 ? RIM.light : RIM.base, 0.6);
        else pixel(ctx, x, y, '#202030', 0.28);
      }
    }
    ctx.globalAlpha = 1;
  });
}

/** Litery napisu AUTO, 7 pikseli wysokości; T węższe, żeby napis zmieścił się na czaszy klawisza. */
const KEY_LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '.#.'],
  O: ['.##.', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
};

export interface KeyLook {
  /** Bok klawisza w pikselach guzika. */
  readonly side: number;
  readonly face: 'pause' | 'auto';
  /** AUTO włączone: zielona czasza i świecąca lampka. */
  readonly on: boolean;
  readonly pressed: boolean;
}

/** Kwadratowy klawisz automatu (krok 251): pauza z dwiema belkami albo AUTO z lampką. */
export function keySprite(look: KeyLook): HTMLCanvasElement {
  const { side, face, on, pressed } = look;
  return cached(`s:${side}:${face}:${Number(on)}:${Number(pressed)}`, side, (ctx) => {
    const { domeAlpha, rimAlpha, tones } = TOUCH_ARCADE_STYLE;
    const tone = face === 'pause' ? tones.use : on ? tones.archery : RIM_EMPTY;
    const rim = face === 'auto' && on ? RIM_GOLD : RIM;
    const last = side - 1;
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        // Odległość od brzegu; ścięte rogi jak w ramkach HUD-u.
        const edge = Math.min(x, y, last - x, last - y);
        const corner = Math.min(x, last - x) + Math.min(y, last - y);
        if (corner < 2) continue;
        if (edge === 0 || corner === 2) pixel(ctx, x, y, OUTLINE, rimAlpha);
        else if (edge <= 2) pixel(ctx, x, y, x + y < last - 2 ? rim.light : x + y > last + 2 ? rim.dark : rim.base, rimAlpha);
        else {
          const lit = pressed ? tone.dark : tone.light;
          const shade = pressed ? tone.light : tone.dark;
          pixel(ctx, x, y, y === 3 || x === 3 ? lit : y === last - 3 || x === last - 3 ? shade : tone.base, domeAlpha);
        }
      }
    }
    const drop = pressed ? 1 : 0;
    const block = (x: number, y: number, w: number, h: number, color: string): void => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillRect(x, y + drop, w, h);
    };
    const mid = side / 2;
    if (face === 'pause') {
      for (const x of [mid - 5, mid + 2]) {
        block(x + 1, 8, 3, 12, OUTLINE);
        block(x, 7, 3, 12, KEY_INK);
      }
    } else {
      const letters = [...'AUTO'];
      const glyphs = letters.map((letter) => KEY_LETTERS[letter]!);
      const width = glyphs.reduce((sum, glyph) => sum + glyph[0]!.length + 1, -1);
      let left = Math.floor(mid - width / 2);
      for (const glyph of glyphs) {
        glyph.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') block(left + rx, 6 + ry, 1, 1, on ? KEY_INK : '#8a8aa2');
        });
        left += glyph[0]!.length + 1;
      }
      block(mid - 6, 16, 12, 5, OUTLINE);
      block(mid - 5, 17, 10, 3, on ? '#3ddc84' : '#3a3a4c');
      if (on) block(mid - 4, 17, 4, 1, '#d8ffe8');
    }
    ctx.globalAlpha = 1;
  });
}
