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

/** Jaśniejszy odcień barwy (krok 0..1 ku bieli) — do podświetlenia tła karty. */
export function lighten(color: number, amount: number): number {
  const ch = (shift: number): number => {
    const v = (color >> shift) & 0xff;
    return Math.round(v + (255 - v) * amount) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Cienki rozdzielacz sekcji karty (sama linia, bez ozdób). */
export function drawDivider(g: Phaser.GameObjects.Graphics, cx: number, y: number, half: number, color: number, alpha = 0.7): void {
  g.fillStyle(color, alpha).fillRect(cx - half, y, half * 2, 1);
}

export interface CardFrameOptions {
  readonly hover: boolean;
}

/**
 * Ascetyczna oprawa karty (23.12.2026): płaskie ciemne pole, kamienna ramka bez ozdób i cienki pasek rzadkości u góry.
 * Barwa rzadkości pojawia się tylko w pasku, w napisach i — pod myszą / padem — w ramce.
 */
export function drawCardFrame(g: Phaser.GameObjects.Graphics, left: number, top: number, w: number, h: number, theme: RewardTheme, options: CardFrameOptions): void {
  const { hover } = options;
  const footerH = REWARD_SCREEN.card.footerHeight;
  drawFrame(g, left, top, w, h, {
    fill: hover ? lighten(theme.fill, 0.05) : theme.fill,
    fillAlpha: 1,
    edge: hover ? theme.accent : UI_PALETTE.edge,
    bevel: null,
    rivets: null,
  });
  g.fillStyle(theme.accent, 1).fillRect(left + 2, top + 2, w - 4, 3);
  // Stopka: ciemniejszy pas z linią u góry.
  g.fillStyle(0x000000, 0.4).fillRect(left + 2, top + h - footerH - 2, w - 4, footerH);
  g.fillStyle(UI_PALETTE.edge, 0.7).fillRect(left + 2, top + h - footerH - 3, w - 4, 1);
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
