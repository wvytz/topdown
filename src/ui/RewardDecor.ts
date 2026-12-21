import Phaser from 'phaser';
import type { RewardTheme } from '@/config/rewardScreenConfig';
import { EVOLVED_SPARKLE, REWARD_SCREEN } from '@/config/rewardScreenConfig';
import { findSparkleCells } from '@/systems/SparkleErase';
import { UI_PALETTE } from '@/config/uiConfig';
import { drawFrame } from '@/ui/UiFrame';

/**
 * Ozdoby ekranu nagrody za bossa (krok 216): rysowane w całkowitych pikselach płótna, w jednym języku z ramkami
 * z kroku U7 (obrys, ramka, fazka). Funkcje niczego nie przechowują — scena wywołuje je ponownie przy zmianie
 * podświetlenia i w kolejnych klatkach błysku.
 */

export const REWARD_TEXTURES = {
  vignette: 'reward-vignette',
} as const;

/** Tworzy (raz na grę) teksturę winiety tła. */
export function ensureRewardTextures(scene: Phaser.Scene): void {
  const textures = scene.textures;
  if (textures.exists(REWARD_TEXTURES.vignette)) return;
  const canvas = textures.createCanvas(REWARD_TEXTURES.vignette, 480, 270);
  const ctx = canvas?.getContext();
  if (!canvas || !ctx) return;
  const gradient = ctx.createRadialGradient(240, 150, 40, 240, 150, 330);
  gradient.addColorStop(0, 'rgba(3,3,8,0)');
  gradient.addColorStop(0.55, 'rgba(3,3,8,0.35)');
  gradient.addColorStop(1, 'rgba(2,2,6,0.92)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 480, 270);
  canvas.refresh();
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
 * Matowe tło wnętrza karty: ciemnienie ku dołowi, winieta przy krawędziach i rozsypany pył (jak kurz w ruinie).
 * Bez poświat i pierścieni — tekst leży na prawie czarnym polu.
 */
export function drawCardBackdrop(g: Phaser.GameObjects.Graphics, left: number, top: number, w: number, h: number, theme: RewardTheme, seed: number): void {
  // Ciemnienie ku dołowi: pasy co 8 px, od 0 do 0,4.
  for (let y = 0; y < h - 4; y += 8) g.fillStyle(0x000000, 0.4 * (y / h)).fillRect(left + 2, top + 2 + y, w - 4, 8);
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
  drawFrame(g, left, top, w, h, {
    fill: hover ? lighten(theme.fill, 0.06) : theme.fill,
    fillAlpha: 0.97,
    edge: hover ? theme.light : theme.accent,
    rivets: theme.richness > 0 || hover ? theme.dark : UI_PALETTE.edge,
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
}

/** Wstążka na górze karty: płytka z ostrymi końcami i klejnotami po bokach napisu. */
export function drawRibbon(g: Phaser.GameObjects.Graphics, cx: number, top: number, w: number, theme: RewardTheme): void {
  const h = 19;
  const x = Math.round(cx - w / 2);
  const y = top - 9;
  drawFrame(g, x, y, w, h, { fill: 0x0b0a12, fillAlpha: 1, edge: theme.accent, bevel: null, rivets: theme.dark });
  g.fillStyle(theme.dark, 1).fillRect(x + 3, y + h - 4, w - 6, 1);
}

/** Prosta linia pod nagłówkiem z małym krzyżem pośrodku (ten sam język co ekran „POLEGŁEŚ”). */
export function drawRule(g: Phaser.GameObjects.Graphics, cx: number, y: number, half: number): void {
  const { rule } = REWARD_SCREEN.heading;
  g.fillStyle(rule, 0.9).fillRect(cx - half, y, half - 8, 1).fillRect(cx + 9, y, half - 8, 1);
  g.fillStyle(UI_PALETTE.ink, 1).fillRect(cx - 1, y - 5, 3, 11).fillRect(cx - 4, y - 2, 9, 3);
  g.fillStyle(rule, 1).fillRect(cx, y - 4, 1, 9).fillRect(cx - 3, y - 1, 7, 1);
}

/**
 * Kopia klatki ikony bez iskier przemiany (krok 218) — sam atlas zostaje nietknięty. Zwraca klucz tekstury kopii
 * (tworzonej raz na klatkę) albo null, gdy klatki nie da się odczytać; wtedy scena rysuje ikonę z atlasu.
 */
export function ensureCleanIcon(scene: Phaser.Scene, atlasKey: string, frameName: string): string | null {
  const key = `reward-clean-${frameName}`;
  if (scene.textures.exists(key)) return key;
  const frame = scene.textures.get(atlasKey).get(frameName);
  const source = frame?.source?.image as CanvasImageSource | undefined;
  if (!frame || !source) return null;
  const { cutWidth: w, cutHeight: h } = frame;
  const canvas = scene.textures.createCanvas(key, w, h);
  const ctx = canvas?.getContext();
  if (!canvas || !ctx) return null;
  ctx.drawImage(source, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const pixel = (x: number, y: number): readonly [number, number, number, number] | null => {
    const i = (y * w + x) * 4;
    return [data.data[i]!, data.data[i + 1]!, data.data[i + 2]!, data.data[i + 3]!];
  };
  for (const cell of findSparkleCells({ width: w, height: h, color: EVOLVED_SPARKLE.color, cornerSize: EVOLVED_SPARKLE.cornerSize }, pixel)) {
    data.data[cell * 4 + 3] = 0;
  }
  ctx.putImageData(data, 0, 0);
  canvas.refresh();
  return key;
}
