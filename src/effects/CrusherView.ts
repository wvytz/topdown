import type Phaser from 'phaser';
import { CRUSHER_VISUAL } from '@/config/crusherConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { CrusherAxis, CrusherConfig, CrusherLayout } from '@/systems/Crusher';
import { CrumbleState, CrusherPhase, crumbleState, nicheRevealMs, rowFront } from '@/systems/Crusher';

interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornAt: number;
  size: number;
}

/** Odstęp między kolejnymi drobinami pyłu z pękniętego muru (ms) — przed ostrzeżeniem rzadko, w ostrzeżeniu gęściej. */
const DUST_IDLE_MS = 380;
const DUST_WARN_MS = 90;

/**
 * Widok ołtarza zgniatacza (krok 193): ołtarz, ściany-tłoki, znaczniki luk i odłamki. Wszystko rysowane w kodzie
 * (jak rekwizyty aren, `effects/ArenaConditionArt.ts`) — generator w `tools/` to osobny krok, jeśli właściciel zechce
 * inny wygląd. Tylko rysuje; stan i zasady liczą `systems/Crusher` i `world/CrusherSite`.
 */
export class CrusherView {
  private readonly altar: Phaser.GameObjects.Graphics;
  private readonly floorMarks: Phaser.GameObjects.Graphics;
  private readonly walls: Phaser.GameObjects.Graphics;
  private debris: Debris[] = [];
  private lastDustAt = 0;

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata; `axis` — oś ruchu ścian. */
  constructor(
    scene: Phaser.Scene,
    origin: Vector2,
    private readonly layout: CrusherLayout,
    private readonly config: CrusherConfig,
    axis: CrusherAxis = 'x',
  ) {
    this.altar = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
    this.floorMarks = scene.add.graphics().setDepth(RENDER_DEPTH.telegraph);
    this.walls = scene.add.graphics().setDepth(RENDER_DEPTH.crusher);
    // Ściany i znaczniki rysujemy w układzie ruchu (lokalnie od rogu pokoju). Przy osi `y` układ jest transponowany:
    // obrót o 90° z odbiciem (scaleY = −1) zamienia (x, y) → (y, x), więc wszystko poniżej rysuje się tak samo.
    for (const g of [this.floorMarks, this.walls]) {
      g.setPosition(origin.x, origin.y);
      if (axis === 'y') g.setRotation(Math.PI / 2).setScale(1, -1);
    }
  }

  /** Ołtarz na środku pokoju: `heat` 0 — uśpiony, 1 — runa żarzy się; `ruin` — po zdarzeniu (zgasły, pęknięty). */
  drawAltar(center: Vector2, now: number, heat: number, ruin: boolean): void {
    const a = CRUSHER_VISUAL.altar;
    const g = this.altar.clear();
    const x = Math.round(center.x);
    const y = Math.round(center.y);
    g.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    g.fillStyle(a.dark, 1).fillRect(x - 11, y + 2, 22, 7);
    g.fillStyle(a.stone, 1).fillRect(x - 8, y - 9, 16, 12);
    g.fillStyle(a.top, 1).fillRect(x - 10, y - 12, 20, 4);
    if (!ruin) {
      // Czaszka nad ołtarzem i czerwona poświata: to próba z karą, nie zwykłe wydarzenie (krok 194).
      const alert = 0.35 + 0.25 * Math.sin(now / 260);
      g.fillStyle(a.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
      g.fillStyle(a.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
      g.fillStyle(a.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
    }
    if (ruin) {
      g.lineStyle(1, a.dark, 1).lineBetween(x - 2, y - 12, x + 1, y - 3).lineBetween(x + 1, y - 3, x - 3, y + 2);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(now / (heat > 0 ? 90 : 420));
    const glow = heat > 0 ? 0.6 + 0.4 * pulse : 0.25 + 0.25 * pulse;
    g.fillStyle(heat > 0 ? a.runeHot : a.rune, glow).fillRect(x - 2, y - 7, 4, 7);
    g.fillStyle(a.rune, 1).fillRect(x - 1, y - 6, 2, 5);
  }

  /** Współrzędna czoła tłoka w układzie ruchu (grafika stoi w rogu pokoju). */
  private worldX(local: number): number {
    return local;
  }

  /** Rysuje ściany, znaczniki luk i odłamki. `closeElapsed` — czas od początku ruchu (ms). */
  draw(now: number, phase: CrusherPhase, travel: number, closeElapsed: number): void {
    const { layout, config } = this;
    const V = CRUSHER_VISUAL;
    const T = layout.tilePx;
    const widthPx = layout.widthTiles * T;
    const moving = phase === CrusherPhase.Closing || phase === CrusherPhase.Hold || phase === CrusherPhase.Retract;
    const shaking = phase === CrusherPhase.Windup;
    const g = this.walls.clear();
    const marks = this.floorMarks.clear();
    const nicheRows = new Set(layout.niches.map((n) => n.row));

    // Znaczniki luk: widoczne od ostrzeżenia przed skruszeniem pierwszego tłoka.
    if (moving) {
      for (const niche of layout.niches) {
        if (closeElapsed < nicheRevealMs(layout, niche, config) && phase === CrusherPhase.Closing) continue;
        const pulse = 0.65 + 0.35 * Math.sin(now / 160);
        const x = this.worldX(niche.fromTile * T);
        const y = niche.row * T;
        marks.fillStyle(V.safe.color, V.safe.fillAlpha * (0.6 + 0.4 * pulse)).fillRect(x, y, niche.tiles * T, T);
        marks.lineStyle(1, V.safe.color, V.safe.lineAlpha * pulse).strokeRect(x + 0.5, y + 0.5, niche.tiles * T - 1, T - 1);
      }
    }

    for (let row = 0; row < layout.heightTiles; row++) {
      const front = rowFront(layout, moving ? travel : 0, row);
      const top = row * T;
      const rotten = nicheRows.has(row);
      for (const side of ['left', 'right'] as const) {
        const state = rotten && moving ? crumbleState(layout, row, side, closeElapsed, config) : CrumbleState.Moving;
        const jitter = shaking || state === CrumbleState.Warning ? (Math.random() - 0.5) * 2 : 0;
        const length = side === 'left' ? front.left : widthPx - front.right;
        const base = side === 'left' ? this.worldX(0) : this.worldX(widthPx);
        const dir = side === 'left' ? 1 : -1;
        const edge = base + dir * length + jitter;
        if (length > 0) {
          // Cień czoła na podłodze, potem bryła muru ze spoiną w połowie wysokości.
          g.fillStyle(V.wall.shadow, V.shadowAlpha).fillRect(side === 'left' ? edge : edge - V.shadowWidth, top, V.shadowWidth, T);
          g.fillStyle(V.wall.fill, 1).fillRect(side === 'left' ? base : edge, top, length, T);
          g.fillStyle(V.wall.mortar, 1).fillRect(side === 'left' ? base : edge, top + T / 2 - 1, length, 2);
          g.fillStyle(V.wall.mortar, 1).fillRect(side === 'left' ? base : edge, top, length, 1).fillRect(side === 'left' ? base : edge, top + T - 1, length, 1);
          // Spoiny pionowe tylko przy czole (cegły w dwóch warstwach, przesunięte).
          for (let k = 1; k <= 3; k++) {
            const offset = k * 11;
            if (offset >= length) break;
            const jx = side === 'left' ? edge - offset : edge + offset;
            g.fillStyle(V.wall.mortar, 1).fillRect(jx, top + 1, 1, T / 2 - 2);
            const jx2 = side === 'left' ? edge - offset - 5 : edge + offset + 5;
            if (offset + 5 < length) g.fillStyle(V.wall.mortar, 1).fillRect(jx2, top + T / 2 + 1, 1, T / 2 - 2);
          }
          g.fillStyle(V.wall.edge, 1).fillRect(side === 'left' ? edge - 2 : edge, top + 1, 2, T - 2);
        }
        if (rotten) this.drawCracks(g, edge, top, side, state, length > 0);
        if (state === CrumbleState.Crumbled) this.drawRubble(g, edge, top, side, row);
      }
    }
    this.drawDust(now, phase, travel, closeElapsed);
    this.drawDebris(g, now);
  }

  /** Pęknięcia na czole: zawsze lekkie (stary mur), w ostrzeżeniu grubsze; po skruszeniu — brak czoła. */
  private drawCracks(g: Phaser.GameObjects.Graphics, edge: number, top: number, side: 'left' | 'right', state: CrumbleState, hasWall: boolean): void {
    if (state === CrumbleState.Crumbled) return;
    const dir = side === 'left' ? -1 : 1;
    const x = hasWall ? edge : (side === 'left' ? this.worldX(0) : this.worldX(this.layout.widthTiles * this.layout.tilePx));
    const width = state === CrumbleState.Warning ? 2 : 1;
    g.lineStyle(width, CRUSHER_VISUAL.wall.crack, 1);
    const sx = x + dir * 4;
    g.lineBetween(sx, top + 3, sx + dir * 5, top + 11)
      .lineBetween(sx + dir * 5, top + 11, sx + dir * 2, top + 18)
      .lineBetween(sx + dir * 2, top + 18, sx + dir * 7, top + 28);
    if (state === CrumbleState.Warning) g.lineBetween(sx + dir * 5, top + 11, sx + dir * 12, top + 14);
  }

  /** Gruz w miejscu skruszonego tłoka: kilka okruchów przy czole, stałe (zależne tylko od wiersza). */
  private drawRubble(g: Phaser.GameObjects.Graphics, edge: number, top: number, side: 'left' | 'right', row: number): void {
    const dir = side === 'left' ? 1 : -1;
    const V = CRUSHER_VISUAL;
    for (let i = 0; i < 6; i++) {
      const h = (row * 31 + i * 17 + (side === 'left' ? 3 : 11)) % 23;
      const x = edge + dir * (2 + (h % 9));
      const y = top + 3 + ((h * 7) % 24);
      g.fillStyle(i % 2 === 0 ? V.wall.mortar : V.wall.fill, 1).fillRect(x, y, 3 + (h % 3), 2 + (h % 2));
    }
  }

  /** Pył: z pękniętych tłoków rzadko od początku (wskazówka), gęsto tuż przed skruszeniem. */
  private drawDust(now: number, phase: CrusherPhase, travel: number, closeElapsed: number): void {
    const { layout, config } = this;
    const moving = phase === CrusherPhase.Closing;
    const warning = layout.niches.some((n) => (['left', 'right'] as const).some((s) => moving && crumbleState(layout, n.row, s, closeElapsed, config) === CrumbleState.Warning));
    const every = warning ? DUST_WARN_MS : DUST_IDLE_MS;
    if (now - this.lastDustAt < every || (phase !== CrusherPhase.Windup && phase !== CrusherPhase.Closing)) return;
    this.lastDustAt = now;
    const T = layout.tilePx;
    for (const niche of layout.niches) {
      for (const side of ['left', 'right'] as const) {
        const state = phase === CrusherPhase.Closing ? crumbleState(layout, niche.row, side, closeElapsed, config) : CrumbleState.Moving;
        if (state === CrumbleState.Crumbled || (warning && state !== CrumbleState.Warning)) continue;
        const front = rowFront(layout, phase === CrusherPhase.Closing ? travel : 0, niche.row);
        const x = this.worldX(side === 'left' ? front.left : front.right);
        this.debris.push({ x, y: niche.row * T + 4 + Math.random() * (T - 8), vx: (Math.random() - 0.5) * 8, vy: 6 + Math.random() * 10, bornAt: now, size: 1 });
      }
    }
  }

  /** Odłamki ze skruszonego tłoka (wołane w chwili skruszenia). */
  burst(now: number, row: number, side: 'left' | 'right', travel: number): void {
    const front = rowFront(this.layout, travel, row);
    const x = this.worldX(side === 'left' ? front.left : front.right);
    const dir = side === 'left' ? 1 : -1;
    for (let i = 0; i < CRUSHER_VISUAL.debris.perCrumble; i++) {
      this.debris.push({
        x,
        y: row * this.layout.tilePx + 3 + Math.random() * (this.layout.tilePx - 6),
        vx: dir * (10 + Math.random() * 40),
        vy: (Math.random() - 0.5) * 40,
        bornAt: now,
        size: 2 + Math.floor(Math.random() * 2),
      });
    }
  }

  private drawDebris(g: Phaser.GameObjects.Graphics, now: number): void {
    const life = CRUSHER_VISUAL.debris.lifeMs;
    this.debris = this.debris.filter((d) => now - d.bornAt < life);
    for (const d of this.debris) {
      const age = (now - d.bornAt) / 1000;
      const fade = 1 - (now - d.bornAt) / life;
      g.fillStyle(CRUSHER_VISUAL.wall.edge, Math.max(0, fade)).fillRect(Math.round(d.x + d.vx * age), Math.round(d.y + d.vy * age), d.size, d.size);
    }
  }

  /** Wygaszenie po zdarzeniu: zostaje tylko ołtarz-ruina. */
  clearWalls(): void {
    this.walls.clear();
    this.floorMarks.clear();
    this.debris = [];
  }

  destroy(): void {
    this.altar.destroy();
    this.floorMarks.destroy();
    this.walls.destroy();
  }
}
