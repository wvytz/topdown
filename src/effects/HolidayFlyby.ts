import Phaser from 'phaser';
import {
  HOLIDAY_COLORS,
  HOLIDAY_FLYBY,
  HOLIDAY_PRESENTS,
  HOLIDAY_SLEEP,
  HOLIDAY_SPRITES as S,
  HOLIDAY_TRAIL as T,
} from '@/config/holidayConfig';
import type { HolidayPass, HolidayPassKind } from '@/config/holidayConfig';
import { pixelLine } from '@/core/pixelArt';
import { flybyAt, flybyPoint, presentsAt, rotateGrid } from '@/systems/holidayFlyby';

/** Klucze tekstur przelotu — powstają w kodzie przy pierwszym otwarciu menu. */
export const HOLIDAY_TEXTURES = {
  team: (kind: Exclude<HolidayPassKind, 'star'>, frame: number): string => `holiday-${kind}-${frame}`,
  present: (box: number, frame: number): string => `holiday-present-${box}-${frame}`,
  letter: 'holiday-z',
  star: 'holiday-star',
} as const;

/** Ile prezentów naraz może być w powietrzu. */
const PRESENT_POOL = 14;

interface Grid {
  readonly rows: readonly string[];
  readonly x: number;
  readonly y: number;
}

/**
 * Świąteczny przelot w tle menu (kroki 236 i 238): zaprzęg Mikołaja ze śladem iskier — na jawie albo śpiący,
 * z którego wypadają prezenty — i gwiazda betlejemska z ogonem.
 */
export class HolidayFlyby {
  private readonly trail: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly star: Phaser.GameObjects.Image;
  private readonly presents: readonly Phaser.GameObjects.Image[];
  private readonly team: Phaser.GameObjects.Image;
  private readonly letters: readonly Phaser.GameObjects.Image[];

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    this.buildTextures();
    const image = (key: string): Phaser.GameObjects.Image => scene.add.image(0, 0, key).setDepth(depth).setVisible(false);
    this.trail = scene.add.graphics().setDepth(depth);
    this.glow = this.drawGlow(scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD));
    this.star = image(HOLIDAY_TEXTURES.star);
    // Prezenty pod zaprzęgiem — wypadają zza sań.
    this.presents = Array.from({ length: PRESENT_POOL }, () => image(HOLIDAY_TEXTURES.present(0, 0)));
    this.team = image(HOLIDAY_TEXTURES.team('santa', 0));
    this.letters = Array.from({ length: HOLIDAY_SLEEP.zzz.count }, () => image(HOLIDAY_TEXTURES.letter));
  }

  /** `elapsedMs` — czas od otwarcia menu. */
  update(elapsedMs: number): void {
    const state = flybyAt(elapsedMs, HOLIDAY_FLYBY);
    this.trail.clear();
    const kind = state?.pass.kind;
    this.team.setVisible(kind === 'santa' || kind === 'sleeper');
    this.star.setVisible(kind === 'star');
    this.glow.setVisible(kind === 'star');
    for (const letter of this.letters) letter.setVisible(false);
    for (const present of this.presents) present.setVisible(false);
    if (!state) return;
    const { pass, atMs } = state;
    const at = flybyPoint(pass, atMs);
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    if (pass.kind === 'star') {
      this.star.setPosition(x, y);
      this.glow.setPosition(x, y).setAlpha(0.85 + 0.15 * Math.sin(elapsedMs / 260));
      this.drawTrail(pass, atMs, T.star, 0, 0);
      return;
    }
    const frame = Math.floor(atMs / S.frameMs) % S.reindeer.length;
    this.team.setTexture(HOLIDAY_TEXTURES.team(pass.kind, frame)).setPosition(x, y);
    this.drawTrail(pass, atMs, T.santa, -this.team.width / 2, 2 * S.scale);
    if (pass.kind === 'sleeper') {
      this.snore(x, y, atMs);
      this.dropPresents(pass, atMs);
    }
  }

  /** „Z z z” nad głową śpiącego: literki odpływają w górę, rosną i bledną. */
  private snore(x: number, y: number, atMs: number): void {
    const { head, zzz } = HOLIDAY_SLEEP;
    const headX = x - this.team.width / 2 + (S.sleighAt.x + head.x) * S.scale;
    const headY = y - this.team.height / 2 + (S.sleighAt.y + head.y) * S.scale;
    this.letters.forEach((letter, i) => {
      const p = (atMs / zzz.periodMs + i / zzz.count) % 1;
      letter
        .setVisible(true)
        .setPosition(Math.round(headX + p * zzz.riseX), Math.round(headY - p * zzz.riseY))
        .setScale(p < 0.5 ? 1 : 1.34)
        .setAlpha(1 - p * p);
    });
  }

  private dropPresents(pass: HolidayPass, atMs: number): void {
    presentsAt(pass, atMs, HOLIDAY_PRESENTS).forEach((present, i) => {
      this.presents[i]
        ?.setTexture(HOLIDAY_TEXTURES.present(present.box, present.frame))
        .setPosition(Math.round(present.x), Math.round(present.y))
        .setVisible(true);
    });
  }

  /** Ślad: punkty toru z przeszłości, coraz mniejsze i bledsze, lekko rozsypane (bez losowania — stały wzór). */
  private drawTrail(pass: HolidayPass, atMs: number, config: typeof T.santa | typeof T.star, offsetX: number, offsetY: number): void {
    for (let i = 1; i <= config.count; i++) {
      const fade = 1 - i / (config.count + 1);
      const point = flybyPoint(pass, atMs - i * config.stepMs);
      const jitterX = Math.sin(i * 12.9 + atMs / 300) * config.spread;
      const jitterY = Math.cos(i * 7.3 + atMs / 220) * config.spread;
      const size = Math.max(2, Math.round(config.size * fade));
      this.trail
        .fillStyle(i % 3 === 0 ? HOLIDAY_COLORS.W : HOLIDAY_COLORS.G, fade * 0.8)
        .fillRect(Math.round(point.x + offsetX + jitterX), Math.round(point.y + offsetY + jitterY), size, size);
    }
  }

  private buildTextures(): void {
    S.reindeer.forEach((_, frame) => {
      this.buildTeam(HOLIDAY_TEXTURES.team('santa', frame), S.sleigh, frame);
      this.buildTeam(HOLIDAY_TEXTURES.team('sleeper', frame), S.sleighAsleep, frame);
    });
    HOLIDAY_PRESENTS.boxes.forEach((box, b) => {
      let rows: readonly string[] = HOLIDAY_PRESENTS.box.map((row) => row.replaceAll('P', box));
      for (let turn = 0; turn < HOLIDAY_PRESENTS.turns; turn++) {
        this.build(HOLIDAY_TEXTURES.present(b, turn), [{ rows, x: 0, y: 0 }]);
        rows = rotateGrid(rows);
      }
    });
    this.build(HOLIDAY_TEXTURES.letter, [{ rows: HOLIDAY_SLEEP.letter, x: 0, y: 0 }]);
    this.buildStar();
  }

  private buildTeam(key: string, sleigh: readonly string[], frame: number): void {
    const lead = S.reindeerAt[S.reindeerAt.length - 1]!;
    const { from, to } = S.reins;
    const reins = [...pixelLine(from.x, from.y, to.x, to.y)].map(({ x, y }) => ({ rows: ['G'], x, y }));
    this.build(key, [
      ...reins,
      { rows: sleigh, ...S.sleighAt },
      // Tylny renifer stawia nogi w przeciwfazie do prowadzącego.
      ...S.reindeerAt.map((at, i) => ({ rows: S.reindeer[(frame + i + 1) % S.reindeer.length]!, ...at })),
      { rows: ['N'], x: lead.x + S.nose.x, y: lead.y + S.nose.y },
    ]);
  }

  /** Tekstura z siatek znaków; rozmiar to obwiednia wszystkich części. */
  private build(key: string, grids: readonly Grid[]): void {
    if (this.scene.textures.exists(key)) return;
    const u = S.scale;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    let width = 0;
    let height = 0;
    for (const { rows, x, y } of grids) {
      width = Math.max(width, x + Math.max(...rows.map((row) => row.length)));
      height = Math.max(height, y + rows.length);
      rows.forEach((row, dy) => {
        [...row].forEach((char, dx) => {
          const color = HOLIDAY_COLORS[char as keyof typeof HOLIDAY_COLORS];
          if (color !== undefined) g.fillStyle(color).fillRect((x + dx) * u, (y + dy) * u, u, u);
        });
      });
    }
    g.generateTexture(key, width * u, height * u);
    g.destroy();
  }

  private buildStar(): void {
    if (this.scene.textures.exists(HOLIDAY_TEXTURES.star)) return;
    const u = S.scale;
    const { side, bottom, diagonal } = T.starRays;
    // Środek gwiazdy w środku tekstury, żeby obraz stał w punkcie toru.
    const reach = Math.max(side, bottom, diagonal);
    const size = (2 * reach + 1) * u;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    const cell = (x: number, y: number, color: number): void => {
      g.fillStyle(color).fillRect((x + reach) * u, (y + reach) * u, u, u);
    };
    const rays: readonly (readonly [number, number, number])[] = [
      [0, -1, side], [-1, 0, side], [1, 0, side], [0, 1, bottom],
      [-1, -1, diagonal], [1, -1, diagonal], [-1, 1, diagonal], [1, 1, diagonal],
    ];
    for (const [dx, dy, length] of rays) {
      for (let i = 2; i <= length; i++) cell(dx * i, dy * i, i > length * 0.6 ? HOLIDAY_COLORS.G : HOLIDAY_COLORS.W);
    }
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) cell(x, y, HOLIDAY_COLORS.W);
    g.generateTexture(HOLIDAY_TEXTURES.star, size, size);
    g.destroy();
  }

  private drawGlow(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
    for (let step = 4; step >= 1; step--) g.fillStyle(HOLIDAY_COLORS.G, 0.06).fillCircle(0, 0, (T.glowRadius * step) / 4);
    return g.setVisible(false);
  }
}
