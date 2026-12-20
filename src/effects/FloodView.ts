import type Phaser from 'phaser';
import { DEADLY_TRIAL_VISUAL } from '@/config/deadlyTrialConfig';
import { FLOOD_CONFIG, FLOOD_VISUAL } from '@/config/floodConfig';
import { RENDER_DEPTH } from '@/config/renderLayers';
import type { Vector2 } from '@/core/types';
import type { FloodLayout, FloodPlate, FloodState } from '@/systems/Flood';
import { FloodPhase } from '@/systems/Flood';

/** O ile ms przed zalaniem kafla woda zaczyna go zalewać (płynne podejście fali). */
const LEAD_MS = 360;

/**
 * Widok Zalewanej komnaty (kroki 198, 204): trujące rozlewisko i kamienne płyty wypiętrzone nad posadzką (ściana
 * boczna, cień). Płyta, której pora utonąć, zapowiada się: pęka, drży i zalewa ją zielony nacieg od brzegów; po
 * zatonięciu opada, a pod wodą zostaje jej ciemny obrys. Na płycie startowej stoi ołtarz-czaszka. Wszystko rysowane
 * w kodzie. Tylko rysuje; zasady liczy `systems/Flood`.
 */
export class FloodView {
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly stones: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Graphics;
  private readonly sunkAt = new Map<number, number>();

  /** `origin` — lewy górny róg wnętrza pokoju w pikselach świata. */
  constructor(
    scene: Phaser.Scene,
    private readonly origin: Vector2,
    private readonly layout: FloodLayout,
  ) {
    this.water = scene.add.graphics().setDepth(RENDER_DEPTH.floorHazard + 0.2);
    this.stones = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.4);
    this.props = scene.add.graphics().setDepth(RENDER_DEPTH.crusher - 0.2);
  }

  /** Płyta utonęła: opada jeszcze chwilę, potem zostaje po niej obrys pod wodą. */
  sink(plate: number, now: number): void {
    this.sunkAt.set(plate, now);
  }

  draw(state: FloodState, now: number): void {
    const { layout } = this;
    const T = layout.tilePx;
    const W = FLOOD_VISUAL.water;
    const water = this.water.clear();
    const risen = state.phase !== FloodPhase.Idle && state.phase !== FloodPhase.Windup;
    const windup = state.phase === FloodPhase.Windup;

    if (risen) {
      const wet = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < layout.widthTiles && ty < layout.heightTiles && state.tileFlooded(tx, ty, now);
      for (let ty = 0; ty < layout.heightTiles; ty++) {
        for (let tx = 0; tx < layout.widthTiles; tx++) {
          const ring = Math.min(tx, ty, layout.widthTiles - 1 - tx, layout.heightTiles - 1 - ty);
          const floodAt = state.risesAt + ring * FLOOD_CONFIG.timing.ringMs;
          // Podejście fali: zanim pierścień zostanie zalany, woda już wsiąka w posadzkę (alfa rośnie).
          const level = Math.max(0, Math.min(1, (now - (floodAt - LEAD_MS)) / LEAD_MS));
          if (level <= 0) continue;
          const x = Math.round(this.origin.x + tx * T);
          const y = Math.round(this.origin.y + ty * T);
          const phase = now / 520 + tx * 1.3 + ty * 0.9;
          water.fillStyle(W.deep, W.alpha * level).fillRect(x, y, T, T);
          // Pas jaśniejszej wody na całej szerokości kafla (bez szwów); przesunięcie liczone ze współrzędnych świata,
          // więc sąsiednie kafle układają się w ciągłą falę.
          const wave = Math.round(Math.sin((x + y * 0.5) / 38 + now / 520) * 3);
          water.fillStyle(W.mid, 0.55 * level).fillRect(x, y + 5 + wave, T, T - 13);
          // Fala: jasna kreska i bąbel przesuwające się po tafli.
          const ripple = Math.round(((Math.sin(phase * 0.9) + 1) / 2) * (T - 12));
          water.fillStyle(W.glint, 0.28 * level).fillRect(x + 4 + ripple, y + 8 + ((tx + ty) % 3) * 6, 8, 1);
          if ((tx * 7 + ty * 3) % 4 === 0) {
            const bubble = (now / 900 + tx * 0.37 + ty * 0.21) % 1;
            water.fillStyle(W.foam, 0.45 * level * (1 - bubble)).fillRect(x + 6 + ((tx * 11) % 16), y + T - 6 - Math.round(bubble * 14), 2, 2);
          }
          // Pianka na granicy z suchą posadzką.
          if (level >= 1) {
            const foam = water.fillStyle(W.foam, 0.5);
            if (!wet(tx, ty - 1) && ty > 0) foam.fillRect(x, y, T, 2);
            if (!wet(tx, ty + 1) && ty < layout.heightTiles - 1) foam.fillRect(x, y + T - 2, T, 2);
            if (!wet(tx - 1, ty) && tx > 0) foam.fillRect(x, y, 2, T);
            if (!wet(tx + 1, ty) && tx < layout.widthTiles - 1) foam.fillRect(x + T - 2, y, 2, T);
          }
        }
      }
    }
    if (windup) {
      // Zapowiedź w oknie przygotowania: sam obwód pokoju lekko lśni zielenią (tam woda zacznie przybierać).
      const pulse = 0.12 + 0.1 * Math.sin(now / 160);
      const x = this.origin.x;
      const y = this.origin.y;
      const w = layout.widthTiles * T;
      const h = layout.heightTiles * T;
      water.fillStyle(W.foam, pulse).fillRect(x, y, w, 3).fillRect(x, y + h - 3, w, 3).fillRect(x, y, 3, h).fillRect(x + w - 3, y, 3, h);
    }

    this.drawPlates(state, now, risen);
  }

  private drawPlates(state: FloodState, now: number, risen: boolean): void {
    const g = this.stones.clear();
    const p = this.props.clear();
    const water = this.water;
    const R = FLOOD_VISUAL.raise;
    for (const plate of this.layout.plates) {
      const x = Math.round(this.origin.x + plate.x);
      const y = Math.round(this.origin.y + plate.y);
      const sunk = this.sunkAt.get(plate.id);
      if (!state.standable(plate.id, now)) {
        // Utonęła: przez chwilę opada pod taflę, potem zostaje ciemny obrys (pod wodą widać, gdzie była).
        const progress = sunk === undefined ? 1 : Math.min(1, (now - sunk) / R.sinkMs);
        if (progress < 1) this.drawSlab(g, x, y + Math.round(progress * R.height * 1.5), plate, 1 - progress * 0.75, 0, 0);
        water.fillStyle(0x0c2616, 0.28 * progress).fillRect(x, y, plate.w, plate.h);
        water.lineStyle(1, FLOOD_VISUAL.water.foam, 0.22 * progress).strokeRect(x + 0.5, y + 0.5, plate.w - 1, plate.h - 1);
        continue;
      }
      const warn = state.warning(plate.id, now);
      // Zapowiadana płyta drży coraz mocniej.
      const shake = warn > 0.5 ? (Math.floor(now / 55) % 2 === 0 ? 1 : -1) * Math.round(warn * 2) : 0;
      this.drawSlab(g, x + shake, y, plate, 1, warn, now);
      if (plate.id === this.layout.startId) this.drawAltar(p, x + plate.w / 2, y + plate.h / 2, now, risen);
    }
  }

  /** Płyta: cień, ściana boczna (wypiętrzenie), wierzch, spoiny, pęknięcia i nacieg wody przed zatonięciem. */
  private drawSlab(g: Phaser.GameObjects.Graphics, x: number, y: number, plate: FloodPlate, alpha: number, warn: number, now: number): void {
    const S = FLOOD_VISUAL.stone;
    const R = FLOOD_VISUAL.raise;
    const { w, h } = plate;
    const darker = (color: number, k: number): number => (Math.round(((color >> 16) & 255) * k) << 16) | (Math.round(((color >> 8) & 255) * k) << 8) | Math.round((color & 255) * k);
    const k = 1 - warn * 0.15;
    g.fillStyle(0x000000, 0.32 * alpha).fillRect(x - 2, y + R.height, w + 4, h);
    g.fillStyle(darker(S.side, k), alpha).fillRect(x, y + h - 2, w, R.height + 2);
    g.fillStyle(darker(S.side, k * 0.8), alpha).fillRect(x, y + h + R.height - 3, w, 3);
    g.fillStyle(darker(S.top, k), alpha).fillRect(x, y, w, h);
    g.fillStyle(S.edge, 0.6 * alpha).fillRect(x, y, w, 2).fillRect(x, y, 2, h);
    g.fillStyle(S.crack, 0.55 * alpha).fillRect(x + w - 2, y, 2, h).fillRect(x, y + h - 2, w, 2);
    // Spoiny płyt (stały wzór na płytę, bez losowania w klatce) i drobne plamy mchu.
    g.fillStyle(S.crack, 0.28 * alpha).fillRect(x + Math.floor(w / 2), y + 3, 1, h - 6).fillRect(x + 3, y + Math.floor(h / 2), w - 6, 1);
    for (let i = 0; i < 4; i++) {
      const mx = x + 4 + ((plate.id * 19 + i * 23) % (w - 10));
      const my = y + 4 + ((plate.id * 11 + i * 29) % (h - 10));
      g.fillStyle(0x4a6a3a, 0.35 * alpha).fillRect(mx, my, 3, 2);
    }
    if (warn <= 0) return;
    // Pęknięcia przybywają z zapowiedzią.
    const n = 2 + Math.floor(warn * 7);
    g.lineStyle(1, S.crack, 0.9 * alpha);
    for (let i = 0; i < n; i++) {
      const sx = x + 5 + ((plate.id * 13 + i * 17) % (w - 10));
      const sy = y + 4 + ((plate.id * 7 + i * 11) % (h - 10));
      g.lineBetween(sx, sy, sx + ((i % 2) * 2 - 1) * (4 + i), sy + 5 + i);
    }
    // Nacieg: zielona woda wlewa się od brzegów ku środkowi i pulsuje, im bliżej zatonięcia.
    const seep = Math.round(warn * Math.min(w, h) * 0.34);
    const pulse = 0.55 + 0.45 * Math.sin(now / (130 - 70 * warn));
    g.fillStyle(S.seep, (0.22 + 0.4 * warn) * pulse * alpha)
      .fillRect(x, y, w, seep)
      .fillRect(x, y + h - seep, w, seep)
      .fillRect(x, y + seep, seep, h - seep * 2)
      .fillRect(x + w - seep, y + seep, seep, h - seep * 2);
    g.lineStyle(2, S.seep, (0.35 + 0.5 * warn) * pulse * alpha).strokeRect(x + 1, y + 1, w - 2, h - 2);
    // Bąble wydobywające się z płyty.
    for (let i = 0; i < 3; i++) {
      const b = (now / 700 + i * 0.37 + plate.id * 0.11) % 1;
      g.fillStyle(FLOOD_VISUAL.water.foam, 0.6 * warn * (1 - b)).fillRect(x + 8 + ((i * 21 + plate.id * 5) % (w - 16)), y + h - 6 - Math.round(b * 20), 2, 2);
    }
  }

  /** Ołtarz-czaszka na płycie startowej (czerwona poświata do uruchomienia, potem tylko kamień). */
  private drawAltar(p: Phaser.GameObjects.Graphics, cx: number, cy: number, now: number, started: boolean): void {
    const A = DEADLY_TRIAL_VISUAL;
    const x = Math.round(cx);
    const y = Math.round(cy);
    p.fillStyle(0x000000, 0.3).fillEllipse(x, y + 9, 26, 8);
    p.fillStyle(FLOOD_VISUAL.stone.side, 1).fillRect(x - 11, y + 2, 22, 7);
    p.fillStyle(0x77766b, 1).fillRect(x - 8, y - 9, 16, 12);
    p.fillStyle(FLOOD_VISUAL.stone.edge, 1).fillRect(x - 10, y - 12, 20, 4);
    if (started) return;
    const alert = 0.35 + 0.25 * Math.sin(now / 260);
    p.fillStyle(A.glow, alert * 0.5).fillEllipse(x, y + 4, 36, 14);
    p.fillStyle(A.skull, 1).fillRect(x - 3, y - 21, 6, 5).fillRect(x - 2, y - 16, 4, 2);
    p.fillStyle(A.skullEye, 1).fillRect(x - 2, y - 20, 1, 2).fillRect(x + 1, y - 20, 1, 2);
  }

  clear(): void {
    this.water.clear();
    this.stones.clear();
    this.props.clear();
  }

  destroy(): void {
    this.water.destroy();
    this.stones.destroy();
    this.props.destroy();
  }
}
