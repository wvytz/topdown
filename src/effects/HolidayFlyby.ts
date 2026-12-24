import Phaser from 'phaser';
import { HOLIDAY_COLORS, HOLIDAY_FLYBY, HOLIDAY_SPRITES as S, HOLIDAY_TRAIL as T } from '@/config/holidayConfig';
import type { HolidayPass } from '@/config/holidayConfig';
import { pixelLine } from '@/core/pixelArt';
import { flybyAt, flybyPoint } from '@/systems/holidayFlyby';

const TEAM_TEXTURE = 'holiday-team';

/**
 * Świąteczny przelot w tle menu (krok 236): zaprzęg Mikołaja ze śladem iskier i gwiazda betlejemska z ogonem.
 * Zaprzęg to dwie gotowe tekstury (klatki galopu), gwiazda i ślady są rysowane co klatkę.
 */
export class HolidayFlyby {
  private readonly trail: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly star: Phaser.GameObjects.Graphics;
  private readonly team: Phaser.GameObjects.Image;

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    S.reindeer.forEach((_, frame) => this.buildTeam(frame));
    this.trail = scene.add.graphics().setDepth(depth);
    this.glow = this.drawGlow(scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD));
    this.star = this.drawStar(scene.add.graphics().setDepth(depth));
    this.team = scene.add.image(0, 0, `${TEAM_TEXTURE}-0`).setDepth(depth).setVisible(false);
  }

  /** `elapsedMs` — czas od otwarcia menu. */
  update(elapsedMs: number): void {
    const state = flybyAt(elapsedMs, HOLIDAY_FLYBY);
    this.trail.clear();
    const kind = state?.pass.kind;
    this.team.setVisible(kind === 'santa');
    this.star.setVisible(kind === 'star');
    this.glow.setVisible(kind === 'star');
    if (!state) return;
    const at = flybyPoint(state.pass, state.atMs);
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    if (state.pass.kind === 'santa') {
      const frame = Math.floor(state.atMs / S.frameMs) % S.reindeer.length;
      this.team.setTexture(`${TEAM_TEXTURE}-${frame}`).setPosition(x, y);
      this.drawTrail(state.pass, state.atMs, T.santa, -this.team.width / 2, 2 * S.scale);
      return;
    }
    this.star.setPosition(x, y);
    this.glow.setPosition(x, y).setAlpha(0.85 + 0.15 * Math.sin(elapsedMs / 260));
    this.drawTrail(state.pass, state.atMs, T.star, 0, 0);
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

  private buildTeam(frame: number): void {
    const key = `${TEAM_TEXTURE}-${frame}`;
    if (this.scene.textures.exists(key)) return;
    const u = S.scale;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    const cell = (x: number, y: number, color: number): void => {
      g.fillStyle(color).fillRect(x * u, y * u, u, u);
    };
    const grid = (rows: readonly string[], at: { readonly x: number; readonly y: number }): void => {
      rows.forEach((row, y) => {
        [...row].forEach((char, x) => {
          const color = HOLIDAY_COLORS[char as keyof typeof HOLIDAY_COLORS];
          if (color !== undefined) cell(at.x + x, at.y + y, color);
        });
      });
    };
    const { from, to } = S.reins;
    for (const { x, y } of pixelLine(from.x, from.y, to.x, to.y)) cell(x, y, HOLIDAY_COLORS.G);
    grid(S.sleigh, S.sleighAt);
    // Tylny renifer stawia nogi w przeciwfazie do prowadzącego.
    S.reindeerAt.forEach((at, i) => grid(S.reindeer[(frame + i + 1) % S.reindeer.length]!, at));
    const lead = S.reindeerAt[S.reindeerAt.length - 1]!;
    cell(lead.x + S.nose.x, lead.y + S.nose.y, HOLIDAY_COLORS.N);
    const width = lead.x + S.reindeer[0]![0]!.length;
    const height = Math.max(S.sleighAt.y + S.sleigh.length, lead.y + S.reindeer[0]!.length);
    g.generateTexture(key, width * u, height * u);
    g.destroy();
  }

  private drawStar(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
    const u = S.scale;
    const { side, bottom, diagonal } = T.starRays;
    const cell = (x: number, y: number, color: number): void => {
      g.fillStyle(color).fillRect(x * u - u / 2, y * u - u / 2, u, u);
    };
    const rays: readonly (readonly [number, number, number])[] = [
      [0, -1, side], [-1, 0, side], [1, 0, side], [0, 1, bottom],
      [-1, -1, diagonal], [1, -1, diagonal], [-1, 1, diagonal], [1, 1, diagonal],
    ];
    for (const [dx, dy, length] of rays) {
      for (let i = 2; i <= length; i++) cell(dx * i, dy * i, i > length * 0.6 ? HOLIDAY_COLORS.G : HOLIDAY_COLORS.W);
    }
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) cell(x, y, HOLIDAY_COLORS.W);
    return g.setVisible(false);
  }

  private drawGlow(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
    for (let step = 4; step >= 1; step--) g.fillStyle(HOLIDAY_COLORS.G, 0.06).fillCircle(0, 0, (T.glowRadius * step) / 4);
    return g.setVisible(false);
  }
}
