import type Phaser from 'phaser';
import type { DecorKind } from '@/systems/UnderwaterDecor';

/**
 * Pikselowe detale dna Zatopionej cysterny (krok 221) rysowane raz z kodu na płótnach (bez plików).
 * Kolory są jaskrawsze, niż wyglądają w grze: turkusowa nakładka sceny je przyciemnia i ochładza.
 */

type Paint = (ctx: CanvasRenderingContext2D, v: number) => void;

interface DecorArt {
  readonly w: number;
  readonly h: number;
  readonly paint: Paint;
}

const px = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

const CORAL: readonly (readonly [string, string, string])[] = [
  ['#c8456b', '#ff7fa0', '#ffc2d2'],
  ['#c77a1e', '#ffb04a', '#ffe0a0'],
  ['#7a4fc8', '#b58cff', '#e2d0ff'],
];

const ART: Readonly<Record<DecorKind, DecorArt>> = {
  // Zmarszczki piasku: jasna kreska z ciemnym cieniem.
  ripple: {
    w: 20,
    h: 5,
    paint: (ctx, v) => {
      const len = 10 + v * 3;
      px(ctx, 'rgba(0,0,0,0.22)', 1, 3, len, 1);
      px(ctx, 'rgba(255,240,200,0.28)', 2, 1, len - 2, 1);
      px(ctx, 'rgba(255,240,200,0.18)', 2 + v, 0, 4, 1);
    },
  },
  pebbles: {
    w: 16,
    h: 9,
    paint: (ctx, v) => {
      const sets = [
        [[1, 3, 6, 4], [9, 5, 5, 3]],
        [[2, 2, 5, 4], [8, 4, 4, 3], [12, 6, 3, 2]],
        [[1, 4, 4, 3], [6, 1, 7, 6]],
      ][v]!;
      for (const [x, y, w, h] of sets) {
        px(ctx, '#2a3a44', x!, y! + 1, w!, h!);
        px(ctx, '#7f98a6', x!, y!, w!, h!);
        px(ctx, '#b9ced8', x!, y!, w! - 2, 1);
      }
    },
  },
  coral: {
    w: 22,
    h: 24,
    paint: (ctx, v) => {
      const [dark, mid, light] = CORAL[v % CORAL.length]!;
      px(ctx, '#1d2630', 5, 21, 12, 3);
      px(ctx, dark, 9, 12, 4, 10);
      const branches = [
        [3, 4, 4, 14],
        [15, 3, 4, 15],
        [9, 0, 4, 14],
      ] as const;
      for (const [x, y, w, h] of branches) {
        px(ctx, dark, x, y + 3, w, h);
        px(ctx, mid, x + 1, y, w - 1, h - 1);
        px(ctx, light, x + 1, y, 2, 2);
      }
      px(ctx, mid, 6, 12, 10, 3);
      px(ctx, light, 8, 12, 3, 1);
    },
  },
  fan: {
    w: 22,
    h: 24,
    paint: (ctx, v) => {
      const [dark, mid, light] = CORAL[(v + 1) % CORAL.length]!;
      px(ctx, '#1d2630', 6, 21, 10, 3);
      px(ctx, dark, 10, 16, 2, 6);
      // Wachlarz: półkole z żebrami i jaśniejszym brzegiem.
      for (let dy = 0; dy <= 12; dy++) {
        const half = Math.round(Math.sqrt(144 - dy * dy) * 0.9);
        const y = 16 - dy;
        px(ctx, mid, 11 - half, y, half * 2, 1);
        px(ctx, dark, 11 - half, y, 1, 1);
        px(ctx, dark, 10 + half, y, 1, 1);
        if (dy === 12 || half < 5) px(ctx, light, 11 - half, y, half * 2, 1);
      }
      for (let rib = -8; rib <= 8; rib += 4) px(ctx, dark, 11 + rib, 5 + Math.abs(rib) / 2, 1, 10 - Math.abs(rib) / 2);
      px(ctx, light, 6, 7, 3, 1);
    },
  },
  kelp: {
    w: 10,
    h: 32,
    paint: (ctx, v) => {
      const greens = ['#2f8a3c', '#4fc25a', '#9be37a'] as const;
      const lean = v - 1;
      for (let y = 0; y < 30; y++) {
        const x = 4 + Math.round(Math.sin(y / 5 + v) * 2) + Math.round((y / 30) * lean * -1);
        px(ctx, greens[0], x, 31 - y, 3, 1);
        px(ctx, greens[1], x, 31 - y, 2, 1);
        if (y % 6 === 2) px(ctx, greens[2], x + (y % 12 === 2 ? -2 : 3), 31 - y, 2, 2);
      }
      px(ctx, '#1d2630', 2, 29, 7, 3);
    },
  },
  bones: {
    w: 26,
    h: 14,
    paint: (ctx, v) => {
      px(ctx, 'rgba(0,0,0,0.3)', 2, 11, 22, 2);
      px(ctx, '#d8d0b4', 3, 6, 20, 2);
      for (let k = 0; k < 4; k++) {
        const x = 5 + k * 5;
        px(ctx, '#d8d0b4', x, 2 + (k % 2), 2, 5);
        px(ctx, '#f4efd8', x, 2 + (k % 2), 1, 3);
      }
      if (v === 1) {
        px(ctx, '#f4efd8', 19, 3, 6, 6);
        px(ctx, '#1d2630', 20, 5, 2, 2);
        px(ctx, '#1d2630', 23, 5, 1, 2);
      }
    },
  },
  pipe: {
    w: 30,
    h: 12,
    paint: (ctx, v) => {
      const len = v === 0 ? 24 : 18;
      px(ctx, 'rgba(0,0,0,0.3)', 3, 10, len, 2);
      px(ctx, '#6a3a1e', 2, 2, len, 7);
      px(ctx, '#b4682e', 2, 2, len, 4);
      px(ctx, '#e69a52', 3, 2, len - 3, 1);
      px(ctx, '#3a2412', 2 + len - 4, 2, 2, 7);
      px(ctx, '#3a2412', 5, 2, 2, 7);
      if (v === 0) {
        px(ctx, '#2f8a3c', 9, 1, 3, 2);
        px(ctx, '#4fc25a', 10, 0, 2, 2);
      }
    },
  },
  barrel: {
    w: 16,
    h: 18,
    paint: (ctx, v) => {
      px(ctx, 'rgba(0,0,0,0.3)', 2, 15, 12, 3);
      px(ctx, '#5a3216', 2, 2, 12, 14);
      px(ctx, '#9c5a26', 3, 2, 10, 13);
      px(ctx, '#c98446', 4, 3, 3, 11);
      px(ctx, '#2a1a0c', 2, 5, 12, 2);
      px(ctx, '#2a1a0c', 2, 11, 12, 2);
      if (v === 1) {
        // Znak ostrzegawczy: wyblakła żółta łatka.
        px(ctx, '#d6c040', 7, 7, 4, 3);
        px(ctx, '#2a1a0c', 8, 8, 2, 1);
      } else px(ctx, '#2f8a3c', 9, 1, 4, 2);
    },
  },
  shell: {
    w: 12,
    h: 10,
    paint: (ctx, v) => {
      const base = v === 0 ? ['#d98aa0', '#ffc8d6'] : ['#d9b27a', '#fff0c8'];
      px(ctx, 'rgba(0,0,0,0.3)', 1, 8, 9, 1);
      px(ctx, base[0]!, 1, 3, 9, 5);
      px(ctx, base[0]!, 3, 1, 5, 2);
      px(ctx, base[1]!, 4, 2, 1, 5);
      px(ctx, base[1]!, 6, 2, 1, 5);
      px(ctx, base[1]!, 2, 4, 1, 3);
      px(ctx, base[1]!, 8, 4, 1, 3);
    },
  },
  // Glony i pąkle na licu muru.
  algae: {
    w: 16,
    h: 10,
    paint: (ctx, v) => {
      const g = ['#2f8a3c', '#4fc25a', '#9be37a'] as const;
      for (let k = 0; k < 5; k++) {
        const x = 1 + k * 3;
        const h = 3 + ((k * 5 + v * 3) % 5);
        px(ctx, g[0], x, 0, 2, h);
        px(ctx, g[1], x, 0, 1, h - 1);
        if (k % 2 === v % 2) px(ctx, g[2], x, h - 1, 2, 1);
      }
      if (v === 2) {
        px(ctx, '#d8d0b4', 3, 0, 2, 2);
        px(ctx, '#d8d0b4', 10, 0, 3, 2);
      }
    },
  },
};

export function decorTextureKey(kind: DecorKind, variant: number): string {
  return `uw-decor-${kind}-${variant}`;
}

/** Tworzy tekstury wszystkich rodzajów i wariantów (raz na grę). */
export function ensureDecorTextures(scene: Phaser.Scene, variants: Readonly<Record<DecorKind, number>>): void {
  for (const kind of Object.keys(ART) as DecorKind[]) {
    const art = ART[kind];
    for (let v = 0; v < variants[kind]; v++) {
      const key = decorTextureKey(kind, v);
      if (scene.textures.exists(key)) continue;
      const tex = scene.textures.createCanvas(key, art.w, art.h);
      if (!tex) continue;
      art.paint(tex.getContext(), v);
      tex.refresh();
    }
  }
}
