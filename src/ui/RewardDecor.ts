import Phaser from 'phaser';
import type { RewardTheme } from '@/config/rewardScreenConfig';
import { REWARD_SCREEN } from '@/config/rewardScreenConfig';
import { UI_PALETTE } from '@/config/uiConfig';
import { drawFrame } from '@/ui/UiFrame';

/**
 * Ozdoby ekranu nagrody za bossa (krok 216): rysowane w całkowitych pikselach płótna, w jednym języku z ramkami
 * z kroku U7 (obrys, ramka, fazka). Funkcje niczego nie przechowują — scena wywołuje je ponownie przy zmianie
 * podświetlenia i w kolejnych klatkach błysku.
 */

export const REWARD_TEXTURES = {
  pixel: 'reward-pixel',
  star: 'reward-star',
  vignette: 'reward-vignette',
  rays: 'reward-rays',
} as const;

/** Gwiazdka 7×7: krzyż z jaśniejszym środkiem — tintowana barwą rzadkości. */
const STAR_PATTERN = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'];

/** Tworzy (raz na grę) tekstury pomocnicze: piksel, gwiazdkę, winietę i promienie światła. */
export function ensureRewardTextures(scene: Phaser.Scene): void {
  const textures = scene.textures;
  if (!textures.exists(REWARD_TEXTURES.pixel)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 2, 2);
    g.generateTexture(REWARD_TEXTURES.pixel, 2, 2);
    g.destroy();
  }
  if (!textures.exists(REWARD_TEXTURES.star)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    STAR_PATTERN.forEach((row, y) => [...row].forEach((c, x) => c === '#' && g.fillRect(x, y, 1, 1)));
    g.generateTexture(REWARD_TEXTURES.star, 7, 7);
    g.destroy();
  }
  if (!textures.exists(REWARD_TEXTURES.vignette)) {
    const canvas = textures.createCanvas(REWARD_TEXTURES.vignette, 480, 270);
    const ctx = canvas?.getContext();
    if (canvas && ctx) {
      const gradient = ctx.createRadialGradient(240, 150, 40, 240, 150, 330);
      gradient.addColorStop(0, 'rgba(3,3,8,0)');
      gradient.addColorStop(0.55, 'rgba(3,3,8,0.35)');
      gradient.addColorStop(1, 'rgba(2,2,6,0.92)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 480, 270);
      canvas.refresh();
    }
  }
  if (!textures.exists(REWARD_TEXTURES.rays)) {
    const size = 256;
    const canvas = textures.createCanvas(REWARD_TEXTURES.rays, size, size);
    const ctx = canvas?.getContext();
    if (canvas && ctx) {
      const c = size / 2;
      const fade = ctx.createRadialGradient(c, c, 6, c, c, c);
      fade.addColorStop(0, 'rgba(255,255,255,0.95)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fade;
      const rays = REWARD_SCREEN.rays.count;
      for (let i = 0; i < rays; i++) {
        const centre = (i / rays) * Math.PI * 2;
        const half = (Math.PI / rays) * 0.42;
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.arc(c, c, c, centre - half, centre + half);
        ctx.closePath();
        ctx.fill();
      }
      canvas.refresh();
    }
  }
}

/** Pełny dysk z pikseli (wiersz po wierszu) — ostre krawędzie, w odróżnieniu od `fillCircle`. */
export function pixelDisc(g: Phaser.GameObjects.Graphics, cx: number, cy: number, radius: number): void {
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    g.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** Romb z pikseli o „promieniu” r (r = 2 → 5×5). */
export function pixelDiamond(g: Phaser.GameObjects.Graphics, cx: number, cy: number, radius: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  for (let dy = -radius; dy <= radius; dy++) {
    const half = radius - Math.abs(dy);
    g.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** Jaśniejszy odcień barwy (krok 0..1 ku bieli) — do podświetlenia tła karty. */
export function lighten(color: number, amount: number): number {
  const ch = (shift: number): number => {
    const v = (color >> shift) & 0xff;
    return Math.round(v + (255 - v) * amount) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Linia z rombem pośrodku (rozdzielacz sekcji karty). */
export function drawDivider(g: Phaser.GameObjects.Graphics, cx: number, y: number, half: number, color: number, alpha = 0.7): void {
  g.fillStyle(color, alpha);
  g.fillRect(cx - half, y, half - 7, 1).fillRect(cx + 8, y, half - 7, 1);
  g.fillStyle(color, alpha * 0.6).fillRect(cx - half, y - 1, 1, 3).fillRect(cx + half - 1, y - 1, 1, 3);
  pixelDiamond(g, cx, y, 2, color, 1);
}

/** Tabliczka pod napisem (nazwa karty): ciemne tło, linie w barwie rzadkości, rombowe końce. */
export function drawPlate(g: Phaser.GameObjects.Graphics, cx: number, y: number, w: number, h: number, theme: RewardTheme): void {
  const x = Math.round(cx - w / 2);
  g.fillStyle(0x07060c, 0.92).fillRect(x, y, w, h);
  g.fillStyle(theme.dark, 1).fillRect(x, y, w, 1).fillRect(x, y + h - 1, w, 1);
  g.fillStyle(theme.accent, 0.5).fillRect(x + 4, y + 1, w - 8, 1).fillRect(x + 4, y + h - 2, w - 8, 1);
  pixelDiamond(g, x, y + Math.floor(h / 2), 3, UI_PALETTE.ink);
  pixelDiamond(g, x, y + Math.floor(h / 2), 2, theme.accent);
  pixelDiamond(g, x + w - 1, y + Math.floor(h / 2), 3, UI_PALETTE.ink);
  pixelDiamond(g, x + w - 1, y + Math.floor(h / 2), 2, theme.accent);
}

export interface CardFrameOptions {
  readonly hover: boolean;
  /** Ziarno rozsypania pyłków — to samo dla tej samej karty, żeby tło nie „iskrzyło” przy odświeżaniu. */
  readonly seed: number;
}

/** Prosty generator liczb z ziarna (wyłącznie do wyglądu tła, nie do zasad gry). */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mroczne tło wnętrza karty: ciemnienie ku dołowi, winieta przy krawędziach, mgiełka i runiczny pierścień za ikoną
 * w barwie rzadkości oraz rozsypany pył. Barwa jest tu tylko tchnieniem — tekst leży na prawie czarnym polu.
 */
export function drawCardBackdrop(g: Phaser.GameObjects.Graphics, left: number, top: number, w: number, h: number, theme: RewardTheme, seed: number): void {
  const iconX = left + w / 2;
  const iconY = top + REWARD_SCREEN.card.iconCenterY;
  // Ciemnienie ku dołowi: pasy co 8 px, od 0 do 0,4.
  for (let y = 0; y < h - 4; y += 8) g.fillStyle(0x000000, 0.4 * (y / h)).fillRect(left + 2, top + 2 + y, w - 4, 8);
  // Mgiełka za ikoną.
  for (const [radius, alpha] of [[54, 0.025], [44, 0.03], [34, 0.035]] as const) {
    g.fillStyle(theme.glow, alpha);
    pixelDisc(g, iconX, iconY, radius);
  }
  // Runiczny pierścień: kropkowany zewnętrzny i cienki wewnętrzny.
  const dots = 28;
  for (let i = 0; i < dots; i++) {
    const angle = (i / dots) * Math.PI * 2;
    g.fillStyle(theme.dark, 0.7).fillRect(Math.round(iconX + Math.cos(angle) * 46) - 1, Math.round(iconY + Math.sin(angle) * 46), 2, 1);
  }
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2;
    g.fillStyle(theme.dark, 0.28).fillRect(Math.round(iconX + Math.cos(angle) * 40), Math.round(iconY + Math.sin(angle) * 40), 1, 1);
  }
  // Pył: pojedyncze piksele, więcej przy dolnej połowie (jak kurz osiadający w krypcie).
  const random = seededRandom(seed);
  for (let i = 0; i < REWARD_SCREEN.card.dust; i++) {
    const x = left + 4 + Math.floor(random() * (w - 8));
    const y = top + 4 + Math.floor(Math.pow(random(), 0.8) * (h - 8));
    g.fillStyle(random() < 0.3 ? theme.accent : 0x6a6a7a, 0.1 + random() * 0.14).fillRect(x, y, 1, 1);
  }
  // Winieta przy krawędziach wnętrza.
  for (let i = 0; i < 6; i++) {
    const a = 0.2 - i * 0.03;
    g.fillStyle(0x000000, a);
    g.fillRect(left + 2 + i, top + 2 + i, w - 4 - i * 2, 1).fillRect(left + 2 + i, top + h - 3 - i, w - 4 - i * 2, 1);
    g.fillRect(left + 2 + i, top + 3 + i, 1, h - 6 - i * 2).fillRect(left + w - 3 - i, top + 3 + i, 1, h - 6 - i * 2);
  }
}

/**
 * Oprawa karty: ramka z kroku U7 + wnętrze zależne od rzadkości. 0 — czysta ramka, 1 — wewnętrzna linia i narożniki,
 * 2 — dodatkowo druga linia, klejnoty w narożnikach i na bokach. Pod ikoną nic nie rysujemy (to robi scena).
 */
export function drawCardFrame(g: Phaser.GameObjects.Graphics, left: number, top: number, w: number, h: number, theme: RewardTheme, options: CardFrameOptions): void {
  const { hover, seed } = options;
  const footerH = REWARD_SCREEN.card.footerHeight;
  // Poświata wokół karty pod myszą / padem.
  if (hover) {
    g.fillStyle(theme.glow, 0.28).fillRect(left - 2, top + 2, 1, h - 4).fillRect(left + w + 1, top + 2, 1, h - 4).fillRect(left + 2, top - 2, w - 4, 1).fillRect(left + 2, top + h + 1, w - 4, 1);
    g.fillStyle(theme.glow, 0.14).fillRect(left - 4, top + 4, 1, h - 8).fillRect(left + w + 3, top + 4, 1, h - 8).fillRect(left + 4, top - 4, w - 8, 1).fillRect(left + 4, top + h + 3, w - 8, 1);
  }
  drawFrame(g, left, top, w, h, {
    fill: hover ? lighten(theme.fill, 0.06) : theme.fill,
    fillAlpha: 0.97,
    edge: hover ? theme.light : theme.accent,
    rivets: theme.richness > 0 || hover ? theme.accent : UI_PALETTE.edge,
  });
  drawCardBackdrop(g, left, top, w, h, theme, seed);
  // Cienka poświata pod górną krawędzią — jedyne „wypełnienie” kolorem, resztę niesie ramka.
  for (let i = 0; i < 4; i++) g.fillStyle(theme.accent, 0.07 - i * 0.017).fillRect(left + 2, top + 3 + i * 3, w - 4, 3);
  // Stopka: ciemniejszy pas z linią u góry.
  g.fillStyle(0x000000, 0.34).fillRect(left + 2, top + h - footerH - 2, w - 4, footerH);
  g.fillStyle(theme.dark, 0.9).fillRect(left + 2, top + h - footerH - 3, w - 4, 1);

  if (theme.richness >= 1) {
    const inset = 4;
    g.fillStyle(theme.dark, 0.85);
    g.fillRect(left + inset + 8, top + inset, w - (inset + 8) * 2, 1).fillRect(left + inset + 8, top + h - inset - 1, w - (inset + 8) * 2, 1);
    g.fillRect(left + inset, top + inset + 8, 1, h - (inset + 8) * 2).fillRect(left + w - inset - 1, top + inset + 8, 1, h - (inset + 8) * 2);
    // Narożniki: kątowniki 8 px w jasnym odcieniu.
    g.fillStyle(theme.light, hover ? 1 : 0.85);
    for (const [cx, cy, sx, sy] of [
      [left + inset, top + inset, 1, 1],
      [left + w - inset - 1, top + inset, -1, 1],
      [left + inset, top + h - inset - 1, 1, -1],
      [left + w - inset - 1, top + h - inset - 1, -1, -1],
    ] as const) {
      g.fillRect(sx > 0 ? cx : cx - 7, cy, 8, 1);
      g.fillRect(cx, sy > 0 ? cy : cy - 7, 1, 8);
    }
  }
  if (theme.richness >= 2) {
    const inset = 7;
    g.fillStyle(theme.accent, 0.35);
    g.fillRect(left + inset + 6, top + inset, w - (inset + 6) * 2, 1).fillRect(left + inset + 6, top + h - inset - 1, w - (inset + 6) * 2, 1);
    g.fillRect(left + inset, top + inset + 6, 1, h - (inset + 6) * 2).fillRect(left + w - inset - 1, top + inset + 6, 1, h - (inset + 6) * 2);
    // Klejnoty: w narożnikach i pośrodku boków.
    for (const [gx, gy] of [
      [left + 11, top + 11],
      [left + w - 12, top + 11],
      [left + 11, top + h - 12],
      [left + w - 12, top + h - 12],
    ] as const) {
      pixelDiamond(g, gx, gy, 2, UI_PALETTE.ink);
      pixelDiamond(g, gx, gy, 1, theme.light);
    }
    for (const gx of [left + 2, left + w - 3]) {
      const gy = top + Math.round(h * 0.5);
      pixelDiamond(g, gx, gy, 4, UI_PALETTE.ink);
      pixelDiamond(g, gx, gy, 3, theme.dark);
      pixelDiamond(g, gx, gy, 1, theme.light);
    }
  }
}

/** Wstążka na górze karty: płytka z ostrymi końcami i klejnotami po bokach napisu. */
export function drawRibbon(g: Phaser.GameObjects.Graphics, cx: number, top: number, w: number, theme: RewardTheme): void {
  const h = 19;
  const x = Math.round(cx - w / 2);
  const y = top - 9;
  drawFrame(g, x, y, w, h, { fill: 0x0b0a12, fillAlpha: 1, edge: theme.accent, bevel: null, rivets: theme.light });
  g.fillStyle(theme.accent, 0.22).fillRect(x + 3, y + 3, w - 6, 3);
  g.fillStyle(theme.dark, 1).fillRect(x + 3, y + h - 4, w - 6, 1);
}

/** Płytka nagłówka „BOSS POKONANY”: sześciokątna tabliczka z podwójną złotą linią u góry i u dołu. */
export function drawHeadingPlate(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number): void {
  const { gold, goldDark, plate, plateAlpha } = REWARD_SCREEN.heading;
  const top = Math.round(cy - h / 2);
  const left = Math.round(cx - w / 2);
  for (let row = 0; row < h; row++) {
    const d = Math.abs(row - (h - 1) / 2);
    const inset = Math.floor(d * 0.55);
    const xs = left + inset;
    const width = w - inset * 2;
    const edge = row === 0 || row === h - 1;
    g.fillStyle(UI_PALETTE.ink, 1);
    if (edge) {
      g.fillRect(xs, top + row, width, 1);
      continue;
    }
    g.fillStyle(plate, plateAlpha).fillRect(xs + 1, top + row, width - 2, 1);
    g.fillStyle(gold, 1).fillRect(xs, top + row, 2, 1).fillRect(xs + width - 2, top + row, 2, 1);
  }
  g.fillStyle(gold, 1).fillRect(left + 14, top + 1, w - 28, 1).fillRect(left + 14, top + h - 2, w - 28, 1);
  g.fillStyle(goldDark, 1).fillRect(left + 20, top + 4, w - 40, 1).fillRect(left + 20, top + h - 5, w - 40, 1);
  // Złoty połysk na górnej krawędzi.
  g.fillStyle(0xfff0b0, 0.5).fillRect(left + 30, top + 2, w - 60, 1);
  // Rombowe ucha po bokach.
  for (const x of [left + 2, left + w - 3]) {
    pixelDiamond(g, x, top + Math.floor(h / 2), 4, UI_PALETTE.ink);
    pixelDiamond(g, x, top + Math.floor(h / 2), 3, gold);
    pixelDiamond(g, x, top + Math.floor(h / 2), 1, 0xfff0b0);
  }
}

/** Zawijas po obu stronach nagłówka: linia, trzy malejące romby, krótka kropka. `dir` −1 w lewo, 1 w prawo. */
export function drawFlourish(g: Phaser.GameObjects.Graphics, x: number, cy: number, dir: -1 | 1): void {
  const { gold, goldDark } = REWARD_SCREEN.heading;
  const at = (offset: number): number => x + dir * offset;
  const line = (from: number, to: number, color: number, alpha: number, dy = 0): void => {
    const a = Math.min(at(from), at(to));
    g.fillStyle(color, alpha).fillRect(a, cy + dy, Math.abs(to - from) + 1, 1);
  };
  line(0, 96, gold, 0.85);
  line(8, 80, goldDark, 0.9, 2);
  line(8, 80, goldDark, 0.9, -2);
  line(30, 60, gold, 0.45, 4);
  line(30, 60, gold, 0.45, -4);
  pixelDiamond(g, at(14), cy, 3, UI_PALETTE.ink);
  pixelDiamond(g, at(14), cy, 2, gold);
  pixelDiamond(g, at(52), cy, 2, gold, 0.9);
  pixelDiamond(g, at(84), cy, 1, gold, 0.7);
  g.fillStyle(gold, 0.5).fillRect(at(100), cy, 2, 1);
}
